import { WebSocket, WebSocketServer } from "ws";
import { IncomingMessage } from "http";
import { bearerToken, verifyToken } from "../lib/jwt.js";
import { consumeWsTicket } from "../lib/ephemeralTokens.js";
import { prisma } from "../lib/prisma.js";
import { publishFrame, quizRoomChannel, subscribe } from "./hub.js";

export const quizLiveWss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

const HEARTBEAT_INTERVAL_MS = 30_000;
const EARLY_FINISH_DELAY_MS = 900;
const SPRINT_RACE_THROTTLE_MS = 600;

interface LiveSocket extends WebSocket {
  isAlive?: boolean;
}

export type QuizLiveMode = "CLASSIC" | "SPRINT_60S" | "SURVIVAL";

export interface LiveQuestionItem {
  question: string;
  options: string[];
  correctIndex: number;
  timeLimit?: number;
  points?: number;
  explanation?: string;
  topicTag?: string;
}

interface ParticipantAnswerLog {
  questionIndex: number;
  selectedIndex: number | null;
  correct: boolean;
  pointsEarned: number;
  elapsedMs?: number;
}

interface ParticipantInfo {
  userId?: number;
  guestToken?: string;
  displayName: string;
  score: number;
  streak: number;
  lives: number | null;
  eliminated: boolean;
  answeredCount: number;
  id?: number;
  isHost?: boolean;
}

interface RoomState {
  sessionId?: number;
  hostId?: number;
  title?: string;
  mode: QuizLiveMode;
  config: {
    sprintDurationSec?: number;
    initialLives?: number;
  };
  questions?: LiveQuestionItem[];
  status?: "WAITING" | "QUESTION_ACTIVE" | "QUESTION_RESULTS" | "FINISHED";
  currentQuestionIndex: number;
  questionStartTime: number;
  sprintStartTime: number;
  sprintDurationSec: number;
  sockets: Map<WebSocket, ParticipantInfo>;
  hostSocket: WebSocket | null;
  timers: NodeJS.Timeout[];
  raceBroadcastTimer: NodeJS.Timeout | null;
  answeredQuestions: Map<WebSocket, Set<number>>;
  answeredParticipants: Map<number, Set<number>>;
  optionCounts: number[];
  answerLogs: Map<number, ParticipantAnswerLog[]>;
}

const roomStates = new Map<string, RoomState>();

// Active server-side WebSocket heartbeat (prevents silent proxy/4G drops in lobby)
const heartbeatTimer = setInterval(() => {
  for (const client of quizLiveWss.clients) {
    const liveClient = client as LiveSocket;
    if (liveClient.isAlive === false) {
      liveClient.terminate();
      continue;
    }
    liveClient.isAlive = false;
    try {
      liveClient.ping();
    } catch {
      liveClient.terminate();
    }
  }
}, HEARTBEAT_INTERVAL_MS);
heartbeatTimer.unref?.();

quizLiveWss.on("close", () => {
  clearInterval(heartbeatTimer);
});

function clearRoomTimers(state: RoomState) {
  for (const timer of state.timers) {
    clearTimeout(timer);
  }
  state.timers = [];
  if (state.raceBroadcastTimer) {
    clearTimeout(state.raceBroadcastTimer);
    state.raceBroadcastTimer = null;
  }
}

function getRoomState(roomCode: string): RoomState {
  if (!roomStates.has(roomCode)) {
    roomStates.set(roomCode, {
      mode: "CLASSIC",
      config: {},
      sockets: new Map(),
      hostSocket: null,
      timers: [],
      raceBroadcastTimer: null,
      answeredQuestions: new Map(),
      answeredParticipants: new Map(),
      optionCounts: [0, 0, 0, 0],
      answerLogs: new Map(),
      currentQuestionIndex: -1,
      questionStartTime: 0,
      sprintStartTime: 0,
      sprintDurationSec: 60,
    });
  }
  return roomStates.get(roomCode)!;
}

function normalizeMode(raw: unknown): QuizLiveMode {
  if (raw === "SPRINT_60S" || raw === "SURVIVAL") return raw;
  return "CLASSIC";
}

function parseRoomConfig(raw: unknown): { sprintDurationSec?: number; initialLives?: number } {
  if (!raw || typeof raw !== "object") return {};
  const obj = raw as Record<string, unknown>;
  const sprintDurationSec =
    typeof obj.sprintDurationSec === "number" && obj.sprintDurationSec >= 15 && obj.sprintDurationSec <= 300
      ? Math.round(obj.sprintDurationSec)
      : undefined;
  const initialLives =
    typeof obj.initialLives === "number" && obj.initialLives >= 1 && obj.initialLives <= 5
      ? Math.round(obj.initialLives)
      : undefined;
  return { sprintDurationSec, initialLives };
}

function isHostAuthorized(ws: WebSocket, state: RoomState, verifiedUserId: number | null): boolean {
  if (verifiedUserId === null || typeof state.hostId !== "number" || verifiedUserId !== state.hostId) {
    return false;
  }
  const socketInfo = state.sockets.get(ws);
  if (!socketInfo || !socketInfo.isHost || socketInfo.userId !== state.hostId) {
    return false;
  }
  state.hostSocket = ws;
  return true;
}

function broadcastToRoom(roomCode: string, message: unknown) {
  publishFrame(quizRoomChannel(roomCode), message);
}

