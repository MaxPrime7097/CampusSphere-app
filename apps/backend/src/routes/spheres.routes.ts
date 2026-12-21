/**
 * Spheres — mounted at /api/spheres/. API_CONTRACT §3.3.
 *
 * @status ACTIVE   / <id>/ <id>/join/ <id>/leave/ <id>/cancel-request/
 * @status ACTIVE   <id>/extend-duration/ <id>/members/ <id>/members/<mid>/
 * @status ACTIVE   <id>/overview/ <id>/files/ <id>/files/<fid>/ user/spheres/
 * @status UNUSED   <id>/features/ — the client mirrors this table locally
 *
 * @status ACTIVE   <id>/banner/ <id>/files/ (POST) — multipart, object storage
 */

import crypto from "node:crypto";
import { Router, type Request } from "express";
import { z } from "zod";
import { NotificationType, Prisma, SphereCategory, SphereType, type SphereMemberStatus, type SphereRole } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { createNotification } from "../services/notifications.js";
import { computeExpiry, getSphereFeatures } from "../lib/sphereConfig.js";
import { resolveSphereId } from "../lib/sphereLookup.js";
import { serializeSphere, serializeSphereMember, sphereInclude } from "../serializers/sphere.js";
import { conversationInclude, serializeConversation } from "../serializers/conversation.js";
import { userSelect } from "../serializers/user.js";
import { ok, created, list, paginate, paginationParams } from "../lib/envelope.js";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors.js";
import { currentActor, currentUser, requireActor } from "../middleware/auth.js";
import { partnerSelect } from "../serializers/partner.js";
import { singleUpload } from "../middleware/upload.js";
import { keyFromUrl, storage } from "../services/storage.js";
import { httpCache, autoInvalidate } from "../lib/cache.js";
import { logger } from "../lib/logger.js";
import { notExpiredWhere } from "./spheres/shared.js";
import { sphereAnnouncementsRouter } from "./spheres/announcements.routes.js";
import { sphereMilestonesRouter } from "./spheres/milestones.routes.js";
import { sphereProjectHubRouter } from "./spheres/projectHub.routes.js";

export const spheresRouter: Router = Router();
spheresRouter.use(requireActor);
spheresRouter.use(autoInvalidate("spheres"));

const CATEGORIES = ["academic", "professional", "social", "sports", "arts", "technology", "other"] as const;
const TYPES = ["cours", "projet", "club", "revision", "communaute"] as const;

const toCategory = (v: string) => v.toUpperCase() as SphereCategory;
const toType = (v: string) => v.toUpperCase() as SphereType;

function parseOptionalDate(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) throw badRequest("Invalid project_deadline.");
  return parsed;
}

async function membershipOf(sphereId: number, userId: number) {
  return prisma.sphereMember.findUnique({
    where: { sphereId_userId: { sphereId, userId } },
    select: { id: true, role: true, status: true },
  });
}

async function taskCountsFor(sphereId: number) {
  const [total, completed] = await Promise.all([
    prisma.task.count({ where: { sphereId } }),
    prisma.task.count({ where: { sphereId, isCompleted: true } }),
  ]);
  return { total, completed };
}

/** Recompute the denormalised active-member count. */
async function syncMemberCount(sphereId: number): Promise<void> {
  const memberCount = await prisma.sphereMember.count({ where: { sphereId, status: "ACTIVE" } });
  await prisma.sphere.update({ where: { id: sphereId }, data: { memberCount } });
}

async function sphereIdOf(req: Request): Promise<number> {
  return resolveSphereId(req.params.id);
}

// ── List / create ───────────────────────────────────────────────────────────

const createSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().default(""),
  category: z.enum(CATEGORIES).default("other"),
  sphere_type: z.enum(TYPES).default("communaute"),
  color: z.string().max(20).optional(),
  icon: z.string().max(50).optional(),
  is_private: z.boolean().default(false),
  require_approval: z.boolean().default(false),
  objective: z.string().default(""),
  target_audience: z.string().max(200).default(""),
  duration: z.string().max(50).default("permanent"),
  auto_delete_on_expiry: z.boolean().default(false),
  collaboration_types: z.array(z.string()).default([]),
  project_deadline: z.string().nullable().optional(),
  project_brief: z.string().max(8000).default(""),
  expected_format: z.string().max(300).default(""),
  pinned_rubric_file_id: z.number().int().positive().nullable().optional(),
});

spheresRouter.get("/", httpCache({ namespace: "spheres", ttlSeconds: 60 }), async (req, res) => {
  const actor = currentActor(req);
  const { page, pageSize, skip } = paginationParams(req.query as Record<string, unknown>);
  const search = String(req.query.search ?? "").trim();
  const mineOnly = String(req.query.my_spheres ?? "").toLowerCase() === "true";

  const visibility: Prisma.SphereWhereInput =
    actor.type === "partner"
      ? mineOnly
        ? { partnerId: actor.partner.id }
        : { OR: [{ isPrivate: false }, { partnerId: actor.partner.id }] }
      : mineOnly
        ? { members: { some: { userId: actor.user.id, status: "ACTIVE" } } }
        : { OR: [{ isPrivate: false }, { members: { some: { userId: actor.user.id, status: "ACTIVE" } } }] };

  const where: Prisma.SphereWhereInput = {
    AND: [
      notExpiredWhere(),
      visibility,
      ...(search
        ? [{ OR: [{ name: { contains: search, mode: "insensitive" as const } }, { description: { contains: search, mode: "insensitive" as const } }] }]
        : []),
    ],
  };

  const [total, spheres] = await Promise.all([
    prisma.sphere.count({ where }),
    prisma.sphere.findMany({ where, include: sphereInclude, skip, take: pageSize, orderBy: { createdAt: "desc" } }),
  ]);

  const viewerId = actor.type === "user" ? actor.user.id : null;
  const viewerPartnerId = actor.type === "partner" ? actor.partner.id : null;

  const memberships =
    viewerId !== null
      ? await prisma.sphereMember.findMany({
          where: { userId: viewerId, sphereId: { in: spheres.map((s) => s.id) } },
          select: { sphereId: true, role: true, status: true },
        })
      : [];
  const byId = new Map(memberships.map((m) => [m.sphereId, m]));

  list(
    res,
    spheres.map((s) => serializeSphere(s, { viewerId, viewerPartnerId, membership: byId.get(s.id) ?? null })),
    paginate(total, page, pageSize),
  );
});

