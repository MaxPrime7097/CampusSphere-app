/**
 * Tasks — mounted at /api/tasks/. API_CONTRACT §3.6.
 *
 * @status ACTIVE  / <id>/ <id>/complete/ <id>/move/ sphere/<id>/
 * @status UNUSED  <id>/assign/ user/ user/<id>/ — implemented, no client caller
 *
 * Tasks are always sphere-scoped, so every route is gated on active membership of
 * the owning sphere (or owning Impact Partner for partner-owned spheres).
 */

import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { NotificationType, Prisma, type KanbanStatus, type SphereMemberStatus, type SphereRole, type TaskPriority } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { serializeTask, taskInclude } from "../serializers/task.js";
import { ok, created, list, paginate, paginationParams } from "../lib/envelope.js";
import { badRequest, forbidden, notFound } from "../lib/errors.js";
import { resolveSphereId } from "../lib/sphereLookup.js";
import { currentActor, requireActor } from "../middleware/auth.js";

type Actor = ReturnType<typeof currentActor>;
import { createNotification } from "../services/notifications.js";
import { httpCache, autoInvalidate } from "../lib/cache.js";

export const tasksRouter: Router = Router();
tasksRouter.use(requireActor);
tasksRouter.use(autoInvalidate(["tasks", "spheres"]));

const PRIORITIES = ["low", "medium", "high"] as const;
const KANBAN = ["todo", "in_progress", "review", "done"] as const;

type Membership = { role: SphereRole; status: SphereMemberStatus } | null;

async function membershipOf(sphereId: number, userId: number): Promise<Membership> {
  if (!Number.isInteger(sphereId) || sphereId <= 0) return null;
  return prisma.sphereMember.findUnique({
    where: { sphereId_userId: { sphereId, userId } },
    select: { role: true, status: true },
  });
}

const isActive = (m: Membership) => m?.status === "ACTIVE";
const isModerator = (m: Membership) => isActive(m) && (m!.role === "ADMIN" || m!.role === "MODERATOR");
const isAdmin = (m: Membership) => isActive(m) && m!.role === "ADMIN";

/** Sphere ids the caller actively belongs to — the scope of every task listing. */
async function memberSphereIds(userId: number): Promise<number[]> {
  const rows = await prisma.sphereMember.findMany({
    where: { userId, status: "ACTIVE" },
    select: { sphereId: true },
  });
  return rows.map((r) => r.sphereId);
}

