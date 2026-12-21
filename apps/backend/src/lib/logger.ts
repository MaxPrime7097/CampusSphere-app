import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
    }
  }
}

type LogLevel = "info" | "warn" | "error";

function emit(level: LogLevel, msg: string, meta?: Record<string, unknown>): void {
  const cleanMeta = meta
    ? Object.fromEntries(Object.entries(meta).filter(([, value]) => value !== undefined))
    : undefined;

  if (env.isProduction) {
    const payload = JSON.stringify({
      level,
      ts: new Date().toISOString(),
      msg,
      ...(cleanMeta ?? {}),
    });
    if (level === "error") console.error(payload);
    else if (level === "warn") console.warn(payload);
    else console.log(payload);
    return;
  }

  const suffix = cleanMeta && Object.keys(cleanMeta).length > 0 ? ` ${JSON.stringify(cleanMeta)}` : "";
  const line = `[${level}] ${msg}${suffix}`;
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

/** Zero-dependency structured logger (JSON in production, readable lines in dev). */
export const logger = {
  info: (msg: string, meta?: Record<string, unknown>) => emit("info", msg, meta),
  warn: (msg: string, meta?: Record<string, unknown>) => emit("warn", msg, meta),
  error: (msg: string, meta?: Record<string, unknown>) => emit("error", msg, meta),
};

/** Accept caller X-Request-Id only if safe ASCII <= 64 chars, otherwise generate a UUID. */
export function sanitizeRequestId(raw: unknown): string {
  if (typeof raw === "string" && /^[A-Za-z0-9._-]{1,64}$/.test(raw)) {
    return raw;
  }
  return crypto.randomUUID();
}

const HEALTH_PROBE_PATHS = new Set(["/api/health", "/api/health/", "/api/health/ready", "/api/health/ready/"]);

/** Attach X-Request-Id and emit a structured HTTP completion log (skipping healthy probes). */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const requestId = sanitizeRequestId(req.header("x-request-id"));
  req.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);

  const startedAt = process.hrtime.bigint();
  res.on("finish", () => {
    const status = res.statusCode;
    const basePath = req.originalUrl.split("?")[0] ?? req.originalUrl;
    if (status === 200 && HEALTH_PROBE_PATHS.has(basePath)) {
      return;
    }

    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const meta: Record<string, unknown> = {
      requestId,
      method: req.method,
      path: req.originalUrl,
      status,
      durationMs: Math.round(durationMs * 100) / 100,
      ...(req.user?.id !== undefined ? { userId: req.user.id } : {}),
    };

    if (status >= 500) logger.error("http_request", meta);
    else if (status >= 400) logger.warn("http_request", meta);
    else logger.info("http_request", meta);
  });

  next();
}
