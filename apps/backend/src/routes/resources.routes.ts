import { parseSlugId } from "../lib/hashids.js";
/**
 * Resources and folders — mounted at /api/resources/. API_CONTRACT §3.5.
 *
 * @status ACTIVE  / <id>/ <id>/download/ <id>/preview/ <id>/save/ <id>/report/
 * @status ACTIVE  <id>/share/ saved/ user/<id>/ folders/ folders/<id>/ folders/<id>/download/
 * @status UNUSED  <id>/view/  sphere/<id>/
 */

import crypto from "node:crypto";
import { Readable } from "node:stream";
import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { ZipArchive } from "archiver";
import { Prisma, type ResourceType, type ResourceVisibility } from "@prisma/client";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { resourceInclude, serializeFolder, serializeResource } from "../serializers/resource.js";
import { ok, created, list, paginate, paginationParams } from "../lib/envelope.js";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors.js";
import { resolveSphereId } from "../lib/sphereLookup.js";
import { currentUser, requireAuth } from "../middleware/auth.js";
import { adjustResourceImpact, applyImpactDelta, applyImpactEvent } from "../services/impact.js";
import { keyFromUrl, storage } from "../services/storage.js";
import { parseJsonField, singleUpload } from "../middleware/upload.js";
import { friendIds, resourcesVisibleTo } from "../lib/visibility.js";
import { httpCache, autoInvalidate } from "../lib/cache.js";

export const resourcesRouter: Router = Router();
resourcesRouter.use(autoInvalidate("resources"));

// No router-level requireAuth. API_CONTRACT §3.5 marks the list "—/U" and detail,
// download and preview "visibility" — all readable anonymously, where anonymous
// resolves to public-only. Mutating routes gate individually.

const MAX_FOLDERS_PER_USER = 10;
const MAX_RESOURCES_PER_FOLDER = 50;
const MAX_FOLDER_DOWNLOAD_BYTES = 1024 * 1024 * 1024; // 1 Go
const DOWNLOAD_TICKET_TTL_MS = 5 * 60 * 1000; // 5 minutes

interface DownloadTicketPayload {
  kind: "resource" | "folder";
  id: number;
  userId: number | null;
  exp: number;
}

function signDownloadTicket(payload: Omit<DownloadTicketPayload, "exp">): string {
  const full: DownloadTicketPayload = {
    ...payload,
    exp: Date.now() + DOWNLOAD_TICKET_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString("base64url");
  const sig = crypto.createHmac("sha256", env.secretKey).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyDownloadTicket(token: string): DownloadTicketPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto.createHmac("sha256", env.secretKey).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as DownloadTicketPayload;
    if (!parsed || typeof parsed.id !== "number" || typeof parsed.exp !== "number") return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

const VISIBILITIES = ["public", "university", "friends"] as const;

/**
 * Maps any accepted type string (legacy DB value or new frontend canonical key)
 * to a valid Prisma ResourceType enum value.
 *
 * The frontend sends canonical keys like "course_notes", "td_tp", "exams", etc.
 * Legacy DB values like "cours", "notes" are also accepted for backwards-compat.
 * Anything unrecognised falls back to OTHER.
 */
function normaliseResourceType(raw: string | undefined): ResourceType {
  const v = (raw ?? "other").toLowerCase().trim();
  if (v === "course_notes" || v === "notes" || v === "resumes" || v === "cours" || v === "resume" || v === "summary") return "COURSE_NOTES";
  if (v === "td_tp" || v === "exercises" || v === "exercices" || v === "td" || v === "tp") return "TD_TP";
  if (v === "exams" || v === "exam_papers" || v === "annales" || v === "annale" || v === "exam") return "EXAMS";
  if (v === "project" || v === "projects" || v === "presentations" || v === "slides" || v === "projet") return "PROJECT";
  if (v === "book" || v === "books" || v === "livre") return "BOOK";
  if (v === "other") return "OTHER";

  const map: Record<string, ResourceType> = {
    course_notes: "COURSE_NOTES",
    cours: "COURSE_NOTES",
    notes: "COURSE_NOTES",
    resumes: "COURSE_NOTES",
    td_tp: "TD_TP",
    exercises: "TD_TP",
    exam_papers: "EXAMS",
    exams: "EXAMS",
    annales: "EXAMS",
    project: "PROJECT",
    projects: "PROJECT",
    presentations: "PROJECT",
    book: "BOOK",
    books: "BOOK",
    other: "OTHER",
  };
  return map[v] ?? "OTHER";
}

/** Django accepted `private` as a synonym for `friends`; preserved on write. */
function normaliseVisibility(value: string | undefined): ResourceVisibility {
  const v = (value ?? "public").toLowerCase();
  if (v === "private") return "FRIENDS";
  if (!VISIBILITIES.includes(v as (typeof VISIBILITIES)[number])) return "PUBLIC";
  return v.toUpperCase() as ResourceVisibility;
}

/**
 * Visibility rules live in lib/visibility.ts so the search endpoint applies the
 * identical predicate — see the note there on why a second copy is a leak waiting
 * to happen.
 */
const visibleToUser = resourcesVisibleTo;

async function loadVisibleResource(idOrReq: number | Request, viewerId: number | null) {
  const id = typeof idOrReq === "number" ? idOrReq : await resourceIdOf(idOrReq);
  const resource = await prisma.resource.findFirst({
    where: { AND: [{ id }, await visibleToUser(viewerId)] },
    include: resourceInclude,
  });
  if (!resource) throw notFound("Resource not found.");
  return resource;
}

async function savedIds(resourceIds: number[], userId: number): Promise<Set<number>> {
  if (resourceIds.length === 0) return new Set();
  const rows = await prisma.resourceSave.findMany({
    where: { resourceId: { in: resourceIds }, userId },
    select: { resourceId: true },
  });
  return new Set(rows.map((r) => r.resourceId));
}

async function userResourceRatings(resourceIds: number[], userId: number): Promise<Map<number, number>> {
  if (resourceIds.length === 0) return new Map();
  const rows = await prisma.resourceImpactRating.findMany({
    where: { resourceId: { in: resourceIds }, userId },
    select: { resourceId: true, value: true },
  });
  return new Map(rows.map((r) => [r.resourceId, r.value]));
}

async function resourceIdOf(req: Request): Promise<number> {
  const raw = String(req.params.id ?? "").trim();
  if (!raw) throw notFound("Resource not found.");

  const parsed = parseSlugId(raw);
  if (parsed && Number.isInteger(parsed) && parsed > 0) return parsed;

  const cleaned = raw.replace(/-/g, " ");
  const resource = await prisma.resource.findFirst({
    where: {
      OR: [
        { title: { equals: cleaned, mode: "insensitive" } },
        { title: { contains: cleaned, mode: "insensitive" } },
      ],
    },
    select: { id: true },
  });

  if (resource) return resource.id;
  throw notFound("Resource not found.");
}

// ── Folders (before /:id/ so `folders` is not read as an id) ────────────────

const folderCreateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().max(300).default(""),
  visibility: z.enum(VISIBILITIES).default("public"),
});