spheresRouter.post("/", async (req, res) => {
  const input = createSchema.parse(req.body ?? {});
  const actor = currentActor(req);

  if (actor.type === "partner") {
    const sphere = await prisma.sphere.create({
      data: {
        name: input.name,
        description: input.description,
        category: toCategory(input.category),
        sphereType: toType(input.sphere_type),
        ...(input.color ? { color: input.color } : {}),
        ...(input.icon ? { icon: input.icon } : {}),
        isPrivate: input.is_private,
        requireApproval: input.require_approval,
        objective: input.objective,
        targetAudience: input.target_audience,
        duration: input.duration,
        expiresAt: computeExpiry(input.duration),
        autoDeleteOnExpiry: input.auto_delete_on_expiry,
        collaborationTypes: input.collaboration_types,
        projectDeadline: parseOptionalDate(input.project_deadline),
        projectBrief: input.project_brief,
        expectedFormat: input.expected_format,
        pinnedRubricFileId: input.pinned_rubric_file_id ?? null,
        createdById: null,
        partnerId: actor.partner.id,
        memberCount: 0,
      },
      include: sphereInclude,
    });

    created(
      res,
      serializeSphere(sphere, {
        viewerId: null,
        viewerPartnerId: actor.partner.id,
        membership: null,
      }),
    );
    return;
  }

  const me = actor.user;

  const sphere = await prisma.sphere.create({
    data: {
      name: input.name,
      description: input.description,
      category: toCategory(input.category),
      sphereType: toType(input.sphere_type),
      ...(input.color ? { color: input.color } : {}),
      ...(input.icon ? { icon: input.icon } : {}),
      isPrivate: input.is_private,
      requireApproval: input.require_approval,
      objective: input.objective,
      targetAudience: input.target_audience,
      duration: input.duration,
      expiresAt: computeExpiry(input.duration),
      autoDeleteOnExpiry: input.auto_delete_on_expiry,
      collaborationTypes: input.collaboration_types,
      projectDeadline: parseOptionalDate(input.project_deadline),
      projectBrief: input.project_brief,
      expectedFormat: input.expected_format,
      pinnedRubricFileId: input.pinned_rubric_file_id ?? null,
      createdById: me.id,
      memberCount: 1,
      members: { create: { userId: me.id, role: "ADMIN", status: "ACTIVE" } },
    },
    include: sphereInclude,
  });

  created(res, serializeSphere(sphere, { viewerId: me.id, membership: { role: "ADMIN", status: "ACTIVE" } }));
});

// ── Convenience listings (before /:id/ so they are not shadowed) ─────────────

spheresRouter.get("/user/spheres/", httpCache({ namespace: "spheres", ttlSeconds: 60 }), async (req, res) => {
  const actor = currentActor(req);
  if (actor.type === "partner") {
    const owned = await prisma.sphere.findMany({
      where: { partnerId: actor.partner.id, AND: notExpiredWhere() },
      include: sphereInclude,
      orderBy: { createdAt: "desc" },
    });
    list(
      res,
      owned.map((s) =>
        serializeSphere(s, { viewerId: null, viewerPartnerId: actor.partner.id, membership: null }),
      ),
    );
    return;
  }

  const me = actor.user;
  const memberships = await prisma.sphereMember.findMany({
    where: { userId: me.id, status: "ACTIVE", sphere: notExpiredWhere() },
    include: { sphere: { include: sphereInclude } },
    orderBy: { joinedAt: "desc" },
  });

  list(
    res,
    memberships.map((m) =>
      serializeSphere(m.sphere, { viewerId: me.id, membership: { role: m.role, status: m.status } }),
    ),
  );
});

// ── Detail ──────────────────────────────────────────────────────────────────

const updateSchema = createSchema.partial();

function isSphereCreator(
  sphere: { createdById: number | null; partnerId: number | null },
  actor: ReturnType<typeof currentActor>,
): boolean {
  return (
    (actor.type === "user" && sphere.createdById === actor.user.id) ||
    (actor.type === "partner" && sphere.partnerId === actor.partner.id)
  );
}

async function loadVisibleSphere(req: Request) {
  const id = await sphereIdOf(req);
  const actor = currentActor(req);

  const sphere = await prisma.sphere.findUnique({ where: { id }, include: sphereInclude });
  if (!sphere) throw notFound("Sphere not found.");

  const membership = actor.type === "user" ? await membershipOf(id, actor.user.id) : null;

  // A private sphere is invisible to non-members. 404 rather than 403 so its
  // existence is not disclosed — API_CONTRACT §1.4.
  if (sphere.isPrivate && !isSphereCreator(sphere, actor) && membership?.status !== "ACTIVE") {
    throw notFound("Sphere not found.");
  }

  return {
    sphere,
    membership,
    actor,
    viewerId: actor.type === "user" ? actor.user.id : null,
    viewerPartnerId: actor.type === "partner" ? actor.partner.id : null,
  };
}

spheresRouter.get("/:id/", httpCache({ namespace: "spheres", ttlSeconds: 60 }), async (req, res) => {
  const { sphere, membership, viewerId, viewerPartnerId } = await loadVisibleSphere(req);
  ok(
    res,
    serializeSphere(sphere, {
      viewerId,
      viewerPartnerId,
      membership,
      taskCounts: await taskCountsFor(sphere.id),
    }),
  );
});

