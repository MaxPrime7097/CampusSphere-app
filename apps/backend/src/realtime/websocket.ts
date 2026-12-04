/**
 * WebSocket endpoints — API_CONTRACT §3.7.
 *
 *   ws/chat/<conversationId>/
 *   ws/conversations/<conversationId>/   (alias; both paths are in the Django routing)
 *   ws/notifications/                    (per-user push; AppLayout.tsx connects to it)
 *
 * Authentication is by ?token=<access jwt> on the upgrade request. Browsers cannot
 * set headers on a WebSocket handshake, which is why the token travels in the query
 * string — the same approach the Django middleware used.
 *
 * Authorisation happens during the upgrade, before the connection is accepted: a
 * caller who is not an active participant never gets a socket, rather than being
 * accepted and filtered afterwards.
 *
 * Fan-out is cross-instance via realtime/hub.ts, so no sticky sessions are needed:
 * a client may connect to any instance and still receive events produced on any
 * other.
 */

import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { bearerToken, verifyToken } from "../lib/jwt.js";
import { consumeWsActorTicket } from "../lib/ephemeralTokens.js";
import { prisma } from "../lib/prisma.js";
import { parseSlugId, encodeHashId } from "../lib/hashids.js";
import { conversationChannel, partnerChannel, publish, subscribe, userChannel, type ChannelKey } from "./hub.js";
import { recordConnect, recordDisconnect, refreshPresence, isUserOnline, getOnlineUserIds } from "./presence.js";
import { quizLiveWss, handleQuizLiveUpgrade } from "./quizLiveSocket.js";

const CHAT_PATH_RE = /^\/ws\/(?:chat|conversations)\/([A-Za-z0-9_-]+)\/?$/;
const NOTIFICATIONS_PATH_RE = /^\/ws\/notifications\/?$/;
const QUIZ_LIVE_PATH_RE = /^\/ws\/quiz-live\/([A-Za-z0-9]+)\/?$/;

/** Heartbeat interval. Render drops idle connections, so the server pings. */
const HEARTBEAT_MS = 30_000;

interface LiveSocket extends WebSocket {
  isAlive?: boolean;
}

interface Authorised {
  channel: ChannelKey;
  actorType: "user" | "partner";
  actorId: number;
  actorIdKey: number | string;
  username: string;
  conversationId?: number;
  /** Sent as the handshake frame so a client can confirm what it is attached to. */
  hello: Record<string, unknown>;
}

async function authorise(request: IncomingMessage): Promise<Authorised | null> {
  const url = new URL(request.url ?? "", "http://localhost");

  const chatMatch = CHAT_PATH_RE.exec(url.pathname);
  const isNotifications = NOTIFICATIONS_PATH_RE.test(url.pathname);
  if (!chatMatch && !isNotifications) return null;

  // Prefer ephemeral single-use ticket, then Authorization header, then legacy ?token= query param.
  let actor: { type: "user" | "partner"; id: number } | null = null;
  const ticket = url.searchParams.get("ticket");
  if (ticket) {
    actor = await consumeWsActorTicket(ticket);
    if (!actor) return null;
  } else {
    const token = bearerToken(request.headers.authorization) ?? url.searchParams.get("token");
    if (!token) return null;

    try {
      const claims = verifyToken(token, "access");
      actor = {
        type: claims.account_type === "partner" ? "partner" : "user",
        id: claims.user_id,
      };
    } catch {
      return null;
    }
  }

  let username = "";
  if (actor.type === "partner") {
    const partner = await prisma.impactPartner.findUnique({
      where: { id: actor.id },
      select: { id: true, slug: true, isActive: true },
    });
    if (!partner?.isActive) return null;
    username = partner.slug;
  } else {
    const user = await prisma.user.findUnique({
      where: { id: actor.id },
      select: { id: true, username: true, isActive: true },
    });
    if (!user?.isActive) return null;
    username = user.username;
  }

  const actorIdKey = actor.type === "partner" ? `partner:${actor.id}` : actor.id;

  if (isNotifications) {
    return {
      channel: actor.type === "partner" ? partnerChannel(actor.id) : userChannel(actor.id),
      actorType: actor.type,
      actorId: actor.id,
      actorIdKey,
      username,
      hello: actor.type === "partner" ? { partner_id: actor.id, user_id: actorIdKey } : { user_id: actor.id },
    };
  }

  const rawConvId = chatMatch![1];
  const conversationId = parseSlugId(rawConvId, { context: "ws:conversation" });
  if (!conversationId) return null;

  if (actor.type === "partner") {
    const membership = await prisma.partnerConversationMember.findUnique({
      where: { conversationId_partnerId: { conversationId, partnerId: actor.id } },
      select: { partnerId: true },
    });
    if (!membership) return null;
  } else {
    const membership = await prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId: actor.id } },
      select: { userId: true },
    });
    if (!membership) return null;
  }

  return {
    channel: conversationChannel(conversationId),
    actorType: actor.type,
    actorId: actor.id,
    actorIdKey,
    username,
    conversationId,
    hello: { conversation_id: conversationId, conversation_hash_id: encodeHashId(conversationId) },
  };
}