/** Sphere ids owned by the partner actor. */
async function ownedPartnerSphereIds(partnerId: number): Promise<number[]> {
  const rows = await prisma.sphere.findMany({
    where: { partnerId },
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

async function isPartnerSphereOwner(sphereId: number, partnerId: number): Promise<boolean> {
  if (!Number.isInteger(sphereId) || sphereId <= 0) return false;
  const row = await prisma.sphere.findFirst({
    where: { id: sphereId, partnerId },
    select: { id: true },
  });
  return Boolean(row);
}

function buildTaskNotificationSender(
  actor: Actor,
  task: {
    partner?: { id: number; slug: string; name: string; logo: string | null } | null;
    createdBy?: { id: number; username: string; firstName: string; lastName: string; avatar: string | null } | null;
  },
) {
  if (actor.type === "partner") {
    return {
      senderName: task.partner?.name || actor.partner.name,
      sender: {
        id: actor.partner.id,
        username: actor.partner.slug,
        firstName: task.partner?.name || actor.partner.name,
        lastName: "",
        avatar: task.partner?.logo ?? null,
      },
    };
  }
  const firstName = task.createdBy?.firstName ?? actor.user.username;
  const lastName = task.createdBy?.lastName ?? "";
  const fullName = `${firstName} ${lastName}`.trim() || actor.user.username;
  return {
    senderName: fullName,
    sender: {
      id: actor.user.id,
      username: actor.user.username,
      firstName,
      lastName,
      avatar: task.createdBy?.avatar ?? null,
    },
  };
}

function taskIdOf(req: Request): number {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw notFound("Task not found.");
  return id;
}

/**
 * Load a task plus the caller's membership/ownership of its sphere.
 * 404 rather than 403 for non-members, so sphere contents are not disclosed.
 */
async function loadTask(req: Request) {
  const actor = currentActor(req);
  const task = await prisma.task.findUnique({ where: { id: taskIdOf(req) }, include: taskInclude });
  if (!task) throw notFound("Task not found.");

  if (actor.type === "partner") {
    if (task.sphere.partnerId !== actor.partner.id) {
      throw notFound("Task not found.");
    }
    return {
      task,
      membership: null as Membership,
      actor,
      viewerId: null as number | null,
      viewerPartnerId: actor.partner.id as number | null,
      isPartnerOwner: true,
    };
  }

  const membership = await membershipOf(task.sphereId, actor.user.id);
  if (!isActive(membership)) throw notFound("Task not found.");

  return {
    task,
    membership,
    actor,
    viewerId: actor.user.id as number | null,
    viewerPartnerId: null as number | null,
    isPartnerOwner: false,
  };
}

function parseDueDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw badRequest("Invalid due_date.", { due_date: ["Invalid date."] });
  return parsed;
}

// ── List / create ───────────────────────────────────────────────────────────

const createSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().default(""),
  sphere: z.number().int().positive(),
  assigned_to: z.number().int().positive().nullable().optional(),
  priority: z.enum(PRIORITIES).default("medium"),
  due_date: z.string().nullable().optional(),
  impact_points: z.number().int().min(0).max(100).default(5),
  kanban_status: z.enum(KANBAN).default("todo"),
  milestone_id: z.number().int().positive().nullable().optional(),
  is_blocked: z.boolean().optional(),
  blocked_reason: z.string().max(300).optional(),
});

tasksRouter.get("/", httpCache({ namespace: "tasks", ttlSeconds: 60 }), async (req, res) => {
  const actor = currentActor(req);
  const { page, pageSize, skip } = paginationParams(req.query as Record<string, unknown>);
  const search = String(req.query.search ?? "").trim();

  const sphereIds =
    actor.type === "partner"
      ? await ownedPartnerSphereIds(actor.partner.id)
      : await memberSphereIds(actor.user.id);

  const where: Prisma.TaskWhereInput = {
    sphereId: { in: sphereIds },
    ...(search
      ? { OR: [{ title: { contains: search, mode: "insensitive" as const } }, { description: { contains: search, mode: "insensitive" as const } }] }
      : {}),
  };

  await listTasksFor(req, res, where, page, pageSize, skip);
});

tasksRouter.post("/", async (req, res) => {
  const input = createSchema.parse(req.body ?? {});
  const actor = currentActor(req);

  let membership: Membership = null;
  if (actor.type === "partner") {
    const owns = await isPartnerSphereOwner(input.sphere, actor.partner.id);
    if (!owns) throw badRequest("You must own this sphere to create tasks.", { sphere: ["Not owner."] });
  } else {
    membership = await membershipOf(input.sphere, actor.user.id);
    if (!isActive(membership)) throw badRequest("You must be a member of this sphere to create tasks.", { sphere: ["Not a member."] });
  }

  if (input.assigned_to) {
    const assignee = await membershipOf(input.sphere, input.assigned_to);
    if (!isActive(assignee)) {
      throw badRequest("Assigned user must be an active member of the sphere.", { assigned_to: ["Not a member."] });
    }
  }

  if (input.milestone_id) {
    const milestone = await prisma.sphereMilestone.findFirst({
      where: { id: input.milestone_id, sphereId: input.sphere },
      select: { id: true },
    });
    if (!milestone) {
      throw badRequest("Milestone does not belong to this sphere.", { milestone_id: ["Invalid milestone."] });
    }
  }

  const viewerId = actor.type === "user" ? actor.user.id : null;
  const viewerPartnerId = actor.type === "partner" ? actor.partner.id : null;

  const task = await prisma.task.create({
    data: {
      title: input.title,
      description: input.description,
      sphereId: input.sphere,
      createdById: viewerId,
      partnerId: viewerPartnerId,
      assignedToId: input.assigned_to ?? null,
      priority: input.priority.toUpperCase() as TaskPriority,
      dueDate: parseDueDate(input.due_date),
      impactPoints: input.impact_points,
      kanbanStatus: input.kanban_status.toUpperCase() as KanbanStatus,
      milestoneId: input.milestone_id ?? null,
      isBlocked: Boolean(input.is_blocked),
      blockedReason: input.is_blocked ? (input.blocked_reason ?? "").trim() : "",
      blockedAt: input.is_blocked ? new Date() : null,
    },
    include: taskInclude,
  });

  if (task.assignedToId && task.assignedToId !== viewerId) {
    const { senderName, sender } = buildTaskNotificationSender(actor, task);
    await createNotification({
      type: NotificationType.TASK_ASSIGNED,
      title: "Nouvelle tâche assignée",
      message: `${senderName} vous a assigné la tâche "${task.title}"`,
      recipientId: task.assignedToId,
      sender,
      data: { task_id: String(task.id), sphere_id: String(task.sphereId) },
    });
  }

  created(res, serializeTask(task, { viewerId, viewerPartnerId, membership }));
});

