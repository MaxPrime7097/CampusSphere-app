/**
 * Users and native authentication — mounted at /api/users/.
 *
 * Native register/login is used only by the standalone Sphera app; the main web
 * app authenticates through the Supabase exchange. Both mint the same tokens.
 *
 * @status ACTIVE  auth/register/ auth/login/ auth/logout/ auth/me/
 * @status ACTIVE  auth/change-password/ auth/change-email/ auth/delete-account/
 * @status ACTIVE  check-availability/ profile/ search/ by-username/<username>/ <id>/
 */

import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { Prisma, type ProfileVisibility, type Connection, type SphereRole } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { env } from "../config/env.js";
import { decoyHash, hashPassword, verifyPassword } from "../lib/password.js";
import { clearAuthCookies, getAccessTokenCookie, getRefreshTokenCookie, setAuthCookies } from "../lib/authCookies.js";
import { bearerToken, issueTokenPair, verifyToken } from "../lib/jwt.js";
import { markUserTokensRevokedBefore, revokeAccessJti } from "../lib/sessionRevocation.js";
import { loadUserCounts } from "../lib/userCounts.js";
import { serializeUser, serializeUserSummary, userSelect, type SerializableUser } from "../serializers/user.js";
import { partnerSelect, serializePartnerAsActor } from "../serializers/partner.js";
import { ok, created, list, paginate, paginationParams } from "../lib/envelope.js";
import { badRequest, conflict, forbidden, notFound, unauthenticated } from "../lib/errors.js";
import { currentActor, currentUser, requireActor, requireAdmin, requireAuth } from "../middleware/auth.js";
import { clientIp, rateLimit, RATE_LIMITS } from "../middleware/rateLimit.js";
import { reset as resetRateLimit } from "../lib/rateLimit.js";
import { singleUpload } from "../middleware/upload.js";
import { storage } from "../services/storage.js";
import { analyseStudentCard } from "../services/verification.js";
import { notifyConnectionAccepted, notifyConnectionRequested, notifyVerificationStatus } from "../services/notifications.js";
import { passwordReset, supabaseCompleteProfile, supabaseExchange } from "./supabaseAuth.js";

// ── Auth throttles ──────────────────────────────────────────────────────────
// Two buckets on login, for the reason set out in middleware/rateLimit.ts: an
// IP-only limit strict enough to stop brute force would lock out a whole campus
// sharing one NAT address.

const LOGIN_ACCOUNT_SCOPE = "login-account";

const loginAccountRateLimit = rateLimit({
  scope: LOGIN_ACCOUNT_SCOPE,
  ...RATE_LIMITS.loginPerAccount,
  // Unparseable bodies fall through to the schema's 400 rather than being counted.
  key: (req) => normaliseEmail(String((req.body as { email?: unknown } | undefined)?.email ?? "unknown")),
});

const loginIpRateLimit = rateLimit({ scope: "login-ip", ...RATE_LIMITS.loginPerIp, key: clientIp });

const registrationRateLimit = rateLimit({ scope: "register", ...RATE_LIMITS.registration, key: clientIp });

const credentialMutationRateLimit = rateLimit({
  scope: "cred-mutation",
  limit: 10,
  windowSeconds: 900,
  key: (req) => `${clientIp(req)}:u:${req.user?.id ?? "anon"}`,
});

// ── Connection helpers ──────────────────────────────────────────────────────

type ConnectionWithUsers = Connection & { requester: SerializableUser; recipient: SerializableUser };

function serializeConnection(c: ConnectionWithUsers, viewerId: number): Record<string, unknown> {
  return {
    id: c.id,
    requester: c.requesterId,
    recipient: c.recipientId,
    status: c.status.toLowerCase(),
    requester_info: serializeUser(c.requester, { viewerId }),
    recipient_info: serializeUser(c.recipient, { viewerId }),
    created_at: c.createdAt.toISOString(),
    updated_at: c.updatedAt.toISOString(),
  };
}

/** Any connection between two users, in either direction and any status. */
async function findRelation(a: number, b: number): Promise<ConnectionWithUsers | null> {
  return prisma.connection.findFirst({
    where: {
      OR: [
        { requesterId: a, recipientId: b },
        { requesterId: b, recipientId: a },
      ],
    },
    include: { requester: { select: userSelect }, recipient: { select: userSelect } },
  });
}

/**
 * Shared by POST /<id>/connections/ and POST /<id>/connection-relation/, which the
 * two frontends use interchangeably for the same action.
 */
async function createConnectionRequest(req: Request, res: Response, targetId: number): Promise<void> {
  const me = currentUser(req);

  if (!Number.isInteger(targetId) || targetId <= 0) throw notFound("User not found.");
  if (targetId === me.id) throw badRequest("Cannot connect to yourself.");

  const target = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true } });
  if (!target) throw notFound("User not found.");

  const existing = await findRelation(me.id, targetId);
  if (existing) {
    // Idempotent rather than a 409: both clients treat this as "already requested".
    ok(res, serializeConnection(existing, me.id), "Connection already exists.");
    return;
  }

  try {
    const connection = await prisma.connection.create({
      data: { requesterId: me.id, recipientId: targetId, status: "PENDING" },
      include: { requester: { select: userSelect }, recipient: { select: userSelect } },
    });

    await notifyConnectionRequested(
      { id: me.id, username: me.username, firstName: connection.requester.firstName, lastName: connection.requester.lastName, avatar: connection.requester.avatar },
      targetId,
      connection.id,
    );

    created(res, serializeConnection(connection, me.id), "Connection created successfully.");
  } catch (err: any) {
    if (err?.code === "P2002") {
      const concurrent = await findRelation(me.id, targetId);
      if (concurrent) {
        ok(res, serializeConnection(concurrent, me.id), "Connection already exists.");
        return;
      }
    }
    throw err;
  }
}

