import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { created, list, ok } from "../../lib/envelope.js";
import { badRequest, forbidden, notFound } from "../../lib/errors.js";
import { httpCache } from "../../lib/cache.js";
import { isSafeHttpUrl } from "../../lib/urlSafety.js";
import { partnerSelect } from "../../serializers/partner.js";
import { loadVisibleSphere } from "./shared.js";

export const sphereProjectHubRouter: Router = Router({ mergeParams: true });

// ── Provider detection for external links ───────────────────────────────────

export function detectLinkProvider(rawUrl: string): string {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    if (host.includes("docs.google.com") || host.includes("drive.google.com")) return "gdocs";
    if (host.includes("figma.com")) return "figma";
    if (host.includes("github.com") || host.includes("gitlab.com")) return "github";
    if (host.includes("overleaf.com")) return "overleaf";
    if (host.includes("notion.so") || host.includes("notion.site")) return "notion";
    if (host.includes("canva.com")) return "canva";
    if (host.includes("miro.com")) return "miro";
    return "other";
  } catch {
    return "other";
  }
}

function serializeAuthor(
  user: { id: number; username: string; firstName: string; lastName: string; avatar: string | null } | null,
  partner: { id: number; name: string; logo: string | null } | null,
) {
  if (partner) {
    return { id: `partner:${partner.id}`, name: partner.name, avatar: partner.logo };
  }
  if (user) {
    return {
      id: user.id,
      name: `${user.firstName} ${user.lastName}`.trim() || user.username,
      avatar: user.avatar,
    };
  }
  return { id: null, name: "Membre", avatar: null };
}

// ============================================================================
// 1. EXTERNAL LINKS (Boîte à ressources partagée)
// ============================================================================

const linkInclude = {
  addedBy: { select: { id: true, username: true, firstName: true, lastName: true, avatar: true } },
  partner: { select: partnerSelect },
};

const createLinkSchema = z.object({
  title: z.string().trim().min(1).max(160),
  url: z
    .string()
    .trim()
    .max(2048)
    .refine((v) => isSafeHttpUrl(v), "URL invalide (http/https requis)"),
  category: z.enum(["doc", "design", "code", "reference", "slides", "other"]).default("reference"),
  is_pinned: z.boolean().default(false),
});

const updateLinkSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  url: z
    .string()
    .trim()
    .max(2048)
    .refine((v) => isSafeHttpUrl(v), "URL invalide (http/https requis)")
    .optional(),
  category: z.enum(["doc", "design", "code", "reference", "slides", "other"]).optional(),
  is_pinned: z.boolean().optional(),
});

sphereProjectHubRouter.get("/links/", httpCache({ namespace: "spheres", ttlSeconds: 60 }), async (req, res) => {
  const { sphere, isActiveMember } = await loadVisibleSphere(req);
  if (!isActiveMember) throw forbidden("You must be a member of this sphere.");

  const rows = await prisma.sphereLink.findMany({
    where: { sphereId: sphere.id },
    include: linkInclude,
    orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
  });

  list(
    res,
    rows.map((r) => ({
      id: r.id,
      sphere_id: r.sphereId,
      title: r.title,
      url: r.url,
      provider: r.provider,
      category: r.category,
      is_pinned: r.isPinned,
      added_by: serializeAuthor(r.addedBy, r.partner),
      created_at: r.createdAt.toISOString(),
    })),
  );
});

sphereProjectHubRouter.post("/links/", async (req, res) => {
  const { sphere, isActiveMember, actor } = await loadVisibleSphere(req);
  if (!isActiveMember) throw forbidden("You must be a member of this sphere.");

  const input = createLinkSchema.parse(req.body ?? {});
  const provider = detectLinkProvider(input.url);

  const row = await prisma.sphereLink.create({
    data: {
      sphereId: sphere.id,
      addedById: actor.type === "user" ? actor.user.id : null,
      partnerId: actor.type === "partner" ? actor.partner.id : null,
      title: input.title,
      url: input.url,
      provider,
      category: input.category,
      isPinned: input.is_pinned,
    },
    include: linkInclude,
  });

  created(res, {
    id: row.id,
    sphere_id: row.sphereId,
    title: row.title,
    url: row.url,
    provider: row.provider,
    category: row.category,
    is_pinned: row.isPinned,
    added_by: serializeAuthor(row.addedBy, row.partner),
    created_at: row.createdAt.toISOString(),
  });
});

