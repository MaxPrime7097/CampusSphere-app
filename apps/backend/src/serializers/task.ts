/**
 * Task serialisation — API_CONTRACT §2 `<Task>`.
 */

import type { Prisma, SphereMemberStatus, SphereRole, Task } from "@prisma/client";
import { serializeUser, userSelect, type SerializableUser } from "./user.js";
import { partnerSelect, serializePartnerAsActor, type SerializablePartner } from "./partner.js";
import { serializeSphere, sphereInclude, type SerializableSphere } from "./sphere.js";

export const taskInclude = {
  assignedTo: { select: userSelect },
  createdBy: { select: userSelect },
  partner: { select: partnerSelect },
  sphere: { include: sphereInclude },
  milestone: { select: { id: true, title: true, dueDate: true, status: true } },
} satisfies Prisma.TaskInclude;

export type SerializableTask = Task & {
  assignedTo: SerializableUser | null;
  createdBy: SerializableUser | null;
  partner: SerializablePartner | null;
  sphere: SerializableSphere;
  milestone?: { id: number; title: string; dueDate: Date | null; status: string } | null;
};

export interface TaskViewerContext {
  viewerId: number | null;
  viewerPartnerId?: number | null;
  /** The viewer's membership in the task's sphere, if any. */
  membership?: { role: SphereRole; status: SphereMemberStatus } | null;
}

/** Derived status, matching Django's `Task.status` property. */
export function taskStatus(task: Pick<Task, "isCompleted" | "dueDate">): "completed" | "overdue" | "pending" {
  if (task.isCompleted) return "completed";
  if (task.dueDate && task.dueDate < new Date()) return "overdue";
  return "pending";
}

export function serializeTask(task: SerializableTask, ctx: TaskViewerContext): Record<string, unknown> {
  const { viewerId, viewerPartnerId = null, membership = null } = ctx;

  const isOwnerPartner = Boolean(viewerPartnerId && task.sphere.partnerId === viewerPartnerId);
  const active = membership?.status === "ACTIVE";
  const isModerator = isOwnerPartner || (active && (membership.role === "ADMIN" || membership.role === "MODERATOR"));
  const isAdmin = isOwnerPartner || (active && membership.role === "ADMIN");
  const isCreator =
    (viewerId !== null && task.createdById !== null && task.createdById === viewerId) ||
    (viewerPartnerId !== null && task.partnerId !== null && task.partnerId === viewerPartnerId);
  const isAssignee = viewerId !== null && task.assignedToId === viewerId;

  const createdByInfo = task.partner
    ? serializePartnerAsActor(task.partner)
    : task.createdBy
      ? serializeUser(task.createdBy, { viewerId })
      : null;

  return {
    id: task.id,
    title: task.title,
    description: task.description,
    assigned_to: task.assignedToId,
    assigned_to_info: task.assignedTo ? serializeUser(task.assignedTo, { viewerId }) : null,
    priority: task.priority.toLowerCase(),
    due_date: task.dueDate?.toISOString() ?? null,
    is_completed: task.isCompleted,
    kanban_status: task.kanbanStatus.toLowerCase(),
    impact_points: task.impactPoints,
    is_blocked: task.isBlocked,
    blocked_reason: task.blockedReason,
    blocked_at: task.blockedAt?.toISOString() ?? null,
    milestone_id: task.milestoneId,
    milestone_title: task.milestone?.title ?? null,
    sphere: task.sphereId,
    sphere_info: serializeSphere(task.sphere, { viewerId, viewerPartnerId, membership }),
    created_by: task.partner ? `partner:${task.partner.id}` : task.createdById,
    created_by_info: createdByInfo,
    partner_id: task.partnerId,
    status: taskStatus(task),
    is_overdue: taskStatus(task) === "overdue",
    can_edit: isCreator || isModerator,
    // Deletion is narrower than editing: creator, or a sphere admin — not a moderator.
    can_delete: isCreator || isAdmin,
    can_complete: isAssignee || isModerator,
    created_at: task.createdAt.toISOString(),
    updated_at: task.updatedAt.toISOString(),
  };
}