// ── Filtered listings (before /:id/) ────────────────────────────────────────

async function listTasksFor(
  req: Request,
  res: Response,
  where: Prisma.TaskWhereInput,
  providedPage?: number,
  providedPageSize?: number,
  providedSkip?: number,
) {
  const actor = currentActor(req);
  const viewerId = actor.type === "user" ? actor.user.id : null;
  const viewerPartnerId = actor.type === "partner" ? actor.partner.id : null;
  const defaults = paginationParams(req.query as Record<string, unknown>);
  const page = providedPage ?? defaults.page;
  const pageSize = providedPageSize ?? defaults.pageSize;
  const skip = providedSkip ?? defaults.skip;

  const [total, tasks] = await Promise.all([
    prisma.task.count({ where }),
    prisma.task.findMany({
      where,
      include: taskInclude,
      skip,
      take: pageSize,
      orderBy: [{ isCompleted: "asc" }, { dueDate: "asc" }, { createdAt: "desc" }],
    }),
  ]);

  const memberships = viewerId
    ? await prisma.sphereMember.findMany({
        where: { userId: viewerId, sphereId: { in: tasks.map((t) => t.sphereId) } },
        select: { sphereId: true, role: true, status: true },
      })
    : [];
  const byId = new Map(memberships.map((m) => [m.sphereId, m]));

  list(
    res,
    tasks.map((t) => serializeTask(t, { viewerId, viewerPartnerId, membership: byId.get(t.sphereId) ?? null })),
    paginate(total, page, pageSize),
  );
}

tasksRouter.get("/user/", httpCache({ namespace: "tasks", ttlSeconds: 60 }), async (req, res) => {
  const actor = currentActor(req);
  if (actor.type === "partner") {
    list(res, [], paginate(0, 1, 20));
    return;
  }
  const me = actor.user;
  await listTasksFor(req, res, { assignedToId: me.id, sphereId: { in: await memberSphereIds(me.id) } });
});

tasksRouter.get("/user/:userId/", httpCache({ namespace: "tasks", ttlSeconds: 60 }), async (req, res) => {
  const actor = currentActor(req);
  const sphereIds =
    actor.type === "partner"
      ? await ownedPartnerSphereIds(actor.partner.id)
      : await memberSphereIds(actor.user.id);

  // Scoped to the caller's spheres: you may look at another member's tasks,
  // only within spheres you belong to or own.
  await listTasksFor(req, res, {
    assignedToId: Number(req.params.userId),
    sphereId: { in: sphereIds },
  });
});

