/**
 * Multipart handling.
 *
 * Files are buffered in memory and handed to the storage driver, never written to
 * the container filesystem — Render's plan has no persistent disk.
 *
 * Size caps and MIME allowlists are per upload type, ported from the Django
 * validators so an upload accepted before is still accepted now.
 */

import multer from "multer";
import path from "node:path";
import type { NextFunction, Request, Response } from "express";
import { badRequest, payloadTooLarge, serviceUnavailable } from "../lib/errors.js";

export const MAX_SIZES = {
  avatar: 5 * 1024 * 1024,
  cover: 10 * 1024 * 1024,
  post: 50 * 1024 * 1024,
  resource: 250 * 1024 * 1024,
  sphereFile: 250 * 1024 * 1024,
  banner: 10 * 1024 * 1024,
  conversationAvatar: 5 * 1024 * 1024,
  chatAttachment: 25 * 1024 * 1024,
  chatAudio: 10 * 1024 * 1024,
  other: 25 * 1024 * 1024,
} as const;

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];

const AUDIO_MIME_TYPES = [
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/x-m4a",
  "audio/m4a",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/aac",
  "audio/opus",
  "audio/flac",
  "audio/3gpp",
  "audio/3gpp2",
];

/** Ported verbatim from legacy/django-backend/resources/constants.py. */
export const RESOURCE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "application/epub+zip",
  "application/x-mobipocket-ebook",
  "application/vnd.amazon.ebook",
  "application/vnd.amazon.mobi8-ebook",
  "image/vnd.djvu",
  "image/x-djvu",
  "application/vnd.comicbook+zip",
  "application/x-cbz",
  "application/vnd.comicbook-rar",
  "application/x-cbr",
  "application/rtf",
  "text/rtf",
  "application/x-tex",
  "text/x-tex",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.oasis.opendocument.text",
  "application/vnd.oasis.opendocument.spreadsheet",
  "application/vnd.oasis.opendocument.presentation",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
  "text/plain",
  "text/markdown",
  "text/x-markdown",
  "text/x-web-markdown",
  "text/md",
  "text/x-python",
  "application/zip",
  "application/x-zip-compressed",
  "application/x-zip",
  "application/vnd.rar",
  "application/x-7z-compressed",
  "application/octet-stream",
  "application/acad",
  "application/dxf",
  "model/step",
  "model/iges",
  "model/stl",
];

