import { Router } from "express";
import { z } from "zod";
import { type Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { created, list, ok } from "../../lib/envelope.js";
import { badRequest, forbidden, notFound } from "../../lib/errors.js";
import { currentUser } from "../../middleware/auth.js";
import { singleUpload } from "../../middleware/upload.js";
import { storage } from "../../services/storage.js";
import { extractText } from "../../services/extraction.js";
import { getUserLearningMemory, invalidatePreferencesCache, sanitizeLearningNotes } from "../../services/ai/userContext.js";
import {
  chatActionSchema,
  generateAnnale,
  generateQaAnswer,
  generateTool,
  streamQaAnswer,
  isVisionConfigured,
  isVoiceTranscriptionConfigured,
  isWebSearchConfigured,
  parseChatActions,
  planWebSearch,
  processHybridChatActions,
  resolveOrCreateSubjectForAction,
  searchWeb,
  stripChatProtocolBlocks,
  synthesizeTopicCourseMaterial,
  transcribeAudioWithGroq,
  undoActionPayloadSchema,
  undoLightweightChatAction,
  type AttachedDocumentExcerpt,
  type ChatActionEnvelope,
  type VisionImageInput,
  type WebSource,
} from "../../services/ai/index.js";
import {
  generateAll,
  idParam,
  ownStudySession,
  reserveQuotaOr429,
  toPrismaTool,
  type QaEntry,
} from "./shared.js";
import { refundGenerationQuota } from "../../middleware/generationQuota.js";
import { encodeHashId } from "../../lib/hashids.js";
import {
  buildRevisionSchedule,
  extractSessionChapters,
  todayIsoDate,
  type SchedulerSubjectInput,
} from "../../services/planner/revisionScheduler.js";
import {
  buildSubjectReferenceCourseText,
  extractAnnaleCourseCitations,
  getOrComputeSubjectInsights,
  invalidateSubjectInsights,
  normalizeTopicKey,
} from "../../services/sphera/subjectInsights.js";

export const spheraChatRouter: Router = Router();

/**
 * GET /sessions/<id>/threads/
 * Lists all chat threads and their messages for a session.
 */
spheraChatRouter.get("/sessions/:id/threads/", async (req, res) => {
  const me = currentUser(req);
  const session = await ownStudySession(idParam(req), me.id);

  const threads = await prisma.chatThread.findMany({
    where: { sessionId: session.id, ownerId: me.id },
    include: {
      messages: { orderBy: { createdAt: "asc" } },
    },
    orderBy: { createdAt: "desc" },
  });

  list(res, threads);
});

/**
 * POST /sessions/<id>/threads/
 * Creates a new chat thread for this session.
 */
spheraChatRouter.post("/sessions/:id/threads/", async (req, res) => {
  const me = currentUser(req);
  const session = await ownStudySession(idParam(req), me.id);
  const { title } = z.object({ title: z.string().trim().optional() }).parse(req.body ?? {});

  const thread = await prisma.chatThread.create({
    data: {
      sessionId: session.id,
      ownerId: me.id,
      title: title || "Nouvelle discussion",
    },
    include: {
      messages: true,
    },
  });

  created(res, thread);
});

/**
 * GET /subjects/<subjectId>/threads/
 * Lists all persistent chat threads directly attached to a Matière (Workspace 360°).
 */
spheraChatRouter.get("/subjects/:subjectId/threads/", async (req, res) => {
  const me = currentUser(req);
  const subjectId = idParam(req, "subjectId");
  const subject = await prisma.studySubject.findFirst({
    where: { id: subjectId, ownerId: me.id },
    select: { id: true },
  });
  if (!subject) throw notFound("Matière introuvable.");

  const threads = await prisma.chatThread.findMany({
    where: { subjectId: subject.id, ownerId: me.id },
    include: {
      messages: { orderBy: { createdAt: "asc" } },
    },
    orderBy: { updatedAt: "desc" },
  });

  list(res, threads);
});

/**
 * POST /subjects/<subjectId>/threads/
 * Creates a persistent chat thread permanently bound to this Matière (no need to re-attach @context).
 */
spheraChatRouter.post("/subjects/:subjectId/threads/", async (req, res) => {
  const me = currentUser(req);
  const subjectId = idParam(req, "subjectId");
  const { title } = z.object({ title: z.string().trim().max(120).optional() }).parse(req.body ?? {});

  const subject = await prisma.studySubject.findFirst({
    where: { id: subjectId, ownerId: me.id },
    select: { id: true, name: true },
  });
  if (!subject) throw notFound("Matière introuvable.");

  let container = await prisma.studySession.findFirst({
    where: {
      ownerId: me.id,
      sourceFilename: { in: ["__sphera_standalone_chat__", "Discussion libre"] },
    },
  });
  if (!container) {
    container = await prisma.studySession.create({
      data: {
        ownerId: me.id,
        sourceFilename: "__sphera_standalone_chat__",
        extractedText: "",
        toolTypes: [],
      },
    });
  }

  const thread = await prisma.chatThread.create({
    data: {
      sessionId: container.id,
      ownerId: me.id,
      subjectId: subject.id,
      title: title || `Chat — ${subject.name}`.slice(0, 120),
    },
    include: {
      messages: { orderBy: { createdAt: "asc" } },
    },
  });

  created(res, thread);
});

/**
 * GET /chat/capabilities/
 * Reports optional chat superpowers enabled on the server (web search, multimodal vision & voice dictation).
 */
spheraChatRouter.get("/chat/capabilities/", async (_req, res) => {
  ok(res, {
    webSearch: isWebSearchConfigured(),
    vision: isVisionConfigured(),
    voice: isVoiceTranscriptionConfigured(),
  });
});

/**
 * POST /chat/transcribe/
 * Transcribes a voice dictation clip via Groq Whisper (`whisper-large-v3-turbo`).
 */
spheraChatRouter.post("/chat/transcribe/", singleUpload("audio", "chatAudio"), async (req, res) => {
  const file = req.file;
  if (!file) throw badRequest("Aucun fichier audio reçu.");

  const rawLang = typeof req.body?.language === "string" ? req.body.language.trim() : undefined;
  const result = await transcribeAudioWithGroq(file.buffer, {
    mimeType: file.mimetype,
    originalName: file.originalname,
    language: rawLang,
  });

  ok(res, result);
});

/**
 * GET /chat/memory/
 * Returns the student's live adaptive learning memory snapshot (upcoming exams,
 * weak/strong courses from StudyProgress, today's tasks, and custom notes).
 */
spheraChatRouter.get("/chat/memory/", async (req, res) => {
  const me = currentUser(req);
  const snapshot = await getUserLearningMemory(me.id);
  ok(res, snapshot);
});

/**
 * PATCH /chat/memory/
 * Toggles adaptive learning memory and/or updates the student's custom memory notes.
 */
spheraChatRouter.patch("/chat/memory/", async (req, res) => {
  const me = currentUser(req);
  const body = z
    .object({
      enabled: z.boolean().optional(),
      learningNotes: z.array(z.string().trim().max(160)).max(12).optional(),
    })
    .parse(req.body ?? {});

  const nextNotes = body.learningNotes !== undefined ? sanitizeLearningNotes(body.learningNotes) : undefined;

  await prisma.spheraPreferences.upsert({
    where: { userId: me.id },
    create: {
      userId: me.id,
      memoryEnabled: body.enabled ?? true,
      learningNotes: (nextNotes ?? []) as unknown as Prisma.InputJsonValue,
    },
    update: {
      ...(body.enabled !== undefined ? { memoryEnabled: body.enabled } : {}),
      ...(nextNotes !== undefined ? { learningNotes: nextNotes as unknown as Prisma.InputJsonValue } : {}),
    },
  });

  invalidatePreferencesCache(me.id);
  const refreshed = await getUserLearningMemory(me.id);
  ok(res, refreshed);
});

/**
 * POST /chat/attachments/
 * Uploads an image or PDF attachment for Sphera Chat into organized object storage
 * (`sphera/chat/u-<userId>/<date>/<uuid>.<ext>`).
 */
spheraChatRouter.post("/chat/attachments/", singleUpload("file", "chatAttachment"), async (req, res) => {
  const me = currentUser(req);
  const file = req.file;
  if (!file) throw badRequest("Aucun fichier reçu.");

  const isPdf = file.mimetype === "application/pdf" || /\.pdf$/i.test(file.originalname);
  const isImage = file.mimetype.startsWith("image/");
  if (!isPdf && !isImage) {
    throw badRequest("Format non supporté. Utilise une image (JPG, PNG, WEBP) ou un PDF.");
  }

  let hasText: boolean | undefined;
  if (isPdf) {
    try {
      const extractedText = await extractText(file.buffer, file.originalname);
      hasText = Boolean(extractedText && extractedText.trim().length >= 30);
    } catch {
      hasText = false;
    }
  }

  const stored = await storage.put({
    buffer: file.buffer,
    originalName: file.originalname || (isPdf ? "document.pdf" : "image.png"),
    contentType: file.mimetype,
    prefix: `sphera/chat/u-${me.id}`,
  });

  created(res, {
    type: isPdf ? "pdf" : "image",
    name: file.originalname || (isPdf ? "document.pdf" : "image.png"),
    mimeType: file.mimetype,
    size: stored.size,
    url: stored.url,
    storageKey: stored.key,
    ...(hasText !== undefined ? { hasText } : {}),
  });
});

const chatAttachmentSchema = z.object({
  type: z.enum(["image", "pdf"]),
  name: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().min(1).max(120),
  size: z.coerce.number().int().min(0).max(15 * 1024 * 1024),
  url: z.string().trim().min(1).max(2048),
  storageKey: z.string().trim().min(1).max(512),
});

/**
 * POST /threads/<threadId>/messages/
 * Sends a message in a chat thread. 100% FREE (0 quota consumed).
 */
spheraChatRouter.post("/threads/:threadId/messages/", async (req, res) => {
  const me = currentUser(req);
  const threadId = idParam(req, "threadId");
  const thread = await prisma.chatThread.findFirst({
    where: { id: threadId, ownerId: me.id },
    include: { session: true, messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!thread) throw notFound("Fil de discussion introuvable.");

  const parsedBody = z
    .object({
      question: z.string().trim().optional().default(""),
      replaceFromTurnIndex: z.coerce.number().int().min(0).optional(),
      mode: z.enum(["tutor", "socratic", "exam", "express"]).optional(),
      contextSessionId: z.coerce.number().int().positive().nullable().optional(),
      contextSubjectId: z.coerce.number().int().positive().nullable().optional(),
      webSearch: z.boolean().optional(),
      attachments: z.array(chatAttachmentSchema).max(3).optional(),
    })
    .parse(req.body ?? {});

  const { replaceFromTurnIndex, mode, contextSessionId, contextSubjectId, webSearch } = parsedBody;
  const rawAttachments = parsedBody.attachments ?? [];

  if (!parsedBody.question && rawAttachments.length === 0) {
    throw badRequest("Saisis une question ou joins une image / un PDF.");
  }

  const hasImageAttachment = rawAttachments.some((a) => a.type === "image");
  const question =
    parsedBody.question ||
    (hasImageAttachment
      ? "Analyse cette image et explique-la moi étape par étape."
      : "Analyse ce document PDF et résume les points essentiels.");

  // Resolve uploaded attachments securely (strict per-user prefix check to prevent IDOR)
  const expectedPrefix = `sphera/chat/u-${me.id}/`;
  const visionImages: VisionImageInput[] = [];
  const attachedDocuments: AttachedDocumentExcerpt[] = [];
  const persistedAttachments: Array<z.infer<typeof chatAttachmentSchema>> = [];

  for (const att of rawAttachments) {
    if (!att.storageKey.startsWith(expectedPrefix) || att.storageKey.includes("..")) {
      throw forbidden("Pièce jointe non autorisée.");
    }
    try {
      const buffer = await storage.get(att.storageKey);
      if (att.type === "image") {
        visionImages.push({
          mimeType: att.mimeType,
          base64: buffer.toString("base64"),
          name: att.name,
        });
      } else if (att.type === "pdf") {
        const extractedText = await extractText(buffer, att.name);
        if (extractedText && extractedText.trim().length > 0) {
          attachedDocuments.push({ name: att.name, text: extractedText });
        } else {
          attachedDocuments.push({
            name: att.name,
            text: "(Ce PDF ne contient pas de texte extractible — il s'agit probablement d'un scan image.)",
          });
        }
      }
      persistedAttachments.push(att);
    } catch (err: any) {
      console.warn(`[sphera-chat] Failed to load attachment ${att.storageKey}:`, err?.message || err);
    }
  }

  // Resolve effective source text:
  // - In-session thread: uses that session's extractedText strictly.
  // - Subject-bound persistent thread (thread.subjectId) or @Matière context:
  //   assembles a full 360° context (all courses + corrected annales + Exam Radar hotspots).
  // - Standalone chat with optional @Course context: pulls that course's extractedText.
  let effectiveSourceText = thread.session.extractedText || "";
  let allowGeneralKnowledge = false;
  const effectiveSubjectId = contextSubjectId ?? thread.subjectId ?? null;

  if (!effectiveSourceText.trim()) {
    if (contextSessionId) {
      const ctxSession = await prisma.studySession.findFirst({
        where: { id: contextSessionId, ownerId: me.id },
        select: { extractedText: true },
      });
      if (ctxSession?.extractedText?.trim()) {
        effectiveSourceText = ctxSession.extractedText;
        allowGeneralKnowledge = true;
      }
    } else if (effectiveSubjectId) {
      const [subjectSessions, subjectAnnales, subjectInsights] = await Promise.all([
        prisma.studySession.findMany({
          where: { subjectId: effectiveSubjectId, ownerId: me.id },
          select: {
            sourceFilename: true,
            extractedText: true,
            resource: { select: { title: true } },
            sphereFile: { select: { title: true } },
          },
          orderBy: { updatedAt: "desc" },
          take: 8,
        }),
        prisma.annaleSession.findMany({
          where: { subjectId: effectiveSubjectId, ownerId: me.id },
          select: {
            sourceFilename: true,
            content: true,
            extractedText: true,
            resource: { select: { title: true } },
          },
          orderBy: { updatedAt: "desc" },
          take: 5,
        }),
        getOrComputeSubjectInsights(effectiveSubjectId, me.id),
      ]);

      const sections: string[] = [];

      // 1. Exam Radar summary so Sphera knows what recurs most in past papers
      if (subjectInsights && subjectInsights.examRadar.length > 0) {
        const radarLines = subjectInsights.examRadar
          .slice(0, 6)
          .map(
            (r) =>
              `- ${r.label} (tombé dans ${r.annaleCount} annale(s), ${r.questionCount} question(s)${
                r.masteryScore !== null ? `, maîtrise actuelle : ${r.masteryScore}%` : ""
              })`,
          )
          .join("\n");
        sections.push(`=== RADAR D'EXAMEN DE LA MATIÈRE ===\n${radarLines}`);
      }

      // 2. All courses of the Matière
      for (const s of subjectSessions) {
        if (!s.extractedText || s.extractedText.trim().length <= 30) continue;
        const label = s.resource?.title || s.sphereFile?.title || s.sourceFilename || "Cours";
        sections.push(`=== Cours : ${label} ===\n${s.extractedText.slice(0, 6_500)}`);
      }

      // 3. Corrected annales (citations + exam excerpt)
      for (const a of subjectAnnales) {
        const label = a.resource?.title || a.sourceFilename || "Annale";
        const citations = extractAnnaleCourseCitations(a.content);
        const citText =
          citations.length > 0
            ? `Correspondances cours : ${citations
                .slice(0, 8)
                .map((c) => `${c.questionRef} -> ${c.sourceCours}`)
                .join(" ; ")}\n`
            : "";
        const excerpt = (a.extractedText || "").trim().slice(0, 2_500);
        if (citText || excerpt) {
          sections.push(`=== Annale : ${label} ===\n${citText}${excerpt}`);
        }
      }

      const combined = sections.join("\n\n");
      if (combined.trim()) {
        effectiveSourceText = combined.slice(0, 42_000);
        allowGeneralKnowledge = true;
      }
    }
  }

  // Build ordered turn pairs (user + optional assistant) from existing messages
  const existingMsgs = thread.messages || [];
  const existingTurns: Array<{
    userMsg: (typeof existingMsgs)[number];
    assistantMsg?: (typeof existingMsgs)[number];
  }> = [];
  for (let i = 0; i < existingMsgs.length; i++) {
    const m = existingMsgs[i];
    if (m.role === "user") {
      const next = existingMsgs[i + 1];
      const hasAssistant = Boolean(next && next.role === "assistant");
      existingTurns.push({ userMsg: m, assistantMsg: hasAssistant ? next : undefined });
      if (hasAssistant) i++;
    }
  }

  // If editing or regenerating from a specific turn, remove that turn and any subsequent turns
  // so the thread history stays clean with zero duplicates on reload.
  let keptTurns = existingTurns;
  if (replaceFromTurnIndex !== undefined && replaceFromTurnIndex < existingTurns.length) {
    const toDeleteIds: number[] = [];
    for (let t = replaceFromTurnIndex; t < existingTurns.length; t++) {
      toDeleteIds.push(existingTurns[t].userMsg.id);
      if (existingTurns[t].assistantMsg) {
        toDeleteIds.push(existingTurns[t].assistantMsg!.id);
      }
    }
    if (toDeleteIds.length > 0) {
      await prisma.chatMessage.deleteMany({
        where: { threadId: thread.id, id: { in: toDeleteIds } },
      });
    }
    keptTurns = existingTurns.slice(0, replaceFromTurnIndex);
  }

  const previousThreadHistory: QaEntry[] = keptTurns.map((t) => ({
    question: t.userMsg.content,
    answer: t.assistantMsg?.content ?? "",
    created_at: t.userMsg.createdAt.toISOString(),
  }));

  const isStream =
    req.headers.accept?.includes("text/event-stream") ||
    req.query.stream === "true" ||
    (req.body && (req.body as any).stream === true);

  const isStandaloneThread = !(thread.session.extractedText || "").trim();
  // Avoid triggering auto web search when the student just uploaded an exercise photo/PDF unless forced
  const hasAttachments = persistedAttachments.length > 0;
  const canConsiderWebSearch =
    isWebSearchConfigured() && (Boolean(webSearch) || (isStandaloneThread && !hasAttachments));

  if (!isStream) {
    let webSources: WebSource[] = [];
    if (canConsiderWebSearch) {
      const plan = await planWebSearch(question, previousThreadHistory, {
        forceWebSearch: Boolean(webSearch),
        hasCourseContext: Boolean(effectiveSourceText.trim() || attachedDocuments.length > 0),
        userId: me.id,
      });
      if (plan.shouldSearch && plan.query) {
        const searchRes = await searchWeb(plan.query, { maxResults: 5 });
        webSources = searchRes.sources;
      }
    }

    const answer = await generateQaAnswer(
      effectiveSourceText,
      question,
      me.id,
      previousThreadHistory,
      {
        chatMode: mode,
        allowGeneralKnowledge,
        webSources,
        images: visionImages,
        attachedDocuments,
      },
    );

    await prisma.chatMessage.create({
      data: {
        threadId: thread.id,
        role: "user",
        content: question,
        ...(persistedAttachments.length > 0
          ? { attachments: persistedAttachments as unknown as Prisma.InputJsonValue }
          : {}),
      },
    });
    const assistantMsg = await prisma.chatMessage.create({
      data: {
        threadId: thread.id,
        role: "assistant",
        content: answer,
        ...(webSources.length > 0 ? { sources: webSources as unknown as Prisma.InputJsonValue } : {}),
      },
    });
    await prisma.chatThread.update({
      where: { id: thread.id },
      data: { updatedAt: new Date() },
    });

    return ok(res, assistantMsg);
  }

  // ─── SSE Streaming Mode ──────────────────────────────────────
  const abortController = new AbortController();
  req.on("close", () => {
    abortController.abort();
  });

  // 1. Immediately persist user message & touch thread updatedAt so it bubbles to top
  await prisma.chatMessage.create({
    data: {
      threadId: thread.id,
      role: "user",
      content: question,
      ...(persistedAttachments.length > 0
        ? { attachments: persistedAttachments as unknown as Prisma.InputJsonValue }
        : {}),
    },
  });
  await prisma.chatThread.update({
    where: { id: thread.id },
    data: { updatedAt: new Date() },
  });

  // 2. Setup SSE headers
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  let fullAnswer = "";
  let webSources: WebSource[] = [];
  try {
    // Emit an immediate initial status before fast search planning / generation
    if (visionImages.length > 0) {
      res.write(`data: ${JSON.stringify({ status: "analyzing_image" })}\n\n`);
    } else if (webSearch && isWebSearchConfigured()) {
      res.write(`data: ${JSON.stringify({ status: "searching_web" })}\n\n`);
    } else if (effectiveSourceText.trim() || attachedDocuments.length > 0) {
      res.write(`data: ${JSON.stringify({ status: "reading_course" })}\n\n`);
    } else {
      res.write(`data: ${JSON.stringify({ status: "thinking" })}\n\n`);
    }

    if (canConsiderWebSearch) {
      const plan = await planWebSearch(question, previousThreadHistory, {
        forceWebSearch: Boolean(webSearch),
        hasCourseContext: Boolean(effectiveSourceText.trim() || attachedDocuments.length > 0),
        userId: me.id,
      });
      if (abortController.signal.aborted) {
        res.end();
        return;
      }
      if (plan.shouldSearch && plan.query) {
        res.write(`data: ${JSON.stringify({ status: "searching_web", query: plan.query })}\n\n`);
        const searchRes = await searchWeb(plan.query, {
          maxResults: 5,
          signal: abortController.signal,
        });
        if (abortController.signal.aborted) {
          res.end();
          return;
        }
        webSources = searchRes.sources;
        if (webSources.length > 0) {
          res.write(`data: ${JSON.stringify({ sources: webSources })}\n\n`);
        }
        res.write(`data: ${JSON.stringify({ status: "generating" })}\n\n`);
      }
    }

    const stream = streamQaAnswer(
      effectiveSourceText,
      question,
      me.id,
      previousThreadHistory,
      abortController.signal,
      {
        chatMode: mode,
        allowGeneralKnowledge,
        webSources,
        images: visionImages,
        attachedDocuments,
      },
    );

    for await (const token of stream) {
      fullAnswer += token;
      res.write(`data: ${JSON.stringify({ token })}\n\n`);
    }

    // Hybrid Agentic Actions: auto-execute lightweight 0-quota actions & surface heavy ones as 1-click cards
    let actionEnvelopes: ChatActionEnvelope[] = [];
    const parsedActions = parseChatActions(fullAnswer);
    if (parsedActions.length > 0) {
      actionEnvelopes = await processHybridChatActions(me.id, parsedActions);
      res.write(`data: ${JSON.stringify({ actions: actionEnvelopes })}\n\n`);
    }

    const assistantMsg = await prisma.chatMessage.create({
      data: {
        threadId: thread.id,
        role: "assistant",
        content: fullAnswer,
        ...(webSources.length > 0 ? { sources: webSources as unknown as Prisma.InputJsonValue } : {}),
      },
    });
    await prisma.chatThread.update({
      where: { id: thread.id },
      data: { updatedAt: new Date() },
    });

    res.write(`data: ${JSON.stringify({ done: true, message: assistantMsg, actions: actionEnvelopes })}\n\n`);
    res.end();
  } catch (err: any) {
    if (abortController.signal.aborted) {
      if (fullAnswer.trim()) {
        await prisma.chatMessage.create({
          data: {
            threadId: thread.id,
            role: "assistant",
            content: fullAnswer,
            ...(webSources.length > 0 ? { sources: webSources as unknown as Prisma.InputJsonValue } : {}),
          },
        }).catch(() => {});
      }
      res.end();
      return;
    }
    console.error("[sphera-ai] SSE thread stream error:", err);
    res.write(`data: ${JSON.stringify({ error: err?.message || "Erreur de génération" })}\n\n`);
    res.end();
  }
});

/**
 * POST /chat/actions/execute/
 * Executes a user-confirmed agentic chat action (save_note, generate_artefact,
 * create_course_session, or rebalance_plan) directly from a chat message card.
 */
spheraChatRouter.post("/chat/actions/execute/", async (req, res) => {
  const me = currentUser(req);
  const body = z
    .object({
      action: chatActionSchema,
      threadId: z.coerce.number().int().positive().optional(),
      targetSessionId: z.coerce.number().int().positive().nullable().optional(),
      targetSubjectId: z.coerce.number().int().positive().nullable().optional(),
      questionText: z.string().max(12_000).optional(),
      answerText: z.string().max(30_000).optional(),
      attachmentStorageKeys: z.array(z.string().max(512)).max(3).optional(),
    })
    .parse(req.body ?? {});

  const { action } = body;

  let threadSubjectId: number | null = null;
  if (body.threadId) {
    const th = await prisma.chatThread.findFirst({
      where: { id: body.threadId, ownerId: me.id },
      select: { subjectId: true },
    });
    threadSubjectId = th?.subjectId ?? null;
  }

  // 3-tier intelligent source resolver (Option A + Workspace 360°):
  //   1. PDF(s) attached to this message OR earlier messages in the same thread
  //   2. Linked @ course OR active Matière 360° courses RAG (when useAttachedCourse !== false)
  //      OR substantial prior discussion (skipping short meta replies)
  //   3. Pure topic synthesis via `synthesizeTopicCourseMaterial()` when starting from scratch
  const resolveActionSource = async (options: {
    topicHint: string;
    useAttachedCourse?: boolean;
    subjectId?: number | null;
  }): Promise<{
    sourceText: string;
    sourceKind: "pdf" | "attached_course" | "subject_courses" | "thread_discussion" | "synthesized_topic";
  }> => {
    const userPrefix = `sphera/chat/u-${me.id}/`;

    // Tier 1: Collect PDF storage keys from current message AND prior messages in this thread
    const candidatePdfKeys: string[] = [];
    const pushPdfKey = (key: unknown) => {
      if (
        typeof key === "string" &&
        key.startsWith(userPrefix) &&
        !key.includes("..") &&
        /\.pdf$/i.test(key) &&
        !candidatePdfKeys.includes(key)
      ) {
        candidatePdfKeys.push(key);
      }
    };

    for (const key of body.attachmentStorageKeys ?? []) {
      pushPdfKey(key);
    }

    let threadMessages: Array<{
      role: string;
      content: string;
      attachments: Prisma.JsonValue | null;
    }> = [];

    if (body.threadId) {
      const thread = await prisma.chatThread.findFirst({
        where: { id: body.threadId, ownerId: me.id },
        include: {
          messages: {
            orderBy: { createdAt: "desc" },
            take: 14,
            select: { role: true, content: true, attachments: true },
          },
        },
      });
      if (thread?.messages?.length) {
        threadMessages = thread.messages;
        for (const msg of threadMessages) {
          if (!Array.isArray(msg.attachments)) continue;
          for (const rawAtt of msg.attachments) {
            if (rawAtt && typeof rawAtt === "object" && "storageKey" in rawAtt) {
              pushPdfKey((rawAtt as { storageKey?: unknown }).storageKey);
            }
          }
        }
      }
    }

    const pdfParts: string[] = [];
    for (const key of candidatePdfKeys.slice(0, 3)) {
      try {
        const buf = await storage.get(key);
        const extracted = await extractText(buf, key.split("/").pop() || "document.pdf");
        if (extracted && extracted.trim().length >= 80) {
          pdfParts.push(extracted.trim());
        }
      } catch {}
    }

    if (pdfParts.length > 0) {
      return {
        sourceText: pdfParts.join("\n\n---\n\n").slice(0, 60_000),
        sourceKind: "pdf",
      };
    }

    // Tier 2a: Attached @ course (only when the action actually targets it)
    if (body.targetSessionId && options.useAttachedCourse !== false) {
      const sess = await prisma.studySession.findFirst({
        where: { id: body.targetSessionId, ownerId: me.id },
        select: { extractedText: true },
      });
      if (sess?.extractedText && sess.extractedText.trim().length >= 80) {
        return {
          sourceText: sess.extractedText.trim().slice(0, 60_000),
          sourceKind: "attached_course",
        };
      }
    }

    // Tier 2a-bis: Matière 360° multi-course RAG (when chatting inside or targeting a Matière)
    if (options.subjectId && options.useAttachedCourse !== false) {
      const refQuery = `${options.topicHint} ${body.questionText || ""}`.trim();
      const { coursText } = await buildSubjectReferenceCourseText(
        options.subjectId,
        me.id,
        refQuery,
        24_000,
      );
      if (coursText && coursText.trim().length >= 120) {
        return {
          sourceText: coursText.trim().slice(0, 60_000),
          sourceKind: "subject_courses",
        };
      }
    }

    // Tier 2b: Substantial pedagogical discussion in the thread (filtering out short meta replies)
    const discussionParts: string[] = [];
    const currentCleanAnswer = stripChatProtocolBlocks(body.answerText || "");
    const currentCleanQuestion = (body.questionText || "").trim();

    if (threadMessages.length > 0) {
      // Chronological order; exclude the final assistant message if it's the short meta card intro
      const chronological = [...threadMessages].reverse();
      for (let i = 0; i < chronological.length; i++) {
        const msg = chronological[i];
        const hasActionBlock = /\[ACTION\]/i.test(msg.content);
        const stripped = stripChatProtocolBlocks(msg.content);
        if (!stripped) continue;

        // Skip short meta responses announcing an action button
        if (hasActionBlock && stripped.length < 650) continue;
        // Skip very short assistant/user command messages ("Crée-moi un cours sur X", "OK", etc.)
        if (msg.role === "assistant" && stripped.length < 180) continue;
        if (msg.role === "user" && stripped.length < 80) continue;

        discussionParts.push(stripped);
      }
    } else if (currentCleanAnswer.length >= 650) {
      // No threadId persisted yet, but the assistant wrote a rich detailed explanation in this turn
      discussionParts.push(
        currentCleanQuestion ? `Sujet : ${currentCleanQuestion}\n\n${currentCleanAnswer}` : currentCleanAnswer,
      );
    }

    const combinedDiscussion = discussionParts.join("\n\n---\n\n").trim();
    if (combinedDiscussion.length >= 550) {
      return {
        sourceText: combinedDiscussion.slice(0, 60_000),
        sourceKind: "thread_discussion",
      };
    }

    // Tier 3 (Option A): Pure topic from scratch — synthesize a rigorous academic course document first!
    const synthesized = await synthesizeTopicCourseMaterial(
      options.topicHint,
      me.id,
      currentCleanQuestion,
    );
    return {
      sourceText: synthesized.slice(0, 60_000),
      sourceKind: "synthesized_topic",
    };
  };

  if (action.type === "save_note") {
    if (!body.targetSessionId) {
      throw badRequest("Choisis un cours dans lequel enregistrer cette note.");
    }
    const targetSession = await ownStudySession(body.targetSessionId, me.id);
    const noteBody = stripChatProtocolBlocks(action.content || body.answerText || "");
    if (!noteBody) {
      throw badRequest("Aucun contenu à enregistrer dans la note.");
    }
    const artefact = await prisma.artefact.create({
      data: {
        sessionId: targetSession.id,
        ownerId: me.id,
        type: "note",
        title: action.title.slice(0, 100),
        subtitle: "Créée depuis le Chat Sphera",
        content: { text: `# ${action.title}\n\n${noteBody}` },
      },
    });
    const hash = encodeHashId(targetSession.id) || String(targetSession.id);
    return created(res, {
      summary: `Note « ${artefact.title} » enregistrée !`,
      artefactId: artefact.id,
      sessionId: targetSession.id,
      linkUrl: `/sessions/${hash}`,
      linkLabel: "Ouvrir le cours",
    });
  }

  if (action.type === "rebalance_plan") {
    const today = todayIsoDate();
    const subjects = await prisma.studySubject.findMany({
      where: { ownerId: me.id, status: { not: "archive" } },
      include: {
        studySessions: {
          select: {
            id: true,
            sourceFilename: true,
            toolTypes: true,
            content: true,
            ficheContent: true,
            resource: { select: { title: true } },
          },
        },
      },
    });

    if (subjects.length === 0) {
      throw badRequest("Ajoute d'abord au moins une matière dans le Planificateur.");
    }

    const activePlan = await prisma.revisionPlan.findFirst({
      where: { ownerId: me.id, status: "actif" },
      orderBy: { generatedAt: "desc" },
    });

    const dailyLoad = action.dailyLoad ?? activePlan?.dailyLoad ?? 2;
    const restDays = Array.isArray(activePlan?.restDays) ? (activePlan.restDays as number[]) : [];

    const schedulerSubjects: SchedulerSubjectInput[] = subjects.map((s) => ({
      id: s.id,
      name: s.name,
      examDate: s.examDate,
      weight: s.weight,
      sessions: s.studySessions
        .filter((ss) => ss.sourceFilename !== "__sphera_standalone_chat__")
        .map((ss) => ({
          id: ss.id,
          title: ss.resource?.title || ss.sourceFilename || `Cours #${ss.id}`,
          toolTypes: ss.toolTypes.map((t) => String(t).toLowerCase()),
          chapters: extractSessionChapters(ss.ficheContent, ss.content),
        })),
    }));

    const schedule = buildRevisionSchedule(schedulerSubjects, {
      startDate: today,
      dailyLoad,
      restDays,
    });

    const plan = await prisma.$transaction(async (tx) => {
      if (activePlan) {
        await tx.revisionPlan.update({
          where: { id: activePlan.id },
          data: { status: "archive" },
        });
      }
      return tx.revisionPlan.create({
        data: {
          ownerId: me.id,
          startDate: schedule.startDate,
          endDate: schedule.endDate,
          dailyLoad,
          restDays: restDays as unknown as Prisma.InputJsonValue,
          status: "actif",
          tasks: {
            create: schedule.tasks.map((t) => ({
              subjectId: t.subjectId,
              sessionId: t.sessionId,
              scheduledDate: t.scheduledDate,
              phase: t.phase,
              actionType: t.actionType,
              chapterTitle: t.chapterTitle,
              label: t.label,
              estimatedMinutes: t.estimatedMinutes,
              position: t.position,
            })),
          },
        },
        include: { tasks: { select: { id: true } } },
      });
    });

    return ok(res, {
      summary: `Planning mis à jour avec ${plan.tasks.length} séances jusqu'au ${plan.endDate}.`,
      linkUrl: "/plan",
      linkLabel: "Ouvrir le planificateur",
    });
  }

  if (action.type === "generate_artefact") {
    if (!(await reserveQuotaOr429(me.id, 1, res))) return;

    try {
      const resolvedSubject = await resolveOrCreateSubjectForAction(me.id, {
        explicitSubjectId: action.subjectId ?? null,
        explicitSubjectName: action.subjectName ?? null,
        fallbackSubjectId: body.targetSubjectId ?? threadSubjectId,
        createIfMissing: Boolean(action.subjectName),
      });
      const { sourceText, sourceKind } = await resolveActionSource({
        topicHint: action.topic,
        useAttachedCourse: action.useAttachedCourse,
        subjectId: resolvedSubject?.id ?? null,
      });
      const generated = await generateTool(sourceText, action.toolType, me.id);
      const attachToExisting = Boolean(body.targetSessionId) && action.useAttachedCourse !== false;

      // If a real course session is attached and relevant, save directly as an Artefact inside that course!
      if (attachToExisting && body.targetSessionId) {
        const targetSession = await ownStudySession(body.targetSessionId, me.id);
        const artefact = await prisma.artefact.create({
          data: {
            sessionId: targetSession.id,
            ownerId: me.id,
            type: action.toolType,
            title: action.topic.slice(0, 100),
            subtitle: "Généré depuis le Chat Sphera",
            content: generated as Prisma.InputJsonObject,
          },
        });
        if (targetSession.subjectId) {
          await invalidateSubjectInsights(targetSession.subjectId, me.id);
        }
        const hash = encodeHashId(targetSession.id) || String(targetSession.id);
        return created(res, {
          summary: `${action.toolType === "flashcards" ? "Flashcards" : "Quiz"} « ${action.topic} » prêt !`,
          artefactId: artefact.id,
          sessionId: targetSession.id,
          sourceKind,
          linkUrl: `/sessions/${hash}?tool=${action.toolType}`,
          linkLabel: action.toolType === "flashcards" ? "Ouvrir les flashcards" : "Lancer le quiz",
        });
      }

      // Otherwise create a standalone interactive StudySession (auto-linked to resolved Matière if any!)
      const session = await prisma.studySession.create({
        data: {
          ownerId: me.id,
          sourceFilename: action.topic.slice(0, 110),
          toolTypes: [toPrismaTool(action.toolType)],
          content: { [action.toolType]: generated } as Prisma.InputJsonObject,
          extractedText: sourceText,
          ...(resolvedSubject ? { subjectId: resolvedSubject.id } : {}),
        },
      });
      if (resolvedSubject) await invalidateSubjectInsights(resolvedSubject.id, me.id);
      const hash = encodeHashId(session.id) || String(session.id);
      const subjectUrl = resolvedSubject
        ? `/subjects/${encodeHashId(resolvedSubject.id) || resolvedSubject.id}`
        : undefined;
      return created(res, {
        summary: `${action.toolType === "flashcards" ? "Flashcards" : "Quiz"} « ${action.topic} » créé${resolvedSubject ? ` dans ${resolvedSubject.name}` : ""} !`,
        sessionId: session.id,
        sourceKind,
        subjectId: resolvedSubject?.id ?? null,
        subjectName: resolvedSubject?.name ?? null,
        subjectUrl,
        linkUrl: `/sessions/${hash}?tool=${action.toolType}`,
        linkLabel: action.toolType === "flashcards" ? "Ouvrir les flashcards" : "Lancer le quiz",
      });
    } catch (err) {
      await refundGenerationQuota(me.id, 1);
      throw err;
    }
  }

  if (action.type === "create_course_session") {
    const tools = Array.from(new Set(action.tools)).slice(0, 4);
    const quotaCost = tools.length;
    if (!(await reserveQuotaOr429(me.id, quotaCost, res))) return;

    try {
      const resolvedSubject = await resolveOrCreateSubjectForAction(me.id, {
        explicitSubjectId: action.subjectId ?? null,
        explicitSubjectName: action.subjectName ?? null,
        fallbackSubjectId: body.targetSubjectId ?? threadSubjectId,
        createIfMissing: Boolean(action.subjectName),
      });
      const { sourceText, sourceKind } = await resolveActionSource({
        topicHint: action.title,
        useAttachedCourse: action.useAttachedCourse,
        subjectId: resolvedSubject?.id ?? null,
      });
      const content = await generateAll(sourceText, tools, me.id);
      const session = await prisma.studySession.create({
        data: {
          ownerId: me.id,
          sourceFilename: action.title.slice(0, 110),
          toolTypes: tools.map(toPrismaTool),
          content: content as Prisma.InputJsonObject,
          ficheContent: (content as any).fiche ?? undefined,
          extractedText: sourceText,
          ...(resolvedSubject ? { subjectId: resolvedSubject.id } : {}),
        },
      });
      if (resolvedSubject) await invalidateSubjectInsights(resolvedSubject.id, me.id);
      const hash = encodeHashId(session.id) || String(session.id);
      const subjectUrl = resolvedSubject
        ? `/subjects/${encodeHashId(resolvedSubject.id) || resolvedSubject.id}`
        : undefined;
      const toolLabels = tools
        .map((t) =>
          t === "fiche"
            ? "Fiche"
            : t === "quiz"
              ? "Quiz"
              : t === "flashcards"
                ? "Flashcards"
                : "Mindmap",
        )
        .join(" + ");
      return created(res, {
        summary: `Espace de cours « ${action.title} » créé${resolvedSubject ? ` dans ${resolvedSubject.name}` : ""} (${toolLabels}) !`,
        sessionId: session.id,
        sourceKind,
        subjectId: resolvedSubject?.id ?? null,
        subjectName: resolvedSubject?.name ?? null,
        subjectUrl,
        linkUrl: `/sessions/${hash}`,
        linkLabel: "Ouvrir le cours",
      });
    } catch (err) {
      await refundGenerationQuota(me.id, quotaCost);
      throw err;
    }
  }

  if (action.type === "cross_annale_with_subject") {
    const resolvedSubject = await resolveOrCreateSubjectForAction(me.id, {
      explicitSubjectId: action.subjectId ?? null,
      explicitSubjectName: action.subjectName ?? null,
      fallbackSubjectId: body.targetSubjectId ?? threadSubjectId,
      createIfMissing: false,
    });

    let annale = action.annaleId
      ? await prisma.annaleSession.findFirst({
          where: { id: action.annaleId, ownerId: me.id },
          include: { resource: { select: { title: true } } },
        })
      : null;

    if (!annale) {
      const candidates = await prisma.annaleSession.findMany({
        where: {
          ownerId: me.id,
          ...(resolvedSubject ? { subjectId: resolvedSubject.id } : {}),
        },
        include: { resource: { select: { title: true } } },
        orderBy: { updatedAt: "desc" },
        take: 15,
      });

      if (action.annaleTitle) {
        const needle = normalizeTopicKey(action.annaleTitle);
        annale =
          candidates.find((c) => {
            const label = normalizeTopicKey(c.resource?.title || c.sourceFilename || "");
            return needle.length >= 3 && (label.includes(needle) || needle.includes(label));
          }) ?? candidates[0] ?? null;
      } else {
        // Prefer an annale that has not yet been crossed with courses
        annale =
          candidates.find((c) => extractAnnaleCourseCitations(c.content).length === 0) ??
          candidates[0] ??
          null;
      }
    }

    if (!annale) {
      throw badRequest(
        "Aucune annale trouvée à croiser. Importe d'abord une annale dans cette matière.",
      );
    }

    const effectiveSubjectId = resolvedSubject?.id ?? annale.subjectId;
    if (!effectiveSubjectId) {
      throw badRequest(
        "Associe d'abord cette annale à une matière contenant tes cours pour la croiser.",
      );
    }

    const subjectRow =
      resolvedSubject ??
      (await prisma.studySubject.findFirst({
        where: { id: effectiveSubjectId, ownerId: me.id },
        select: { id: true, name: true },
      }));

    if (!subjectRow) {
      throw notFound("Matière introuvable.");
    }

    const { coursText, courseCount } = await buildSubjectReferenceCourseText(
      subjectRow.id,
      me.id,
      annale.extractedText,
      20_000,
    );
    if (!coursText) {
      throw badRequest(
        `Ajoute d'abord au moins un cours dans « ${subjectRow.name} » avant de croiser l'annale.`,
      );
    }

    if (!(await reserveQuotaOr429(me.id, 1, res))) return;

    try {
      const mode = action.mode ?? (String(annale.mode).toLowerCase() === "rapide" ? "rapide" : "complete");
      const generated = await generateAnnale(annale.extractedText, mode, coursText, me.id);
      const enrichedContent: Record<string, unknown> = {
        ...generated,
        _crossedCourseCount: courseCount,
        _crossedAt: new Date().toISOString(),
        _crossedSubjectId: subjectRow.id,
      };
      await prisma.annaleSession.update({
        where: { id: annale.id },
        data: {
          subjectId: subjectRow.id,
          content: enrichedContent as Prisma.InputJsonObject,
        },
      });
      await invalidateSubjectInsights(subjectRow.id, me.id);

      const annaleTitle = annale.resource?.title || annale.sourceFilename || `Annale #${annale.id}`;
      const annaleHash = encodeHashId(annale.id) || String(annale.id);
      const subjectUrl = `/subjects/${encodeHashId(subjectRow.id) || subjectRow.id}`;
      return ok(res, {
        summary: `Annale « ${annaleTitle} » croisée avec ${courseCount} cours de ${subjectRow.name} !`,
        annaleId: annale.id,
        subjectId: subjectRow.id,
        subjectName: subjectRow.name,
        subjectUrl,
        linkUrl: `/annales/${annaleHash}`,
        linkLabel: "Ouvrir l'annale croisée",
      });
    } catch (err) {
      await refundGenerationQuota(me.id, 1);
      throw err;
    }
  }

  // Fallback for lightweight actions if ever manually executed
  const envelopes = await processHybridChatActions(me.id, [action]);
  return ok(res, envelopes[0]);
});

/**
 * POST /chat/actions/undo/
 * Reverses an auto-executed lightweight action (`remember_note` or `add_subject_exam`).
 */
spheraChatRouter.post("/chat/actions/undo/", async (req, res) => {
  const me = currentUser(req);
  const payload = undoActionPayloadSchema.parse(req.body ?? {});
  const result = await undoLightweightChatAction(me.id, payload);
  ok(res, result);
});

/**
 * DELETE /threads/<threadId>/
 * Deletes a chat thread, all its messages, and cleans up any stored attachment objects.
 */
spheraChatRouter.delete("/threads/:threadId/", async (req, res) => {
  const me = currentUser(req);
  const threadId = idParam(req, "threadId");
  const thread = await prisma.chatThread.findFirst({
    where: { id: threadId, ownerId: me.id },
    include: { messages: { select: { attachments: true } } },
  });
  if (!thread) throw notFound("Fil de discussion introuvable.");

  const keysToDelete: string[] = [];
  for (const msg of thread.messages) {
    if (Array.isArray(msg.attachments)) {
      for (const att of msg.attachments as Array<{ storageKey?: unknown }>) {
        if (typeof att?.storageKey === "string" && att.storageKey.startsWith(`sphera/chat/u-${me.id}/`)) {
          keysToDelete.push(att.storageKey);
        }
      }
    }
  }

  await prisma.chatThread.delete({ where: { id: thread.id } });
  if (keysToDelete.length > 0) {
    void Promise.allSettled(keysToDelete.map((k) => storage.delete(k)));
  }
  ok(res, null, "Fil de discussion supprimé.");
});

/**
 * PATCH /threads/<threadId>/
 * Renames a chat thread.
 */
spheraChatRouter.patch("/threads/:threadId/", async (req, res) => {
  const me = currentUser(req);
  const threadId = idParam(req, "threadId");
  const { title } = z.object({ title: z.string().trim().min(1).max(120) }).parse(req.body ?? {});
  const thread = await prisma.chatThread.findFirst({
    where: { id: threadId, ownerId: me.id },
  });
  if (!thread) throw notFound("Fil de discussion introuvable.");

  const updated = await prisma.chatThread.update({
    where: { id: thread.id },
    data: { title },
  });
  ok(res, updated);
});

/**
 * GET /chat/threads/
 * Lists all standalone chat threads (free chat without document).
 */
spheraChatRouter.get("/chat/threads/", async (req, res) => {
  const me = currentUser(req);
  const threads = await prisma.chatThread.findMany({
    where: {
      ownerId: me.id,
      subjectId: null,
      session: {
        OR: [
          { sourceFilename: { in: ["Discussion libre", "Chat libre", "", "__sphera_standalone_chat__"] } },
          { AND: [{ resourceId: null }, { sphereFileId: null }, { toolTypes: { equals: [] } }] },
        ],
      },
    },
    include: {
      messages: { orderBy: { createdAt: "asc" } },
    },
    orderBy: { updatedAt: "desc" },
  });
  list(res, threads);
});

/**
 * POST /chat/threads/
 * Creates a standalone chat thread (free chat). If `question` is passed, generates first answer.
 */
spheraChatRouter.post("/chat/threads/", async (req, res) => {
  const me = currentUser(req);
  const { title, question } = z
    .object({
      title: z.string().trim().optional(),
      question: z.string().trim().optional(),
    })
    .parse(req.body ?? {});

  // Find or reuse a single container study session for standalone chats of this user
  let session = await prisma.studySession.findFirst({
    where: {
      ownerId: me.id,
      sourceFilename: { in: ["__sphera_standalone_chat__", "Discussion libre"] },
    },
  });

  if (!session) {
    session = await prisma.studySession.create({
      data: {
        ownerId: me.id,
        sourceFilename: "__sphera_standalone_chat__",
        extractedText: "",
        toolTypes: [],
      },
    });
  } else if (session.sourceFilename === "Discussion libre") {
    // Migrate legacy container session name
    await prisma.studySession.update({
      where: { id: session.id },
      data: { sourceFilename: "__sphera_standalone_chat__" },
    });
  }

  const cleanTitleFromText = (raw?: string): string => {
    if (!raw) return "Nouvelle discussion";
    const singleLine = raw
      .replace(/[#*_`>]+/g, " ")
      .replace(/\s+/g, " ")
      .replace(/^(bonjour|salut|hello|hi|coucou|bonsoir)[\s,!.:;-]*/i, "")
      .trim();
    const base = singleLine || raw.replace(/\s+/g, " ").trim();
    if (!base) return "Nouvelle discussion";
    const capitalized = base.charAt(0).toUpperCase() + base.slice(1);
    if (capitalized.length <= 48) return capitalized;
    const cut = capitalized.slice(0, 48);
    const lastSpace = cut.lastIndexOf(" ");
    return (lastSpace > 20 ? cut.slice(0, lastSpace) : cut).trimEnd() + "…";
  };

  const threadTitle = cleanTitleFromText(title || question);

  const thread = await prisma.chatThread.create({
    data: {
      sessionId: session.id,
      ownerId: me.id,
      title: threadTitle,
    },
    include: {
      messages: true,
    },
  });

  if (question) {
    const answer = await generateQaAnswer("", question, me.id, []);
    await prisma.chatMessage.create({
      data: { threadId: thread.id, role: "user", content: question },
    });
    await prisma.chatMessage.create({
      data: { threadId: thread.id, role: "assistant", content: answer },
    });
  }

  const threadWithMessages = await prisma.chatThread.findUnique({
    where: { id: thread.id },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });

  created(res, threadWithMessages);
});

/**
 * GET /chat/threads/<threadId>/
 * Fetches a single standalone chat thread with its messages.
 */
spheraChatRouter.get("/chat/threads/:threadId/", async (req, res) => {
  const me = currentUser(req);
  const threadId = idParam(req, "threadId");
  const thread = await prisma.chatThread.findFirst({
    where: { id: threadId, ownerId: me.id },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!thread) throw notFound("Discussion introuvable.");
  ok(res, thread);
});
