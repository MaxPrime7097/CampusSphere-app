/**
 * Token lifecycle — mounted at /api/auth/.
 *
 * @status ACTIVE  POST /api/auth/refresh/  (web + sphera-app)
 *
 * Supabase exchange and profile completion land alongside these; see
 * API_CONTRACT §3.1.
 */

import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { clearAuthCookies, getRefreshTokenCookie, setAuthCookies } from "../lib/authCookies.js";
import { issueTokenPair, verifyToken } from "../lib/jwt.js";
import { ok } from "../lib/envelope.js";
import { unauthenticated } from "../lib/errors.js";
import { createPartnerWsTicket, createSsoCode, consumeSsoCode, createWsTicket } from "../lib/ephemeralTokens.js";
import {
  cacheRotatedRefreshPair,
  getRotatedRefreshPair,
  isTokenIssuedBeforeRevocation,
} from "../lib/sessionRevocation.js";
import { currentActor, currentUser, requireActor, requireAdmin, requireAuth } from "../middleware/auth.js";
import { clientIp, rateLimit } from "../middleware/rateLimit.js";
import { supabaseCompleteProfile, supabaseDebug, supabaseExchange } from "./supabaseAuth.js";
import { getCampusStatus } from "./campusStatus.js";

export const authRouter: Router = Router();

/** @status ACTIVE — web & waitlist */
authRouter.get("/campus-status/", getCampusStatus);

const refreshSchema = z.object({ refresh: z.string().min(1).optional() });

authRouter.post("/refresh/", async (req, res) => {
  const parsed = refreshSchema.parse(req.body ?? {});
  const fromCookie = !parsed.refresh;
  const refresh = parsed.refresh ?? getRefreshTokenCookie(req);
  if (!refresh) {
    throw unauthenticated("Refresh token is required.");
  }

  let claims: ReturnType<typeof verifyToken>;
  try {
    claims = verifyToken(refresh, "refresh");
  } catch (err) {
    if (fromCookie) clearAuthCookies(res);
    throw err;
  }

  const isPartnerToken = claims.account_type === "partner";
  const revocationKey = isPartnerToken ? `partner:${claims.user_id}` : claims.user_id;

  if (await isTokenIssuedBeforeRevocation(revocationKey, claims.iat)) {
    if (fromCookie) clearAuthCookies(res);
    throw unauthenticated("Token has been revoked.");
  }

  // Concurrent tabs refreshing with the same refresh token within 20s share the rotated pair.
  const gracePair = await getRotatedRefreshPair(claims.jti);
  if (gracePair) {
    const activeActor = isPartnerToken
      ? await prisma.impactPartner.findUnique({ where: { id: claims.user_id }, select: { id: true, isActive: true } })
      : await prisma.user.findUnique({ where: { id: claims.user_id }, select: { id: true, isActive: true } });

    if (!activeActor || !activeActor.isActive) {
      if (fromCookie) clearAuthCookies(res);
      throw unauthenticated("Account is no longer active.");
    }
    setAuthCookies(res, gracePair);
    res.status(200).json(gracePair);
    return;
  }

  if (isPartnerToken) {
    const partner = await prisma.impactPartner.findUnique({
      where: { id: claims.user_id },
      select: { id: true, isActive: true },
    });
    if (!partner || !partner.isActive) {
      if (fromCookie) clearAuthCookies(res);
      throw unauthenticated("Account is no longer active.");
    }
    const { accessToken, refreshToken } = issueTokenPair(partner.id, "partner");
    const rotatedPair = { access: accessToken, refresh: refreshToken };
    await cacheRotatedRefreshPair(claims.jti, rotatedPair);
    setAuthCookies(res, rotatedPair);
    res.status(200).json(rotatedPair);
    return;
  }

  // Django configured BLACKLIST_AFTER_ROTATION but never installed the
  // token_blacklist app, so revocation silently did nothing. Checked properly here.
  const revoked = await prisma.revokedToken.findUnique({ where: { jti: claims.jti } });
  if (revoked) {
    if (fromCookie) clearAuthCookies(res);
    throw unauthenticated("Token has been revoked.");
  }

  const user = await prisma.user.findUnique({
    where: { id: claims.user_id },
    select: { id: true, isActive: true },
  });
  if (!user || !user.isActive) {
    if (fromCookie) clearAuthCookies(res);
    throw unauthenticated("Account is no longer active.");
  }

  // Sliding 90-day rotating refresh pair; client stores both `access` and `refresh`.
  const { accessToken, refreshToken } = issueTokenPair(user.id);

  await prisma.revokedToken.upsert({
    where: { jti: claims.jti },
    create: { jti: claims.jti, userId: user.id, expiresAt: new Date(claims.exp * 1000) },
    update: {},
  });

  const rotatedPair = { access: accessToken, refresh: refreshToken };
  await cacheRotatedRefreshPair(claims.jti, rotatedPair);
  setAuthCookies(res, rotatedPair);

  res.status(200).json(rotatedPair);
});