function sendToClient(ws: WebSocket, message: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

function sanitizeQuestionsForPlayers(questions: LiveQuestionItem[]) {
  return questions.map((q, idx) => ({
    questionIndex: idx,
    question: q.question,
    options: q.options,
    timeLimit: typeof q.timeLimit === "number" && q.timeLimit > 0 ? q.timeLimit : 30,
    points: typeof q.points === "number" && q.points > 0 ? q.points : 1000,
    topicTag: q.topicTag || null,
  }));
}

function buildLiveLeaderboardFromState(state: RoomState) {
  const byKey = new Map<
    string,
    {
      id?: number;
      displayName: string;
      score: number;
      userId?: number;
      streak: number;
      lives: number | null;
      eliminated: boolean;
      answeredCount: number;
    }
  >();

  for (const [, info] of state.sockets.entries()) {
    if (info.isHost) continue;
    const key = info.id ? `p:${info.id}` : `n:${info.displayName}`;
    byKey.set(key, {
      id: info.id,
      displayName: info.displayName,
      score: info.score,
      userId: info.userId,
      streak: info.streak,
      lives: info.lives,
      eliminated: info.eliminated,
      answeredCount: info.answeredCount,
    });
  }

  return Array.from(byKey.values()).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.answeredCount - a.answeredCount;
  });
}

async function fetchDbLeaderboard(sessionId: number, state: RoomState) {
  const rows = await prisma.quizLiveParticipant.findMany({
    where: { sessionId },
    orderBy: [{ score: "desc" }, { id: "asc" }],
    select: {
      id: true,
      displayName: true,
      score: true,
      userId: true,
      streak: true,
      lives: true,
    },
  });

  // Overlay latest in-memory counters (score/streak/lives/answeredCount) to avoid async DB race
  const liveById = new Map<number, ParticipantInfo>();
  for (const [, info] of state.sockets.entries()) {
    if (!info.isHost && info.id) liveById.set(info.id, info);
  }

  return rows
    .map((r) => {
      const live = liveById.get(r.id);
      const score = live ? Math.max(r.score, live.score) : r.score;
      const streak = live ? live.streak : r.streak;
      const lives = live ? live.lives : r.lives;
      const eliminated = state.mode === "SURVIVAL" && typeof lives === "number" && lives <= 0;
      const answeredCount = live ? live.answeredCount : 0;
      return {
        id: r.id,
        displayName: r.displayName,
        score,
        userId: r.userId ?? undefined,
        streak,
        lives,
        eliminated,
        answeredCount,
      };
    })
    .sort((a, b) => b.score - a.score);
}

function getActiveEligiblePlayers(state: RoomState): ParticipantInfo[] {
  const seen = new Set<number>();
  const players: ParticipantInfo[] = [];
  for (const [, info] of state.sockets.entries()) {
    if (info.isHost) continue;
    if (state.mode === "SURVIVAL" && info.eliminated) continue;
    if (info.id) {
      if (seen.has(info.id)) continue;
      seen.add(info.id);
    }
    players.push(info);
  }
  return players;
}

function getAnsweredEligibleCount(state: RoomState, questionIndex: number): number {
  let count = 0;
  const seen = new Set<number>();
  for (const [sock, info] of state.sockets.entries()) {
    if (info.isHost) continue;
    if (state.mode === "SURVIVAL" && info.eliminated) continue;
    if (info.id) {
      if (seen.has(info.id)) continue;
      seen.add(info.id);
      if (state.answeredParticipants.get(info.id)?.has(questionIndex)) {
        count++;
      }
    } else if (state.answeredQuestions.get(sock)?.has(questionIndex)) {
      count++;
    }
  }
  return count;
}

function computeSpeedScore(maxPoints: number, elapsedMs: number, timeLimitSec: number, newStreak: number): number {
  const safeMax = maxPoints > 0 ? maxPoints : 1000;
  const totalMs = Math.max(1000, (timeLimitSec > 0 ? timeLimitSec : 30) * 1000);
  const speedRatio = Math.max(0, Math.min(1, 1 - elapsedMs / totalMs));
  const basePoints = Math.round(safeMax * (0.5 + 0.5 * speedRatio));
  const streakBonus = newStreak >= 3 ? Math.min(300, (newStreak - 2) * 100) : 0;
  return basePoints + streakBonus;
}

async function finishActiveQuestion(roomCode: string, sessionId: number, questionIndex: number) {
  const state = getRoomState(roomCode);
  if (state.status !== "QUESTION_ACTIVE" || state.currentQuestionIndex !== questionIndex) return;

  clearRoomTimers(state);
  state.status = "QUESTION_RESULTS";

  const q = state.questions?.[questionIndex];
  if (!q) return;

  // In SURVIVAL mode, non-responders who were still alive lose 1 life on timeout
  if (state.mode === "SURVIVAL") {
    const penalizedIds = new Set<number>();
    for (const [sock, info] of state.sockets.entries()) {
      if (info.isHost || info.eliminated) continue;
      const alreadyAnswered = info.id
        ? Boolean(state.answeredParticipants.get(info.id)?.has(questionIndex))
        : Boolean(state.answeredQuestions.get(sock)?.has(questionIndex));
      if (!alreadyAnswered) {
        if (info.id && penalizedIds.has(info.id)) continue;
        if (info.id) penalizedIds.add(info.id);
        info.streak = 0;
        if (typeof info.lives === "number") {
          info.lives = Math.max(0, info.lives - 1);
          info.eliminated = info.lives <= 0;
        }
        sendToClient(sock, {
          type: "answer_result",
          payload: {
            correct: false,
            pointsEarned: 0,
            correctIndex: q.correctIndex,
            streak: 0,
            lives: info.lives,
            eliminated: info.eliminated,
            timedOut: true,
          },
        });
        if (info.id) {
          const logs = state.answerLogs.get(info.id) ?? [];
          logs.push({ questionIndex, selectedIndex: null, correct: false, pointsEarned: 0 });
          state.answerLogs.set(info.id, logs);
          prisma.quizLiveParticipant
            .update({
              where: { id: info.id },
              data: {
                streak: 0,
                lives: info.lives,
                answers: logs as unknown as any,
              },
            })
            .catch((err) => console.error("Error updating survival timeout:", err));
        }
      }
    }
  }

  prisma.quizLiveSession
    .update({
      where: { roomCode },
      data: { status: "QUESTION_RESULTS" },
    })
    .catch((err) => console.error("Error setting QUESTION_RESULTS:", err));

  const leaderboard = await fetchDbLeaderboard(sessionId, state);

  broadcastToRoom(roomCode, {
    type: "question_results",
    payload: {
      questionIndex,
      correctIndex: q.correctIndex,
      explanation: q.explanation || null,
      topicTag: q.topicTag || null,
      distribution: [...state.optionCounts],
      leaderboard,
    },
  });
}

