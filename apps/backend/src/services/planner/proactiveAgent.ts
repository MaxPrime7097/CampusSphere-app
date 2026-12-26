/**
 * Sphera Phase 4 — Proactive Companion Engine & Layer-3 Living Memory (`AgentInitiative`).
 *
 * Bridges reactive tools into a proactive study companion with strict cost & anti-nag guardrails:
 *   - Mode 1 ("Prêt en 1 clic", default for 100% of users): 0 $ AI wasted on load.
 *     Computes the single highest-value next initiative (missing tool on today's task,
 *     ready task, Exam Radar hotspot, uncrossed annale, imminent exam) and persists
 *     acceptance / 72h dismiss cooldowns in `agent_initiatives`.
 *   - Mode 2 ("Auto-préparation proactive", opt-in via `SpheraPreferences.proactivePrepEnabled`):
 *     Background job inspects pending tasks due today/tomorrow ONLY for users active
 *     within the last 48h, with remaining quota >= 2 and weekly auto-prep count below
 *     their configured cap (1–3/week), pre-generates missing flashcards/quiz, creates a
 *     `ready` initiative, and pushes a notification so the student starts with 0s wait.
 */

import { NotificationType, PushApp, type Prisma, StudyToolType } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { ApiError, badRequest, notFound } from "../../lib/errors.js";
import { encodeHashId } from "../../lib/hashids.js";
import { getWeekStartDate } from "../../lib/weekHelper.js";
import {
  getEffectiveQuota,
  refundGenerationQuota,
  reserveGenerationQuota,
} from "../../middleware/generationQuota.js";
import { generateAnnale, generateTool } from "../ai/index.js";
import { invalidateLearningMemoryCache } from "../ai/userContext.js";
import { createNotification } from "../notifications.js";
import { sendPushToUser } from "../push.js";
import {
  buildSubjectReferenceCourseText,
  invalidateSubjectInsights,
  type SubjectInsightsPayload,
} from "../sphera/subjectInsights.js";
import { daysBetweenIso, todayIsoDate } from "./revisionScheduler.js";

const INITIATIVE_COOLDOWN_MS = 72 * 60 * 60 * 1000;
const ACTIVE_USER_WINDOW_MS = 48 * 60 * 60 * 1000;
const MAX_PREP_PER_TICK = 10;

export type InitiativeKind =
  | "prep_tool_ready"
  | "prep_tool_prompt"
  | "daily_task"
  | "radar_hotspot"
  | "cross_annale"
  | "exam_countdown";

export interface InitiativeActionPayload {
  mode?: "generate_task_tool" | "cross_annale";
  toolType?: "flashcards" | "quiz";
  sessionId?: number;
  taskId?: number;
  subjectId?: number;
  annaleId?: number;
}

export interface CompanionInitiativeCandidate {
  kind: InitiativeKind;
  status: "pending" | "ready";
  title: string;
  message: string;
  ctaLabel: string;
  targetUrl: string | null;
  subjectId: number | null;
  sessionId: number | null;
  annaleId: number | null;
  taskId: number | null;
  actionPayload: InitiativeActionPayload | null;
  dedupKey: string;
}

export interface SerializedCompanionInitiative {
  id: number;
  kind: string;
  status: string;
  title: string;
  message: string;
  ctaLabel: string;
  targetUrl: string | null;
  subjectId: number | null;
  sessionId: number | null;
  annaleId: number | null;
  taskId: number | null;
  requiresGeneration: boolean;
  creditCost: number;
  createdAt: string;
  actedAt: string | null;
}

export interface CompanionBriefingResponse {
  initiative: SerializedCompanionInitiative | null;
  recentInitiatives: SerializedCompanionInitiative[];
  proactiveSettings: {
    enabled: boolean;
    weeklyCap: number;
    usedThisWeek: number;
  };
}

export interface BriefingSelectionInput {
  todayIso: string;
  dismissedKeys: Set<string>;
  readyInitiative?: {
    id: number;
    kind: string;
    status: string;
    title: string;
    message: string;
    ctaLabel: string;
    targetUrl: string | null;
    subjectId: number | null;
    sessionId: number | null;
    annaleId: number | null;
    taskId: number | null;
    dedupKey: string;
  } | null;
  todayTasks: Array<{
    id: number;
    label: string;
    actionType: string;
    scheduledDate: string;
    subjectId: number | null;
    subjectName: string | null;
    sessionId: number | null;
    sessionTitle: string | null;
    toolReady: boolean;
    hasUsableText: boolean;
  }>;
  subjects: Array<{
    id: number;
    name: string;
    examDate: string | null;
    coursesCount: number;
    insights: SubjectInsightsPayload | null;
  }>;
}

