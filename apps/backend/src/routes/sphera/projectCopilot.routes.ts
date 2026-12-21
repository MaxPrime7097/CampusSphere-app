/**
 * Sphera Project Copilot routes — mounted under /api/sphera/ (and /api/study/).
 *
 * Endpoints:
 * - GET  /spheres/:sphereId/copilot/artifacts/
 * - POST /spheres/:sphereId/copilot/kickoff/
 * - POST /spheres/:sphereId/copilot/kickoff/apply/
 * - POST /spheres/:sphereId/copilot/audit/
 * - POST /spheres/:sphereId/copilot/defense/
 * - POST /spheres/:sphereId/copilot/meeting-summary/
 */

import { Router } from "express";
import { z } from "zod";
import type { TaskPriority } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { created, list, ok } from "../../lib/envelope.js";
import { badRequest, conflict, notFound } from "../../lib/errors.js";
import { currentUser } from "../../middleware/auth.js";
import { resolveSphereId } from "../../lib/sphereLookup.js";
import { extractText } from "../../services/extraction.js";
import { refundGenerationQuota, reserveGenerationQuota } from "../../middleware/generationQuota.js";
import {
  auditProjectDeliverable,
  generateDefenseCoach,
  generateProjectKickoff,
  KickoffPlanSchema,
  summarizeNotesToMeetingReport,
} from "../../services/ai/projectCopilot.js";
import { assertSphereAccess, assertUsableText, readStoredFile } from "./shared.js";

export const spheraProjectCopilotRouter: Router = Router();

async function extractSphereFileText(sphereId: number, fileId: number): Promise<{ file: { id: number; title: string }; text: string }> {
  const file = await prisma.sphereFile.findFirst({
    where: { id: fileId, sphereId },
    select: { id: true, title: true, fileUrl: true, storageKey: true },
  });
  if (!file) throw notFound("Fichier introuvable dans cette sphère.");

  const buffer = await readStoredFile({ fileUrl: file.fileUrl, storageKey: file.storageKey });
  const filename = file.storageKey || file.fileUrl || file.title;
  const text = await extractText(buffer, filename);
  assertUsableText(text);
  return { file: { id: file.id, title: file.title }, text };
}

// ── List saved AI artifacts for a sphere ────────────────────────────────────

