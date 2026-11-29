/**
 * Pure URL sanitization helper so links cannot inject javascript:, data:, or vbscript: schemes.
 */

const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])
const HAS_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/

export function sanitizeHref(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null
  const trimmed = rawUrl.trim()
  if (!trimmed) return null

  if (trimmed.startsWith('#')) return trimmed
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.includes('\\')) return null
    return trimmed
  }

  if (!HAS_SCHEME_RE.test(trimmed)) return null

  try {
    const parsed = new URL(trimmed)
    return SAFE_PROTOCOLS.has(parsed.protocol) ? trimmed : null
  } catch {
    return null
  }
}