export const usersRouter: Router = Router();

const USERNAME_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;

const normaliseEmail = (v: string) => v.trim().toLowerCase();
const normaliseUsername = (v: string) => v.trim();

// ── Registration ────────────────────────────────────────────────────────────

const registerSchema = z
  .object({
    first_name: z.string().trim().min(1).max(100),
    last_name: z.string().trim().max(100).optional().default(""),
    username: z.string().min(3).max(50).regex(USERNAME_RE, "Username may contain letters, digits, dots, dashes and underscores."),
    email: z.string().email(),
    password: z.string().min(8),
    confirm_password: z.string().optional(),
    university: z.string().max(100).optional(),
    faculty: z.string().max(100).optional(),
    study_year: z.string().max(20).optional(),
    student_id: z.string().max(50).optional(),
    campus: z.string().max(100).optional(),
    town: z.string().max(100).optional(),
  })
  .refine((d) => d.confirm_password === undefined || d.password === d.confirm_password, {
    message: "Passwords do not match.",
    path: ["confirm_password"],
  });

usersRouter.post("/auth/register/", registrationRateLimit, async (req, res) => {
  const input = registerSchema.parse(req.body);
  const email = normaliseEmail(input.email);
  const username = normaliseUsername(input.username);

  const clash = await prisma.user.findFirst({
    where: { OR: [{ email: { equals: email, mode: "insensitive" } }, { username: { equals: username, mode: "insensitive" } }] },
    select: { email: true, username: true },
  });
  if (clash) {
    const fieldErrors: Record<string, string[]> = {};
    if (clash.email.toLowerCase() === email) fieldErrors.email = ["This email is already in use."];
    if (clash.username.toLowerCase() === username.toLowerCase()) fieldErrors.username = ["This username is already in use."];
    throw conflict("Account already exists.", fieldErrors);
  }

  const user = await prisma.user.create({
    data: {
      email,
      username,
      firstName: input.first_name,
      lastName: input.last_name,
      passwordHash: await hashPassword(input.password),
      university: input.university ?? "",
      faculty: input.faculty ?? "",
      studyYear: input.study_year ?? "",
      studentId: input.student_id ?? "",
      campus: input.campus ?? "",
      town: input.town ?? "",
    },
    select: userSelect,
  });

  const tokens = issueTokenPair(user.id);
  setAuthCookies(res, tokens);

  created(
    res,
    {
      user: serializeUser(user, { viewerId: user.id, counts: await loadUserCounts(user.id) }),
      tokens,
    },
    "User registered successfully.",
  );
});

// ── Login / logout ──────────────────────────────────────────────────────────

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

/**
 * Verifies email + password against Supabase GoTrue REST API.
 * Used when a user registered on CampusSphere with email and password,
 * where passwords reside in Supabase Auth and PostgreSQL `users.passwordHash` is null.
 */
async function verifySupabasePassword(email: string, password: string): Promise<boolean> {
  const url = env.supabase.url;
  const key = env.supabase.serviceRoleKey;
  if (!url || !key) return false;

  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(15_000),
    });
    return res.ok;
  } catch (err) {
    console.warn("[auth] Supabase password verification network error:", err);
    return false;
  }
}

usersRouter.post("/auth/login/", loginIpRateLimit, loginAccountRateLimit, async (req, res) => {
  const input = loginSchema.parse(req.body);
  const email = normaliseEmail(input.email);

  const record = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { ...userSelect, passwordHash: true, isActive: true },
  });

  let valid = false;

  if (record?.passwordHash) {
    valid = await verifyPassword(input.password, record.passwordHash);
  }

  // If local passwordHash is missing (user created on CampusSphere via Supabase)
  // or local verification failed (e.g. password updated on Supabase),
  // verify against Supabase Auth:
  if (!valid && record && env.supabase.url) {
    const supabaseOk = await verifySupabasePassword(email, input.password);
    if (supabaseOk) {
      valid = true;
      // Sync the Argon2 hash locally so subsequent logins on Sphera are instant
      try {
        const newHash = await hashPassword(input.password);
        await prisma.user.update({
          where: { id: record.id },
          data: { passwordHash: newHash },
        });
      } catch (err) {
        console.warn("[auth] Failed to persist synced password hash:", err);
      }
    }
  }

  // If account is absent, run against decoy hash to prevent timing attacks:
  if (!record) {
    await verifyPassword(input.password, await decoyHash());
    throw unauthenticated("Invalid credentials.");
  }

  if (!valid) throw unauthenticated("Invalid credentials.");
  if (!record.isActive) throw unauthenticated("This account is disabled.");

  // Forgive the per-account counter once the caller proves they own the account,
  // so someone else's failed attempts against the same email cannot lock out the
  // real owner for the rest of the window.
  await resetRateLimit(`${LOGIN_ACCOUNT_SCOPE}:${email}`);

  const { passwordHash: _passwordHash, isActive: _isActive, ...user } = record;
  const tokens = issueTokenPair(user.id);
  setAuthCookies(res, tokens);

  ok(
    res,
    {
      user: serializeUser(user, { viewerId: user.id, counts: await loadUserCounts(user.id) }),
      tokens,
    },
    "Login successful.",
  );
});

