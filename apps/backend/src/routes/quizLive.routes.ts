import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { parseSlugId } from "../lib/hashids.js";
import { created, ok, list } from "../lib/envelope.js";
import { badRequest, notFound } from "../lib/errors.js";
import { resourceAccessibleForStudy } from "../lib/visibility.js";
import { currentUser, requireAuth } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { singleUpload } from "../middleware/upload.js";
import { checkGenerationQuota, incrementGenerationQuota } from "../middleware/generationQuota.js";
import { extractText } from "../services/extraction.js";
import { resolveExtractableFilename } from "./sphera/shared.js";
import { generateQuizFromPrompt, generateTool } from "../services/ai/index.js";
import { invalidatePreferencesCache, sanitizeLearningNotes } from "../services/ai/userContext.js";
import { storage, keyFromUrl } from "../services/storage.js";
import { resetRoomRuntimeState, type LiveQuestionItem, type QuizLiveMode } from "../realtime/quizLiveSocket.js";

export const quizLiveRouter: Router = Router();
const roomLookupRateLimit = rateLimit({ scope: "quiz-live-room", limit: 120, windowSeconds: 300 });

// ── Schemas ─────────────────────────────────────────────────────────────────

const LiveModeSchema = z.enum(["CLASSIC", "SPRINT_60S", "SURVIVAL"]).default("CLASSIC");
const DeliveryModeSchema = z.enum(["LIVE", "ASYNC_CHALLENGE"]).default("LIVE");

const ConfigSchema = z
  .object({
    sprintDurationSec: z.coerce.number().int().min(15).max(300).optional(),
    initialLives: z.coerce.number().int().min(1).max(5).optional(),
  })
  .optional();

const QuestionSchema = z.object({
  question: z.string().min(1),
  options: z.array(z.string()).length(4),
  correctIndex: z.coerce.number().min(0).max(3),
  timeLimit: z.coerce.number().optional().default(30),
  points: z.coerce.number().optional().default(1000),
  explanation: z.string().max(800).optional().nullable(),
  topicTag: z.string().max(100).optional().nullable(),
});

const PositiveHashOrNumericIdSchema = z
  .union([z.number(), z.string()])
  .transform((val) => parseSlugId(val, { context: "quiz-live:entityId" }))
  .refine((val): val is number => typeof val === "number" && Number.isInteger(val) && val > 0, {
    message: "Identifiant invalide.",
  });

const OptionalHashOrNumericIdSchema = z
  .union([z.number(), z.string()])
  .nullable()
  .optional()
  .transform((val) => {
    if (val === null || val === undefined || val === "") return null;
    return parseSlugId(val, { context: "quiz-live:entityId" });
  });

const CreateManualSchema = z.object({
  title: z.string().min(1),
  questions: z.array(QuestionSchema).min(1),
  mode: LiveModeSchema.optional().default("CLASSIC"),
  deliveryMode: DeliveryModeSchema.optional().default("LIVE"),
  expiresInHours: z.coerce.number().int().min(1).max(168).optional().default(48),
  sourceSessionId: OptionalHashOrNumericIdSchema,
  sourceSubjectId: OptionalHashOrNumericIdSchema,
  config: ConfigSchema,
});

// ── Helpers ─────────────────────────────────────────────────────────────────

function parseResourceId(input: unknown): number | null {
  if (typeof input === "number" && Number.isInteger(input) && input > 0) {
    return parseSlugId(input, { context: "quiz-live:resourceId" });
  }
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  // 1. Direct HashID ("2459VPpQ"), slug-HashID ("cours-reseaux-2459VPpQ") or legacy numeric
  const direct = parseSlugId(trimmed, { context: "quiz-live:resourceId" });
  if (direct) return direct;

  // 2. Full URL or relative path (e.g. https://campussphere.net/resources/mon-cours-2459VPpQ)
  try {
    const asUrl = /^https?:\/\//i.test(trimmed)
      ? new URL(trimmed)
      : new URL(trimmed.startsWith("/") ? `https://placeholder.local${trimmed}` : `https://placeholder.local/${trimmed}`);

    for (const key of ["resource", "resourceId", "resource_id", "id"]) {
      const qp = asUrl.searchParams.get(key);
      if (qp) {
        const parsed = parseSlugId(qp.trim(), { context: "quiz-live:resourceId" });
        if (parsed) return parsed;
      }
    }

    const segments = asUrl.pathname.split("/").filter(Boolean);
    for (let i = segments.length - 1; i >= 0; i--) {
      const seg = decodeURIComponent(segments[i]);
      const parsed = parseSlugId(seg, { context: "quiz-live:resourceId" });
      if (parsed) return parsed;
    }
  } catch {
    const lastSeg = trimmed.split(/[/?#]/).filter(Boolean).pop();
    if (lastSeg) {
      const parsed = parseSlugId(lastSeg, { context: "quiz-live:resourceId" });
      if (parsed) return parsed;
    }
  }

  return null;
}

async function extractTextFromResource(resourceId: number, viewerId: number): Promise<{ text: string; title: string }> {
  const resource = await prisma.resource.findFirst({
    where: {
      id: resourceId,
      AND: [await resourceAccessibleForStudy(viewerId)],
    },
  });

  if (!resource) {
    throw notFound("Ressource introuvable.");
  }

  const key = resource.storageKey ?? keyFromUrl(resource.fileUrl);
  if (!key) {
    throw badRequest("Ce document n'a pas de fichier associé dans le stockage.");
  }

  const buffer = await storage.get(key);
  const filename = resolveExtractableFilename(resource);
  const text = await extractText(buffer, filename);
  return { text, title: resource.title };
}

async function generateRoomCode() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(crypto.randomInt(0, chars.length));
  }
  return code;
}

