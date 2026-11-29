import type { Request, Response, NextFunction } from "express";
import { prisma } from "../lib/prisma.js";
import { serviceUnavailable } from "../lib/errors.js";
import { getWeekStartDate } from "../lib/weekHelper.js";
import { currentUser } from "./auth.js";

export const WEEKLY_LIMIT = 10;
const FLOAT_EPSILON = 1e-9;

export interface QuotaReservationResult {
  ok: boolean;
  currentCount: number;
  remaining: number;
  resetsOn: string;
}

function nextMondayIso(weekStart: Date): string {
  return new Date(weekStart.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * Middleware enforcing the weekly generation limit (10 generations per week per student).
 * Acts as a fast pre-check before upload buffering / extraction. Fails closed on DB error.
 */
export async function checkGenerationQuota(req: Request, res: Response, next: NextFunction): Promise<void> {
  const user = currentUser(req);
  if (!user || !user.id) {
    res.status(401).json({
      success: false,
      error: "authentication_required",
      message: "Tu dois être connecté pour générer du contenu sur Sphera.",
    });
    return;
  }

  const weekStart = getWeekStartDate();

  try {
    const usage = await prisma.generationUsage.findUnique({
      where: {
        userId_weekStartDate: {
          userId: user.id,
          weekStartDate: weekStart,
        },
      },
    });

    const currentCount = usage?.count ?? 0;
    if (currentCount >= WEEKLY_LIMIT) {
      res.status(429).json({
        success: false,
        error: "weekly_limit_reached",
        message: `Tu as utilisé tes ${WEEKLY_LIMIT} générations Sphera cette semaine. Ça revient lundi prochain !`,
        resetsOn: nextMondayIso(weekStart),
      });
      return;
    }

    res.locals.remainingQuota = Math.max(0, WEEKLY_LIMIT - currentCount);
  } catch (error) {
    console.error("[sphera-quota] checkGenerationQuota DB check failed (failing closed):", error);
    res.status(503).json({
      success: false,
      error: "quota_service_unavailable",
      message: "Le service de quota Sphera est temporairement indisponible. Réessaie dans un instant.",
    });
    return;
  }

  next();
}

/**
 * Atomically reserve `amount` generation units for `userId` within the current week.
 *
 * Uses `INSERT ... ON CONFLICT DO NOTHING` (via createMany skipDuplicates) followed by
 * a conditional atomic `UPDATE ... WHERE count <= WEEKLY_LIMIT - amount`. Under PostgreSQL
 * row locking, concurrent bursts from the same user cannot over-spend the weekly quota.
 * Fails closed (503) if the database is unreachable.
 */
export async function reserveGenerationQuota(
  userId: number,
  amount = 1,
): Promise<QuotaReservationResult> {
  const weekStart = getWeekStartDate();
  const resetsOn = nextMondayIso(weekStart);

  if (!userId || amount <= 0) {
    return { ok: true, currentCount: 0, remaining: WEEKLY_LIMIT, resetsOn };
  }

  try {
    return await prisma.$transaction(async (tx) => {
      await tx.generationUsage.createMany({
        data: [{ userId, weekStartDate: weekStart, count: 0 }],
        skipDuplicates: true,
      });

      const updated = await tx.generationUsage.updateMany({
        where: {
          userId,
          weekStartDate: weekStart,
          count: { lte: WEEKLY_LIMIT - amount + FLOAT_EPSILON },
        },
        data: {
          count: { increment: amount },
        },
      });

      const current = await tx.generationUsage.findUnique({
        where: {
          userId_weekStartDate: {
            userId,
            weekStartDate: weekStart,
          },
        },
        select: { count: true },
      });

      const currentCount = current?.count ?? 0;
      const remaining = Math.max(0, Number((WEEKLY_LIMIT - currentCount).toFixed(4)));

      if (updated.count === 1) {
        return { ok: true, currentCount, remaining, resetsOn };
      }

      return { ok: false, currentCount, remaining, resetsOn };
    });
  } catch (error) {
    console.error("[sphera-quota] reserveGenerationQuota failed (failing closed):", error);
    throw serviceUnavailable("Le service de quota Sphera est temporairement indisponible. Réessaie dans un instant.");
  }
}

/**
 * Refund previously reserved generation units when an AI generation or persistence step fails.
 * Never throws so original route errors are preserved.
 */
export async function refundGenerationQuota(userId: number, amount = 1): Promise<void> {
  if (!userId || amount <= 0) return;
  const weekStart = getWeekStartDate();

  try {
    const decremented = await prisma.generationUsage.updateMany({
      where: {
        userId,
        weekStartDate: weekStart,
        count: { gte: amount - FLOAT_EPSILON },
      },
      data: {
        count: { decrement: amount },
      },
    });

    if (decremented.count === 0) {
      await prisma.generationUsage.updateMany({
        where: {
          userId,
          weekStartDate: weekStart,
          count: { gt: 0, lt: amount },
        },
        data: {
          count: 0,
        },
      });
    }
  } catch (error) {
    console.error("[sphera-quota] Failed to refund generation quota:", error);
  }
}

/**
 * Increment user's weekly generation count after successful generation.
 * Retained for legacy callers; prefer reserveGenerationQuota + refundGenerationQuota.
 */
export async function incrementGenerationQuota(userId: number, amount = 1): Promise<void> {
  if (!userId || amount <= 0) return;
  const weekStart = getWeekStartDate();

  try {
    await prisma.generationUsage.upsert({
      where: {
        userId_weekStartDate: {
          userId,
          weekStartDate: weekStart,
        },
      },
      update: {
        count: { increment: amount },
      },
      create: {
        userId,
        weekStartDate: weekStart,
        count: amount,
      },
    });
  } catch (error) {
    console.error("[sphera-quota] Failed to increment generation quota:", error);
  }
}
