import { Router, type Request } from "express";
import { z } from "zod";
import { EventAttendeeStatus, EventMode, PartnerOrgType, type Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { badRequest, conflict, notFound, unauthenticated } from "../lib/errors.js";
import { ok, created, list, paginate, paginationParams } from "../lib/envelope.js";
import { decoyHash, hashPassword, verifyPassword } from "../lib/password.js";
import { issueTokenPair } from "../lib/jwt.js";
import { setAuthCookies } from "../lib/authCookies.js";
import { markUserTokensRevokedBefore } from "../lib/sessionRevocation.js";
import { currentPartner, currentUser, requireAdmin, requireAuth, requirePartner } from "../middleware/auth.js";
import { clientIp, rateLimit } from "../middleware/rateLimit.js";
import { singleUpload } from "../middleware/upload.js";
import { keyFromUrl, storage } from "../services/storage.js";
import { isSafeHttpUrl, normalizeSafeHttpUrl } from "../lib/urlSafety.js";
import {
  partnerSelect,
  serializePartner,
  serializePartnerAsActor,
  type PartnerCounts,
  type SerializablePartner,
} from "../serializers/partner.js";
import { postInclude, serializePost } from "../serializers/post.js";
import { eventInclude, serializeEvent, type SerializableEvent } from "../serializers/event.js";
import { sphereInclude, serializeSphere } from "../serializers/sphere.js";

export const partnersRouter: Router = Router();

const ORG_TYPES = ["entreprise", "club", "association", "institution"] as const;

function toPrismaOrgType(type: (typeof ORG_TYPES)[number]): PartnerOrgType {
  switch (type) {
    case "entreprise":
      return PartnerOrgType.ENTREPRISE;
    case "club":
      return PartnerOrgType.CLUB;
    case "association":
      return PartnerOrgType.ASSOCIATION;
    case "institution":
      return PartnerOrgType.INSTITUTION;
  }
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

async function generateUniqueSlug(name: string): Promise<string> {
  const base = slugify(name) || "partner";
  let candidate = base;
  let counter = 1;
  while (await prisma.impactPartner.findUnique({ where: { slug: candidate }, select: { id: true } })) {
    candidate = `${base}-${counter++}`;
  }
  return candidate;
}

async function loadPartnerCounts(partnerId: number): Promise<PartnerCounts> {
  const [followers, posts, events, spheres] = await Promise.all([
    prisma.partnerFollow.count({ where: { partnerId } }),
    prisma.post.count({ where: { partnerId } }),
    prisma.event.count({ where: { partnerId } }),
    prisma.sphere.count({ where: { partnerId } }),
  ]);
  return { followers, posts, events, spheres };
}

async function loadPartnerCountsMany(partnerIds: number[]): Promise<Map<number, Required<PartnerCounts>>> {
  const uniqueIds = Array.from(new Set(partnerIds.filter((id) => Number.isInteger(id) && id > 0)));
  const result = new Map<number, Required<PartnerCounts>>();
  for (const id of uniqueIds) {
    result.set(id, { followers: 0, posts: 0, events: 0, spheres: 0 });
  }
  if (uniqueIds.length === 0) return result;

  const [followers, posts, events, spheres] = await Promise.all([
    prisma.partnerFollow.groupBy({ by: ["partnerId"], where: { partnerId: { in: uniqueIds } }, _count: { _all: true } }),
    prisma.post.groupBy({ by: ["partnerId"], where: { partnerId: { in: uniqueIds } }, _count: { _all: true } }),
    prisma.event.groupBy({ by: ["partnerId"], where: { partnerId: { in: uniqueIds } }, _count: { _all: true } }),
    prisma.sphere.groupBy({ by: ["partnerId"], where: { partnerId: { in: uniqueIds } }, _count: { _all: true } }),
  ]);

  for (const row of followers) {
    const entry = result.get(row.partnerId);
    if (entry) entry.followers = row._count._all;
  }
  for (const row of posts) {
    if (row.partnerId !== null) {
      const entry = result.get(row.partnerId);
      if (entry) entry.posts = row._count._all;
    }
  }
  for (const row of events) {
    if (row.partnerId !== null) {
      const entry = result.get(row.partnerId);
      if (entry) entry.events = row._count._all;
    }
  }
  for (const row of spheres) {
    if (row.partnerId !== null) {
      const entry = result.get(row.partnerId);
      if (entry) entry.spheres = row._count._all;
    }
  }

  return result;
}

async function resolvePartnerBySlugOrId(raw: string): Promise<SerializablePartner | null> {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("partner:")) {
    const id = Number(trimmed.slice(8));
    if (Number.isInteger(id) && id > 0) {
      return prisma.impactPartner.findUnique({ where: { id }, select: partnerSelect });
    }
  }

  const numericId = Number(trimmed);
  if (Number.isInteger(numericId) && numericId > 0 && /^\d+$/.test(trimmed)) {
    return prisma.impactPartner.findUnique({ where: { id: numericId }, select: partnerSelect });
  }

  return prisma.impactPartner.findFirst({
    where: { slug: { equals: trimmed, mode: "insensitive" } },
    select: partnerSelect,
  });
}

function canViewPartner(partner: { id: number; isActive: boolean }, req: Request): boolean {
  if (partner.isActive) return true;
  if (req.user?.isStaff || req.user?.isSuperuser) return true;
  if (req.partner?.id === partner.id) return true;
  return false;
}

const registerRateLimit = rateLimit({ scope: "partner-register", limit: 20, windowSeconds: 3600, key: clientIp });
const loginRateLimit = rateLimit({ scope: "partner-login", limit: 30, windowSeconds: 900, key: clientIp });

// ── Auth: Register & Login ──────────────────────────────────────────────────

const registerSchema = z.object({
  name: z.string().trim().min(2, "Le nom de l'organisation doit contenir au moins 2 caractères.").max(120),
  organizationType: z.enum(ORG_TYPES),
  email: z.string().trim().email("Adresse email invalide."),
  password: z.string().min(8, "Le mot de passe doit contenir au moins 8 caractères.").max(128),
  sector: z.string().trim().max(120).optional().default(""),
  city: z.string().trim().max(100).optional().default(""),
  description: z.string().trim().max(3000).optional().default(""),
  website: z.preprocess(
    (v) => (!v || String(v).trim() === "" ? "" : normalizeSafeHttpUrl(v) ?? "__INVALID__"),
    z.string().refine((v) => v === "" || isSafeHttpUrl(v), "URL du site web invalide (http/https requis)").default(""),
  ),
});

partnersRouter.post("/auth/register/", registerRateLimit, async (req, res) => {
  const input = registerSchema.parse(req.body ?? {});
  const email = input.email.toLowerCase();

  const existing = await prisma.impactPartner.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    throw conflict("Une page Impact Partner utilise déjà cette adresse email.", {
      email: ["Cette adresse email est déjà utilisée."],
    });
  }

  const slug = await generateUniqueSlug(input.name);
  const passwordHash = await hashPassword(input.password);

  const partner = await prisma.impactPartner.create({
    data: {
      slug,
      name: input.name,
      email,
      passwordHash,
      organizationType: toPrismaOrgType(input.organizationType),
      sector: input.sector,
      city: input.city,
      website: input.website,
      description: input.description,
      isActive: true,
      isVerified: false,
    },
    select: partnerSelect,
  });

  const tokens = issueTokenPair(partner.id, "partner");
  setAuthCookies(res, tokens);

  const counts: PartnerCounts = { followers: 0, posts: 0, events: 0, spheres: 0 };
  created(
    res,
    {
      partner: serializePartner(partner, { counts }),
      user: serializePartnerAsActor(partner, { counts }),
      tokens,
    },
    "Page Impact Partner créée avec succès.",
  );
});

