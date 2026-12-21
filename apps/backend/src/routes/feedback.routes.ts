/**
 * In-app Help Center feedback, bug reports, ratings & testimonials.
 * Mounted at /api/feedback/.
 *
 * Shared by both CampusSphere (CAMPUS) and Sphera (SPHERA) apps, and managed
 * from the unified Support & Feedback admin inbox.
 */

import { Router } from "express";
import { z } from "zod";
import { FeedbackApp, FeedbackCategory, FeedbackStatus, type Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { created, list, ok, paginate, paginationParams } from "../lib/envelope.js";
import { notFound } from "../lib/errors.js";
import { currentUser, requireAdmin, requireAuth } from "../middleware/auth.js";

export const feedbackRouter: Router = Router();

const APP_MAP: Record<string, FeedbackApp> = {
  campus: FeedbackApp.CAMPUS,
  sphera: FeedbackApp.SPHERA,
};

const CATEGORY_MAP: Record<string, FeedbackCategory> = {
  bug: FeedbackCategory.BUG,
  idea: FeedbackCategory.IDEA,
  ux: FeedbackCategory.UX,
  support: FeedbackCategory.SUPPORT,
  other: FeedbackCategory.OTHER,
};

const STATUS_MAP: Record<string, FeedbackStatus> = {
  new: FeedbackStatus.NEW,
  in_progress: FeedbackStatus.IN_PROGRESS,
  resolved: FeedbackStatus.RESOLVED,
  archived: FeedbackStatus.ARCHIVED,
};

const feedbackUserSelect = {
  id: true,
  username: true,
  firstName: true,
  lastName: true,
  email: true,
  avatar: true,
  university: true,
  faculty: true,
  isVerified: true,
} as const;

type FeedbackUserSummary = {
  id: number;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  avatar: string | null;
  university: string;
  faculty: string;
  isVerified: boolean;
};

function serializeUserBrief(u: FeedbackUserSummary | null) {
  if (!u) return null;
  const fullName = `${u.firstName} ${u.lastName}`.trim() || u.username;
  return {
    id: u.id,
    username: u.username,
    name: fullName,
    email: u.email,
    avatar: u.avatar,
    university: u.university,
    faculty: u.faculty,
    is_verified: u.isVerified,
  };
}

function serializeFeedback(item: {
  id: number;
  userId: number | null;
  name: string;
  email: string;
  app: FeedbackApp;
  category: FeedbackCategory;
  subject: string;
  message: string;
  pageUrl: string;
  appVersion: string;
  userAgent: string;
  status: FeedbackStatus;
  adminNote: string;
  createdAt: Date;
  updatedAt: Date;
  user?: FeedbackUserSummary | null;
}) {
  return {
    id: item.id,
    user_id: item.userId,
    user: serializeUserBrief(item.user ?? null),
    name: item.name || (item.user ? `${item.user.firstName} ${item.user.lastName}`.trim() || item.user.username : ""),
    email: item.email || item.user?.email || "",
    app: item.app.toLowerCase(),
    category: item.category.toLowerCase(),
    subject: item.subject,
    message: item.message,
    page_url: item.pageUrl,
    app_version: item.appVersion,
    user_agent: item.userAgent,
    status: item.status.toLowerCase(),
    admin_note: item.adminNote,
    created_at: item.createdAt.toISOString(),
    updated_at: item.updatedAt.toISOString(),
  };
}

function serializeReview(review: {
  id: number;
  userId: number;
  app: FeedbackApp;
  rating: number;
  comment: string;
  allowPublicTestimonial: boolean;
  isFeatured: boolean;
  isRead: boolean;
  createdAt: Date;
  updatedAt: Date;
  user?: FeedbackUserSummary | null;
}) {
  return {
    id: review.id,
    user_id: review.userId,
    user: serializeUserBrief(review.user ?? null),
    app: review.app.toLowerCase(),
    rating: review.rating,
    comment: review.comment,
    allow_public_testimonial: review.allowPublicTestimonial,
    is_featured: review.isFeatured,
    is_read: review.isRead,
    created_at: review.createdAt.toISOString(),
    updated_at: review.updatedAt.toISOString(),
  };
}

// ── User-facing routes ──────────────────────────────────────────────────────

const submitFeedbackSchema = z.object({
  app: z.enum(["campus", "sphera"]).default("campus"),
  category: z.enum(["bug", "idea", "ux", "support", "other"]).default("idea"),
  subject: z.string().trim().max(200).optional().default(""),
  message: z.string().trim().min(3, "Veuillez décrire votre retour (au moins 3 caractères).").max(4000),
  name: z.string().trim().max(150).optional().default(""),
  email: z.string().trim().email().optional().or(z.literal("")),
  page_url: z.string().trim().max(500).optional().default(""),
  app_version: z.string().trim().max(50).optional().default(""),
  user_agent: z.string().trim().max(500).optional().default(""),
});

/** POST /api/feedback/ — Submit an in-app bug report, idea, or support feedback. */
feedbackRouter.post("/", async (req, res) => {
  const input = submitFeedbackSchema.parse(req.body ?? {});

  let userId: number | null = null;
  let resolvedName = input.name;
  let resolvedEmail = (input.email || "").toLowerCase();

  if (req.user?.id) {
    const dbUser = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { id: true, firstName: true, lastName: true, username: true, email: true },
    });
    if (dbUser) {
      userId = dbUser.id;
      if (!resolvedName) {
        resolvedName = `${dbUser.firstName} ${dbUser.lastName}`.trim() || dbUser.username;
      }
      if (!resolvedEmail) {
        resolvedEmail = dbUser.email;
      }
    }
  }

  const record = await prisma.appFeedback.create({
    data: {
      userId,
      name: resolvedName,
      email: resolvedEmail,
      app: APP_MAP[input.app],
      category: CATEGORY_MAP[input.category],
      subject: input.subject,
      message: input.message,
      pageUrl: input.page_url,
      appVersion: input.app_version,
      userAgent: input.user_agent || String(req.header("user-agent") ?? "").slice(0, 500),
    },
    include: { user: { select: feedbackUserSelect } },
  });

  created(res, serializeFeedback(record), "Merci pour votre retour !");
});