spheraProjectCopilotRouter.get("/spheres/:sphereId/copilot/artifacts/", async (req, res) => {
  const me = currentUser(req);
  const sphereId = await resolveSphereId(req.params.sphereId);
  await assertSphereAccess(sphereId, me.id);

  const artifacts = await prisma.sphereProjectArtifact.findMany({
    where: { sphereId },
    include: {
      sourceFile: { select: { id: true, title: true } },
      createdBy: { select: { id: true, firstName: true, lastName: true, username: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  list(
    res,
    artifacts.map((a) => ({
      id: a.id,
      sphere_id: a.sphereId,
      type: a.type.toLowerCase(),
      title: a.title,
      payload: a.payload,
      source_file: a.sourceFile,
      created_by: a.createdBy
        ? `${a.createdBy.firstName} ${a.createdBy.lastName}`.trim() || a.createdBy.username
        : "Sphera",
      created_at: a.createdAt.toISOString(),
    })),
  );
});

// ── 1. Day-1 Auto-Kickoff (preview plan) ────────────────────────────────────

const kickoffRequestSchema = z.object({
  sphere_file_id: z.number().int().positive().optional(),
  brief_text: z.string().max(50_000).optional(),
  deadline: z.string().nullable().optional(),
});

spheraProjectCopilotRouter.post("/spheres/:sphereId/copilot/kickoff/", async (req, res) => {
  const me = currentUser(req);
  const sphereId = await resolveSphereId(req.params.sphereId);
  await assertSphereAccess(sphereId, me.id);

  const input = kickoffRequestSchema.parse(req.body ?? {});
  const sphere = await prisma.sphere.findUnique({
    where: { id: sphereId },
    select: { id: true, name: true, projectDeadline: true, projectBrief: true, memberCount: true },
  });
  if (!sphere) throw notFound("Sphère introuvable.");

  let sourceText = (input.brief_text ?? "").trim();
  let sourceFileId: number | null = null;
  let sourceTitle = "Cadrage projet";

  if (input.sphere_file_id) {
    const extracted = await extractSphereFileText(sphereId, input.sphere_file_id);
    sourceText = sourceText ? `${sourceText}\n\n---\n\n${extracted.text}` : extracted.text;
    sourceFileId = extracted.file.id;
    sourceTitle = `Cadrage · ${extracted.file.title}`;
  } else if (!sourceText && sphere.projectBrief) {
    sourceText = sphere.projectBrief;
  }

  if (sourceText.length < 30) {
    throw badRequest("Sélectionne le PDF du sujet ou saisis les consignes du projet (min. 30 caractères).");
  }

  await reserveGenerationQuota(me.id, 1);
  try {
    const deadlineIso = input.deadline ?? sphere.projectDeadline?.toISOString() ?? null;
    const plan = await generateProjectKickoff({
      sourceText,
      sphereName: sphere.name,
      deadlineIso,
      memberCount: Math.max(1, sphere.memberCount),
      userId: me.id,
    });

    const artifact = await prisma.sphereProjectArtifact.create({
      data: {
        sphereId,
        type: "AUTO_PLAN",
        title: sourceTitle,
        payload: plan as unknown as object,
        sourceFileId,
        createdById: me.id,
      },
    });

    created(res, { artifact_id: artifact.id, plan });
  } catch (error) {
    await refundGenerationQuota(me.id, 1).catch(() => undefined);
    throw error;
  }
});

// ── 1b. Apply Kickoff Plan (transactionally updates brief + creates milestones & tasks)

const applyKickoffSchema = z.object({
  artifact_id: z.number().int().positive().nullable().optional(),
  plan: KickoffPlanSchema,
  deadline: z.string().nullable().optional(),
  rubric_file_id: z.number().int().positive().nullable().optional(),
  replace_existing_milestones: z.boolean().default(false),
  task_assignments: z.record(z.string(), z.number().int().positive().nullable()).optional(),
});

function normalizeDedupKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

spheraProjectCopilotRouter.post("/spheres/:sphereId/copilot/kickoff/apply/", async (req, res) => {
  const me = currentUser(req);
  const sphereId = await resolveSphereId(req.params.sphereId);
  await assertSphereAccess(sphereId, me.id);

  const input = applyKickoffSchema.parse(req.body ?? {});
  const deadlineDate = input.deadline ? new Date(input.deadline) : undefined;
  if (deadlineDate && Number.isNaN(deadlineDate.getTime())) {
    throw badRequest("Date limite invalide.");
  }

  // Locate target AUTO_PLAN artifact to enforce idempotency across reloads & teammates
  const targetArtifact = input.artifact_id
    ? await prisma.sphereProjectArtifact.findFirst({
        where: { id: input.artifact_id, sphereId, type: "AUTO_PLAN" },
      })
    : await prisma.sphereProjectArtifact.findFirst({
        where: { sphereId, type: "AUTO_PLAN" },
        orderBy: { createdAt: "desc" },
      });

  const existingPayload =
    targetArtifact?.payload && typeof targetArtifact.payload === "object"
      ? (targetArtifact.payload as Record<string, unknown>)
      : null;

  if (existingPayload?._applied_at && !input.replace_existing_milestones) {
    throw conflict("Ce plan a déjà été appliqué à la sphère. Génère un nouveau plan si tu souhaites ajouter de nouvelles étapes.");
  }

  const appliedAtIso = new Date().toISOString();
  const appliedByName = me.username;

  const result = await prisma.$transaction(async (tx) => {
    await tx.sphere.update({
      where: { id: sphereId },
      data: {
        projectBrief: input.plan.brief_summary,
        ...(input.plan.expected_format ? { expectedFormat: input.plan.expected_format } : {}),
        ...(deadlineDate ? { projectDeadline: deadlineDate } : {}),
        ...(input.rubric_file_id ? { pinnedRubricFileId: input.rubric_file_id } : {}),
      },
    });

    if (input.replace_existing_milestones) {
      await tx.sphereMilestone.deleteMany({ where: { sphereId } });
    }

    const existingMilestones = await tx.sphereMilestone.findMany({
      where: { sphereId },
      select: { id: true, title: true, dueDate: true },
      orderBy: { position: "asc" },
    });
    const milestoneByKey = new Map<string, { id: number; title: string; dueDate: Date | null }>();
    for (const em of existingMilestones) {
      milestoneByKey.set(normalizeDedupKey(em.title), em);
    }

    let nextPosition = existingMilestones.length;
    const resolvedMilestones: Array<{ id: number; title: string; dueDate: Date | null }> = [];
    let milestonesCreated = 0;
    let milestonesSkipped = 0;

    for (const m of input.plan.milestones) {
      const key = normalizeDedupKey(m.title);
      const existing = milestoneByKey.get(key);
      if (existing) {
        resolvedMilestones.push(existing);
        milestonesSkipped += 1;
        continue;
      }
      const due = m.due_date ? new Date(m.due_date) : null;
      const ms = await tx.sphereMilestone.create({
        data: {
          sphereId,
          title: m.title,
          description: m.description || "",
          dueDate: due && !Number.isNaN(due.getTime()) ? due : null,
          position: nextPosition++,
          status: "TODO",
        },
        select: { id: true, title: true, dueDate: true },
      });
      milestoneByKey.set(key, ms);
      resolvedMilestones.push(ms);
      milestonesCreated += 1;
    }

    const existingTasks = await tx.task.findMany({
      where: { sphereId },
      select: { title: true },
    });
    const existingTaskKeys = new Set(existingTasks.map((t) => normalizeDedupKey(t.title)));

    // Validate optional task_assignments against active members of this sphere
    const activeMembers = await tx.sphereMember.findMany({
      where: { sphereId, status: "ACTIVE" },
      select: { userId: true },
    });
    const activeMemberIds = new Set(activeMembers.map((m) => m.userId));
    const assignments = input.task_assignments ?? {};

    let tasksCreated = 0;
    let tasksSkipped = 0;

    for (let idx = 0; idx < input.plan.tasks.length; idx += 1) {
      const t = input.plan.tasks[idx];
      const key = normalizeDedupKey(t.title);
      if (existingTaskKeys.has(key)) {
        tasksSkipped += 1;
        continue;
      }
      const targetMs = resolvedMilestones[t.milestone_index] ?? resolvedMilestones[0] ?? null;
      const descParts = [t.description, t.suggested_role ? `Rôle suggéré : ${t.suggested_role}` : ""].filter(Boolean);
      const requestedAssignee = assignments[String(idx)] ?? null;
      const assignedToId = requestedAssignee && activeMemberIds.has(requestedAssignee) ? requestedAssignee : null;
      await tx.task.create({
        data: {
          sphereId,
          title: t.title,
          description: descParts.join("\n"),
          priority: t.priority.toUpperCase() as TaskPriority,
          kanbanStatus: "TODO",
          dueDate: targetMs?.dueDate ?? null,
          milestoneId: targetMs?.id ?? null,
          assignedToId,
          createdById: me.id,
        },
        select: { id: true },
      });
      existingTaskKeys.add(key);
      tasksCreated += 1;
    }

    if (targetArtifact) {
      await tx.sphereProjectArtifact.update({
        where: { id: targetArtifact.id },
        data: {
          payload: {
            ...(existingPayload ?? (input.plan as unknown as Record<string, unknown>)),
            _applied_at: appliedAtIso,
            _applied_by_name: appliedByName,
          } as unknown as object,
        },
      });
    }

    return {
      milestones_created: milestonesCreated,
      milestones_skipped: milestonesSkipped,
      tasks_created: tasksCreated,
      tasks_skipped: tasksSkipped,
      applied_at: appliedAtIso,
      applied_by_name: appliedByName,
    };
  });

  ok(res, result, "Plan appliqué avec succès à la sphère.");
});

// ── 2. Deliverable Audit vs Rubric ──────────────────────────────────────────

const auditRequestSchema = z.object({
  deliverable_file_id: z.number().int().positive(),
  rubric_file_id: z.number().int().positive().nullable().optional(),
});

spheraProjectCopilotRouter.post("/spheres/:sphereId/copilot/audit/", async (req, res) => {
  const me = currentUser(req);
  const sphereId = await resolveSphereId(req.params.sphereId);
  await assertSphereAccess(sphereId, me.id);

  const input = auditRequestSchema.parse(req.body ?? {});
  const sphere = await prisma.sphere.findUnique({
    where: { id: sphereId },
    select: { id: true, name: true, projectBrief: true, pinnedRubricFileId: true },
  });
  if (!sphere) throw notFound("Sphère introuvable.");

  const deliverable = await extractSphereFileText(sphereId, input.deliverable_file_id);
  const rubricId = input.rubric_file_id ?? sphere.pinnedRubricFileId;
  let rubricText = "";
  if (rubricId && rubricId !== input.deliverable_file_id) {
    try {
      const extractedRubric = await extractSphereFileText(sphereId, rubricId);
      rubricText = extractedRubric.text;
    } catch {
      rubricText = "";
    }
  }

  await reserveGenerationQuota(me.id, 1);
  try {
    const audit = await auditProjectDeliverable({
      deliverableText: deliverable.text,
      rubricText,
      briefText: sphere.projectBrief,
      sphereName: sphere.name,
      userId: me.id,
    });

    const artifact = await prisma.sphereProjectArtifact.create({
      data: {
        sphereId,
        type: "AUDIT",
        title: `Audit · ${deliverable.file.title}`,
        payload: audit as unknown as object,
        sourceFileId: deliverable.file.id,
        createdById: me.id,
      },
    });

    created(res, { artifact_id: artifact.id, audit });
  } catch (error) {
    await refundGenerationQuota(me.id, 1).catch(() => undefined);
    throw error;
  }
});

// ── 3. Defense Coach (Speaking plan + Jury Q&A simulation) ──────────────────

const defenseRequestSchema = z.object({
  deliverable_file_id: z.number().int().positive(),
  duration_minutes: z.number().int().min(5).max(90).default(15),
});

spheraProjectCopilotRouter.post("/spheres/:sphereId/copilot/defense/", async (req, res) => {
  const me = currentUser(req);
  const sphereId = await resolveSphereId(req.params.sphereId);
  await assertSphereAccess(sphereId, me.id);

  const input = defenseRequestSchema.parse(req.body ?? {});
  const sphere = await prisma.sphere.findUnique({
    where: { id: sphereId },
    select: {
      id: true,
      name: true,
      members: {
        where: { status: "ACTIVE" },
        include: { user: { select: { firstName: true, lastName: true, username: true } } },
      },
    },
  });
  if (!sphere) throw notFound("Sphère introuvable.");

  const deliverable = await extractSphereFileText(sphereId, input.deliverable_file_id);
  const members = sphere.members.map((m) => ({
    name: `${m.user.firstName} ${m.user.lastName}`.trim() || m.user.username,
    projectRole: m.projectRole || undefined,
  }));

  await reserveGenerationQuota(me.id, 1);
  try {
    const coach = await generateDefenseCoach({
      deliverableText: deliverable.text,
      sphereName: sphere.name,
      durationMinutes: input.duration_minutes,
      members,
      userId: me.id,
    });

    const artifact = await prisma.sphereProjectArtifact.create({
      data: {
        sphereId,
        type: "DEFENSE_COACH",
        title: `Soutenance (${input.duration_minutes} min) · ${deliverable.file.title}`,
        payload: coach as unknown as object,
        sourceFileId: deliverable.file.id,
        createdById: me.id,
      },
    });

    created(res, { artifact_id: artifact.id, coach });
  } catch (error) {
    await refundGenerationQuota(me.id, 1).catch(() => undefined);
    throw error;
  }
});

// ── 4. Raw Notes -> 3-Line Meeting Summary ──────────────────────────────────

const meetingSummarySchema = z.object({
  raw_notes: z.string().trim().min(20).max(20_000),
});

spheraProjectCopilotRouter.post("/spheres/:sphereId/copilot/meeting-summary/", async (req, res) => {
  const me = currentUser(req);
  const sphereId = await resolveSphereId(req.params.sphereId);
  await assertSphereAccess(sphereId, me.id);

  const { raw_notes } = meetingSummarySchema.parse(req.body ?? {});
  const sphere = await prisma.sphere.findUnique({ where: { id: sphereId }, select: { name: true } });
  if (!sphere) throw notFound("Sphère introuvable.");

  await reserveGenerationQuota(me.id, 1);
  try {
    const summary = await summarizeNotesToMeetingReport({
      rawNotes: raw_notes,
      sphereName: sphere.name,
      userId: me.id,
    });
    ok(res, summary);
  } catch (error) {
    await refundGenerationQuota(me.id, 1).catch(() => undefined);
    throw error;
  }
});
