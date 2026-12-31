/**
 * Sphera Workspace 360° — Deterministic Subject Insights, Readiness Score,
 * Exam Radar (Annales ↔ Courses cross-mapping), and RAG Multi-Course Context Builder.
 *
 * ZERO LLM calls for insights computation (0 $ AI cost), backed by a 24h JSON cache
 * on `StudySubject.insightsCache` invalidated automatically on subject mutations.
 */

import { type Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { extractRelevantPassages } from "../ai/rag.js";
import { invalidateLearningMemoryCache } from "../ai/userContext.js";
import { daysBetweenIso, todayIsoDate } from "../planner/revisionScheduler.js";

const INSIGHTS_TTL_MS = 24 * 60 * 60 * 1000;

export interface ExamRadarItem {
  key: string;
  label: string;
  annaleCount: number;
  questionCount: number;
  annaleIds: number[];
  annaleTitles: string[];
  matchedSessionId: number | null;
  matchedSessionTitle: string | null;
  masteryScore: number | null;
  priority: "high" | "medium" | "low";
}

export interface AnnaleCrossMeta {
  annaleId: number;
  isCrossed: boolean;
  citedCount: number;
  newCoursesSinceCorrection: number;
}

export interface SubjectRecommendedAction {
  kind:
    | "add_first_course"
    | "cross_annale"
    | "review_radar_hotspot"
    | "create_recall_tool"
    | "rebalance_new_course"
    | "maintain_mastery";
  title: string;
  description: string;
  ctaLabel: string;
  targetSessionId?: number | null;
  targetAnnaleId?: number | null;
  suggestedTool?: "fiche" | "quiz" | "flashcards" | "mindmap";
}

export interface SubjectInsightsPayload {
  mode: "exam" | "continuous";
  readinessScore: number;
  readinessLabel: string;
  coverage: {
    totalCourses: number;
    coursesWithFiche: number;
    coursesWithRecall: number;
    uncoveredCourseIds: number[];
    uncoveredCourseTitles: string[];
  };
  annalesSummary: {
    totalAnnales: number;
    crossedAnnales: number;
    perAnnale: AnnaleCrossMeta[];
  };
  examRadar: ExamRadarItem[];
  recommendedAction: SubjectRecommendedAction;
  computedAt: string;
}

export interface SubjectInsightsCourseInput {
  id: number;
  title: string;
  toolTypes: string[];
  hasFiche: boolean;
  hasQuiz: boolean;
  hasFlashcards: boolean;
  masteryScore: number | null;
  createdAt: Date;
}

export interface SubjectInsightsAnnaleInput {
  id: number;
  title: string;
  content: unknown;
  coursResourceId: number | null;
  updatedAt: Date;
}

export interface SubjectInsightsInput {
  subjectName: string;
  examDate: string | null;
  todayIso?: string;
  courses: SubjectInsightsCourseInput[];
  annales: SubjectInsightsAnnaleInput[];
  tasksDone: number;
  tasksTotal: number;
  hasActivePlan: boolean;
  plannedSessionIds: Set<number>;
}

/** Normalize a French/English topic or chapter label for fuzzy cross-matching. */
export function normalizeTopicKey(raw: string): string {
  return (raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Extract all non-empty `source_cours` references produced by `annalePrompt`
 * (supports both `sections[].questions[].source_cours` and legacy `corrections[].source_cours`).
 */
export function extractAnnaleCourseCitations(
  content: unknown,
): Array<{ questionRef: string; sourceCours: string }> {
  if (!content || typeof content !== "object") return [];
  const obj = content as Record<string, unknown>;
  const citations: Array<{ questionRef: string; sourceCours: string }> = [];

  if (Array.isArray(obj.sections)) {
    for (const rawSection of obj.sections) {
      if (!rawSection || typeof rawSection !== "object") continue;
      const section = rawSection as Record<string, unknown>;
      const secName = typeof section.nom === "string" ? section.nom.trim() : "";
      if (!Array.isArray(section.questions)) continue;
      for (const rawQ of section.questions) {
        if (!rawQ || typeof rawQ !== "object") continue;
        const q = rawQ as Record<string, unknown>;
        const src = typeof q.source_cours === "string" ? q.source_cours.trim() : "";
        if (!src || /^(aucun|non\s+trouv|n\/a|null|-)$/i.test(src)) continue;
        const num = q.numero !== undefined && q.numero !== null ? String(q.numero).trim() : "";
        citations.push({
          questionRef: [secName, num ? `Q${num}` : ""].filter(Boolean).join(" · ") || "Question",
          sourceCours: src,
        });
      }
    }
  }

  if (Array.isArray(obj.corrections)) {
    for (let i = 0; i < obj.corrections.length; i++) {
      const rawC = obj.corrections[i];
      if (!rawC || typeof rawC !== "object") continue;
      const c = rawC as Record<string, unknown>;
      const src = typeof c.source_cours === "string" ? c.source_cours.trim() : "";
      if (!src || /^(aucun|non\s+trouv|n\/a|null|-)$/i.test(src)) continue;
      citations.push({
        questionRef: `Q${i + 1}`,
        sourceCours: src,
      });
    }
  }

  return citations;
}

function matchCitationToCourse(
  sourceCours: string,
  courses: SubjectInsightsCourseInput[],
): SubjectInsightsCourseInput | null {
  if (courses.length === 0) return null;
  const normCitation = normalizeTopicKey(sourceCours);
  if (!normCitation) return null;

  const citationTokens = new Set(normCitation.split(" ").filter((t) => t.length >= 3));
  let bestCourse: SubjectInsightsCourseInput | null = null;
  let bestScore = 0;

  for (const course of courses) {
    const normTitle = normalizeTopicKey(course.title);
    if (!normTitle) continue;
    if (normCitation.includes(normTitle) || normTitle.includes(normCitation)) {
      return course;
    }
    const titleTokens = normTitle.split(" ").filter((t) => t.length >= 3);
    let overlap = 0;
    for (const tok of titleTokens) {
      if (citationTokens.has(tok)) overlap += 1;
    }
    const ratio = titleTokens.length > 0 ? overlap / titleTokens.length : 0;
    if (overlap >= 1 && ratio > bestScore) {
      bestScore = ratio;
      bestCourse = course;
    }
  }

  return bestScore >= 0.34 ? bestCourse : null;
}

/**
 * Pure deterministic computation of a Subject's 360° insights (0 $ AI cost).
 * Adapts automatically whether `examDate` is known ("exam") or not ("continuous"),
 * and as courses/annales arrive incrementally one by one over the semester.
 */
export function computeSubjectInsightsData(input: SubjectInsightsInput): SubjectInsightsPayload {
  const { subjectName, examDate, courses, annales, tasksDone, tasksTotal, hasActivePlan, plannedSessionIds } =
    input;
  const today = input.todayIso || todayIsoDate();
  const mode: "exam" | "continuous" = examDate ? "exam" : "continuous";
  const daysUntilExam = examDate ? daysBetweenIso(today, examDate) : null;

  // 1. Course coverage
  const coursesWithFiche = courses.filter((c) => c.hasFiche).length;
  const coursesWithRecall = courses.filter((c) => c.hasQuiz || c.hasFlashcards).length;
  const uncoveredCourses = courses.filter((c) => !c.hasQuiz && !c.hasFlashcards);

  // 2. Annale cross-reference status & Exam Radar aggregation
  const radarMap = new Map<
    string,
    {
      label: string;
      annaleIds: Set<number>;
      annaleTitles: Set<string>;
      questionCount: number;
      matchedCourse: SubjectInsightsCourseInput | null;
    }
  >();

  const perAnnale: AnnaleCrossMeta[] = [];
  let crossedAnnales = 0;

  for (const annale of annales) {
    const citations = extractAnnaleCourseCitations(annale.content);
    const contentObj =
      annale.content && typeof annale.content === "object"
        ? (annale.content as Record<string, unknown>)
        : {};
    const hasCrossMarker =
      typeof contentObj._crossedCourseCount === "number" && contentObj._crossedCourseCount > 0;
    const isCrossed = citations.length > 0 || hasCrossMarker || Boolean(annale.coursResourceId);
    if (isCrossed) crossedAnnales += 1;

    const crossedAtRaw = typeof contentObj._crossedAt === "string" ? contentObj._crossedAt : null;
    const refTime = crossedAtRaw ? new Date(crossedAtRaw).getTime() : annale.updatedAt.getTime();
    const newCoursesSinceCorrection = isCrossed
      ? courses.filter((c) => c.createdAt.getTime() > refTime + 5_000).length
      : 0;

    perAnnale.push({
      annaleId: annale.id,
      isCrossed,
      citedCount: citations.length,
      newCoursesSinceCorrection,
    });

    for (const cit of citations) {
      const key = normalizeTopicKey(cit.sourceCours).slice(0, 80);
      if (!key) continue;
      const existing = radarMap.get(key);
      if (existing) {
        existing.annaleIds.add(annale.id);
        existing.annaleTitles.add(annale.title);
        existing.questionCount += 1;
        if (!existing.matchedCourse) {
          existing.matchedCourse = matchCitationToCourse(cit.sourceCours, courses);
        }
      } else {
        radarMap.set(key, {
          label: cit.sourceCours.slice(0, 90),
          annaleIds: new Set([annale.id]),
          annaleTitles: new Set([annale.title]),
          questionCount: 1,
          matchedCourse: matchCitationToCourse(cit.sourceCours, courses),
        });
      }
    }
  }

  const examRadar: ExamRadarItem[] = Array.from(radarMap.entries())
    .map(([key, item]) => {
      const annaleCount = item.annaleIds.size;
      const mastery = item.matchedCourse?.masteryScore ?? null;
      const priority: "high" | "medium" | "low" =
        (annaleCount >= 2 || item.questionCount >= 2) && (mastery === null || mastery < 70)
          ? "high"
          : mastery !== null && mastery < 60
            ? "high"
            : annaleCount >= 2 || mastery === null || mastery < 80
              ? "medium"
              : "low";

      return {
        key,
        label: item.label,
        annaleCount,
        questionCount: item.questionCount,
        annaleIds: Array.from(item.annaleIds),
        annaleTitles: Array.from(item.annaleTitles),
        matchedSessionId: item.matchedCourse?.id ?? null,
        matchedSessionTitle: item.matchedCourse?.title ?? null,
        masteryScore: mastery,
        priority,
      };
    })
    .sort((a, b) => {
      const pWeight = { high: 3, medium: 2, low: 1 };
      if (pWeight[b.priority] !== pWeight[a.priority]) {
        return pWeight[b.priority] - pWeight[a.priority];
      }
      if (b.annaleCount !== a.annaleCount) return b.annaleCount - a.annaleCount;
      return b.questionCount - a.questionCount;
    })
    .slice(0, 12);

  // 3. Adaptive Readiness / Mastery Score (0–100)
  let readinessScore = 0;
  if (courses.length > 0 || annales.length > 0) {
    let weightedSum = 0;
    let totalWeight = 0;

    if (courses.length > 0) {
      // Coverage: 50% fiche + 50% active recall (quiz or flashcards)
      const fichePct = (coursesWithFiche / courses.length) * 100;
      const recallPct = (coursesWithRecall / courses.length) * 100;
      const coveragePct = fichePct * 0.45 + recallPct * 0.55;
      weightedSum += coveragePct * 0.35;
      totalWeight += 0.35;

      // Active Mastery from StudyProgress (quiz scores & flashcards mastery)
      const scoredCourses = courses.filter((c) => typeof c.masteryScore === "number");
      if (scoredCourses.length > 0) {
        const avgMastery =
          scoredCourses.reduce((sum, c) => sum + (c.masteryScore ?? 0), 0) / scoredCourses.length;
        // Scale slightly by fraction of courses tested so 100% on 1/5 courses doesn't show 100% mastery
        const testedRatio = scoredCourses.length / courses.length;
        const effectiveMastery = avgMastery * (0.4 + 0.6 * testedRatio);
        weightedSum += effectiveMastery * 0.4;
        totalWeight += 0.4;
      } else {
        // No quiz/flashcard attempt yet: reserve mastery weight at 0 so score reflects real active testing
        totalWeight += 0.4;
      }
    }

    if (annales.length > 0 || mode === "exam") {
      const annalePct =
        annales.length === 0
          ? 0
          : Math.min(100, (crossedAnnales > 0 ? 75 : 45) + Math.min(25, annales.length * 10));
      weightedSum += annalePct * 0.15;
      totalWeight += 0.15;
    }

    if (tasksTotal > 0) {
      const planPct = (tasksDone / tasksTotal) * 100;
      weightedSum += planPct * 0.1;
      totalWeight += 0.1;
    }

    readinessScore = totalWeight > 0 ? Math.round(Math.min(100, weightedSum / totalWeight)) : 0;
  }

  const readinessLabel =
    mode === "exam" ? "Préparation examen" : "Maîtrise des cours ajoutés";

  // 4. Single highest-priority Coach Action (never a noisy wall of alerts)
  let recommendedAction: SubjectRecommendedAction;

  const uncrossedAnnale =
    courses.length > 0 ? annales.find((a) => !perAnnale.find((m) => m.annaleId === a.id)?.isCrossed) : undefined;
  const staleCrossedAnnale = perAnnale.find((m) => m.isCrossed && m.newCoursesSinceCorrection > 0);
  const topHotspot = examRadar.find((r) => r.priority === "high");
  const unplannedCourse = hasActivePlan
    ? courses.find((c) => !plannedSessionIds.has(c.id))
    : undefined;

  if (courses.length === 0 && annales.length === 0) {
    recommendedAction = {
      kind: "add_first_course",
      title: `Démarre ton espace ${subjectName}`,
      description:
        "Ajoute ton premier chapitre (PDF ou photo de cahier) ou une ancienne épreuve. Sphera reliera tout automatiquement.",
      ctaLabel: "Ajouter un premier cours",
    };
  } else if (uncrossedAnnale) {
    recommendedAction = {
      kind: "cross_annale",
      title: `Croiser « ${uncrossedAnnale.title} » avec tes ${courses.length} cours`,
      description:
        "Sphera peut recroiser cette épreuve avec tes cours de la matière pour citer les chapitres exacts et allumer ton Radar d’Examen.",
      ctaLabel: "Croiser avec mes cours (1 crédit)",
      targetAnnaleId: uncrossedAnnale.id,
    };
  } else if (topHotspot) {
    const scoreHint =
      topHotspot.masteryScore !== null
        ? `et ton score actuel dessus est de ${topHotspot.masteryScore} %`
        : "et tu ne t’es pas encore testé dessus";
    recommendedAction = {
      kind: "review_radar_hotspot",
      title: `Priorité examen : ${topHotspot.label}`,
      description: `Ce thème apparaît dans ${topHotspot.annaleCount} annale${
        topHotspot.annaleCount > 1 ? "s" : ""
      } ${scoreHint}. Un quiz ciblé va te faire gagner des points rapides.`,
      ctaLabel: topHotspot.matchedSessionId ? "Réviser ce chapitre" : "Travailler dans le Chat",
      targetSessionId: topHotspot.matchedSessionId,
      suggestedTool: "quiz",
    };
  } else if (uncoveredCourses.length > 0) {
    const target = uncoveredCourses[0];
    recommendedAction = {
      kind: "create_recall_tool",
      title: `Ancre « ${target.title} » en mémoire active`,
      description:
        uncoveredCourses.length > 1
          ? `Ce cours (et ${uncoveredCourses.length - 1} autre${
              uncoveredCourses.length > 2 ? "s" : ""
            }) n’a pas encore de quiz ni de flashcards. Le rappel actif double la rétention.`
          : "Ce cours n’a pas encore de quiz ni de flashcards. Génère un outil de rappel actif pour valider ta compréhension.",
      ctaLabel: "Ouvrir & générer un quiz",
      targetSessionId: target.id,
      suggestedTool: "quiz",
    };
  } else if (staleCrossedAnnale) {
    const annObj = annales.find((a) => a.id === staleCrossedAnnale.annaleId);
    recommendedAction = {
      kind: "cross_annale",
      title: `${staleCrossedAnnale.newCoursesSinceCorrection} nouveau${
        staleCrossedAnnale.newCoursesSinceCorrection > 1 ? "x" : ""
      } cours ajouté${staleCrossedAnnale.newCoursesSinceCorrection > 1 ? "s" : ""}`,
      description: `Tu as enrichi ${subjectName} depuis la correction de « ${
        annObj?.title || "ton annale"
      } ». Tu peux la recroiser pour mettre à jour le Radar d’Examen.`,
      ctaLabel: "Recroiser l’annale (1 crédit)",
      targetAnnaleId: staleCrossedAnnale.annaleId,
    };
  } else if (unplannedCourse) {
    recommendedAction = {
      kind: "rebalance_new_course",
      title: `Intégrer « ${unplannedCourse.title} » à ton planning`,
      description:
        "Ce nouveau cours n’est pas encore dans ton calendrier de révisions actif. Rééquilibre ton plan en 1 clic pour l’inclure.",
      ctaLabel: "Mettre à jour le planning",
      targetSessionId: unplannedCourse.id,
    };
  } else {
    const countdownText =
      daysUntilExam !== null && daysUntilExam >= 0
        ? `Examen dans ${daysUntilExam} jour${daysUntilExam > 1 ? "s" : ""}. `
        : "";
    recommendedAction = {
      kind: "maintain_mastery",
      title:
        readinessScore >= 80
          ? `Excellente maîtrise sur ${subjectName} !`
          : `Continue sur ta lancée en ${subjectName}`,
      description: `${countdownText}Tous tes cours ont déjà des outils actifs. Utilise le Chat de la matière pour t’entraîner sur les pièges d’examen.`,
      ctaLabel: "S’entraîner dans le Chat",
    };
  }

  return {
    mode,
    readinessScore,
    readinessLabel,
    coverage: {
      totalCourses: courses.length,
      coursesWithFiche,
      coursesWithRecall,
      uncoveredCourseIds: uncoveredCourses.map((c) => c.id),
      uncoveredCourseTitles: uncoveredCourses.map((c) => c.title),
    },
    annalesSummary: {
      totalAnnales: annales.length,
      crossedAnnales,
      perAnnale,
    },
    examRadar,
    recommendedAction,
    computedAt: new Date().toISOString(),
  };
}

function computeProgressScore(prog?: {
  lastQuizScore: number | null;
  flashcardsMastered: number;
  flashcardsTotal: number;
} | null): number | null {
  if (!prog) return null;
  const scores: number[] = [];
  if (typeof prog.lastQuizScore === "number") scores.push(prog.lastQuizScore);
  if (prog.flashcardsTotal > 0) {
    scores.push(Math.round((prog.flashcardsMastered / prog.flashcardsTotal) * 100));
  }
  if (scores.length === 0) return null;
  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
}

/**
 * Return cached 24h insights for a Subject, or recompute deterministically and persist cache.
 */
export async function getOrComputeSubjectInsights(
  subjectId: number,
  ownerId: number,
  options?: { forceRefresh?: boolean; todayIso?: string },
): Promise<SubjectInsightsPayload | null> {
  const subject = await prisma.studySubject.findFirst({
    where: { id: subjectId, ownerId },
    include: {
      studySessions: {
        select: {
          id: true,
          sourceFilename: true,
          toolTypes: true,
          ficheContent: true,
          content: true,
          createdAt: true,
          resource: { select: { title: true } },
          sphereFile: { select: { title: true } },
          artefacts: { select: { type: true } },
        },
        orderBy: { createdAt: "asc" },
      },
      annaleSessions: {
        select: {
          id: true,
          sourceFilename: true,
          content: true,
          coursResourceId: true,
          updatedAt: true,
          resource: { select: { title: true } },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!subject) return null;

  const isFresh =
    !options?.forceRefresh &&
    subject.insightsCache &&
    subject.insightsComputedAt &&
    Date.now() - subject.insightsComputedAt.getTime() < INSIGHTS_TTL_MS;

  if (isFresh) {
    return subject.insightsCache as unknown as SubjectInsightsPayload;
  }

  const sessionIds = subject.studySessions.map((s) => s.id);
  const [progresses, activePlan] = await Promise.all([
    sessionIds.length > 0
      ? prisma.studyProgress.findMany({
          where: { userId: ownerId, sessionId: { in: sessionIds } },
          select: {
            sessionId: true,
            lastQuizScore: true,
            flashcardsMastered: true,
            flashcardsTotal: true,
          },
        })
      : Promise.resolve([]),
    prisma.revisionPlan.findFirst({
      where: { ownerId, status: "actif" },
      include: {
        tasks: {
          where: { subjectId: subject.id },
          select: { sessionId: true, isDone: true },
        },
      },
      orderBy: { generatedAt: "desc" },
    }),
  ]);

  const progressBySession = new Map(progresses.map((p) => [p.sessionId, p]));

  const courses: SubjectInsightsCourseInput[] = subject.studySessions.map((s) => {
    const toolSet = new Set(s.toolTypes.map((t) => t.toLowerCase()));
    const artefactTypes = new Set(s.artefacts.map((a) => a.type.toLowerCase()));
    const contentObj = (s.content ?? {}) as Record<string, unknown>;
    const title = s.resource?.title || s.sphereFile?.title || s.sourceFilename || `Cours #${s.id}`;

    return {
      id: s.id,
      title,
      toolTypes: Array.from(toolSet),
      hasFiche: Boolean(s.ficheContent || contentObj.fiche || toolSet.has("fiche")),
      hasQuiz: Boolean(contentObj.quiz || toolSet.has("quiz") || artefactTypes.has("quiz")),
      hasFlashcards: Boolean(
        contentObj.flashcards || toolSet.has("flashcards") || artefactTypes.has("flashcards"),
      ),
      masteryScore: computeProgressScore(progressBySession.get(s.id)),
      createdAt: s.createdAt,
    };
  });

  const annales: SubjectInsightsAnnaleInput[] = subject.annaleSessions.map((a) => ({
    id: a.id,
    title: a.resource?.title || a.sourceFilename || `Annale #${a.id}`,
    content: a.content,
    coursResourceId: a.coursResourceId,
    updatedAt: a.updatedAt,
  }));

  const tasks = activePlan?.tasks ?? [];
  const tasksDone = tasks.filter((t) => t.isDone).length;
  const plannedSessionIds = new Set<number>(
    tasks.map((t) => t.sessionId).filter((id): id is number => typeof id === "number"),
  );

  const computed = computeSubjectInsightsData({
    subjectName: subject.name,
    examDate: subject.examDate,
    todayIso: options?.todayIso,
    courses,
    annales,
    tasksDone,
    tasksTotal: tasks.length,
    hasActivePlan: Boolean(activePlan),
    plannedSessionIds,
  });

  await prisma.studySubject.update({
    where: { id: subject.id },
    data: {
      insightsCache: computed as unknown as Prisma.InputJsonValue,
      insightsComputedAt: new Date(),
    },
  });

  return computed;
}

/** Mark a Subject's cached insights stale so the next read recomputes freshly. */
export async function invalidateSubjectInsights(
  subjectId?: number | null,
  ownerId?: number | null,
): Promise<void> {
  if (!subjectId) return;
  try {
    let resolvedOwnerId = ownerId ?? null;
    if (!resolvedOwnerId) {
      const row = await prisma.studySubject.findUnique({
        where: { id: subjectId },
        select: { ownerId: true },
      });
      resolvedOwnerId = row?.ownerId ?? null;
    }
    await prisma.studySubject.updateMany({
      where: { id: subjectId },
      data: { insightsComputedAt: null },
    });
    if (resolvedOwnerId) {
      invalidateLearningMemoryCache(resolvedOwnerId);
    }
  } catch {
    // Best-effort invalidation
  }
}

/**
 * Assemble the most relevant course passages across ALL courses of a Subject for
 * annale cross-referencing using our existing RAG engine (`extractRelevantPassages`),
 * preventing blind truncation of later chapters while capping token budget cleanly.
 */
export async function buildSubjectReferenceCourseText(
  subjectId: number,
  ownerId: number,
  annaleText: string,
  maxChars = 20_000,
): Promise<{ coursText: string; courseCount: number }> {
  const sessions = await prisma.studySession.findMany({
    where: { subjectId, ownerId },
    select: {
      id: true,
      sourceFilename: true,
      extractedText: true,
      resource: { select: { title: true } },
      sphereFile: { select: { title: true } },
    },
    orderBy: { createdAt: "asc" },
    take: 10,
  });

  const usable = sessions.filter((s) => s.extractedText && s.extractedText.trim().length >= 50);
  if (usable.length === 0) return { coursText: "", courseCount: 0 };

  const perCourseBudget = Math.max(2_500, Math.floor(maxChars / usable.length));
  const querySample = (annaleText || "").slice(0, 2_500);

  const blocks = usable.map((s) => {
    const title = s.resource?.title || s.sphereFile?.title || s.sourceFilename || `Cours #${s.id}`;
    const raw = s.extractedText.trim();
    const selected =
      raw.length > perCourseBudget
        ? extractRelevantPassages(raw, querySample).text.slice(0, perCourseBudget)
        : raw;
    return `=== COURS : ${title} ===\n${selected}`;
  });

  return {
    coursText: blocks.join("\n\n---\n\n").slice(0, maxChars),
    courseCount: usable.length,
  };
}