export function isSessionToolReady(
  actionType: string,
  session?: {
    toolTypes: string[];
    ficheContent?: unknown;
    content?: unknown;
    artefacts?: Array<{ type: string }>;
  } | null,
): boolean {
  if (!session) return false;
  const tools = new Set(session.toolTypes.map((t) => String(t).toLowerCase()));
  const artefacts = new Set((session.artefacts ?? []).map((a) => String(a.type).toLowerCase()));
  const contentObj = (session.content ?? {}) as Record<string, unknown>;
  if (actionType === "fiche" || actionType === "relecture") {
    return Boolean(session.ficheContent || contentObj.fiche || tools.has("fiche"));
  }
  if (actionType === "flashcards") {
    return Boolean(contentObj.flashcards || tools.has("flashcards") || artefacts.has("flashcards"));
  }
  if (actionType === "quiz") {
    return Boolean(contentObj.quiz || tools.has("quiz") || artefacts.has("quiz"));
  }
  return false;
}

/**
 * Pure deterministic selector (0 LLM call) choosing the single highest-value
 * proactive companion initiative while strictly respecting 72h dismissed dedup keys.
 */
export function selectTopCompanionInitiative(
  input: BriefingSelectionInput,
): CompanionInitiativeCandidate | null {
  const { todayIso, dismissedKeys, todayTasks, subjects } = input;

  // Priority 1: A tool that Sphera ALREADY auto-prepared in background (0s wait)
  if (input.readyInitiative && !dismissedKeys.has(input.readyInitiative.dedupKey)) {
    return {
      kind: "prep_tool_ready",
      status: "ready",
      title: input.readyInitiative.title,
      message: input.readyInitiative.message,
      ctaLabel: input.readyInitiative.ctaLabel,
      targetUrl: input.readyInitiative.targetUrl,
      subjectId: input.readyInitiative.subjectId,
      sessionId: input.readyInitiative.sessionId,
      annaleId: input.readyInitiative.annaleId,
      taskId: input.readyInitiative.taskId,
      actionPayload: null,
      dedupKey: input.readyInitiative.dedupKey,
    };
  }

  // Priority 2 (Mode 1 — Prêt en 1 clic): Today's task needs flashcards/quiz not yet generated
  for (const task of todayTasks) {
    if (
      (task.actionType === "flashcards" || task.actionType === "quiz") &&
      task.sessionId &&
      !task.toolReady &&
      task.hasUsableText
    ) {
      const dedupKey = `prep_prompt:${task.id}:${task.actionType}`;
      if (dismissedKeys.has(dedupKey)) continue;
      const toolLabel = task.actionType === "flashcards" ? "des flashcards" : "un quiz";
      const targetName = task.sessionTitle || task.label;
      return {
        kind: "prep_tool_prompt",
        status: "pending",
        title: `Préparer ta séance du jour`,
        message: `Ta séance prévue demande ${toolLabel} sur « ${targetName} »${task.subjectName ? ` (${task.subjectName})` : ""} — je les génère maintenant ?`,
        ctaLabel: "Générer & lancer (1 cr.)",
        targetUrl: `/sessions/${encodeHashId(task.sessionId) || task.sessionId}?tool=${task.actionType}`,
        subjectId: task.subjectId,
        sessionId: task.sessionId,
        annaleId: null,
        taskId: task.id,
        actionPayload: {
          mode: "generate_task_tool",
          toolType: task.actionType,
          sessionId: task.sessionId,
          taskId: task.id,
          ...(task.subjectId ? { subjectId: task.subjectId } : {}),
        },
        dedupKey,
      };
    }
  }

  // Priority 3: Today's pending revision task that is already ready to start
  for (const task of todayTasks) {
    const dedupKey = `daily_task:${task.id}:${todayIso}`;
    if (dismissedKeys.has(dedupKey)) continue;
    const isOverdue = task.scheduledDate < todayIso;
    const toolParam =
      task.actionType === "quiz" || task.actionType === "flashcards" ? task.actionType : "fiche";
    const targetUrl = task.sessionId
      ? `/sessions/${encodeHashId(task.sessionId) || task.sessionId}?tool=${toolParam}`
      : "/plan";
    return {
      kind: "daily_task",
      status: "pending",
      title: isOverdue
        ? `Séance à rattraper${task.subjectName ? ` · ${task.subjectName}` : ""}`
        : `Ta séance du jour${task.subjectName ? ` · ${task.subjectName}` : ""}`,
      message: task.label,
      ctaLabel: "Commencer",
      targetUrl,
      subjectId: task.subjectId,
      sessionId: task.sessionId,
      annaleId: null,
      taskId: task.id,
      actionPayload: null,
      dedupKey,
    };
  }

  // Priority 4: High-priority Exam Radar hotspot (falls in annales + weak/untested mastery)
  for (const subj of subjects) {
    const hotspot = subj.insights?.examRadar?.find((item) => item.priority === "high");
    if (!hotspot) continue;
    const dedupKey = `radar:${subj.id}:${hotspot.key}`;
    if (dismissedKeys.has(dedupKey)) continue;
    const subjHash = encodeHashId(subj.id) || subj.id;
    const targetUrl = hotspot.matchedSessionId
      ? `/sessions/${encodeHashId(hotspot.matchedSessionId) || hotspot.matchedSessionId}?tool=quiz`
      : `/subjects/${subjHash}?tab=radar`;
    const masteryText =
      hotspot.masteryScore !== null ? `maîtrise actuelle ${hotspot.masteryScore} %` : "pas encore testé";
    return {
      kind: "radar_hotspot",
      status: "pending",
      title: `Point chaud aux annales · ${subj.name}`,
      message: `« ${hotspot.label} » tombe souvent aux annales (${masteryText}) — fais un quiz ciblé dessus.`,
      ctaLabel: hotspot.matchedSessionId ? "Lancer le quiz" : "Voir le Radar",
      targetUrl,
      subjectId: subj.id,
      sessionId: hotspot.matchedSessionId ?? null,
      annaleId: null,
      taskId: null,
      actionPayload: null,
      dedupKey,
    };
  }

  // Priority 5: Uncrossed or stale annale when courses exist in the Matière
  for (const subj of subjects) {
    if (subj.coursesCount === 0) continue;
    const staleAnnale = subj.insights?.annalesSummary?.perAnnale?.find(
      (a) => !a.isCrossed || a.newCoursesSinceCorrection > 0,
    );
    if (!staleAnnale) continue;
    const dedupKey = `cross_annale:${staleAnnale.annaleId}:${subj.coursesCount}`;
    if (dismissedKeys.has(dedupKey)) continue;
    const annaleHash = encodeHashId(staleAnnale.annaleId) || staleAnnale.annaleId;
    return {
      kind: "cross_annale",
      status: "pending",
      title: `Croiser une annale · ${subj.name}`,
      message: staleAnnale.isCrossed
        ? `Tu as ajouté ${staleAnnale.newCoursesSinceCorrection} nouveau${staleAnnale.newCoursesSinceCorrection > 1 ? "x" : ""} cours en ${subj.name} — recroise ton annale pour enrichir le Radar d'Examen.`
        : `Une annale de ${subj.name} n'est pas encore croisée avec tes cours. Sphera peut relier chaque question à tes chapitres.`,
      ctaLabel: "Croiser (1 cr.)",
      targetUrl: `/annales/${annaleHash}`,
      subjectId: subj.id,
      sessionId: null,
      annaleId: staleAnnale.annaleId,
      taskId: null,
      actionPayload: {
        mode: "cross_annale",
        annaleId: staleAnnale.annaleId,
        subjectId: subj.id,
      },
      dedupKey,
    };
  }

  // Priority 6: Imminent exam countdown (<= 10 days)
  const imminent = subjects
    .filter((s) => Boolean(s.examDate))
    .map((s) => ({
      ...s,
      daysUntil: daysBetweenIso(todayIso, s.examDate!),
    }))
    .filter((s) => s.daysUntil >= 0 && s.daysUntil <= 10)
    .sort((a, b) => a.daysUntil - b.daysUntil)[0];

  if (imminent) {
    const dedupKey = `exam:${imminent.id}:${todayIso}`;
    if (!dismissedKeys.has(dedupKey)) {
      const countdown =
        imminent.daysUntil === 0
          ? "aujourd'hui"
          : imminent.daysUntil === 1
            ? "demain"
            : `dans ${imminent.daysUntil} jours`;
      const score = imminent.insights?.readinessScore;
      const scoreSuffix = typeof score === "number" ? ` (préparation ${score} %)` : "";
      const subjHash = encodeHashId(imminent.id) || imminent.id;
      return {
        kind: "exam_countdown",
        status: "pending",
        title: `Examen ${imminent.name} ${countdown}`,
        message: `Ouvre ton espace ${imminent.name}${scoreSuffix} pour réviser les chapitres clés avant le jour J.`,
        ctaLabel: "Ouvrir la matière",
        targetUrl: `/subjects/${subjHash}`,
        subjectId: imminent.id,
        sessionId: null,
        annaleId: null,
        taskId: null,
        actionPayload: null,
        dedupKey,
      };
    }
  }

  return null;
}