async function getUniqueRoomCode() {
  let code = "";
  let exists = true;
  while (exists) {
    code = await generateRoomCode();
    const session = await prisma.quizLiveSession.findUnique({
      where: { roomCode: code },
    });
    if (!session) exists = false;
  }
  return code;
}

async function createSessionWithQuestions(
  hostId: number,
  title: string,
  questions: z.infer<typeof QuestionSchema>[],
  options?: {
    mode?: QuizLiveMode;
    deliveryMode?: "LIVE" | "ASYNC_CHALLENGE";
    expiresInHours?: number;
    sourceSessionId?: number | null;
    sourceSubjectId?: number | null;
    config?: { sprintDurationSec?: number; initialLives?: number };
  },
) {
  const roomCode = await getUniqueRoomCode();
  const mode = options?.mode ?? "CLASSIC";
  const deliveryMode = options?.deliveryMode ?? "LIVE";
  const expiresAt =
    deliveryMode === "ASYNC_CHALLENGE"
      ? new Date(Date.now() + (options?.expiresInHours ?? 48) * 3600 * 1000)
      : null;

  const session = await prisma.quizLiveSession.create({
    data: {
      roomCode,
      hostId,
      title,
      questions: questions as unknown as any,
      mode,
      deliveryMode,
      expiresAt,
      sourceSessionId: options?.sourceSessionId ?? null,
      sourceSubjectId: options?.sourceSubjectId ?? null,
      ...(options?.config ? { config: options.config as unknown as any } : {}),
    },
  });
  return session;
}

function cleanOptionText(text: string): string {
  if (typeof text !== "string") return "";
  return text.replace(/^[A-Da-d0-9][.)\-:]\s*/, "").trim();
}

function mapAiQuizQuestions(generatedQuestions: any[], defaultTime = 30, defaultPoints = 1000) {
  return generatedQuestions.map((q: any) => {
    let initialCorrectIndex = 0;
    const letter = typeof q.bonne_reponse === "string" ? q.bonne_reponse.trim().toUpperCase()[0] : "";
    if (letter === "A") initialCorrectIndex = 0;
    else if (letter === "B") initialCorrectIndex = 1;
    else if (letter === "C") initialCorrectIndex = 2;
    else if (letter === "D") initialCorrectIndex = 3;
    else if (typeof q.bonne_reponse === "number" && q.bonne_reponse >= 0 && q.bonne_reponse <= 3) {
      initialCorrectIndex = q.bonne_reponse;
    } else if (typeof q.correctIndex === "number" && q.correctIndex >= 0 && q.correctIndex <= 3) {
      initialCorrectIndex = q.correctIndex;
    }

    const rawOptions = Array.isArray(q.options) ? q.options : [];
    const fallbackLabels = ["Option A", "Option B", "Option C", "Option D"];

    const optionItems = [0, 1, 2, 3].map((i) => {
      const raw = rawOptions[i];
      const cleaned = cleanOptionText(raw || fallbackLabels[i]);
      return {
        text: cleaned || fallbackLabels[i],
        isCorrect: i === initialCorrectIndex,
      };
    });

    // Fisher-Yates shuffle to randomize answer position across A, B, C, D
    for (let i = optionItems.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [optionItems[i], optionItems[j]] = [optionItems[j], optionItems[i]];
    }

    const shuffledOptions = optionItems.map((item) => item.text);
    const newCorrectIndex = optionItems.findIndex((item) => item.isCorrect);

    const rawExplanation = typeof q.explication === "string" ? q.explication : typeof q.explanation === "string" ? q.explanation : "";
    const rawTopicTag =
      typeof q.theme === "string"
        ? q.theme
        : typeof q.topicTag === "string"
          ? q.topicTag
          : typeof q.notion === "string"
            ? q.notion
            : "";

    return {
      question: q.question || "Question",
      options: shuffledOptions,
      correctIndex: newCorrectIndex >= 0 ? newCorrectIndex : 0,
      timeLimit: typeof q.timeLimit === "number" && q.timeLimit > 0 ? q.timeLimit : defaultTime,
      points: typeof q.points === "number" && q.points > 0 ? q.points : defaultPoints,
      ...(rawExplanation.trim() ? { explanation: rawExplanation.trim().slice(0, 800) } : {}),
      ...(rawTopicTag.trim() ? { topicTag: rawTopicTag.trim().slice(0, 100) } : {}),
    };
  });
}

function extractQuestionsFromJsonPayload(raw: unknown): any[] {
  if (!raw || typeof raw !== "object") return [];
  const obj = raw as Record<string, unknown>;
  if (Array.isArray(obj.questions)) return obj.questions;
  if (obj.quiz && typeof obj.quiz === "object" && Array.isArray((obj.quiz as Record<string, unknown>).questions)) {
    return (obj.quiz as Record<string, unknown>).questions as any[];
  }
  return [];
}

// ── Routes ──────────────────────────────────────────────────────────────────

/**
 * 0. Sources Sphera v3.0 disponibles pour le sélecteur visuel (Matières 360° & Cours récents).
 */