tasksRouter.get("/sphere/:sphereId/", httpCache({ namespace: "tasks", ttlSeconds: 60 }), async (req, res) => {
  const actor = currentActor(req);
  const sphereId = await resolveSphereId(req.params.sphereId);

  if (actor.type === "partner") {
    const owns = await isPartnerSphereOwner(sphereId, actor.partner.id);
    if (!owns) throw forbidden("You must own this sphere.");
  } else {
    const membership = await membershipOf(sphereId, actor.user.id);
    if (!isActive(membership)) throw forbidden("You must be a member of this sphere.");
  }

  await listTasksFor(req, res, { sphereId });
});

// ── Detail ──────────────────────────────────────────────────────────────────

const updateSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().optional(),
  assigned_to: z.number().int().positive().nullable().optional(),
  priority: z.enum(PRIORITIES).optional(),
  due_date: z.string().nullable().optional(),
  impact_points: z.number().int().min(0).max(100).optional(),
  kanban_status: z.enum(KANBAN).optional(),
  milestone_id: z.number().int().positive().nullable().optional(),
  is_blocked: z.boolean().optional(),
  blocked_reason: z.string().max(300).optional(),
});

tasksRouter.get("/:id/", httpCache({ namespace: "tasks", ttlSeconds: 60 }), async (req, res) => {
  const { task, membership, viewerId, viewerPartnerId } = await loadTask(req);
  ok(res, serializeTask(task, { viewerId, viewerPartnerId, membership }));
});

async function updateTask(req: Request, res: Response) {
  const { task, membership, actor, viewerId, viewerPartnerId, isPartnerOwner } = await loadTask(req);
  const isCreator =
    (actor.type === "user" && task.createdById === actor.user.id) ||
    (actor.type === "partner" && task.partnerId === actor.partner.id);
  const canModerate = isPartnerOwner || isModerator(membership);

  const input = updateSchema.parse(req.body ?? {});

  // Allow any active sphere member to self-claim an unassigned task or release their own task
  const touchedKeys = Object.keys(input).filter((k) => input[k as keyof typeof input] !== undefined);
  const isSelfAssignmentOnly =
    actor.type === "user" &&
    isActive(membership) &&
    touchedKeys.length === 1 &&
    touchedKeys[0] === "assigned_to" &&
    ((input.assigned_to === actor.user.id && !task.assignedToId) ||
      (input.assigned_to === null && task.assignedToId === actor.user.id));

  if (!isCreator && !canModerate && !isSelfAssignmentOnly) {
    throw forbidden("Only the task creator or a sphere moderator can edit this task.");
  }

  if (input.assigned_to) {
    const assignee = await membershipOf(task.sphereId, input.assigned_to);
    if (!isActive(assignee)) {
      throw badRequest("Assigned user must be an active member of the sphere.", { assigned_to: ["Not a member."] });
    }
  }

  const data: Prisma.TaskUpdateInput = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.description !== undefined) data.description = input.description;
  if (input.priority !== undefined) data.priority = input.priority.toUpperCase() as TaskPriority;
  if (input.due_date !== undefined) data.dueDate = parseDueDate(input.due_date);
  if (input.impact_points !== undefined) data.impactPoints = input.impact_points;
  if (input.milestone_id !== undefined) {
    if (input.milestone_id) {
      const milestone = await prisma.sphereMilestone.findFirst({
        where: { id: input.milestone_id, sphereId: task.sphereId },
        select: { id: true },
      });
      if (!milestone) {
        throw badRequest("Milestone does not belong to this sphere.", { milestone_id: ["Invalid milestone."] });
      }
      data.milestone = { connect: { id: input.milestone_id } };
    } else {
      data.milestone = { disconnect: true };
    }
  }
  if (input.is_blocked !== undefined) {
    data.isBlocked = input.is_blocked;
    data.blockedAt = input.is_blocked ? new Date() : null;
    data.blockedReason = input.is_blocked ? (input.blocked_reason ?? task.blockedReason ?? "").trim() : "";
  } else if (input.blocked_reason !== undefined && task.isBlocked) {
    data.blockedReason = input.blocked_reason.trim();
  }
  if (input.kanban_status !== undefined) {
    const next = input.kanban_status.toUpperCase() as KanbanStatus;
    data.kanbanStatus = next;
    // Keep the boolean and the column in step; the Kanban board writes one and
    // the task list reads the other.
    data.isCompleted = next === "DONE";
    if (next === "DONE") {
      data.isBlocked = false;
      data.blockedAt = null;
    }
  }
  if (input.assigned_to !== undefined) {
    data.assignedTo = input.assigned_to ? { connect: { id: input.assigned_to } } : { disconnect: true };
  }

  const updated = await prisma.task.update({ where: { id: task.id }, data, include: taskInclude });

  if (input.assigned_to && input.assigned_to !== task.assignedToId && input.assigned_to !== viewerId) {
    const { senderName, sender } = buildTaskNotificationSender(actor, updated);
    await createNotification({
      type: NotificationType.TASK_ASSIGNED,
      title: "Nouvelle tâche assignée",
      message: `${senderName} vous a assigné la tâche "${updated.title}"`,
      recipientId: input.assigned_to,
      sender,
      data: { task_id: String(updated.id), sphere_id: String(updated.sphereId) },
    });
  }

  ok(res, serializeTask(updated, { viewerId, viewerPartnerId, membership }));
}