sphereProjectHubRouter.patch("/links/:linkId/", async (req, res) => {
  const { sphere, isActiveMember } = await loadVisibleSphere(req);
  if (!isActiveMember) throw forbidden("You must be a member of this sphere.");

  const linkId = Number(req.params.linkId);
  if (!Number.isInteger(linkId) || linkId <= 0) throw notFound("Link not found.");

  const existing = await prisma.sphereLink.findFirst({ where: { id: linkId, sphereId: sphere.id } });
  if (!existing) throw notFound("Link not found.");

  const input = updateLinkSchema.parse(req.body ?? {});
  const updated = await prisma.sphereLink.update({
    where: { id: existing.id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.url !== undefined ? { url: input.url, provider: detectLinkProvider(input.url) } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.is_pinned !== undefined ? { isPinned: input.is_pinned } : {}),
    },
    include: linkInclude,
  });

  ok(res, {
    id: updated.id,
    sphere_id: updated.sphereId,
    title: updated.title,
    url: updated.url,
    provider: updated.provider,
    category: updated.category,
    is_pinned: updated.isPinned,
    added_by: serializeAuthor(updated.addedBy, updated.partner),
    created_at: updated.createdAt.toISOString(),
  });
});

sphereProjectHubRouter.delete("/links/:linkId/", async (req, res) => {
  const { sphere, isMod, actor } = await loadVisibleSphere(req);
  const linkId = Number(req.params.linkId);
  if (!Number.isInteger(linkId) || linkId <= 0) throw notFound("Link not found.");

  const existing = await prisma.sphereLink.findFirst({ where: { id: linkId, sphereId: sphere.id } });
  if (!existing) throw notFound("Link not found.");

  const isOwner =
    (actor.type === "user" && existing.addedById === actor.user.id) ||
    (actor.type === "partner" && existing.partnerId === actor.partner.id);
  if (!isOwner && !isMod) throw forbidden("Permission denied.");

  await prisma.sphereLink.delete({ where: { id: existing.id } });
  ok(res, null, "Link deleted.");
});

// ============================================================================
// 2. MINI MEETING NOTES (3-line meeting notes + 1-click Kanban task creation)
// ============================================================================

const noteInclude = {
  author: { select: { id: true, username: true, firstName: true, lastName: true, avatar: true } },
  partner: { select: partnerSelect },
};

const actionItemSchema = z.object({
  title: z.string().trim().min(1).max(200),
  assignee_id: z.number().int().positive().nullable().optional(),
  assignee_name: z.string().max(120).optional(),
  due_date: z.string().nullable().optional(),
  converted_task_id: z.number().int().positive().nullable().optional(),
});

const createNoteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  decisions: z.string().trim().min(1).max(4000),
  action_items: z.array(actionItemSchema).max(25).default([]),
  next_meeting_at: z.string().nullable().optional(),
  is_pinned: z.boolean().default(false),
});

const updateNoteSchema = createNoteSchema.partial();

function parseOptionalDate(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) throw badRequest("Invalid date.");
  return d;
}

sphereProjectHubRouter.get("/meeting-notes/", httpCache({ namespace: "spheres", ttlSeconds: 60 }), async (req, res) => {
  const { sphere, isActiveMember } = await loadVisibleSphere(req);
  if (!isActiveMember) throw forbidden("You must be a member of this sphere.");

  const rows = await prisma.sphereMeetingNote.findMany({
    where: { sphereId: sphere.id },
    include: noteInclude,
    orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
  });

  list(
    res,
    rows.map((r) => ({
      id: r.id,
      sphere_id: r.sphereId,
      title: r.title,
      decisions: r.decisions,
      action_items: Array.isArray(r.actionItems) ? r.actionItems : [],
      next_meeting_at: r.nextMeetingAt?.toISOString() ?? null,
      is_pinned: r.isPinned,
      author: serializeAuthor(r.author, r.partner),
      created_at: r.createdAt.toISOString(),
      updated_at: r.updatedAt.toISOString(),
    })),
  );
});

