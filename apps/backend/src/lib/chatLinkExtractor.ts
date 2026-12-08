import { isSafeHttpUrl } from "./urlSafety.js";
import { detectLinkProvider } from "../routes/spheres/projectHub.routes.js";

export interface ExtractedChatLink {
  url: string;
  normalizedUrl: string;
  provider: string;
  category: "doc" | "design" | "code" | "slides" | "reference" | "other";
  title: string;
}

const URL_REGEX = /https?:\/\/[^\s<>"'`]+/gi;

const PROVIDER_LABELS: Record<string, string> = {
  gdocs: "Google Docs",
  figma: "Figma",
  github: "GitHub",
  overleaf: "Overleaf",
  notion: "Notion",
  canva: "Canva",
  miro: "Miro",
};

const PROVIDER_CATEGORY: Record<string, ExtractedChatLink["category"]> = {
  gdocs: "doc",
  overleaf: "doc",
  notion: "doc",
  figma: "design",
  miro: "design",
  canva: "slides",
  github: "code",
};

/**
 * Sphere group conversations are named `<Sphere Name> [sphere-<id>]`.
 */
export function extractSphereIdFromConversationName(name?: string | null): number | null {
  if (!name) return null;
  const match = /\[?sphere-(\d+)\]?/i.exec(name);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function stripTrailingPunctuation(raw: string): string {
  let url = raw.trim();
  while (/[.,;:!?'"\])>}]+$/.test(url)) {
    const last = url[url.length - 1];
    if (last === ")" && (url.match(/\(/g)?.length ?? 0) >= (url.match(/\)/g)?.length ?? 0)) {
      break;
    }
    url = url.slice(0, -1);
  }
  return url;
}

export function normalizeLinkUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const pathname = parsed.pathname.replace(/\/+$/, "") || "/";
    return `${parsed.protocol.toLowerCase()}//${parsed.hostname.toLowerCase()}${pathname}${parsed.search}`;
  } catch {
    return rawUrl.trim().replace(/\/+$/, "").toLowerCase();
  }
}

function deriveReadableTitle(content: string, matchIndex: number, rawUrl: string, provider: string): string {
  // Check short contextual text right before the URL on the same line (e.g. "Maquette accueil : https://...")
  const before = content.slice(Math.max(0, matchIndex - 100), matchIndex);
  const lastLine = before.split(/\r?\n/).pop() ?? "";
  const cleanedContext = lastLine
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/^[\s\-•:*>]+/, "")
    .replace(/[\s\-:=>]+$/, "")
    .trim();

  if (cleanedContext.length >= 4 && cleanedContext.length <= 72) {
    return cleanedContext.slice(0, 120);
  }

  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./i, "");
    const providerLabel = PROVIDER_LABELS[provider];
    const segments = parsed.pathname
      .split("/")
      .map((s) => decodeURIComponent(s).trim())
      .filter((s) => s && !/^(d|edit|view|file|design|proto|blob|tree|u|0)$/i.test(s) && s.length <= 50);

    if (provider === "github" && segments.length >= 2) {
      return `GitHub — ${segments[0]}/${segments[1]}`.slice(0, 120);
    }
    if (providerLabel && segments.length > 0) {
      const slug = segments[segments.length - 1].replace(/[-_]+/g, " ").trim();
      if (slug.length >= 3 && !/^[a-z0-9]{20,}$/i.test(slug)) {
        return `${providerLabel} — ${slug}`.slice(0, 120);
      }
      return providerLabel;
    }
    if (providerLabel) return providerLabel;
    return host.slice(0, 120);
  } catch {
    return PROVIDER_LABELS[provider] || "Lien partagé";
  }
}

/**
 * Extracts up to `maxLinks` unique, safe HTTP(S) links from a chat message.
 */
export function extractLinksFromMessage(content: string, maxLinks = 3): ExtractedChatLink[] {
  if (!content || !/https?:\/\//i.test(content)) return [];
  const results: ExtractedChatLink[] = [];
  const seen = new Set<string>();

  URL_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = URL_REGEX.exec(content)) !== null) {
    if (results.length >= maxLinks) break;
    const cleanedUrl = stripTrailingPunctuation(match[0]);
    if (!cleanedUrl || cleanedUrl.length > 2048 || !isSafeHttpUrl(cleanedUrl)) continue;

    const normalizedUrl = normalizeLinkUrl(cleanedUrl);
    if (seen.has(normalizedUrl)) continue;
    seen.add(normalizedUrl);

    const provider = detectLinkProvider(cleanedUrl);
    const category = PROVIDER_CATEGORY[provider] ?? "reference";
    const title = deriveReadableTitle(content, match.index, cleanedUrl, provider);

    results.push({
      url: cleanedUrl,
      normalizedUrl,
      provider,
      category,
      title,
    });
  }

  return results;
}