// ── Supabase-backed auth ────────────────────────────────────────────────────
// The main web app's only login path: it authenticates against Supabase, then
// exchanges that token here for ours.

/** @status ACTIVE — web */
authRouter.post("/supabase/exchange/", supabaseExchange);

/** @status ACTIVE — web */
authRouter.post("/supabase/complete-profile/", requireAuth, supabaseCompleteProfile);

/** @status DEPRECATED — diagnostic; admin-gated, unlike the Django original */
authRouter.get("/supabase/debug/", requireAuth, requireAdmin, supabaseDebug);

// ── Cross-App Ephemeral SSO & WebSocket Tickets ─────────────────────────────

const ssoCodeRateLimit = rateLimit({
  scope: "sso-code",
  limit: 60,
  windowSeconds: 300,
  key: (req) => `${clientIp(req)}:u:${req.user?.id ?? "anon"}`,
});

const ssoExchangeRateLimit = rateLimit({
  scope: "sso-exchange",
  limit: 60,
  windowSeconds: 300,
});

const wsTicketRateLimit = rateLimit({
  scope: "ws-ticket",
  limit: 120,
  windowSeconds: 300,
  key: (req) => `${clientIp(req)}:u:${req.partner ? `p:${req.partner.id}` : (req.user?.id ?? "anon")}`,
});

const ssoExchangeSchema = z.object({
  code: z.string().trim().min(16).max(256),
});

/** Issue a 60s single-use opaque code so tokens never travel in SSO URLs. */
authRouter.post("/sso/code/", requireAuth, ssoCodeRateLimit, async (req, res) => {
  const user = currentUser(req);
  const code = await createSsoCode(user.id);
  ok(res, { code, expires_in: 60 });
});

/** Exchange a single-use SSO code for fresh access & refresh tokens. */
authRouter.post("/sso/exchange/", ssoExchangeRateLimit, async (req, res) => {
  const { code } = ssoExchangeSchema.parse(req.body ?? {});
  const userId = await consumeSsoCode(code);
  if (!userId) throw unauthenticated("SSO code is invalid or expired.");

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, isActive: true },
  });
  if (!user || !user.isActive) throw unauthenticated("Account is no longer active.");

  const { accessToken, refreshToken } = issueTokenPair(user.id);
  setAuthCookies(res, { accessToken, refreshToken });
  ok(res, { access: accessToken, refresh: refreshToken });
});

/** Issue a 30s single-use ticket for WebSocket upgrades without exposing JWTs in URLs. */
authRouter.post("/ws-ticket/", requireActor, wsTicketRateLimit, async (req, res) => {
  const actor = currentActor(req);
  const ticket =
    actor.type === "partner"
      ? await createPartnerWsTicket(actor.partner.id)
      : await createWsTicket(actor.user.id);
  ok(res, { ticket, expires_in: 30 });
});