sphereProjectHubRouter.post("/meeting-notes/", async (req, res) => {
  const { sphere, isActiveMember, actor } = await loadVisibleSphere(req);
  if (!isActiveMember) throw forbidden("You must be a member of this sphere.");

  const input = createNoteSchema.parse(req.body ?? {});

  const row = await prisma.sphereMeetingNote.create({
    data: {
      sphereId: sphere.id,
      authorId: actor.type === "user" ? actor.user.id : null,
      partnerId: actor.type === "partner" ? actor.partner.id : null,
      title: input.title,
      decisions: input.decisions,
      actionItems: input.action_items,
      nextMeetingAt: parseOptionalDate(input.next_meeting_at),
      isPinned: input.is_pinned,
    },
    include: noteInclude,
  });

  created(res, {
    id: row.id,
    sphere_id: row.sphereId,
    title: row.title,
    decisions: row.decisions,
    action_items: Array.isArray(row.actionItems) ? row.actionItems : [],
    next_meeting_at: row.nextMeetingAt?.toISOString() ?? null,
    is_pinned: row.isPinned,
    author: serializeAuthor(row.author, row.partner),
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  });
});

sphereProjectHubRouter.patch("/meeting-notes/:noteId/", async (req, res) => {
  const { sphere, isActiveMember } = await loadVisibleSphere(req);
  if (!isActiveMember) throw forbidden("You must be a member of this sphere.");

  const noteId = Number(req.params.noteId);
  if (!Number.isInteger(noteId) || noteId <= 0) throw notFound("Meeting note not found.");

  const existing = await prisma.sphereMeetingNote.findFirst({ where: { id: noteId, sphereId: sphere.id } });
  if (!existing) throw notFound("Meeting note not found.");

  const input = updateNoteSchema.parse(req.body ?? {});

  const updated = await prisma.sphereMeetingNote.update({
    where: { id: existing.id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.decisions !== undefined ? { decisions: input.decisions } : {}),
      ...(input.action_items !== undefined ? { actionItems: input.action_items } : {}),
      ...(input.next_meeting_at !== undefined ? { nextMeetingAt: parseOptionalDate(input.next_meeting_at) } : {}),
      ...(input.is_pinned !== undefined ? { isPinned: input.is_pinned } : {}),
    },
    include: noteInclude,
  });

  ok(res, {
    id: updated.id,
    sphere_id: updated.sphereId,
    title: updated.title,
    decisions: updated.decisions,
    action_items: Array.isArray(updated.actionItems) ? updated.actionItems : [],
    next_meeting_at: updated.nextMeetingAt?.toISOString() ?? null,
    is_pinned: updated.isPinned,
    author: serializeAuthor(updated.author, updated.partner),
    created_at: updated.createdAt.toISOString(),
    updated_at: updated.updatedAt.toISOString(),
  });
});

sphereProjectHubRouter.delete("/meeting-notes/:noteId/", async (req, res) => {
  const { sphere, isMod, actor } = await loadVisibleSphere(req);
  const noteId = Number(req.params.noteId);
  if (!Number.isInteger(noteId) || noteId <= 0) throw notFound("Meeting note not found.");

  const existing = await prisma.sphereMeetingNote.findFirst({ where: { id: noteId, sphereId: sphere.id } });
  if (!existing) throw notFound("Meeting note not found.");

  const isOwner =
    (actor.type === "user" && existing.authorId === actor.user.id) ||
    (actor.type === "partner" && existing.partnerId === actor.partner.id);
  if (!isOwner && !isMod) throw forbidden("Permission denied.");

  await prisma.sphereMeetingNote.delete({ where: { id: existing.id } });
  ok(res, null, "Meeting note deleted.");
});

