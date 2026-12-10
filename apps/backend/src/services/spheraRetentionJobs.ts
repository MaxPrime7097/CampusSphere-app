/**
 * Sphera Lifecycle & Retention Scheduled Jobs.
 *
 * Two gentle, high-ROI nudges (never spam, strictly deduplicated):
 *   1. Activation J+2: encourages newly registered users (36h–72h old) who haven't
 *      imported their first course yet.
 *   2. Weekly Quota Reset: Monday morning reminder that their 10 free weekly
 *      Sphera generations are recharged (only for students active in the last 30d).
 *
 * Delivery uses the adaptive cascade:
 *   Native Android/iOS Push (FCM) → Web Push (iOS 16.4+ PWA / Desktop) → Resend Email.
 */

import { NotificationType, PushApp } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { createNotification } from "./notifications.js";
import { sendPushToUser } from "./push.js";
import { sendSpheraActivationEmail, sendSpheraWeeklyQuotaEmail } from "./email.js";

function isoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

/**
 * Sends at most ONE activation nudge to students who signed up 36h–72h ago
 * and still have zero StudySessions and zero AnnaleSessions.
 */
export async function sendSpheraActivationNudges(now = new Date()): Promise<number> {
  const utcHour = now.getUTCHours();
  if (utcHour < 8 || utcHour > 18) return 0;

  const minAge = new Date(now.getTime() - 36 * 60 * 60 * 1000);
  const maxAge = new Date(now.getTime() - 72 * 60 * 60 * 1000);

  const candidates = await prisma.user.findMany({
    where: {
      isActive: true,
      dateJoined: { gte: maxAge, lte: minAge },
      studySessions: { none: {} },
      annaleSessions: { none: {} },
    },
    select: {
      id: true,
      email: true,
      firstName: true,
      username: true,
      notificationSetting: true,
    },
    take: 100,
  });

  if (candidates.length === 0) return 0;

  const candidateIds = candidates.map((u) => u.id);
  const existing = await prisma.notification.findMany({
    where: {
      recipientId: { in: candidateIds },
      type: NotificationType.SYSTEM,
    },
    select: { recipientId: true, data: true },
  });

  const alreadyNudged = new Set<number>();
  for (const n of existing) {
    const d = (n.data ?? {}) as Record<string, unknown>;
    if (d.kind === "sphera_activation_nudge") {
      alreadyNudged.add(n.recipientId);
    }
  }

  let sentCount = 0;

  for (const user of candidates) {
    if (alreadyNudged.has(user.id)) continue;
    const allowReminders = user.notificationSetting?.spheraStudyReminders ?? true;
    if (!allowReminders) continue;

    await createNotification({
      type: NotificationType.SYSTEM,
      title: "Importe ton premier cours sur Sphera",
      message: "Un PDF ou une photo de ton cahier suffit pour générer ta première fiche, quiz et audio gratuit.",
      recipientId: user.id,
      skipEmail: true,
      data: {
        kind: "sphera_activation_nudge",
        app: "sphera",
        url: "/create",
      },
    });

    const push = await sendPushToUser(user.id, PushApp.SPHERA, {
      title: "Prêt à tester Sphera ?",
      body: "Importe ton premier cours (PDF ou photo) : fiche, flashcards et quiz prêts en 30s.",
      url: "/create",
      tag: "sphera-activation",
    });

    if (push.sentCount === 0 && user.email) {
      void sendSpheraActivationEmail({
        to: user.email,
        firstName: user.firstName || user.username,
      }).catch((err: unknown) => {
        console.warn(`[sphera-retention] activation email failed for user ${user.id}:`, err);
      });
    }

    sentCount += 1;
  }

  if (sentCount > 0) {
    console.log(`[jobs] sent ${sentCount} Sphera J+2 activation nudge(s)`);
  }
  return sentCount;
}

/**
 * Monday morning reminder that weekly free Sphera generations (10/week) are reset.
 * Targets students who interacted with Sphera within the last 30 days.
 */
export async function sendSpheraWeeklyQuotaReminders(now = new Date()): Promise<number> {
  // Mondays only (UTC day 1), morning window 08:00–12:59 UTC
  if (now.getUTCDay() !== 1) return 0;
  const utcHour = now.getUTCHours();
  if (utcHour < 8 || utcHour > 12) return 0;

  const weekKey = isoWeekKey(now);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const activeUsers = await prisma.user.findMany({
    where: {
      isActive: true,
      OR: [
        { studySessions: { some: { updatedAt: { gte: thirtyDaysAgo } } } },
        { annaleSessions: { some: { createdAt: { gte: thirtyDaysAgo } } } },
        { pushDevices: { some: { app: PushApp.SPHERA, lastActiveAt: { gte: thirtyDaysAgo } } } },
      ],
    },
    select: {
      id: true,
      email: true,
      firstName: true,
      username: true,
      notificationSetting: true,
    },
    take: 250,
  });

  if (activeUsers.length === 0) return 0;

  const userIds = activeUsers.map((u) => u.id);
  const startOfDay = new Date(now);
  startOfDay.setUTCHours(0, 0, 0, 0);

  const existing = await prisma.notification.findMany({
    where: {
      recipientId: { in: userIds },
      type: NotificationType.SYSTEM,
      createdAt: { gte: startOfDay },
    },
    select: { recipientId: true, data: true },
  });

  const alreadySent = new Set<number>();
  for (const n of existing) {
    const d = (n.data ?? {}) as Record<string, unknown>;
    if (d.kind === "sphera_weekly_quota" && d.week_key === weekKey) {
      alreadySent.add(n.recipientId);
    }
  }

  let sentCount = 0;

  for (const user of activeUsers) {
    if (alreadySent.has(user.id)) continue;
    const allowQuota = user.notificationSetting?.spheraWeeklyQuota ?? true;
    if (!allowQuota) continue;

    await createNotification({
      type: NotificationType.SYSTEM,
      title: "Tes 10 générations gratuites sont rechargées ⚡",
      message: "Nouvelle semaine : prépare tes fiches, quiz, flashcards et podcasts audio sur Sphera.",
      recipientId: user.id,
      skipEmail: true,
      data: {
        kind: "sphera_weekly_quota",
        app: "sphera",
        week_key: weekKey,
        url: "/app",
      },
    });

    const push = await sendPushToUser(user.id, PushApp.SPHERA, {
      title: "10 générations offertes rechargées ⚡",
      body: "Ta semaine commence bien : importe un cours ou lance un quiz sur Sphera.",
      url: "/app",
      tag: `sphera-quota-${weekKey}`,
    });

    if (push.sentCount === 0 && user.email) {
      void sendSpheraWeeklyQuotaEmail({
        to: user.email,
        firstName: user.firstName || user.username,
      }).catch((err: unknown) => {
        console.warn(`[sphera-retention] weekly quota email failed for user ${user.id}:`, err);
      });
    }

    sentCount += 1;
  }

  if (sentCount > 0) {
    console.log(`[jobs] sent ${sentCount} Sphera weekly quota reminder(s) for ${weekKey}`);
  }
  return sentCount;
}
