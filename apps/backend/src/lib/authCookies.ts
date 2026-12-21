import type { CookieOptions, Request, Response } from "express";
import { env } from "../config/env.js";

/**
 * Parse a `Cookie` HTTP header into key -> value pairs.
 * Preserves first occurrence per RFC 6265 and tolerates malformed `%` escapes.
 */
export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;

  for (const part of cookieHeader.split(";")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx <= 0) continue;
    const rawName = part.slice(0, eqIdx).trim();
    if (!rawName || Object.prototype.hasOwnProperty.call(cookies, rawName)) continue;

    let rawValue = part.slice(eqIdx + 1).trim();
    if (rawValue.length >= 2 && rawValue.startsWith('"') && rawValue.endsWith('"')) {
      rawValue = rawValue.slice(1, -1);
    }
    try {
      cookies[rawName] = decodeURIComponent(rawValue);
    } catch {
      cookies[rawName] = rawValue;
    }
  }

  return cookies;
}

/** Safely read the `Cookie` header from either Express Request or lightweight test mocks. */
export function readCookieHeader(req: Request): string | undefined {
  if (typeof req.header === "function") {
    return req.header("cookie");
  }
  const raw = (req.headers as Record<string, string | string[] | undefined> | undefined)?.cookie;
  return Array.isArray(raw) ? raw.join("; ") : raw;
}

/** Read the raw access JWT from the HttpOnly cookie, if present and enabled. */
export function getAccessTokenCookie(req: Request): string | null {
  if (!env.authCookies.enabled) return null;
  const cookies = parseCookies(readCookieHeader(req));
  const value = cookies[env.authCookies.accessCookieName];
  return value ? value : null;
}

/** Read the raw refresh JWT from the HttpOnly cookie, if present and enabled. */
export function getRefreshTokenCookie(req: Request): string | null {
  if (!env.authCookies.enabled) return null;
  const cookies = parseCookies(readCookieHeader(req));
  const value = cookies[env.authCookies.refreshCookieName];
  return value ? value : null;
}

/** Shared HttpOnly auth cookie flags matching setCookie/clearCookie requirements. */
export function buildAuthCookieOptions(maxAgeSeconds: number, path = "/api"): CookieOptions {
  return {
    httpOnly: true,
    secure: env.authCookies.secure,
    sameSite: env.authCookies.sameSite,
    path,
    maxAge: maxAgeSeconds * 1000,
    ...(env.authCookies.domain ? { domain: env.authCookies.domain } : {}),
  };
}

/** Emit HttpOnly access and refresh cookies alongside JSON tokens (SEC-017 Phase 1). */
export function setAuthCookies(
  res: Response,
  tokens: { accessToken?: string; refreshToken?: string; access?: string; refresh?: string },
): void {
  if (!env.authCookies.enabled) return;

  const access = tokens.accessToken ?? tokens.access;
  const refresh = tokens.refreshToken ?? tokens.refresh;

  if (access) {
    res.cookie(env.authCookies.accessCookieName, access, buildAuthCookieOptions(env.jwt.accessTtlSeconds));
  }
  if (refresh) {
    res.cookie(env.authCookies.refreshCookieName, refresh, buildAuthCookieOptions(env.jwt.refreshTtlSeconds));
  }
}

/** Clear both HttpOnly auth cookies with matching Path/Domain/SameSite/Secure attributes. */
export function clearAuthCookies(res: Response): void {
  const clearOpts: CookieOptions = {
    httpOnly: true,
    secure: env.authCookies.secure,
    sameSite: env.authCookies.sameSite,
    path: "/api",
    ...(env.authCookies.domain ? { domain: env.authCookies.domain } : {}),
  };

  res.clearCookie(env.authCookies.accessCookieName, clearOpts);
  res.clearCookie(env.authCookies.refreshCookieName, clearOpts);
}
