import katex from 'katex'

export function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

const MAX_KATEX_CACHE = 500
const katexCache = new Map<string, string>()

export function renderKatexHtml(expr: string, displayMode: boolean): string {
  const trimmed = expr.trim()
  const cacheKey = `${displayMode ? 'D' : 'I'}:${trimmed}`
  const cached = katexCache.get(cacheKey)
  if (cached !== undefined) return cached

  let html: string
  try {
    html = katex.renderToString(trimmed, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    })
  } catch {
    html = escapeHtml(expr)
  }

  if (katexCache.size >= MAX_KATEX_CACHE) {
    const oldestKey = katexCache.keys().next().value
    if (oldestKey !== undefined) katexCache.delete(oldestKey)
  }
  katexCache.set(cacheKey, html)
  return html
}

export function splitTableRow(rowStr: string): string[] {
  let s = rowStr.trim()
  if (s.startsWith('|')) s = s.slice(1)
  if (s.endsWith('|')) s = s.slice(0, -1)
  return s.split('|').map(c => c.trim())
}

export function isTableSeparator(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed.includes('-')) return false
  const cells = splitTableRow(trimmed)
  if (cells.length === 0) return false
  return cells.every(c => /^:?-{2,}:?$/.test(c.trim()))
}
