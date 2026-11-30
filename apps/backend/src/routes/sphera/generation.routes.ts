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
  resource_id: z.coerce.number().int().positive().optional(),
  sphere_file_id: z.coerce.number().int().positive().optional(),
  tool_types: z.unknown(),
});

/**
 * POST /generate/from-resource/
 *
 * **[CHANGE] `resource_id` XOR `sphere_file_id`.** Django accepted only
 * `resource_id`, but `SphereSpheraTab` passes a **SphereFile** id — two tables with
 * independent sequences. The call therefore 404'd, or, when the numbers happened to
 * collide, silently generated study material from an unrelated document belonging
 * to someone else. Supplying both, or neither, is now a 400.
 */
spheraGenerationRouter.post("/generate/from-resource/", checkGenerationQuota, async (req, res) => {
  const me = currentUser(req);
  const input = fromResourceSchema.parse(req.body ?? {});
  const tools = parseToolTypes(input.tool_types);

  const hasResource = input.resource_id !== undefined;
  const hasSphereFile = input.sphere_file_id !== undefined;
  if (hasResource === hasSphereFile) {
    throw badRequest(
      "Fournis exactement une source : resource_id ou sphere_file_id.",
      { source: ["resource_id et sphere_file_id s'excluent mutuellement, et l'un des deux est requis."] },
    );
  }

  const prismaTools = tools.map(toPrismaTool);

  let source: { fileUrl: string; storageKey: string | null };
  let sourceFilename: string;
  let where: Prisma.StudySessionWhereInput;
  let link: { resourceId?: number; sphereFileId?: number };

  if (hasResource) {
    const resource = await prisma.resource.findFirst({
      where: {
        id: input.resource_id,
        AND: [await resourceAccessibleForStudy(me.id)],
      },
      select: { id: true, title: true, fileUrl: true, storageKey: true },
    });
    if (!resource) throw notFound("Ressource introuvable.");
    if (!resource.fileUrl) throw badRequest("Cette ressource n'a pas de fichier associé.");
    source = resource;
    sourceFilename = resource.title;
    link = { resourceId: resource.id };
    where = { ownerId: me.id, resourceId: resource.id };
  } else {
    const sphereFile = await prisma.sphereFile.findUnique({
      where: { id: input.sphere_file_id },
      select: { id: true, title: true, fileUrl: true, storageKey: true, sphereId: true },
    });
    if (!sphereFile) throw notFound("Fichier de sphère introuvable.");
    // Sphere files are membership-gated: reading one to generate from it is still
    // reading it.
    await assertSphereAccess(sphereFile.sphereId, me.id);
    source = sphereFile;
    sourceFilename = sphereFile.title;
    link = { sphereFileId: sphereFile.id };
    where = { ownerId: me.id, sphereFileId: sphereFile.id };
  }

  // Cache: an identical request returns the stored session rather than paying for
  // generation again. `hasEvery` + length pins it to the same *set* of tools.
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

  const text = await extractText(await readStoredFile(source), sourceFilename);
  assertUsableText(text);

  if (!(await reserveQuotaOr429(me.id, tools.length, res))) return;

  let session;
  try {
    session = await prisma.studySession.create({
      data: {
        ownerId: me.id,
        ...link,
        sourceFilename,
        toolTypes: prismaTools,
        content: (await generateAll(text, tools, me.id)) as Prisma.InputJsonObject,
        // Persisted for Q&A and for add-tool, which regenerate from it rather than
        // re-reading and re-OCRing the source.
        extractedText: text,
      },
      include: studySessionInclude,
    });
  } catch (err) {
    await refundGenerationQuota(me.id, tools.length);
    throw err;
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

    created(res, serializeStudySession(session as SerializableStudySession));
  } catch (err) {
    if (quotaCost > 0) await refundGenerationQuota(me.id, quotaCost);
    throw err;
  }
});

const annaleSchema = z.object({
  mode: z.enum(["complete", "rapide"]).optional(),
  resource_id: z.coerce.number().int().positive().optional(),
  cours_resource_id: z.coerce.number().int().positive().optional(),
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

  if (!isInitOnly && !(await reserveQuotaOr429(me.id, 1, res))) return;

  try {
    let annaleBuffer: Buffer;
    let sourceFilename: string;
    let annaleResourceId: number | null = null;

    if (input.resource_id !== undefined) {
      const resource = await prisma.resource.findFirst({
        where: {
          id: input.resource_id,
          AND: [await resourceAccessibleForStudy(me.id)],
        },
        select: { id: true, title: true, fileUrl: true, storageKey: true },
      });
      if (!resource) throw notFound("Ressource d'annale introuvable.");
      if (!resource.fileUrl) throw badRequest("Cette ressource n'a pas de fichier.");
      annaleBuffer = await readStoredFile(resource);
      sourceFilename = resource.title;
      annaleResourceId = resource.id;
    } else if (file) {
      assertSupportedUpload(file.originalname);
      annaleBuffer = file.buffer;
      sourceFilename = file.originalname;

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

    const annaleText = await extractText(annaleBuffer, sourceFilename);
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
          content: { isAnnaleWorkspace: true },
          extractedText: annaleText,
        },
        include: annaleSessionInclude,
      });

      created(res, serializeAnnaleSession(session as SerializableAnnaleSession));
      return;
    }

    // The reference course is best-effort: a course that cannot be read falls back to
    // correcting the paper alone rather than failing the whole request.
    let coursText = "";
    let coursResourceId: number | null = null;
    if (input.cours_resource_id !== undefined) {
      const cours = await prisma.resource.findFirst({
        where: {
          id: input.cours_resource_id,
          AND: [await resourceAccessibleForStudy(me.id)],
        },
        select: { id: true, title: true, fileUrl: true, storageKey: true },
      });
      if (!cours) throw notFound("Ressource cours introuvable.");
      coursResourceId = cours.id;
      if (cours.fileUrl) {
        try {
          coursText = await extractText(await readStoredFile(cours), cours.title);
        } catch (error) {
          console.warn("[sphera] could not extract reference course:", error);
        }
      }
    }

    const session = await prisma.annaleSession.create({
      data: {
        ownerId: me.id,
        mode: mode.toUpperCase() as PrismaAnnaleMode,
        sourceFilename,
        resourceId: annaleResourceId,
        coursResourceId,
        content: (await generateAnnale(annaleText, mode, coursText || null, me.id)) as Prisma.InputJsonObject,
        extractedText: annaleText,
      },
      include: annaleSessionInclude,
    });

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
