import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ok, created } from "../../lib/envelope.js";
import { badRequest } from "../../lib/errors.js";
import { currentUser, requireAuth } from "../../middleware/auth.js";
import { adjustResourceImpact, applyImpactDelta } from "../../services/impact.js";
import { loadVisibleResource } from "./shared.js";

export const resourceInteractionsRouter: Router = Router();

resourceInteractionsRouter.post("/:id/save/", requireAuth, async (req, res) => {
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

resourceInteractionsRouter.post("/:id/view/", requireAuth, async (req, res) => {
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

resourceInteractionsRouter.post("/:id/report/", requireAuth, async (req, res) => {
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

resourceInteractionsRouter.post("/:id/share/", async (req, res) => {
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

resourceInteractionsRouter.post("/:id/impact-rate/", requireAuth, async (req, res) => {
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