async function applyUpdate(req: Request, res: import("express").Response) {
  const { sphere, actor, viewerId, viewerPartnerId } = await loadVisibleSphere(req);
  if (!isSphereCreator(sphere, actor)) throw forbidden("Only the sphere creator can modify or delete this sphere.");

  const input = updateSchema.parse(req.body ?? {});
  const data: Prisma.SphereUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.description !== undefined) data.description = input.description;
  if (input.category !== undefined) data.category = toCategory(input.category);
  if (input.sphere_type !== undefined) data.sphereType = toType(input.sphere_type);
  if (input.color !== undefined) data.color = input.color;
  if (input.icon !== undefined) data.icon = input.icon;
  if (input.is_private !== undefined) data.isPrivate = input.is_private;
  if (input.require_approval !== undefined) data.requireApproval = input.require_approval;
  if (input.objective !== undefined) data.objective = input.objective;
  if (input.target_audience !== undefined) data.targetAudience = input.target_audience;
  if (input.auto_delete_on_expiry !== undefined) data.autoDeleteOnExpiry = input.auto_delete_on_expiry;
  if (input.collaboration_types !== undefined) data.collaborationTypes = input.collaboration_types;
  if (input.project_deadline !== undefined) data.projectDeadline = parseOptionalDate(input.project_deadline);
  if (input.project_brief !== undefined) data.projectBrief = input.project_brief;
  if (input.expected_format !== undefined) data.expectedFormat = input.expected_format;
  if (input.pinned_rubric_file_id !== undefined) data.pinnedRubricFileId = input.pinned_rubric_file_id;
  if (input.duration !== undefined) {
    data.duration = input.duration;
    data.expiresAt = computeExpiry(input.duration);
  }

  const updated = await prisma.sphere.update({ where: { id: sphere.id }, data, include: sphereInclude });
  ok(
    res,
    serializeSphere(updated, {
      viewerId,
      viewerPartnerId,
      membership: actor.type === "user" ? { role: "ADMIN", status: "ACTIVE" } : null,
    }),
  );
}

spheresRouter.put("/:id/", applyUpdate);
spheresRouter.patch("/:id/", applyUpdate);

spheresRouter.delete("/:id/", async (req, res) => {
  const { sphere, actor } = await loadVisibleSphere(req);
  if (!isSphereCreator(sphere, actor)) throw forbidden("Only the sphere creator can modify or delete this sphere.");

  await prisma.sphere.delete({ where: { id: sphere.id } });
  res.status(204).send();
});

spheresRouter.get("/:id/features/", async (req, res) => {
  const { sphere } = await loadVisibleSphere(req);
  ok(res, getSphereFeatures(sphere.sphereType));
});

// ── Membership ──────────────────────────────────────────────────────────────

spheresRouter.post("/:id/join/", async (req, res) => {
  const id = await sphereIdOf(req);
  const me = currentUser(req);

  const sphere = await prisma.sphere.findFirst({ where: { id, AND: notExpiredWhere() } });
  if (!sphere) throw notFound("Sphere not found.");

  const existing = await membershipOf(id, me.id);
  if (existing && (existing.status === "ACTIVE" || existing.status === "PENDING")) {
    throw conflict(
      existing.status === "ACTIVE"
        ? "You already have an active membership for this sphere."
        : "You already have a pending request to join this sphere.",
    );
  }

  const status: SphereMemberStatus = sphere.requireApproval ? "PENDING" : "ACTIVE";

  await prisma.$transaction(async (tx) => {
    await tx.sphereMember.upsert({
      where: { sphereId_userId: { sphereId: id, userId: me.id } },
      create: { sphereId: id, userId: me.id, role: "MEMBER", status },
      update: { role: "MEMBER", status, joinedAt: new Date() },
    });
    const memberCount = await tx.sphereMember.count({ where: { sphereId: id, status: "ACTIVE" } });
    await tx.sphere.update({ where: { id }, data: { memberCount } });
  });

  if (status === "PENDING") {
    const requester = await prisma.user.findUnique({
      where: { id: me.id },
      select: { id: true, username: true, firstName: true, lastName: true, avatar: true },
    });
    const admins = await prisma.sphereMember.findMany({
      where: { sphereId: id, status: "ACTIVE", role: { in: ["ADMIN", "MODERATOR"] } },
      select: { userId: true },
    });
    const adminIds = new Set<number>(admins.map((a) => a.userId));
    if (sphere.createdById) adminIds.add(sphere.createdById);
    const requesterName = requester
      ? `${requester.firstName} ${requester.lastName}`.trim() || requester.username
      : me.username;
    for (const recipientId of adminIds) {
      void createNotification({
        type: NotificationType.SPHERE_JOIN_REQUEST,
        title: `Demande d'adhésion · ${sphere.name}`,
        message: `${requesterName} souhaite rejoindre la sphère ${sphere.name}`,
        recipientId,
        sender: requester,
        data: { sphere_id: String(sphere.id), sphere_name: sphere.name },
      });
    }
  }

  ok(res, {
    status: status.toLowerCase(),
    message: status === "ACTIVE" ? "Successfully joined the sphere" : "Join request sent for approval",
  });
});

spheresRouter.post("/:id/leave/", async (req, res) => {
  const id = await sphereIdOf(req);
  const me = currentUser(req);

  await prisma.$transaction(async (tx) => {
    const membership = await tx.sphereMember.findFirst({
      where: { sphereId: id, userId: me.id, status: "ACTIVE" },
    });
    if (!membership) throw notFound("You are not an active member of this sphere.");

    if (membership.role === "ADMIN") {
      const admins = await tx.sphereMember.count({ where: { sphereId: id, role: "ADMIN", status: "ACTIVE" } });
      if (admins <= 1) throw badRequest("Cannot leave sphere as the only admin. Transfer admin rights first.");
    }

    await tx.sphereMember.delete({ where: { id: membership.id } });
    const memberCount = await tx.sphereMember.count({ where: { sphereId: id, status: "ACTIVE" } });
    await tx.sphere.update({ where: { id }, data: { memberCount } });
  });

  ok(res, null, "Successfully left the sphere.");
});

spheresRouter.delete("/:id/cancel-request/", async (req, res) => {
  const id = await sphereIdOf(req);
  const me = currentUser(req);

  const pending = await prisma.sphereMember.findFirst({ where: { sphereId: id, userId: me.id, status: "PENDING" } });
  if (!pending) throw notFound("No pending join request found for this sphere.");

  await prisma.sphereMember.delete({ where: { id: pending.id } });
  ok(res, null, "Join request cancelled successfully.");
});

const extendSchema = z.object({ duration: z.string().min(1) });