const loginSchema = z.object({
  email: z.string().trim().email("Adresse email invalide."),
  password: z.string().min(1, "Le mot de passe est requis."),
});

partnersRouter.post("/auth/login/", loginRateLimit, async (req, res) => {
  const input = loginSchema.parse(req.body ?? {});
  const email = input.email.toLowerCase();

  const record = await prisma.impactPartner.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { ...partnerSelect, passwordHash: true },
  });

  let valid = false;
  if (record?.passwordHash) {
    valid = await verifyPassword(input.password, record.passwordHash);
  } else {
    await verifyPassword(input.password, await decoyHash());
  }

  if (!record || !valid) {
    throw unauthenticated("Email ou mot de passe incorrect.");
  }

  if (!record.isActive) {
    throw unauthenticated("Cette page Impact Partner a été suspendue. Contactez le support CampusSphere.");
  }

  const { passwordHash: _ph, ...partner } = record;
  const counts = await loadPartnerCounts(partner.id);
  const tokens = issueTokenPair(partner.id, "partner");
  setAuthCookies(res, tokens);

  ok(
    res,
    {
      partner: serializePartner(partner, { counts }),
      user: serializePartnerAsActor(partner, { counts }),
      tokens,
    },
    "Connexion Impact Partner réussie.",
  );
});