function serializeInitiative(row: {
  id: number;
  kind: string;
  status: string;
  title: string;
  message: string;
  ctaLabel: string;
  targetUrl: string | null;
  subjectId: number | null;
  sessionId: number | null;
  annaleId: number | null;
  taskId: number | null;
  actionPayload: Prisma.JsonValue | null;
  createdAt: Date;
  actedAt: Date | null;
}): SerializedCompanionInitiative {
  const payload =
    row.actionPayload && typeof row.actionPayload === "object"
      ? (row.actionPayload as InitiativeActionPayload)
      : null;
  const requiresGeneration =
    row.status === "pending" &&
    (payload?.mode === "generate_task_tool" || payload?.mode === "cross_annale");
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    title: row.title,
    message: row.message,
    ctaLabel: row.ctaLabel,
    targetUrl: row.targetUrl,
    subjectId: row.subjectId,
    sessionId: row.sessionId,
    annaleId: row.annaleId,
    taskId: row.taskId,
    requiresGeneration,
    creditCost: requiresGeneration ? 1 : 0,
    createdAt: row.createdAt.toISOString(),
    actedAt: row.actedAt ? row.actedAt.toISOString() : null,
  };
}

/**
 * Assemble the live proactive Companion Briefing for the Home screen (0 LLM cost).
 */
