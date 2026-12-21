/**
 * Object storage.
 *
 * Two drivers behind one interface. The S3 driver also covers Supabase Storage,
 * which exposes an S3-compatible endpoint.
 *
 * Production MUST use S3: Render's plan has no persistent disk, so anything written
 * to the container filesystem is destroyed on redeploy. That was already true of the
 * Django deployment — every uploaded avatar, banner and resource has been silently
 * disappearing. `assertProductionConfig()` refuses to boot with USE_S3=false so the
 * new backend cannot inherit it.
 *
 * The local driver exists only so development works without cloud credentials.
 */

import { createHash, createHmac, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import { Readable } from "node:stream";
import path from "node:path";
import { SignatureV4 } from "@smithy/signature-v4";
import { env } from "../config/env.js";

export interface ByteRange {
  start: number;
  end?: number;
}

export interface StreamedObject {
  stream: Readable;
  contentLength?: number;
  totalSize?: number;
  contentRange?: string;
  acceptRanges?: boolean;
  contentType?: string;
}

export interface PresignedDownloadOptions {
  contentDisposition?: string;
  contentType?: string;
  expiresInSeconds?: number;
}

export interface StoredObject {
  /** Storage key — the stable identifier. Persist this, not the URL. */
  key: string;
  /** Publicly resolvable URL for the object. */
  url: string;
  size: number;
  contentType: string;
}

export interface PutObjectInput {
  buffer: Buffer;
  originalName: string;
  contentType: string;
  /** Logical grouping, e.g. "resources", "avatars", "spheres/banners". */
  prefix: string;
}

interface StorageDriver {
  put(input: PutObjectInput): Promise<StoredObject>;
  get(key: string): Promise<Buffer>;
  getStream(key: string, range?: ByteRange): Promise<StreamedObject>;
  getPresignedDownloadUrl?(key: string, options?: PresignedDownloadOptions): Promise<string | null>;
  delete(key: string): Promise<void>;
  urlFor(key: string): string;
}

/** Node crypto SHA-256 / HMAC-SHA256 adapter compatible with @smithy/signature-v4. */
class NodeSha256 {
  private readonly hash: ReturnType<typeof createHash> | ReturnType<typeof createHmac>;

  constructor(secret?: string | ArrayBuffer | ArrayBufferView) {
    if (secret !== undefined) {
      const key =
        typeof secret === "string"
          ? Buffer.from(secret, "utf8")
          : ArrayBuffer.isView(secret)
          ? Buffer.from(secret.buffer, secret.byteOffset, secret.byteLength)
          : Buffer.from(secret);
      this.hash = createHmac("sha256", key);
    } else {
      this.hash = createHash("sha256");
    }
  }

  update(data: string | ArrayBuffer | ArrayBufferView): void {
    if (typeof data === "string") {
      this.hash.update(data, "utf8");
    } else if (ArrayBuffer.isView(data)) {
      this.hash.update(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
    } else {
      this.hash.update(Buffer.from(data));
    }
  }

  async digest(): Promise<Uint8Array> {
    return new Uint8Array(this.hash.digest());
  }
}

function rfc3986Encode(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function encodeS3KeyPath(key: string): string {
  return key
    .replace(/^\/+/, "")
    .split("/")
    .map((segment) => rfc3986Encode(segment))
    .join("/");
}

/** Collision-free key that keeps the original extension for content sniffing. */
function buildKey(prefix: string, originalName: string): string {
  const ext = path.extname(originalName).toLowerCase().slice(0, 12);
  const stamp = new Date().toISOString().slice(0, 10);
  return `${prefix}/${stamp}/${randomUUID()}${ext}`;
}

// ── Local driver (development only) ─────────────────────────────────────────

const LOCAL_ROOT = path.resolve(process.cwd(), "uploads");

/** Guard against `..` traversal escaping the uploads root. */
function localPathFor(key: string): string {
  const resolved = path.resolve(LOCAL_ROOT, key);
  if (!resolved.startsWith(LOCAL_ROOT + path.sep)) {
    throw new Error(`Refusing to resolve storage key outside the uploads root: ${key}`);
  }
  return resolved;
}

const localDriver: StorageDriver = {
  async put(input) {
    const key = buildKey(input.prefix, input.originalName);
    const target = localPathFor(key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, input.buffer);
    return { key, url: localDriver.urlFor(key), size: input.buffer.byteLength, contentType: input.contentType };
  },
  async get(key) {
    return readFile(localPathFor(key));
  },
  async getStream(key, range) {
    const target = localPathFor(key);
    const info = await stat(target);
    const totalSize = info.size;

    if (range && totalSize > 0) {
      const start = Math.max(0, Math.floor(range.start));
      const end =
        range.end !== undefined && Number.isFinite(range.end)
          ? Math.min(totalSize - 1, Math.floor(range.end))
          : totalSize - 1;
      if (start >= totalSize || start > end) {
        const err = new Error("Requested range not satisfiable") as Error & { code?: string; totalSize?: number };
        err.code = "RANGE_NOT_SATISFIABLE";
        err.totalSize = totalSize;
        throw err;
      }
      return {
        stream: createReadStream(target, { start, end }),
        contentLength: end - start + 1,
        totalSize,
        contentRange: `bytes ${start}-${end}/${totalSize}`,
        acceptRanges: true,
      };
    }

    return {
      stream: createReadStream(target),
      contentLength: totalSize,
      totalSize,
      acceptRanges: true,
    };
  },
  async getPresignedDownloadUrl() {
    return null;
  },
  async delete(key) {
    await unlink(localPathFor(key)).catch(() => undefined);
  },
  urlFor(key) {
    return `/media/${key}`;
  },
};

// ── S3 driver ───────────────────────────────────────────────────────────────

function parseTotalFromContentRange(contentRange?: string): number | undefined {
  if (!contentRange) return undefined;
  const match = contentRange.match(/\/(\d+)$/);
  if (!match) return undefined;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function createS3Driver(): StorageDriver {
  // Imported lazily so development without credentials never loads the SDK.
  const clientPromise = import("@aws-sdk/client-s3").then((sdk) => ({
    sdk,
    client: new sdk.S3Client({
      region: env.storage.region,
      maxAttempts: 3,
      credentials: {
        accessKeyId: env.storage.accessKeyId,
        secretAccessKey: env.storage.secretAccessKey,
      },
      ...(env.storage.endpoint ? { endpoint: env.storage.endpoint, forcePathStyle: true } : {}),
    }),
  }));

  const signer = new SignatureV4({
    service: "s3",
    region: env.storage.region,
    credentials: {
      accessKeyId: env.storage.accessKeyId,
      secretAccessKey: env.storage.secretAccessKey,
    },
    sha256: NodeSha256,
    uriEscapePath: false,
  });

  return {
    async put(input) {
      const { sdk, client } = await clientPromise;
      const key = buildKey(input.prefix, input.originalName);
      await client.send(
        new sdk.PutObjectCommand({
          Bucket: env.storage.bucket,
          Key: key,
          Body: input.buffer,
          ContentType: input.contentType,
          // Checksum lets the store reject a corrupted upload rather than persisting it.
          ContentMD5: createHash("md5").update(input.buffer).digest("base64"),
        }),
      );
      return { key, url: this.urlFor(key), size: input.buffer.byteLength, contentType: input.contentType };
    },
    async get(key) {
      const { sdk, client } = await clientPromise;
      const result = await client.send(new sdk.GetObjectCommand({ Bucket: env.storage.bucket, Key: key }));
      const bytes = await result.Body?.transformToByteArray();
      if (!bytes) throw new Error(`Object has no body: ${key}`);
      return Buffer.from(bytes);
    },
    async getStream(key, range) {
      const { sdk, client } = await clientPromise;
      const rangeHeader =
        range !== undefined
          ? `bytes=${Math.max(0, Math.floor(range.start))}-${
              range.end !== undefined && Number.isFinite(range.end) ? Math.floor(range.end) : ""
            }`
          : undefined;

      const result = await client.send(
        new sdk.GetObjectCommand({
          Bucket: env.storage.bucket,
          Key: key,
          ...(rangeHeader ? { Range: rangeHeader } : {}),
        }),
      );
      const body = result.Body;
      if (!body) throw new Error(`Object has no body: ${key}`);

      let stream: Readable;
      if (body instanceof Readable) {
        stream = body;
      } else if (typeof (body as any).transformToWebStream === "function") {
        stream = Readable.fromWeb((body as any).transformToWebStream());
      } else {
        const bytes = await body.transformToByteArray();
        stream = Readable.from(Buffer.from(bytes));
      }

      const contentLength = typeof result.ContentLength === "number" ? result.ContentLength : undefined;
      const totalSize = parseTotalFromContentRange(result.ContentRange) ?? contentLength;

      return {
        stream,
        contentLength,
        totalSize,
        contentRange: result.ContentRange || undefined,
        acceptRanges: true,
        contentType: result.ContentType || undefined,
      };
    },
    async getPresignedDownloadUrl(key, options = {}) {
      if (!env.storage.accessKeyId || !env.storage.secretAccessKey || !env.storage.bucket) {
        return null;
      }
      const encodedKey = encodeS3KeyPath(key);
      let protocol = "https:";
      let hostname: string;
      let port: number | undefined;
      let requestPath: string;

      if (env.storage.endpoint) {
        const endpointUrl = new URL(env.storage.endpoint);
        protocol = endpointUrl.protocol;
        hostname = endpointUrl.hostname;
        port = endpointUrl.port ? Number(endpointUrl.port) : undefined;
        const basePath = endpointUrl.pathname.replace(/\/$/, "");
        requestPath = `${basePath}/${rfc3986Encode(env.storage.bucket)}/${encodedKey}`;
      } else {
        hostname = `${env.storage.bucket}.s3.${env.storage.region}.amazonaws.com`;
        requestPath = `/${encodedKey}`;
      }

      const hostHeader = port ? `${hostname}:${port}` : hostname;
      const query: Record<string, string> = {};
      if (options.contentDisposition) {
        query["response-content-disposition"] = options.contentDisposition;
      }
      if (options.contentType) {
        query["response-content-type"] = options.contentType;
      }

      const signed = await signer.presign(
        {
          method: "GET",
          protocol,
          hostname,
          ...(port ? { port } : {}),
          path: requestPath,
          headers: {
            host: hostHeader,
            "x-amz-content-sha256": "UNSIGNED-PAYLOAD",
          },
          query,
        },
        {
          expiresIn: options.expiresInSeconds ?? 600,
          unsignableHeaders: new Set(["x-amz-content-sha256"]),
          unhoistableHeaders: new Set(["x-amz-content-sha256"]),
        },
      );

      const queryString = Object.entries(signed.query ?? {})
        .filter(([, value]) => value !== undefined && value !== null)
        .map(([k, v]) => `${rfc3986Encode(k)}=${rfc3986Encode(Array.isArray(v) ? String(v[0]) : String(v))}`)
        .join("&");

      return `${signed.protocol}//${hostHeader}${signed.path}${queryString ? `?${queryString}` : ""}`;
    },
    async delete(key) {
      const { sdk, client } = await clientPromise;
      await client.send(new sdk.DeleteObjectCommand({ Bucket: env.storage.bucket, Key: key }));
    },
    urlFor(key) {
      if (env.storage.publicUrl) return `${env.storage.publicUrl.replace(/\/$/, "")}/${key}`;
      return `https://${env.storage.bucket}.s3.${env.storage.region}.amazonaws.com/${key}`;
    },
  };
}

export const storage: StorageDriver = env.storage.useS3 ? createS3Driver() : localDriver;

export const LOCAL_UPLOAD_ROOT = LOCAL_ROOT;

/**
 * Recover the storage key from a persisted URL.
 *
 * Rows store both key and URL; older or externally-produced rows may only have a
 * URL, so deletion falls back to deriving the key from it.
 */
export function keyFromUrl(url: string): string | null {
  const local = url.match(/^\/media\/(.+)$/);
  if (local) return local[1];

  if (env.storage.publicUrl) {
    const base = env.storage.publicUrl.replace(/\/$/, "") + "/";
    if (url.startsWith(base)) {
      const stripped = url.slice(base.length).split("?")[0];
      if (stripped) return stripped;
    }
  }

  try {
    const parsed = new URL(url);
    return parsed.pathname.replace(/^\/+/, "") || null;
  } catch {
    return null;
  }
}