sphereProjectHubRouter.post("/meeting-notes/:noteId/create-tasks/", async (req, res) => {
  const { sphere, isActiveMember, actor } = await loadVisibleSphere(req);
  if (!isActiveMember) throw forbidden("You must be a member of this sphere.");

  const noteId = Number(req.params.noteId);
  if (!Number.isInteger(noteId) || noteId <= 0) throw notFound("Meeting note not found.");

  const existing = await prisma.sphereMeetingNote.findFirst({ where: { id: noteId, sphereId: sphere.id } });
  if (!existing) throw notFound("Meeting note not found.");

  const rawItems = Array.isArray(existing.actionItems) ? (existing.actionItems as Array<Record<string, unknown>>) : [];
  if (rawItems.length === 0) throw badRequest("Aucune action à transformer en tâche.");

  const activeMemberIds = new Set(
    (
      await prisma.sphereMember.findMany({
        where: { sphereId: sphere.id, status: "ACTIVE" },
        select: { userId: true },
      })
    ).map((m) => m.userId),
  );

  const createdTasks: Array<{ id: number; title: string }> = [];
  const nextItems = [];

  for (const rawItem of rawItems) {
    const title = String(rawItem.title ?? "").trim();
    const alreadyConverted = Number(rawItem.converted_task_id ?? 0);
    if (!title || alreadyConverted > 0) {
      nextItems.push(rawItem);
      continue;
    }

    const assigneeCandidate = Number(rawItem.assignee_id ?? 0);
    const assignedToId = assigneeCandidate > 0 && activeMemberIds.has(assigneeCandidate) ? assigneeCandidate : null;
    const dueDate = typeof rawItem.due_date === "string" && rawItem.due_date ? parseOptionalDate(rawItem.due_date) : null;

    const task = await prisma.task.create({
      data: {
        sphereId: sphere.id,
        title: title.slice(0, 200),
        description: `Action issue du compte-rendu "${existing.title}"`,
        assignedToId,
        dueDate,
        priority: "MEDIUM",
        kanbanStatus: "TODO",
        createdById: actor.type === "user" ? actor.user.id : null,
        partnerId: actor.type === "partner" ? actor.partner.id : null,
      },
      select: { id: true, title: true },
    });
    createdTasks.push(task);
    nextItems.push({ ...rawItem, converted_task_id: task.id });
  }

  await prisma.sphereMeetingNote.update({
    where: { id: existing.id },
    data: { actionItems: nextItems as unknown as object },
  });

  ok(res, { created_count: createdTasks.length, tasks: createdTasks });
});

// ============================================================================
// 3. END-OF-PROJECT & DEFENSE CHECKLIST
// ============================================================================

const DEFAULT_PROJECT_CHECKLIST: Array<{ section: "review" | "defense"; label: string }> = [
  { section: "review", label: "Harmoniser le style d'écriture et les transitions entre parties" },
  { section: "review", label: "Vérifier l'orthographe, la grammaire et la mise en page globale" },
  { section: "review", label: "Contrôler la bibliographie, les citations et la numérotation des figures" },
  { section: "review", label: "Relire la grille d'évaluation du professeur et vérifier chaque critère" },
  { section: "review", label: "Exporter et tester le livrable final (PDF / dépôt / format attendu)" },
  { section: "defense", label: "Répartir clairement le temps de parole entre tous les membres" },
  { section: "defense", label: "Faire une répétition générale chronométrée de bout en bout" },
  { section: "defense", label: "Préparer les réponses aux questions probables du jury" },
];

const checklistInclude = {
  assignee: { select: { id: true, username: true, firstName: true, lastName: true, avatar: true } },
};

function serializeChecklistItem(item: {
  id: number;
  sphereId: number;
  section: string;
  label: string;
  isChecked: boolean;
  assigneeId: number | null;
  position: number;
  assignee: { id: number; username: string; firstName: string; lastName: string; avatar: string | null } | null;
}) {
  return {
    id: item.id,
    sphere_id: item.sphereId,
    section: item.section,
    label: item.label,
    is_checked: item.isChecked,
    assignee_id: item.assigneeId,
    assignee_info: item.assignee
      ? {
          id: item.assignee.id,
          name: `${item.assignee.firstName} ${item.assignee.lastName}`.trim() || item.assignee.username,
          avatar: item.assignee.avatar,
        }
      : null,
    position: item.position,
  };
}

