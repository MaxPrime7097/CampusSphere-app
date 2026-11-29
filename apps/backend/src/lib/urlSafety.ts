/**
 * URL and CSV safety helpers to prevent link-scheme XSS (javascript:/data:/vbscript:)
 * and CSV formula injection across user-submitted fields.
 */

const SAFE_HTTP_PROTOCOLS = new Set(["http:", "https:"]);
const EXPLICIT_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

/** Returns true strictly for well-formed http:// or https:// URLs. */
export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return SAFE_HTTP_PROTOCOLS.has(parsed.protocol);
  } catch {
    return false;
  }
}

/**
 * Normalizes optional user-entered external URLs: rejects explicit non-HTTP
 * schemes (e.g. javascript:, data:, vbscript:) and prepends https:// when no
 * scheme was supplied. Returns null if empty or invalid.
 */
export function normalizeSafeHttpUrl(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  if (EXPLICIT_SCHEME_RE.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return null;
  }
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return isSafeHttpUrl(candidate) ? candidate : null;
}

/**
 * Returns true for safe http(s) URLs or local /media/... storage paths
 * (excluding protocol-relative //, backslashes, or .. traversal segments).
 */
export function isSafeMediaUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//") || trimmed.includes("\\") || /(?:^|\/)\.\.(?:\/|$)/.test(trimmed)) {
      return false;
    }
    return trimmed.startsWith("/media/");
  }
  return isSafeHttpUrl(trimmed);
}

/**
 * Escapes a CSV cell and neutralizes spreadsheet formula injection prefixes
 * (=, +, -, @, tab, carriage return) by prefixing a single quote.
 */
export function sanitizeCsvCell(value: string | null | undefined): string {
  if (!value) return '""';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}