resourcesRouter.get("/folders/", requireAuth, httpCache({ namespace: "resources", ttlSeconds: 60 }), async (req, res) => {
  const me = currentUser(req);
  const folders = await prisma.resourceFolder.findMany({
    where: { ownerId: me.id },
    include: { _count: { select: { resources: true, items: true } } },
    orderBy: { name: "asc" },
  });
  list(res, folders.map((f) => serializeFolder(f, me.id)));
});

resourcesRouter.post("/folders/", requireAuth, async (req, res) => {
  const me = currentUser(req);
  const input = folderCreateSchema.parse(req.body ?? {});

  const count = await prisma.resourceFolder.count({ where: { ownerId: me.id } });
  if (count >= MAX_FOLDERS_PER_USER) {
    throw badRequest(`You have reached the limit of ${MAX_FOLDERS_PER_USER} folders.`);
  }

  const duplicate = await prisma.resourceFolder.findFirst({
    where: { ownerId: me.id, name: { equals: input.name, mode: "insensitive" } },
  });
  if (duplicate) throw conflict("A folder with this name already exists.", { name: ["Already used."] });

  const folder = await prisma.resourceFolder.create({
    data: {
      ownerId: me.id,
      name: input.name,
      description: input.description,
      visibility: normaliseVisibility(input.visibility),
    },
    include: { _count: { select: { resources: true, items: true } } },
  });
  created(res, serializeFolder(folder, me.id));
});

/** Folder access mirrors resource visibility, keyed on the owner. */
async function canAccessFolder(folder: { ownerId: number; visibility: ResourceVisibility }, viewerId: number): Promise<boolean> {
  if (folder.visibility === "PUBLIC" || folder.ownerId === viewerId) return true;

  if (folder.visibility === "UNIVERSITY") {
    const [viewer, owner] = await Promise.all([
      prisma.user.findUnique({ where: { id: viewerId }, select: { university: true } }),
      prisma.user.findUnique({ where: { id: folder.ownerId }, select: { university: true } }),
    ]);
    return Boolean(viewer?.university && viewer.university === owner?.university);
  }

  return (await friendIds(viewerId)).includes(folder.ownerId);
}

function folderIdOf(req: Request): number {
  const id = Number(req.params.folderId);
  if (!Number.isInteger(id) || id <= 0) throw notFound("Folder not found.");
  return id;
}