async function finishQuizSession(roomCode: string, sessionId: number) {
  const state = getRoomState(roomCode);
  clearRoomTimers(state);
  state.status = "FINISHED";

  await prisma.quizLiveSession
    .update({
      where: { roomCode },
      data: { status: "FINISHED" },
    })
    .catch((err) => console.error("Error setting FINISHED:", err));

  // Flush in-memory answer logs for participants
  for (const [pId, logs] of state.answerLogs.entries()) {
    prisma.quizLiveParticipant
      .update({
        where: { id: pId },
        data: { answers: logs as unknown as any, completedAt: new Date() },
      })
      .catch(() => {});
  }

  const leaderboard = await fetchDbLeaderboard(sessionId, state);
  const questionsSummary = (state.questions || []).map((q, idx) => ({
    questionIndex: idx,
    question: q.question,
    options: q.options,
    correctIndex: q.correctIndex,
    explanation: q.explanation || null,
    topicTag: q.topicTag || null,
  }));

  broadcastToRoom(roomCode, {
    type: "quiz_finished",
    payload: {
      mode: state.mode,
      leaderboard,
      questions: questionsSummary,
    },
  });
}

function scheduleRaceBroadcast(roomCode: string, state: RoomState) {
  if (state.raceBroadcastTimer) return;
  state.raceBroadcastTimer = setTimeout(() => {
    state.raceBroadcastTimer = null;
    if (state.status !== "QUESTION_ACTIVE" || state.mode !== "SPRINT_60S") return;
    const elapsedSec = Math.floor((Date.now() - state.sprintStartTime) / 1000);
    const remainingSec = Math.max(0, state.sprintDurationSec - elapsedSec);
    broadcastToRoom(roomCode, {
      type: "race_update",
      payload: {
        leaderboard: buildLiveLeaderboardFromState(state),
        remainingSec,
        totalQuestions: state.questions?.length || 0,
      },
    });
  }, SPRINT_RACE_THROTTLE_MS);
}

async function sendNextQuestion(roomCode: string, session: { id: number; questions: unknown }, questionIndex: number) {
  const state = getRoomState(roomCode);
  const questions =
    state.questions && state.questions.length > 0
      ? state.questions
      : ((session.questions as LiveQuestionItem[]) || []);
  state.questions = questions;
  state.status = "QUESTION_ACTIVE";
  state.currentQuestionIndex = questionIndex;
  state.questionStartTime = Date.now();
  state.optionCounts = [0, 0, 0, 0];

  const q = questions[questionIndex];
  if (!q) return;

  const timeLimit = typeof q.timeLimit === "number" && q.timeLimit > 0 ? q.timeLimit : 30;
  const points = typeof q.points === "number" && q.points > 0 ? q.points : 1000;

  broadcastToRoom(roomCode, {
    type: "new_question",
    payload: {
      questionIndex,
      question: q.question,
      options: q.options,
      timeLimit,
      points,
      topicTag: q.topicTag || null,
      totalQuestions: questions.length,
    },
  });

  // Send immediate 0/N progress pulse so host displays accurate active player count
  const totalActive = getActiveEligiblePlayers(state).length;
  broadcastToRoom(roomCode, {
    type: "answer_progress",
    payload: {
      questionIndex,
      answeredCount: 0,
      totalActive,
    },
  });

  clearRoomTimers(state);
  const timer = setTimeout(() => {
    void finishActiveQuestion(roomCode, session.id, questionIndex);
  }, timeLimit * 1000);
  state.timers.push(timer);
}

async function startSprint60s(roomCode: string, session: { id: number; questions: unknown }) {
  const state = getRoomState(roomCode);
  const questions =
    state.questions && state.questions.length > 0
      ? state.questions
      : ((session.questions as LiveQuestionItem[]) || []);
  state.questions = questions;
  state.status = "QUESTION_ACTIVE";
  state.currentQuestionIndex = 0;
  state.sprintStartTime = Date.now();
  state.sprintDurationSec = state.config.sprintDurationSec ?? 60;
  state.answeredQuestions.clear();
  state.answeredParticipants.clear();
  state.answerLogs.clear();

  for (const [, info] of state.sockets.entries()) {
    if (!info.isHost) {
      info.score = 0;
      info.streak = 0;
      info.answeredCount = 0;
    }
  }

  broadcastToRoom(roomCode, {
    type: "sprint_started",
    payload: {
      durationSec: state.sprintDurationSec,
      startedAt: state.sprintStartTime,
      totalQuestions: questions.length,
      questions: sanitizeQuestionsForPlayers(questions),
    },
  });

  clearRoomTimers(state);
  const timer = setTimeout(() => {
    void finishQuizSession(roomCode, session.id);
  }, state.sprintDurationSec * 1000);
  state.timers.push(timer);
}

/**
 * Purges in-memory room runtime state when a session is reset via REST (`PATCH /:roomCode/reset/`).
 */