quizLiveRouter.get("/sources/", requireAuth, async (req, res) => {
  const user = currentUser(req);

  const [subjects, sessions] = await Promise.all([
    prisma.studySubject.findMany({
      where: { ownerId: user.id, archivedAt: null },
      orderBy: [{ updatedAt: "desc" }],
      select: {
        id: true,
        name: true,
        color: true,
        _count: { select: { studySessions: true } },
      },
      take: 25,
    }),
    prisma.studySession.findMany({
      where: {
        ownerId: user.id,
        NOT: { extractedText: "" },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        sourceFilename: true,
        content: true,
        subjectId: true,
        resource: { select: { title: true } },
        subject: { select: { name: true, color: true } },
        artefacts: {
          where: { type: "quiz" },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { id: true, title: true, content: true },
        },
        createdAt: true,
      },
    }),
  ]);

  const formattedSessions = sessions.map((s) => {
    const artQuiz = s.artefacts[0];
    const artQuestions = artQuiz ? extractQuestionsFromJsonPayload(artQuiz.content) : [];
    const legacyQuestions = extractQuestionsFromJsonPayload(s.content);
    const existingCount = artQuestions.length > 0 ? artQuestions.length : legacyQuestions.length;
    const displayTitle =
      s.resource?.title ||
      (s.sourceFilename ? s.sourceFilename.replace(/\.[^/.]+$/, "") : "") ||
      `Cours #${s.id}`;
    return {
      id: s.id,
      title: displayTitle,
      subjectId: s.subjectId,
      subjectName: s.subject?.name ?? null,
      subjectColor: s.subject?.color ?? null,
      hasExistingQuiz: existingCount > 0,
      existingQuizCount: existingCount,
      existingQuizArtefactId: artQuiz?.id ?? null,
      createdAt: s.createdAt,
    };
  });

  return ok(res, {
    subjects: subjects.map((subj) => ({
      id: subj.id,
      name: subj.name,
      color: subj.color,
      coursesCount: subj._count.studySessions,
    })),
    sessions: formattedSessions,
  });
});

/**
 * 1. Génération de questions par Prompt direct (zéro fichier requis).
 */
quizLiveRouter.post("/generate-from-prompt/", requireAuth, checkGenerationQuota, async (req, res) => {
  const user = currentUser(req);
  const body = z
    .object({
      prompt: z.string().trim().min(3, "Décris un sujet d'au moins 3 caractères.").max(1000),
      title: z.string().trim().max(140).optional(),
      difficulty: z.enum(["lycee", "licence", "master"]).optional().default("licence"),
      questionCount: z.coerce.number().int().min(5).max(25).optional().default(10),
      timeLimit: z.coerce.number().int().min(5).max(300).optional().default(30),
      points: z.coerce.number().int().min(100).max(5000).optional().default(1000),
    })
    .parse(req.body ?? {});

  const generated = await generateQuizFromPrompt(
    body.prompt,
    { difficulty: body.difficulty, questionCount: body.questionCount },
    user.id,
  );
  if (!generated || !Array.isArray(generated.questions) || generated.questions.length === 0) {
    throw badRequest("Échec de la génération des questions par Sphera.");
  }

  const mappedQuestions = mapAiQuizQuestions(generated.questions, body.timeLimit, body.points);
  await incrementGenerationQuota(user.id, 1);

  const aiTitle = typeof generated.titre === "string" && generated.titre.trim() ? generated.titre.trim() : "";
  return ok(res, {
    title: body.title || aiTitle || body.prompt.slice(0, 70),
    questions: mappedQuestions,
    creditsUsed: 1,
  });
});

/**
 * 2. Pont natif Sphera v3.0 — Depuis un Cours existant (0 crédit IA si un Quiz existe déjà !).
 */