spheresRouter.post("/:id/extend-duration/", async (req, res) => {
  const { sphere, actor, viewerId, viewerPartnerId } = await loadVisibleSphere(req);
  if (!isSphereCreator(sphere, actor)) throw forbidden("Only the sphere creator can extend the duration.");

  const { duration } = extendSchema.parse(req.body ?? {});
  // Extend from the current expiry when it is still in the future, so extending
  // twice adds up rather than resetting the clock.
  const base = sphere.expiresAt && sphere.expiresAt > new Date() ? sphere.expiresAt : new Date();
  const expiresAt = computeExpiry(duration, base);
  if (!expiresAt) throw badRequest("Unsupported duration. Use a finite duration to extend the sphere.");

  const updated = await prisma.sphere.update({
    where: { id: sphere.id },
    data: { duration, expiresAt },
    include: sphereInclude,
  });
  ok(
    res,
    serializeSphere(updated, {
      viewerId,
      viewerPartnerId,
      membership: actor.type === "user" ? { role: "ADMIN", status: "ACTIVE" } : null,
    }),
  );
});

// ── Members ─────────────────────────────────────────────────────────────────

spheresRouter.get("/:id/members/", httpCache({ namespace: "spheres", ttlSeconds: 60 }), async (req, res) => {
  const { sphere, membership, actor, viewerId } = await loadVisibleSphere(req);
  if (membership?.status !== "ACTIVE" && !isSphereCreator(sphere, actor)) {
    throw forbidden("You must be a member of this sphere.");
  }

  const members = await prisma.sphereMember.findMany({
    where: { sphereId: sphere.id },
    include: { user: { select: userSelect } },
    orderBy: { joinedAt: "desc" },
  });

  list(res, members.map((m) => serializeSphereMember(m, viewerId)));
});

const addMemberSchema = z.object({
  user: z.number().int().positive(),
  role: z.enum(["admin", "moderator", "member"]).default("member"),
});

spheresRouter.post("/:id/members/", async (req, res) => {
  const { sphere, membership, actor, viewerId } = await loadVisibleSphere(req);
  const canAdd =
    isSphereCreator(sphere, actor) ||
    (membership?.status === "ACTIVE" && ["ADMIN", "MODERATOR"].includes(membership.role));
  if (!canAdd) {
    throw forbidden("Only sphere admins or moderators can add members.");
  }

  const input = addMemberSchema.parse(req.body ?? {});
  const existing = await membershipOf(sphere.id, input.user);
  if (existing?.status === "ACTIVE") throw conflict("User is already a member of this sphere.");

  const member = await prisma.sphereMember.upsert({
    where: { sphereId_userId: { sphereId: sphere.id, userId: input.user } },
    create: { sphereId: sphere.id, userId: input.user, role: input.role.toUpperCase() as SphereRole, status: "ACTIVE" },
    update: { role: input.role.toUpperCase() as SphereRole, status: "ACTIVE" },
    include: { user: { select: userSelect } },
  });
  await syncMemberCount(sphere.id);

  const inviterSender =
    actor.type === "user"
      ? await prisma.user.findUnique({
          where: { id: actor.user.id },
          select: { id: true, username: true, firstName: true, lastName: true, avatar: true },
        })
      : null;
  void createNotification({
    type: NotificationType.SPHERE_INVITATION,
    title: `Ajouté à ${sphere.name}`,
    message: `Vous avez été ajouté à la sphère ${sphere.name}`,
    recipientId: input.user,
    sender: inviterSender,
    data: { sphere_id: String(sphere.id), sphere_name: sphere.name },
  });

  created(res, serializeSphereMember(member, viewerId));
});

const updateMemberSchema = z.object({
  role: z.enum(["admin", "moderator", "member"]).optional(),
  status: z.enum(["active", "pending", "inactive", "banned"]).optional(),
  project_role: z.string().trim().max(80).optional(),
});

spheresRouter.patch("/:id/members/me/role/", async (req, res) => {
  const { sphere, actor, viewerId } = await loadVisibleSphere(req);
  if (actor.type !== "user") throw forbidden("Only member accounts have a project role.");

  const membership = await prisma.sphereMember.findUnique({
    where: { sphereId_userId: { sphereId: sphere.id, userId: actor.user.id } },
  });
  if (!membership || membership.status !== "ACTIVE") {
    throw forbidden("You must be an active member of this sphere.");
  }

  const { project_role } = z.object({ project_role: z.string().trim().max(80) }).parse(req.body ?? {});
  const updated = await prisma.sphereMember.update({
    where: { id: membership.id },
    data: { projectRole: project_role },
    include: { user: { select: userSelect } },
  });

  ok(res, serializeSphereMember(updated, viewerId), "Project role updated.");
});

spheresRouter.patch("/:id/members/:memberId/", async (req, res) => {
  const { sphere, membership, actor, viewerId } = await loadVisibleSphere(req);
  const actorIsAdmin = isSphereCreator(sphere, actor) || (membership?.status === "ACTIVE" && membership.role === "ADMIN");
  const actorIsMod = actorIsAdmin || (membership?.status === "ACTIVE" && membership.role === "MODERATOR");

  const input = updateMemberSchema.parse(req.body ?? {});
  if (Object.keys(input).length === 0) throw badRequest("Provide at least one field to update.");

  const memberId = Number(req.params.memberId);
  if (!Number.isInteger(memberId) || memberId <= 0) throw notFound("Member not found.");

  const target = await prisma.sphereMember.findFirst({
    where: { id: memberId, sphereId: sphere.id },
  });
  if (!target) throw notFound("Member not found.");

  const isSelfProjectRoleOnly =
    actor.type === "user" &&
    target.userId === actor.user.id &&
    input.project_role !== undefined &&
    input.role === undefined &&
    input.status === undefined;

  if (!actorIsMod && !isSelfProjectRoleOnly) {
    throw forbidden("Only sphere admins or moderators can update members.");
  }
  if (input.role && !actorIsAdmin) throw forbidden("Only sphere admins can change member roles.");

  const nextRole = (input.role?.toUpperCase() as SphereRole | undefined) ?? target.role;
  const nextStatus = (input.status?.toUpperCase() as SphereMemberStatus | undefined) ?? target.status;

  // The last active admin cannot be demoted or deactivated, or the sphere becomes
  // unmanageable (unless owned by an ImpactPartner).
  if (!sphere.partnerId && target.role === "ADMIN" && (nextRole !== "ADMIN" || nextStatus !== "ACTIVE")) {
    const others = await prisma.sphereMember.count({
      where: { sphereId: sphere.id, role: "ADMIN", status: "ACTIVE", id: { not: target.id } },
    });
    if (others === 0) throw badRequest("Cannot remove or demote the last admin from the sphere.");
  }

  const updated = await prisma.sphereMember.update({
    where: { id: target.id },
    data: {
      role: nextRole,
      status: nextStatus,
      ...(input.project_role !== undefined ? { projectRole: input.project_role } : {}),
    },
    include: { user: { select: userSelect } },
  });
  await syncMemberCount(sphere.id);

  if (target.status === "PENDING" && nextStatus === "ACTIVE") {
    const approver =
      actor.type === "user"
        ? await prisma.user.findUnique({
            where: { id: actor.user.id },
            select: { id: true, username: true, firstName: true, lastName: true, avatar: true },
          })
        : null;
    void createNotification({
      type: NotificationType.SPHERE_INVITATION,
      title: `Demande acceptée · ${sphere.name}`,
      message: `Votre demande pour rejoindre la sphère ${sphere.name} a été acceptée`,
      recipientId: target.userId,
      sender: approver,
      data: { sphere_id: String(sphere.id), sphere_name: sphere.name },
    });
  }

  ok(res, serializeSphereMember(updated, viewerId), "Member updated successfully.");
});