async function revokeRequestAccessToken(req: Request, userId: number): Promise<void> {
  const accessRaw = req.accessTokenRaw ?? bearerToken(req.header("authorization")) ?? getAccessTokenCookie(req);
  if (!accessRaw) return;
  try {
    const accessClaims = verifyToken(accessRaw, "access");
    if (accessClaims.user_id === userId) {
      const remainingTtl = accessClaims.exp - Math.floor(Date.now() / 1000);
      await revokeAccessJti(accessClaims.jti, remainingTtl);
    }
  } catch {
    // Ignore invalid/expired access token during logout or credential mutation.
  }
}

const logoutSchema = z.object({ refresh: z.string().optional() });

usersRouter.post("/auth/logout/", requireActor, async (req, res) => {
  const body = logoutSchema.parse(req.body ?? {});
  const refresh = body.refresh ?? getRefreshTokenCookie(req);
  const actor = currentActor(req);

  if (actor.type === "partner") {
    const accessRaw = req.accessTokenRaw ?? bearerToken(req.header("authorization")) ?? getAccessTokenCookie(req);
    if (accessRaw) {
      try {
        const accessClaims = verifyToken(accessRaw, "access");
        if (accessClaims.account_type === "partner" && accessClaims.user_id === actor.partner.id) {
          const remainingTtl = accessClaims.exp - Math.floor(Date.now() / 1000);
          await revokeAccessJti(accessClaims.jti, remainingTtl);
        }
      } catch {
        // Ignore invalid/expired token
      }
    }
    await markUserTokensRevokedBefore(`partner:${actor.partner.id}`);
    clearAuthCookies(res);
    ok(res, null, "Logout successful.");
    return;
  }

  const me = actor.user;

  await revokeRequestAccessToken(req, me.id);

  if (refresh) {
    try {
      const claims = verifyToken(refresh, "refresh");
      if (claims.user_id === me.id) {
        // Genuine revocation, unlike Django's silently no-opping blacklist call.
        await prisma.revokedToken.upsert({
          where: { jti: claims.jti },
          create: { jti: claims.jti, userId: me.id, expiresAt: new Date(claims.exp * 1000) },
          update: {},
        });
      }
    } catch {
      // An already-invalid token needs no revocation; logout still succeeds.
    }
  }

  clearAuthCookies(res);
  ok(res, null, "Logout successful.");
});

// ── Supabase duplicates (DEPRECATED) ────────────────────────────────────────
// Superseded by the /api/auth/supabase/* paths, which is what both clients call.
// Retained per the migration policy and made to behave identically: the Django
// original referenced an undefined SUPABASE_ANON_KEY and 500'd on every request.

/** @status DEPRECATED — duplicate of POST /api/auth/supabase/exchange/ */
usersRouter.post("/auth/supabase/exchange-token/", supabaseExchange);

/** @status DEPRECATED — duplicate of POST /api/auth/supabase/complete-profile/ */
usersRouter.post("/auth/supabase/complete-profile/", requireAuth, supabaseCompleteProfile);

/** @status DEPRECATED — Supabase owns password reset; the client calls it directly */
usersRouter.post("/auth/password-reset/", registrationRateLimit, passwordReset);

// ── Current user ────────────────────────────────────────────────────────────

usersRouter.get("/auth/me/", async (req, res) => {
  if (req.partner) {
    const partner = await prisma.impactPartner.findUnique({
      where: { id: req.partner.id },
      select: partnerSelect,
    });
    if (!partner) throw unauthenticated("Partner account no longer exists.");
    const [followers, posts, events, spheres] = await Promise.all([
      prisma.partnerFollow.count({ where: { partnerId: partner.id } }),
      prisma.post.count({ where: { partnerId: partner.id } }),
      prisma.event.count({ where: { partnerId: partner.id } }),
      prisma.sphere.count({ where: { partnerId: partner.id } }),
    ]);
    res.status(200).json({
      success: true,
      authenticated: true,
      data: serializePartnerAsActor(partner, { counts: { followers, posts, events, spheres } }),
    });
    return;
  }

  // Dual-mode by contract: anonymous callers get authenticated:false, not a 401.
  if (!req.user) {
    res.status(200).json({ success: true, authenticated: false, data: null });
    return;
  }

  const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: userSelect });
  if (!user) throw unauthenticated("Account no longer exists.");

  res.status(200).json({
    success: true,
    authenticated: true,
    data: serializeUser(user, { viewerId: user.id, counts: await loadUserCounts(user.id) }),
  });
});

// ── Credentials ─────────────────────────────────────────────────────────────

const changePasswordSchema = z.object({
  current_password: z.string().min(1),
  new_password: z.string().min(8),
});