quizLiveRouter.post("/from-study-session/", requireAuth, async (req, res) => {
  const user = currentUser(req);
  const body = z
    .object({
      sessionId: PositiveHashOrNumericIdSchema,
      artefactId: OptionalHashOrNumericIdSchema,
      title: z.string().trim().max(140).optional(),
      timeLimit: z.coerce.number().int().min(5).max(300).optional().default(30),
      points: z.coerce.number().int().min(100).max(5000).optional().default(1000),
      regenerate: z.boolean().optional().default(false),
      autoCreate: z.boolean().optional().default(false),
      mode: LiveModeSchema.optional().default("CLASSIC"),
      deliveryMode: DeliveryModeSchema.optional().default("LIVE"),
      expiresInHours: z.coerce.number().int().min(1).max(168).optional().default(48),
      config: ConfigSchema,
    })
    .parse(req.body ?? {});

  const studySession = await prisma.studySession.findFirst({
    where: { id: body.sessionId, ownerId: user.id },
    include: {
      resource: { select: { title: true } },
      artefacts: {
        where: { type: "quiz" },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!studySession) {
    throw notFound("Cours introuvable.");
  }

  let rawQuestions: any[] = [];
  let creditsUsed = 0;

  if (!body.regenerate) {
    const matchedArtefact = body.artefactId
      ? studySession.artefacts.find((a) => a.id === body.artefactId)
      : studySession.artefacts[0];
    if (matchedArtefact) {
      rawQuestions = extractQuestionsFromJsonPayload(matchedArtefact.content);
    }
    if (rawQuestions.length === 0) {
      rawQuestions = extractQuestionsFromJsonPayload(studySession.content);
    }
  }

  if (rawQuestions.length === 0) {
    // Fallback: generate a new quiz from the course text (requires quota check)
    await new Promise<void>((resolve, reject) => {
      checkGenerationQuota(req, res, (err?: unknown) => (err ? reject(err) : resolve()));
    });
    const text = (studySession.extractedText || "").trim();
    if (text.length < 50) {
      throw badRequest("Ce cours ne contient pas assez de texte pour générer un quiz.");
    }
    const generated = await generateTool(text, "quiz", user.id);
    rawQuestions = Array.isArray(generated.questions) ? generated.questions : [];
    if (rawQuestions.length === 0) {
      throw badRequest("Impossible de générer un quiz à partir de ce cours.");
    }
    await incrementGenerationQuota(user.id, 1);
    creditsUsed = 1;
  }

  const mappedQuestions = mapAiQuizQuestions(rawQuestions, body.timeLimit, body.points);
  const resolvedTitle =
    body.title ||
    studySession.resource?.title ||
    (studySession.sourceFilename ? studySession.sourceFilename.replace(/\.[^/.]+$/, "") : "") ||
    "Quiz Live Sphera";

  if (body.autoCreate) {
    const liveSession = await createSessionWithQuestions(user.id, resolvedTitle, mappedQuestions, {
      mode: body.mode,
      deliveryMode: body.deliveryMode,
      expiresInHours: body.expiresInHours,
      sourceSessionId: studySession.id,
      sourceSubjectId: studySession.subjectId,
      config: body.config,
    });
    return created(res, { ...liveSession, creditsUsed });
  }

  return ok(res, {
    title: resolvedTitle,
    questions: mappedQuestions,
    sourceSessionId: studySession.id,
    sourceSubjectId: studySession.subjectId,
    creditsUsed,
  });
});

/**
 * 3. Pont natif Sphera v3.0 — Depuis une Matière 360° (compile les quiz existants à 0 crédit, ou génère).
 */
quizLiveRouter.post("/from-subject/", requireAuth, async (req, res) => {
  const user = currentUser(req);
  const body = z
    .object({
      subjectId: PositiveHashOrNumericIdSchema,
      title: z.string().trim().max(140).optional(),
      timeLimit: z.coerce.number().int().min(5).max(300).optional().default(30),
      points: z.coerce.number().int().min(100).max(5000).optional().default(1000),
      autoCreate: z.boolean().optional().default(false),
      mode: LiveModeSchema.optional().default("CLASSIC"),
      deliveryMode: DeliveryModeSchema.optional().default("LIVE"),
      expiresInHours: z.coerce.number().int().min(1).max(168).optional().default(48),
      config: ConfigSchema,
    })
    .parse(req.body ?? {});

  const subject = await prisma.studySubject.findFirst({
    where: { id: body.subjectId, ownerId: user.id },
    include: {
      studySessions: {
        orderBy: { createdAt: "desc" },
        take: 10,
        include: {
          resource: { select: { title: true } },
          artefacts: {
            where: { type: "quiz" },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      },
    },
  });

  if (!subject) {
    throw notFound("Matière introuvable.");
  }

  // Try compiling existing quiz questions across the subject's courses for 0 AI credit!
  const pooledQuestions: any[] = [];
  for (const s of subject.studySessions) {
    const qs = s.artefacts[0]
      ? extractQuestionsFromJsonPayload(s.artefacts[0].content)
      : extractQuestionsFromJsonPayload(s.content);
    const chapterLabel = (s.resource?.title || s.sourceFilename || subject.name).slice(0, 60);
    for (const q of qs) {
      pooledQuestions.push({
        ...q,
        theme: q.theme || q.topicTag || chapterLabel,
      });
    }
  }

  let rawQuestions: any[] = [];
  let creditsUsed = 0;

  if (pooledQuestions.length >= 5) {
    // Shuffle and pick up to 15 diverse questions across chapters
    for (let i = pooledQuestions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pooledQuestions[i], pooledQuestions[j]] = [pooledQuestions[j], pooledQuestions[i]];
    }
    rawQuestions = pooledQuestions.slice(0, 15);
  } else {
    const combinedText = subject.studySessions
      .map(
        (s) =>
          `=== ${s.resource?.title || s.sourceFilename || "Chapitre"} ===\n${(s.extractedText || "").slice(0, 6000)}`,
      )
      .filter((t) => t.length > 60)
      .join("\n\n")
      .slice(0, 28_000);

    await new Promise<void>((resolve, reject) => {
      checkGenerationQuota(req, res, (err?: unknown) => (err ? reject(err) : resolve()));
    });

    const generated =
      combinedText.length >= 100
        ? await generateTool(combinedText, "quiz", user.id)
        : await generateQuizFromPrompt(subject.name, { difficulty: "licence", questionCount: 10 }, user.id);

    rawQuestions = Array.isArray(generated.questions) ? generated.questions : [];
    if (rawQuestions.length === 0) {
      throw badRequest("Impossible de générer un quiz pour cette matière.");
    }
    await incrementGenerationQuota(user.id, 1);
    creditsUsed = 1;
  }

  const mappedQuestions = mapAiQuizQuestions(rawQuestions, body.timeLimit, body.points);
  const resolvedTitle = body.title || `Défi ${subject.name}`;

  if (body.autoCreate) {
    const liveSession = await createSessionWithQuestions(user.id, resolvedTitle, mappedQuestions, {
      mode: body.mode,
      deliveryMode: body.deliveryMode,
      expiresInHours: body.expiresInHours,
      sourceSubjectId: subject.id,
      config: body.config,
    });
    return created(res, { ...liveSession, creditsUsed });
  }

  return ok(res, {
    title: resolvedTitle,
    questions: mappedQuestions,
    sourceSubjectId: subject.id,
    creditsUsed,
  });
});

/**
 * 4. Génération de questions par Sphera depuis PDF ou Ressource Campus (prévisualisation).
 */
quizLiveRouter.post(
  "/generate-questions/",
  requireAuth,
  singleUpload("file", "resource"),
  checkGenerationQuota,
  async (req, res) => {
    const user = currentUser(req);
    let title = (req.body?.title as string)?.trim() || "";
    const defaultTime = Number(req.body?.timeLimit) || 30;
    const defaultPoints = Number(req.body?.points) || 1000;

    let textToExtract = "";

    if (req.file) {
      textToExtract = await extractText(req.file.buffer, req.file.originalname);
      if (!title && req.file.originalname) {
        title = req.file.originalname.replace(/\.[^/.]+$/, "");
      }
    } else {
      const resId = parseResourceId(req.body?.resourceId ?? req.body?.resource_id ?? req.body?.resourceInput);
      if (!resId) {
        throw badRequest("Veuillez sélectionner un fichier ou indiquer un lien/ID de document valide.");
      }
      const resData = await extractTextFromResource(resId, user.id);
      textToExtract = resData.text;
      if (!title) title = resData.title;
    }

    if (!textToExtract || textToExtract.trim().length < 50) {
      throw badRequest("Ce document ne contient pas assez de texte extractible pour concevoir un quiz.");
    }

    const generated = await generateTool(textToExtract, "quiz", user.id);
    if (!generated || !Array.isArray(generated.questions) || generated.questions.length === 0) {
      throw badRequest("Échec de la génération des questions par l'assistant Sphera.");
    }

    const mappedQuestions = mapAiQuizQuestions(generated.questions, defaultTime, defaultPoints);
    await incrementGenerationQuota(user.id, 1);

    return ok(res, {
      title: title || "Quiz Live Sphera",
      questions: mappedQuestions,
    });
  },
);

/**
 * 5. Création manuelle / définitive d'une session (live ou défi 48 h, classique / 60s / survie).
 */
quizLiveRouter.post("/create-manual/", requireAuth, async (req, res) => {
  const data = CreateManualSchema.parse(req.body);
  const user = currentUser(req);
  const session = await createSessionWithQuestions(user.id, data.title, data.questions, {
    mode: data.mode,
    deliveryMode: data.deliveryMode,
    expiresInHours: data.expiresInHours,
    sourceSessionId: data.sourceSessionId,
    sourceSubjectId: data.sourceSubjectId,
    config: data.config,
  });
  return created(res, session);
});

/**
 * 6. Génération directe depuis une ressource (rétrocompatibilité).
 */
quizLiveRouter.post("/generate-and-create/", requireAuth, checkGenerationQuota, async (req, res) => {
  const user = currentUser(req);
  const rawId = req.body?.resourceId ?? req.body?.resource_id ?? req.body?.resourceInput;
  const resId = parseResourceId(rawId);
  if (!resId) {
    throw badRequest("Lien ou identifiant de ressource invalide.");
  }

  const { text: textToExtract, title: resTitle } = await extractTextFromResource(resId, user.id);
  if (!textToExtract || textToExtract.trim().length < 50) {
    throw badRequest("Ce document ne contient pas de texte extractible.");
  }

  const title = (req.body?.title as string)?.trim() || resTitle || "Quiz Live";
  const defaultTime = Number(req.body?.timeLimit) || 30;
  const defaultPoints = Number(req.body?.points) || 1000;

  const generated = await generateTool(textToExtract, "quiz", user.id);
  if (!generated || !Array.isArray(generated.questions) || generated.questions.length === 0) {
    throw badRequest("Échec de la génération du quiz.");
  }

  const mappedQuestions = mapAiQuizQuestions(generated.questions, defaultTime, defaultPoints);
  const session = await createSessionWithQuestions(user.id, title, mappedQuestions);
  await incrementGenerationQuota(user.id, 1);
  return created(res, session);
});

/**
 * 7. Génération directe depuis un upload (rétrocompatibilité).
 */
quizLiveRouter.post(
  "/generate-from-upload/",
  requireAuth,
  singleUpload("file", "resource"),
  checkGenerationQuota,
  async (req, res) => {
    const user = currentUser(req);
    if (!req.file) {
      throw badRequest("Veuillez sélectionner un fichier.");
    }

    const title =
      (req.body?.title as string)?.trim() || req.file.originalname.replace(/\.[^/.]+$/, "") || "Quiz Généré";
    const defaultTime = Number(req.body?.timeLimit) || 30;
    const defaultPoints = Number(req.body?.points) || 1000;

    const textToExtract = await extractText(req.file.buffer, req.file.originalname);
    if (!textToExtract || textToExtract.trim().length < 50) {
      throw badRequest("Ce document ne contient pas assez de texte extractible.");
    }

    const generated = await generateTool(textToExtract, "quiz", user.id);
    if (!generated || !Array.isArray(generated.questions) || generated.questions.length === 0) {
      throw badRequest("Échec de la génération du quiz.");
    }

    const mappedQuestions = mapAiQuizQuestions(generated.questions, defaultTime, defaultPoints);
    const session = await createSessionWithQuestions(user.id, title, mappedQuestions);
    await incrementGenerationQuota(user.id, 1);
    return created(res, session);
  },
);

/**
 * 8. Importation JSON
 */
quizLiveRouter.post("/import-json/", requireAuth, singleUpload("file", "other"), async (req, res) => {
  const user = currentUser(req);
  const title = (req.body?.title as string)?.trim() || "Quiz Importé";

  if (!req.file) {
    throw badRequest("Veuillez sélectionner un fichier JSON.");
  }

  try {
    const fileContent = req.file.buffer.toString("utf-8");
    const parsed = JSON.parse(fileContent);

    let questionsToImport: any[] = [];
    if (Array.isArray(parsed)) {
      questionsToImport = parsed;
    } else if (parsed.questions && Array.isArray(parsed.questions)) {
      questionsToImport = parsed.questions;
    } else {
      throw badRequest("Format JSON invalide. Une liste de questions est requise.");
    }

    const data = CreateManualSchema.parse({ title, questions: questionsToImport });
    const session = await createSessionWithQuestions(user.id, data.title, data.questions);
    return created(res, session);
  } catch (err) {
    if (err instanceof z.ZodError) {
      throw badRequest(`Format de question invalide dans le JSON: ${err.errors.map((e) => e.message).join(", ")}`);
    }
    throw badRequest("Fichier JSON invalide.");
  }
});

quizLiveRouter.get("/my-sessions/", requireAuth, async (req, res) => {
  const user = currentUser(req);
  const sessions = await prisma.quizLiveSession.findMany({
    where: { hostId: user.id },
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { participants: true } },
    },
  });
  return list(
    res,
    sessions.map((s) => ({
      ...s,
      participantCount: s._count.participants,
    })),
  );
});

/**
 * 9. Défi Asynchrone 24–48 h — Lecture (sans correctIndex, anti-triche).
 */
quizLiveRouter.get("/:roomCode/challenge/", roomLookupRateLimit, async (req, res) => {
  const roomCode = (req.params.roomCode as string).toUpperCase().trim();
  const session = await prisma.quizLiveSession.findUnique({
    where: { roomCode },
    include: {
      participants: {
        orderBy: [{ score: "desc" }, { id: "asc" }],
        take: 50,
        select: {
          id: true,
          displayName: true,
          score: true,
          streak: true,
          lives: true,
          userId: true,
          completedAt: true,
        },
      },
      _count: { select: { participants: true } },
    },
  });

  if (!session) throw notFound("Défi introuvable.");

  const questions = ((session.questions as unknown as LiveQuestionItem[]) || []).map((q, idx) => ({
    questionIndex: idx,
    question: q.question,
    options: q.options,
    timeLimit: typeof q.timeLimit === "number" && q.timeLimit > 0 ? q.timeLimit : 30,
    points: typeof q.points === "number" && q.points > 0 ? q.points : 1000,
    topicTag: q.topicTag || null,
  }));

  const isExpired = Boolean(session.expiresAt && session.expiresAt.getTime() < Date.now());

  return ok(res, {
    roomCode: session.roomCode,
    title: session.title,
    mode: session.mode,
    deliveryMode: session.deliveryMode,
    status: session.status,
    expiresAt: session.expiresAt,
    expired: isExpired,
    config: session.config ?? {},
    questionCount: questions.length,
    questions,
    leaderboard: session.participants.map(({ id, displayName, score, streak, lives, userId, completedAt }) => ({
      id,
      displayName,
      score,
      streak,
      lives,
      userId: req.user && req.user.id === userId ? userId : undefined,
      completedAt,
    })),
    participantCount: session._count.participants,
  });
});

/**
 * 10. Défi Asynchrone 24–48 h — Soumission & correction serveur (vitesse + streak + survie + 60s).
 */
quizLiveRouter.post("/:roomCode/challenge/submit/", roomLookupRateLimit, async (req, res) => {
  const roomCode = (req.params.roomCode as string).toUpperCase().trim();
  const body = z
    .object({
      displayName: z.string().trim().min(1, "Choisis un pseudo.").max(30),
      guestToken: z.string().trim().min(8).max(64).optional(),
      elapsedTotalSec: z.coerce.number().min(0).max(3600).optional(),
      answers: z.array(
        z.object({
          questionIndex: z.coerce.number().int().min(0),
          selectedIndex: z.coerce.number().int().min(0).max(3).nullable(),
          timeToAnswerSec: z.coerce.number().min(0).max(600).optional().default(15),
        }),
      ),
    })
    .parse(req.body ?? {});

  const session = await prisma.quizLiveSession.findUnique({ where: { roomCode } });
  if (!session) throw notFound("Défi introuvable.");

  if (session.expiresAt && session.expiresAt.getTime() < Date.now()) {
    throw badRequest("Ce défi a expiré — tu ne peux plus soumettre de score.");
  }

  const questions = (session.questions as unknown as LiveQuestionItem[]) || [];
  const mode = (session.mode || "CLASSIC") as QuizLiveMode;
  const cfg = (session.config as { sprintDurationSec?: number; initialLives?: number } | null) || {};
  const initialLives = mode === "SURVIVAL" ? (cfg.initialLives ?? 3) : null;

  const answersByIdx = new Map<number, { selectedIndex: number | null; timeToAnswerSec: number }>();
  for (const a of body.answers) {
    if (!answersByIdx.has(a.questionIndex)) {
      answersByIdx.set(a.questionIndex, {
        selectedIndex: a.selectedIndex,
        timeToAnswerSec: a.timeToAnswerSec ?? 15,
      });
    }
  }

  let totalScore = 0;
  let currentStreak = 0;
  let maxStreak = 0;
  let correctCount = 0;
  let lives = initialLives;
  let eliminated = false;

  const review: Array<{
    questionIndex: number;
    question: string;
    options: string[];
    selectedIndex: number | null;
    correctIndex: number;
    correct: boolean;
    pointsEarned: number;
    explanation: string | null;
    topicTag: string | null;
  }> = [];

  const logsToStore: Array<{
    questionIndex: number;
    selectedIndex: number | null;
    correct: boolean;
    pointsEarned: number;
  }> = [];

  for (let idx = 0; idx < questions.length; idx++) {
    const q = questions[idx];
    const submitted = answersByIdx.get(idx);
    // In SPRINT_60S, only score questions the player actually reached within 60s
    if (mode === "SPRINT_60S" && !submitted) {
      continue;
    }

    const selectedIndex = submitted?.selectedIndex ?? null;
    const isCorrect = selectedIndex !== null && selectedIndex === q.correctIndex;
    let pointsEarned = 0;

    if (!eliminated) {
      if (isCorrect) {
        correctCount++;
        currentStreak++;
        if (currentStreak > maxStreak) maxStreak = currentStreak;
        const maxPoints = typeof q.points === "number" && q.points > 0 ? q.points : 1000;
        const timeLimit = typeof q.timeLimit === "number" && q.timeLimit > 0 ? q.timeLimit : 30;
        if (mode === "SPRINT_60S") {
          const streakBonus = currentStreak >= 3 ? Math.min(300, (currentStreak - 2) * 100) : 0;
          pointsEarned = maxPoints + streakBonus;
        } else {
          const elapsed = Math.max(0, Math.min(timeLimit, submitted?.timeToAnswerSec ?? timeLimit / 2));
          const speedRatio = Math.max(0, Math.min(1, 1 - elapsed / timeLimit));
          const basePts = Math.round(maxPoints * (0.5 + 0.5 * speedRatio));
          const streakBonus = currentStreak >= 3 ? Math.min(300, (currentStreak - 2) * 100) : 0;
          pointsEarned = basePts + streakBonus;
        }
        totalScore += pointsEarned;
      } else {
        currentStreak = 0;
        if (mode === "SURVIVAL" && typeof lives === "number") {
          lives = Math.max(0, lives - 1);
          if (lives <= 0) eliminated = true;
        }
      }
    }

    logsToStore.push({ questionIndex: idx, selectedIndex, correct: isCorrect, pointsEarned });
    review.push({
      questionIndex: idx,
      question: q.question,
      options: q.options,
      selectedIndex,
      correctIndex: q.correctIndex,
      correct: isCorrect,
      pointsEarned,
      explanation: q.explanation || null,
      topicTag: q.topicTag || null,
    });
  }

  const userId = req.user?.id ?? null;
  const guestToken = !userId ? body.guestToken || crypto.randomUUID() : null;

  let participant = userId
    ? await prisma.quizLiveParticipant.findFirst({ where: { sessionId: session.id, userId } })
    : guestToken
      ? await prisma.quizLiveParticipant.findFirst({ where: { sessionId: session.id, guestToken } })
      : null;

  if (participant) {
    // Keep best score if replaying, update completion timestamp
    const bestScore = Math.max(participant.score, totalScore);
    participant = await prisma.quizLiveParticipant.update({
      where: { id: participant.id },
      data: {
        displayName: body.displayName,
        score: bestScore,
        streak: Math.max(participant.streak, maxStreak),
        lives,
        answers: logsToStore as unknown as any,
        completedAt: new Date(),
      },
    });
  } else {
    let finalName = body.displayName;
    if (!userId) {
      const sameNameCount = await prisma.quizLiveParticipant.count({
        where: { sessionId: session.id, displayName: body.displayName },
      });
      if (sameNameCount > 0) {
        finalName = `${body.displayName.slice(0, 25)} #${sameNameCount + 1}`;
      }
    }
    participant = await prisma.quizLiveParticipant.create({
      data: {
        sessionId: session.id,
        userId,
        guestToken,
        displayName: finalName,
        score: totalScore,
        streak: maxStreak,
        lives,
        answers: logsToStore as unknown as any,
        completedAt: new Date(),
      },
    });
  }

  const leaderboardRows = await prisma.quizLiveParticipant.findMany({
    where: { sessionId: session.id },
    orderBy: [{ score: "desc" }, { id: "asc" }],
    take: 50,
    select: {
      id: true,
      displayName: true,
      score: true,
      streak: true,
      lives: true,
      userId: true,
    },
  });

  const rankIndex = leaderboardRows.findIndex((p) => p.id === participant!.id);

  return ok(res, {
    participantId: participant.id,
    displayName: participant.displayName,
    score: totalScore,
    bestScore: participant.score,
    maxStreak,
    correctCount,
    totalAnswered: review.length,
    lives,
    eliminated,
    rank: rankIndex >= 0 ? rankIndex + 1 : leaderboardRows.length,
    totalParticipants: leaderboardRows.length,
    leaderboard: leaderboardRows.map((p) => ({
      id: p.id,
      displayName: p.displayName,
      score: p.score,
      streak: p.streak,
      lives: p.lives,
      userId: userId && p.userId === userId ? p.userId : undefined,
      isCurrentPlayer: p.id === participant!.id,
    })),
    review,
  });
});

/**
 * 11. Boucle v3.0 — Enregistre les notions ratées dans la Mémoire d'apprentissage Sphera.
 */
quizLiveRouter.post("/:roomCode/sync-mistakes/", requireAuth, async (req, res) => {
  const user = currentUser(req);
  const roomCode = (req.params.roomCode as string).toUpperCase().trim();
  const body = z
    .object({
      missedTopics: z.array(z.string().trim().min(1).max(160)).min(1).max(8),
      quizTitle: z.string().trim().max(140).optional(),
    })
    .parse(req.body ?? {});

  const session = await prisma.quizLiveSession.findUnique({
    where: { roomCode },
    select: { title: true },
  });

  const titleLabel = body.quizTitle || session?.title || `Défi ${roomCode}`;
  const noteLine = `À consolider (${titleLabel}) : ${body.missedTopics.slice(0, 5).join(", ")}`;

  const existing = await prisma.spheraPreferences.findUnique({
    where: { userId: user.id },
    select: { learningNotes: true },
  });

  const currentNotes = sanitizeLearningNotes(existing?.learningNotes ?? []);
  const nextNotes = sanitizeLearningNotes([...currentNotes, noteLine.slice(0, 140)]);

  await prisma.spheraPreferences.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      memoryEnabled: true,
      learningNotes: nextNotes as unknown as any,
    },
    update: {
      memoryEnabled: true,
      learningNotes: nextNotes as unknown as any,
    },
  });
  invalidatePreferencesCache(user.id);

  return ok(res, { savedNote: noteLine.slice(0, 140) });
});

