import { Router } from "express";
import { z } from "zod";
import { type Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import {
  list,
  noContent,
  ok,
} from "../../lib/envelope.js";
import { badRequest, notFound } from "../../lib/errors.js";
import { currentUser } from "../../middleware/auth.js";
import { checkGenerationQuota, refundGenerationQuota, WEEKLY_LIMIT } from "../../middleware/generationQuota.js";
import { getWeekStartDate } from "../../lib/weekHelper.js";
import { resourceAccessibleForStudy } from "../../lib/visibility.js";
import { extractChapterText } from "../../services/ai/chapterExtractor.js";
import { deliverSpheraAlert } from "../../services/push.js";
import { grantFirstGenerationReferralBonus } from "../../services/growth.js";
import {
  generateAnnale,
  generateFromSelection,
  generateQaAnswer,
  streamQaAnswer,
  generateSuggestions,
  isToolType,
  MIN_SOURCE_CHARS,
  VALID_TOOL_TYPES,
  type AnnaleMode,
  type ToolType,
} from "../../services/ai/index.js";
import {
  serializeAnnaleSession,
  serializeStudySession,
  serializeStudySessionListItem,
  studySessionInclude,
  studySessionListInclude,
  type SerializableStudySession,
} from "../../serializers/sphera.js";
import { httpCache } from "../../lib/cache.js";
import {
  idParam,
  toPrismaTool,
  assertSphereAccess,
  ownStudySession,
  readableStudySession,
  readableAnnaleSession,
  processToolContent,
  reserveQuotaOr429,
  askSchema,
  type QaEntry,
  appendQa,
  shareSchema,
  isExtractableSource,
  parseOptionalEntityId,
} from "./shared.js";

export const spheraSessionsRouter: Router = Router();

// ── Resource context for Campus → Sphera launcher ───────────────────────────

/**
 * GET /resource-context/?resource_id=... | ?sphere_file_id=...
 * Returns document metadata, format compatibility, user's weekly quota, and any
 * existing StudySession / AnnaleSession already created by the user on this document.
 */
spheraSessionsRouter.get("/resource-context/", async (req, res) => {
  const me = currentUser(req);
  const resourceId = parseOptionalEntityId(req.query.resource_id, "sphera:resource_id");
  const sphereFileId = parseOptionalEntityId(req.query.sphere_file_id, "sphera:sphere_file_id");

  if ((resourceId !== undefined) === (sphereFileId !== undefined)) {
    throw badRequest("Fournis exactement une source : resource_id ou sphere_file_id.");
  }

  let sourceType: "resource" | "sphere_file";
  let sourceId: number;
  let title: string;
  let resourceType: string | null = null;
  let fileType: string;
  let formatCheck: { supported: boolean; extension: string; reason: string | null };

  if (resourceId !== undefined) {
    const resource = await prisma.resource.findFirst({
      where: {
        id: resourceId,
        AND: [await resourceAccessibleForStudy(me.id)],
      },
      select: { id: true, title: true, type: true, fileUrl: true, storageKey: true, fileType: true },
    });
    if (!resource) throw notFound("Ressource introuvable.");
    sourceType = "resource";
    sourceId = resource.id;
    title = resource.title;
    resourceType = resource.type;
    fileType = resource.fileType;
    formatCheck = isExtractableSource(resource);
  } else {
    const sphereFile = await prisma.sphereFile.findUnique({
      where: { id: sphereFileId },
      select: { id: true, title: true, fileUrl: true, storageKey: true, fileType: true, sphereId: true },
    });
    if (!sphereFile) throw notFound("Fichier de sphère introuvable.");
    await assertSphereAccess(sphereFile.sphereId, me.id);
    sourceType = "sphere_file";
    sourceId = sphereFile.id;
    title = sphereFile.title;
    fileType = sphereFile.fileType;
    formatCheck = isExtractableSource(sphereFile);
  }

  const weekStart = getWeekStartDate();
  const [usage, studySessions, annaleSessions] = await Promise.all([
    prisma.generationUsage.findUnique({
      where: { userId_weekStartDate: { userId: me.id, weekStartDate: weekStart } },
      select: { count: true },
    }),
    prisma.studySession.findMany({
      where: sourceType === "resource"
        ? { ownerId: me.id, resourceId: sourceId }
        : { ownerId: me.id, sphereFileId: sourceId },
      select: {
        id: true,
        sourceFilename: true,
        toolTypes: true,
        updatedAt: true,
        _count: { select: { artefacts: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 10,
    }),
    sourceType === "resource"
      ? prisma.annaleSession.findMany({
          where: { ownerId: me.id, resourceId: sourceId },
          select: {
            id: true,
            sourceFilename: true,
            mode: true,
            content: true,
            updatedAt: true,
          },
          orderBy: { updatedAt: "desc" },
          take: 10,
        })
      : Promise.resolve([]),
  ]);

  const used = Number((usage?.count ?? 0).toFixed(2));
  const remaining = Math.max(0, Number((WEEKLY_LIMIT - used).toFixed(2)));
  const resetsOn = new Date(weekStart.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const existingSessions = [
    ...studySessions.map((s) => ({
      id: s.id,
      kind: "session" as const,
      title: s.sourceFilename || title,
      tool_types: s.toolTypes.map((t) => t.toLowerCase()),
      artefacts_count: s._count.artefacts,
      mode: null as string | null,
      is_corrected: false,
      updated_at: s.updatedAt.toISOString(),
    })),
    ...annaleSessions.map((a) => {
      const contentObj = (a.content && typeof a.content === "object" ? a.content : {}) as Record<string, unknown>;
      const isCorrected = Array.isArray(contentObj.sections) && contentObj.sections.length > 0;
      return {
        id: a.id,
        kind: "annale" as const,
        title: a.sourceFilename || title,
        tool_types: ["annale"],
        artefacts_count: 0,
        mode: a.mode.toLowerCase(),
        is_corrected: isCorrected,
        updated_at: a.updatedAt.toISOString(),
      };
    }),
  ].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());

  ok(res, {
    source_type: sourceType,
    id: sourceId,
    title,
    resource_type: resourceType,
    is_exam: resourceType === "EXAMS",
    file_type: fileType,
    extension: formatCheck.extension,
    supported: formatCheck.supported,
    unsupported_reason: formatCheck.reason,
    quota: {
      used,
      remaining,
      limit: WEEKLY_LIMIT,
      resetsOn,
    },
    existing_sessions: existingSessions,
  });
});

// ── Study sessions ──────────────────────────────────────────────────────────

spheraSessionsRouter.get("/sessions/", httpCache({ namespace: "sphera", ttlSeconds: 60 }), async (req, res) => {
  const me = currentUser(req);
  const where: Prisma.StudySessionWhereInput = {
    ownerId: me.id,
    sourceFilename: {
      notIn: ["Discussion libre", "__sphera_standalone_chat__"],
    },
    NOT: {
      AND: [
        { toolTypes: { equals: [] } },
        { extractedText: "" },
      ],
    },
  };

  const toolType = String(req.query.tool_type ?? "").trim().toLowerCase();
  if (toolType && isToolType(toolType)) where.toolTypes = { has: toPrismaTool(toolType) };

  const sessions = await prisma.studySession.findMany({
    where,
    include: studySessionListInclude,
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  list(res, sessions.map((s) => serializeStudySessionListItem(s as SerializableStudySession)));
});

spheraSessionsRouter.get("/sessions/:id/", httpCache({ namespace: "sphera", ttlSeconds: 60 }), async (req, res) => {
  const me = currentUser(req);
  try {
    ok(res, serializeStudySession(await readableStudySession(idParam(req), me.id)));
  } catch (err) {
    try {
      ok(res, serializeAnnaleSession(await readableAnnaleSession(idParam(req), me.id)));
    } catch {
      throw err;
    }
  }
});

spheraSessionsRouter.delete("/sessions/:id/", async (req, res) => {
  const me = currentUser(req);
  const session = await ownStudySession(idParam(req), me.id);
  await prisma.studySession.delete({ where: { id: session.id } });
  noContent(res);
});

/**
 * PATCH /sessions/<id>/add-tool/
 *
 * Regenerates from the stored `extracted_text`, so adding a quiz to an existing
 * fiche costs one model call and no re-OCR.
 */
spheraSessionsRouter.patch("/sessions/:id/add-tool/", checkGenerationQuota, async (req, res) => {
  const me = currentUser(req);
  const raw = String((req.body as { tool_type?: unknown })?.tool_type ?? "").trim().toLowerCase();
  if (!isToolType(raw)) {
    throw badRequest(`Type d'outil invalide. Choisis parmi : ${VALID_TOOL_TYPES.join(", ")}.`);
  }

  const session = await ownStudySession(idParam(req), me.id);
  const content = (session.content ?? {}) as Record<string, unknown>;

  if (session.toolTypes.includes(toPrismaTool(raw)) && raw in content) {
    throw badRequest(`L'outil '${raw}' a déjà été généré pour cette session.`);
  }

  if (!session.extractedText) {
    throw badRequest("Aucun texte extractible disponible dans cette session pour générer de nouveaux outils.");
  }

  if (!(await reserveQuotaOr429(me.id, 1, res))) return;

  let updated;
  try {
    updated = await prisma.studySession.update({
      where: { id: session.id },
      data: {
        content: { ...content, [raw]: await processToolContent(session.extractedText, raw, me.id) } as Prisma.InputJsonObject,
        toolTypes: session.toolTypes.includes(toPrismaTool(raw))
          ? session.toolTypes
          : [...session.toolTypes, toPrismaTool(raw)],
      },
      include: studySessionInclude,
    });
  } catch (err) {
    await refundGenerationQuota(me.id, 1);
    throw err;
  }

  const toolLabels: Record<string, string> = {
    fiche: "Ta fiche de révision",
    quiz: "Ton quiz",
    flashcards: "Tes flashcards",
    mindmap: "Ta carte mentale",
    audio: "Ton podcast audio",
  };
  const courseLabel = session.sourceFilename || "ton cours";
  void grantFirstGenerationReferralBonus(me.id).catch(() => {});
  void deliverSpheraAlert({
    userId: me.id,
    category: "generationReady",
    title: `${toolLabels[raw] ?? "Ton outil Sphera"} est prêt !`,
    body: `Nouvel outil généré pour ${courseLabel} sur Sphera.`,
    url: `/sessions/${session.id}`,
    tag: `sphera-tool-${session.id}-${raw}`,
    emailFallback: false,
  }).catch(() => {});

  ok(res, serializeStudySession(updated as SerializableStudySession));
});

const createFromSelectionSchema = z.object({
  tool_type: z.enum(["quiz", "flashcards"]),
  selected_text: z.string().trim().min(3, "Le passage sélectionné doit contenir au moins 3 caractères."),
});

/**
 * POST /sessions/<id>/create-from-selection/
 *
 * Generates an interactive quiz question or flashcard from highlighted text
 * and appends it directly to session.content[tool_type]. Costs 0.5 generation.
 */
spheraSessionsRouter.post("/sessions/:id/create-from-selection/", async (req, res) => {
  const me = currentUser(req);
  const session = await ownStudySession(idParam(req), me.id);
  const { tool_type, selected_text } = createFromSelectionSchema.parse(req.body ?? {});

  const selectionCost = 0.5;
  if (!(await reserveQuotaOr429(me.id, selectionCost, res))) return;

  try {
    const generated = await generateFromSelection(selected_text, tool_type, me.id);
    const currentContent = (session.content ?? {}) as Record<string, any>;

    const defaultTitle = session.resource?.title ?? session.sourceFilename ?? (tool_type === "quiz" ? "Quiz" : "Flashcards");
    let updatedToolContent: any;
    let createdItem: any;
    let newItems: any[] = [];

    if (tool_type === "quiz") {
      const existingQuestions = Array.isArray(currentContent.quiz?.questions)
        ? currentContent.quiz.questions
        : [];
      newItems = Array.isArray(generated.questions) ? generated.questions : [];
      createdItem = newItems[0] || null;
      updatedToolContent = {
        ...(currentContent.quiz ?? {}),
        titre: currentContent.quiz?.titre || defaultTitle,
        questions: [...existingQuestions, ...newItems],
      };
    } else {
      const existingCartes = Array.isArray(currentContent.flashcards?.cartes)
        ? currentContent.flashcards.cartes
        : [];
      newItems = Array.isArray(generated.cartes) ? generated.cartes : [];
      createdItem = newItems[0] || null;
      updatedToolContent = {
        ...(currentContent.flashcards ?? {}),
        titre: currentContent.flashcards?.titre || defaultTitle,
        cartes: [...existingCartes, ...newItems],
      };
    }

    const prismaTool = toPrismaTool(tool_type);
    const updatedToolTypes = session.toolTypes.includes(prismaTool)
      ? session.toolTypes
      : [...session.toolTypes, prismaTool];

    const updatedSession = await prisma.studySession.update({
      where: { id: session.id },
      data: {
        content: {
          ...currentContent,
          [tool_type]: updatedToolContent,
        } as Prisma.InputJsonObject,
        toolTypes: updatedToolTypes,
      },
      include: studySessionInclude,
    });

    const count = newItems.length;

    void grantFirstGenerationReferralBonus(me.id).catch(() => {});
    void deliverSpheraAlert({
      userId: me.id,
      category: "generationReady",
      title: tool_type === "quiz" ? "Nouvelles questions de quiz prêtes !" : "Nouvelles flashcards prêtes !",
      body: `${count} élément${count > 1 ? "s" : ""} ajouté${count > 1 ? "s" : ""} à ${defaultTitle}.`,
      url: `/sessions/${session.id}`,
      tag: `sphera-sel-${session.id}-${tool_type}`,
      emailFallback: false,
    }).catch(() => {});

    ok(res, {
      created_items: newItems,
      created_item: createdItem,
      count,
      tool_type,
      session: serializeStudySession(updatedSession as SerializableStudySession),
    });
  } catch (err) {
    await refundGenerationQuota(me.id, selectionCost);
    throw err;
  }
});

// ── Sphera Artefacts & Multi-threads Q&A ─────────────────────────────────────

const createArtefactSchema = z.object({
  type: z.enum(["quiz", "flashcards", "mindmap", "audio", "note", "annale_rapide", "annale_complete"]),
  title: z.string().trim().optional(),
  subtitle: z.string().trim().optional(),
  target_chapter: z.string().trim().optional(),
  selection_text: z.string().trim().optional(),
  content: z.any().optional(),
});

/**
 * GET /sessions/<id>/artefacts/
 * Lists all artefacts created for a study session.
 */
spheraSessionsRouter.get("/sessions/:id/artefacts/", async (req, res) => {
  const me = currentUser(req);
  const session = await ownStudySession(idParam(req), me.id);

  const artefacts = await prisma.artefact.findMany({
    where: { sessionId: session.id, ownerId: me.id },
    orderBy: { createdAt: "desc" },
  });

  list(res, artefacts);
});

/**
 * POST /sessions/<id>/artefacts/
 * Generates an artefact (quiz, flashcards, mindmap, audio, annale_rapide, annale_complete) or saves a manual note.
 * Deducts 1.0 gen for full document, 0.5 for chapter/selection, 0 for notes.
 */
spheraSessionsRouter.post("/sessions/:id/artefacts/", async (req, res) => {
  const me = currentUser(req);
  const session = await ownStudySession(idParam(req), me.id);
  const input = createArtefactSchema.parse(req.body ?? {});

  const isNote = input.type === "note";
  const isAnnale = input.type === "annale_rapide" || input.type === "annale_complete";
  const isFractional = Boolean(input.target_chapter || input.selection_text);
  const cost = isNote ? 0 : isFractional ? 0.5 : 1.0;

  let textToUse = "";
  if (isAnnale) {
    textToUse = session.extractedText ?? "";
    if (!textToUse || textToUse.length < MIN_SOURCE_CHARS) {
      throw badRequest("Contenu insuffisant pour générer ce corrigé d'annale.");
    }
  } else if (!isNote) {
    textToUse = input.selection_text
      ? input.selection_text
      : input.target_chapter
        ? extractChapterText(session.extractedText ?? "", input.target_chapter)
        : (session.extractedText ?? "");
    if (!textToUse || textToUse.length < MIN_SOURCE_CHARS) {
      throw badRequest("Contenu insuffisant pour générer cet artefact.");
    }
  }

  if (cost > 0 && !(await reserveQuotaOr429(me.id, cost, res))) return;

  try {
    let finalContent: unknown;
    if (isNote) {
      finalContent = input.content ?? { text: "" };
    } else if (isAnnale) {
      const annaleMode: AnnaleMode = input.type === "annale_rapide" ? "rapide" : "complete";
      const generated = await generateAnnale(textToUse, annaleMode, null, me.id);
      finalContent = { ...(generated as Record<string, unknown>), mode: annaleMode };
    } else {
      finalContent = await processToolContent(textToUse, input.type as ToolType, me.id);
    }

    const existingCount = await prisma.artefact.count({
      where: { sessionId: session.id, type: input.type },
    });

    const defaultTitles: Record<string, string> = {
      quiz: input.target_chapter ? `Quiz - ${input.target_chapter}` : `Quiz #${existingCount + 1}`,
      flashcards: input.target_chapter ? `Flashcards - ${input.target_chapter}` : `Flashcards #${existingCount + 1}`,
      mindmap: "Carte mentale",
      audio: "Podcast Deep Dive",
      note: "Note personnelle",
      annale_rapide: "Correction Rapide",
      annale_complete: "Correction Complète",
    };

    const defaultSubtitles: Record<string, string> = {
      quiz: input.target_chapter ? `Chapitre ciblé` : `20 questions • Tout le cours`,
      flashcards: input.target_chapter ? `Chapitre ciblé` : `20 cartes • Tout le cours`,
      mindmap: `Vue synthétique`,
      audio: `Audio didactique`,
      note: `Rédigé manuellement`,
      annale_rapide: `Points clés & barème indicatif`,
      annale_complete: `Résolution détaillée pas à pas`,
    };

    const artefact = await prisma.artefact.create({
      data: {
        sessionId: session.id,
        ownerId: me.id,
        type: input.type,
        title: input.title || defaultTitles[input.type] || "Artefact",
        subtitle: input.subtitle || defaultSubtitles[input.type] || null,
        content: finalContent as Prisma.InputJsonValue,
        targetChapter: input.target_chapter || null,
        fromSelection: Boolean(input.selection_text),
        selectionText: input.selection_text || null,
      },
    });

    // Best-effort push notification when an AI tool finishes (great if user switched apps while waiting)
    if (input.type !== "note") {
      void grantFirstGenerationReferralBonus(me.id).catch(() => {});
      const courseLabel = session.sourceFilename || "ton cours";
      void deliverSpheraAlert({
        userId: me.id,
        category: "generationReady",
        title: `${artefact.title} prêt !`,
        body: `Ton outil de révision pour ${courseLabel} est disponible sur Sphera.`,
        url: `/sessions/${session.id}`,
        tag: `sphera-gen-${session.id}-${input.type}`,
        emailFallback: false,
      }).catch(() => {});
    }

    ok(res, artefact);
  } catch (err) {
    if (cost > 0) await refundGenerationQuota(me.id, cost);
    throw err;
  }
});

/**
 * PATCH /artefacts/<id>/
 * Updates an artefact's title, subtitle, or note content.
 */
spheraSessionsRouter.patch("/artefacts/:id/", async (req, res) => {
  const me = currentUser(req);
  const artefact = await prisma.artefact.findFirst({
    where: { id: idParam(req), ownerId: me.id },
  });
  if (!artefact) throw notFound("Artefact introuvable.");

  const { title, subtitle, content } = z.object({
    title: z.string().trim().optional(),
    subtitle: z.string().trim().optional(),
    content: z.any().optional(),
  }).parse(req.body ?? {});

  const updated = await prisma.artefact.update({
    where: { id: artefact.id },
    data: {
      ...(title !== undefined ? { title } : {}),
      ...(subtitle !== undefined ? { subtitle } : {}),
      ...(content !== undefined ? { content: content as Prisma.InputJsonValue } : {}),
    },
  });

  ok(res, updated);
});

/**
 * DELETE /artefacts/<id>/
 * Deletes an artefact.
 */
spheraSessionsRouter.delete("/artefacts/:id/", async (req, res) => {
  const me = currentUser(req);
  const artefact = await prisma.artefact.findFirst({
    where: { id: idParam(req), ownerId: me.id },
  });
  if (!artefact) throw notFound("Artefact introuvable.");

  await prisma.artefact.delete({ where: { id: artefact.id } });
  ok(res, null, "Artefact supprimé.");
});

/**
 * POST /sessions/<id>/fiche/regenerate/
 * Regenerates the single unique course fiche. Costs 0.5 generation.
 */
spheraSessionsRouter.post("/sessions/:id/fiche/regenerate/", async (req, res) => {
  const me = currentUser(req);
  const session = await ownStudySession(idParam(req), me.id);

  if (!session.extractedText || session.extractedText.length < MIN_SOURCE_CHARS) {
    throw badRequest("Texte insuffisant pour régénérer la fiche.");
  }

  const cost = 0.5;
  if (!(await reserveQuotaOr429(me.id, cost, res))) return;

  try {
    const newFiche = await processToolContent(session.extractedText, "fiche", me.id);

    const updated = await prisma.studySession.update({
      where: { id: session.id },
      data: {
        ficheContent: newFiche as Prisma.InputJsonValue,
        content: {
          ...((session.content ?? {}) as Record<string, unknown>),
          fiche: newFiche,
        } as Prisma.InputJsonObject,
      },
      include: studySessionInclude,
    });

    void grantFirstGenerationReferralBonus(me.id).catch(() => {});
    void deliverSpheraAlert({
      userId: me.id,
      category: "generationReady",
      title: "Ta fiche régénérée est prête ✨",
      body: `La nouvelle fiche pour ${session.sourceFilename || "ton cours"} est disponible sur Sphera.`,
      url: `/sessions/${session.id}`,
      tag: `sphera-fiche-${session.id}`,
      emailFallback: false,
    }).catch(() => {});

    ok(res, {
      fiche: newFiche,
      session: serializeStudySession(updated as SerializableStudySession),
    });
  } catch (err) {
    await refundGenerationQuota(me.id, cost);
    throw err;
  }
});

/**
 * GET /sessions/<id>/suggestions/ — generated once, then served from the row.
 *
 * A session whose source text is gone returns [] rather than erroring; the client
 * simply shows no prompts.
 */
spheraSessionsRouter.get("/sessions/:id/suggestions/", async (req, res) => {
  const me = currentUser(req);
  const session = await ownStudySession(idParam(req), me.id);

  const stored = Array.isArray(session.suggestions) ? (session.suggestions as string[]) : [];
  if (stored.length > 0) {
    ok(res, { suggestions: stored });
    return;
  }
  if (!session.extractedText) {
    ok(res, { suggestions: [] });
    return;
  }

  const suggestions = await generateSuggestions(session.extractedText, me.id);
  if (suggestions.length > 0) {
    await prisma.studySession.update({
      where: { id: session.id },
      data: { suggestions: suggestions as Prisma.InputJsonValue },
    });
  }
  ok(res, { suggestions });
});



spheraSessionsRouter.post("/sessions/:id/ask/", async (req, res) => {
  const me = currentUser(req);
  const session = await ownStudySession(idParam(req), me.id);
  const { question, ephemeral = false } = askSchema.parse(req.body ?? {});

  if (!session.extractedText) {
    throw badRequest(
      "Le texte de ce cours n'est pas disponible pour le Q&A. Régénère la session depuis la ressource originale.",
    );
  }

  const rawHistory: QaEntry[] = ephemeral
    ? []
    : Array.isArray(session.qaHistory)
      ? (session.qaHistory as unknown as QaEntry[])
      : typeof session.qaHistory === "string"
        ? (() => { try { const p = JSON.parse(session.qaHistory as string); return Array.isArray(p) ? (p as unknown as QaEntry[]) : []; } catch { return []; } })()
        : [];

  const isStream =
    req.headers.accept?.includes("text/event-stream") ||
    req.query.stream === "true" ||
    (req.body && (req.body as any).stream === true);

  if (!isStream) {
    const entry: QaEntry = {
      question,
      answer: await generateQaAnswer(session.extractedText, question, me.id, rawHistory, { inlineMode: ephemeral }),
      created_at: new Date().toISOString(),
    };

    if (!ephemeral) {
      await prisma.studySession.update({
        where: { id: session.id },
        data: { qaHistory: appendQa(session.qaHistory, entry) as unknown as Prisma.InputJsonValue },
      });
    }

    return ok(res, entry);
  }

  // ─── SSE Streaming Mode ──────────────────────────────────────
  const abortController = new AbortController();
  req.on("close", () => {
    abortController.abort();
  });

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  let fullAnswer = "";
  try {
    const stream = streamQaAnswer(
      session.extractedText,
      question,
      me.id,
      rawHistory,
      abortController.signal,
      { inlineMode: ephemeral },
    );

    for await (const token of stream) {
      fullAnswer += token;
      res.write(`data: ${JSON.stringify({ token })}\n\n`);
    }

    const entry: QaEntry = {
      question,
      answer: fullAnswer,
      created_at: new Date().toISOString(),
    };

    if (!ephemeral) {
      await prisma.studySession.update({
        where: { id: session.id },
        data: { qaHistory: appendQa(session.qaHistory, entry) as unknown as Prisma.InputJsonValue },
      });
    }

    res.write(`data: ${JSON.stringify({ done: true, entry })}\n\n`);
    res.end();
  } catch (err: any) {
    if (abortController.signal.aborted) {
      if (!ephemeral && fullAnswer.trim()) {
        const entry: QaEntry = {
          question,
          answer: fullAnswer,
          created_at: new Date().toISOString(),
        };
        await prisma.studySession.update({
          where: { id: session.id },
          data: { qaHistory: appendQa(session.qaHistory, entry) as unknown as Prisma.InputJsonValue },
        }).catch(() => {});
      }
      res.end();
      return;
    }
    console.error("[sphera-ai] SSE session ask error:", err);
    res.write(`data: ${JSON.stringify({ error: err?.message || "Erreur de génération" })}\n\n`);
    res.end();
  }
});

const updateTextSchema = z.object({
  text: z.string().trim().min(10, "Le texte doit contenir au moins 10 caractères."),
});

spheraSessionsRouter.patch("/sessions/:id/text/", async (req, res) => {
  const me = currentUser(req);
  const session = await ownStudySession(idParam(req), me.id);
  const { text } = updateTextSchema.parse(req.body ?? {});

  const updated = await prisma.studySession.update({
    where: { id: session.id },
    data: { extractedText: text },
  });

  ok(res, { extracted_text: updated.extractedText }, "Texte du cours mis à jour.");
});



spheraSessionsRouter.post("/sessions/:id/share/", async (req, res) => {
  const me = currentUser(req);
  const session = await ownStudySession(idParam(req), me.id);
  const { sphere_id: sphereId } = shareSchema.parse(req.body ?? {});

  if (sphereId === undefined) {
    // Link sharing: readable by anyone holding the id, not attached to a sphere.
    const updated = await prisma.studySession.update({
      where: { id: session.id },
      data: { isShared: true, sharedSphereId: null },
      include: studySessionInclude,
    });
    ok(res, serializeStudySession(updated as SerializableStudySession), "Partage par lien activé.");
    return;
  }

  await assertSphereAccess(sphereId, me.id);
  const updated = await prisma.studySession.update({
    where: { id: session.id },
    data: { isShared: true, sharedSphereId: sphereId },
    include: studySessionInclude,
  });
  ok(res, serializeStudySession(updated as SerializableStudySession));
});

spheraSessionsRouter.delete("/sessions/:id/share/", async (req, res) => {
  const me = currentUser(req);
  const session = await ownStudySession(idParam(req), me.id);
  await prisma.studySession.update({
    where: { id: session.id },
    data: { isShared: false, sharedSphereId: null },
  });
  ok(res, null, "Partage annulé.");
});