spheresRouter.delete("/:id/members/:memberId/", async (req, res) => {
  const { sphere, membership, actor } = await loadVisibleSphere(req);
  const canRemove =
    isSphereCreator(sphere, actor) ||
    (membership?.status === "ACTIVE" && ["ADMIN", "MODERATOR"].includes(membership.role));
  if (!canRemove) {
    throw forbidden("Only sphere moderators or admins can remove members.");
  }

  const memberId = Number(req.params.memberId);
  if (!Number.isInteger(memberId) || memberId <= 0) throw notFound("Member not found.");

  const target = await prisma.sphereMember.findFirst({
    where: { id: memberId, sphereId: sphere.id },
  });
  if (!target) throw notFound("Member not found.");

  if (!sphere.partnerId && target.role === "ADMIN") {
    const others = await prisma.sphereMember.count({
      where: { sphereId: sphere.id, role: "ADMIN", status: "ACTIVE", id: { not: target.id } },
    });
    if (others === 0) throw badRequest("Cannot remove the last admin from the sphere.");
  }

  await prisma.sphereMember.delete({ where: { id: target.id } });
  await syncMemberCount(sphere.id);
  ok(res, null, "Member removed successfully.");
});

// ── Overview ────────────────────────────────────────────────────────────────

spheresRouter.get("/:id/overview/", httpCache({ namespace: "spheres", ttlSeconds: 30 }), async (req, res) => {
  const { sphere, membership, actor, viewerId } = await loadVisibleSphere(req);
  if (membership?.status !== "ACTIVE" && !isSphereCreator(sphere, actor)) {
    throw forbidden("You must be a member of this sphere.");
  }

  const now = new Date();
  const tag = `[sphere-${sphere.id}]`;

  const [
    counts,
    overdue,
    blocked,
    mine,
    recentFiles,
    fileCount,
    linkCount,
    memberCount,
    announcementCount,
    recentAnnouncements,
    studySessionsCount,
    milestones,
    upcomingEvents,
    checklistTotal,
    checklistDone,
    pinnedRubric,
    sphereConv,
  ] = await Promise.all([
    taskCountsFor(sphere.id),
    prisma.task.findMany({
      where: { sphereId: sphere.id, isCompleted: false, dueDate: { lt: now } },
      select: { id: true, title: true, dueDate: true, priority: true, kanbanStatus: true, isBlocked: true, blockedReason: true },
      orderBy: { dueDate: "asc" },
      take: 5,
    }),
    prisma.task.findMany({
      where: { sphereId: sphere.id, isCompleted: false, isBlocked: true },
      select: {
        id: true,
        title: true,
        dueDate: true,
        priority: true,
        kanbanStatus: true,
        isBlocked: true,
        blockedReason: true,
        assignedTo: { select: { id: true, firstName: true, lastName: true, username: true, avatar: true } },
      },
      orderBy: { blockedAt: "desc" },
      take: 5,
    }),
    viewerId
      ? prisma.task.findMany({
          where: { sphereId: sphere.id, assignedToId: viewerId, isCompleted: false },
          select: { id: true, title: true, dueDate: true, priority: true, kanbanStatus: true, isBlocked: true, blockedReason: true },
          orderBy: { dueDate: "asc" },
          take: 5,
        })
      : Promise.resolve([]),
    prisma.sphereFile.findMany({
      where: { sphereId: sphere.id },
      select: { id: true, title: true, fileType: true, versionNumber: true, category: true, isPinned: true, createdAt: true },
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      take: 5,
    }),
    prisma.sphereFile.count({ where: { sphereId: sphere.id } }),
    prisma.sphereLink.count({ where: { sphereId: sphere.id } }),
    prisma.sphereMember.count({ where: { sphereId: sphere.id, status: "ACTIVE" } }),
    prisma.sphereAnnouncement.count({ where: { sphereId: sphere.id } }),
    prisma.sphereAnnouncement.findMany({
      where: { sphereId: sphere.id },
      select: { id: true, title: true, content: true, isPinned: true, createdAt: true },
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      take: 3,
    }),
    prisma.studySession.count({ where: { sharedSphereId: sphere.id } }),
    prisma.sphereMilestone.findMany({
      where: { sphereId: sphere.id },
      include: { tasks: { select: { id: true, isCompleted: true, isBlocked: true } } },
      orderBy: [{ position: "asc" }, { dueDate: "asc" }, { createdAt: "asc" }],
    }),
    prisma.event.findMany({
      where: { sphereId: sphere.id, startDate: { gte: now } },
      select: { id: true, title: true, startDate: true, location: true, isOnline: true, category: true },
      orderBy: { startDate: "asc" },
      take: 4,
    }),
    prisma.sphereChecklistItem.count({ where: { sphereId: sphere.id } }),
    prisma.sphereChecklistItem.count({ where: { sphereId: sphere.id, isChecked: true } }),
    sphere.pinnedRubricFileId
      ? prisma.sphereFile.findFirst({
          where: { id: sphere.pinnedRubricFileId, sphereId: sphere.id },
          select: { id: true, title: true, fileUrl: true, fileType: true },
        })
      : Promise.resolve(null),
    prisma.conversation.findFirst({
      where: {
        type: "GROUP",
        OR: [{ name: { contains: tag } }, { name: { contains: `sphere-${sphere.id}` } }],
      },
      select: { id: true },
    }),
  ]);

  let unreadMessages = 0;
  if (sphereConv && viewerId) {
    const receipt = await prisma.conversationReadReceipt.findUnique({
      where: { conversationId_userId: { conversationId: sphereConv.id, userId: viewerId } },
      select: { lastReadAt: true },
    });
    unreadMessages = await prisma.message.count({
      where: {
        conversationId: sphereConv.id,
        isDeleted: false,
        authorId: { not: viewerId },
        ...(receipt?.lastReadAt ? { createdAt: { gt: receipt.lastReadAt } } : {}),
      },
    });
  }

  const shape = (t: {
    id: number;
    title: string;
    dueDate: Date | null;
    priority: string;
    kanbanStatus: string;
    isBlocked?: boolean;
    blockedReason?: string;
  }) => ({
    id: t.id,
    title: t.title,
    due_date: t.dueDate?.toISOString() ?? null,
    priority: t.priority.toLowerCase(),
    kanban_status: t.kanbanStatus.toLowerCase(),
    is_blocked: Boolean(t.isBlocked),
    blocked_reason: t.blockedReason ?? "",
  });

  ok(res, {
    progression: counts.total > 0 ? Math.round((counts.completed / counts.total) * 100) : 0,
    total_tasks: counts.total,
    done_tasks: counts.completed,
    overdue_tasks: overdue.map(shape),
    blocked_tasks: blocked.map((t) => ({
      ...shape(t),
      assigned_to_name: t.assignedTo
        ? `${t.assignedTo.firstName} ${t.assignedTo.lastName}`.trim() || t.assignedTo.username
        : null,
    })),
    my_tasks: mine.map(shape),
    resource_count: fileCount + linkCount,
    file_count: fileCount,
    link_count: linkCount,
    recent_resources: recentFiles.map((f) => ({
      id: f.id,
      title: f.title,
      type: f.fileType,
      category: f.category,
      version_number: f.versionNumber,
      is_pinned: f.isPinned,
      created_at: f.createdAt.toISOString(),
    })),
    announcement_count: announcementCount,
    recent_announcements: recentAnnouncements.map((a) => ({
      id: a.id,
      title: a.title,
      content: a.content,
      is_pinned: a.isPinned,
      created_at: a.createdAt.toISOString(),
    })),
    study_sessions_count: studySessionsCount,
    upcoming_events: upcomingEvents.map((e) => ({
      id: e.id,
      title: e.title,
      start_date: e.startDate.toISOString(),
      location: e.location,
      is_online: e.isOnline,
      category: e.category.toLowerCase(),
    })),
    milestones: milestones.map((m) => {
      const mTotal = m.tasks.length;
      const mDone = m.tasks.filter((t) => t.isCompleted).length;
      return {
        id: m.id,
        title: m.title,
        description: m.description,
        due_date: m.dueDate?.toISOString() ?? null,
        position: m.position,
        status: m.status.toLowerCase(),
        total_tasks: mTotal,
        done_tasks: mDone,
        progression: mTotal > 0 ? Math.round((mDone / mTotal) * 100) : m.status === "DONE" ? 100 : 0,
      };
    }),
    project_deadline: sphere.projectDeadline?.toISOString() ?? null,
    project_brief: sphere.projectBrief,
    expected_format: sphere.expectedFormat,
    pinned_rubric_file: pinnedRubric
      ? {
          id: pinnedRubric.id,
          title: pinnedRubric.title,
          file_url: pinnedRubric.fileUrl,
          file_type: pinnedRubric.fileType,
        }
      : null,
    checklist_summary: {
      total: checklistTotal,
      done: checklistDone,
    },
    unread_messages: unreadMessages,
    member_count: memberCount,
  });
});