quizLiveRouter.delete("/:roomCode/", requireAuth, async (req, res) => {
  const user = currentUser(req);
  const roomCode = (req.params.roomCode as string).toUpperCase().trim();

  const session = await prisma.quizLiveSession.findUnique({
    where: { roomCode },
  });

  if (!session) throw notFound();
  if (session.hostId !== user.id) throw badRequest("Non autorisé");

  resetRoomRuntimeState(roomCode);
  await prisma.quizLiveSession.delete({
    where: { roomCode },
  });

  return ok(res, { success: true });
});

quizLiveRouter.patch("/:roomCode/reset/", requireAuth, async (req, res) => {
  const user = currentUser(req);
  const roomCode = (req.params.roomCode as string).toUpperCase().trim();

  const session = await prisma.quizLiveSession.findUnique({
    where: { roomCode },
  });

  if (!session) throw notFound();
  if (session.hostId !== user.id) throw badRequest("Non autorisé");

  await prisma.quizLiveParticipant.deleteMany({
    where: { sessionId: session.id },
  });

  await prisma.quizLiveSession.update({
    where: { id: session.id },
    data: {
      status: "WAITING",
      currentQuestionIndex: 0,
    },
  });

  // Purge in-memory WebSocket runtime state to guarantee DB/RAM consistency
  resetRoomRuntimeState(roomCode);

  return ok(res, { success: true });
});

