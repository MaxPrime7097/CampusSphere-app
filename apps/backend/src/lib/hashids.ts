import {
  HASHID_ALPHABET,
  encodeHashId,
  decodeHashId,
  isHashId,
  classifySlugId,
  type SlugIdFormat,
  type ClassifiedSlugId,
} from "@cs/types";
import { env } from "../config/env.js";
import { logger } from "./logger.js";

export {
  HASHID_ALPHABET,
  encodeHashId,
  decodeHashId,
  isHashId,
  classifySlugId,
  type SlugIdFormat,
  type ClassifiedSlugId,
};

export interface BackendParseSlugIdOptions {
  strict?: boolean;
  logLegacy?: boolean;
  context?: string;
}

/**
 * Backend-aware `parseSlugId` wrapper supporting `STRICT_HASHIDS_ONLY` enforcement
 * and structured deprecation/rejection telemetry for legacy numeric ID callers.
 */
export function parseSlugId(param: unknown, options?: BackendParseSlugIdOptions): number | null {
  const classified = classifySlugId(param);
  if (!classified) return null;

  if (classified.format === "hashid" || classified.format === "slug_hashid") {
    return classified.id;
  }

  const strict = options?.strict ?? env.strictHashidsOnly;
  const shouldLog = options?.logLegacy ?? env.logLegacyNumericIds;

  if (strict) {
    if (shouldLog) {
      logger.warn("legacy_numeric_id_rejected", {
        context: options?.context ?? "unknown",
        format: classified.format,
      });
    }
    return null;
  }

  if (shouldLog) {
    logger.warn("legacy_numeric_id_deprecated", {
      context: options?.context ?? "unknown",
      format: classified.format,
    });
  }
  return classified.id;
}