usersRouter.post("/auth/change-password/", requireAuth, credentialMutationRateLimit, async (req, res) => {
  const input = changePasswordSchema.parse(req.body);
  const me = currentUser(req);

  const record = await prisma.user.findUnique({ where: { id: me.id }, select: { passwordHash: true } });
  if (!(await verifyPassword(input.current_password, record?.passwordHash ?? null))) {
    throw badRequest("Current password is incorrect.", { current_password: ["Current password is incorrect."] });
  }

  await prisma.user.update({
    where: { id: me.id },
    data: { passwordHash: await hashPassword(input.new_password) },
  });

  await revokeRequestAccessToken(req, me.id);
  await markUserTokensRevokedBefore(me.id);

  const tokens = issueTokenPair(me.id);
  setAuthCookies(res, tokens);
  ok(res, { tokens }, "Password updated successfully.");
});

const changeEmailSchema = z.object({ current_email: z.string().email(), new_email: z.string().email() });

usersRouter.post("/auth/change-email/", requireAuth, credentialMutationRateLimit, async (req, res) => {
  const input = changeEmailSchema.parse(req.body);
  const me = currentUser(req);
  const newEmail = normaliseEmail(input.new_email);

  if (normaliseEmail(input.current_email) !== me.email.toLowerCase()) {
    throw badRequest("Current email does not match your account.", {
      current_email: ["Current email does not match your account."],
    });
  }
  if (newEmail === me.email.toLowerCase()) {
    throw badRequest("New email must be different.", { new_email: ["New email must be different."] });
  }

  const taken = await prisma.user.findFirst({
    where: { email: { equals: newEmail, mode: "insensitive" }, id: { not: me.id } },
    select: { id: true },
  });
  if (taken) throw conflict("This email is already in use.", { new_email: ["This email is already in use."] });

  const user = await prisma.user.update({ where: { id: me.id }, data: { email: newEmail }, select: userSelect });
  ok(res, serializeUser(user, { viewerId: me.id, counts: await loadUserCounts(me.id) }), "Email updated successfully.");
});

const deleteAccountSchema = z.object({ confirmation_text: z.string() });

const SPHERE_ROLE_PRIORITY: Record<SphereRole, number> = {
  ADMIN: 0,
  MODERATOR: 1,
  MEMBER: 2,
};

usersRouter.delete("/auth/delete-account/", requireAuth, credentialMutationRateLimit, async (req, res) => {
  const input = deleteAccountSchema.parse(req.body ?? {});
  if (input.confirmation_text.trim().toUpperCase() !== "SUPPRIMER") {
    throw badRequest("Type SUPPRIMER to confirm account deletion.", {
      confirmation_text: ["Type SUPPRIMER to confirm account deletion."],
    });
  }

  const me = currentUser(req);
  const existing = await prisma.user.findUnique({
    where: { id: me.id },
    select: { supabaseUid: true },
  });

  await revokeRequestAccessToken(req, me.id);
  await markUserTokensRevokedBefore(me.id);

  await prisma.$transaction(async (tx) => {
    // Transfer community spheres to the highest-ranking active member before user delete cascades solo spheres.
    const ownedSpheres = await tx.sphere.findMany({
      where: { createdById: me.id },
      select: { id: true },
    });

    for (const sphere of ownedSpheres) {
      const candidates = await tx.sphereMember.findMany({
        where: { sphereId: sphere.id, userId: { not: me.id }, status: "ACTIVE" },
        select: { id: true, userId: true, role: true },
        orderBy: { joinedAt: "asc" },
      });

      if (candidates.length === 0) continue;

      candidates.sort((a, b) => SPHERE_ROLE_PRIORITY[a.role] - SPHERE_ROLE_PRIORITY[b.role]);
      const successor = candidates[0];

      await tx.sphere.update({
        where: { id: sphere.id },
        data: { createdById: successor.userId },
      });

      if (successor.role !== "ADMIN") {
        await tx.sphereMember.update({
          where: { id: successor.id },
          data: { role: "ADMIN" },
        });
      }
    }

    await tx.user.delete({ where: { id: me.id } });
  });

  if (existing?.supabaseUid && env.supabase.url && env.supabase.serviceRoleKey) {
    try {
      await fetch(`${env.supabase.url.replace(/\/$/, "")}/auth/v1/admin/users/${existing.supabaseUid}`, {
        method: "DELETE",
        headers: {
          apikey: env.supabase.serviceRoleKey,
          Authorization: `Bearer ${env.supabase.serviceRoleKey}`,
        },
        signal: AbortSignal.timeout(10_000),
      });
    } catch (err) {
      console.warn("[auth] Failed to delete user in Supabase Auth:", err);
    }
  }

  clearAuthCookies(res);
  ok(res, null, "Account deleted successfully.");
});

// ── Availability ────────────────────────────────────────────────────────────

const availabilitySchema = z.object({
  username: z.string().optional(),
  email: z.string().optional(),
});

usersRouter.post("/check-availability/", async (req, res) => {
  const input = availabilitySchema.parse(req.body ?? {});
  const username = input.username?.trim();
  const email = input.email?.trim().toLowerCase();

  if (!username && !email) throw badRequest("Provide a username and/or email to check.");

  const data: Record<string, unknown> = {};

  if (username) {
    const taken = await prisma.user.findFirst({
      where: { username: { equals: username, mode: "insensitive" } },
      select: { id: true },
    });
    // Nested shape is what the client actually reads (`data.username.available`);
    // Django returned only the flat key, so the check always reported "available".
    data.username = { value: username, available: !taken };
    data.username_available = !taken;
  }

  if (email) {
    const taken = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true },
    });
    data.email = { value: email, available: !taken };
    data.email_available = !taken;
  }

  ok(res, data);
});