/** GET /api/feedback/my-review/?app=campus|sphera — Fetch current user's rating/testimonial. */
feedbackRouter.get("/my-review/", requireAuth, async (req, res) => {
  const me = currentUser(req);
  const rawApp = String(req.query.app ?? "campus").toLowerCase();
  const app = APP_MAP[rawApp] ?? FeedbackApp.CAMPUS;

  const review = await prisma.appReview.findUnique({
    where: { userId_app: { userId: me.id, app } },
    include: { user: { select: feedbackUserSelect } },
  });

  ok(res, review ? serializeReview(review) : null);
});

const submitReviewSchema = z.object({
  app: z.enum(["campus", "sphera"]).default("campus"),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).optional().default(""),
  allow_public_testimonial: z.boolean().optional().default(false),
});

/** POST /api/feedback/review/ — Create or update current user's app rating & testimonial. */
feedbackRouter.post("/review/", requireAuth, async (req, res) => {
  const me = currentUser(req);
  const input = submitReviewSchema.parse(req.body ?? {});
  const app = APP_MAP[input.app];

  const review = await prisma.appReview.upsert({
    where: { userId_app: { userId: me.id, app } },
    create: {
      userId: me.id,
      app,
      rating: input.rating,
      comment: input.comment,
      allowPublicTestimonial: input.allow_public_testimonial,
      isRead: false,
    },
    update: {
      rating: input.rating,
      comment: input.comment,
      allowPublicTestimonial: input.allow_public_testimonial,
      isRead: false,
    },
    include: { user: { select: feedbackUserSelect } },
  });

  ok(res, serializeReview(review), "Merci pour votre note !");
});

// ── Admin routes ────────────────────────────────────────────────────────────