// ── Banner ──────────────────────────────────────────────────────────────────

/**
 * POST /:id/banner/ — multipart, image only, 10MB.
 *
 * Admins and moderators only: the banner is the sphere's public face, so an
 * ordinary member replacing it would be defacement.
 */
spheresRouter.post("/:id/banner/", singleUpload("banner", "banner"), async (req, res) => {
  const { sphere, membership, actor, viewerId, viewerPartnerId } = await loadVisibleSphere(req);

  const isMod = membership?.status === "ACTIVE" && ["ADMIN", "MODERATOR"].includes(membership.role);
  if (!isSphereCreator(sphere, actor) && !isMod) throw forbidden("Permission denied.");

  const file = req.file;
  if (!file) throw badRequest("No file provided.");

  const stored = await storage.put({
    buffer: file.buffer,
    originalName: file.originalname,
    contentType: file.mimetype,
    prefix: "spheres/banners",
  });

  const previous = sphere.bannerImage;
  const updated = await prisma.sphere.update({
    where: { id: sphere.id },
    data: { bannerImage: stored.url },
    include: sphereInclude,
  });

  // Reclaim the replaced object; best-effort, never fails the request.
  if (previous) {
    const key = keyFromUrl(previous);
    if (key) await storage.delete(key).catch(() => undefined);
  }

  ok(res, serializeSphere(updated, { viewerId, viewerPartnerId, membership }), "Banner updated.");
});

// ── Files ───────────────────────────────────────────────────────────────────

