import { env } from "../config/env.js";

export const DEV_LAN_ORIGIN_RE =
  /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)(?::\d+)?$/;

/** Native Capacitor WebView origins (Android & iOS) — always allowed regardless of env CSV overrides. */
const CAPACITOR_NATIVE_ORIGINS = new Set([
  "https://localhost",
  "capacitor://localhost",
]);

/** Returns true when `origin` is permitted by CORS / CSRF configuration. */
export function isAllowedOrigin(origin: string): boolean {
  if (!origin) return false;
  if (CAPACITOR_NATIVE_ORIGINS.has(origin)) return true;
  if (env.corsAllowedOrigins.includes(origin)) return true;
  // Mode Réseau Local / Hotspot : autoriser localhost et IP privées uniquement hors production
  if (!env.isProduction && DEV_LAN_ORIGIN_RE.test(origin)) {
    return true;
  }
  return false;
}

/** Extracts `protocol://host[:port]` origin from a Referer header, or null if invalid. */
export function extractOriginFromReferer(referer: string | undefined): string | null {
  if (!referer) return null;
  try {
    const parsed = new URL(referer);
    return parsed.origin === "null" ? null : parsed.origin;
  } catch {
    return null;
  }
}

/** Checks whether `origin`'s host matches the incoming request `Host` header. */
export function isSameHostOrigin(origin: string, hostHeader: string | undefined): boolean {
  if (!origin || !hostHeader) return false;
  const host = hostHeader.split(",")[0]?.trim().toLowerCase();
  if (!host) return false;
  try {
    return new URL(origin).host.toLowerCase() === host;
  } catch {
    return false;
  }
}