export function attachWebSockets(server: Server): void {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

  server.on("upgrade", (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    const url = new URL(request.url ?? "", "http://localhost");
    const quizMatch = QUIZ_LIVE_PATH_RE.exec(url.pathname);
    
    if (quizMatch) {
      void handleQuizLiveUpgrade(request, socket, head, quizLiveWss, quizMatch[1]).catch((err) => {
        console.error("[ws:quiz-live] upgrade failed", err);
        try {
          socket.destroy();
        } catch {
          // ignore
        }
      });
      return;
    }

    void (async () => {
      let auth: Authorised | null = null;
      try {
        auth = await authorise(request);
      } catch (error) {
        console.error("[ws] authorisation failed", error);
      }

      if (!auth) {
        // Reject at the HTTP layer; the handshake never completes.
        socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
        socket.destroy();
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request, auth);
      });
    })();
  });

  wss.on("connection", (ws: LiveSocket, _request: IncomingMessage, auth: Authorised) => {
    const unsubscribe = subscribe(auth.channel, ws);

    ws.isAlive = true;
    ws.on("pong", () => {
      ws.isAlive = true;
      if (auth.actorType === "user") refreshPresence(auth.actorId);
    });

    // Track user socket presence
    if (auth.actorType === "user") {
      recordConnect(auth.actorId, ws);
    }

    // If connected to a conversation, notify room of presence and send initial presence state
    if (auth.conversationId) {
      if (auth.actorType === "user") {
        publish(auth.conversationId, "user_presence", {
          conversation_id: auth.conversationId,
          user_id: auth.actorId,
          username: auth.username,
          is_online: true,
        });
      }

      // Send initial presence state to this newly connected client
      void (async () => {
        try {
          const members = await prisma.conversationMember.findMany({
            where: { conversationId: auth.conversationId },
            select: { userId: true },
          });
          const onlineIds = await getOnlineUserIds(members.map((m) => m.userId));
          if (ws.readyState === 1) {
            ws.send(
              JSON.stringify({
                type: "presence_state",
                event_type: "presence_state",
                payload: {
                  conversation_id: auth.conversationId,
                  online_user_ids: onlineIds,
                },
              }),
            );
          }
        } catch (err) {
          console.error("[ws] failed to send initial presence_state", err);
        }
      })();
    }

    // Bi-directional frames: typing indicators
    ws.on("message", (raw) => {
      try {
        const data = JSON.parse(raw.toString()) as { type?: string; is_typing?: boolean };
        if (data.type === "typing" && auth.conversationId) {
          publish(auth.conversationId, "user_typing", {
            conversation_id: auth.conversationId,
            user_id: auth.actorIdKey,
            username: auth.username,
            is_typing: Boolean(data.is_typing),
          });
        }
      } catch {
        // Ignore malformed frames
      }
    });

    let cleanedUp = false;
    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      unsubscribe();
      if (auth.actorType === "user") {
        recordDisconnect(auth.actorId, ws);
        if (auth.conversationId) {
          void (async () => {
            const stillOnline = await isUserOnline(auth.actorId);
            publish(auth.conversationId!, "user_presence", {
              conversation_id: auth.conversationId,
              user_id: auth.actorId,
              username: auth.username,
              is_online: stillOnline,
            });
          })();
        }
      }
    };

    ws.on("close", cleanup);
    ws.on("error", () => {
      cleanup();
      ws.terminate();
    });

    ws.send(JSON.stringify({ type: "connected", payload: auth.hello }));
  });

  // Reap sockets that stopped responding, so dead peers do not accumulate in rooms.
  const heartbeat = setInterval(() => {
    for (const client of wss.clients as Set<LiveSocket>) {
      if (client.isAlive === false) {
        client.terminate();
        continue;
      }
      client.isAlive = false;
      client.ping();
    }
    for (const client of quizLiveWss.clients as Set<LiveSocket>) {
      if (client.isAlive === false) {
        client.terminate();
        continue;
      }
      client.isAlive = false;
      client.ping();
    }
  }, HEARTBEAT_MS);

  wss.on("close", () => clearInterval(heartbeat));
  quizLiveWss.on("close", () => clearInterval(heartbeat));
  server.on("close", () => clearInterval(heartbeat));
}