spheresRouter.post("/:id/files/", singleUpload("file", "sphereFile"), async (req, res) => {
  const { sphere, membership, actor } = await loadVisibleSphere(req);
  if (membership?.status !== "ACTIVE" && !isSphereCreator(sphere, actor)) {
    throw forbidden("You must be a member of this sphere.");
  }

  const file = req.file;
  if (!file) throw badRequest("No file provided.");

  const stored = await storage.put({
    buffer: file.buffer,
    originalName: file.originalname,
    contentType: file.mimetype,
    prefix: `spheres/${sphere.id}/files`,
  });

  const body = (req.body ?? {}) as {
    title?: unknown;
    version_group_id?: unknown;
    category?: unknown;
    is_pinned?: unknown;
  };
  const title = String(body.title ?? "").trim() || file.originalname;
  const rawCategory = String(body.category ?? "general").trim().toLowerCase();
  const allowedCategories = new Set(["brief", "deliverable", "reference", "slides", "general"]);
  const category = allowedCategories.has(rawCategory) ? rawCategory : "general";
  const isPinned = String(body.is_pinned ?? "").toLowerCase() === "true";

  const requestedGroupId = typeof body.version_group_id === "string" && body.version_group_id.trim()
    ? body.version_group_id.trim().slice(0, 64)
    : null;

  let versionGroupId = requestedGroupId;
  let versionNumber = 1;
  if (versionGroupId) {
    const latestInGroup = await prisma.sphereFile.findFirst({
      where: { sphereId: sphere.id, versionGroupId },
      orderBy: { versionNumber: "desc" },
      select: { versionNumber: true },
    });
    versionNumber = (latestInGroup?.versionNumber ?? 0) + 1;
  } else {
    versionGroupId = crypto.randomUUID();
  }

  const record = await prisma.sphereFile.create({
    data: {
      sphereId: sphere.id,
      uploadedById: actor.type === "user" ? actor.user.id : null,
      partnerId: actor.type === "partner" ? actor.partner.id : null,
      title,
      fileUrl: stored.url,
      storageKey: stored.key,
      fileSize: file.size,
      fileType: file.mimetype || "application/octet-stream",
      versionGroupId,
      versionNumber,
      category,
      isPinned,
    },
    include: {
      uploadedBy: { select: { id: true, username: true, firstName: true, lastName: true, avatar: true } },
      partner: { select: partnerSelect },
    },
  });

  const uploaderInfo = record.partner
    ? {
        id: `partner:${record.partner.id}`,
        name: record.partner.name,
        avatar: record.partner.logo,
      }
    : record.uploadedBy
      ? {
          id: record.uploadedBy.id,
          name: `${record.uploadedBy.firstName} ${record.uploadedBy.lastName}`.trim() || record.uploadedBy.username,
          avatar: record.uploadedBy.avatar,
        }
      : { id: null, name: "Utilisateur", avatar: null };

  created(res, {
    id: record.id,
    title: record.title,
    file_url: record.fileUrl,
    file_size: record.fileSize,
    file_type: record.fileType,
    version_group_id: record.versionGroupId,
    version_number: record.versionNumber,
    ...parseFileCategory(record.category),
    is_pinned: record.isPinned,
    uploaded_by: uploaderInfo,
    created_at: record.createdAt.toISOString(),
  });
});

