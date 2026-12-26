import { Router } from "express";
import { z } from "zod";
import { AnnaleMode as PrismaAnnaleMode, type Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { created } from "../../lib/envelope.js";
import { badRequest, notFound } from "../../lib/errors.js";
import { currentUser } from "../../middleware/auth.js";
import { singleUpload } from "../../middleware/upload.js";
import { storage } from "../../services/storage.js";
import { extractText } from "../../services/extraction.js";
import { deliverSpheraAlert } from "../../services/push.js";
import { grantFirstGenerationReferralBonus } from "../../services/growth.js";
import {
  buildSubjectReferenceCourseText,
  invalidateSubjectInsights,
} from "../../services/sphera/subjectInsights.js";
import { checkGenerationQuota, refundGenerationQuota, WEEKLY_LIMIT } from "../../middleware/generationQuota.js";
import { generateAnnale, MIN_SOURCE_CHARS } from "../../services/ai/index.js";
import {
  annaleSessionInclude,
  serializeAnnaleSession,
  serializeStudySession,
  studySessionInclude,
  type SerializableAnnaleSession,
  type SerializableStudySession,
} from "../../serializers/sphera.js";
import { resourceAccessibleForStudy } from "../../lib/visibility.js";
import {
  toPrismaTool,
  parseToolTypes,
  assertSupportedUpload,
  getUploadMimeType,
  readStoredFile,
  assertUsableText,
  assertSphereAccess,
  generateAll,
  reserveQuotaOr429,
  guestRateLimit,
  handleSingleToolGeneration,
  resolveExtractableFilename,
  isExtractableSource,
  parseOptionalEntityId,
} from "./shared.js";

export const spheraGuestRouter: Router = Router();
export const spheraGenerationRouter: Router = Router();

// ── Guest generation (anonymous) ────────────────────────────────────────────
// Blocked to protect AWS credits and encourage account creation per migration spec.

spheraGuestRouter.post("/guest/generate/", guestRateLimit, singleUpload("file", "resource"), (_req, res) => {
  res.status(403).json({
    success: false,
    error: "account_required",
    message: `La génération Sphera nécessite un compte étudiant. Connecte-toi ou crée un compte gratuit pour profiter de tes ${WEEKLY_LIMIT} générations par semaine !`,
  });
});

// ── Generation ──────────────────────────────────────────────────────────────

const fromResourceSchema = z.object({
  resource_id: z.union([z.number(), z.string()]).optional(),
  sphere_file_id: z.union([z.number(), z.string()]).optional(),
  tool_types: z.unknown().optional(),
});

/**
 * POST /generate/from-resource/
 *
 * Accepts `resource_id` XOR `sphere_file_id` (numeric or hashid).
 * Supports `tool_types: []` for a 0-quota Study Workspace (text extraction + free AI chat),
 * and reuses existing sessions when the exact toolset (or workspace) already exists.
 */
spheraGenerationRouter.post("/generate/from-resource/", async (req, res) => {
  const me = currentUser(req);
  const input = fromResourceSchema.parse(req.body ?? {});
  const resourceId = parseOptionalEntityId(input.resource_id, "sphera:resource_id");
  const sphereFileId = parseOptionalEntityId(input.sphere_file_id, "sphera:sphere_file_id");
  const tools = parseToolTypes(input.tool_types ?? [], true);

  const hasResource = resourceId !== undefined;
  const hasSphereFile = sphereFileId !== undefined;
  if (hasResource === hasSphereFile) {
    throw badRequest(
      "Fournis exactement une source : resource_id ou sphere_file_id.",
      { source: ["resource_id et sphere_file_id s'excluent mutuellement, et l'un des deux est requis."] },
    );
  }

  const prismaTools = tools.map(toPrismaTool);

  let source: { title: string; fileUrl: string; storageKey: string | null; fileType?: string | null };
  let sourceFilename: string;
  let where: Prisma.StudySessionWhereInput;
  let link: { resourceId?: number; sphereFileId?: number };

  if (hasResource) {
    const resource = await prisma.resource.findFirst({
      where: {
        id: resourceId,
        AND: [await resourceAccessibleForStudy(me.id)],
      },
      select: { id: true, title: true, fileUrl: true, storageKey: true, fileType: true },
    });
    if (!resource) throw notFound("Ressource introuvable.");
    if (!resource.fileUrl) throw badRequest("Cette ressource n'a pas de fichier associé.");
    source = resource;
    sourceFilename = resource.title;
    link = { resourceId: resource.id };
    where = { ownerId: me.id, resourceId: resource.id };
  } else {
    const sphereFile = await prisma.sphereFile.findUnique({
      where: { id: sphereFileId },
      select: { id: true, title: true, fileUrl: true, storageKey: true, fileType: true, sphereId: true },
    });
    if (!sphereFile) throw notFound("Fichier de sphère introuvable.");
    await assertSphereAccess(sphereFile.sphereId, me.id);
    source = sphereFile;
    sourceFilename = sphereFile.title;
    link = { sphereFileId: sphereFile.id };
    where = { ownerId: me.id, sphereFileId: sphereFile.id };
  }

  const formatCheck = isExtractableSource(source);
  if (!formatCheck.supported) {
    throw badRequest(formatCheck.reason || "Ce format de fichier n'est pas pris en charge par Sphera.");
  }

  // 0-cost Workspace init: reuse the user's most recent session on this document if any exists
  if (prismaTools.length === 0) {
    const existingAny = await prisma.studySession.findFirst({
      where,
      include: studySessionInclude,
      orderBy: { updatedAt: "desc" },
    });
    if (existingAny) {
      res.status(200).json({
        success: true,
        data: serializeStudySession(existingAny as SerializableStudySession),
        cached: true,
        timestamp: new Date().toISOString(),
      });
      return;
    }
  } else {
    // Cache: an identical toolset request returns the stored session at 0 quota
    const existing = await prisma.studySession.findFirst({
      where: { ...where, toolTypes: { hasEvery: prismaTools } },
      include: studySessionInclude,
      orderBy: { createdAt: "desc" },
    });
    if (existing && existing.toolTypes.length === prismaTools.length) {
      res.status(200).json({
        success: true,
        data: serializeStudySession(existing as SerializableStudySession),
        cached: true,
        timestamp: new Date().toISOString(),
      });
      return;
    }
  }

  const extractionFilename = resolveExtractableFilename(source);
  const text = await extractText(await readStoredFile(source), extractionFilename);
  assertUsableText(text);

  const quotaCost = tools.length;
  if (quotaCost > 0 && !(await reserveQuotaOr429(me.id, quotaCost, res))) return;

  let session;
  try {
    session = await prisma.studySession.create({
      data: {
        ownerId: me.id,
        ...link,
        sourceFilename,
        toolTypes: prismaTools,
        content: (quotaCost > 0 ? await generateAll(text, tools, me.id) : {}) as Prisma.InputJsonObject,
        extractedText: text,
      },
      include: studySessionInclude,
    });
  } catch (err) {
    if (quotaCost > 0) await refundGenerationQuota(me.id, quotaCost);
    throw err;
  }

  if (quotaCost > 0) {
    void grantFirstGenerationReferralBonus(me.id).catch(() => {});
    void deliverSpheraAlert({
      userId: me.id,
      category: "generationReady",
      title: "Ton cours est prêt sur Sphera ✨",
      body: `${sourceFilename} a été transformé en matériel de révision.`,
      url: `/sessions/${session.id}`,
      tag: `sphera-session-${session.id}`,
      emailFallback: false,
    }).catch(() => {});
  }

  res.status(201).json({
    success: true,
    data: serializeStudySession(session as SerializableStudySession),
    cached: false,
    timestamp: new Date().toISOString(),
  });
});

/**
 * POST /generate/from-upload/ — multipart.
 *
 * Creates a backing Resource so the file survives the request and the student can
 * re-open the original from the session. Visibility is `friends`, matching Django:
 * an implicitly-created resource must not become public without being asked.
 */
spheraGenerationRouter.post("/generate/from-upload/", singleUpload("file", "resource"), async (req, res) => {
  const me = currentUser(req);
  const file = req.file;
  if (!file) throw badRequest("Un fichier est requis.");

  const tools = parseToolTypes((req.body as { tool_types?: unknown }).tool_types, true);
  assertSupportedUpload(file.originalname);

  const quotaCost = tools.length;
  if (quotaCost > 0 && !(await reserveQuotaOr429(me.id, quotaCost, res))) return;

  try {
    // Extract before persisting anything: a document with no text should not leave a
    // stray resource behind.
    const text = await extractText(file.buffer, file.originalname);
    assertUsableText(text);

    const stored = await storage.put({
      buffer: file.buffer,
      originalName: file.originalname,
      contentType: getUploadMimeType(file),
      prefix: "resources",
    });

    const resource = await prisma.resource.create({
      data: {
        title: file.originalname,
        authorId: me.id,
        fileUrl: stored.url,
        storageKey: stored.key,
        fileSize: file.size,
        fileType: getUploadMimeType(file),
        type: "COURSE_NOTES",
        visibility: "FRIENDS",
        audience: "sphera_internal",
      },
      select: { id: true },
    });

    const session = await prisma.studySession.create({
      data: {
        ownerId: me.id,
        resourceId: resource.id,
        sourceFilename: file.originalname,
        toolTypes: tools.map(toPrismaTool),
        content: (tools.length > 0 ? await generateAll(text, tools, me.id) : {}) as Prisma.InputJsonObject,
        extractedText: text,
      },
      include: studySessionInclude,
    });

    if (tools.length > 0) {
      void grantFirstGenerationReferralBonus(me.id).catch(() => {});
      void deliverSpheraAlert({
        userId: me.id,
        category: "generationReady",
        title: "Ton cours est prêt sur Sphera ✨",
        body: `${file.originalname} a été transformé en matériel de révision.`,
        url: `/sessions/${session.id}`,
        tag: `sphera-session-${session.id}`,
        emailFallback: false,
      }).catch(() => {});
    }

    created(res, serializeStudySession(session as SerializableStudySession));
  } catch (err) {
    if (quotaCost > 0) await refundGenerationQuota(me.id, quotaCost);
    throw err;
  }
});

const annaleSchema = z.object({
  mode: z.enum(["complete", "rapide"]).optional(),
  resource_id: z.union([z.number(), z.string()]).optional(),
  cours_resource_id: z.union([z.number(), z.string()]).optional(),
  subject_id: z.union([z.number(), z.string()]).optional(),
  subjectId: z.union([z.number(), z.string()]).optional(),
  init_only: z.union([z.boolean(), z.string().transform((v) => v === "true" || v === "1")]).optional(),
});

/**
 * POST /generate/annale/ — accepts multipart or JSON.
 *
 * **[CHANGE] `extracted_text` is persisted.** Django's create() omitted it, so
 * `POST /annales/<id>/ask/` — which reads it — could only ever return 400. Annale
 * Q&A has never worked for anyone.
 */
spheraGenerationRouter.post("/generate/annale/", singleUpload("file", "resource"), async (req, res) => {
  const me = currentUser(req);
  const input = annaleSchema.parse(req.body ?? {});
  const mode = input.mode ?? "complete";
  const file = req.file;
  const isInitOnly = Boolean(input.init_only || req.body?.init_only === "true" || req.body?.init_only === true);
  const parsedResourceId = parseOptionalEntityId(input.resource_id, "sphera:resource_id");
  const parsedCoursResourceId = parseOptionalEntityId(input.cours_resource_id, "sphera:cours_resource_id");
  const rawSubjectId = input.subjectId ?? input.subject_id;
  const parsedSubjectId = parseOptionalEntityId(rawSubjectId, "sphera:subject_id");
  let validSubjectId: number | null = null;
  if (parsedSubjectId !== undefined) {
    const ownedSubj = await prisma.studySubject.findFirst({
      where: { id: parsedSubjectId, ownerId: me.id },
      select: { id: true },
    });
    if (ownedSubj) validSubjectId = ownedSubj.id;
  }

  // Reuse existing AnnaleSession on init_only from an existing Campus resource
  if (isInitOnly && parsedResourceId !== undefined) {
    const existingAnnale = await prisma.annaleSession.findFirst({
      where: { ownerId: me.id, resourceId: parsedResourceId },
      include: annaleSessionInclude,
      orderBy: { updatedAt: "desc" },
    });
    if (existingAnnale) {
      res.status(200).json({
        success: true,
        data: serializeAnnaleSession(existingAnnale as SerializableAnnaleSession),
        cached: true,
        timestamp: new Date().toISOString(),
      });
      return;
    }
  }

  if (!isInitOnly && !(await reserveQuotaOr429(me.id, 1, res))) return;

  try {
    let annaleBuffer: Buffer;
    let sourceFilename: string;
    let extractionFilename: string;
    let annaleResourceId: number | null = null;

    if (parsedResourceId !== undefined) {
      const resource = await prisma.resource.findFirst({
        where: {
          id: parsedResourceId,
          AND: [await resourceAccessibleForStudy(me.id)],
        },
        select: { id: true, title: true, fileUrl: true, storageKey: true, fileType: true },
      });
      if (!resource) throw notFound("Ressource d'annale introuvable.");
      if (!resource.fileUrl) throw badRequest("Cette ressource n'a pas de fichier.");
      const formatCheck = isExtractableSource(resource);
      if (!formatCheck.supported) {
        throw badRequest(formatCheck.reason || "Format de fichier non pris en charge par Sphera.");
      }
      annaleBuffer = await readStoredFile(resource);
      sourceFilename = resource.title;
      extractionFilename = resolveExtractableFilename(resource);
      annaleResourceId = resource.id;
    } else if (file) {
      assertSupportedUpload(file.originalname);
      annaleBuffer = file.buffer;
      sourceFilename = file.originalname;
      extractionFilename = file.originalname;

      try {
        const stored = await storage.put({
          buffer: file.buffer,
          originalName: file.originalname,
          contentType: getUploadMimeType(file),
          prefix: "resources",
        });

        const resource = await prisma.resource.create({
          data: {
            title: file.originalname,
            authorId: me.id,
            fileUrl: stored.url,
            storageKey: stored.key,
            fileSize: file.size,
            fileType: getUploadMimeType(file),
            type: "EXAMS",
            visibility: "FRIENDS",
            audience: "sphera_internal",
          },
          select: { id: true },
        });
        annaleResourceId = resource.id;
      } catch (storageErr) {
        console.warn("[sphera] Could not persist annale file to storage:", storageErr);
      }
    } else {
      throw badRequest("Un fichier ou resource_id est requis.");
    }

    const annaleText = await extractText(annaleBuffer, extractionFilename);
    if (!annaleText || annaleText.length < MIN_SOURCE_CHARS) {
      throw badRequest("L'annale ne contient pas de texte extractible.");
    }

    if (isInitOnly) {
      const session = await prisma.annaleSession.create({
        data: {
          ownerId: me.id,
          mode: mode.toUpperCase() as PrismaAnnaleMode,
          sourceFilename,
          resourceId: annaleResourceId,
          coursResourceId: null,
          subjectId: validSubjectId,
          content: { isAnnaleWorkspace: true },
          extractedText: annaleText,
        },
        include: annaleSessionInclude,
      });

      if (validSubjectId) await invalidateSubjectInsights(validSubjectId);
      created(res, serializeAnnaleSession(session as SerializableAnnaleSession));
      return;
    }

    // The reference course is best-effort: explicit coursResourceId takes priority,
    // otherwise automatically cross-reference ALL courses of the linked Matière!
    let coursText = "";
    let coursResourceId: number | null = null;
    let crossedCourseCount = 0;
    if (parsedCoursResourceId !== undefined) {
      const cours = await prisma.resource.findFirst({
        where: {
          id: parsedCoursResourceId,
          AND: [await resourceAccessibleForStudy(me.id)],
        },
        select: { id: true, title: true, fileUrl: true, storageKey: true, fileType: true },
      });
      if (!cours) throw notFound("Ressource cours introuvable.");
      coursResourceId = cours.id;
      if (cours.fileUrl) {
        try {
          coursText = await extractText(await readStoredFile(cours), resolveExtractableFilename(cours));
          if (coursText.trim().length >= 50) crossedCourseCount = 1;
        } catch (error) {
          console.warn("[sphera] could not extract reference course:", error);
        }
      }
    } else if (validSubjectId) {
      const cross = await buildSubjectReferenceCourseText(validSubjectId, me.id, annaleText);
      coursText = cross.coursText;
      crossedCourseCount = cross.courseCount;
    }

    const generatedAnnale = await generateAnnale(annaleText, mode, coursText || null, me.id);
    const enrichedContent: Record<string, unknown> = {
      ...generatedAnnale,
      ...(crossedCourseCount > 0
        ? { _crossedCourseCount: crossedCourseCount, _crossedAt: new Date().toISOString() }
        : {}),
    };

    const session = await prisma.annaleSession.create({
      data: {
        ownerId: me.id,
        mode: mode.toUpperCase() as PrismaAnnaleMode,
        sourceFilename,
        resourceId: annaleResourceId,
        coursResourceId,
        subjectId: validSubjectId,
        content: enrichedContent as Prisma.InputJsonObject,
        extractedText: annaleText,
      },
      include: annaleSessionInclude,
    });

    if (validSubjectId) await invalidateSubjectInsights(validSubjectId);

    void grantFirstGenerationReferralBonus(me.id).catch(() => {});
    void deliverSpheraAlert({
      userId: me.id,
      category: "generationReady",
      title: "Ton corrigé d'annale est prêt ✨",
      body: `La correction (${mode}) de ${sourceFilename} est disponible sur Sphera.`,
      url: `/annales/${session.id}`,
      tag: `sphera-annale-${session.id}`,
      emailFallback: false,
    }).catch(() => {});

    created(res, serializeAnnaleSession(session as SerializableAnnaleSession));
  } catch (err) {
    if (!isInitOnly) await refundGenerationQuota(me.id, 1);
    throw err;
  }
});


spheraGenerationRouter.post("/generate/mindmap/", checkGenerationQuota, singleUpload("file", "resource"), (req, res) =>
  handleSingleToolGeneration(req, res, "mindmap"),
);
spheraGenerationRouter.post("/generate/mindmap", checkGenerationQuota, singleUpload("file", "resource"), (req, res) =>
  handleSingleToolGeneration(req, res, "mindmap"),
);
spheraGenerationRouter.post("/generate/audio/", checkGenerationQuota, singleUpload("file", "resource"), (req, res) =>
  handleSingleToolGeneration(req, res, "audio"),
);
spheraGenerationRouter.post("/generate/audio", checkGenerationQuota, singleUpload("file", "resource"), (req, res) =>
  handleSingleToolGeneration(req, res, "audio"),
);