export async function getCompanionBriefing(
  userId: number,
  todayIso = todayIsoDate(),
): Promise<CompanionBriefingResponse> {
  const now = new Date();
  const weekStart = getWeekStartDate();

  const [prefs, existingInitiatives, usedThisWeek, activePlan, subjects] = await Promise.all([
    prisma.spheraPreferences.findUnique({
      where: { userId },
      select: { proactivePrepEnabled: true, proactivePrepWeeklyCap: true },
    }),
    prisma.agentInitiative.findMany({
      where: {
        userId,
        OR: [{ expiresAt: { gt: now } }, { status: { in: ["accepted", "ready"] } }],
      },
      orderBy: [{ createdAt: "desc" }],
      take: 25,
    }),
    prisma.agentInitiative.count({
      where: {
        userId,
        kind: "prep_tool_ready",
        createdAt: { gte: weekStart },
      },
    }),
    prisma.revisionPlan.findFirst({
      where: { ownerId: userId, status: "actif" },
      include: {
        tasks: {
          where: { isDone: false, scheduledDate: { lte: todayIso } },
          include: {
            subject: { select: { name: true } },
            session: {
              select: {
                id: true,
                sourceFilename: true,
                toolTypes: true,
                ficheContent: true,
                content: true,
                extractedText: true,
                resource: { select: { title: true } },
                artefacts: { select: { type: true } },
              },
            },
          },
          orderBy: [{ scheduledDate: "asc" }, { position: "asc" }],
          take: 6,
        },
      },
      orderBy: { generatedAt: "desc" },
    }),
    prisma.studySubject.findMany({
      where: { ownerId: userId, status: { not: "archive" } },
      select: {
        id: true,
        name: true,
        examDate: true,
        insightsCache: true,
        _count: { select: { studySessions: true } },
      },
      orderBy: [{ examDate: "asc" }, { updatedAt: "desc" }],
      take: 10,
    }),
  ]);

  const dismissedKeys = new Set<string>();
  let readyInitiative: (typeof existingInitiatives)[number] | null = null;

  for (const init of existingInitiatives) {
    if (init.status === "dismissed" && init.expiresAt > now) {
      dismissedKeys.add(init.dedupKey);
    } else if (init.status === "ready" && init.expiresAt > now && !readyInitiative) {
      readyInitiative = init;
    }
  }

  const todayTasks = (activePlan?.tasks ?? []).map((t) => ({
    id: t.id,
    label: t.label,
    actionType: t.actionType,
    scheduledDate: t.scheduledDate,
    subjectId: t.subjectId,
    subjectName: t.subject?.name ?? null,
    sessionId: t.sessionId,
    sessionTitle:
      t.session?.resource?.title || t.session?.sourceFilename || (t.sessionId ? `Cours #${t.sessionId}` : null),
    toolReady: isSessionToolReady(t.actionType, t.session),
    hasUsableText: Boolean(t.session?.extractedText && t.session.extractedText.trim().length >= 80),
  }));

  const candidate = selectTopCompanionInitiative({
    todayIso,
    dismissedKeys,
    readyInitiative: readyInitiative
      ? {
          id: readyInitiative.id,
          kind: readyInitiative.kind,
          status: readyInitiative.status,
          title: readyInitiative.title,
          message: readyInitiative.message,
          ctaLabel: readyInitiative.ctaLabel,
          targetUrl: readyInitiative.targetUrl,
          subjectId: readyInitiative.subjectId,
          sessionId: readyInitiative.sessionId,
          annaleId: readyInitiative.annaleId,
          taskId: readyInitiative.taskId,
          dedupKey: readyInitiative.dedupKey,
        }
      : null,
    todayTasks,
    subjects: subjects.map((s) => ({
      id: s.id,
      name: s.name,
      examDate: s.examDate,
      coursesCount: s._count.studySessions,
      insights:
        s.insightsCache && typeof s.insightsCache === "object"
          ? (s.insightsCache as unknown as SubjectInsightsPayload)
          : null,
    })),
  });

  let activeRow: (typeof existingInitiatives)[number] | null = null;

  if (candidate) {
    if (readyInitiative && candidate.dedupKey === readyInitiative.dedupKey) {
      activeRow = readyInitiative;
    } else {
      const expiresAt = new Date(now.getTime() + INITIATIVE_COOLDOWN_MS);
      activeRow = await prisma.agentInitiative.upsert({
        where: { userId_dedupKey: { userId, dedupKey: candidate.dedupKey } },
        create: {
          userId,
          subjectId: candidate.subjectId,
          sessionId: candidate.sessionId,
          annaleId: candidate.annaleId,
          taskId: candidate.taskId,
          kind: candidate.kind,
          status: candidate.status,
          title: candidate.title,
          message: candidate.message,
          ctaLabel: candidate.ctaLabel,
          targetUrl: candidate.targetUrl,
          actionPayload: (candidate.actionPayload ?? undefined) as Prisma.InputJsonValue | undefined,
          dedupKey: candidate.dedupKey,
          expiresAt,
        },
        update: {
          title: candidate.title,
          message: candidate.message,
          ctaLabel: candidate.ctaLabel,
          targetUrl: candidate.targetUrl,
          actionPayload: (candidate.actionPayload ?? undefined) as Prisma.InputJsonValue | undefined,
          expiresAt,
        },
      });
    }
  }

  const recentInitiatives = existingInitiatives
    .filter((i) => i.status === "ready" || i.status === "accepted" || i.status === "dismissed")
    .slice(0, 8)
    .map(serializeInitiative);

  return {
    initiative: activeRow ? serializeInitiative(activeRow) : null,
    recentInitiatives,
    proactiveSettings: {
      enabled: prefs?.proactivePrepEnabled ?? false,
      weeklyCap: prefs?.proactivePrepWeeklyCap ?? 2,
      usedThisWeek,
    },
  };
}

