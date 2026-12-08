import { Router } from "express";
import { z } from "zod";
import { NotificationType } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { created, list, ok } from "../../lib/envelope.js";
import { forbidden, notFound } from "../../lib/errors.js";
import { httpCache } from "../../lib/cache.js";
import { createNotification } from "../../services/notifications.js";
import { partnerSelect } from "../../serializers/partner.js";
import { loadVisibleSphere } from "./shared.js";

export const sphereAnnouncementsRouter: Router = Router({ mergeParams: true });

const announcementInclude = {
  author: { select: { id: true, username: true, firstName: true, lastName: true, avatar: true, role: true } },
  partner: { select: partnerSelect },
};

function serializeAnnouncement(row: {
  id: number;
  sphereId: number;
  title: string;
  content: string;
  isPinned: boolean;
  createdAt: Date;
  updatedAt: Date;
  author: { id: number; username: string; firstName: string; lastName: string; avatar: string | null; role: string } | null;
  partner: { id: number; name: string; logo: string | null; slug: string } | null;
}) {
  const author = row.partner
    ? {
        id: `partner:${row.partner.id}`,
        name: row.partner.name,
        avatar: row.partner.logo,
        role: "impact_partner",
      }
    : row.author
      ? {
          id: row.author.id,
          name: `${row.author.firstName} ${row.author.lastName}`.trim() || row.author.username,
          avatar: row.author.avatar,
          role: row.author.role.toLowerCase(),
        }
      : { id: null, name: "Administrateur", avatar: null, role: "admin" };

  return {
    id: row.id,
    sphere_id: row.sphereId,
    title: row.title,
    content: row.content,
    is_pinned: row.isPinned,
    author,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

const createAnnouncementSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(5000),
  is_pinned: z.boolean().default(false),
});

const updateAnnouncementSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  content: z.string().trim().min(1).max(5000).optional(),
  is_pinned: z.boolean().optional(),
});

sphereAnnouncementsRouter.get("/", httpCache({ namespace: "spheres", ttlSeconds: 60 }), async (req, res) => {
  const { sphere, isActiveMember } = await loadVisibleSphere(req);
  if (!isActiveMember) throw forbidden("You must be a member of this sphere.");

  const rows = await prisma.sphereAnnouncement.findMany({
    where: { sphereId: sphere.id },
    include: announcementInclude,
    orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
  });

  list(res, rows.map(serializeAnnouncement));
});

sphereAnnouncementsRouter.post("/", async (req, res) => {
  const { sphere, isMod, actor, viewerId } = await loadVisibleSphere(req);
  if (!isMod) throw forbidden("Only sphere admins or moderators can publish announcements.");

  const input = createAnnouncementSchema.parse(req.body ?? {});

  const row = await prisma.sphereAnnouncement.create({
    data: {
      sphereId: sphere.id,
      authorId: actor.type === "user" ? actor.user.id : null,
      partnerId: actor.type === "partner" ? actor.partner.id : null,
      title: input.title,
      content: input.content,
      isPinned: input.is_pinned,
    },
    include: announcementInclude,
  });

  // Notify active members (non-blocking best effort)
  const activeMembers = await prisma.sphereMember.findMany({
    where: {
      sphereId: sphere.id,
      status: "ACTIVE",
      ...(viewerId !== null ? { userId: { not: viewerId } } : {}),
    },
    select: { userId: true },
  });

  if (activeMembers.length > 0) {
    const sender = row.partner
      ? { id: row.partner.id, username: row.partner.slug, firstName: row.partner.name, lastName: "", avatar: row.partner.logo }
      : row.author
        ? { id: row.author.id, username: row.author.username, firstName: row.author.firstName, lastName: row.author.lastName, avatar: row.author.avatar }
        : undefined;

    await Promise.all(
      activeMembers.map((m) =>
        createNotification({
          type: NotificationType.SPHERE_ANNOUNCEMENT,
          title: `Annonce · ${sphere.name}`,
          message: row.title,
          recipientId: m.userId,
          sender,
          data: { sphere_id: String(sphere.id), announcement_id: String(row.id) },
        }).catch(() => undefined),
      ),
    );
  }

  created(res, serializeAnnouncement(row));
});

sphereAnnouncementsRouter.patch("/:announcementId/", async (req, res) => {
  const { sphere, isMod } = await loadVisibleSphere(req);
  if (!isMod) throw forbidden("Only sphere admins or moderators can edit announcements.");

  const announcementId = Number(req.params.announcementId);
  if (!Number.isInteger(announcementId) || announcementId <= 0) throw notFound("Announcement not found.");

  const existing = await prisma.sphereAnnouncement.findFirst({
    where: { id: announcementId, sphereId: sphere.id },
  });
  if (!existing) throw notFound("Announcement not found.");

  const input = updateAnnouncementSchema.parse(req.body ?? {});

  const updated = await prisma.sphereAnnouncement.update({
    where: { id: existing.id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.content !== undefined ? { content: input.content } : {}),
      ...(input.is_pinned !== undefined ? { isPinned: input.is_pinned } : {}),
    },
    include: announcementInclude,
  });

  ok(res, serializeAnnouncement(updated));
});

sphereAnnouncementsRouter.delete("/:announcementId/", async (req, res) => {
  const { sphere, isMod } = await loadVisibleSphere(req);
  if (!isMod) throw forbidden("Only sphere admins or moderators can delete announcements.");

  const announcementId = Number(req.params.announcementId);
  if (!Number.isInteger(announcementId) || announcementId <= 0) throw notFound("Announcement not found.");

  const existing = await prisma.sphereAnnouncement.findFirst({
    where: { id: announcementId, sphereId: sphere.id },
  });
  if (!existing) throw notFound("Announcement not found.");

  await prisma.sphereAnnouncement.delete({ where: { id: existing.id } });
  ok(res, null, "Announcement deleted.");
});
