/**
 * Growth, Referral & Campus Ambassadors Engine.
 *
 * Powers:
 *   - Student referral codes (`MAX7K2`) and Campus Ambassador codes (`SARAH`)
 *   - Attribution capture across Web, Google OAuth, and CampusSphere SSO
 *   - Anti-fraud +3 permanent bonus generations (credited to BOTH referrer & invitee
 *     strictly on the invitee's 1st successful quota-consuming AI generation,
 *     capped at 5 rewarded referrals per month per referrer)
 *   - Lightweight funnel telemetry (`AcquisitionEvent`)
 */

import crypto from "node:crypto";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { deliverSpheraAlert } from "./push.js";

export const REFERRAL_BONUS_AMOUNT = 3;
export const MAX_REWARDED_REFERRALS_PER_MONTH = 5;

const VALID_EVENT_TYPES = new Set([
  "visit",
  "download_click",
  "signup",
  "first_generation",
  "share_view",
  "share_click",
]);

export function normalizeRefCode(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "");
  if (cleaned.length < 2 || cleaned.length > 32) return null;
  return cleaned;
}

export function buildCandidateReferralCode(firstName?: string | null, username?: string | null): string {
  const baseSource = (firstName || username || "SPH")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  const prefix = (baseSource.slice(0, 4) || "SPH").padEnd(3, "X");
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase().slice(0, 4);
  return `${prefix}${suffix}`;
}