const POST_MIME_TYPES = [
  ...IMAGE_TYPES,
  "video/mp4",
  "video/webm",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

const CHAT_MIME_TYPES = [
  ...POST_MIME_TYPES,
  ...AUDIO_MIME_TYPES,
  "video/quicktime",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/csv",
  "text/markdown",
  "application/zip",
  "application/x-zip-compressed",
];

export type UploadKind = keyof typeof MAX_SIZES;

const ALLOWED: Record<UploadKind, string[] | null> = {
  avatar: IMAGE_TYPES,
  cover: IMAGE_TYPES,
  banner: IMAGE_TYPES,
  conversationAvatar: IMAGE_TYPES,
  chatAttachment: CHAT_MIME_TYPES,
  chatAudio: [...AUDIO_MIME_TYPES, "video/webm"],
  post: POST_MIME_TYPES,
  resource: RESOURCE_MIME_TYPES,
  sphereFile: RESOURCE_MIME_TYPES,
  other: CHAT_MIME_TYPES,
};

export function normalizeUploadMime(mimetype?: string | null): string {
  return (mimetype || "").split(";")[0].trim().toLowerCase();
}

export function isUploadMimeAllowed(kind: UploadKind, mimetype: string, originalname: string): boolean {
  if (BLOCKED_EXTENSION_RE.test(originalname || "")) return false;
  const baseMime = normalizeUploadMime(mimetype);
  const allowed = ALLOWED[kind];
  if (!allowed) return true;
  if (allowed.includes(baseMime)) return true;

  // Special allowance for Markdown, text & e-book/academic formats whose MIME type is often blank or generic on OS/mobile
  if (
    (kind === "resource" || kind === "sphereFile") &&
    /\.(md|markdown|txt|epub|mobi|prc|azw|azw3|djvu|djv|cbz|cbr|rtf|tex|odt|ods|odp)$/i.test(originalname || "")
  ) {
    return true;
  }

  // Mobile/desktop browsers sometimes send audio voice notes with empty or application/octet-stream MIME
  if (
    (kind === "chatAttachment" || kind === "chatAudio" || kind === "other") &&
    (!baseMime || baseMime === "application/octet-stream") &&
    /\.(webm|ogg|oga|opus|m4a|mp3|wav|aac|3gp)$/i.test(originalname || "")
  ) {
    return true;
  }

  return false;
}

const BLOCKED_EXTENSION_RE =
  /\.(html?|xhtml|svg|js|mjs|cjs|jsx|ts|tsx|php|phtml|sh|bash|bat|cmd|ps1|exe|dll|msi|scr|com|vbs|hta)$/i;

const ZIP_EXT_RE = /\.(zip|docx|xlsx|pptx|epub|odt|ods|odp|cbz)$/i;

const MAX_INFLIGHT_UPLOAD_BYTES = 260 * 1024 * 1024;
let inFlightUploadBytes = 0;

function isZipSignature(buffer: Buffer): boolean {
  return (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    ((buffer[2] === 0x03 && buffer[3] === 0x04) || (buffer[2] === 0x05 && buffer[3] === 0x06))
  );
}

/**
 * Verifies leading file magic bytes for common binary formats to block renamed
 * scripts/HTML payloads masquerading as safe images, PDFs, or Office/ZIP archives.
 */
export function validateFileMagicBytes(buffer: Buffer, mimetype: string, originalname: string): string | null {
  const ext = path.extname(originalname || "").toLowerCase();
  const mime = normalizeUploadMime(mimetype);

  if (BLOCKED_EXTENSION_RE.test(originalname || "")) {
    return `File extension '${ext}' is not allowed.`;
  }

  if (mime === "image/jpeg" || ext === ".jpg" || ext === ".jpeg") {
    if (buffer.length < 3 || buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
      return "Invalid JPEG file header.";
    }
    return null;
  }

  if (mime === "image/png" || ext === ".png") {
    if (
      buffer.length < 8 ||
      buffer[0] !== 0x89 ||
      buffer[1] !== 0x50 ||
      buffer[2] !== 0x4e ||
      buffer[3] !== 0x47 ||
      buffer[4] !== 0x0d ||
      buffer[5] !== 0x0a ||
      buffer[6] !== 0x1a ||
      buffer[7] !== 0x0a
    ) {
      return "Invalid PNG file header.";
    }
    return null;
  }

  if (mime === "image/gif" || ext === ".gif") {
    const header = buffer.subarray(0, 6).toString("ascii");
    if (header !== "GIF87a" && header !== "GIF89a") {
      return "Invalid GIF file header.";
    }
    return null;
  }

  if (mime === "image/webp" || ext === ".webp") {
    if (
      buffer.length < 12 ||
      buffer.subarray(0, 4).toString("ascii") !== "RIFF" ||
      buffer.subarray(8, 12).toString("ascii") !== "WEBP"
    ) {
      return "Invalid WebP file header.";
    }
    return null;
  }

  if (mime === "application/pdf" || ext === ".pdf") {
    const head = buffer.subarray(0, 64).toString("latin1").replace(/^\uFEFF/, "").trimStart();
    if (!head.startsWith("%PDF-")) {
      return "Invalid PDF file header.";
    }
    return null;
  }

  if (
    ZIP_EXT_RE.test(originalname || "") ||
    mime === "application/zip" ||
    mime === "application/x-zip-compressed" ||
    mime === "application/x-zip" ||
    mime === "application/epub+zip" ||
    mime === "application/vnd.comicbook+zip" ||
    mime.startsWith("application/vnd.openxmlformats-officedocument.") ||
    mime.startsWith("application/vnd.oasis.opendocument.")
  ) {
    if (!isZipSignature(buffer)) {
      return "Invalid ZIP/Office archive signature.";
    }
    return null;
  }

  return null;
}

/**
 * Single-file upload middleware for a given kind.
 *
 * Multer's own errors are translated into the standard envelope — otherwise a
 * too-large upload surfaces as an unhandled 500 rather than a 413.
 */
export function singleUpload(field: string, kind: UploadKind) {
  const handler = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_SIZES[kind], files: 1 },
    fileFilter(_req, file, cb) {
      if (BLOCKED_EXTENSION_RE.test(file.originalname || "")) {
        cb(badRequest("This executable or script file extension is not permitted."));
        return;
      }
      if (!isUploadMimeAllowed(kind, file.mimetype, file.originalname)) {
        cb(badRequest(`File type '${file.mimetype}' is not allowed for ${kind} uploads.`));
        return;
      }
      cb(null, true);
    },
  }).single(field);

  return (req: Request, res: Response, next: NextFunction): void => {
    const rawLen = Number(req.header("content-length") ?? 0);
    const reservedBytes =
      Number.isFinite(rawLen) && rawLen > 0
        ? Math.min(rawLen, MAX_SIZES[kind])
        : Math.min(MAX_SIZES[kind], 32 * 1024 * 1024);

    if (inFlightUploadBytes + reservedBytes > MAX_INFLIGHT_UPLOAD_BYTES) {
      next(serviceUnavailable("Le serveur traite déjà trop de téléversements volumineux. Réessayez dans un instant."));
      return;
    }

    inFlightUploadBytes += reservedBytes;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      inFlightUploadBytes = Math.max(0, inFlightUploadBytes - reservedBytes);
    };
    res.once("finish", release);
    res.once("close", release);

    handler(req, res, (error: unknown) => {
      if (error) {
        if (error instanceof multer.MulterError) {
          if (error.code === "LIMIT_FILE_SIZE") {
            next(payloadTooLarge(`File exceeds the ${Math.round(MAX_SIZES[kind] / 1024 / 1024)}MB limit for ${kind} uploads.`));
            return;
          }
          next(badRequest(`Upload rejected: ${error.message}`));
          return;
        }
        next(error);
        return;
      }

      const uploaded = (req as { file?: Express.Multer.File }).file;
      if (uploaded) {
        const magicError = validateFileMagicBytes(uploaded.buffer, uploaded.mimetype, uploaded.originalname);
        if (magicError) {
          next(badRequest(magicError));
          return;
        }
      }
      next();
    });
  };
}

/** Multipart bodies arrive as strings; JSON fields need parsing back. */
export function parseJsonField<T>(value: unknown, fallback: T): T {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value !== "string") return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    // A bare comma-separated list is what the client sends for tags.
    return value.split(",").map((s) => s.trim()).filter(Boolean) as unknown as T;
  }
}
