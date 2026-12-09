/**
 * Lightweight, SSRF-hardened OpenGraph / HTML title preview fetcher.
 *
 * Used by:
 * - GET /api/conversations/link-preview/?url=... (WhatsApp-style chat preview)
 * - Auto-captured Sphere links in POST /api/conversations/:id/messages/
 */

import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import net from "node:net";
import { redisCommands, redisKey } from "../lib/redis.js";
import { isSafeHttpUrl } from "../lib/urlSafety.js";
import { detectLinkProvider } from "../routes/spheres/projectHub.routes.js";

export interface LinkPreviewData {
  url: string;
  title: string | null;
  description: string | null;
  image: string | null;
  site_name: string;
  provider: string;
}

const CACHE_TTL_SECONDS = 24 * 60 * 60; // 24h
const MAX_HTML_BYTES = 64 * 1024; // 64 KB cap
const FETCH_TIMEOUT_MS = 2500;
const MEMORY_CACHE_LIMIT = 300;
const memoryCache = new Map<string, { value: LinkPreviewData; expiresAt: number }>();

const BLOCKED_HOST_RE = /^(localhost|.*\.local|.*\.internal|.*\.localhost|metadata\.google\.internal)$/i;

export function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = ip.trim().toLowerCase().replace(/^::ffff:/, "");
  if (net.isIPv4(cleaned)) {
    const parts = cleaned.split(".").map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local / AWS & GCP metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
    if (a === 192 && b === 168) return true; // RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (net.isIPv6(cleaned)) {
    if (cleaned === "::1" || cleaned === "::" || cleaned.startsWith("fc") || cleaned.startsWith("fd")) return true;
    if (cleaned.startsWith("fe8") || cleaned.startsWith("fe9") || cleaned.startsWith("fea") || cleaned.startsWith("feb")) {
      return true;
    }
    return false;
  }
  return true;
}

async function assertPublicHostname(hostname: string): Promise<boolean> {
  const host = hostname.trim().toLowerCase();
  if (!host || BLOCKED_HOST_RE.test(host)) return false;
  if (net.isIP(host)) return !isPrivateOrReservedIp(host);
  try {
    const addresses = await lookup(host, { all: true });
    if (!addresses.length) return false;
    return addresses.every((entry) => !isPrivateOrReservedIp(entry.address));
  } catch {
    return false;
  }
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/\s+/g, " ")
    .trim();
}

function extractMetaContent(html: string, keys: string[]): string | null {
  const metaTags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of metaTags) {
    const propMatch = /(?:property|name)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(tag);
    const key = (propMatch?.[1] || propMatch?.[2] || propMatch?.[3] || "").toLowerCase().trim();
    if (!keys.includes(key)) continue;
    const contentMatch = /content\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    const rawVal = contentMatch?.[1] ?? contentMatch?.[2] ?? contentMatch?.[3] ?? "";
    const decoded = decodeHtmlEntities(rawVal);
    if (decoded) return decoded;
  }
  return null;
}

export function parseOpenGraphHtml(html: string, pageUrl: string): LinkPreviewData {
  const parsedUrl = new URL(pageUrl);
  const hostname = parsedUrl.hostname.replace(/^www\./i, "");
  const provider = detectLinkProvider(pageUrl);

  const ogTitle = extractMetaContent(html, ["og:title", "twitter:title"]);
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const htmlTitle = titleMatch?.[1] ? decodeHtmlEntities(titleMatch[1]) : null;
  const rawTitle = ogTitle || htmlTitle;
  const title = rawTitle ? rawTitle.slice(0, 140) : null;

  const rawDesc = extractMetaContent(html, ["og:description", "twitter:description", "description"]);
  const description = rawDesc ? rawDesc.slice(0, 220) : null;

  const rawSite = extractMetaContent(html, ["og:site_name"]);
  const site_name = (rawSite || hostname).slice(0, 60);

  let image: string | null = null;
  const rawImg = extractMetaContent(html, ["og:image", "og:image:secure_url", "twitter:image", "twitter:image:src"]);
  if (rawImg) {
    try {
      const resolved = new URL(rawImg, pageUrl).toString();
      if (isSafeHttpUrl(resolved) && resolved.length <= 1024) {
        image = resolved;
      }
    } catch {
      image = null;
    }
  }

  return {
    url: pageUrl,
    title,
    description,
    image,
    site_name,
    provider,
  };
}

async function readHeadLimited(res: globalThis.Response, maxBytes: number): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    while (received < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const slice = received + value.byteLength > maxBytes ? value.subarray(0, maxBytes - received) : value;
      chunks.push(slice);
      received += slice.byteLength;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString("utf8");
}

function getCacheKey(url: string): string {
  const hash = createHash("sha256").update(url).digest("hex").slice(0, 32);
  return redisKey("linkpreview", "v1", hash);
}

export async function fetchLinkPreview(rawUrl: string): Promise<LinkPreviewData | null> {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048 || !isSafeHttpUrl(trimmed)) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const fallback: LinkPreviewData = {
    url: trimmed,
    title: null,
    description: null,
    image: null,
    site_name: parsed.hostname.replace(/^www\./i, ""),
    provider: detectLinkProvider(trimmed),
  };

  const cacheKey = getCacheKey(trimmed);

  // 1. Check in-memory cache
  const memHit = memoryCache.get(cacheKey);
  if (memHit && memHit.expiresAt > Date.now()) {
    return memHit.value;
  }

  // 2. Check Redis cache
  const redisClient = redisCommands();
  if (redisClient) {
    try {
      const cached = await redisClient.get(cacheKey);
      if (cached) {
        const parsedCached = JSON.parse(cached) as LinkPreviewData;
        memoryCache.set(cacheKey, { value: parsedCached, expiresAt: Date.now() + 10 * 60 * 1000 });
        return parsedCached;
      }
    } catch {
      // Redis optional
    }
  }

  // 3. SSRF protection before outbound request
  const isPublic = await assertPublicHostname(parsed.hostname);
  if (!isPublic) return fallback;

  let preview = fallback;
  try {
    const response = await fetch(trimmed, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        "User-Agent": "CampusSphereLinkPreview/1.0 (+https://campussphere.app)",
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
        "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
      },
    });

    if (response.ok) {
      const finalUrl = response.url || trimmed;
      const finalHost = new URL(finalUrl).hostname;
      const finalIsPublic = finalHost === parsed.hostname ? true : await assertPublicHostname(finalHost);
      const contentType = (response.headers.get("content-type") || "").toLowerCase();

      if (finalIsPublic && (contentType.includes("text/html") || contentType.includes("application/xhtml"))) {
        const html = await readHeadLimited(response, MAX_HTML_BYTES);
        if (html) {
          preview = parseOpenGraphHtml(html, finalUrl);
          // Preserve original requested URL for consistent client matching
          preview.url = trimmed;
        }
      }
    }
  } catch {
    preview = fallback;
  }

  // 4. Store in memory + Redis (even fallback, to avoid hammering unreachable hosts)
  if (memoryCache.size >= MEMORY_CACHE_LIMIT) {
    const firstKey = memoryCache.keys().next().value;
    if (firstKey) memoryCache.delete(firstKey);
  }
  memoryCache.set(cacheKey, { value: preview, expiresAt: Date.now() + 10 * 60 * 1000 });
  if (redisClient) {
    try {
      await redisClient.set(cacheKey, JSON.stringify(preview), "EX", CACHE_TTL_SECONDS);
    } catch {
      // Redis optional
    }
  }

  return preview;
}