// ── Profile ─────────────────────────────────────────────────────────────────

const profileUpdateSchema = z.object({
  first_name: z.string().max(100).optional(),
  last_name: z.string().max(100).optional(),
  username: z.string().min(3).max(50).regex(USERNAME_RE).optional(),
  bio: z.string().optional(),
  university: z.string().max(100).optional(),
  faculty: z.string().max(100).optional(),
  study_year: z.string().max(20).optional(),
  student_id: z.string().max(50).optional(),
  campus: z.string().max(100).optional(),
  town: z.string().max(100).optional(),
  language: z.array(z.string()).optional(),
  skills: z.array(z.string()).optional(),
  interests: z.array(z.string()).optional(),
  current_mood: z.string().max(100).optional(),
  previous_education: z.array(z.record(z.unknown())).optional(),
  experiences: z.array(z.record(z.unknown())).optional(),
  portfolio_links: z.array(z.record(z.unknown())).optional(),
  phone_number: z.string().max(30).optional(),
  date_of_birth: z.string().optional().nullable(),
});

usersRouter.get("/profile/", requireAuth, async (req, res) => {
  const me = currentUser(req);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: me.id }, select: userSelect });
  ok(res, serializeUser(user, { viewerId: me.id, counts: await loadUserCounts(me.id) }));
});

/**
 * Profile update.
 *
 * PUT and PATCH share one handler: every field on the schema is optional, so the
 * two are already identical in effect, and DRF's `RetrieveUpdateAPIView` accepted
 * both. `api.ts` sends PATCH, but the inventory records PUT as live too, and a
 * missing PUT is a 404 rather than a 405 — an error the caller cannot interpret.
 */
async function updateProfile(req: Request, res: Response): Promise<void> {
  const input = profileUpdateSchema.parse(req.body ?? {});
  const me = currentUser(req);

  if (input.username) {
    const taken = await prisma.user.findFirst({
      where: { username: { equals: input.username.trim(), mode: "insensitive" }, id: { not: me.id } },
      select: { id: true },
    });
    if (taken) throw conflict("This username is already in use.", { username: ["This username is already in use."] });
  }

  const data: Prisma.UserUpdateInput = {};
  if (input.first_name !== undefined) data.firstName = input.first_name;
  if (input.last_name !== undefined) data.lastName = input.last_name;
  if (input.username !== undefined) data.username = input.username.trim();
  if (input.bio !== undefined) data.bio = input.bio;
  if (input.university !== undefined) data.university = input.university;
  if (input.faculty !== undefined) data.faculty = input.faculty;
  if (input.study_year !== undefined) data.studyYear = input.study_year;
  if (input.student_id !== undefined) data.studentId = input.student_id;
  if (input.campus !== undefined) data.campus = input.campus;
  if (input.town !== undefined) data.town = input.town;
  if (input.current_mood !== undefined) data.currentMood = input.current_mood;
  if (input.phone_number !== undefined) data.phoneNumber = input.phone_number;
  if (input.language !== undefined) data.language = input.language;
  if (input.skills !== undefined) data.skills = input.skills;
  if (input.interests !== undefined) data.interests = input.interests;
  if (input.previous_education !== undefined) data.previousEducation = input.previous_education as Prisma.InputJsonValue;
  if (input.experiences !== undefined) data.experiences = input.experiences as Prisma.InputJsonValue;
  if (input.portfolio_links !== undefined) data.portfolioLinks = input.portfolio_links as Prisma.InputJsonValue;

  if (input.date_of_birth !== undefined) {
    if (!input.date_of_birth?.trim()) {
      throw badRequest("La date de naissance est obligatoire.", {
        date_of_birth: ["La date de naissance est obligatoire."],
      });
    }
    const parsed = parseDate(input.date_of_birth);
    if (!parsed) {
      throw badRequest("Format de date de naissance invalide.", {
        date_of_birth: ["Format de date de naissance invalide."],
      });
    }
    if (getAgeFromDate(parsed) < MINIMUM_AGE) {
      throw badRequest(`Vous devez avoir au moins ${MINIMUM_AGE} ans.`, {
        date_of_birth: [`Vous devez avoir au moins ${MINIMUM_AGE} ans.`],
      });
    }
    data.dateOfBirth = parsed;
  }

  const user = await prisma.user.update({ where: { id: me.id }, data, select: userSelect });
  ok(res, serializeUser(user, { viewerId: me.id, counts: await loadUserCounts(me.id) }), "Profile updated successfully.");
}

usersRouter.patch("/profile/", requireAuth, updateProfile);
usersRouter.put("/profile/", requireAuth, updateProfile);

const MINIMUM_AGE = 16;

function getAgeFromDate(birthDate: Date, today = new Date()): number {
  let age = today.getUTCFullYear() - birthDate.getUTCFullYear();
  const hasHadBirthdayThisYear =
    today.getUTCMonth() > birthDate.getUTCMonth() ||
    (today.getUTCMonth() === birthDate.getUTCMonth() && today.getUTCDate() >= birthDate.getUTCDate());
  if (!hasHadBirthdayThisYear) age -= 1;
  return age;
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value?.trim()) return null;
  const raw = value.trim();

  const dmy = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const parsed = dmy ? new Date(`${dmy[3]}-${dmy[2]}-${dmy[1]}`) : new Date(raw);

  if (Number.isNaN(parsed.getTime()) || parsed > new Date()) return null;
  return parsed;
}

