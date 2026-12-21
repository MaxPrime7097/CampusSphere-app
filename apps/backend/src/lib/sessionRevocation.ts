/**
 * Redis-backed (with bounded local fallback) session revocation and refresh-rotation
 * grace helpers so 1h access tokens can be invalidated immediately on logout / password
 * change and concurrent browser tabs do not race during 90d sliding refresh rotation.
 */

import { redisAvailable, redisCommands, redisKey, reportRedisFailure } from "./redis.js";

const VALID_AFTER_TTL_SECONDS = 90 * 24 * 60 * 60;
const MAX_ACCESS_REVOCATION_TTL_SECONDS = 60 * 60;
const REFRESH_GRACE_TTL_SECONDS = 20;
const MAX_LOCAL_ENTRIES = 10_000;

export interface RotatedTokenPair {
  access: string;
  refresh: string;
}

interface LocalNumberEntry {
  value: number;
  expiresAt: number;
}

interface LocalPairEntry {
  pair: RotatedTokenPair;
  expiresAt: number;
}

const validAfterLocal = new Map<string, LocalNumberEntry>();
const revokedAccessLocal = new Map<string, number>();
const refreshGraceLocal = new Map<string, LocalPairEntry>();

function pruneExpiringMap<K, V>(
  map: Map<K, V>,
  getExpiresAt: (v: V) => number,
  now: number,
): void {
  if (map.size < MAX_LOCAL_ENTRIES) return;
  for (const [k, v] of map.entries()) {
    if (getExpiresAt(v) <= now) map.delete(k);
  }
  if (map.size >= MAX_LOCAL_ENTRIES) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

export async function markUserTokensRevokedBefore(
  actorKey: number | string,
  epochSeconds = Math.floor(Date.now() / 1000),
): Promise<void> {
  const keyStr = String(actorKey);
  const now = Date.now();
  pruneExpiringMap(validAfterLocal, (e) => e.expiresAt, now);
  validAfterLocal.set(keyStr, {
    value: epochSeconds,
    expiresAt: now + VALID_AFTER_TTL_SECONDS * 1000,
  });

  if (redisAvailable()) {
    const redis = redisCommands();
    if (redis) {
      try {
        await redis.set(
          redisKey("auth:valid_after", keyStr),
          String(epochSeconds),
          "EX",
          VALID_AFTER_TTL_SECONDS,
        );
      } catch (error) {
        reportRedisFailure("auth:valid_after:set", error);
      }
    }
  }
}

export async function isTokenIssuedBeforeRevocation(
  actorKey: number | string,
  iatSeconds: number,
): Promise<boolean> {
  if (!Number.isFinite(iatSeconds)) return true;
  const keyStr = String(actorKey);

  if (redisAvailable()) {
    const redis = redisCommands();
    if (redis) {
      try {
        const raw = await redis.get(redisKey("auth:valid_after", keyStr));
        if (raw !== null) {
          const validAfter = Number(raw);
          if (Number.isFinite(validAfter)) {
            return iatSeconds < validAfter;
          }
        }
      } catch (error) {
        reportRedisFailure("auth:valid_after:get", error);
      }
    }
  }

  const local = validAfterLocal.get(keyStr);
  if (!local) return false;
  if (local.expiresAt <= Date.now()) {
    validAfterLocal.delete(keyStr);
    return false;
  }
  return iatSeconds < local.value;
}

export async function revokeAccessJti(jti: string, ttlSeconds: number): Promise<void> {
  if (!jti) return;
  const boundedTtl = Math.min(
    MAX_ACCESS_REVOCATION_TTL_SECONDS,
    Math.max(1, Math.ceil(ttlSeconds)),
  );
  const now = Date.now();
  pruneExpiringMap(revokedAccessLocal, (exp) => exp, now);
  revokedAccessLocal.set(jti, now + boundedTtl * 1000);

  if (redisAvailable()) {
    const redis = redisCommands();
    if (redis) {
      try {
        await redis.set(redisKey("auth:revoked_access", jti), "1", "EX", boundedTtl);
      } catch (error) {
        reportRedisFailure("auth:revoked_access:set", error);
      }
    }
  }
}

export async function isAccessJtiRevoked(jti: string): Promise<boolean> {
  if (!jti) return true;

  if (redisAvailable()) {
    const redis = redisCommands();
    if (redis) {
      try {
        const exists = await redis.get(redisKey("auth:revoked_access", jti));
        if (exists === "1") return true;
      } catch (error) {
        reportRedisFailure("auth:revoked_access:get", error);
      }
    }
  }

  const exp = revokedAccessLocal.get(jti);
  if (!exp) return false;
  if (exp <= Date.now()) {
    revokedAccessLocal.delete(jti);
    return false;
  }
  return true;
}

export async function cacheRotatedRefreshPair(
  oldJti: string,
  pair: RotatedTokenPair,
): Promise<void> {
  if (!oldJti) return;
  const now = Date.now();
  pruneExpiringMap(refreshGraceLocal, (e) => e.expiresAt, now);
  refreshGraceLocal.set(oldJti, {
    pair,
    expiresAt: now + REFRESH_GRACE_TTL_SECONDS * 1000,
  });

  if (redisAvailable()) {
    const redis = redisCommands();
    if (redis) {
      try {
        await redis.set(
          redisKey("auth:refresh_grace", oldJti),
          JSON.stringify(pair),
          "EX",
          REFRESH_GRACE_TTL_SECONDS,
        );
      } catch (error) {
        reportRedisFailure("auth:refresh_grace:set", error);
      }
    }
  }
}

export async function getRotatedRefreshPair(
  oldJti: string,
): Promise<RotatedTokenPair | null> {
  if (!oldJti) return null;

  if (redisAvailable()) {
    const redis = redisCommands();
    if (redis) {
      try {
        const raw = await redis.get(redisKey("auth:refresh_grace", oldJti));
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<RotatedTokenPair>;
          if (typeof parsed.access === "string" && typeof parsed.refresh === "string") {
            return { access: parsed.access, refresh: parsed.refresh };
          }
        }
      } catch (error) {
        reportRedisFailure("auth:refresh_grace:get", error);
      }
    }
  }

  const local = refreshGraceLocal.get(oldJti);
  if (!local) return null;
  if (local.expiresAt <= Date.now()) {
    refreshGraceLocal.delete(oldJti);
    return null;
  }
  return local.pair;
}