// ── Self-Management (before /:slugOrId) ─────────────────────────────────────

partnersRouter.get("/me/", requirePartner, async (req, res) => {
  const me = currentPartner(req);
  const partner = await prisma.impactPartner.findUniqueOrThrow({ where: { id: me.id }, select: partnerSelect });
  ok(res, serializePartner(partner, { counts: await loadPartnerCounts(me.id) }));
});

const socialLinkSchema = z.object({
  label: z.string().trim().max(50).optional().default(""),
  url: z.string().trim().refine((v) => isSafeHttpUrl(v), "URL invalide (http/https requis)"),
});

const updatePartnerSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  organizationType: z.enum(ORG_TYPES).optional(),
  sector: z.string().trim().max(120).optional(),
  description: z.string().trim().max(3000).optional(),
  city: z.string().trim().max(100).optional(),
  website: z.preprocess(
    (v) => (v === undefined ? undefined : !v || String(v).trim() === "" ? "" : normalizeSafeHttpUrl(v) ?? "__INVALID__"),
    z.string().refine((v) => v === "" || isSafeHttpUrl(v), "URL du site web invalide").optional(),
  ),
  socialLinks: z.array(socialLinkSchema).max(10).optional(),
});

partnersRouter.patch("/me/", requirePartner, async (req, res) => {
  const me = currentPartner(req);
  const input = updatePartnerSchema.parse(req.body ?? {});

  const data: Prisma.ImpactPartnerUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.organizationType !== undefined) data.organizationType = toPrismaOrgType(input.organizationType);
  if (input.sector !== undefined) data.sector = input.sector;
  if (input.description !== undefined) data.description = input.description;
  if (input.city !== undefined) data.city = input.city;
  if (input.website !== undefined) data.website = input.website;
  if (input.socialLinks !== undefined) data.socialLinks = input.socialLinks as Prisma.InputJsonValue;

  const updated = await prisma.impactPartner.update({
    where: { id: me.id },
    data,
    select: partnerSelect,
  });

  ok(res, serializePartner(updated, { counts: await loadPartnerCounts(me.id) }), "Page mise à jour.");
});