/** GET /api/feedback/admin/summary/ — KPIs for the unified Support & Feedback admin page. */
feedbackRouter.get("/admin/summary/", requireAuth, requireAdmin, async (_req, res) => {
  const [
    totalFeedbacks,
    newFeedbacks,
    totalReviews,
    unreadReviews,
    publicTestimonials,
    featuredReviews,
    overallAgg,
    campusAgg,
    spheraAgg,
    groupedRatings,
  ] = await Promise.all([
    prisma.appFeedback.count(),
    prisma.appFeedback.count({ where: { status: FeedbackStatus.NEW } }),
    prisma.appReview.count(),
    prisma.appReview.count({ where: { isRead: false } }),
    prisma.appReview.count({ where: { allowPublicTestimonial: true, comment: { not: "" } } }),
    prisma.appReview.count({ where: { isFeatured: true } }),
    prisma.appReview.aggregate({ _avg: { rating: true } }),
    prisma.appReview.aggregate({ where: { app: FeedbackApp.CAMPUS }, _avg: { rating: true }, _count: { id: true } }),
    prisma.appReview.aggregate({ where: { app: FeedbackApp.SPHERA }, _avg: { rating: true }, _count: { id: true } }),
    prisma.appReview.groupBy({ by: ["rating"], _count: { id: true } }),
  ]);

  const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const row of groupedRatings) {
    if (row.rating >= 1 && row.rating <= 5) {
      distribution[row.rating] = row._count.id;
    }
  }

  ok(res, {
    total_feedbacks: totalFeedbacks,
    new_feedbacks: newFeedbacks,
    total_reviews: totalReviews,
    unread_reviews: unreadReviews,
    public_testimonials: publicTestimonials,
    featured_reviews: featuredReviews,
    average_rating: overallAgg._avg.rating ? Number(overallAgg._avg.rating.toFixed(2)) : 0,
    campus_average_rating: campusAgg._avg.rating ? Number(campusAgg._avg.rating.toFixed(2)) : 0,
    campus_review_count: campusAgg._count.id,
    sphera_average_rating: spheraAgg._avg.rating ? Number(spheraAgg._avg.rating.toFixed(2)) : 0,
    sphera_review_count: spheraAgg._count.id,
    rating_distribution: distribution,
  });
});

/** GET /api/feedback/admin/items/ — List in-app feedbacks & bug reports. */
feedbackRouter.get("/admin/items/", requireAuth, requireAdmin, async (req, res) => {
  const { page, pageSize, skip } = paginationParams(req.query as Record<string, unknown>);
  const search = String(req.query.search ?? "").trim();
  const appParam = String(req.query.app ?? "").toLowerCase();
  const categoryParam = String(req.query.category ?? "").toLowerCase();
  const statusParam = String(req.query.status ?? "").toLowerCase();

  const where: Prisma.AppFeedbackWhereInput = {
    ...(APP_MAP[appParam] ? { app: APP_MAP[appParam] } : {}),
    ...(CATEGORY_MAP[categoryParam] ? { category: CATEGORY_MAP[categoryParam] } : {}),
    ...(STATUS_MAP[statusParam] ? { status: STATUS_MAP[statusParam] } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
            { subject: { contains: search, mode: "insensitive" } },
            { message: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, items] = await Promise.all([
    prisma.appFeedback.count({ where }),
    prisma.appFeedback.findMany({
      where,
      include: { user: { select: feedbackUserSelect } },
      skip,
      take: pageSize,
      orderBy: { createdAt: "desc" },
    }),
  ]);

  list(res, items.map(serializeFeedback), paginate(total, page, pageSize));
});

const patchFeedbackSchema = z.object({
  status: z.enum(["new", "in_progress", "resolved", "archived"]).optional(),
  admin_note: z.string().max(2000).optional(),
});

/** PATCH /api/feedback/admin/items/:id/ — Update feedback status or admin note. */
feedbackRouter.patch("/admin/items/:id/", requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw notFound("Feedback introuvable.");

  const input = patchFeedbackSchema.parse(req.body ?? {});
  const existing = await prisma.appFeedback.findUnique({ where: { id } });
  if (!existing) throw notFound("Feedback introuvable.");

  const updated = await prisma.appFeedback.update({
    where: { id },
    data: {
      ...(input.status ? { status: STATUS_MAP[input.status] } : {}),
      ...(input.admin_note !== undefined ? { adminNote: input.admin_note } : {}),
    },
    include: { user: { select: feedbackUserSelect } },
  });

  ok(res, serializeFeedback(updated), "Feedback mis à jour.");
});

/** DELETE /api/feedback/admin/items/:id/ — Delete a feedback item. */
feedbackRouter.delete("/admin/items/:id/", requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw notFound("Feedback introuvable.");

  const existing = await prisma.appFeedback.findUnique({ where: { id } });
  if (!existing) throw notFound("Feedback introuvable.");

  await prisma.appFeedback.delete({ where: { id } });
  ok(res, null, "Feedback supprimé.");
});