sphereProjectHubRouter.get("/checklist/", httpCache({ namespace: "spheres", ttlSeconds: 30 }), async (req, res) => {
  const { sphere, isActiveMember } = await loadVisibleSphere(req);
  if (!isActiveMember) throw forbidden("You must be a member of this sphere.");

  let items = await prisma.sphereChecklistItem.findMany({
    where: { sphereId: sphere.id },
    include: checklistInclude,
    orderBy: [{ section: "asc" }, { position: "asc" }, { id: "asc" }],
  });

  // Auto-seed default end-of-project checklist on first access for PROJET spheres
  if (items.length === 0 && sphere.sphereType === "PROJET") {
    await prisma.sphereChecklistItem.createMany({
      data: DEFAULT_PROJECT_CHECKLIST.map((entry, idx) => ({
        sphereId: sphere.id,
        section: entry.section,
        label: entry.label,
        position: idx,
      })),
    });
    items = await prisma.sphereChecklistItem.findMany({
      where: { sphereId: sphere.id },
      include: checklistInclude,
      orderBy: [{ section: "asc" }, { position: "asc" }, { id: "asc" }],
    });
  }

  list(res, items.map(serializeChecklistItem));
});

const createChecklistSchema = z.object({
  section: z.enum(["review", "defense"]).default("review"),
  label: z.string().trim().min(1).max(240),
  assignee_id: z.number().int().positive().nullable().optional(),
});

const updateChecklistSchema = z.object({
  section: z.enum(["review", "defense"]).optional(),
  label: z.string().trim().min(1).max(240).optional(),
  is_checked: z.boolean().optional(),
  assignee_id: z.number().int().positive().nullable().optional(),
});

sphereProjectHubRouter.post("/checklist/", async (req, res) => {
  const { sphere, isActiveMember } = await loadVisibleSphere(req);
  if (!isActiveMember) throw forbidden("You must be a member of this sphere.");

  const input = createChecklistSchema.parse(req.body ?? {});
  const count = await prisma.sphereChecklistItem.count({ where: { sphereId: sphere.id } });

  const item = await prisma.sphereChecklistItem.create({
    data: {
      sphereId: sphere.id,
      section: input.section,
      label: input.label,
      assigneeId: input.assignee_id ?? null,
      position: count,
    },
    include: checklistInclude,
  });

  created(res, serializeChecklistItem(item));
});

sphereProjectHubRouter.patch("/checklist/:itemId/", async (req, res) => {
  const { sphere, isActiveMember } = await loadVisibleSphere(req);
  if (!isActiveMember) throw forbidden("You must be a member of this sphere.");

  const itemId = Number(req.params.itemId);
  if (!Number.isInteger(itemId) || itemId <= 0) throw notFound("Checklist item not found.");

  const existing = await prisma.sphereChecklistItem.findFirst({ where: { id: itemId, sphereId: sphere.id } });
  if (!existing) throw notFound("Checklist item not found.");

  const input = updateChecklistSchema.parse(req.body ?? {});
  const updated = await prisma.sphereChecklistItem.update({
    where: { id: existing.id },
    data: {
      ...(input.section !== undefined ? { section: input.section } : {}),
      ...(input.label !== undefined ? { label: input.label } : {}),
      ...(input.is_checked !== undefined ? { isChecked: input.is_checked } : {}),
      ...(input.assignee_id !== undefined ? { assigneeId: input.assignee_id } : {}),
    },
    include: checklistInclude,
  });

  ok(res, serializeChecklistItem(updated));
});

sphereProjectHubRouter.delete("/checklist/:itemId/", async (req, res) => {
  const { sphere, isActiveMember } = await loadVisibleSphere(req);
  if (!isActiveMember) throw forbidden("You must be a member of this sphere.");

  const itemId = Number(req.params.itemId);
  if (!Number.isInteger(itemId) || itemId <= 0) throw notFound("Checklist item not found.");

  const existing = await prisma.sphereChecklistItem.findFirst({ where: { id: itemId, sphereId: sphere.id } });
  if (!existing) throw notFound("Checklist item not found.");

  await prisma.sphereChecklistItem.delete({ where: { id: existing.id } });
  ok(res, null, "Checklist item deleted.");
});