export function resetRoomRuntimeState(rawRoomCode: string): void {
  const roomCode = (rawRoomCode || "").toUpperCase().trim();
  const state = roomStates.get(roomCode);
  if (!state) return;
  clearRoomTimers(state);
  state.answeredQuestions.clear();
  state.answeredParticipants.clear();
  state.answerLogs.clear();
  state.optionCounts = [0, 0, 0, 0];
  state.status = "WAITING";
  state.currentQuestionIndex = -1;
  state.questionStartTime = 0;
  state.sprintStartTime = 0;
  for (const [, info] of state.sockets.entries()) {
    info.score = 0;
    info.streak = 0;
    info.answeredCount = 0;
    info.lives = state.mode === "SURVIVAL" ? (state.config.initialLives ?? 3) : null;
    info.eliminated = false;
  }
  broadcastToRoom(roomCode, {
    type: "quiz_stopped",
    payload: { participants: [] },
  });
  if (state.sockets.size === 0) {
    roomStates.delete(roomCode);
  }
}

async function resolveUpgradeUserId(request: IncomingMessage): Promise<{ ok: boolean; userId: number | null }> {
  const url = new URL(request.url ?? "", "http://localhost");
  const ticket = url.searchParams.get("ticket");
  let candidateId: number | null = null;

  if (ticket) {
    candidateId = await consumeWsTicket(ticket);
    if (!candidateId) return { ok: false, userId: null };
  } else {
    const token = bearerToken(request.headers.authorization) ?? url.searchParams.get("token");
    if (!token) return { ok: true, userId: null }; // Anonymous guest participant
    try {
      candidateId = verifyToken(token, "access").user_id;
    } catch {
      return { ok: false, userId: null };
    }
  }

  const user = await prisma.user.findUnique({
    where: { id: candidateId },
    select: { id: true, isActive: true },
  });
  if (!user?.isActive) return { ok: false, userId: null };
  return { ok: true, userId: user.id };
}