// ── Lookup ──────────────────────────────────────────────────────────────────

usersRouter.get("/search/", requireActor, async (req, res) => {
  const actor = currentActor(req);
  const q = String(req.query.q ?? "").trim();
  const { page, pageSize, skip } = paginationParams(req.query as Record<string, unknown>);

  const where: Prisma.UserWhereInput = {
    isActive: true,
    ...(actor.type === "user" ? { id: { not: actor.user.id } } : {}),
    ...(q
      ? {
          OR: [
            { firstName: { contains: q, mode: "insensitive" as const } },
            { lastName: { contains: q, mode: "insensitive" as const } },
            { username: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({ where, select: userSelect, skip, take: pageSize, orderBy: { dateJoined: "desc" } }),
  ]);

  list(res, users.map(serializeUserSummary), paginate(total, page, pageSize));
});

usersRouter.get("/by-username/:username/", async (req, res) => {
  const user = await prisma.user.findFirst({
    where: { username: { equals: req.params.username, mode: "insensitive" } },
    select: userSelect,
  });
  if (!user) throw notFound("User not found.");

  const viewerId = req.user?.id ?? null;
  ok(res, serializeUser(user, { viewerId, counts: await loadUserCounts(user.id) }));
});

// ── Privacy ─────────────────────────────────────────────────────────────────

const VISIBILITY_VALUES = ["public", "connections", "private"] as const;
const toVisibility = (v: (typeof VISIBILITY_VALUES)[number]) => v.toUpperCase() as ProfileVisibility;

const privacySchema = z.object({
  profile_visibility: z.enum(VISIBILITY_VALUES).optional(),
  post_visibility: z.enum(VISIBILITY_VALUES).optional(),
});

function serializePrivacy(u: { profileVisibility: ProfileVisibility; postVisibility: ProfileVisibility; dataExportRequestedAt: Date | null }) {
  return {
    profile_visibility: u.profileVisibility.toLowerCase(),
    post_visibility: u.postVisibility.toLowerCase(),
    data_export_requested_at: u.dataExportRequestedAt?.toISOString() ?? null,
  };
}

const privacySelect = { profileVisibility: true, postVisibility: true, dataExportRequestedAt: true } as const;

usersRouter.get("/privacy/", requireAuth, async (req, res) => {
  const me = await prisma.user.findUniqueOrThrow({ where: { id: currentUser(req).id }, select: privacySelect });
  ok(res, serializePrivacy(me));
});

usersRouter.put("/privacy/", requireAuth, async (req, res) => {
  const input = privacySchema.parse(req.body ?? {});
  const data: Prisma.UserUpdateInput = {};
  if (input.profile_visibility) data.profileVisibility = toVisibility(input.profile_visibility);
  if (input.post_visibility) data.postVisibility = toVisibility(input.post_visibility);

  const me = await prisma.user.update({ where: { id: currentUser(req).id }, data, select: privacySelect });
  ok(res, serializePrivacy(me), "Privacy settings updated successfully.");
});

// ── Data export ─────────────────────────────────────────────────────────────

const dataExportSchema = z.object({
  include_connections: z.boolean().default(true),
  include_posts: z.boolean().default(true),
});

usersRouter.post("/data-export/", requireAuth, async (req, res) => {
  const input = dataExportSchema.parse(req.body ?? {});
  const me = currentUser(req);

  const user = await prisma.user.update({
    where: { id: me.id },
    data: { dataExportRequestedAt: new Date() },
    select: userSelect,
  });

  const connections = input.include_connections
    ? await prisma.connection.findMany({
        where: { status: "ACCEPTED", OR: [{ requesterId: me.id }, { recipientId: me.id }] },
        include: { requester: { select: userSelect }, recipient: { select: userSelect } },
        orderBy: { createdAt: "desc" },
      })
    : [];

  const posts = input.include_posts
    ? await prisma.post.findMany({
        where: { authorId: me.id },
        select: { id: true, content: true, visibility: true, createdAt: true, updatedAt: true },
        orderBy: { createdAt: "desc" },
      })
    : [];

  ok(
    res,
    {
      profile: serializeUser(user, { viewerId: me.id, counts: await loadUserCounts(me.id) }),
      connections: connections.map((c) => serializeConnection(c, me.id)),
      posts: posts.map((p) => ({
        id: p.id,
        content: p.content,
        visibility: p.visibility.toLowerCase(),
        created_at: p.createdAt.toISOString(),
        updated_at: p.updatedAt.toISOString(),
      })),
      metadata: {
        generated_at: new Date().toISOString(),
        include_connections: input.include_connections,
        include_posts: input.include_posts,
      },
    },
    "Data export generated successfully.",
  );
});

// ── Blocks ──────────────────────────────────────────────────────────────────

const blockCreateSchema = z.object({ blocked_user_id: z.number().int().positive() });

usersRouter.get("/blocks/", requireAuth, async (req, res) => {
  const blocks = await prisma.userBlock.findMany({
    where: { blockerId: currentUser(req).id },
    include: { blocked: { select: userSelect } },
    orderBy: { createdAt: "desc" },
  });

  list(
    res,
    blocks.map((b) => ({
      id: b.id,
      blocked: b.blockedId,
      blocked_user: serializeUserSummary(b.blocked),
      created_at: b.createdAt.toISOString(),
    })),
  );
});

usersRouter.post("/blocks/", requireAuth, async (req, res) => {
  const { blocked_user_id: blockedId } = blockCreateSchema.parse(req.body);
  const me = currentUser(req);

  if (blockedId === me.id) throw badRequest("You cannot block yourself.");
  const target = await prisma.user.findUnique({ where: { id: blockedId }, select: { id: true } });
  if (!target) throw badRequest("User does not exist.", { blocked_user_id: ["User does not exist."] });

  const existing = await prisma.userBlock.findUnique({
    where: { blockerId_blockedId: { blockerId: me.id, blockedId } },
    include: { blocked: { select: userSelect } },
  });
  if (existing) {
    ok(res, { id: existing.id, blocked: blockedId, blocked_user: serializeUserSummary(existing.blocked) }, "User already blocked.");
    return;
  }

  const block = await prisma.userBlock.create({
    data: { blockerId: me.id, blockedId },
    include: { blocked: { select: userSelect } },
  });
  created(
    res,
    { id: block.id, blocked: blockedId, blocked_user: serializeUserSummary(block.blocked), created_at: block.createdAt.toISOString() },
    "User blocked successfully.",
  );
});

usersRouter.delete("/blocks/:id/", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw notFound("Block not found.");
  const block = await prisma.userBlock.findFirst({ where: { id, blockerId: currentUser(req).id } });
  if (!block) throw notFound("Block not found.");

  await prisma.userBlock.delete({ where: { id } });
  ok(res, null, "User unblocked successfully.");
});

// ── Student verification ────────────────────────────────────────────────────

/**
 * POST /api/users/me/verify/ — multipart: `student_id` + `card_image`.
 *
 * The submission is persisted **before** the model is consulted, and the response
 * is the same shape whether or not the model ran. That ordering is deliberate: a
 * slow or failing vision API must never cost a student their submission, and an
 * unverified-but-recorded card can still be approved by an admin from the
 * verification queue.
 */
usersRouter.post("/me/verify/", requireAuth, singleUpload("card_image", "avatar"), async (req, res) => {
  const me = currentUser(req);
  const studentId = String((req.body as { student_id?: unknown })?.student_id ?? "").trim();
  const card = req.file;

  if (!studentId || !card) {
    throw badRequest("student_id and card_image are required", {
      ...(studentId ? {} : { student_id: ["This field is required."] }),
      ...(card ? {} : { card_image: ["This field is required."] }),
    });
  }

  const stored = await storage.put({
    buffer: card.buffer,
    originalName: card.originalname,
    contentType: card.mimetype,
    prefix: "student-cards",
  });

  const user = await prisma.user.update({
    where: { id: me.id },
    data: { studentId, cardImage: stored.url },
    select: { ...userSelect, isVerified: true, university: true },
  });

  let analysis = { verified: false };
  try {
    analysis = await analyseStudentCard(
      card.buffer,
      card.mimetype,
      `${user.firstName} ${user.lastName}`.trim() || user.username,
      user.university,
    );

    if (analysis.verified && !user.isVerified) {
      await prisma.user.update({ where: { id: me.id }, data: { isVerified: true } });
      await notifyVerificationStatus(me.id, true);
    }
  } catch (err) {
    console.error("AI verification failed, falling back to manual:", err);
  }

  ok(res, {
    success: true,
    verified: analysis.verified,
    message: analysis.verified
      ? "Profil mis à jour et certifié par l'IA ! 🎉"
      : "Tes informations ont été enregistrées. La certification est en cours de traitement.",
  });
});

// ── Contact ─────────────────────────────────────────────────────────────────

const contactSchema = z.object({
  name: z.string().min(1).max(255),
  email: z.string().email(),
  subject: z.string().min(1).max(255),
  message: z.string().min(1),
  newsletter: z.boolean().default(false),
});

usersRouter.post("/contact/", async (req, res) => {
  const input = contactSchema.parse(req.body);
  const record = await prisma.contactMessage.create({
    data: { ...input, email: normaliseEmail(input.email) },
    select: { id: true, createdAt: true },
  });
  created(res, { id: record.id, created_at: record.createdAt.toISOString() }, "Message sent successfully.");
});

usersRouter.get("/admin/contact-messages/", requireAuth, requireAdmin, async (req, res) => {
  const { page, pageSize, skip } = paginationParams(req.query as Record<string, unknown>);
  const search = String(req.query.search ?? "").trim();

  const where: Prisma.ContactMessageWhereInput = search
    ? {
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { subject: { contains: search, mode: "insensitive" } },
        ],
      }
    : {};

  const [total, messages] = await Promise.all([
    prisma.contactMessage.count({ where }),
    prisma.contactMessage.findMany({ where, skip, take: pageSize, orderBy: { createdAt: "desc" } }),
  ]);

  list(
    res,
    messages.map((m) => ({ ...m, created_at: m.createdAt.toISOString(), is_read: m.isRead })),
    paginate(total, page, pageSize),
  );
});

usersRouter.get("/admin/contact-messages/:id/", requireAuth, requireAdmin, async (req, res) => {
  const message = await prisma.contactMessage.findUnique({ where: { id: Number(req.params.id) } });
  if (!message) throw notFound("Message not found.");
  ok(res, { ...message, created_at: message.createdAt.toISOString(), is_read: message.isRead });
});

usersRouter.patch("/admin/contact-messages/:id/", requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const input = z.object({ is_read: z.boolean().optional() }).parse(req.body ?? {});

  const existing = await prisma.contactMessage.findUnique({ where: { id } });
  if (!existing) throw notFound("Message not found.");

  const updated = await prisma.contactMessage.update({
    where: { id },
    data: { ...(input.is_read !== undefined ? { isRead: input.is_read } : {}) },
  });
  ok(res, { ...updated, created_at: updated.createdAt.toISOString(), is_read: updated.isRead });
});