quizLiveRouter.get("/:roomCode/host/", requireAuth, async (req, res) => {
  const user = currentUser(req);
  const roomCode = (req.params.roomCode as string).toUpperCase().trim();

  const session = await prisma.quizLiveSession.findUnique({
    where: { roomCode },
    include: {
      participants: {
        select: { id: true, displayName: true, score: true, streak: true, lives: true, userId: true },
        orderBy: { id: "asc" },
      },
      _count: {
        select: { participants: true },
      },
    },
  });

  if (!session) throw notFound("Session introuvable");
  if (session.hostId !== user.id) throw badRequest("Non autorisé");

  return ok(res, {
    id: session.id,
    roomCode: session.roomCode,
    title: session.title,
    status: session.status,
    mode: session.mode,
    deliveryMode: session.deliveryMode,
    expiresAt: session.expiresAt,
    config: session.config ?? {},
    sourceSessionId: session.sourceSessionId,
    sourceSubjectId: session.sourceSubjectId,
    questions: session.questions,
    participants: session.participants,
    participantCount: session.participants.length,
    createdAt: session.createdAt,
  });
});

quizLiveRouter.patch("/:roomCode/questions/", requireAuth, async (req, res) => {
  const user = currentUser(req);
  const roomCode = (req.params.roomCode as string).toUpperCase().trim();

  const session = await prisma.quizLiveSession.findUnique({
    where: { roomCode },
  });

  if (!session) throw notFound("Session introuvable");
  if (session.hostId !== user.id) throw badRequest("Non autorisé");
  if (session.status !== "WAITING" && session.deliveryMode !== "ASYNC_CHALLENGE") {
    throw badRequest("Impossible de modifier les questions d'une partie déjà lancée");
  }

  const UpdateSchema = z.object({
    title: z.string().min(1).optional(),
    questions: z.array(QuestionSchema).min(1, "Au moins une question est requise"),
  });

  const parsed = UpdateSchema.parse(req.body);

  const updated = await prisma.quizLiveSession.update({
    where: { roomCode },
    data: {
      ...(parsed.title ? { title: parsed.title } : {}),
      questions: parsed.questions as unknown as any,
    },
  });

  return ok(res, {
    id: updated.id,
    roomCode: updated.roomCode,
    title: updated.title,
    questions: updated.questions,
    status: updated.status,
    mode: updated.mode,
    deliveryMode: updated.deliveryMode,
  });
});