/** GET /api/feedback/admin/reviews/ — List app ratings & testimonials. */
feedbackRouter.get("/admin/reviews/", requireAuth, requireAdmin, async (req, res) => {
  const { page, pageSize, skip } = paginationParams(req.query as Record<string, unknown>);
  const search = String(req.query.search ?? "").trim();
  const appParam = String(req.query.app ?? "").toLowerCase();
  const ratingNum = Number(req.query.rating);
  const testimonialOnly = String(req.query.testimonial_only ?? "").toLowerCase() === "true";
  const featuredOnly = String(req.query.featured ?? "").toLowerCase() === "true";

  const where: Prisma.AppReviewWhereInput = {
    ...(APP_MAP[appParam] ? { app: APP_MAP[appParam] } : {}),
    ...(Number.isInteger(ratingNum) && ratingNum >= 1 && ratingNum <= 5 ? { rating: ratingNum } : {}),
    ...(testimonialOnly ? { allowPublicTestimonial: true, comment: { not: "" } } : {}),
    ...(featuredOnly ? { isFeatured: true } : {}),
    ...(search
      ? {
          OR: [
            { comment: { contains: search, mode: "insensitive" } },
            { user: { username: { contains: search, mode: "insensitive" } } },
            { user: { firstName: { contains: search, mode: "insensitive" } } },
            { user: { lastName: { contains: search, mode: "insensitive" } } },
            { user: { email: { contains: search, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [total, reviews] = await Promise.all([
    prisma.appReview.count({ where }),
    prisma.appReview.findMany({
      where,
      include: { user: { select: feedbackUserSelect } },
      skip,
      take: pageSize,
      orderBy: [{ isFeatured: "desc" }, { updatedAt: "desc" }],
    }),
  ]);

  list(res, reviews.map(serializeReview), paginate(total, page, pageSize));
});

const patchReviewSchema = z.object({
  is_read: z.boolean().optional(),
  is_featured: z.boolean().optional(),
});

/** PATCH /api/feedback/admin/reviews/:id/ — Mark review as read or toggle featured testimonial. */
feedbackRouter.patch("/admin/reviews/:id/", requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw notFound("Avis introuvable.");

  const input = patchReviewSchema.parse(req.body ?? {});
  const existing = await prisma.appReview.findUnique({ where: { id } });
  if (!existing) throw notFound("Avis introuvable.");

  const updated = await prisma.appReview.update({
    where: { id },
    data: {
      ...(input.is_read !== undefined ? { isRead: input.is_read } : {}),
      ...(input.is_featured !== undefined ? { isFeatured: input.is_featured } : {}),
    },
    include: { user: { select: feedbackUserSelect } },
  });

  ok(res, serializeReview(updated), "Avis mis à jour.");
});

/** DELETE /api/feedback/admin/reviews/:id/ — Delete a review. */
feedbackRouter.delete("/admin/reviews/:id/", requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw notFound("Avis introuvable.");

  const existing = await prisma.appReview.findUnique({ where: { id } });
  if (!existing) throw notFound("Avis introuvable.");

  await prisma.appReview.delete({ where: { id } });
  ok(res, null, "Avis supprimé.");
});