async function generateAndAttachTaskTool(
  userId: number,
  sessionId: number,
  toolType: "flashcards" | "quiz",
): Promise<{ sessionHash: string; title: string; subjectId: number | null }> {
  const session = await prisma.studySession.findFirst({
    where: { id: sessionId, ownerId: userId },
    include: { resource: { select: { title: true } } },
  });
  if (!session) throw notFound("Session de cours introuvable.");
  if (!session.extractedText || session.extractedText.trim().length < 50) {
    throw badRequest("Ce cours ne contient pas assez de texte pour générer cet outil.");
  }

  const generated = await generateTool(session.extractedText, toolType, userId);
  const prismaTool = toolType === "flashcards" ? StudyToolType.FLASHCARDS : StudyToolType.QUIZ;
  const nextToolTypes = session.toolTypes.includes(prismaTool)
    ? session.toolTypes
    : [...session.toolTypes, prismaTool];
  const currentContent =
    session.content && typeof session.content === "object"
      ? (session.content as Record<string, unknown>)
      : {};
  const nextContent: Record<string, unknown> = {
    ...currentContent,
    [toolType]: generated,
  };

  await prisma.studySession.update({
    where: { id: session.id },
    data: {
      toolTypes: nextToolTypes,
      content: nextContent as Prisma.InputJsonObject,
    },
  });

  if (session.subjectId) {
    await invalidateSubjectInsights(session.subjectId, userId);
  } else {
    invalidateLearningMemoryCache(userId);
  }

  return {
    sessionHash: encodeHashId(session.id) || String(session.id),
    title: session.resource?.title || session.sourceFilename || `Cours #${session.id}`,
    subjectId: session.subjectId,
  };
}

