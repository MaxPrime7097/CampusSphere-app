/**
 * Terminal error handling — API_CONTRACT §1.4.
 *
 * Two jobs: render every ApiError into the standard error envelope, and make sure
 * an unexpected throw becomes a logged 500 with a generic body rather than leaking
 * a stack trace. The Django backend returned bare framework errors from several
 * endpoints and, in a few places, swallowed real failures inside broad `except`
 * blocks so they surfaced as empty success responses instead.
 */

import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { ApiError } from "../lib/errors.js";
import { env } from "../config/env.js";
import { logger } from "../lib/logger.js";

function envelope(res: Response, status: number, body: Record<string, unknown>): void {
  res.status(status).json({ success: false, ...body, timestamp: new Date().toISOString() });
}

export function notFoundHandler(req: Request, res: Response): void {
  envelope(res, 404, {
    error: "Not found.",
    code: "not_found",
    detail: `No route matches ${req.method} ${req.path}`,
  });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (res.headersSent) return;

  if (err instanceof ApiError) {
    envelope(res, err.status, {
      error: err.message,
      code: err.code,
      ...(err.detail ? { detail: err.detail } : {}),
      ...(err.fieldErrors ? { field_errors: err.fieldErrors } : {}),
    });
    return;
  }

  // Surface AI provider errors cleanly while keeping raw provider attempt details out of prod responses
  if (err && typeof err === "object" && "name" in err && err.name === "AllProvidersFailedError") {
    const attempts = (err as { attempts?: unknown }).attempts;
    logger.error("ai_providers_failed", { requestId: req.requestId, attempts });
    envelope(res, 503, {
      error: (err as { message?: string }).message ?? "AI providers unavailable.",
      code: "ai_providers_failed",
      ...(env.debug ? { attempts } : {}),
      ...(req.requestId ? { request_id: req.requestId } : {}),
    });
    return;
  }

  // Zod validation failures are client errors, not server errors.
  if (err instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of err.issues) {
      const key = issue.path.join(".") || "non_field_errors";
      (fieldErrors[key] ??= []).push(issue.message);
    }
    envelope(res, 400, { error: "Validation failed.", code: "bad_request", field_errors: fieldErrors });
    return;
  }

  // Body-parser rejects malformed JSON with a 400-flavoured SyntaxError.
  if (err instanceof SyntaxError && "body" in err) {
    envelope(res, 400, { error: "Malformed JSON body.", code: "bad_request" });
    return;
  }

  // Handle known Prisma errors cleanly rather than dumping unhandled 500s
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2025") {
      envelope(res, 404, { error: "Resource not found.", code: "not_found" });
      return;
    }
    if (err.code === "P2002") {
      envelope(res, 409, { error: "A resource with these details already exists.", code: "conflict" });
      return;
    }
    if (err.code === "P2003") {
      envelope(res, 400, { error: "Invalid reference to a related resource.", code: "bad_request" });
      return;
    }
  }

  if (err instanceof Prisma.PrismaClientValidationError) {
    envelope(res, 400, { error: "Invalid request data.", code: "bad_request" });
    return;
  }

  logger.error("unhandled_request_error", {
    requestId: req.requestId,
    method: req.method,
    path: req.originalUrl,
    error: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack : undefined,
  });
  envelope(res, 500, {
    error: "An unexpected error occurred.",
    code: "internal_error",
    ...(req.requestId ? { request_id: req.requestId } : {}),
    ...(env.debug && err instanceof Error ? { detail: err.stack } : {}),
  });
}