export async function handleQuizLiveUpgrade(
  request: IncomingMessage,
  socket: any,
  head: Buffer,
  wss: WebSocketServer,
  rawRoomCode: string,
): Promise<void> {
  const roomCode = (rawRoomCode || "").toUpperCase().trim();
  const session = roomCode
    ? await prisma.quizLiveSession.findUnique({ where: { roomCode }, select: { id: true } })
    : null;

  if (!session) {
    socket.write("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
    socket.destroy();
    return;
  }

  const auth = await resolveUpgradeUserId(request);
  if (!auth.ok) {
    socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
    socket.destroy();
    return;
  }

  wss.handleUpgrade(request, socket, head, (ws) => {
    wss.emit("connection", ws, request, roomCode, auth.userId);
  });
}

quizLiveWss.on(
  "connection",
  (ws: LiveSocket, _request: IncomingMessage, rawRoomCode: string, authenticatedUserId: number | null = null) => {
    let participantId: number | undefined;
    const verifiedUserId = authenticatedUserId;
    const roomCode = (rawRoomCode || "").toUpperCase().trim();
    const unsubscribeRedis = subscribe(quizRoomChannel(roomCode), ws);

    ws.isAlive = true;
    ws.on("pong", () => {
      ws.isAlive = true;
    });

    ws.on("message", async (data: string) => {
      try {
        const parsed = JSON.parse(data.toString());
        const type = parsed.type;
        const payload = parsed.payload || {};

        const state = getRoomState(roomCode);

        if (type === "join") {
          const { displayName, role, guestToken } = payload;
          const session = await prisma.quizLiveSession.findUnique({ where: { roomCode } });

          if (!session) {
            sendToClient(ws, { type: "error", payload: { message: "Room not found" } });
            return;
          }

          state.sessionId = session.id;
          state.hostId = session.hostId;
          state.title = session.title;
          state.mode = normalizeMode(session.mode);
          state.config = parseRoomConfig(session.config);
          state.status = session.status as RoomState["status"];
          state.questions = (session.questions as unknown as LiveQuestionItem[]) || [];
          if (state.currentQuestionIndex === -1 && session.currentQuestionIndex >= 0) {
            state.currentQuestionIndex = session.currentQuestionIndex;
          }

          const isVerifiedHost = verifiedUserId !== null && session.hostId === verifiedUserId;
          if (role === "host" && !isVerifiedHost) {
            sendToClient(ws, { type: "error", payload: { message: "Only the session host can join as host" } });
            return;
          }

          const isHost = isVerifiedHost && role !== "participant";
          const parsedUserId = verifiedUserId;

          if (isHost) {
            state.hostSocket = ws;
            state.sockets.set(ws, {
              userId: parsedUserId ?? undefined,
              displayName:
                typeof displayName === "string" && displayName.trim() ? displayName.trim().slice(0, 30) : "Hôte",
              score: 0,
              streak: 0,
              lives: null,
              eliminated: false,
              answeredCount: 0,
              isHost: true,
            });
            sendToClient(ws, {
              type: "connected",
              payload: { roomCode, sessionId: session.id, mode: state.mode, config: state.config },
            });

            const allParticipants = await fetchDbLeaderboard(session.id, state);
            sendToClient(ws, {
              type: "participants_update",
              payload: { participants: allParticipants },
            });

            // Host reconnection recovery
            if (state.status === "QUESTION_ACTIVE" && state.mode === "SPRINT_60S") {
              const elapsedSec = state.sprintStartTime ? Math.floor((Date.now() - state.sprintStartTime) / 1000) : 0;
              const remainingSec = Math.max(1, state.sprintDurationSec - elapsedSec);
              sendToClient(ws, {
                type: "sprint_started",
                payload: {
                  durationSec: remainingSec,
                  startedAt: Date.now(),
                  totalQuestions: state.questions.length,
                  questions: sanitizeQuestionsForPlayers(state.questions),
                },
              });
            } else if (state.status === "QUESTION_ACTIVE" && state.currentQuestionIndex >= 0) {
              const q = state.questions?.[state.currentQuestionIndex];
              if (q) {
                const elapsedSec = state.questionStartTime
                  ? Math.floor((Date.now() - state.questionStartTime) / 1000)
                  : 0;
                const remaining = Math.max(1, (q.timeLimit || 30) - elapsedSec);
                sendToClient(ws, {
                  type: "new_question",
                  payload: {
                    questionIndex: state.currentQuestionIndex,
                    question: q.question,
                    options: q.options,
                    timeLimit: remaining,
                    points: q.points || 1000,
                    topicTag: q.topicTag || null,
                    totalQuestions: state.questions.length,
                  },
                });
                sendToClient(ws, {
                  type: "answer_progress",
                  payload: {
                    questionIndex: state.currentQuestionIndex,
                    answeredCount: getAnsweredEligibleCount(state, state.currentQuestionIndex),
                    totalActive: getActiveEligiblePlayers(state).length,
                  },
                });
              }
            } else if (state.status === "QUESTION_RESULTS" && state.currentQuestionIndex >= 0) {
              const q = state.questions?.[state.currentQuestionIndex];
              if (q) {
                sendToClient(ws, {
                  type: "new_question",
                  payload: {
                    questionIndex: state.currentQuestionIndex,
                    question: q.question,
                    options: q.options,
                    timeLimit: 0,
                    points: q.points || 1000,
                    topicTag: q.topicTag || null,
                    totalQuestions: state.questions.length,
                  },
                });
                sendToClient(ws, {
                  type: "question_results",
                  payload: {
                    questionIndex: state.currentQuestionIndex,
                    correctIndex: q.correctIndex,
                    explanation: q.explanation || null,
                    topicTag: q.topicTag || null,
                    distribution: [...state.optionCounts],
                    leaderboard: allParticipants,
                  },
                });
              }
            }
            return;
          }

          // Participant join — prevent homonymous guest collision via guestToken
          const safeDisplayName =
            displayName && typeof displayName === "string" && displayName.trim()
              ? displayName.trim().slice(0, 30)
              : parsedUserId
                ? `Joueur #${parsedUserId}`
                : "Joueur";
          const safeGuestToken =
            !parsedUserId && typeof guestToken === "string" && guestToken.trim().length >= 8
              ? guestToken.trim().slice(0, 64)
              : null;

          let participant = parsedUserId
            ? await prisma.quizLiveParticipant.findFirst({
                where: { sessionId: session.id, userId: parsedUserId },
              })
            : safeGuestToken
              ? await prisma.quizLiveParticipant.findFirst({
                  where: { sessionId: session.id, guestToken: safeGuestToken },
                })
              : await prisma.quizLiveParticipant.findFirst({
                  where: { sessionId: session.id, userId: null, guestToken: null, displayName: safeDisplayName },
                });

          const initialLives = state.mode === "SURVIVAL" ? (state.config.initialLives ?? 3) : null;

          if (!participant) {
            // If another guest already took the exact displayName, append a subtle differentiator
            let finalDisplayName = safeDisplayName;
            if (!parsedUserId && safeGuestToken) {
              const sameNameCount = await prisma.quizLiveParticipant.count({
                where: { sessionId: session.id, displayName: safeDisplayName },
              });
              if (sameNameCount > 0) {
                finalDisplayName = `${safeDisplayName.slice(0, 25)} #${sameNameCount + 1}`;
              }
            }

            participant = await prisma.quizLiveParticipant.create({
              data: {
                sessionId: session.id,
                userId: parsedUserId,
                guestToken: safeGuestToken,
                displayName: finalDisplayName,
                lives: initialLives,
              },
            });
          } else if (participant.displayName !== safeDisplayName && !parsedUserId && safeGuestToken) {
            // Keep existing displayName on reconnection
          }

          participantId = participant.id;
          const effectiveLives =
            state.mode === "SURVIVAL"
              ? typeof participant.lives === "number"
                ? participant.lives
                : initialLives
              : null;
          const existingLogs = Array.isArray(participant.answers)
            ? (participant.answers as unknown as ParticipantAnswerLog[])
            : [];
          if (!state.answerLogs.has(participant.id)) {
            state.answerLogs.set(participant.id, existingLogs);
          }

          state.sockets.set(ws, {
            userId: parsedUserId ?? undefined,
            guestToken: safeGuestToken ?? undefined,
            displayName: participant.displayName,
            score: participant.score,
            streak: participant.streak,
            lives: effectiveLives,
            eliminated: state.mode === "SURVIVAL" && typeof effectiveLives === "number" && effectiveLives <= 0,
            answeredCount: existingLogs.length,
            id: participant.id,
          });

          sendToClient(ws, {
            type: "connected",
            payload: {
              roomCode,
              sessionId: session.id,
              participantId: participant.id,
              displayName: participant.displayName,
              mode: state.mode,
              config: state.config,
              lives: effectiveLives,
            },
          });

          const allParticipants = await fetchDbLeaderboard(session.id, state);
          broadcastToRoom(roomCode, {
            type: "participants_update",
            payload: { participants: allParticipants },
          });

          // Seamless participant reconnection recovery
          if (state.status === "QUESTION_ACTIVE" && state.mode === "SPRINT_60S") {
            const elapsedSec = state.sprintStartTime ? Math.floor((Date.now() - state.sprintStartTime) / 1000) : 0;
            const remainingSec = Math.max(1, state.sprintDurationSec - elapsedSec);
            sendToClient(ws, {
              type: "sprint_started",
              payload: {
                durationSec: remainingSec,
                startedAt: Date.now(),
                totalQuestions: state.questions.length,
                questions: sanitizeQuestionsForPlayers(state.questions),
              },
            });
          } else if (state.status === "QUESTION_ACTIVE" && state.currentQuestionIndex >= 0) {
            const q = state.questions?.[state.currentQuestionIndex];
            if (q) {
              const elapsedSec = state.questionStartTime
                ? Math.floor((Date.now() - state.questionStartTime) / 1000)
                : 0;
              const remaining = Math.max(1, (q.timeLimit || 30) - elapsedSec);
              sendToClient(ws, {
                type: "new_question",
                payload: {
                  questionIndex: state.currentQuestionIndex,
                  question: q.question,
                  options: q.options,
                  timeLimit: remaining,
                  points: q.points || 1000,
                  topicTag: q.topicTag || null,
                  totalQuestions: state.questions.length,
                },
              });
            }
          } else if (state.status === "QUESTION_RESULTS" && state.currentQuestionIndex >= 0) {
            const q = state.questions?.[state.currentQuestionIndex];
            if (q) {
              sendToClient(ws, {
                type: "new_question",
                payload: {
                  questionIndex: state.currentQuestionIndex,
                  question: q.question,
                  options: q.options,
                  timeLimit: 0,
                  points: q.points || 1000,
                  topicTag: q.topicTag || null,
                  totalQuestions: state.questions.length,
                },
              });
              sendToClient(ws, {
                type: "question_results",
                payload: {
                  questionIndex: state.currentQuestionIndex,
                  correctIndex: q.correctIndex,
                  explanation: q.explanation || null,
                  topicTag: q.topicTag || null,
                  distribution: [...state.optionCounts],
                  leaderboard: allParticipants,
                },
              });
            }
          } else if (state.status === "FINISHED") {
            const questionsSummary = (state.questions || []).map((q, idx) => ({
              questionIndex: idx,
              question: q.question,
              options: q.options,
              correctIndex: q.correctIndex,
              explanation: q.explanation || null,
              topicTag: q.topicTag || null,
            }));
            sendToClient(ws, {
              type: "quiz_finished",
              payload: {
                mode: state.mode,
                leaderboard: allParticipants,
                questions: questionsSummary,
              },
            });
          }
        } else if (type === "start_countdown") {
          if (!isHostAuthorized(ws, state, verifiedUserId)) {
            sendToClient(ws, { type: "error", payload: { message: "Only the host can start the countdown" } });
            return;
          }
          broadcastToRoom(roomCode, {
            type: "countdown_started",
            payload: { duration: 3 },
          });
        } else if (type === "start_quiz") {
          if (!isHostAuthorized(ws, state, verifiedUserId)) {
            sendToClient(ws, { type: "error", payload: { message: "Only the host can start the quiz" } });
            return;
          }
          const session = await prisma.quizLiveSession.findUnique({ where: { roomCode } });
          if (!session) return;

          state.sessionId = session.id;
          state.mode = normalizeMode(session.mode);
          state.config = parseRoomConfig(session.config);
          state.questions = (session.questions as unknown as LiveQuestionItem[]) || [];
          state.status = "QUESTION_ACTIVE";
          state.currentQuestionIndex = 0;
          state.answeredQuestions.clear();
          state.answeredParticipants.clear();
          state.answerLogs.clear();

          const initialLives = state.mode === "SURVIVAL" ? (state.config.initialLives ?? 3) : null;
          for (const [, info] of state.sockets.entries()) {
            if (!info.isHost) {
              info.score = 0;
              info.streak = 0;
              info.lives = initialLives;
              info.eliminated = false;
              info.answeredCount = 0;
            }
          }

          await prisma.quizLiveParticipant
            .updateMany({
              where: { sessionId: session.id },
              data: { score: 0, streak: 0, lives: initialLives, answers: [] as unknown as any, completedAt: null },
            })
            .catch((err) => console.error("Error resetting participants on start:", err));

          prisma.quizLiveSession
            .update({
              where: { roomCode },
              data: { status: "QUESTION_ACTIVE", currentQuestionIndex: 0 },
            })
            .catch((err) => console.error("Error setting session QUESTION_ACTIVE:", err));

          if (state.mode === "SPRINT_60S") {
            await startSprint60s(roomCode, session);
          } else {
            await sendNextQuestion(roomCode, session, 0);
          }
        } else if (type === "reveal_now") {
          if (!isHostAuthorized(ws, state, verifiedUserId)) {
            sendToClient(ws, { type: "error", payload: { message: "Only the host can reveal results" } });
            return;
          }
          if (state.status === "QUESTION_ACTIVE" && state.sessionId) {
            if (state.mode === "SPRINT_60S") {
              await finishQuizSession(roomCode, state.sessionId);
            } else if (state.currentQuestionIndex >= 0) {
              await finishActiveQuestion(roomCode, state.sessionId, state.currentQuestionIndex);
            }
          }
        } else if (type === "submit_sprint_answer") {
          if (state.mode !== "SPRINT_60S" || state.status !== "QUESTION_ACTIVE") return;
          const qIdx = Number(payload.questionIndex);
          const selectedIndex = Number(payload.selectedIndex);
          const questions = state.questions || [];
          const q = questions[qIdx];
          if (!q || isNaN(qIdx) || isNaN(selectedIndex) || selectedIndex < 0 || selectedIndex > 3) return;

          const answered = state.answeredQuestions.get(ws) ?? new Set<number>();
          if (answered.has(qIdx)) return;
          if (participantId) {
            const pAnswered = state.answeredParticipants.get(participantId) ?? new Set<number>();
            if (pAnswered.has(qIdx)) return;
            pAnswered.add(qIdx);
            state.answeredParticipants.set(participantId, pAnswered);
          }
          answered.add(qIdx);
          state.answeredQuestions.set(ws, answered);

          const isCorrect = q.correctIndex === selectedIndex;
          const currentInfo = state.sockets.get(ws);
          let pointsEarned = 0;
          let newStreak = 0;

          if (currentInfo) {
            currentInfo.answeredCount += 1;
            if (isCorrect) {
              newStreak = currentInfo.streak + 1;
              currentInfo.streak = newStreak;
              const basePts = typeof q.points === "number" && q.points > 0 ? q.points : 1000;
              const streakBonus = newStreak >= 3 ? Math.min(300, (newStreak - 2) * 100) : 0;
              pointsEarned = basePts + streakBonus;
              currentInfo.score += pointsEarned;
            } else {
              currentInfo.streak = 0;
            }
          }

          const elapsedMs = Date.now() - state.sprintStartTime;
          if (participantId) {
            const logs = state.answerLogs.get(participantId) ?? [];
            logs.push({ questionIndex: qIdx, selectedIndex, correct: isCorrect, pointsEarned, elapsedMs });
            state.answerLogs.set(participantId, logs);

            prisma.quizLiveParticipant
              .update({
                where: { id: participantId },
                data: {
                  score: currentInfo?.score ?? 0,
                  streak: newStreak,
                  answers: logs as unknown as any,
                },
              })
              .catch((err) => console.error("Error saving sprint score:", err));
          }

          sendToClient(ws, {
            type: "sprint_answer_result",
            payload: {
              questionIndex: qIdx,
              correct: isCorrect,
              correctIndex: q.correctIndex,
              pointsEarned,
              explanation: q.explanation || null,
              streak: newStreak,
              totalScore: currentInfo?.score ?? 0,
              answeredCount: currentInfo?.answeredCount ?? 0,
            },
          });

          scheduleRaceBroadcast(roomCode, state);

          // If all active players have completed every question, finish sprint early
          const activePlayers = getActiveEligiblePlayers(state);
          if (
            activePlayers.length > 0 &&
            state.sessionId &&
            activePlayers.every((p) => p.answeredCount >= questions.length)
          ) {
            clearRoomTimers(state);
            const sessionId = state.sessionId;
            const earlyTimer = setTimeout(() => {
              void finishQuizSession(roomCode, sessionId);
            }, EARLY_FINISH_DELAY_MS);
            state.timers.push(earlyTimer);
          }
        } else if (type === "submit_answer") {
          const { questionIndex, selectedIndex } = payload;
          if (
            state.mode === "SPRINT_60S" ||
            state.currentQuestionIndex !== questionIndex ||
            state.status !== "QUESTION_ACTIVE"
          ) {
            return;
          }
          if (typeof selectedIndex !== "number" || selectedIndex < 0 || selectedIndex > 3) return;

          const answered = state.answeredQuestions.get(ws) ?? new Set<number>();
          if (answered.has(questionIndex)) return;
          if (participantId) {
            const pAnswered = state.answeredParticipants.get(participantId) ?? new Set<number>();
            if (pAnswered.has(questionIndex)) return;
            pAnswered.add(questionIndex);
            state.answeredParticipants.set(participantId, pAnswered);
          }
          answered.add(questionIndex);
          state.answeredQuestions.set(ws, answered);

          const questions = state.questions || [];
          const q = questions[questionIndex];
          if (!q) return;

          const currentInfo = state.sockets.get(ws);
          const isGhost = state.mode === "SURVIVAL" && Boolean(currentInfo?.eliminated);
          const isCorrect = q.correctIndex === selectedIndex;

          // Record distribution for non-ghost responses
          if (!isGhost && selectedIndex >= 0 && selectedIndex < 4) {
            state.optionCounts[selectedIndex] = (state.optionCounts[selectedIndex] || 0) + 1;
          }

          const elapsedMs = Math.max(0, Date.now() - state.questionStartTime);
          const timeLimit = typeof q.timeLimit === "number" && q.timeLimit > 0 ? q.timeLimit : 30;
          const maxPoints = typeof q.points === "number" && q.points > 0 ? q.points : 1000;

          let points = 0;
          let newStreak = 0;
          let livesLeft = currentInfo?.lives ?? null;
          let nowEliminated = isGhost;

          if (currentInfo) {
            currentInfo.answeredCount += 1;
            if (!isGhost) {
              if (isCorrect) {
                newStreak = currentInfo.streak + 1;
                currentInfo.streak = newStreak;
                points = computeSpeedScore(maxPoints, elapsedMs, timeLimit, newStreak);
                currentInfo.score += points;
              } else {
                currentInfo.streak = 0;
                newStreak = 0;
                if (state.mode === "SURVIVAL" && typeof currentInfo.lives === "number") {
                  currentInfo.lives = Math.max(0, currentInfo.lives - 1);
                  livesLeft = currentInfo.lives;
                  currentInfo.eliminated = currentInfo.lives <= 0;
                  nowEliminated = currentInfo.eliminated;
                }
              }
            }
          }

          sendToClient(ws, {
            type: "answer_result",
            payload: {
              correct: isCorrect,
              pointsEarned: points,
              correctIndex: q.correctIndex,
              streak: newStreak,
              lives: livesLeft,
              eliminated: nowEliminated,
              isGhost,
            },
          });

          if (participantId) {
            const logs = state.answerLogs.get(participantId) ?? [];
            logs.push({ questionIndex, selectedIndex, correct: isCorrect, pointsEarned: points, elapsedMs });
            state.answerLogs.set(participantId, logs);

            prisma.quizLiveParticipant
              .update({
                where: { id: participantId },
                data: {
                  score: currentInfo?.score ?? 0,
                  streak: newStreak,
                  ...(state.mode === "SURVIVAL" ? { lives: livesLeft } : {}),
                  answers: logs as unknown as any,
                },
              })
              .catch((err) => console.error("Error saving participant score:", err));
          }

          // Broadcast live progress count to host & room
          const totalActive = getActiveEligiblePlayers(state).length;
          const answeredCount = getAnsweredEligibleCount(state, questionIndex);
          broadcastToRoom(roomCode, {
            type: "answer_progress",
            payload: {
              questionIndex,
              answeredCount,
              totalActive,
            },
          });

          // Auto-finish question early once 100% of active eligible players have answered
          if (totalActive > 0 && answeredCount >= totalActive && state.sessionId) {
            clearRoomTimers(state);
            const sessionId = state.sessionId;
            const earlyTimer = setTimeout(() => {
              void finishActiveQuestion(roomCode, sessionId, questionIndex);
            }, EARLY_FINISH_DELAY_MS);
            state.timers.push(earlyTimer);
          }
        } else if (type === "stop_quiz") {
          if (!isHostAuthorized(ws, state, verifiedUserId)) {
            sendToClient(ws, { type: "error", payload: { message: "Only the host can stop the quiz" } });
            return;
          }
          clearRoomTimers(state);
          state.answeredQuestions.clear();
          state.answeredParticipants.clear();
          state.answerLogs.clear();
          state.optionCounts = [0, 0, 0, 0];
          state.status = "WAITING";
          state.currentQuestionIndex = -1;

          const session = await prisma.quizLiveSession.findUnique({ where: { roomCode } });
          if (!session) return;

          const initialLives = state.mode === "SURVIVAL" ? (state.config.initialLives ?? 3) : null;

          await prisma.quizLiveSession.update({
            where: { roomCode },
            data: { status: "WAITING", currentQuestionIndex: 0 },
          });

          await prisma.quizLiveParticipant.updateMany({
            where: { sessionId: session.id },
            data: { score: 0, streak: 0, lives: initialLives, answers: [] as unknown as any, completedAt: null },
          });

          for (const [, info] of state.sockets.entries()) {
            info.score = 0;
            info.streak = 0;
            info.lives = initialLives;
            info.eliminated = false;
            info.answeredCount = 0;
          }

          const allParticipants = await fetchDbLeaderboard(session.id, state);
          broadcastToRoom(roomCode, {
            type: "quiz_stopped",
            payload: { participants: allParticipants },
          });
        } else if (type === "next_question") {
          if (!isHostAuthorized(ws, state, verifiedUserId)) {
            sendToClient(ws, { type: "error", payload: { message: "Only the host can go to the next question" } });
            return;
          }
          clearRoomTimers(state);
          state.answeredQuestions.clear();
          state.answeredParticipants.clear();

          const session = await prisma.quizLiveSession.findUnique({ where: { roomCode } });
          if (!session) return;
          state.sessionId = session.id;
          state.questions = (session.questions as unknown as LiveQuestionItem[]) || [];
          const questions = state.questions;
          const nextIndex =
            (state.currentQuestionIndex >= 0 ? state.currentQuestionIndex : session.currentQuestionIndex) + 1;

          // In SURVIVAL mode, end early if 0 survivors remain (or 1 survivor left in multi-player)
          const totalJoined = Array.from(state.sockets.values()).filter((i) => !i.isHost).length;
          const survivorsLeft = getActiveEligiblePlayers(state).length;
          const survivalEnded =
            state.mode === "SURVIVAL" &&
            totalJoined > 0 &&
            (survivorsLeft === 0 || (totalJoined >= 2 && survivorsLeft === 1));

          if (nextIndex >= questions.length || survivalEnded) {
            await finishQuizSession(roomCode, session.id);
          } else {
            state.status = "QUESTION_ACTIVE";
            state.currentQuestionIndex = nextIndex;

            prisma.quizLiveSession
              .update({
                where: { roomCode },
                data: { status: "QUESTION_ACTIVE", currentQuestionIndex: nextIndex },
              })
              .catch((err) => console.error("Error setting session QUESTION_ACTIVE:", err));

            await sendNextQuestion(roomCode, session, nextIndex);
          }
        } else if (type === "lobby_reaction") {
          const allowedEmojis = new Set(["🔥", "⚡", "🧠", "😂", "💀", "👏"]);
          const rawEmoji = typeof payload?.emoji === "string" ? payload.emoji.trim() : "";
          if (!allowedEmojis.has(rawEmoji)) return;

          const senderInfo = state.sockets.get(ws);
          const now = Date.now();
          const lastAt = (ws as unknown as { __lastReactionAt?: number }).__lastReactionAt ?? 0;
          if (now - lastAt < 350) return;
          (ws as unknown as { __lastReactionAt?: number }).__lastReactionAt = now;

          broadcastToRoom(roomCode, {
            type: "lobby_reaction",
            payload: {
              id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
              emoji: rawEmoji,
              senderName: senderInfo?.displayName?.slice(0, 20) || "",
            },
          });
        }
      } catch (err) {
        console.error("Quiz Live WS Error:", err);
      }
    });

    ws.on("close", () => {
      unsubscribeRedis();
      const state = getRoomState(roomCode);
      state.sockets.delete(ws);
      state.answeredQuestions.delete(ws);
      if (ws === state.hostSocket) {
        state.hostSocket = null;
      }
      if (state.sockets.size === 0) {
        clearRoomTimers(state);
        roomStates.delete(roomCode);
      }
    });

    ws.on("error", () => {
      unsubscribeRedis();
      ws.terminate();
    });
  },
);