/**
 * Accept (and optionally execute 1-click generation for) a companion initiative.
 */
export async function acceptCompanionInitiative(
  userId: number,
  initiativeId: number,
): Promise<{
  initiative: SerializedCompanionInitiative;
  targetUrl: string | null;
  summary: string;
}> {
  const init = await prisma.agentInitiative.findFirst({
    where: { id: initiativeId, userId },
  });
  if (!init) throw notFound("Initiative introuvable.");

  const payload =
    init.actionPayload && typeof init.actionPayload === "object"
      ? (init.actionPayload as InitiativeActionPayload)
      : null;

  let targetUrl = init.targetUrl;
  let summary = init.title;

  if (init.status === "pending" && payload?.mode === "generate_task_tool" && payload.sessionId && payload.toolType) {
    const reservation = await reserveGenerationQuota(userId, 1);
    if (!reservation.ok) {
      throw new ApiError(429, "Tu n'as plus assez de générations disponibles cette semaine.", {
        code: "weekly_limit_reached",
      });
    }
    try {
      const result = await generateAndAttachTaskTool(userId, payload.sessionId, payload.toolType);
      targetUrl = `/sessions/${result.sessionHash}?tool=${payload.toolType}`;
      summary =
        payload.toolType === "flashcards"
          ? `Flashcards prêtes pour « ${result.title} » !`
          : `Quiz prêt pour « ${result.title} » !`;
    } catch (err) {
      await refundGenerationQuota(userId, 1);
      throw err;
    }
  } else if (init.status === "pending" && payload?.mode === "cross_annale" && payload.annaleId && payload.subjectId) {
    const annale = await prisma.annaleSession.findFirst({
      where: { id: payload.annaleId, ownerId: userId },
      include: { resource: { select: { title: true } } },
    });
    if (!annale) throw notFound("Annale introuvable.");

    const { coursText, courseCount } = await buildSubjectReferenceCourseText(
      payload.subjectId,
      userId,
      annale.extractedText,
      20_000,
    );
    if (!coursText) {
      throw badRequest("Ajoute d'abord un cours dans cette matière pour croiser l'annale.");
    }

    const reservation = await reserveGenerationQuota(userId, 1);
    if (!reservation.ok) {
      throw new ApiError(429, "Tu n'as plus assez de générations disponibles cette semaine.", {
        code: "weekly_limit_reached",
      });
    }
    try {
      const mode = String(annale.mode).toLowerCase() === "rapide" ? "rapide" : "complete";
      const generated = await generateAnnale(annale.extractedText, mode, coursText, userId);
      const enriched: Record<string, unknown> = {
        ...generated,
        _crossedCourseCount: courseCount,
        _crossedAt: new Date().toISOString(),
        _crossedSubjectId: payload.subjectId,
      };
      await prisma.annaleSession.update({
        where: { id: annale.id },
        data: {
          subjectId: payload.subjectId,
          content: enriched as Prisma.InputJsonObject,
        },
      });
      await invalidateSubjectInsights(payload.subjectId, userId);
      const annaleHash = encodeHashId(annale.id) || String(annale.id);
      targetUrl = `/annales/${annaleHash}`;
      summary = `Annale croisée avec ${courseCount} cours !`;
    } catch (err) {
      await refundGenerationQuota(userId, 1);
      throw err;
    }
  }

  const updated = await prisma.agentInitiative.update({
    where: { id: init.id },
    data: {
      status: "accepted",
      actedAt: new Date(),
      ...(targetUrl ? { targetUrl } : {}),
    },
  });
  invalidateLearningMemoryCache(userId);

  return {
    initiative: serializeInitiative(updated),
    targetUrl: updated.targetUrl,
    summary,
  };
}