quizLiveRouter.get("/:roomCode/", roomLookupRateLimit, async (req, res) => {
  const roomCode = (req.params.roomCode as string).toUpperCase().trim();
  const session = await prisma.quizLiveSession.findUnique({
    where: { roomCode },
    include: {
      _count: {
        select: { participants: true },
      },
    },
  });

  if (!session) {
    throw notFound();
  }

  return ok(res, {
    title: session.title,
    status: session.status,
    mode: session.mode,
    deliveryMode: session.deliveryMode,
    expiresAt: session.expiresAt,
    config: session.config ?? {},
    participantCount: session._count.participants,
  });
});

quizLiveRouter.get("/:roomCode/participants/", roomLookupRateLimit, async (req, res) => {
  const roomCode = (req.params.roomCode as string).toUpperCase().trim();
  const session = await prisma.quizLiveSession.findUnique({
    where: { roomCode },
    include: {
      participants: {
        select: { id: true, displayName: true, score: true, streak: true, lives: true, userId: true },
        orderBy: { id: "asc" },
      },
    },
  });

  if (!session) {
    throw notFound("Session introuvable");
  }

  const isHostViewer = Boolean(req.user && req.user.id === session.hostId);
  const participants = isHostViewer
    ? session.participants
    : session.participants.map(({ id, displayName, score, streak, lives }) => ({
        id,
        displayName,
        score,
        streak,
        lives,
      }));

  return ok(res, {
    participants,
    participantCount: participants.length,
  });
});