resourcesRouter.get("/folders/:folderId/", requireAuth, async (req, res) => {
  const me = currentUser(req);
  const folder = await prisma.resourceFolder.findUnique({
    where: { id: folderIdOf(req) },
    include: { _count: { select: { resources: true, items: true } } },
  });
  if (!folder) throw notFound("Folder not found.");
  if (!(await canAccessFolder(folder, me.id))) throw notFound("Folder not found.");

  // Fetch both reference items (any visible resource) and legacy folderId resources
  const [items, legacyResources] = await Promise.all([
    prisma.resourceFolderItem.findMany({
      where: { folderId: folder.id },
      include: { resource: { include: resourceInclude } },
      orderBy: { addedAt: "desc" },
    }),
    prisma.resource.findMany({
      where: { folderId: folder.id },
      include: resourceInclude,
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const resourcesMap = new Map<number, any>();
  for (const r of legacyResources) resourcesMap.set(r.id, r);
  for (const it of items) resourcesMap.set(it.resource.id, it.resource);

  const resources = Array.from(resourcesMap.values());
  const resourceIds = resources.map((r) => r.id);
  const [saved, ratings] = await Promise.all([
    savedIds(resourceIds, me.id),
    userResourceRatings(resourceIds, me.id),
  ]);
  const totalBytes = resources.reduce((acc, r) => acc + (r.fileSize || 0), 0);

  ok(res, {
    ...serializeFolder(folder, me.id),
    total_size: totalBytes,
    resource_count: resources.length,
    resources: resources.map((r) =>
      serializeResource(r, { viewerId: me.id, isSaved: saved.has(r.id), userImpactRating: ratings.get(r.id) ?? null }),
    ),
  });
});

/** Add a resource (mine or another user's visible resource) to a folder. */
resourcesRouter.post("/folders/:folderId/items/", requireAuth, async (req, res) => {
  const me = currentUser(req);
  const folder = await prisma.resourceFolder.findFirst({
    where: { id: folderIdOf(req), ownerId: me.id },
  });
  if (!folder) throw notFound("Folder not found or not owned by you.");

  const schema = z.object({
    resource_id: z.coerce.number().int().positive(),
  });
  const { resource_id } = schema.parse(req.body);

  // Must be visible to viewer
  const resource = await loadVisibleResource(resource_id, me.id);

  const currentCount = await prisma.resourceFolderItem.count({ where: { folderId: folder.id } });
  if (currentCount >= MAX_RESOURCES_PER_FOLDER) {
    throw badRequest(`Ce dossier a atteint la limite de ${MAX_RESOURCES_PER_FOLDER} ressources.`);
  }

  const item = await prisma.resourceFolderItem.upsert({
    where: {
      folderId_resourceId: {
        folderId: folder.id,
        resourceId: resource.id,
      },
    },
    create: {
      folderId: folder.id,
      resourceId: resource.id,
    },
    update: {},
  });

  ok(res, { success: true, item_id: item.id, folder_id: folder.id, resource_id: resource.id }, "Ressource ajoutée au dossier.");
});

/** Remove a resource reference from a folder without deleting the resource file. */
resourcesRouter.delete("/folders/:folderId/items/:resourceId/", requireAuth, async (req, res) => {
  const me = currentUser(req);
  const folder = await prisma.resourceFolder.findFirst({
    where: { id: folderIdOf(req), ownerId: me.id },
  });
  if (!folder) throw notFound("Folder not found or not owned by you.");

  const resourceId = Number(req.params.resourceId);
  if (!Number.isInteger(resourceId) || resourceId <= 0) throw notFound("Resource not found.");

  await prisma.resourceFolderItem.deleteMany({
    where: { folderId: folder.id, resourceId },
  });

  await prisma.resource.updateMany({
    where: { id: resourceId, folderId: folder.id },
    data: { folderId: null },
  });

  ok(res, { success: true, message: "Ressource retirée du dossier." });
});

/** Query which of the user's folders contain this resource. */
resourcesRouter.get("/user/resource-folders/:resourceId/", requireAuth, async (req, res) => {
  const me = currentUser(req);
  const resourceId = Number(req.params.resourceId);
  if (!Number.isInteger(resourceId) || resourceId <= 0) throw notFound("Resource not found.");

  const [items, directResources] = await Promise.all([
    prisma.resourceFolderItem.findMany({
      where: { resourceId, folder: { ownerId: me.id } },
      select: { folderId: true },
    }),
    prisma.resource.findMany({
      where: { id: resourceId, folder: { ownerId: me.id } },
      select: { folderId: true },
    }),
  ]);

  const folderIds = new Set<number>();
  for (const it of items) folderIds.add(it.folderId);
  for (const r of directResources) if (r.folderId) folderIds.add(r.folderId);

  ok(res, Array.from(folderIds));
});

async function updateFolder(req: Request, res: import("express").Response) {
  const me = currentUser(req);
  const folder = await prisma.resourceFolder.findFirst({
    where: { id: folderIdOf(req), ownerId: me.id },
  });
  if (!folder) throw notFound("Folder not found.");

  const input = folderCreateSchema.partial().parse(req.body ?? {});

  if (input.name && input.name.toLowerCase() !== folder.name.toLowerCase()) {
    const duplicate = await prisma.resourceFolder.findFirst({
      where: { ownerId: me.id, name: { equals: input.name, mode: "insensitive" }, NOT: { id: folder.id } },
    });
    if (duplicate) throw conflict("A folder with this name already exists.", { name: ["Already used."] });
  }

  const updated = await prisma.resourceFolder.update({
    where: { id: folder.id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.visibility !== undefined ? { visibility: normaliseVisibility(input.visibility) } : {}),
    },
    include: { _count: { select: { resources: true, items: true } } },
  });
  ok(res, serializeFolder(updated, me.id));
}

resourcesRouter.put("/folders/:folderId/", requireAuth, updateFolder);
resourcesRouter.patch("/folders/:folderId/", requireAuth, updateFolder);

resourcesRouter.delete("/folders/:folderId/", requireAuth, async (req, res) => {
  const me = currentUser(req);
  const folder = await prisma.resourceFolder.findFirst({
    where: { id: folderIdOf(req), ownerId: me.id },
  });
  if (!folder) throw notFound("Folder not found.");

  // Resources survive and lose their folder reference (schema onDelete: SetNull/Cascade on items).
  await prisma.resourceFolder.delete({ where: { id: folder.id } });
  ok(res, null, "Folder deleted.");
});

/** Issue a short-lived signed download URL for native browser folder ZIP download. */
resourcesRouter.post("/folders/:folderId/download-ticket/", requireAuth, async (req, res) => {
  const me = currentUser(req);
  const folder = await prisma.resourceFolder.findUnique({ where: { id: folderIdOf(req) } });
  if (!folder) throw notFound("Folder not found.");
  if (!(await canAccessFolder(folder, me.id))) throw forbidden("You do not have access to this folder.");

  const [items, legacyResources] = await Promise.all([
    prisma.resourceFolderItem.findMany({
      where: { folderId: folder.id },
      include: { resource: { select: { id: true, fileSize: true } } },
    }),
    prisma.resource.findMany({
      where: { folderId: folder.id },
      select: { id: true, fileSize: true },
    }),
  ]);

  const seen = new Map<number, number>();
  for (const r of legacyResources) seen.set(r.id, r.fileSize || 0);
  for (const it of items) seen.set(it.resource.id, it.resource.fileSize || 0);
  if (seen.size === 0) throw badRequest("This folder is empty.");

  const totalBytes = Array.from(seen.values()).reduce((acc, s) => acc + s, 0);
  if (totalBytes > MAX_FOLDER_DOWNLOAD_BYTES) {
    throw badRequest(
      `Le dossier dépasse la limite autorisée de 1 Go pour le téléchargement (${(totalBytes / (1024 * 1024 * 1024)).toFixed(2)} Go).`,
    );
  }

  const ticket = signDownloadTicket({ kind: "folder", id: folder.id, userId: me.id });
  const { utf8Name } = buildDownloadFilename(folder.name, `${folder.name}.zip`, "application/zip");
  ok(res, {
    download_url: `/api/resources/folders/${folder.id}/download/?ticket=${encodeURIComponent(ticket)}`,
    filename: utf8Name,
    file_size: totalBytes,
  });
});

/** Download all resources in folder as a streamed ZIP file (up to 1 GB). */
resourcesRouter.get("/folders/:folderId/download/", async (req, res) => {
  req.setTimeout(0);
  res.setTimeout(0);

  const folderId = folderIdOf(req);
  let viewerId = req.user?.id ?? null;

  const ticketParam = typeof req.query.ticket === "string" ? req.query.ticket : "";
  if (ticketParam) {
    const verified = verifyDownloadTicket(ticketParam);
    if (!verified || verified.kind !== "folder" || verified.id !== folderId) {
      throw forbidden("Lien de téléchargement invalide ou expiré.");
    }
    viewerId = verified.userId;
  }

  if (viewerId === null) {
    throw forbidden("Authentication required to download this folder.");
  }

  const folder = await prisma.resourceFolder.findUnique({ where: { id: folderId } });
  if (!folder) throw notFound("Folder not found.");
  if (!(await canAccessFolder(folder, viewerId))) throw forbidden("You do not have access to this folder.");

  const [items, legacyResources] = await Promise.all([
    prisma.resourceFolderItem.findMany({
      where: { folderId: folder.id },
      include: { resource: true },
    }),
    prisma.resource.findMany({
      where: { folderId: folder.id },
    }),
  ]);

  const resourcesMap = new Map<number, any>();
  for (const r of legacyResources) resourcesMap.set(r.id, r);
  for (const it of items) resourcesMap.set(it.resource.id, it.resource);

  const allResources = Array.from(resourcesMap.values());
  if (allResources.length === 0) throw badRequest("This folder is empty.");

  // Filter to only resources still visible to viewer
  const visiblePredicate = await visibleToUser(viewerId);
  const visibleRows = await prisma.resource.findMany({
    where: { id: { in: allResources.map((r) => r.id) }, AND: visiblePredicate },
    select: { id: true },
  });
  const visibleIds = new Set(visibleRows.map((r) => r.id));

  const accessibleResources = allResources.filter((r) => visibleIds.has(r.id));
  if (accessibleResources.length === 0) throw forbidden("No accessible resources found in this folder.");

  // Cap cumulative size at 1 GB
  const totalBytes = accessibleResources.reduce((acc, r) => acc + (r.fileSize || 0), 0);
  if (totalBytes > MAX_FOLDER_DOWNLOAD_BYTES) {
    throw badRequest(
      `Le dossier dépasse la limite autorisée de 1 Go pour le téléchargement (${(totalBytes / (1024 * 1024 * 1024)).toFixed(2)} Go).`
    );
  }

  const { contentDisposition: folderDisposition } = buildDownloadFilename(
    folder.name,
    `${folder.name}.zip`,
    "application/zip",
  );
  res.setHeader("Content-Type", "application/zip");
  res.setHeader("Content-Disposition", folderDisposition);
  res.setHeader("Cache-Control", "private, no-store");

  const archive = new ZipArchive({ zlib: { level: 5 } });
  archive.on("error", (err: Error) => {
    console.error("[resources] zip stream failed", err);
    res.destroy();
  });
  res.on("close", () => {
    if (!res.writableEnded) {
      archive.abort();
    }
  });
  archive.pipe(res);

  // Deduplicate filenames and stream each file directly without buffering whole objects in RAM.
  const used = new Map<string, number>();
  for (const resource of accessibleResources) {
    const key = resource.storageKey ?? keyFromUrl(resource.fileUrl);
    let fileStream: Readable | null = null;
    if (key) {
      try {
        const streamed = await storage.getStream(key);
        fileStream = streamed.stream;
      } catch {
        fileStream = null;
      }
    }
    if (!fileStream && resource.fileUrl && (resource.fileUrl.startsWith("http://") || resource.fileUrl.startsWith("https://"))) {
      try {
        const resp = await fetch(resource.fileUrl);
        if (resp.ok && resp.body) {
          fileStream = Readable.fromWeb(resp.body as any);
        }
      } catch {
        fileStream = null;
      }
    }
    if (!fileStream) {
      console.warn(`[resources] skipping unreadable object for resource ${resource.id}`);
      continue;
    }

    try {
      const ext = extractSafeExtension(resource.fileUrl, resource.fileType);
      let baseName = resource.title.replace(/[/\\:*?"<>|\r\n]+/g, "_").trim() || `resource_${resource.id}`;
      if (ext && baseName.toLowerCase().endsWith(`.${ext}`)) {
        baseName = baseName.slice(0, -(ext.length + 1));
      }
      const seen = used.get(baseName.toLowerCase());
      if (seen !== undefined) {
        used.set(baseName.toLowerCase(), seen + 1);
        baseName = `${baseName}_${seen + 1}`;
      } else {
        used.set(baseName.toLowerCase(), 0);
      }

      const name = ext ? `${baseName}.${ext}` : baseName;
      archive.append(fileStream, { name });
    } catch (error) {
      fileStream.destroy();
      console.warn(`[resources] skipping unreadable object for resource ${resource.id}`, error);
    }
  }

  await archive.finalize();
});

// ── Filtered listings ───────────────────────────────────────────────────────

resourcesRouter.get("/saved/", requireAuth, httpCache({ namespace: "resources", ttlSeconds: 60 }), async (req, res) => {
  const me = currentUser(req);
  const { page, pageSize, skip } = paginationParams(req.query as Record<string, unknown>);

  const [total, saves] = await Promise.all([
    prisma.resourceSave.count({ where: { userId: me.id } }),
    prisma.resourceSave.findMany({
      where: { userId: me.id },
      include: { resource: { include: resourceInclude } },
      skip,
      take: pageSize,
      orderBy: { savedAt: "desc" },
    }),
  ]);

  const ratings = await userResourceRatings(saves.map((s) => s.resource.id), me.id);

  list(
    res,
    saves.map((s) =>
      serializeResource(s.resource, {
        viewerId: me.id,
        isSaved: true,
        userImpactRating: ratings.get(s.resource.id) ?? null,
      }),
    ),
    paginate(total, page, pageSize),
  );
});

resourcesRouter.get("/user/:userId/", requireAuth, async (req, res) => {
  const me = currentUser(req);
  const userId = Number(req.params.userId);
  if (!Number.isInteger(userId) || userId <= 0) throw notFound("User not found.");
  const { page, pageSize, skip } = paginationParams(req.query as Record<string, unknown>);

  const where: Prisma.ResourceWhereInput = {
    AND: [{ authorId: userId }, await visibleToUser(me.id)],
  };
  const [total, resources] = await Promise.all([
    prisma.resource.count({ where }),
    prisma.resource.findMany({ where, include: resourceInclude, skip, take: pageSize, orderBy: { createdAt: "desc" } }),
  ]);
  const resourceIds = resources.map((r) => r.id);
  const [saved, ratings] = await Promise.all([
    savedIds(resourceIds, me.id),
    userResourceRatings(resourceIds, me.id),
  ]);

  list(
    res,
    resources.map((r) =>
      serializeResource(r, {
        viewerId: me.id,
        isSaved: saved.has(r.id),
        userImpactRating: ratings.get(r.id) ?? null,
      }),
    ),
    paginate(total, page, pageSize),
  );
});

resourcesRouter.get("/sphere/:sphereId/", requireAuth, async (req, res) => {
  const me = currentUser(req);
  const sphereId = await resolveSphereId(req.params.sphereId);

  const membership = await prisma.sphereMember.findFirst({
    where: { sphereId, userId: me.id, status: "ACTIVE" },
  });
  if (!membership) throw forbidden("You must be a member of this sphere.");

  // [CHANGE] Returns SphereFile, not Resource. Django filtered Resource by a
  // `sphere` column that never existed, so this route always 500'd.
  const files = await prisma.sphereFile.findMany({
    where: { sphereId },
    include: { uploadedBy: { select: { id: true, username: true, firstName: true, lastName: true, avatar: true } } },
    orderBy: { createdAt: "desc" },
  });

  list(
    res,
    files.map((f) => ({
      id: f.id,
      title: f.title,
      file_url: f.fileUrl,
      file_size: f.fileSize,
      file_type: f.fileType,
      uploaded_by: {
        id: f.uploadedBy.id,
        name: `${f.uploadedBy.firstName} ${f.uploadedBy.lastName}`.trim() || f.uploadedBy.username,
        avatar: f.uploadedBy.avatar,
      },
      created_at: f.createdAt.toISOString(),
    })),
  );
});

// ── List / create ───────────────────────────────────────────────────────────

resourcesRouter.get("/", httpCache({ namespace: "resources", ttlSeconds: 60 }), async (req, res) => {
  const viewerId = req.user?.id ?? null;
  const { page, pageSize, skip } = paginationParams(req.query as Record<string, unknown>);
  const search = String(req.query.search ?? "").trim();
  const rawType = req.query.type ? String(req.query.type).trim() : null;

  const where: Prisma.ResourceWhereInput = {
    AND: [
      await visibleToUser(viewerId),
      ...(rawType && rawType !== "all" ? [{ type: normaliseResourceType(rawType) }] : []),
      ...(search
        ? [{ OR: [{ title: { contains: search, mode: "insensitive" as const } }, { description: { contains: search, mode: "insensitive" as const } }] }]
        : []),
    ],
  };

  const [total, resources] = await Promise.all([
    prisma.resource.count({ where }),
    prisma.resource.findMany({ where, include: resourceInclude, skip, take: pageSize, orderBy: { createdAt: "desc" } }),
  ]);
  const resourceIds = resources.map((r) => r.id);
  const [saved, ratings] =
    viewerId !== null
      ? await Promise.all([savedIds(resourceIds, viewerId), userResourceRatings(resourceIds, viewerId)])
      : [new Set<number>(), new Map<number, number>()];

  list(
    res,
    resources.map((r) =>
      serializeResource(r, {
        viewerId,
        isSaved: saved.has(r.id),
        userImpactRating: ratings.get(r.id) ?? null,
      }),
    ),
    paginate(total, page, pageSize),
  );
});

resourcesRouter.post("/", requireAuth, singleUpload("file", "resource"), async (req, res) => {
  const me = currentUser(req);
  const file = req.file;
  if (!file) throw badRequest("A file is required.", { file: ["This field is required."] });

  const body = req.body as Record<string, string>;
  const title = (body.title ?? file.originalname).trim();
  if (!title) throw badRequest("A title is required.", { title: ["This field is required."] });

  const rawType = (body.type ?? "other").toLowerCase();
  const type = normaliseResourceType(rawType);

  const folderId = body.folder_id ? Number(body.folder_id) : null;
  if (folderId) {
    const folder = await prisma.resourceFolder.findFirst({ where: { id: folderId, ownerId: me.id } });
    if (!folder) throw badRequest("Folder not found or not owned by you.", { folder_id: ["Invalid folder."] });

    const count = await prisma.resource.count({ where: { folderId } });
    if (count >= MAX_RESOURCES_PER_FOLDER) {
      throw badRequest(`This folder has reached the limit of ${MAX_RESOURCES_PER_FOLDER} files.`, {
        folder_id: ["Folder is full."],
      });
    }
  }

  const stored = await storage.put({
    buffer: file.buffer,
    originalName: file.originalname,
    contentType: file.mimetype,
    prefix: "resources",
  });

  const resource = await prisma.resource.create({
    data: {
      title,
      description: body.description ?? "",
      authorId: me.id,
      fileUrl: stored.url,
      storageKey: stored.key,
      fileSize: stored.size,
      fileType: stored.contentType,
      subject: body.subject || "other",
      type,
      visibility: normaliseVisibility(body.visibility),
      audience: body.audience ?? "",
      tags: parseJsonField<string[]>(body.tags, []),
      folderId,
    },
    include: resourceInclude,
  });

  // Resource upload is the one event still worth +5 — IMPACT_POLICY.md.
  await applyImpactEvent(me.id, "RESOURCE_UPLOADED");

  created(res, serializeResource(resource, { viewerId: me.id }));
});

// ── Detail ──────────────────────────────────────────────────────────────────

resourcesRouter.get("/:id/", httpCache({ namespace: "resources", ttlSeconds: 60 }), async (req, res) => {
  const viewerId = req.user?.id ?? null;
  const resource = await loadVisibleResource(req, viewerId);

  // A first view by a signed-in non-author increments the counter once. Views are
  // keyed on a user, so anonymous reads are not counted.
  if (viewerId !== null && resource.authorId !== viewerId) {
    const view = await prisma.resourceView.findUnique({
      where: { resourceId_userId: { resourceId: resource.id, userId: viewerId } },
    });
    if (!view) {
      try {
        await prisma.$transaction([
          prisma.resourceView.create({ data: { resourceId: resource.id, userId: viewerId } }),
          prisma.resource.update({ where: { id: resource.id }, data: { viewsCount: { increment: 1 } } }),
        ]);
        resource.viewsCount += 1;
      } catch (error: any) {
        if (error?.code !== "P2002") throw error;
      }
    }
  }

  const [saved, ratings] =
    viewerId !== null
      ? await Promise.all([savedIds([resource.id], viewerId), userResourceRatings([resource.id], viewerId)])
      : [new Set<number>(), new Map<number, number>()];
  ok(
    res,
    serializeResource(resource, {
      viewerId,
      isSaved: saved.has(resource.id),
      userImpactRating: ratings.get(resource.id) ?? null,
    }),
  );
});

const updateSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().optional(),
  subject: z.string().max(100).optional(),
  type: z.string().optional(),
  visibility: z.enum([...VISIBILITIES, "private"]).optional(),
  audience: z.string().max(200).optional(),
  tags: z.array(z.string()).optional(),
  folder_id: z.number().int().positive().nullable().optional(),
});

async function updateResource(req: Request, res: import("express").Response) {
  const me = currentUser(req);
  const resource = await loadVisibleResource(req, me.id);
  if (resource.authorId !== me.id) throw forbidden("You can only edit your own resources.");

  const input = updateSchema.parse(req.body ?? {});

  if (input.folder_id) {
    const folder = await prisma.resourceFolder.findFirst({ where: { id: input.folder_id, ownerId: me.id } });
    if (!folder) throw badRequest("Folder not found or not owned by you.", { folder_id: ["Invalid folder."] });
    if (resource.folderId !== input.folder_id) {
      const count = await prisma.resource.count({ where: { folderId: input.folder_id } });
      if (count >= MAX_RESOURCES_PER_FOLDER) {
        throw badRequest(`This folder has reached the limit of ${MAX_RESOURCES_PER_FOLDER} files.`);
      }
    }
  }

  const updated = await prisma.resource.update({
    where: { id: resource.id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.subject !== undefined ? { subject: input.subject } : {}),
      ...(input.type !== undefined ? { type: normaliseResourceType(input.type) } : {}),
      ...(input.visibility !== undefined ? { visibility: normaliseVisibility(input.visibility) } : {}),
      ...(input.audience !== undefined ? { audience: input.audience } : {}),
      ...(input.tags !== undefined ? { tags: input.tags } : {}),
      ...(input.folder_id !== undefined ? { folderId: input.folder_id } : {}),
    },
    include: resourceInclude,
  });
  ok(res, serializeResource(updated, { viewerId: me.id }));
}

resourcesRouter.put("/:id/", requireAuth, updateResource);
resourcesRouter.patch("/:id/", requireAuth, updateResource);

resourcesRouter.delete("/:id/", requireAuth, async (req, res) => {
  const me = currentUser(req);
  const resource = await loadVisibleResource(req, me.id);
  if (resource.authorId !== me.id) throw forbidden("You can only delete your own resources.");

  await prisma.resource.delete({ where: { id: resource.id } });

  // Best-effort: a stranded object is preferable to failing the delete the user asked for.
  const key = resource.storageKey ?? keyFromUrl(resource.fileUrl);
  if (key) await storage.delete(key).catch((e) => console.warn("[resources] object delete failed", e));

  res.status(204).send();
});

const MIME_TO_EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "application/epub+zip": "epub",
  "application/x-mobipocket-ebook": "mobi",
  "application/vnd.amazon.ebook": "azw",
  "application/vnd.amazon.mobi8-ebook": "azw3",
  "image/vnd.djvu": "djvu",
  "image/x-djvu": "djvu",
  "application/x-fictionbook+xml": "fb2",
  "application/vnd.comicbook+zip": "cbz",
  "application/x-cbz": "cbz",
  "application/vnd.comicbook-rar": "cbr",
  "application/x-cbr": "cbr",
  "application/rtf": "rtf",
  "text/rtf": "rtf",
  "application/x-tex": "tex",
  "text/x-tex": "tex",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.oasis.opendocument.text": "odt",
  "application/vnd.oasis.opendocument.spreadsheet": "ods",
  "application/vnd.oasis.opendocument.presentation": "odp",
  "application/vnd.ms-powerpoint": "ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/zip": "zip",
  "application/x-zip-compressed": "zip",
  "application/x-rar-compressed": "rar",
  "application/vnd.rar": "rar",
  "application/x-7z-compressed": "7z",
  "text/plain": "txt",
  "text/csv": "csv",
  "text/markdown": "md",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
};

function extractSafeExtension(fileUrl?: string | null, fileType?: string | null): string {
  if (fileUrl) {
    try {
      const pathname = fileUrl.startsWith("http") ? new URL(fileUrl).pathname : fileUrl.split("?")[0];
      const lastSegment = pathname.split("/").pop() ?? "";
      const dotIdx = lastSegment.lastIndexOf(".");
      if (dotIdx > 0 && dotIdx < lastSegment.length - 1) {
        const candidate = lastSegment.slice(dotIdx + 1).toLowerCase();
        if (/^[a-z0-9]{1,10}$/.test(candidate)) {
          return candidate;
        }
      }
    } catch {
      // Ignore malformed URLs and fall back to MIME type
    }
  }

  const normalizedMime = (fileType ?? "").split(";")[0].trim().toLowerCase();
  return MIME_TO_EXT[normalizedMime] ?? "";
}

function buildDownloadFilename(title: string, fileUrl?: string | null, fileType?: string | null): {
  utf8Name: string;
  asciiFallback: string;
  contentDisposition: string;
} {
  const ext = extractSafeExtension(fileUrl, fileType);
  const cleanUtf8Base = (title || "resource")
    .replace(/[/\\:*?"<>|\r\n]+/g, "_")
    .replace(/\s+/g, " ")
    .trim() || "resource";

  const hasExt = ext && cleanUtf8Base.toLowerCase().endsWith(`.${ext}`);
  const utf8Name = ext && !hasExt ? `${cleanUtf8Base}.${ext}` : cleanUtf8Base;

  const asciiFallback = utf8Name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w.-]+/g, "_")
    .replace(/^_+|_+$/g, "") || `resource${ext ? `.${ext}` : ""}`;

  return {
    utf8Name,
    asciiFallback,
    contentDisposition: `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(utf8Name)}`,
  };
}

// ── Interactions ────────────────────────────────────────────────────────────

function parseByteRange(rangeHeader?: string): { start: number; end?: number } | undefined {
  if (!rangeHeader) return undefined;
  const match = rangeHeader.trim().match(/^bytes=(\d+)-(\d*)$/i);
  if (!match) return undefined;
  const start = Number(match[1]);
  const end = match[2] ? Number(match[2]) : undefined;
  if (!Number.isFinite(start) || start < 0) return undefined;
  if (end !== undefined && (!Number.isFinite(end) || end < start)) return undefined;
  return { start, end };
}

async function streamResourceDownload(
  resource: Awaited<ReturnType<typeof loadVisibleResource>>,
  req: Request,
  res: Response,
  allowJsonFallback: boolean,
): Promise<void> {
  req.setTimeout(0);
  res.setTimeout(0);

  const { utf8Name, contentDisposition } = buildDownloadFilename(
    resource.title,
    resource.fileUrl,
    resource.fileType,
  );

  const range = parseByteRange(typeof req.headers.range === "string" ? req.headers.range : undefined);
  const key = resource.storageKey ?? keyFromUrl(resource.fileUrl);
  let stream: Readable | null = null;
  let contentLength: number | undefined = !range && resource.fileSize > 0 ? resource.fileSize : undefined;
  let contentRange: string | undefined;
  let acceptRanges = false;
  let contentType = resource.fileType || "application/octet-stream";

  if (key) {
    try {
      const streamed = await storage.getStream(key, range);
      stream = streamed.stream;
      if (typeof streamed.contentLength === "number" && streamed.contentLength >= 0) {
        contentLength = streamed.contentLength;
      }
      if (streamed.contentRange) {
        contentRange = streamed.contentRange;
      }
      if (streamed.acceptRanges) {
        acceptRanges = true;
      }
      if (streamed.contentType) {
        contentType = streamed.contentType;
      }
    } catch (err: any) {
      if (err?.code === "RANGE_NOT_SATISFIABLE" || err?.$metadata?.httpStatusCode === 416) {
        const total = err?.totalSize ?? resource.fileSize;
        if (total > 0) {
          res.setHeader("Content-Range", `bytes */${total}`);
        }
        res.status(416).end();
        return;
      }
      stream = null;
    }
  }

  if (!stream && resource.fileUrl && (resource.fileUrl.startsWith("http://") || resource.fileUrl.startsWith("https://"))) {
    try {
      const upstreamHeaders: Record<string, string> = {};
      if (range) {
        upstreamHeaders.Range = `bytes=${range.start}-${range.end ?? ""}`;
      }
      const resp = await fetch(resource.fileUrl, { headers: upstreamHeaders });
      if (resp.status === 416) {
        const cr = resp.headers.get("content-range");
        if (cr) res.setHeader("Content-Range", cr);
        res.status(416).end();
        return;
      }
      if ((resp.ok || resp.status === 206) && resp.body) {
        stream = Readable.fromWeb(resp.body as any);
        const headerLen = Number(resp.headers.get("content-length") || 0);
        if (Number.isFinite(headerLen) && headerLen > 0) {
          contentLength = headerLen;
        }
        const upstreamRange = resp.headers.get("content-range");
        if (upstreamRange) {
          contentRange = upstreamRange;
        }
        if ((resp.headers.get("accept-ranges") || "").toLowerCase().includes("bytes") || resp.status === 206) {
          acceptRanges = true;
        }
        const headerType = resp.headers.get("content-type");
        if (headerType) contentType = headerType;
      }
    } catch {
      stream = null;
    }
  }

  if (!stream) {
    if (resource.fileUrl && (resource.fileUrl.startsWith("http://") || resource.fileUrl.startsWith("https://"))) {
      if (!range || range.start === 0) {
        await prisma.resource.update({ where: { id: resource.id }, data: { downloadsCount: { increment: 1 } } });
      }
      if (allowJsonFallback) {
        ok(res, { download_url: resource.fileUrl, filename: utf8Name, file_size: resource.fileSize });
      } else {
        res.redirect(302, resource.fileUrl);
      }
      return;
    }
    throw notFound("File not found or corrupted.");
  }

  if (!range || range.start === 0) {
    await prisma.resource.update({ where: { id: resource.id }, data: { downloadsCount: { increment: 1 } } });
  }

  const isPartial = Boolean(range && contentRange);
  res.status(isPartial ? 206 : 200);
  res.setHeader("Content-Type", contentType);
  res.setHeader("Content-Disposition", contentDisposition);
  res.setHeader("Cache-Control", "private, no-store");
  if (acceptRanges || isPartial) {
    res.setHeader("Accept-Ranges", "bytes");
  }
  if (isPartial && contentRange) {
    res.setHeader("Content-Range", contentRange);
  }
  if (contentLength !== undefined && contentLength >= 0) {
    res.setHeader("Content-Length", String(contentLength));
  }

  const activeStream = stream;
  res.on("close", () => {
    if (!res.writableEnded) {
      activeStream.destroy();
    }
  });
  activeStream.on("error", (err) => {
    console.error(`[resources] stream error for resource ${resource.id}:`, err);
    if (!res.headersSent) {
      res.status(500).json({ success: false, error: "Download stream interrupted." });
    } else if (!res.destroyed) {
      res.destroy();
    }
  });

  activeStream.pipe(res);
}

/** Issue a short-lived signed download URL for direct native browser downloads (large files). */
resourcesRouter.post("/:id/download-ticket/", async (req, res) => {
  const viewerId = req.user?.id ?? null;
  const resource = await loadVisibleResource(req, viewerId);
  const { utf8Name } = buildDownloadFilename(resource.title, resource.fileUrl, resource.fileType);
  const ticket = signDownloadTicket({ kind: "resource", id: resource.id, userId: viewerId });

  ok(res, {
    download_url: `/api/resources/${resource.id}/download/?ticket=${encodeURIComponent(ticket)}`,
    filename: utf8Name,
    file_size: resource.fileSize,
    content_type: resource.fileType || "application/octet-stream",
  });
});

/** Streamed GET download (accepts short-lived signed ?ticket=... or standard auth/visibility). */
resourcesRouter.get("/:id/download/", async (req, res) => {
  let viewerId = req.user?.id ?? null;
  const ticketParam = typeof req.query.ticket === "string" ? req.query.ticket : "";
  const resolvedId = await resourceIdOf(req);

  if (ticketParam) {
    const verified = verifyDownloadTicket(ticketParam);
    if (!verified || verified.kind !== "resource" || verified.id !== resolvedId) {
      throw forbidden("Lien de téléchargement invalide ou expiré.");
    }
    viewerId = verified.userId;
  }

  const resource = await loadVisibleResource(resolvedId, viewerId);

  // Native browser download via signed ticket: redirect straight to a presigned S3 GET URL
  // so 0 bytes pass through the Node/Render proxy (faster, supports native pause/resume & avoids resets).
  const key = resource.storageKey ?? keyFromUrl(resource.fileUrl);
  if (ticketParam && !req.headers.authorization && key && storage.getPresignedDownloadUrl) {
    try {
      const { contentDisposition } = buildDownloadFilename(
        resource.title,
        resource.fileUrl,
        resource.fileType,
      );
      const presignedUrl = await storage.getPresignedDownloadUrl(key, {
        contentDisposition,
        contentType: resource.fileType || "application/octet-stream",
        expiresInSeconds: 600,
      });
      if (presignedUrl) {
        const range = parseByteRange(typeof req.headers.range === "string" ? req.headers.range : undefined);
        if (!range || range.start === 0) {
          await prisma.resource.update({ where: { id: resource.id }, data: { downloadsCount: { increment: 1 } } });
        }
        res.setHeader("Cache-Control", "private, no-store");
        res.redirect(302, presignedUrl);
        return;
      }
    } catch (err) {
      console.warn(`[resources] presigned download URL fallback to proxy for resource ${resource.id}:`, err);
    }
  }

  await streamResourceDownload(resource, req, res, false);
});

resourcesRouter.post("/:id/download/", async (req, res) => {
  const resource = await loadVisibleResource(req, req.user?.id ?? null);
  await streamResourceDownload(resource, req, res, true);
});

resourcesRouter.get("/:id/preview/", async (req, res) => {
  const resource = await loadVisibleResource(req, req.user?.id ?? null);
  ok(res, { preview_url: resource.fileUrl });
});

resourcesRouter.post("/:id/save/", requireAuth, async (req, res) => {
  const me = currentUser(req);
  const resource = await loadVisibleResource(req, me.id);

  const existing = await prisma.resourceSave.findUnique({
    where: { resourceId_userId: { resourceId: resource.id, userId: me.id } },
  });

  let saved = !existing;
  if (existing) {
    try {
      await prisma.$transaction([
        prisma.resourceSave.delete({ where: { resourceId_userId: { resourceId: resource.id, userId: me.id } } }),
        prisma.resource.update({ where: { id: resource.id }, data: { savesCount: { decrement: 1 } } }),
      ]);
      saved = false;
    } catch (error: any) {
      if (error?.code === "P2025") saved = false;
      else throw error;
    }
  } else {
    try {
      await prisma.$transaction([
        prisma.resourceSave.create({ data: { resourceId: resource.id, userId: me.id } }),
        prisma.resource.update({ where: { id: resource.id }, data: { savesCount: { increment: 1 } } }),
      ]);
      saved = true;
    } catch (error: any) {
      if (error?.code === "P2002") saved = true;
      else throw error;
    }
  }

  const fresh = await prisma.resource.findUniqueOrThrow({ where: { id: resource.id }, select: { savesCount: true } });
  ok(res, { saved, savesCount: Math.max(0, fresh.savesCount) });
});

resourcesRouter.post("/:id/view/", requireAuth, async (req, res) => {
  const me = currentUser(req);
  const resource = await loadVisibleResource(req, me.id);

  if (resource.authorId !== me.id) {
    const view = await prisma.resourceView.findUnique({
      where: { resourceId_userId: { resourceId: resource.id, userId: me.id } },
    });
    if (!view) {
      try {
        await prisma.$transaction([
          prisma.resourceView.create({ data: { resourceId: resource.id, userId: me.id } }),
          prisma.resource.update({ where: { id: resource.id }, data: { viewsCount: { increment: 1 } } }),
        ]);
      } catch (error: any) {
        if (error?.code !== "P2002") throw error;
      }
    }
  }

  const fresh = await prisma.resource.findUniqueOrThrow({ where: { id: resource.id }, select: { viewsCount: true } });
  ok(res, { viewsCount: fresh.viewsCount });
});

const reportSchema = z.object({
  reason: z.string().max(120).default("inappropriate_content"),
  details: z.string().default(""),
});

resourcesRouter.post("/:id/report/", requireAuth, async (req, res) => {
  const me = currentUser(req);
  const resource = await loadVisibleResource(req, me.id);
  if (resource.authorId === me.id) throw badRequest("You cannot report your own resource.");

  const input = reportSchema.parse(req.body ?? {});
  const existing = await prisma.resourceReport.findUnique({
    where: { resourceId_reporterId: { resourceId: resource.id, reporterId: me.id } },
  });

  const report = await prisma.resourceReport.upsert({
    where: { resourceId_reporterId: { resourceId: resource.id, reporterId: me.id } },
    create: { resourceId: resource.id, reporterId: me.id, reason: input.reason, details: input.details, status: "PENDING" },
    update: { reason: input.reason, details: input.details, status: "PENDING" },
  });

  const payload = { id: report.id, status: report.status.toLowerCase(), created: !existing };
  if (existing) ok(res, payload, "Resource report updated.");
  else created(res, payload, "Resource report submitted successfully.");
});

const shareSchema = z.object({ channel: z.string().max(40).default("copy_link") });

resourcesRouter.post("/:id/share/", async (req, res) => {
  // Analytics only, and public per the contract: the share event records a null
  // user when the sharer is anonymous.
  const viewerId = req.user?.id ?? null;
  const resource = await loadVisibleResource(req, viewerId);
  const { channel } = shareSchema.parse(req.body ?? {});

  await prisma.resourceShareEvent.create({
    data: {
      resourceId: resource.id,
      userId: viewerId,
      channel: channel === "copy_link" ? "COPY_LINK" : "UNKNOWN",
    },
  });
  created(res, null, "Share event recorded.");
});

const resourceImpactRateSchema = z.object({
  value: z.number().int().min(1).max(5).nullable(),
  // Accepted for backwards-compatibility with cached clients, but never trusted.
  previous: z.number().int().min(1).max(5).nullable().optional(),
});

resourcesRouter.post("/:id/impact-rate/", requireAuth, async (req, res) => {
  const me = currentUser(req);
  const resource = await loadVisibleResource(req, me.id);
  if (resource.authorId === me.id) {
    throw badRequest("Vous ne pouvez pas noter votre propre ressource.");
  }
  const { value } = resourceImpactRateSchema.parse(req.body ?? {});

  const freshScore = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT id FROM "resources" WHERE "id" = ${resource.id} FOR UPDATE`;

      const existing = await tx.resourceImpactRating.findUnique({
        where: { resourceId_userId: { resourceId: resource.id, userId: me.id } },
      });
      const prevVal = existing?.value ?? 0;
      const currVal = value ?? 0;
      const delta = currVal - prevVal;

      if (value === null) {
        if (existing) await tx.resourceImpactRating.delete({ where: { id: existing.id } });
      } else {
        await tx.resourceImpactRating.upsert({
          where: { resourceId_userId: { resourceId: resource.id, userId: me.id } },
          create: { resourceId: resource.id, userId: me.id, value },
          update: { value },
        });
      }

      if (delta !== 0) {
        await adjustResourceImpact(resource.id, delta, tx);
        await applyImpactDelta(resource.authorId, delta, tx);
      }

      const fresh = await tx.resource.findUniqueOrThrow({
        where: { id: resource.id },
        select: { impactScore: true },
      });
      return fresh.impactScore;
    },
    { timeout: 15_000 },
  );

  ok(res, {
    impactScore: Math.max(0, freshScore),
    userImpactRating: value,
    message: value === null ? "Impact rating removed" : "Impact rating saved",
  });
});