async function uploadPartnerImage(field: "logo" | "coverPhoto", req: Request) {
  const me = currentPartner(req);
  const file = (req as { file?: { buffer: Buffer; originalname: string; mimetype: string; size: number } }).file;
  if (!file) throw badRequest("Aucun fichier fourni.");

  const stored = await storage.put({
    buffer: file.buffer,
    originalName: file.originalname,
    contentType: file.mimetype,
    prefix: field === "logo" ? "partners/logos" : "partners/covers",
  });

  const previous = await prisma.impactPartner.findUnique({
    where: { id: me.id },
    select: { logo: true, coverPhoto: true },
  });

  const updated = await prisma.impactPartner.update({
    where: { id: me.id },
    data: field === "logo" ? { logo: stored.url } : { coverPhoto: stored.url },
    select: partnerSelect,
  });

  const previousUrl = field === "logo" ? previous?.logo : previous?.coverPhoto;
  if (previousUrl) {
    const key = keyFromUrl(previousUrl);
    if (key) await storage.delete(key).catch(() => undefined);
  }

  return serializePartner(updated, { counts: await loadPartnerCounts(me.id) });
}

partnersRouter.post("/me/logo/", requirePartner, singleUpload("file", "avatar"), async (req, res) => {
  const partner = await uploadPartnerImage("logo", req);
  ok(res, { partner, logo_url: partner.logo }, "Logo mis à jour.");
});

partnersRouter.post("/me/cover/", requirePartner, singleUpload("file", "cover"), async (req, res) => {
  const partner = await uploadPartnerImage("coverPhoto", req);
  ok(res, { partner, cover_photo_url: partner.coverPhoto }, "Photo de couverture mise à jour.");
});

partnersRouter.post("/me/change-password/", requirePartner, async (req, res) => {
  const me = currentPartner(req);
  const { current_password, new_password } = z
    .object({
      current_password: z.string().min(1),
      new_password: z.string().min(8).max(128),
    })
    .parse(req.body ?? {});

  const record = await prisma.impactPartner.findUniqueOrThrow({
    where: { id: me.id },
    select: { passwordHash: true },
  });

  const valid = await verifyPassword(current_password, record.passwordHash);
  if (!valid) throw badRequest("Mot de passe actuel incorrect.");

  const newHash = await hashPassword(new_password);
  await prisma.impactPartner.update({ where: { id: me.id }, data: { passwordHash: newHash } });
  await markUserTokensRevokedBefore(`partner:${me.id}`);

  const tokens = issueTokenPair(me.id, "partner");
  setAuthCookies(res, tokens);
  ok(res, { tokens }, "Mot de passe modifié avec succès.");
});

// ── Admin Moderation & Certification (before /:slugOrId) ────────────────────

async function recordPartnerAudit(
  actorId: number,
  action: string,
  partnerId: number,
  payloadDiff: Record<string, unknown>,
): Promise<void> {
  try {
    await prisma.adminAuditLog.create({
      data: {
        actorId,
        action,
        targetType: "impact_partner",
        targetId: String(partnerId),
        payloadDiff: payloadDiff as Prisma.InputJsonObject,
      },
    });
  } catch (error) {
    console.error("[partners] failed to write admin audit log", error);
  }
}

