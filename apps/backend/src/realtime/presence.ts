/**
 * Presence and Online Status Tracking.
 *
 * Tracks live socket connections per user across instances via expiring Redis keys
 * (`cs:presence:user:<userId>` with 90s TTL refreshed on WS heartbeat pong) so an
 * unclean crash or OOM kill can never leave ghost "online" users behind.
 */

import type { WebSocket } from "ws";
import { redisCommands, redisKey, redisAvailable } from "../lib/redis.js";

const PRESENCE_TTL_SECONDS = 90;
const userSockets = new Map<number, Set<WebSocket>>();

const presenceUserKey = (userId: number): string => redisKey("presence", "user", userId);

/** Refresh the expiring Redis presence lease for an active socket. */
export function refreshPresence(userId: number): void {
  if (!redisAvailable()) return;
  const redis = redisCommands();
  if (!redis) return;
  redis.set(presenceUserKey(userId), "1", "EX", PRESENCE_TTL_SECONDS).catch(() => undefined);
}

/** Returns true if the user has at least one active socket on this instance. */
export function isUserOnlineLocally(userId: number): boolean {
  const sockets = userSockets.get(userId);
  return Boolean(sockets && sockets.size > 0);
}

/** Returns true if the user is online across any instance. */
export async function isUserOnline(userId: number): Promise<boolean> {
  if (isUserOnlineLocally(userId)) return true;
  if (redisAvailable()) {
    const redis = redisCommands();
    if (redis) {
      try {
        const res = await redis.exists(presenceUserKey(userId));
        return res === 1;
      } catch {
        return false;
      }
    }
  }
  return false;
}

/** Record a new socket connection for a user. Returns true if the user just became online. */
export function recordConnect(userId: number, socket: WebSocket): boolean {
  let sockets = userSockets.get(userId);
  const wasOnline = Boolean(sockets && sockets.size > 0);
  if (!sockets) {
    sockets = new Set();
    userSockets.set(userId, sockets);
  }
  sockets.add(socket);

  // Always refresh TTL on connect so newly attached tabs keep the lease alive.
  refreshPresence(userId);
  return !wasOnline;
}

/** Record socket disconnection for a user. Returns true if the user just went completely offline. */
export function recordDisconnect(userId: number, socket: WebSocket): boolean {
  const sockets = userSockets.get(userId);
  if (!sockets) return false;
  sockets.delete(socket);
  if (sockets.size === 0) {
    userSockets.delete(userId);
    if (redisAvailable()) {
      const redis = redisCommands();
      if (redis) {
        redis.del(presenceUserKey(userId)).catch(() => undefined);
      }
    }
    return true;
  }
  return false;
}

/** Returns all user IDs currently connected to this instance. */
export function getLocalOnlineUserIds(): number[] {
  return Array.from(userSockets.keys());
}

/** Given a list of user IDs, returns those that are currently online (batched via Redis MGET). */
export async function getOnlineUserIds(userIds: number[]): Promise<number[]> {
  if (userIds.length === 0) return [];
  const uniqueIds = Array.from(new Set(userIds));
  const online: number[] = [];
  const remoteCheckIds: number[] = [];

  for (const id of uniqueIds) {
    if (isUserOnlineLocally(id)) {
      online.push(id);
    } else {
      remoteCheckIds.push(id);
    }
  }

  if (remoteCheckIds.length > 0 && redisAvailable()) {
    const redis = redisCommands();
    if (redis) {
      try {
        const keys = remoteCheckIds.map((id) => presenceUserKey(id));
        const values = await redis.mget(...keys);
        for (let i = 0; i < remoteCheckIds.length; i += 1) {
          if (values[i] !== null) online.push(remoteCheckIds[i]);
        }
      } catch {
        // Fall back to local presence only if Redis fails
      }
    }
  }

  return online;
}
