import { type Request, type Response } from "express";
import { z } from "zod";
import { StudyToolType, type Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { created } from "../../lib/envelope.js";
import { badRequest, forbidden, notFound } from "../../lib/errors.js";
import { currentUser } from "../../middleware/auth.js";
import { clientIp, rateLimit, RATE_LIMITS } from "../../middleware/rateLimit.js";
import { keyFromUrl, storage } from "../../services/storage.js";
import { extractText, SUPPORTED_EXTENSIONS } from "../../services/extraction.js";
import { refundGenerationQuota, reserveGenerationQuota, WEEKLY_LIMIT } from "../../middleware/generationQuota.js";
import { synthesizeSpeech, sanitizeDialogueTurns, type DialogueTurn } from "../../services/ttsProvider.js";
import { deliverSpheraAlert } from "../../services/push.js";
import { grantFirstGenerationReferralBonus } from "../../services/growth.js";
import {
  generateTool,
  isToolType,
  MIN_SOURCE_CHARS,
  VALID_TOOL_TYPES,
  type ToolType,
} from "../../services/ai/index.js";
import {
  annaleSessionInclude,
  serializeStudySession,
  studySessionInclude,
  type SerializableAnnaleSession,
  type SerializableStudySession,
} from "../../serializers/sphera.js";
import { parseSlugId } from "../../lib/hashids.js";
import { resourceAccessibleForStudy } from "../../lib/visibility.js";

// ── Shared helpers ──────────────────────────────────────────────────────────

export function idParam(req: Request, name = "id"): number {
  const raw = req.params[name];
  const id = parseSlugId(raw, { context: `sphera:${name}` });
  if (!id || !Number.isInteger(id) || id < 1) throw notFound("Session introuvable.");
  return id;
}

/** Enum value <-> wire value. The DB stores FICHE; the API speaks "fiche". */
export const toPrismaTool = (t: ToolType): StudyToolType => t.toUpperCase() as StudyToolType;

/**
 * Accept `tool_types` as a JSON array, a repeated field, or a comma-separated
 * string — all three shapes the two frontends send, depending on whether the call
 * is JSON or multipart.
 */
export function parseToolTypes(raw: unknown, allowEmpty = false): ToolType[] {
  let candidates: unknown[] = [];

  if (Array.isArray(raw)) candidates = raw;
  else if (typeof raw === "string") {
    try {
      const parsed: unknown = JSON.parse(raw);
      candidates = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      candidates = raw.split(",").map((s) => s.trim()).filter(Boolean);
    }
  } else if (raw !== undefined && raw !== null) candidates = [raw];

  const tools: ToolType[] = [];
  for (const candidate of candidates) {
    const value = String(candidate).trim().toLowerCase();
    if (!isToolType(value)) {
      throw badRequest(`Type d'outil invalide : '${value}'. Choisis parmi : ${VALID_TOOL_TYPES.join(", ")}.`);
    }
    // De-duplicate: asking for ["quiz","quiz"] should bill one generation, not two.
    if (!tools.includes(value)) tools.push(value);
  }

  if (!allowEmpty && tools.length === 0) throw badRequest("tool_types doit être une liste non vide.");
  return tools;
}

export const hasSupportedExtension = (filename: string): boolean =>
  SUPPORTED_EXTENSIONS.some((ext) => filename.toLowerCase().endsWith(ext));

const MIME_TO_EXTENSION: Record<string, string> = {
  "application/pdf": ".pdf",
  pdf: ".pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  docx: ".docx",
  "text/plain": ".txt",
  txt: ".txt",
  "text/markdown": ".md",
  "text/x-markdown": ".md",
  md: ".md",
  markdown: ".md",
  "image/png": ".png",
  png: ".png",
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  jpg: ".jpg",
  jpeg: ".jpeg",
  "image/webp": ".webp",
  webp: ".webp",
};

function extractExtensionFromPath(raw?: string | null): string {
  if (!raw) return "";
  const cleaned = raw.split("?")[0].split("#")[0].trim().toLowerCase();
  const lastSegment = cleaned.split("/").pop() || "";
  const dotIdx = lastSegment.lastIndexOf(".");
  if (dotIdx <= 0 || dotIdx === lastSegment.length - 1) return "";
  return lastSegment.slice(dotIdx);
}

/**
 * Resolve the true file extension for a Campus Resource or SphereFile so `extractText()`
 * never misclassifies a PDF/DOCX whose human title lacks a `.pdf` suffix.
 */
export function resolveExtractableExtension(source: {
  title?: string | null;
  fileUrl?: string | null;
  storageKey?: string | null;
  fileType?: string | null;
}): string {
  const fromStorage = extractExtensionFromPath(source.storageKey);
  if (fromStorage) return fromStorage;

  const fromUrl = extractExtensionFromPath(source.fileUrl);
  if (fromUrl) return fromUrl;

  const fromTitle = extractExtensionFromPath(source.title);
  if (fromTitle) return fromTitle;

  const normalizedType = (source.fileType ?? "").trim().toLowerCase().replace(/^\./, "");
  if (normalizedType && MIME_TO_EXTENSION[normalizedType]) {
    return MIME_TO_EXTENSION[normalizedType];
  }
  return "";
}

export function isExtractableSource(source: {
  title?: string | null;
  fileUrl?: string | null;
  storageKey?: string | null;
  fileType?: string | null;
}): { supported: boolean; extension: string; reason: string | null } {
  if (!source.fileUrl && !source.storageKey) {
    return {
      supported: false,
      extension: "",
      reason: "Cette ressource n'a pas de fichier téléchargeable associé.",
    };
  }
  const extension = resolveExtractableExtension(source);
  if (extension && (SUPPORTED_EXTENSIONS as readonly string[]).includes(extension)) {
    return { supported: true, extension, reason: null };
  }
  return {
    supported: false,
    extension,
    reason: extension
      ? `Le format ${extension.toUpperCase()} n'est pas encore pris en charge par Sphera (PDF, DOCX, TXT, MD et images uniquement).`
      : "Format de fichier non reconnu par Sphera (PDF, DOCX, TXT, MD et images uniquement).",
  };
}

export function resolveExtractableFilename(source: {
  title?: string | null;
  fileUrl?: string | null;
  storageKey?: string | null;
  fileType?: string | null;
}): string {
  const baseTitle = (source.title || "document").trim();
  const ext = resolveExtractableExtension(source);
  if (!ext) return baseTitle;
  return baseTitle.toLowerCase().endsWith(ext) ? baseTitle : `${baseTitle}${ext}`;
}

export function parseOptionalEntityId(raw: unknown, context: string): number | undefined {
  if (raw === undefined || raw === null || raw === "") return undefined;
  const parsed = parseSlugId(String(raw).trim(), { context });
  if (!parsed || !Number.isInteger(parsed) || parsed < 1) {
    throw badRequest(`Identifiant invalide (${context}).`);
  }
  return parsed;
}

export function assertSupportedUpload(filename: string): void {
  if (!hasSupportedExtension(filename)) {
    throw badRequest("Seuls les fichiers PDF, DOCX, TXT, MD (Markdown) et images (PNG, JPG, WEBP) sont acceptés.");
  }
}

export function getUploadMimeType(file: Express.Multer.File): string {
  if (file.mimetype && file.mimetype !== "application/octet-stream") {
    return file.mimetype;
  }
  const ext = file.originalname.toLowerCase();
  if (ext.endsWith(".md") || ext.endsWith(".markdown")) return "text/markdown";
  if (ext.endsWith(".txt")) return "text/plain";
  return file.mimetype || "application/octet-stream";
}

/** Fetch a stored file's bytes. Rows carry a key; older rows only a URL. */
export async function readStoredFile(row: { fileUrl: string; storageKey: string | null }): Promise<Buffer> {
  const key = row.storageKey ?? keyFromUrl(row.fileUrl);
  if (!key) throw badRequest("Ce fichier n'est plus disponible.");
  try {
    return await storage.get(key);
  } catch (error) {
    console.error("[sphera] failed to read stored file", error);
    throw badRequest("Ce fichier n'est plus disponible.");
  }
}

export function assertUsableText(text: string): void {
  if (!text || text.length < MIN_SOURCE_CHARS) {
    throw badRequest("Ce document ne contient pas de texte extractible.");
  }
}

/**
 * Active membership of a sphere, or creator.
 *
 * **[CHANGE]** Django asked `sphere.memberships`, which is not the reverse accessor
 * for the SphereMember FK (`sphere.members` is), so all four sphere-scoped Sphera
 * routes raised AttributeError and returned 500 — sphere sharing has never worked.
 */
export async function assertSphereAccess(sphereId: number, userId: number): Promise<void> {
  const sphere = await prisma.sphere.findUnique({
    where: { id: sphereId },
    select: { createdById: true },
  });
  if (!sphere) throw notFound("Sphère introuvable.");
  if (sphere.createdById === userId) return;

  const membership = await prisma.sphereMember.findUnique({
    where: { sphereId_userId: { sphereId, userId } },
    select: { status: true },
  });
  if (membership?.status !== "ACTIVE") throw forbidden("Tu dois être membre de cette sphère.");
}

/** The caller's own session, or 404. */
export async function ownStudySession(id: number, userId: number): Promise<SerializableStudySession> {
  const session = await prisma.studySession.findFirst({
    where: { id, ownerId: userId },
    include: studySessionInclude,
  });
  if (!session) throw notFound("Session introuvable.");
  return session as SerializableStudySession;
}

/**
 * A session the caller may read: their own, or one that has been shared.
 *
 * A sphere-shared session additionally requires membership of that sphere —
 * Django checked only `is_shared`, so sharing into a private sphere exposed the
 * session to anyone who could guess its id.
 */
export async function readableStudySession(id: number, userId: number): Promise<SerializableStudySession> {
  const session = await prisma.studySession.findUnique({ where: { id }, include: studySessionInclude });
  if (!session) throw notFound("Session introuvable.");
  if (session.ownerId === userId) return session as SerializableStudySession;
  if (!session.isShared) throw notFound("Session introuvable.");
  if (session.sharedSphereId !== null) await assertSphereAccess(session.sharedSphereId, userId);
  return session as SerializableStudySession;
}

export async function ownAnnaleSession(id: number, userId: number): Promise<SerializableAnnaleSession> {
  const session = await prisma.annaleSession.findFirst({
    where: { id, ownerId: userId },
    include: annaleSessionInclude,
  });
  if (!session) throw notFound("Annale introuvable.");
  return session as SerializableAnnaleSession;
}

export async function readableAnnaleSession(id: number, userId: number): Promise<SerializableAnnaleSession> {
  const session = await prisma.annaleSession.findUnique({ where: { id }, include: annaleSessionInclude });
  if (!session) throw notFound("Annale introuvable.");
  if (session.ownerId === userId) return session as SerializableAnnaleSession;
  if (!session.isShared) throw notFound("Annale introuvable.");
  if (session.sharedSphereId !== null) await assertSphereAccess(session.sharedSphereId, userId);
  return session as SerializableAnnaleSession;
}

/** Generate tool content and synthesize audio if requested. */
export async function processToolContent(text: string, tool: ToolType, userId?: number): Promise<Record<string, unknown>> {
  const result = await generateTool(text, tool, userId);
  if (tool === "audio") {
    const audioData = result as { titre?: string; dialogue?: DialogueTurn[] };
    if (Array.isArray(audioData.dialogue) && audioData.dialogue.length > 0) {
      const cleanDialogue = sanitizeDialogueTurns(audioData.dialogue);
      try {
        const { buffer: audioBuffer, provider, lang } = await synthesizeSpeech(cleanDialogue);
        if (audioBuffer) {
          const stored = await storage.put({
            buffer: audioBuffer,
            originalName: `podcast_${Date.now()}.mp3`,
            contentType: "audio/mpeg",
            prefix: "audio-dialogues",
          });
          return {
            ...audioData,
            dialogue: cleanDialogue,
            audioUrl: stored.url,
            audioKey: stored.key,
            ttsProvider: provider,
            lang,
          };
        }
      } catch (err) {
        console.warn("[sphera] dialogue synthesis failed, returning dialogue script only:", err);
      }
      return {
        ...audioData,
        dialogue: cleanDialogue,
      };
    }
  }
  return result;
}

/** Run the requested tools over one source text. */
export async function generateAll(text: string, tools: ToolType[], userId?: number): Promise<Record<string, unknown>> {
  const content: Record<string, unknown> = {};
  for (const tool of tools) content[tool] = await processToolContent(text, tool, userId);
  return content;
}

/**
 * Atomically reserve `cost` units of weekly Sphera quota before invoking an LLM.
 * Sends a 429 response and returns `false` when the user has insufficient remaining quota.
 */
export async function reserveQuotaOr429(userId: number, cost: number, res: Response): Promise<boolean> {
  if (cost <= 0) return true;
  const reservation = await reserveGenerationQuota(userId, cost);
  if (reservation.ok) {
    res.locals.remainingQuota = reservation.remaining;
    return true;
  }

  if (reservation.currentCount >= WEEKLY_LIMIT) {
    res.status(429).json({
      success: false,
      error: "weekly_limit_reached",
      message: `Tu as utilisé tes ${WEEKLY_LIMIT} générations Sphera cette semaine. Ça revient lundi prochain !`,
      resetsOn: reservation.resetsOn,
    });
  } else {
    res.status(429).json({
      success: false,
      error: "insufficient_quota",
      message: `Il ne te reste que ${reservation.remaining} génération(s) cette semaine, mais cette action demande ${cost} génération(s).`,
      resetsOn: reservation.resetsOn,
    });
  }
  return false;
}

export const exportPdfRateLimit = rateLimit({
  scope: "sphera-export-pdf",
  limit: 15,
  windowSeconds: 10 * 60,
  key: (req) => String(req.user?.id ?? clientIp(req)),
});

export const guestRateLimit = rateLimit({ scope: "sphera-guest", ...RATE_LIMITS.guestGenerate });

// ── V3: Dedicated Mind Map & Audio Summary endpoints ─────────────────────────

export async function handleSingleToolGeneration(
  req: Request,
  res: Response,
  tool: "mindmap" | "audio",
): Promise<void> {
  const me = currentUser(req);
  const file = req.file;
  const rawResourceId = req.body?.resource_id ?? req.body?.resourceId;
  const rawSphereFileId = req.body?.sphere_file_id ?? req.body?.sphereFileId;
  const resourceId = rawResourceId ? Number(rawResourceId) : undefined;
  const sphereFileId = rawSphereFileId ? Number(rawSphereFileId) : undefined;

  if (!(await reserveQuotaOr429(me.id, 1, res))) return;

  try {
    let text: string;
    let sourceFilename: string;
    let link: { resourceId?: number; sphereFileId?: number } = {};

    if (file) {
      assertSupportedUpload(file.originalname);
      text = await extractText(file.buffer, file.originalname);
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

      link = { resourceId: resource.id };
      sourceFilename = file.originalname;
    } else if (resourceId) {
      const resource = await prisma.resource.findFirst({
        where: {
          id: resourceId,
          AND: [await resourceAccessibleForStudy(me.id)],
        },
        select: { id: true, title: true, fileUrl: true, storageKey: true, fileType: true },
      });
      if (!resource) throw notFound("Ressource introuvable.");
      if (!resource.fileUrl) throw badRequest("Cette ressource n'a pas de fichier associé.");
      text = await extractText(await readStoredFile(resource), resolveExtractableFilename(resource));
      assertUsableText(text);
      link = { resourceId: resource.id };
      sourceFilename = resource.title;
    } else if (sphereFileId) {
      const sphereFile = await prisma.sphereFile.findUnique({
        where: { id: sphereFileId },
        select: { id: true, title: true, fileUrl: true, storageKey: true, fileType: true, sphereId: true },
      });
      if (!sphereFile) throw notFound("Fichier de sphère introuvable.");
      await assertSphereAccess(sphereFile.sphereId, me.id);
      text = await extractText(await readStoredFile(sphereFile), resolveExtractableFilename(sphereFile));
      assertUsableText(text);
      link = { sphereFileId: sphereFile.id };
      sourceFilename = sphereFile.title;
    } else {
      throw badRequest("Fournis un fichier ou un resource_id.");
    }

    const result = await processToolContent(text, tool, me.id);
    const prismaTool = toPrismaTool(tool);

    const session = await prisma.studySession.create({
      data: {
        ownerId: me.id,
        ...link,
        sourceFilename,
        toolTypes: [prismaTool],
        content: { [tool]: result } as Prisma.InputJsonObject,
        extractedText: text,
      },
      include: studySessionInclude,
    });

    void grantFirstGenerationReferralBonus(me.id).catch(() => {});
    void deliverSpheraAlert({
      userId: me.id,
      category: "generationReady",
      title: tool === "audio" ? "Ton podcast audio est prêt 🎧" : "Ta carte mentale est prête 🧠",
      body: `${sourceFilename} est disponible dans ton espace Sphera.`,
      url: `/sessions/${session.id}`,
      tag: `sphera-${tool}-${session.id}`,
      emailFallback: false,
    }).catch(() => {});

    created(res, serializeStudySession(session as SerializableStudySession));
  } catch (err) {
    await refundGenerationQuota(me.id, 1);
    throw err;
  }
}

export const askSchema = z.object({
  question: z.string().trim().min(1, "La question ne peut pas être vide."),
  ephemeral: z.boolean().optional(),
});

export interface QaEntry {
  question: string;
  answer: string;
  created_at: string;
}

export function appendQa(history: unknown, entry: QaEntry): QaEntry[] {
  let list: QaEntry[] = [];
  if (Array.isArray(history)) {
    list = history as QaEntry[];
  } else if (typeof history === "string") {
    try {
      const parsed = JSON.parse(history);
      if (Array.isArray(parsed)) list = parsed;
    } catch {}
  }
  return [...list, entry];
}

export const shareSchema = z.object({ sphere_id: z.coerce.number().int().positive().optional() });
