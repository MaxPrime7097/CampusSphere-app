import { Router } from "express";
import { z } from "zod";
import type { MilestoneStatus } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { created, list, ok } from "../../lib/envelope.js";
import { badRequest, forbidden, notFound } from "../../lib/errors.js";
import { httpCache } from "../../lib/cache.js";
import { loadVisibleSphere } from "./shared.js";

export const sphereMilestonesRouter: Router = Router({ mergeParams: true });

const STATUSES = ["todo", "in_progress", "done"] as const;

function parseDate(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) throw badRequest("Invalid due_date.");
  return d;
}

function serializeMilestone(m: {
  id: number;
  sphereId: number;
  title: string;
  description: string;
  dueDate: Date | null;
  position: number;
  status: MilestoneStatus;
  createdAt: Date;
  updatedAt: Date;
  tasks?: Array<{ id: number; isCompleted: boolean; isBlocked: boolean }>;
}) {
  const totalTasks = m.tasks?.length ?? 0;
  const doneTasks = m.tasks?.filter((t) => t.isCompleted).length ?? 0;
  const blockedTasks = m.tasks?.filter((t) => t.isBlocked && !t.isCompleted).length ?? 0;
  return {
    id: m.id,
    sphere_id: m.sphereId,
    title: m.title,
    description: m.description,
    due_date: m.dueDate?.toISOString() ?? null,
    position: m.position,
    status: m.status.toLowerCase(),
    total_tasks: totalTasks,
    done_tasks: doneTasks,
    blocked_tasks: blockedTasks,
    progression: totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : m.status === "DONE" ? 100 : 0,
    created_at: m.createdAt.toISOString(),
    updated_at: m.updatedAt.toISOString(),
  };
}

const createMilestoneSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().max(1000).default(""),
  due_date: z.string().nullable().optional(),
  position: z.number().int().min(0).optional(),
  status: z.enum(STATUSES).default("todo"),
});

const updateMilestoneSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  description: z.string().max(1000).optional(),
  due_date: z.string().nullable().optional(),
  position: z.number().int().min(0).optional(),
  status: z.enum(STATUSES).optional(),
});

sphereMilestonesRouter.get("/", httpCache({ namespace: "spheres", ttlSeconds: 60 }), async (req, res) => {
  const { sphere, isActiveMember } = await loadVisibleSphere(req);
  if (!isActiveMember) throw forbidden("You must be a member of this sphere.");

  const rows = await prisma.sphereMilestone.findMany({
    where: { sphereId: sphere.id },
    include: { tasks: { select: { id: true, isCompleted: true, isBlocked: true } } },
    orderBy: [{ position: "asc" }, { dueDate: "asc" }, { createdAt: "asc" }],
  });

  list(res, rows.map(serializeMilestone));
});

sphereMilestonesRouter.post("/", async (req, res) => {
  const { sphere, isActiveMember } = await loadVisibleSphere(req);
  if (!isActiveMember) throw forbidden("You must be a member of this sphere.");

  const input = createMilestoneSchema.parse(req.body ?? {});
  const nextPosition =
    input.position ??
    (await prisma.sphereMilestone.count({ where: { sphereId: sphere.id } }));

  const row = await prisma.sphereMilestone.create({
    data: {
      sphereId: sphere.id,
      title: input.title,
      description: input.description,
      dueDate: parseDate(input.due_date),
      position: nextPosition,
      status: input.status.toUpperCase() as MilestoneStatus,
    },
    include: { tasks: { select: { id: true, isCompleted: true, isBlocked: true } } },
  });

  created(res, serializeMilestone(row));
});

sphereMilestonesRouter.patch("/:milestoneId/", async (req, res) => {
  const { sphere, isActiveMember } = await loadVisibleSphere(req);
  if (!isActiveMember) throw forbidden("You must be a member of this sphere.");

  const milestoneId = Number(req.params.milestoneId);
  if (!Number.isInteger(milestoneId) || milestoneId <= 0) throw notFound("Milestone not found.");

  const existing = await prisma.sphereMilestone.findFirst({
    where: { id: milestoneId, sphereId: sphere.id },
  });
  if (!existing) throw notFound("Milestone not found.");

  const input = updateMilestoneSchema.parse(req.body ?? {});

  const updated = await prisma.sphereMilestone.update({
    where: { id: existing.id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.due_date !== undefined ? { dueDate: parseDate(input.due_date) } : {}),
      ...(input.position !== undefined ? { position: input.position } : {}),
      ...(input.status !== undefined ? { status: input.status.toUpperCase() as MilestoneStatus } : {}),
    },
    include: { tasks: { select: { id: true, isCompleted: true, isBlocked: true } } },
  });

  ok(res, serializeMilestone(updated));
});

sphereMilestonesRouter.delete("/:milestoneId/", async (req, res) => {
  const { sphere, isActiveMember } = await loadVisibleSphere(req);
  if (!isActiveMember) throw forbidden("You must be a member of this sphere.");

  const milestoneId = Number(req.params.milestoneId);
  if (!Number.isInteger(milestoneId) || milestoneId <= 0) throw notFound("Milestone not found.");

  const existing = await prisma.sphereMilestone.findFirst({
    where: { id: milestoneId, sphereId: sphere.id },
  });
  if (!existing) throw notFound("Milestone not found.");

  await prisma.sphereMilestone.delete({ where: { id: existing.id } });
  ok(res, null, "Milestone deleted.");
});
