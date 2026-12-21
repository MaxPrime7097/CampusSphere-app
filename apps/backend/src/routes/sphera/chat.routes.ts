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
  generateQaAnswer,
  streamQaAnswer,
  isVisionConfigured,
  isVoiceTranscriptionConfigured,
  isWebSearchConfigured,
  planWebSearch,
  searchWeb,
  transcribeAudioWithGroq,
  type AttachedDocumentExcerpt,
  type VisionImageInput,
  type WebSource,
} from "../../services/ai/index.js";
import { idParam, ownStudySession, type QaEntry } from "./shared.js";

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
  // - Standalone chat with optional attached course or subject: pulls its extractedText
  //   while allowing general academic knowledge so free exploration always stays seamless.
  let effectiveSourceText = thread.session.extractedText || "";
  let allowGeneralKnowledge = false;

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
    } else if (contextSubjectId) {
      const subjectSessions = await prisma.studySession.findMany({
        where: { subjectId: contextSubjectId, ownerId: me.id },
        select: {
          sourceFilename: true,
          extractedText: true,
          resource: { select: { title: true } },
        },
        orderBy: { updatedAt: "desc" },
        take: 6,
      });
      const combined = subjectSessions
        .filter((s) => s.extractedText && s.extractedText.trim().length > 30)
        .map((s) => {
          const label = s.resource?.title || s.sourceFilename || "Cours";
          return `=== Cours : ${label} ===\n${s.extractedText.slice(0, 8000)}`;
        })
        .join("\n\n");
      if (combined.trim()) {
        effectiveSourceText = combined.slice(0, 36_000);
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

    res.write(`data: ${JSON.stringify({ done: true, message: assistantMsg })}\n\n`);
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
