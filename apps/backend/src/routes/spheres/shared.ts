import type { Request } from "express";
import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { resolveSphereId } from "../../lib/sphereLookup.js";
import { sphereInclude } from "../../serializers/sphere.js";
import { notFound } from "../../lib/errors.js";
import { currentActor } from "../../middleware/auth.js";

/** Dynamic expiry filter evaluated at request time (never cached at module load). */
export function notExpiredWhere(now: Date = new Date()): Prisma.SphereWhereInput {
  return {
    OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
  };
}

export async function membershipOf(sphereId: number, userId: number) {
  return prisma.sphereMember.findUnique({
    where: { sphereId_userId: { sphereId, userId } },
    select: { id: true, role: true, status: true, projectRole: true },
  });
}

export function isSphereCreator(
  sphere: { createdById: number | null; partnerId: number | null },
  actor: ReturnType<typeof currentActor>,
): boolean {
  return (
    (actor.type === "user" && sphere.createdById === actor.user.id) ||
    (actor.type === "partner" && sphere.partnerId === actor.partner.id)
  );
}

export async function loadVisibleSphere(req: Request) {
  const id = await resolveSphereId(req.params.id);
  const actor = currentActor(req);

  const sphere = await prisma.sphere.findUnique({ where: { id }, include: sphereInclude });
  if (!sphere) throw notFound("Sphere not found.");

  const membership = actor.type === "user" ? await membershipOf(id, actor.user.id) : null;

  if (sphere.isPrivate && !isSphereCreator(sphere, actor) && membership?.status !== "ACTIVE") {
    throw notFound("Sphere not found.");
  }

  const isMod =
    isSphereCreator(sphere, actor) ||
    (membership?.status === "ACTIVE" && ["ADMIN", "MODERATOR"].includes(membership.role));
  const isActiveMember = isSphereCreator(sphere, actor) || membership?.status === "ACTIVE";

  return {
    sphere,
    membership,
    actor,
    isMod,
    isActiveMember,
    viewerId: actor.type === "user" ? actor.user.id : null,
    viewerPartnerId: actor.type === "partner" ? actor.partner.id : null,
  };
}
