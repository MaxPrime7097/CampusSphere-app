import { parseSlugId } from "../../lib/hashids.js";
import crypto from "node:crypto";
import { Readable } from "node:stream";
import { type Request, type Response } from "express";
import { type ResourceType, type ResourceVisibility } from "@prisma/client";
import { env } from "../../config/env.js";
import { prisma } from "../../lib/prisma.js";
import { resourceInclude } from "../../serializers/resource.js";
import { ok } from "../../lib/envelope.js";
import { notFound } from "../../lib/errors.js";
import { keyFromUrl, storage } from "../../services/storage.js";
import { resourcesVisibleTo } from "../../lib/visibility.js";

export const MAX_FOLDERS_PER_USER = 10;
export const MAX_RESOURCES_PER_FOLDER = 50;
export const MAX_FOLDER_DOWNLOAD_BYTES = 1024 * 1024 * 1024; // 1 Go
export const DOWNLOAD_TICKET_TTL_MS = 5 * 60 * 1000; // 5 minutes

export interface DownloadTicketPayload {
  kind: "resource" | "folder";
  id: number;
  userId: number | null;
  exp: number;
}

export function signDownloadTicket(payload: Omit<DownloadTicketPayload, "exp">): string {
  const full: DownloadTicketPayload = {
    ...payload,
    exp: Date.now() + DOWNLOAD_TICKET_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString("base64url");
  const sig = crypto.createHmac("sha256", env.secretKey).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyDownloadTicket(token: string): DownloadTicketPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto.createHmac("sha256", env.secretKey).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as DownloadTicketPayload;
    if (!parsed || typeof parsed.id !== "number" || typeof parsed.exp !== "number") return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export const VISIBILITIES = ["public", "university", "friends"] as const;

/**
 * Maps any accepted type string (legacy DB value or new frontend canonical key)
 * to a valid Prisma ResourceType enum value.
 *
 * The frontend sends canonical keys like "course_notes", "td_tp", "exams", etc.
 * Legacy DB values like "cours", "notes" are also accepted for backwards-compat.
 * Anything unrecognised falls back to OTHER.
 */
export function normaliseResourceType(raw: string | undefined): ResourceType {
  const v = (raw ?? "other").toLowerCase().trim();
  if (v === "course_notes" || v === "notes" || v === "resumes" || v === "cours" || v === "resume" || v === "summary") return "COURSE_NOTES";
  if (v === "td_tp" || v === "exercises" || v === "exercices" || v === "td" || v === "tp") return "TD_TP";
  if (v === "exams" || v === "exam_papers" || v === "annales" || v === "annale" || v === "exam") return "EXAMS";
  if (v === "project" || v === "projects" || v === "presentations" || v === "slides" || v === "projet") return "PROJECT";
  if (v === "book" || v === "books" || v === "livre") return "BOOK";
  if (v === "other") return "OTHER";

  const map: Record<string, ResourceType> = {
    course_notes: "COURSE_NOTES",
    cours: "COURSE_NOTES",
    notes: "COURSE_NOTES",
    resumes: "COURSE_NOTES",
    td_tp: "TD_TP",
    exercises: "TD_TP",
    exam_papers: "EXAMS",
    exams: "EXAMS",
    annales: "EXAMS",
    project: "PROJECT",
    projects: "PROJECT",
    presentations: "PROJECT",
    book: "BOOK",
    books: "BOOK",
    other: "OTHER",
  };
  return map[v] ?? "OTHER";
}

/** Django accepted `private` as a synonym for `friends`; preserved on write. */
export function normaliseVisibility(value: string | undefined): ResourceVisibility {
  const v = (value ?? "public").toLowerCase();
  if (v === "private") return "FRIENDS";
  if (!VISIBILITIES.includes(v as (typeof VISIBILITIES)[number])) return "PUBLIC";
  return v.toUpperCase() as ResourceVisibility;
}

/**
 * Visibility rules live in lib/visibility.ts so the search endpoint applies the
 * identical predicate — see the note there on why a second copy is a leak waiting
 * to happen.
 */
export const visibleToUser = resourcesVisibleTo;

export async function loadVisibleResource(idOrReq: number | Request, viewerId: number | null) {
  const id = typeof idOrReq === "number" ? idOrReq : await resourceIdOf(idOrReq);
  const resource = await prisma.resource.findFirst({
    where: { AND: [{ id }, await visibleToUser(viewerId)] },
    include: resourceInclude,
  });
  if (!resource) throw notFound("Resource not found.");
  return resource;
}

export async function savedIds(resourceIds: number[], userId: number): Promise<Set<number>> {
  if (resourceIds.length === 0) return new Set();
  const rows = await prisma.resourceSave.findMany({
    where: { resourceId: { in: resourceIds }, userId },
    select: { resourceId: true },
  });
  return new Set(rows.map((r) => r.resourceId));
}

export async function userResourceRatings(resourceIds: number[], userId: number): Promise<Map<number, number>> {
  if (resourceIds.length === 0) return new Map();
  const rows = await prisma.resourceImpactRating.findMany({
    where: { resourceId: { in: resourceIds }, userId },
    select: { resourceId: true, value: true },
  });
  return new Map(rows.map((r) => [r.resourceId, r.value]));
}

export async function resourceIdOf(req: Request): Promise<number> {
  const raw = String(req.params.id ?? "").trim();
  if (!raw) throw notFound("Resource not found.");

  const parsed = parseSlugId(raw, { context: "resources" });
  if (parsed && Number.isInteger(parsed) && parsed > 0) return parsed;

  const cleaned = raw.replace(/-/g, " ");
  const resource = await prisma.resource.findFirst({
    where: {
      OR: [
        { title: { equals: cleaned, mode: "insensitive" } },
        { title: { contains: cleaned, mode: "insensitive" } },
      ],
    },
    select: { id: true },
  });

  if (resource) return resource.id;
  throw notFound("Resource not found.");
}

const MIME_TO_EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "application/epub+zip": "epub",
  "application/x-mobipocket-ebook": "mobi",
  "application/vnd.amazon.ebook": "azw",
  "application/vnd.amazon.mobi8-ebook": "azw3",
  "image/vnd.djvu": "djvu",
  "image/x-djvu": "djvu",
  "application/x-fictionbook+xml": "fb2",
  "application/vnd.comicbook+zip": "cbz",
  "application/x-cbz": "cbz",
  "application/vnd.comicbook-rar": "cbr",
  "application/x-cbr": "cbr",
  "application/rtf": "rtf",
  "text/rtf": "rtf",
  "application/x-tex": "tex",
  "text/x-tex": "tex",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.oasis.opendocument.text": "odt",
  "application/vnd.oasis.opendocument.spreadsheet": "ods",
  "application/vnd.oasis.opendocument.presentation": "odp",
  "application/vnd.ms-powerpoint": "ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/zip": "zip",
  "application/x-zip-compressed": "zip",
  "application/x-rar-compressed": "rar",
  "application/vnd.rar": "rar",
  "application/x-7z-compressed": "7z",
  "text/plain": "txt",
  "text/csv": "csv",
  "text/markdown": "md",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
};

export function extractSafeExtension(fileUrl?: string | null, fileType?: string | null): string {
  if (fileUrl) {
    try {
      const pathname = fileUrl.startsWith("http") ? new URL(fileUrl).pathname : fileUrl.split("?")[0];
      const lastSegment = pathname.split("/").pop() ?? "";
      const dotIdx = lastSegment.lastIndexOf(".");
      if (dotIdx > 0 && dotIdx < lastSegment.length - 1) {
        const candidate = lastSegment.slice(dotIdx + 1).toLowerCase();
        if (/^[a-z0-9]{1,10}$/.test(candidate)) {
          return candidate;
        }
      }
    } catch {
      // Ignore malformed URLs and fall back to MIME type
    }
  }

  const normalizedMime = (fileType ?? "").split(";")[0].trim().toLowerCase();
  return MIME_TO_EXT[normalizedMime] ?? "";
}

export function buildDownloadFilename(title: string, fileUrl?: string | null, fileType?: string | null): {
  utf8Name: string;
  asciiFallback: string;
  contentDisposition: string;
} {
  const ext = extractSafeExtension(fileUrl, fileType);
  const cleanUtf8Base = (title || "resource")
    .replace(/[/\\:*?"<>|\r\n]+/g, "_")
    .replace(/\s+/g, " ")
    .trim() || "resource";

  const hasExt = ext && cleanUtf8Base.toLowerCase().endsWith(`.${ext}`);
  const utf8Name = ext && !hasExt ? `${cleanUtf8Base}.${ext}` : cleanUtf8Base;

  const asciiFallback = utf8Name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w.-]+/g, "_")
    .replace(/^_+|_+$/g, "") || `resource${ext ? `.${ext}` : ""}`;

  return {
    utf8Name,
    asciiFallback,
    contentDisposition: `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(utf8Name)}`,
  };
}


export function parseByteRange(rangeHeader?: string): { start: number; end?: number } | undefined {
  if (!rangeHeader) return undefined;
  const match = rangeHeader.trim().match(/^bytes=(\d+)-(\d*)$/i);
  if (!match) return undefined;
  const start = Number(match[1]);
  const end = match[2] ? Number(match[2]) : undefined;
  if (!Number.isFinite(start) || start < 0) return undefined;
  if (end !== undefined && (!Number.isFinite(end) || end < start)) return undefined;
  return { start, end };
}

export async function streamResourceDownload(
  resource: Awaited<ReturnType<typeof loadVisibleResource>>,
  req: Request,
  res: Response,
  allowJsonFallback: boolean,
): Promise<void> {
  req.setTimeout(0);
  res.setTimeout(0);

  const { utf8Name, contentDisposition } = buildDownloadFilename(
    resource.title,
    resource.fileUrl,
    resource.fileType,
  );

  const range = parseByteRange(typeof req.headers.range === "string" ? req.headers.range : undefined);
  const key = resource.storageKey ?? keyFromUrl(resource.fileUrl);
  let stream: Readable | null = null;
  let contentLength: number | undefined = !range && resource.fileSize > 0 ? resource.fileSize : undefined;
  let contentRange: string | undefined;
  let acceptRanges = false;
  let contentType = resource.fileType || "application/octet-stream";

  if (key) {
    try {
      const streamed = await storage.getStream(key, range);
      stream = streamed.stream;
      if (typeof streamed.contentLength === "number" && streamed.contentLength >= 0) {
        contentLength = streamed.contentLength;
      }
      if (streamed.contentRange) {
        contentRange = streamed.contentRange;
      }
      if (streamed.acceptRanges) {
        acceptRanges = true;
      }
      if (streamed.contentType) {
        contentType = streamed.contentType;
      }
    } catch (err: any) {
      if (err?.code === "RANGE_NOT_SATISFIABLE" || err?.$metadata?.httpStatusCode === 416) {
        const total = err?.totalSize ?? resource.fileSize;
        if (total > 0) {
          res.setHeader("Content-Range", `bytes */${total}`);
        }
        res.status(416).end();
        return;
      }
      stream = null;
    }
  }

  if (!stream && resource.fileUrl && (resource.fileUrl.startsWith("http://") || resource.fileUrl.startsWith("https://"))) {
    try {
      const upstreamHeaders: Record<string, string> = {};
      if (range) {
        upstreamHeaders.Range = `bytes=${range.start}-${range.end ?? ""}`;
      }
      const resp = await fetch(resource.fileUrl, { headers: upstreamHeaders });
      if (resp.status === 416) {
        const cr = resp.headers.get("content-range");
        if (cr) res.setHeader("Content-Range", cr);
        res.status(416).end();
        return;
      }
      if ((resp.ok || resp.status === 206) && resp.body) {
        stream = Readable.fromWeb(resp.body as any);
        const headerLen = Number(resp.headers.get("content-length") || 0);
        if (Number.isFinite(headerLen) && headerLen > 0) {
          contentLength = headerLen;
        }
        const upstreamRange = resp.headers.get("content-range");
        if (upstreamRange) {
          contentRange = upstreamRange;
        }
        if ((resp.headers.get("accept-ranges") || "").toLowerCase().includes("bytes") || resp.status === 206) {
          acceptRanges = true;
        }
        const headerType = resp.headers.get("content-type");
        if (headerType) contentType = headerType;
      }
    } catch {
      stream = null;
    }
  }

  if (!stream) {
    if (resource.fileUrl && (resource.fileUrl.startsWith("http://") || resource.fileUrl.startsWith("https://"))) {
      if (!range || range.start === 0) {
        await prisma.resource.update({ where: { id: resource.id }, data: { downloadsCount: { increment: 1 } } });
      }
      if (allowJsonFallback) {
        ok(res, { download_url: resource.fileUrl, filename: utf8Name, file_size: resource.fileSize });
      } else {
        res.redirect(302, resource.fileUrl);
      }
      return;
    }
    throw notFound("File not found or corrupted.");
  }

  if (!range || range.start === 0) {
    await prisma.resource.update({ where: { id: resource.id }, data: { downloadsCount: { increment: 1 } } });
  }

  const isPartial = Boolean(range && contentRange);
  res.status(isPartial ? 206 : 200);
  res.setHeader("Content-Type", contentType);
  res.setHeader("Content-Disposition", contentDisposition);
  res.setHeader("Cache-Control", "private, no-store");
  if (acceptRanges || isPartial) {
    res.setHeader("Accept-Ranges", "bytes");
  }
  if (isPartial && contentRange) {
    res.setHeader("Content-Range", contentRange);
  }
  if (contentLength !== undefined && contentLength >= 0) {
    res.setHeader("Content-Length", String(contentLength));
  }

  const activeStream = stream;
  res.on("close", () => {
    if (!res.writableEnded) {
      activeStream.destroy();
    }
  });
  activeStream.on("error", (err) => {
    console.error(`[resources] stream error for resource ${resource.id}:`, err);
    if (!res.headersSent) {
      res.status(500).json({ success: false, error: "Download stream interrupted." });
    } else if (!res.destroyed) {
      res.destroy();
    }
  });

  activeStream.pipe(res);
}