spheresRouter.get("/:id/files/", httpCache({ namespace: "spheres", ttlSeconds: 60 }), async (req, res) => {
  const { sphere, membership, actor } = await loadVisibleSphere(req);
  if (membership?.status !== "ACTIVE" && !isSphereCreator(sphere, actor)) {
    throw forbidden("You must be a member of this sphere.");
  }

  const files = await prisma.sphereFile.findMany({
    where: { sphereId: sphere.id },
    include: {
      uploadedBy: { select: { id: true, username: true, firstName: true, lastName: true, avatar: true } },
      partner: { select: partnerSelect },
    },
    orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
  });

  list(
    res,
    files.map((f) => ({
      id: f.id,
      title: f.title,
      file_url: f.fileUrl,
      file_size: f.fileSize,
      file_type: f.fileType,
      version_group_id: f.versionGroupId,
      version_number: f.versionNumber,
      ...parseFileCategory(f.category),
      is_pinned: f.isPinned,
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

type FileBaseCategory = "brief" | "deliverable" | "reference" | "slides" | "general";
type FileReviewStatus = "draft" | "review" | "final";

function parseFileCategory(raw?: string | null): { category: FileBaseCategory; review_status: FileReviewStatus } {
  const val = (raw || "general").trim().toLowerCase();
  const [basePart, statusPart] = val.split(":");
  const category: FileBaseCategory =
    basePart === "brief" || basePart === "deliverable" || basePart === "reference" || basePart === "slides"
      ? basePart
      : "general";
  const review_status: FileReviewStatus =
    statusPart === "review" || statusPart === "final" ? statusPart : "draft";
  return { category, review_status };
}

function encodeFileCategory(category: FileBaseCategory, reviewStatus: FileReviewStatus): string {
  return reviewStatus === "draft" ? category : `${category}:${reviewStatus}`;
}

const patchFileSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  category: z.enum(["brief", "deliverable", "reference", "slides", "general"]).optional(),
  review_status: z.enum(["draft", "review", "final"]).optional(),
  is_pinned: z.boolean().optional(),
  set_as_rubric: z.boolean().optional(),
});

spheresRouter.patch("/:id/files/:fileId/", async (req, res) => {
  const { sphere, membership, actor } = await loadVisibleSphere(req);
  if (membership?.status !== "ACTIVE" && !isSphereCreator(sphere, actor)) {
    throw forbidden("You must be a member of this sphere.");
  }

  const fileId = Number(req.params.fileId);
  if (!Number.isInteger(fileId) || fileId <= 0) throw notFound("File not found.");

  const file = await prisma.sphereFile.findFirst({ where: { id: fileId, sphereId: sphere.id } });
  if (!file) throw notFound("File not found.");

  const input = patchFileSchema.parse(req.body ?? {});
  const currentMeta = parseFileCategory(file.category);
  const nextCategory = input.category ?? currentMeta.category;
  const nextReviewStatus = input.review_status ?? currentMeta.review_status;
  const encodedCategory =
    input.category !== undefined || input.review_status !== undefined
      ? encodeFileCategory(nextCategory, nextReviewStatus)
      : undefined;

  const updated = await prisma.sphereFile.update({
    where: { id: file.id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(encodedCategory !== undefined ? { category: encodedCategory } : {}),
      ...(input.is_pinned !== undefined ? { isPinned: input.is_pinned } : {}),
    },
  });

  if (input.set_as_rubric !== undefined) {
    await prisma.sphere.update({
      where: { id: sphere.id },
      data: { pinnedRubricFileId: input.set_as_rubric ? file.id : null },
    });
  }

  ok(res, {
    id: updated.id,
    title: updated.title,
    file_url: updated.fileUrl,
    file_size: updated.fileSize,
    file_type: updated.fileType,
    version_group_id: updated.versionGroupId,
    version_number: updated.versionNumber,
    ...parseFileCategory(updated.category),
    is_pinned: updated.isPinned,
    created_at: updated.createdAt.toISOString(),
  });
});

spheresRouter.delete("/:id/files/:fileId/", async (req, res) => {
  const { sphere, membership, actor } = await loadVisibleSphere(req);

  const fileId = Number(req.params.fileId);
  if (!Number.isInteger(fileId) || fileId <= 0) throw notFound("File not found.");

  const file = await prisma.sphereFile.findFirst({
    where: { id: fileId, sphereId: sphere.id },
  });
  if (!file) throw notFound("File not found.");

  const isMod = membership?.status === "ACTIVE" && ["ADMIN", "MODERATOR"].includes(membership.role);
  const isFileOwner =
    (actor.type === "user" && file.uploadedById === actor.user.id) ||
    (actor.type === "partner" && file.partnerId === actor.partner.id);
  if (!isFileOwner && !isSphereCreator(sphere, actor) && !isMod) throw forbidden("Permission denied.");

  await prisma.sphereFile.delete({ where: { id: file.id } });
  const key = file.storageKey || keyFromUrl(file.fileUrl);
  if (key) {
    await storage.delete(key).catch((err) => {
      logger.warn("sphere_file_storage_delete_failed", {
        fileId: file.id,
        key,
        err: err instanceof Error ? err.message : String(err),
      });
    });
  }
  ok(res, null, "File deleted.");
});

spheresRouter.get("/:id/conversation/", async (req, res) => {
  const { sphere, membership, actor, viewerId, viewerPartnerId } = await loadVisibleSphere(req);
  if (membership?.status !== "ACTIVE" && !isSphereCreator(sphere, actor)) {
    throw forbidden("You must be an active member of this sphere to access its chat.");
  }

  const tag = `[sphere-${sphere.id}]`;
  let conv = await prisma.conversation.findFirst({
    where: {
      type: "GROUP",
      OR: [
        { name: { contains: tag } },
        { name: { contains: `sphere-${sphere.id}` } },
      ],
    },
    include: conversationInclude,
  });

  if (!conv) {
    const activeMembers = await prisma.sphereMember.findMany({
      where: { sphereId: sphere.id, status: "ACTIVE" },
      select: { userId: true },
    });
    const participantIds = Array.from(
      new Set(
        [
          actor.type === "user" ? actor.user.id : null,
          sphere.createdById,
          ...activeMembers.map((m) => m.userId),
        ].filter((x): x is number => typeof x === "number"),
      ),
    );
    const partnerIds = Array.from(
      new Set([actor.type === "partner" ? actor.partner.id : null, sphere.partnerId].filter((x): x is number => typeof x === "number")),
    );

    conv = await prisma.conversation.create({
      data: {
        type: "GROUP",
        name: `${sphere.name} ${tag}`,
        avatarUrl: sphere.bannerImage || null,
        createdById: sphere.createdById ?? (actor.type === "user" ? actor.user.id : null),
        createdByPartnerId: sphere.partnerId ?? (actor.type === "partner" ? actor.partner.id : null),
        participants: {
          create: participantIds.map((userId) => ({ userId })),
        },
        ...(partnerIds.length > 0
          ? {
              partnerParticipants: {
                create: partnerIds.map((partnerId) => ({ partnerId })),
              },
            }
          : {}),
      },
      include: conversationInclude,
    });
  } else {
    const activeMembers = await prisma.sphereMember.findMany({
      where: { sphereId: sphere.id, status: "ACTIVE" },
      select: { userId: true },
    });
    const existingMemberUserIds = new Set(conv.participants.map((p) => p.userId));
    const toAdd = activeMembers.filter((m) => !existingMemberUserIds.has(m.userId)).map((m) => m.userId);
    if (actor.type === "user" && !existingMemberUserIds.has(actor.user.id)) {
      toAdd.push(actor.user.id);
    }
    const uniqueToAdd = Array.from(new Set(toAdd));

    const existingPartnerIds = new Set((conv.partnerParticipants ?? []).map((p) => p.partnerId));
    const partnersToAdd: number[] = [];
    if (sphere.partnerId && !existingPartnerIds.has(sphere.partnerId)) partnersToAdd.push(sphere.partnerId);
    if (actor.type === "partner" && !existingPartnerIds.has(actor.partner.id)) partnersToAdd.push(actor.partner.id);
    const uniquePartnersToAdd = Array.from(new Set(partnersToAdd));

    if (uniqueToAdd.length > 0) {
      await prisma.conversationMember.createMany({
        data: uniqueToAdd.map((userId) => ({
          conversationId: conv!.id,
          userId,
        })),
        skipDuplicates: true,
      });
    }
    if (uniquePartnersToAdd.length > 0) {
      await prisma.partnerConversationMember.createMany({
        data: uniquePartnersToAdd.map((partnerId) => ({
          conversationId: conv!.id,
          partnerId,
        })),
        skipDuplicates: true,
      });
    }

    if (uniqueToAdd.length > 0 || uniquePartnersToAdd.length > 0) {
      conv =
        (await prisma.conversation.findUnique({
          where: { id: conv.id },
          include: conversationInclude,
        })) ?? conv;
    }
  }

  ok(
    res,
    serializeConversation(conv, {
      viewerId,
      viewerPartnerId,
      unreadCount: 0,
    }),
  );
});

// ── Sub-routers (Announcements, Milestones & Project Hub) ───────────────────
spheresRouter.use("/:id/announcements", sphereAnnouncementsRouter);
spheresRouter.use("/:id/milestones", sphereMilestonesRouter);
spheresRouter.use("/:id", sphereProjectHubRouter);
