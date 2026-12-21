import { Router, type Request } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { resourceInclude, serializeResource } from "../../serializers/resource.js";
import { ok, created, list, paginate, paginationParams } from "../../lib/envelope.js";
import { badRequest, forbidden, notFound } from "../../lib/errors.js";
import { resolveSphereId } from "../../lib/sphereLookup.js";
import { currentUser, requireAuth } from "../../middleware/auth.js";
import { applyImpactEvent } from "../../services/impact.js";
import { keyFromUrl, storage } from "../../services/storage.js";
import { parseJsonField, singleUpload } from "../../middleware/upload.js";
import { httpCache } from "../../lib/cache.js";
import {
  MAX_RESOURCES_PER_FOLDER,
  VISIBILITIES,
  normaliseResourceType,
  normaliseVisibility,
  visibleToUser,
  loadVisibleResource,
  savedIds,
  userResourceRatings,
} from "./shared.js";

export const resourceCrudRouter: Router = Router();

// ── Filtered listings ───────────────────────────────────────────────────────

resourceCrudRouter.get("/saved/", requireAuth, httpCache({ namespace: "resources", ttlSeconds: 60 }), async (req, res) => {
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

resourceCrudRouter.get("/user/:userId/", requireAuth, async (req, res) => {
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

resourceCrudRouter.get("/sphere/:sphereId/", requireAuth, async (req, res) => {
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
    include: {
      uploadedBy: { select: { id: true, username: true, firstName: true, lastName: true, avatar: true } },
      partner: { select: { id: true, name: true, logo: true } },
    },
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
      uploaded_by: f.partner
        ? { id: `partner:${f.partner.id}`, name: f.partner.name, avatar: f.partner.logo }
        : f.uploadedBy
          ? {
              id: f.uploadedBy.id,
              name: `${f.uploadedBy.firstName} ${f.uploadedBy.lastName}`.trim() || f.uploadedBy.username,
              avatar: f.uploadedBy.avatar,
            }
          : { id: null, name: "Utilisateur", avatar: null },
      created_at: f.createdAt.toISOString(),
    })),
  );
});

// ── List / create ───────────────────────────────────────────────────────────

resourceCrudRouter.get("/", httpCache({ namespace: "resources", ttlSeconds: 60 }), async (req, res) => {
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

resourceCrudRouter.post("/", requireAuth, singleUpload("file", "resource"), async (req, res) => {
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

resourceCrudRouter.get("/:id/", httpCache({ namespace: "resources", ttlSeconds: 60 }), async (req, res) => {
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

resourceCrudRouter.put("/:id/", requireAuth, updateResource);
resourceCrudRouter.patch("/:id/", requireAuth, updateResource);

resourceCrudRouter.delete("/:id/", requireAuth, async (req, res) => {
  const me = currentUser(req);
  const resource = await loadVisibleResource(req, me.id);
  if (resource.authorId !== me.id) throw forbidden("You can only delete your own resources.");

  await prisma.resource.delete({ where: { id: resource.id } });

  // Best-effort: a stranded object is preferable to failing the delete the user asked for.
  const key = resource.storageKey ?? keyFromUrl(resource.fileUrl);
  if (key) await storage.delete(key).catch((e) => console.warn("[resources] object delete failed", e));

  res.status(204).send();
});