usersRouter.delete("/admin/contact-messages/:id/", requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const existing = await prisma.contactMessage.findUnique({ where: { id } });
  if (!existing) throw notFound("Message not found.");

  await prisma.contactMessage.delete({ where: { id } });
  ok(res, null, "Message deleted.");
});

// ── Connections ─────────────────────────────────────────────────────────────

usersRouter.get("/:id/connections/", requireAuth, async (req, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) throw notFound("User not found.");
  const me = currentUser(req);

  if (targetId !== me.id && env.connectionListVisibility !== "public_profile") {
    throw forbidden("Not authorized to view this user's connections.");
  }

  const target = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true } });
  if (!target) throw notFound("User not found.");

  const connections = await prisma.connection.findMany({
    where: { OR: [{ requesterId: targetId }, { recipientId: targetId }] },
    include: { requester: { select: userSelect }, recipient: { select: userSelect } },
    orderBy: { createdAt: "desc" },
  });

  list(res, connections.map((c) => serializeConnection(c, me.id)));
});

usersRouter.post("/:id/connections/", requireAuth, async (req, res) => {
  await createConnectionRequest(req, res, Number(req.params.id));
});

usersRouter.delete("/:id/connections/:connectionId/", requireAuth, async (req, res) => {
  const connectionId = Number(req.params.connectionId);
  if (!Number.isInteger(connectionId) || connectionId <= 0) throw notFound("Connection not found.");
  const me = currentUser(req);

  const connection = await prisma.connection.findUnique({ where: { id: connectionId } });
  if (!connection) throw notFound("Connection not found.");
  if (connection.requesterId !== me.id && connection.recipientId !== me.id) {
    throw forbidden("Not authorized to delete this connection.");
  }

  await prisma.connection.delete({ where: { id: connectionId } });
  res.status(204).send();
});

