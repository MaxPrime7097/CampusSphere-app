import type { NextFunction, Request, Response } from "express";
import { getAccessTokenCookie, getRefreshTokenCookie } from "../lib/authCookies.js";
import { ApiError } from "../lib/errors.js";
import { extractOriginFromReferer, isAllowedOrigin, isSameHostOrigin } from "../lib/origins.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function readHeader(req: Request, name: string): string | undefined {
  if (typeof req.header === "function") {
    return req.header(name);
  }
  const value = (req.headers as Record<string, string | string[] | undefined> | undefined)?.[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Enforces Origin/Referer & Sec-Fetch-Site validation on mutating requests
 * authenticated solely via HttpOnly auth cookies (without explicit `Authorization`).
 */
export function csrfOriginGuard(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    return next();
  }

  // Browsers never attach `Authorization` automatically across origins.
  const authHeader = readHeader(req, "authorization")?.trim();
  if (authHeader) {
    return next();
  }

  // Only guard cookie-authenticated mutations.
  const hasAuthCookie = Boolean(getAccessTokenCookie(req) || getRefreshTokenCookie(req));
  if (!hasAuthCookie) {
    return next();
  }

  const secFetchSite = readHeader(req, "sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite === "cross-site") {
    throw new ApiError(403, "Cross-site cookie mutation rejected.", { code: "csrf_rejected" });
  }

  const origin = readHeader(req, "origin")?.trim();
  const referer = readHeader(req, "referer")?.trim();
  const candidateOrigin = origin || extractOriginFromReferer(referer);
  const host = readHeader(req, "x-forwarded-host") || readHeader(req, "host");

  if (!candidateOrigin || (!isAllowedOrigin(candidateOrigin) && !isSameHostOrigin(candidateOrigin, host))) {
    throw new ApiError(403, "Invalid or missing request origin for cookie-authenticated request.", {
      code: "csrf_rejected",
    });
  }

  next();
}