partnersRouter.get("/admin/list/", requireAuth, requireAdmin, async (req, res) => {
  const status = String(req.query.status ?? "all").toLowerCase();
  const search = String(req.query.search ?? "").trim();

  const where: Prisma.ImpactPartnerWhereInput = {
    ...(status === "verified" ? { isVerified: true, isActive: true } : {}),
    ...(status === "unverified" ? { isVerified: false, isActive: true } : {}),
    ...(status === "suspended" ? { isActive: false } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
            { sector: { contains: search, mode: "insensitive" } },
            { slug: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const partners = await prisma.impactPartner.findMany({
    where,
    select: partnerSelect,
    orderBy: { createdAt: "desc" },
  });

  const countsMap = await loadPartnerCountsMany(partners.map((p) => p.id));
  res.json({
    success: true,
    data: partners.map((p) => serializePartner(p, { counts: countsMap.get(p.id) })),
  });
});

partnersRouter.patch("/admin/:id/verify/", requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw notFound("Impact Partner introuvable.");
  const { isVerified } = z.object({ isVerified: z.boolean() }).parse(req.body ?? {});
  const admin = currentUser(req);

  const existing = await prisma.impactPartner.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw notFound("Impact Partner introuvable.");

  const updated = await prisma.impactPartner.update({
    where: { id },
    data: {
      isVerified,
      verifiedAt: isVerified ? new Date() : null,
      verifiedById: isVerified ? admin.id : null,
    },
    select: partnerSelect,
  });

  await recordPartnerAudit(
    admin.id,
    isVerified ? "partners.verify" : "partners.unverify",
    id,
    { name: updated.name, slug: updated.slug, isVerified },
  );

  ok(
    res,
    serializePartner(updated, { counts: await loadPartnerCounts(id) }),
    isVerified ? "Page certifiée Impact Partner." : "Certification retirée.",
  );
});

partnersRouter.patch("/admin/:id/status/", requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw notFound("Impact Partner introuvable.");
  const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body ?? {});
  const admin = currentUser(req);

  const existing = await prisma.impactPartner.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw notFound("Impact Partner introuvable.");

  const updated = await prisma.impactPartner.update({
    where: { id },
    data: { isActive },
    select: partnerSelect,
  });

  if (!isActive) {
    await markUserTokensRevokedBefore(`partner:${id}`);
  }

  await recordPartnerAudit(
    admin.id,
    isActive ? "partners.reactivate" : "partners.suspend",
    id,
    { name: updated.name, slug: updated.slug, isActive },
  );

  ok(
    res,
    serializePartner(updated, { counts: await loadPartnerCounts(id) }),
    isActive ? "Page réactivée." : "Page suspendue.",
  );
});

partnersRouter.delete("/admin/:id/", requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw notFound("Impact Partner introuvable.");
  const admin = currentUser(req);

  const existing = await prisma.impactPartner.findUnique({
    where: { id },
    select: { id: true, name: true, slug: true },
  });
  if (!existing) throw notFound("Impact Partner introuvable.");

  await markUserTokensRevokedBefore(`partner:${id}`);
  await prisma.impactPartner.delete({ where: { id } });

  await recordPartnerAudit(admin.id, "partners.delete", id, {
    name: existing.name,
    slug: existing.slug,
  });

  ok(res, null, "Page Impact Partner supprimée définitivement.");
});

// ── Public Directory ────────────────────────────────────────────────────────

