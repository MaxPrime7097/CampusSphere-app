import { Readable } from "node:stream";
import { Router, type Request } from "express";
import { z } from "zod";
import { ZipArchive } from "archiver";
import { type ResourceVisibility } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { resourceInclude, serializeFolder, serializeResource } from "../../serializers/resource.js";
import { ok, created, list } from "../../lib/envelope.js";
import { badRequest, conflict, forbidden, notFound } from "../../lib/errors.js";
import { currentUser, requireAuth } from "../../middleware/auth.js";
import { keyFromUrl, storage } from "../../services/storage.js";
import { friendIds } from "../../lib/visibility.js";
import { httpCache } from "../../lib/cache.js";
import {
  MAX_FOLDERS_PER_USER,
  MAX_RESOURCES_PER_FOLDER,
  MAX_FOLDER_DOWNLOAD_BYTES,
  signDownloadTicket,
  verifyDownloadTicket,
  VISIBILITIES,
  normaliseVisibility,
  visibleToUser,
  loadVisibleResource,
  savedIds,
  userResourceRatings,
  extractSafeExtension,
  buildDownloadFilename,
} from "./shared.js";

export const resourceFoldersRouter: Router = Router();

// ── Folders (before /:id/ so `folders` is not read as an id) ────────────────

const folderCreateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().max(300).default(""),
  visibility: z.enum(VISIBILITIES).default("public"),
});

resourceFoldersRouter.get("/folders/", requireAuth, httpCache({ namespace: "resources", ttlSeconds: 60 }), async (req, res) => {
  const me = currentUser(req);
  const folders = await prisma.resourceFolder.findMany({
    where: { ownerId: me.id },
    include: { _count: { select: { resources: true, items: true } } },
    orderBy: { name: "asc" },
  });
  list(res, folders.map((f) => serializeFolder(f, me.id)));
});

resourceFoldersRouter.post("/folders/", requireAuth, async (req, res) => {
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

resourceFoldersRouter.get("/folders/:folderId/", requireAuth, async (req, res) => {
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
resourceFoldersRouter.post("/folders/:folderId/items/", requireAuth, async (req, res) => {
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
resourceFoldersRouter.delete("/folders/:folderId/items/:resourceId/", requireAuth, async (req, res) => {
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
resourceFoldersRouter.get("/user/resource-folders/:resourceId/", requireAuth, async (req, res) => {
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

resourceFoldersRouter.put("/folders/:folderId/", requireAuth, updateFolder);
resourceFoldersRouter.patch("/folders/:folderId/", requireAuth, updateFolder);

resourceFoldersRouter.delete("/folders/:folderId/", requireAuth, async (req, res) => {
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
resourceFoldersRouter.post("/folders/:folderId/download-ticket/", requireAuth, async (req, res) => {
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
resourceFoldersRouter.get("/folders/:folderId/download/", async (req, res) => {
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