/**
 * Dismiss an initiative cleanly with a 72h anti-nag cooldown and return the next briefing.
 */
export async function dismissCompanionInitiative(
  userId: number,
  initiativeId: number,
  todayIso = todayIsoDate(),
): Promise<CompanionBriefingResponse> {
  const init = await prisma.agentInitiative.findFirst({
    where: { id: initiativeId, userId },
  });
  if (!init) throw notFound("Initiative introuvable.");

  await prisma.agentInitiative.update({
    where: { id: init.id },
    data: {
      status: "dismissed",
      actedAt: new Date(),
      expiresAt: new Date(Date.now() + INITIATIVE_COOLDOWN_MS),
    },
  });
  invalidateLearningMemoryCache(userId);

  return getCompanionBriefing(userId, todayIso);
}

/**
 * Mode 2 Scheduled Background Job: Opt-in Proactive Auto-Preparation (J-0 / next 24h).
 *
 * Strictly guarded:
 *  - Only users who explicitly opted in (`proactivePrepEnabled === true`)
 *  - Only active users (logged in or studied within the last 48 hours)
 *  - Never exceeds user's weekly cap (`proactivePrepWeeklyCap`, clamped 1–3)
 *  - Never consumes if remaining quota < 2 (preserves buffer for manual student actions)
 *  - Auto-refunds quota on any generation error
 */