export async function ensureUserReferralCode(userId: number): Promise<string> {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { referralCode: true, firstName: true, username: true },
  });
  if (!existing) throw new Error("User not found");
  if (existing.referralCode) return existing.referralCode;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const candidate = buildCandidateReferralCode(existing.firstName, existing.username);
    try {
      const updated = await prisma.user.update({
        where: { id: userId },
        data: { referralCode: candidate },
        select: { referralCode: true },
      });
      if (updated.referralCode) return updated.referralCode;
    } catch {
      // Unique collision — retry with a fresh random suffix
    }
  }

  const fallback = `SPH${userId}${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
  await prisma.user.update({
    where: { id: userId },
    data: { referralCode: fallback },
  });
  return fallback;
}

export interface RefCodeLookupResult {
  valid: boolean;
  code: string;
  kind: "ambassador" | "student" | null;
  inviterName: string | null;
  campus: string | null;
  channel: string | null;
  bonusAmount: number;
}

export async function lookupRefCode(rawCode: string): Promise<RefCodeLookupResult> {
  const code = normalizeRefCode(rawCode);
  if (!code) {
    return {
      valid: false,
      code: "",
      kind: null,
      inviterName: null,
      campus: null,
      channel: null,
      bonusAmount: REFERRAL_BONUS_AMOUNT,
    };
  }

  const ambassador = await prisma.ambassador.findUnique({
    where: { code },
    select: { id: true, code: true, name: true, campus: true, channel: true, isActive: true },
  });
  if (ambassador && ambassador.isActive) {
    return {
      valid: true,
      code: ambassador.code,
      kind: "ambassador",
      inviterName: ambassador.name,
      campus: ambassador.campus || null,
      channel: ambassador.channel || null,
      bonusAmount: REFERRAL_BONUS_AMOUNT,
    };
  }

  const student = await prisma.user.findUnique({
    where: { referralCode: code },
    select: { id: true, firstName: true, username: true, university: true, isActive: true },
  });
  if (student && student.isActive) {
    return {
      valid: true,
      code,
      kind: "student",
      inviterName: student.firstName || student.username,
      campus: student.university || null,
      channel: "referral",
      bonusAmount: REFERRAL_BONUS_AMOUNT,
    };
  }

  return {
    valid: false,
    code,
    kind: null,
    inviterName: null,
    campus: null,
    channel: null,
    bonusAmount: REFERRAL_BONUS_AMOUNT,
  };
}

export interface AttributionClaimInput {
  refCode?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  platform?: string | null;
}

/**
 * Idempotently attaches referral / ambassador / UTM attribution to a newly registered
 * user (works uniformly across email signup, Google OAuth, and CampusSphere SSO).
 */
export async function claimUserAttribution(
  userId: number,
  input: AttributionClaimInput,
): Promise<{ attributed: boolean; ambassadorId: number | null; referredByUserId: number | null }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      dateJoined: true,
      referredByUserId: true,
      ambassadorId: true,
      utmSource: true,
      utmMedium: true,
      utmCampaign: true,
      signupPlatform: true,
    },
  });
  if (!user) {
    return { attributed: false, ambassadorId: null, referredByUserId: null };
  }

  // Only attribute accounts created within the last 7 days so legacy accounts cannot be retroactively claimed
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const isFreshAccount = Date.now() - user.dateJoined.getTime() <= sevenDaysMs;

  const cleanRef = normalizeRefCode(input.refCode);
  const cleanSource = input.utmSource?.trim().slice(0, 80) || null;
  const cleanMedium = input.utmMedium?.trim().slice(0, 80) || null;
  const cleanCampaign = input.utmCampaign?.trim().slice(0, 120) || null;
  const cleanPlatform = input.platform?.trim().slice(0, 40) || null;

  let nextAmbassadorId = user.ambassadorId;
  let nextReferredByUserId = user.referredByUserId;

  if (isFreshAccount && cleanRef && !user.ambassadorId && !user.referredByUserId) {
    const ambassador = await prisma.ambassador.findUnique({
      where: { code: cleanRef },
      select: { id: true, userId: true, isActive: true },
    });
    if (ambassador && ambassador.isActive) {
      nextAmbassadorId = ambassador.id;
      if (ambassador.userId && ambassador.userId !== userId) {
        nextReferredByUserId = ambassador.userId;
      }
    } else {
      const referrer = await prisma.user.findUnique({
        where: { referralCode: cleanRef },
        select: { id: true, isActive: true },
      });
      if (referrer && referrer.isActive && referrer.id !== userId) {
        nextReferredByUserId = referrer.id;
      }
    }
  }

  const updateData: {
    ambassadorId?: number | null;
    referredByUserId?: number | null;
    utmSource?: string | null;
    utmMedium?: string | null;
    utmCampaign?: string | null;
    signupPlatform?: string | null;
  } = {};

  if (nextAmbassadorId !== user.ambassadorId) updateData.ambassadorId = nextAmbassadorId;
  if (nextReferredByUserId !== user.referredByUserId) updateData.referredByUserId = nextReferredByUserId;
  if (isFreshAccount && cleanSource && !user.utmSource) updateData.utmSource = cleanSource;
  if (isFreshAccount && cleanMedium && !user.utmMedium) updateData.utmMedium = cleanMedium;
  if (isFreshAccount && cleanCampaign && !user.utmCampaign) updateData.utmCampaign = cleanCampaign;
  if (isFreshAccount && cleanPlatform && !user.signupPlatform) updateData.signupPlatform = cleanPlatform;

  if (Object.keys(updateData).length > 0) {
    await prisma.user.update({
      where: { id: userId },
      data: updateData,
    });
  }

  // Record a single deduplicated `signup` event per fresh account
  if (isFreshAccount) {
    const existingSignup = await prisma.acquisitionEvent.findFirst({
      where: { userId, eventType: "signup" },
      select: { id: true },
    });
    if (!existingSignup) {
      await prisma.acquisitionEvent.create({
        data: {
          eventType: "signup",
          refCode: cleanRef,
          ambassadorId: nextAmbassadorId,
          userId,
          utmSource: updateData.utmSource ?? user.utmSource ?? (cleanRef ? "referral" : null),
          utmMedium: updateData.utmMedium ?? user.utmMedium,
          utmCampaign: updateData.utmCampaign ?? user.utmCampaign,
          platform: updateData.signupPlatform ?? user.signupPlatform,
        },
      });
    }
  }

  return {
    attributed: Boolean(nextAmbassadorId || nextReferredByUserId || Object.keys(updateData).length > 0),
    ambassadorId: nextAmbassadorId,
    referredByUserId: nextReferredByUserId,
  };
}

export interface RecordEventInput {
  eventType: string;
  refCode?: string | null;
  userId?: number | null;
  sessionHash?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  platform?: string | null;
  path?: string | null;
}

export async function recordAcquisitionEvent(input: RecordEventInput): Promise<boolean> {
  if (!VALID_EVENT_TYPES.has(input.eventType)) return false;

  const cleanRef = normalizeRefCode(input.refCode);
  const cleanSession = input.sessionHash?.trim().slice(0, 64) || null;

  // Deduplicate visits & share views per browser session within 6 hours
  if (cleanSession && (input.eventType === "visit" || input.eventType === "share_view")) {
    const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000);
    const recent = await prisma.acquisitionEvent.findFirst({
      where: {
        eventType: input.eventType,
        sessionHash: cleanSession,
        refCode: cleanRef,
        path: input.path?.slice(0, 200) || null,
        createdAt: { gte: sixHoursAgo },
      },
      select: { id: true },
    });
    if (recent) return false;
  }

  let ambassadorId: number | null = null;
  if (cleanRef) {
    const amb = await prisma.ambassador.findUnique({
      where: { code: cleanRef },
      select: { id: true, isActive: true },
    });
    if (amb?.isActive) ambassadorId = amb.id;
  }

  await prisma.acquisitionEvent.create({
    data: {
      eventType: input.eventType,
      refCode: cleanRef,
      ambassadorId,
      userId: input.userId ?? null,
      sessionHash: cleanSession,
      utmSource: input.utmSource?.trim().slice(0, 80) || null,
      utmMedium: input.utmMedium?.trim().slice(0, 80) || null,
      utmCampaign: input.utmCampaign?.trim().slice(0, 120) || null,
      platform: input.platform?.trim().slice(0, 40) || null,
      path: input.path?.trim().slice(0, 200) || null,
    },
  });

  return true;
}

/**
 * Pure helper computing whether a referrer can receive another monthly referral bonus.
 */
export function canGrantReferrerBonus(rewardedThisMonth: number): boolean {
  return rewardedThisMonth < MAX_REWARDED_REFERRALS_PER_MONTH;
}

/**
 * Called right after a student finishes a quota-consuming AI generation.
 *   1. Records their `first_generation` funnel activation event once.
 *   2. If they were invited by a student or ambassador, atomically grants
 *      +3 permanent bonus generations to BOTH the invitee and (up to 5/month)
 *      the referrer, then notifies the referrer via push!
 */
export async function grantFirstGenerationReferralBonus(userId: number): Promise<{
  activatedNow: boolean;
  bonusGranted: boolean;
}> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      firstName: true,
      username: true,
      referredByUserId: true,
      ambassadorId: true,
      utmSource: true,
      utmMedium: true,
      utmCampaign: true,
      signupPlatform: true,
      ambassador: { select: { code: true, userId: true } },
    },
  });
  if (!user) return { activatedNow: false, bonusGranted: false };

  let activatedNow = false;
  const existingFirstGen = await prisma.acquisitionEvent.findFirst({
    where: { userId, eventType: "first_generation" },
    select: { id: true },
  });
  if (!existingFirstGen) {
    activatedNow = true;
    await prisma.acquisitionEvent
      .create({
        data: {
          eventType: "first_generation",
          refCode: user.ambassador?.code ?? null,
          ambassadorId: user.ambassadorId,
          userId,
          utmSource: user.utmSource,
          utmMedium: user.utmMedium,
          utmCampaign: user.utmCampaign,
          platform: user.signupPlatform,
        },
      })
      .catch(() => {});
  }

  // Case A: invited by an Ambassador without a linked User account — still reward the invitee once!
  const referrerId = user.referredByUserId;
  if (!referrerId) {
    if (activatedNow && user.ambassadorId) {
      await prisma.user
        .update({
          where: { id: userId },
          data: { bonusGenerations: { increment: REFERRAL_BONUS_AMOUNT } },
        })
        .catch(() => {});
      return { activatedNow, bonusGranted: true };
    }
    return { activatedNow, bonusGranted: false };
  }

  if (referrerId === userId) {
    return { activatedNow, bonusGranted: false };
  }

  // Check if invitee was already rewarded
  const existingReward = await prisma.referralReward.findUnique({
    where: { inviteeUserId: userId },
    select: { id: true },
  });
  if (existingReward) {
    return { activatedNow, bonusGranted: false };
  }

  const now = new Date();
  const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  let referrerRewarded = false;
  try {
    await prisma.$transaction(async (tx) => {
      const monthlyCount = await tx.referralReward.count({
        where: {
          referrerUserId: referrerId,
          status: "GRANTED",
          createdAt: { gte: startOfMonth },
        },
      });

      const allowReferrer = canGrantReferrerBonus(monthlyCount);
      referrerRewarded = allowReferrer;

      // Unique constraint on inviteeUserId guarantees idempotency under concurrent requests
      await tx.referralReward.create({
        data: {
          referrerUserId: referrerId,
          inviteeUserId: userId,
          bonusAmount: REFERRAL_BONUS_AMOUNT,
          status: allowReferrer ? "GRANTED" : "CAPPED",
        },
      });

      // Always reward the invitee on their 1st course
      await tx.user.update({
        where: { id: userId },
        data: { bonusGenerations: { increment: REFERRAL_BONUS_AMOUNT } },
      });

      if (allowReferrer) {
        await tx.user.update({
          where: { id: referrerId },
          data: { bonusGenerations: { increment: REFERRAL_BONUS_AMOUNT } },
        });
      }
    });
  } catch {
    // Unique violation (race condition) — already granted
    return { activatedNow, bonusGranted: false };
  }

  if (referrerRewarded) {
    const inviteeLabel = user.firstName || user.username || "Ton ami";
    void deliverSpheraAlert({
      userId: referrerId,
      category: "weeklyQuota",
      title: `+${REFERRAL_BONUS_AMOUNT} générations offertes 🎉`,
      body: `${inviteeLabel} vient de créer son 1er cours grâce à ton lien Sphera ! Tes ${REFERRAL_BONUS_AMOUNT} générations bonus sont ajoutées.`,
      url: "/app",
      tag: `sphera-referral-${userId}`,
      emailFallback: false,
    }).catch(() => {});
  }

  return { activatedNow, bonusGranted: true };
}

export async function getUserGrowthSummary(userId: number) {
  const code = await ensureUserReferralCode(userId);
  const now = new Date();
  const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  const [user, totalInvited, totalRewards, rewardedThisMonth] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        bonusGenerations: true,
        referredBy: { select: { firstName: true, username: true } },
        ambassador: { select: { name: true, code: true } },
      },
    }),
    prisma.user.count({ where: { referredByUserId: userId } }),
    prisma.referralReward.aggregate({
      where: { referrerUserId: userId, status: "GRANTED" },
      _count: { id: true },
      _sum: { bonusAmount: true },
    }),
    prisma.referralReward.count({
      where: {
        referrerUserId: userId,
        status: "GRANTED",
        createdAt: { gte: startOfMonth },
      },
    }),
  ]);

  const spheraBase = env.spheraUrl.replace(/\/$/, "");
  const shareUrl = `${spheraBase}/?ref=${encodeURIComponent(code)}`;
  const whatsappText = `Je révise mes cours avec Sphera (fiches, quiz, flashcards et podcasts audio en 30s à partir d'un PDF ou d'une photo de cahier). Utilise mon lien pour avoir +${REFERRAL_BONUS_AMOUNT} générations gratuites en bonus 👉 ${shareUrl}`;

  return {
    referral_code: code,
    share_url: shareUrl,
    whatsapp_url: `https://wa.me/?text=${encodeURIComponent(whatsappText)}`,
    bonus_generations: Number((user?.bonusGenerations ?? 0).toFixed(2)),
    bonus_per_referral: REFERRAL_BONUS_AMOUNT,
    monthly_cap: MAX_REWARDED_REFERRALS_PER_MONTH,
    rewarded_this_month: rewardedThisMonth,
    remaining_rewards_this_month: Math.max(0, MAX_REWARDED_REFERRALS_PER_MONTH - rewardedThisMonth),
    total_invited: totalInvited,
    total_activated: totalRewards._count.id,
    total_bonus_earned: Number((totalRewards._sum.bonusAmount ?? 0).toFixed(2)),
    referred_by_name: user?.ambassador?.name || user?.referredBy?.firstName || user?.referredBy?.username || null,
  };
}