partnersRouter.get("/", async (req, res) => {
  const { page, pageSize, skip } = paginationParams(req.query as Record<string, unknown>);
  const typeParam = String(req.query.type ?? "").trim().toLowerCase();
  const search = String(req.query.search ?? "").trim();
  const verifiedOnly = String(req.query.verified ?? "").toLowerCase() === "true";

  const validType = (ORG_TYPES as readonly string[]).includes(typeParam)
    ? toPrismaOrgType(typeParam as (typeof ORG_TYPES)[number])
    : undefined;

  const where: Prisma.ImpactPartnerWhereInput = {
    isActive: true,
    ...(validType ? { organizationType: validType } : {}),
    ...(verifiedOnly ? { isVerified: true } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { sector: { contains: search, mode: "insensitive" } },
            { city: { contains: search, mode: "insensitive" } },
            { description: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, partners] = await Promise.all([
    prisma.impactPartner.count({ where }),
    prisma.impactPartner.findMany({
      where,
      select: partnerSelect,
      skip,
      take: pageSize,
      orderBy: [{ isVerified: "desc" }, { createdAt: "desc" }],
    }),
  ]);

  const partnerIds = partners.map((p) => p.id);
  const viewerId = req.user?.id ?? null;

  const [countsMap, follows] = await Promise.all([
    loadPartnerCountsMany(partnerIds),
    viewerId && partnerIds.length > 0
      ? prisma.partnerFollow.findMany({
          where: { userId: viewerId, partnerId: { in: partnerIds } },
          select: { partnerId: true },
        })
      : Promise.resolve([]),
  ]);

  const followedSet = new Set(follows.map((f) => f.partnerId));

  list(
    res,
    partners.map((p) =>
      serializePartner(p, {
        counts: countsMap.get(p.id),
        isFollowing: followedSet.has(p.id),
      }),
    ),
    paginate(total, page, pageSize),
  );
});

// ── Follow / Unfollow (Students follow Impact Partners) ─────────────────────

partnersRouter.post("/:partnerId/follow", requireAuth, async (req, res) => {
  const me = currentUser(req);
  const partner = await resolvePartnerBySlugOrId(String(req.params.partnerId));
  if (!partner || !partner.isActive) {
    throw notFound("Impact Partner introuvable.");
  }

  await prisma.partnerFollow.upsert({
    where: { userId_partnerId: { userId: me.id, partnerId: partner.id } },
    create: { userId: me.id, partnerId: partner.id },
    update: {},
  });

  const followersCount = await prisma.partnerFollow.count({ where: { partnerId: partner.id } });
  ok(res, { isFollowing: true, followersCount }, "Vous suivez désormais cette page Impact Partner.");
});

partnersRouter.delete("/:partnerId/follow", requireAuth, async (req, res) => {
  const me = currentUser(req);
  const partner = await resolvePartnerBySlugOrId(String(req.params.partnerId));
  if (!partner) {
    throw notFound("Impact Partner introuvable.");
  }

  await prisma.partnerFollow.deleteMany({
    where: { userId: me.id, partnerId: partner.id },
  });

  const followersCount = await prisma.partnerFollow.count({ where: { partnerId: partner.id } });
  ok(res, { isFollowing: false, followersCount }, "Vous ne suivez plus cette page.");
});

partnersRouter.get("/:partnerId/followers-count", async (req, res) => {
  const partner = await resolvePartnerBySlugOrId(String(req.params.partnerId));
  if (!partner) throw notFound("Impact Partner introuvable.");

  const count = await prisma.partnerFollow.count({ where: { partnerId: partner.id } });
  ok(res, { count });
});

partnersRouter.get("/:partnerId/is-following", async (req, res) => {
  const partner = await resolvePartnerBySlugOrId(String(req.params.partnerId));
  if (!partner) throw notFound("Impact Partner introuvable.");

  const viewerId = req.user?.id ?? null;
  if (!viewerId) {
    ok(res, { isFollowing: false });
    return;
  }

  const follow = await prisma.partnerFollow.findUnique({
    where: { userId_partnerId: { userId: viewerId, partnerId: partner.id } },
    select: { id: true },
  });

  ok(res, { isFollowing: Boolean(follow) });
});

// ── Partner Page & Content Feeds ────────────────────────────────────────────

partnersRouter.get("/:slugOrId/posts", async (req, res) => {
  const partner = await resolvePartnerBySlugOrId(String(req.params.slugOrId));
  if (!partner || !canViewPartner(partner, req)) throw notFound("Impact Partner introuvable.");

  const { page, pageSize, skip } = paginationParams(req.query as Record<string, unknown>);
  const where: Prisma.PostWhereInput = { partnerId: partner.id };

  const [total, posts] = await Promise.all([
    prisma.post.count({ where }),
    prisma.post.findMany({
      where,
      include: postInclude,
      skip,
      take: pageSize,
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
    }),
  ]);

  const viewerId = req.user?.id ?? null;
  const viewerPartnerId = req.partner?.id ?? null;

  let likedSet = new Set<number>();
  let savedSet = new Set<number>();
  if (viewerId && posts.length > 0) {
    const ids = posts.map((p) => p.id);
    const [likes, saves] = await Promise.all([
      prisma.postLike.findMany({ where: { postId: { in: ids }, userId: viewerId }, select: { postId: true } }),
      prisma.postSave.findMany({ where: { postId: { in: ids }, userId: viewerId }, select: { postId: true } }),
    ]);
    likedSet = new Set(likes.map((l) => l.postId));
    savedSet = new Set(saves.map((s) => s.postId));
  }

  list(
    res,
    posts.map((p) =>
      serializePost(p, {
        viewerId,
        viewerPartnerId,
        isLiked: likedSet.has(p.id),
        isSaved: savedSet.has(p.id),
      }),
    ),
    paginate(total, page, pageSize),
  );
});

partnersRouter.get("/:slugOrId/events", async (req, res) => {
  const partner = await resolvePartnerBySlugOrId(String(req.params.slugOrId));
  if (!partner || !canViewPartner(partner, req)) throw notFound("Impact Partner introuvable.");

  const events = await prisma.event.findMany({
    where: { partnerId: partner.id, isPublic: true },
    include: eventInclude,
    orderBy: { startDate: "asc" },
  });

  const viewerId = req.user?.id ?? null;
  const eventIds = events.map((e) => e.id);
  const [counts, attendances] = await Promise.all([
    eventIds.length > 0
      ? prisma.eventAttendee.groupBy({
          by: ["eventId"],
          where: { eventId: { in: eventIds }, status: { in: [EventAttendeeStatus.GOING, EventAttendeeStatus.ATTENDED] } },
          _count: { id: true },
        })
      : Promise.resolve([]),
    viewerId && eventIds.length > 0
      ? prisma.eventAttendee.findMany({
          where: { eventId: { in: eventIds }, userId: viewerId },
          select: { eventId: true, status: true, ticketCode: true, checkedInAt: true },
        })
      : Promise.resolve([]),
  ]);

  const countMap = new Map(counts.map((c) => [c.eventId, c._count.id]));
  const attMap = new Map(attendances.map((a) => [a.eventId, a]));

  list(
    res,
    events.map((e) => {
      const isExt = e.eventMode === EventMode.EXTERNAL;
      return serializeEvent(e as unknown as SerializableEvent, {
        viewerId,
        attendeesCount: isExt ? 0 : (countMap.get(e.id) ?? 0),
        userStatus: isExt ? null : (attMap.get(e.id)?.status ?? null),
        userAttendee: isExt ? null : (attMap.get(e.id) ?? null),
      });
    }),
  );
});

partnersRouter.get("/:slugOrId/spheres", async (req, res) => {
  const partner = await resolvePartnerBySlugOrId(String(req.params.slugOrId));
  if (!partner || !canViewPartner(partner, req)) throw notFound("Impact Partner introuvable.");

  const viewerId = req.user?.id ?? null;
  const viewerPartnerId = req.partner?.id ?? null;

  const spheres = await prisma.sphere.findMany({
    where: {
      partnerId: partner.id,
      ...(viewerPartnerId === partner.id ? {} : { isPrivate: false }),
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    include: sphereInclude,
    orderBy: { createdAt: "desc" },
  });

  const memberships =
    viewerId && spheres.length > 0
      ? await prisma.sphereMember.findMany({
          where: { userId: viewerId, sphereId: { in: spheres.map((s) => s.id) } },
          select: { sphereId: true, role: true, status: true },
        })
      : [];
  const byId = new Map(memberships.map((m) => [m.sphereId, m]));

  list(
    res,
    spheres.map((s) =>
      serializeSphere(s, {
        viewerId,
        viewerPartnerId,
        membership: byId.get(s.id) ?? null,
      }),
    ),
  );
});

partnersRouter.get("/:slugOrId", async (req, res) => {
  const partner = await resolvePartnerBySlugOrId(String(req.params.slugOrId));
  if (!partner || !canViewPartner(partner, req)) throw notFound("Impact Partner introuvable.");

  const viewerId = req.user?.id ?? null;
  const [counts, follow] = await Promise.all([
    loadPartnerCounts(partner.id),
    viewerId
      ? prisma.partnerFollow.findUnique({
          where: { userId_partnerId: { userId: viewerId, partnerId: partner.id } },
          select: { id: true },
        })
      : Promise.resolve(null),
  ]);

  ok(res, serializePartner(partner, { counts, isFollowing: Boolean(follow) }));
});