export async function runProactivePrepTick(now = new Date()): Promise<number> {
  const activeCutoff = new Date(now.getTime() - ACTIVE_USER_WINDOW_MS);
  const weekStart = getWeekStartDate();
  const todayIso = todayIsoDate();
  const tomorrowDate = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const tomorrowIso = tomorrowDate.toISOString().slice(0, 10);

  const optedInPrefs = await prisma.spheraPreferences.findMany({
    where: {
      proactivePrepEnabled: true,
      user: { isActive: true },
    },
    select: {
      userId: true,
      proactivePrepWeeklyCap: true,
      user: {
        select: {
          id: true,
          updatedAt: true,
          notificationSetting: { select: { spheraStudyReminders: true } },
        },
      },
    },
    take: 80,
  });

  if (optedInPrefs.length === 0) return 0;

  let preparedCount = 0;

  for (const pref of optedInPrefs) {
    if (preparedCount >= MAX_PREP_PER_TICK) break;
    const userId = pref.userId;
    const weeklyCap = Math.max(1, Math.min(3, pref.proactivePrepWeeklyCap || 2));

    try {
      // Guard 1: Recently active within 48h (recent Sphera session, chat, progress, or profile activity)
      let isRecentlyActive = Boolean(pref.user.updatedAt && pref.user.updatedAt >= activeCutoff);
      if (!isRecentlyActive) {
        const [recentProgress, recentSession, recentThread] = await Promise.all([
          prisma.studyProgress.findFirst({
            where: { userId, updatedAt: { gte: activeCutoff } },
            select: { id: true },
          }),
          prisma.studySession.findFirst({
            where: { ownerId: userId, updatedAt: { gte: activeCutoff } },
            select: { id: true },
          }),
          prisma.chatThread.findFirst({
            where: { ownerId: userId, updatedAt: { gte: activeCutoff } },
            select: { id: true },
          }),
        ]);
        isRecentlyActive = Boolean(recentProgress || recentSession || recentThread);
      }
      if (!isRecentlyActive) continue;

      // Guard 2: Weekly auto-prep cap
      const usedThisWeek = await prisma.agentInitiative.count({
        where: {
          userId,
          kind: "prep_tool_ready",
          createdAt: { gte: weekStart },
        },
      });
      if (usedThisWeek >= weeklyCap) continue;

      // Guard 3: Preserve at least 2 credits remaining
      const quota = await getEffectiveQuota(userId);
      if (quota.remaining < 2) continue;

      // Find first pending flashcards/quiz task due today or tomorrow missing its tool
      const activePlan = await prisma.revisionPlan.findFirst({
        where: { ownerId: userId, status: "actif" },
        include: {
          tasks: {
            where: {
              isDone: false,
              scheduledDate: { lte: tomorrowIso },
              actionType: { in: ["flashcards", "quiz"] },
              sessionId: { not: null },
            },
            include: {
              subject: { select: { name: true } },
              session: {
                select: {
                  id: true,
                  sourceFilename: true,
                  toolTypes: true,
                  ficheContent: true,
                  content: true,
                  extractedText: true,
                  resource: { select: { title: true } },
                  artefacts: { select: { type: true } },
                },
              },
            },
            orderBy: [{ scheduledDate: "asc" }, { position: "asc" }],
            take: 5,
          },
        },
        orderBy: { generatedAt: "desc" },
      });

      const targetTask = (activePlan?.tasks ?? []).find(
        (t) =>
          t.session &&
          t.session.extractedText &&
          t.session.extractedText.trim().length >= 80 &&
          !isSessionToolReady(t.actionType, t.session),
      );
      if (!targetTask || !targetTask.sessionId) continue;

      const toolType = targetTask.actionType === "flashcards" ? "flashcards" : "quiz";
      const dedupKey = `prep_ready:${targetTask.id}:${toolType}`;

      const alreadyExists = await prisma.agentInitiative.findUnique({
        where: { userId_dedupKey: { userId, dedupKey } },
        select: { id: true },
      });
      if (alreadyExists) continue;

      const reservation = await reserveGenerationQuota(userId, 1);
      if (!reservation.ok) continue;

      try {
        const result = await generateAndAttachTaskTool(userId, targetTask.sessionId, toolType);
        const targetUrl = `/sessions/${result.sessionHash}?tool=${toolType}`;
        const toolLabel = toolType === "flashcards" ? "Tes flashcards" : "Ton quiz";
        const subjSuffix = targetTask.subject?.name ? ` (${targetTask.subject.name})` : "";
        const whenLabel = targetTask.scheduledDate <= todayIso ? "ta séance du jour" : "ta séance de demain";

        const title = `${toolLabel} ${toolType === "flashcards" ? "sont prêtes" : "est prêt"} !`;
        const message = `Sphera a préparé ${toolType === "flashcards" ? "tes flashcards" : "ton quiz"} sur « ${result.title} »${subjSuffix} pour ${whenLabel}.`;

        await prisma.agentInitiative.create({
          data: {
            userId,
            subjectId: targetTask.subjectId,
            sessionId: targetTask.sessionId,
            taskId: targetTask.id,
            kind: "prep_tool_ready",
            status: "ready",
            title,
            message,
            ctaLabel: toolType === "flashcards" ? "Réviser maintenant" : "Lancer le quiz",
            targetUrl,
            dedupKey,
            expiresAt: new Date(now.getTime() + INITIATIVE_COOLDOWN_MS),
          },
        });

        const allowPush = pref.user.notificationSetting?.spheraStudyReminders ?? true;
        if (allowPush) {
          await createNotification({
            type: NotificationType.SYSTEM,
            title,
            message,
            recipientId: userId,
            skipEmail: true,
            data: {
              kind: "sphera_proactive_prep_ready",
              target_url: targetUrl,
              tool_type: toolType,
            },
          });
          void sendPushToUser(userId, PushApp.SPHERA, {
            title: `✨ ${title}`,
            body: message,
            url: targetUrl,
            tag: `sphera-prep-${targetTask.id}`,
          });
        }

        preparedCount++;
      } catch (genErr) {
        await refundGenerationQuota(userId, 1);
        console.warn(`[proactive-agent] prep generation failed for user ${userId}:`, genErr);
      }
    } catch (userErr) {
      console.warn(`[proactive-agent] user ${userId} check failed:`, userErr);
    }
  }

  if (preparedCount > 0) {
    console.log(`[jobs][proactive-agent] auto-prepared ${preparedCount} study tool(s)`);
  }
  return preparedCount;
}