usersRouter.get("/:id/connection-relation/", requireAuth, async (req, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) throw notFound("User not found.");
  const me = currentUser(req);

  if (targetId === me.id) {
    ok(res, {
      target_user_id: targetId,
      is_self: true,
      is_connected: false,
      can_connect: false,
      can_disconnect: false,
      connection: null,
    });
    return;
  }

  const target = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true } });
  if (!target) throw notFound("User not found.");

  const connection = await findRelation(me.id, targetId);

  // `is_connected` is true for a PENDING request too. That mirrors the behaviour
  // the client's button states already depend on; narrowing it to ACCEPTED would
  // make a pending request render as "connect" and allow a duplicate.
  ok(res, {
    target_user_id: targetId,
    is_self: false,
    is_connected: connection !== null,
    can_connect: connection === null,
    can_disconnect: connection !== null,
    connection: connection ? serializeConnection(connection, me.id) : null,
  });
});

usersRouter.post("/:id/connection-relation/", requireAuth, async (req, res) => {
  await createConnectionRequest(req, res, Number(req.params.id));
});

usersRouter.patch("/:id/connection-relation/", requireAuth, async (req, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) throw notFound("User not found.");
  const me = currentUser(req);

  const connection = await findRelation(me.id, targetId);
  if (!connection) throw notFound("Connection not found.");
  if (connection.recipientId !== me.id) throw forbidden("Only the recipient can accept the connection request.");
  if (connection.status === "ACCEPTED") throw badRequest("Connection is already accepted.");

  const updated = await prisma.connection.update({
    where: { id: connection.id },
    data: { status: "ACCEPTED" },
    include: { requester: { select: userSelect }, recipient: { select: userSelect } },
  });

  const accepter = await prisma.user.findUniqueOrThrow({
    where: { id: me.id },
    select: { id: true, username: true, firstName: true, lastName: true, avatar: true },
  });
  await notifyConnectionAccepted(accepter, updated.requesterId, updated.id);

  ok(res, serializeConnection(updated, me.id), "Connection accepted successfully.");
});

usersRouter.delete("/:id/connection-relation/", requireAuth, async (req, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) throw notFound("User not found.");
  const me = currentUser(req);

  if (targetId === me.id) throw badRequest("Cannot disconnect from yourself.");

  const connection = await findRelation(me.id, targetId);
  if (!connection) throw notFound("Connection not found.");

  await prisma.connection.delete({ where: { id: connection.id } });
  res.status(204).send();
});

// Registered last so the literal routes above (profile/, search/, auth/…) win.
// Express 5 uses path-to-regexp v8, which removed inline regex params, so the
// numeric constraint is enforced here rather than in the path.
usersRouter.get("/:id/", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw notFound("User not found.");

  const user = await prisma.user.findUnique({ where: { id }, select: userSelect });
  if (!user) throw notFound("User not found.");

  const viewerId = req.user?.id ?? null;
  ok(res, serializeUser(user, { viewerId, counts: await loadUserCounts(user.id) }));
});