tasksRouter.put("/:id/", updateTask);
tasksRouter.patch("/:id/", updateTask);

tasksRouter.delete("/:id/", async (req, res) => {
  const { task, membership, actor, isPartnerOwner } = await loadTask(req);
  const isCreator =
    (actor.type === "user" && task.createdById === actor.user.id) ||
    (actor.type === "partner" && task.partnerId === actor.partner.id);
  const canAdmin = isPartnerOwner || isAdmin(membership);

  if (!isCreator && !canAdmin) {
    throw forbidden("Only the task creator or a sphere admin can delete this task.");
  }

  await prisma.task.delete({ where: { id: task.id } });
  res.status(204).send();
});

// ── Actions ─────────────────────────────────────────────────────────────────

tasksRouter.post("/:id/complete/", async (req, res) => {
  const { task, membership, actor, viewerId, viewerPartnerId, isPartnerOwner } = await loadTask(req);
  const canModerate = isPartnerOwner || isModerator(membership);
  if ((viewerId === null || task.assignedToId !== viewerId) && !canModerate) {
    throw forbidden("Only the assignee or a sphere moderator can complete this task.");
  }

  if (task.isCompleted) {
    ok(res, serializeTask(task, { viewerId, viewerPartnerId, membership }), "Task is already complete.");
    return;
  }

  const updated = await prisma.task.update({
    where: { id: task.id },
    data: { isCompleted: true, kanbanStatus: "DONE" },
    include: taskInclude,
  });

  if (updated.assignedToId && updated.assignedToId !== viewerId) {
    const { sender } = buildTaskNotificationSender(actor, updated);
    await createNotification({
      type: NotificationType.TASK_COMPLETED,
      title: "Tâche terminée",
      message: `La tâche "${updated.title}" a été marquée comme terminée`,
      recipientId: updated.assignedToId,
      sender,
      data: { task_id: String(updated.id), sphere_id: String(updated.sphereId) },
    });
  }

  ok(res, serializeTask(updated, { viewerId, viewerPartnerId, membership }), "Task completed.");
});

const moveSchema = z.object({ kanban_status: z.enum(KANBAN) });

tasksRouter.patch("/:id/move/", async (req, res) => {
  const { task, membership, actor, viewerId, viewerPartnerId, isPartnerOwner } = await loadTask(req);
  const isCreator =
    (actor.type === "user" && task.createdById === actor.user.id) ||
    (actor.type === "partner" && task.partnerId === actor.partner.id);
  const canModerate = isPartnerOwner || isModerator(membership);

  if ((viewerId === null || task.assignedToId !== viewerId) && !isCreator && !canModerate) {
    throw forbidden("Only the task assignee, creator, or a sphere moderator can move this task.");
  }
  const { kanban_status } = moveSchema.parse(req.body ?? {});

  const next = kanban_status.toUpperCase() as KanbanStatus;
  const updated = await prisma.task.update({
    where: { id: task.id },
    data: {
      kanbanStatus: next,
      isCompleted: next === "DONE",
      ...(next === "DONE" ? { isBlocked: false, blockedAt: null } : {}),
    },
    include: taskInclude,
  });

  ok(res, serializeTask(updated, { viewerId, viewerPartnerId, membership }));
});

