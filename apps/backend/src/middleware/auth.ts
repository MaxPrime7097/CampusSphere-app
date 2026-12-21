/**
 * Authentication middleware.
 *
 * `attachUser` is permissive and runs globally: several routes are legitimately
 * dual-mode (`/api/users/auth/me/` answers `authenticated:false` rather than 401,
 * and public resource reads vary their payload by viewer). `requireAuth` is the
 * explicit gate.
 */

import type { NextFunction, Request, Response } from "express";
import type { PartnerOrgType } from "@prisma/client";
import { getAccessTokenCookie } from "../lib/authCookies.js";
import { bearerToken, verifyToken } from "../lib/jwt.js";
import { prisma } from "../lib/prisma.js";
import { forbidden, unauthenticated } from "../lib/errors.js";
import { isAccessJtiRevoked, isTokenIssuedBeforeRevocation } from "../lib/sessionRevocation.js";

export interface AuthUser {
  id: number;
  username: string;
  email: string;
  isStaff: boolean;
  isSuperuser: boolean;
  isActive: boolean;
}

export interface AuthPartner {
  id: number;
  slug: string;
  name: string;
  email: string;
  organizationType: PartnerOrgType;
  isVerified: boolean;
  isActive: boolean;
}

export type AuthActor =
  | { type: "user"; user: AuthUser }
  | { type: "partner"; partner: AuthPartner };

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
      partner?: AuthPartner;
      authSource?: "bearer" | "cookie";
      accessTokenRaw?: string;
      /** Set when a token was supplied but rejected, for diagnostics only. */
      authError?: string;
    }
  }
}

/** Resolve the bearer header or HttpOnly cookie token to a user or partner when possible. Never rejects. */
export async function attachUser(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const bearer = bearerToken(req.header("authorization"));
  const cookieToken = bearer ? null : getAccessTokenCookie(req);
  const token = bearer ?? cookieToken;
  if (!token) return next();

  const source: "bearer" | "cookie" = bearer ? "bearer" : "cookie";

  try {
    const claims = verifyToken(token, "access");
    const isPartnerToken = claims.account_type === "partner";
    const revocationKey = isPartnerToken ? `partner:${claims.user_id}` : claims.user_id;

    if (
      (await isAccessJtiRevoked(claims.jti)) ||
      (await isTokenIssuedBeforeRevocation(revocationKey, claims.iat))
    ) {
      req.authError = "Token has been revoked.";
      return next();
    }

    if (isPartnerToken) {
      const partner = await prisma.impactPartner.findUnique({
        where: { id: claims.user_id },
        select: {
          id: true,
          slug: true,
          name: true,
          email: true,
          organizationType: true,
          isVerified: true,
          isActive: true,
        },
      });
      if (partner && partner.isActive) {
        req.partner = partner;
        req.authSource = source;
        req.accessTokenRaw = token;
      } else {
        req.authError = partner ? "inactive_partner" : "unknown_partner";
      }
    } else {
      const user = await prisma.user.findUnique({
        where: { id: claims.user_id },
        select: { id: true, username: true, email: true, isStaff: true, isSuperuser: true, isActive: true },
      });
      if (user && user.isActive) {
        req.user = user;
        req.authSource = source;
        req.accessTokenRaw = token;
      } else {
        req.authError = user ? "inactive_account" : "unknown_user";
      }
    }
  } catch (error) {
    req.authError = error instanceof Error ? error.message : "invalid_token";
  }
  next();
}

/** Gate a route on human user authentication. */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) throw unauthenticated(req.authError ?? "Authentication credentials were not provided.");
  next();
}

/** Gate a route on Impact Partner authentication. */
export function requirePartner(req: Request, _res: Response, next: NextFunction): void {
  if (!req.partner) throw unauthenticated(req.authError ?? "Impact Partner authentication required.");
  next();
}

/** Gate a route on either User or Impact Partner authentication. */
export function requireActor(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user && !req.partner) {
    throw unauthenticated(req.authError ?? "Authentication credentials were not provided.");
  }
  next();
}

/**
 * Gate a route on platform-admin privileges.
 * Role resolution matches the Django matrix: superuser -> super_admin,
 * staff -> admin, otherwise no admin access.
 */
export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) throw unauthenticated();
  if (!req.user.isStaff && !req.user.isSuperuser) throw forbidden("Admin access required.");
  next();
}

/** The authenticated user, or throw. Convenience for handlers behind `requireAuth`. */
export function currentUser(req: Request): AuthUser {
  if (!req.user) throw unauthenticated();
  return req.user;
}

/** The authenticated Impact Partner, or throw. Convenience for handlers behind `requirePartner`. */
export function currentPartner(req: Request): AuthPartner {
  if (!req.partner) throw unauthenticated();
  return req.partner;
}

/** The authenticated actor (either user or partner), or throw. */
export function currentActor(req: Request): AuthActor {
  if (req.partner) return { type: "partner", partner: req.partner };
  if (req.user) return { type: "user", user: req.user };
  throw unauthenticated();
}
