/**
 * Single-use ephemeral tokens for cross-app SSO code exchange and WebSocket
 * upgrade tickets so long-lived access/refresh JWTs never travel in URLs.
 */

import { createHash, randomBytes } from "node:crypto";
import { redisAvailable, redisCommands, redisKey, reportRedisFailure } from "./redis.js";

const SSO_CODE_TTL_SECONDS = 60;
const WS_TICKET_TTL_SECONDS = 30;
const MAX_LOCAL_ENTRIES = 5_000;

interface LocalEntry {
  userId: number;
  expiresAt: number;
}

const localStore = new Map<string, LocalEntry>();

const GETDEL_LUA = `
local val = redis.call('GET', KEYS[1])
if val then
  redis.call('DEL', KEYS[1])
end
return val
`;

function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

function pruneLocalStore(now: number): void {
  if (localStore.size < MAX_LOCAL_ENTRIES) return;
  for (const [k, v] of localStore.entries()) {
    if (v.expiresAt <= now) {
      localStore.delete(k);
    }
  }
  if (localStore.size >= MAX_LOCAL_ENTRIES) {
    const oldestKey = localStore.keys().next().value;
    if (oldestKey) localStore.delete(oldestKey);
  }
}

async function issueToken(namespace: "sso:code" | "ws:ticket", userId: number, ttlSeconds: number): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const key = redisKey(namespace, hashToken(token));

  if (redisAvailable()) {
    const redis = redisCommands();
    if (redis) {
      try {
        await redis.set(key, String(userId), "EX", ttlSeconds);
        return token;
      } catch (error) {
        reportRedisFailure(`ephemeral:${namespace}:set`, error);
      }
    }
  }

  const now = Date.now();
  pruneLocalStore(now);
  localStore.set(key, { userId, expiresAt: now + ttlSeconds * 1000 });
  return token;
}

async function consumeToken(namespace: "sso:code" | "ws:ticket", token: string): Promise<number | null> {
  const trimmed = token.trim();
  if (!trimmed || trimmed.length > 256) return null;
  const key = redisKey(namespace, hashToken(trimmed));

  if (redisAvailable()) {
    const redis = redisCommands();
    if (redis) {
      try {
        const raw = await redis.eval(GETDEL_LUA, 1, key);
        if (typeof raw === "string") {
          const parsed = Number(raw);
          return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
        }
        if (raw === null) {
          // Not found in Redis; also check localStore in case issued during a brief breaker trip.
        }
      } catch (error) {
        reportRedisFailure(`ephemeral:${namespace}:consume`, error);
      }
    }
  }

  const entry = localStore.get(key);
  if (!entry) return null;
  localStore.delete(key);
  if (entry.expiresAt <= Date.now()) return null;
  return entry.userId;
}

export function createSsoCode(userId: number): Promise<string> {
  return issueToken("sso:code", userId, SSO_CODE_TTL_SECONDS);
}

export function consumeSsoCode(code: string): Promise<number | null> {
  return consumeToken("sso:code", code);
}

export function createWsTicket(userId: number): Promise<string> {
  return issueToken("ws:ticket", userId, WS_TICKET_TTL_SECONDS);
}

export function consumeWsTicket(ticket: string): Promise<number | null> {
  return consumeToken("ws:ticket", ticket);
}