const toggleBlockSchema = z.object({
  is_blocked: z.boolean().optional(),
  blocked_reason: z.string().max(300).optional(),
});

tasksRouter.post("/:id/toggle-block/", async (req, res) => {
  const { task, membership, actor, viewerId, viewerPartnerId } = await loadTask(req);
  const input = toggleBlockSchema.parse(req.body ?? {});
  const nextBlocked = input.is_blocked ?? !task.isBlocked;
  const reason = nextBlocked ? (input.blocked_reason ?? "").trim() : "";

  const updated = await prisma.task.update({
    where: { id: task.id },
    data: {
      isBlocked: nextBlocked,
      blockedReason: reason,
      blockedAt: nextBlocked ? new Date() : null,
    },
    include: taskInclude,
  });

  // Notify sphere admins/moderators & assignee (excluding caller) when a task is marked blocked
  if (nextBlocked) {
    const admins = await prisma.sphereMember.findMany({
      where: {
        sphereId: task.sphereId,
        status: "ACTIVE",
        role: { in: ["ADMIN", "MODERATOR"] },
      },
      select: { userId: true },
    });
    const recipientIds = new Set<number>(admins.map((a) => a.userId));
    if (updated.assignedToId) recipientIds.add(updated.assignedToId);
    if (viewerId !== null) recipientIds.delete(viewerId);

    const { senderName, sender } = buildTaskNotificationSender(actor, updated);
    await Promise.all(
      Array.from(recipientIds).map((recipientId) =>
        createNotification({
          type: NotificationType.TASK_BLOCKED,
          title: `Blocage signalé : ${updated.title}`,
          message: reason
            ? `${senderName} a besoin d'aide sur "${updated.title}" : ${reason}`
            : `${senderName} a signalé un blocage sur "${updated.title}"`,
          recipientId,
          sender,
          data: { task_id: String(updated.id), sphere_id: String(updated.sphereId) },
        }),
      ),
    );
  }

  ok(res, serializeTask(updated, { viewerId, viewerPartnerId, membership }));
});

const assignSchema = z.object({
  // [CHANGE] An integer. Django declared this a UUIDField against a 64-bit integer
  // primary key, so the route rejected every valid user id. Unnoticed because no
  // client calls it.
  assigned_to_id: z.number().int().positive().nullable(),
});

tasksRouter.post("/:id/assign/", async (req, res) => {
  const { task, membership, actor, viewerId, viewerPartnerId, isPartnerOwner } = await loadTask(req);
  const canModerate = isPartnerOwner || isModerator(membership);
  if (!canModerate) throw forbidden("Only sphere moderators or admins can assign tasks.");

  const { assigned_to_id: assigneeId } = assignSchema.parse(req.body ?? {});

  if (assigneeId) {
    const assignee = await membershipOf(task.sphereId, assigneeId);
    if (!isActive(assignee)) {
      throw badRequest("User must be an active member of the sphere.", { assigned_to_id: ["Not a member."] });
    }
  }

  const updated = await prisma.task.update({
    where: { id: task.id },
    data: { assignedToId: assigneeId },
    include: taskInclude,
  });

  if (assigneeId && assigneeId !== viewerId) {
    const { senderName, sender } = buildTaskNotificationSender(actor, updated);
    await createNotification({
      type: NotificationType.TASK_ASSIGNED,
      title: "Nouvelle tâche assignée",
      message: `${senderName} vous a assigné la tâche "${updated.title}"`,
      recipientId: assigneeId,
      sender,
      data: { task_id: String(updated.id), sphere_id: String(updated.sphereId) },
    });
  }

  ok(res, serializeTask(updated, { viewerId, viewerPartnerId, membership }));
});
