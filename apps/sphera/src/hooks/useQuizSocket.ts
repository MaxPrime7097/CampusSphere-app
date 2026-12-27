import { useState, useEffect, useCallback, useRef } from 'react';
import {
  getQuizSocketUrl,
  getToken,
  requestWsTicket,
  type QuizLiveConfig,
  type QuizLiveMode,
} from '../services/spheraApi';

const GUEST_TOKEN_KEY = 'sphera_live_guest_token';

export function getOrCreateQuizGuestToken(): string {
  try {
    const existing = localStorage.getItem(GUEST_TOKEN_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `g-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(GUEST_TOKEN_KEY, generated);
    return generated;
  } catch {
    return `g-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

export interface QuizLiveParticipant {
  id?: number;
  userId?: number;
  displayName: string;
  score: number;
  streak?: number;
  lives?: number | null;
  eliminated?: boolean;
  answeredCount?: number;
}

export interface CurrentQuestionData {
  question: string;
  options: string[];
  questionIndex: number;
  totalQuestions: number;
  timeLimit: number;
  points?: number;
  topicTag?: string | null;
  startTime?: number;
}

export interface AnswerResult {
  correct: boolean;
  correctIndex: number;
  pointsEarned: number;
  streak?: number;
  lives?: number | null;
  eliminated?: boolean;
  isGhost?: boolean;
  timedOut?: boolean;
}

export interface QuestionResults {
  questionIndex?: number;
  correctIndex: number;
  explanation?: string | null;
  topicTag?: string | null;
  distribution?: number[];
  leaderboard: QuizLiveParticipant[];
}

export interface AnswerProgress {
  questionIndex: number;
  answeredCount: number;
  totalActive: number;
}

export interface SprintQuestionItem {
  questionIndex: number;
  question: string;
  options: string[];
  timeLimit: number;
  points: number;
  topicTag: string | null;
}

export interface SprintStartData {
  durationSec: number;
  startedAt: number;
  totalQuestions: number;
  questions: SprintQuestionItem[];
}

export interface SprintAnswerResult {
  questionIndex: number;
  correct: boolean;
  correctIndex: number;
  pointsEarned: number;
  explanation: string | null;
  streak: number;
  totalScore: number;
  answeredCount: number;
}

export interface FinishedQuestionSummary {
  questionIndex: number;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string | null;
  topicTag: string | null;
}

export interface LobbyReactionEvent {
  id: string;
  emoji: string;
  senderName: string;
  x: number;
  createdAt: number;
}

export function useQuizSocket(roomCode: string | null) {
  const [participants, setParticipants] = useState<QuizLiveParticipant[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState<CurrentQuestionData | null>(null);
  const [answerResult, setAnswerResult] = useState<AnswerResult | null>(null);
  const [questionResults, setQuestionResults] = useState<QuestionResults | null>(null);
  const [answerProgress, setAnswerProgress] = useState<AnswerProgress | null>(null);
  const [leaderboard, setLeaderboard] = useState<QuizLiveParticipant[]>([]);
  const [status, setStatus] = useState<'connecting' | 'connected' | 'disconnected'>('disconnected');
  const [mode, setMode] = useState<QuizLiveMode>('CLASSIC');
  const [roomConfig, setRoomConfig] = useState<QuizLiveConfig>({});
  const [myParticipantId, setMyParticipantId] = useState<number | null>(null);
  const [myLives, setMyLives] = useState<number | null>(null);
  const [isEliminated, setIsEliminated] = useState(false);

  // Sprint 60s state
  const [sprintData, setSprintData] = useState<SprintStartData | null>(null);
  const [sprintAnswerResult, setSprintAnswerResult] = useState<SprintAnswerResult | null>(null);
  const [raceLeaderboard, setRaceLeaderboard] = useState<QuizLiveParticipant[]>([]);
  const [sprintRemainingSec, setSprintRemainingSec] = useState<number | null>(null);
  const [finishedQuestions, setFinishedQuestions] = useState<FinishedQuestionSummary[]>([]);

  const [countdownActive, setCountdownActive] = useState(false);
  const [reconnectExhausted, setReconnectExhausted] = useState(false);
  const [lobbyReactions, setLobbyReactions] = useState<LobbyReactionEvent[]>([]);

  const ws = useRef<WebSocket | null>(null);
  const reconnectCount = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxRetries = 4;
  const unmountedRef = useRef(false);

  const connect = useCallback(async () => {
    if (!roomCode || unmountedRef.current) return;

    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }

    if (ws.current) {
      ws.current.onopen = null;
      ws.current.onmessage = null;
      ws.current.onclose = null;
      ws.current.onerror = null;
      ws.current.close();
      ws.current = null;
    }

    setStatus('connecting');

    let ticket: string | null = null;
    if (getToken()) {
      try {
        ticket = await requestWsTicket();
      } catch {
        // Proceed without ticket (guest participant mode)
      }
    }
    if (unmountedRef.current) return;

    const url = getQuizSocketUrl(roomCode, ticket);
    const socket = new WebSocket(url);
    ws.current = socket;

    socket.onopen = () => {
      if (unmountedRef.current || ws.current !== socket) return;
      setStatus('connected');
      setReconnectExhausted(false);
      reconnectCount.current = 0;
    };

    socket.onmessage = (event) => {
      if (unmountedRef.current) return;
      try {
        let data = JSON.parse(event.data) as { type?: string; payload?: Record<string, unknown> } | string;
        if (typeof data === 'string') {
          try {
            data = JSON.parse(data) as { type?: string; payload?: Record<string, unknown> };
          } catch {
            return;
          }
        }
        if (!data || typeof data !== 'object') return;
        const payload = (data.payload ?? {}) as Record<string, unknown>;

        switch (data.type) {
          case 'connected':
            setStatus('connected');
            if (payload.mode === 'CLASSIC' || payload.mode === 'SPRINT_60S' || payload.mode === 'SURVIVAL') {
              setMode(payload.mode);
            }
            if (payload.config && typeof payload.config === 'object') {
              setRoomConfig(payload.config as QuizLiveConfig);
            }
            if (typeof payload.participantId === 'number') {
              setMyParticipantId(payload.participantId);
            }
            if (typeof payload.lives === 'number' || payload.lives === null) {
              const l = payload.lives as number | null;
              setMyLives(l);
              setIsEliminated(typeof l === 'number' && l <= 0);
            }
            break;
          case 'participants_update':
            setParticipants(Array.isArray(payload.participants) ? (payload.participants as QuizLiveParticipant[]) : []);
            break;
          case 'countdown_started':
            setCountdownActive(true);
            setIsEliminated(false);
            setFinishedQuestions([]);
            setSprintData(null);
            setSprintAnswerResult(null);
            setRaceLeaderboard([]);
            break;
          case 'new_question':
            setCountdownActive(false);
            setSprintData(null);
            setCurrentQuestion(payload as unknown as CurrentQuestionData);
            setAnswerResult(null);
            setQuestionResults(null);
            setAnswerProgress(null);
            break;
          case 'answer_progress':
            setAnswerProgress(payload as unknown as AnswerProgress);
            break;
          case 'answer_result': {
            const res = payload as unknown as AnswerResult;
            setAnswerResult(res);
            if (typeof res.lives === 'number' || res.lives === null) {
              setMyLives(res.lives);
            }
            if (typeof res.eliminated === 'boolean') {
              setIsEliminated(res.eliminated);
            }
            break;
          }
          case 'question_results': {
            const qRes = payload as unknown as QuestionResults;
            setQuestionResults(qRes);
            setLeaderboard(Array.isArray(qRes.leaderboard) ? qRes.leaderboard : []);
            break;
          }
          case 'sprint_started': {
            const sData = payload as unknown as SprintStartData;
            setCountdownActive(false);
            setCurrentQuestion(null);
            setQuestionResults(null);
            setAnswerResult(null);
            setSprintData(sData);
            setSprintRemainingSec(sData.durationSec);
            setSprintAnswerResult(null);
            setRaceLeaderboard([]);
            break;
          }
          case 'sprint_answer_result':
            setSprintAnswerResult(payload as unknown as SprintAnswerResult);
            break;
          case 'race_update':
            if (Array.isArray(payload.leaderboard)) {
              setRaceLeaderboard(payload.leaderboard as QuizLiveParticipant[]);
            }
            if (typeof payload.remainingSec === 'number') {
              setSprintRemainingSec(payload.remainingSec);
            }
            break;
          case 'quiz_finished':
            setLeaderboard(Array.isArray(payload.leaderboard) ? (payload.leaderboard as QuizLiveParticipant[]) : []);
            setFinishedQuestions(
              Array.isArray(payload.questions) ? (payload.questions as FinishedQuestionSummary[]) : [],
            );
            setCurrentQuestion(null);
            setSprintData(null);
            setStatus('connected');
            break;
          case 'quiz_stopped':
            setCountdownActive(false);
            setCurrentQuestion(null);
            setAnswerResult(null);
            setQuestionResults(null);
            setAnswerProgress(null);
            setSprintData(null);
            setSprintAnswerResult(null);
            setRaceLeaderboard([]);
            setLeaderboard([]);
            setFinishedQuestions([]);
            setIsEliminated(false);
            if (Array.isArray(payload.participants)) {
              setParticipants(payload.participants as QuizLiveParticipant[]);
            }
            break;
          case 'lobby_reaction': {
            const emoji = typeof payload.emoji === 'string' ? payload.emoji : '';
            if (!emoji) break;
            const id =
              typeof payload.id === 'string' && payload.id
                ? payload.id
                : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            const senderName = typeof payload.senderName === 'string' ? payload.senderName : '';
            const reactionItem: LobbyReactionEvent = {
              id,
              emoji,
              senderName,
              x: 12 + Math.random() * 76,
              createdAt: Date.now(),
            };
            setLobbyReactions((prev) => [...prev.slice(-23), reactionItem]);
            setTimeout(() => {
              setLobbyReactions((prev) => prev.filter((r) => r.id !== id));
            }, 2800);
            break;
          }
          case 'error':
            console.error('Quiz socket error:', payload.message);
            break;
        }
      } catch (err) {
        console.error('Error parsing WS message:', err);
      }
    };

    socket.onclose = () => {
      if (unmountedRef.current || ws.current !== socket) return;
      setStatus('disconnected');
      if (reconnectCount.current < maxRetries) {
        reconnectCount.current++;
        reconnectTimerRef.current = setTimeout(() => {
          reconnectTimerRef.current = null;
          if (!unmountedRef.current) {
            void connect();
          }
        }, Math.min(1000 * Math.pow(2, reconnectCount.current), 5000));
      } else {
        setReconnectExhausted(true);
      }
    };

    socket.onerror = (error) => {
      if (unmountedRef.current) return;
      console.error('WebSocket error:', error);
    };
  }, [roomCode]);

  const reconnect = useCallback(() => {
    if (unmountedRef.current || !roomCode) return;
    reconnectCount.current = 0;
    setReconnectExhausted(false);
    void connect();
  }, [roomCode, connect]);

  useEffect(() => {
    unmountedRef.current = false;
    if (roomCode) {
      reconnectCount.current = 0;
      setReconnectExhausted(false);
      void connect();
    }
    return () => {
      unmountedRef.current = true;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (ws.current) {
        ws.current.onopen = null;
        ws.current.onmessage = null;
        ws.current.onclose = null;
        ws.current.onerror = null;
        ws.current.close();
        ws.current = null;
      }
    };
  }, [roomCode, connect]);

  const sendMessage = useCallback((type: string, payload: Record<string, unknown> = {}) => {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify({ type, payload }));
    } else {
      console.error('WebSocket is not open');
    }
  }, []);

  const joinRoom = useCallback(
    (displayName: string, userId?: number, role: 'host' | 'participant' = 'participant') => {
      const guestToken = !userId && role === 'participant' ? getOrCreateQuizGuestToken() : undefined;
      sendMessage('join', { displayName, userId, role, ...(guestToken ? { guestToken } : {}) });
    },
    [sendMessage],
  );

  const startCountdown = useCallback(() => {
    sendMessage('start_countdown');
  }, [sendMessage]);

  const startQuiz = useCallback(() => {
    sendMessage('start_quiz');
  }, [sendMessage]);

  const stopQuiz = useCallback(() => {
    sendMessage('stop_quiz');
  }, [sendMessage]);

  const revealNow = useCallback(() => {
    sendMessage('reveal_now');
  }, [sendMessage]);

  const submitAnswer = useCallback(
    (questionIndex: number, selectedIndex: number, timeToAnswer: number) => {
      sendMessage('submit_answer', { questionIndex, selectedIndex, timeToAnswer });
    },
    [sendMessage],
  );

  const submitSprintAnswer = useCallback(
    (questionIndex: number, selectedIndex: number) => {
      sendMessage('submit_sprint_answer', { questionIndex, selectedIndex });
    },
    [sendMessage],
  );

  const nextQuestion = useCallback(() => {
    sendMessage('next_question');
  }, [sendMessage]);

  const sendLobbyReaction = useCallback(
    (emoji: string) => {
      sendMessage('lobby_reaction', { emoji });
    },
    [sendMessage],
  );

  return {
    participants,
    setParticipants,
    currentQuestion,
    answerResult,
    questionResults,
    answerProgress,
    leaderboard,
    status,
    mode,
    roomConfig,
    myParticipantId,
    myLives,
    isEliminated,
    sprintData,
    sprintAnswerResult,
    raceLeaderboard,
    sprintRemainingSec,
    finishedQuestions,
    lobbyReactions,
    reconnectExhausted,
    countdownActive,
    reconnect,
    joinRoom,
    startCountdown,
    startQuiz,
    stopQuiz,
    revealNow,
    submitAnswer,
    submitSprintAnswer,
    nextQuestion,
    sendLobbyReaction,
  };
}
