/**
 * Conversations and messages — mounted at /api/conversations/. API_CONTRACT §3.7.
 *
 * @status ACTIVE  <id>/ <id>/messages/ <id>/messages/<mid>/ <id>/read/ <id>/unread/
 * @status ACTIVE  <id>/leave/ <id>/avatar/ <id>/participants/ <id>/participants/add/
 * @status ACTIVE  <id>/participants/<uid>/remove/ user/ private/create/ group/create/
 * @status UNUSED  /  (generic list+create; clients use user/ and private|group/create/)
 *
 * Every response carries Cache-Control: no-store via the global middleware — these
 * are the realtime surfaces CACHE_POLICY.md forbids caching.
 */

import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { NotificationType, Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { parseSlugId, encodeHashId } from "../lib/hashids.js";
import {
  conversationInclude,
  messageInclude,
  serializeConversation,
  serializeMessage,
  serializeMessageReactions,
  type SerializableMessage,
} from "../serializers/conversation.js";
import { serializeUser, userSelect } from "../serializers/user.js";
import { ok, created, list, paginate, paginationParams } from "../lib/envelope.js";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors.js";
import { currentActor, requireActor, type AuthActor } from "../middleware/auth.js";
import { partnerSelect } from "../serializers/partner.js";
import { createNotification } from "../services/notifications.js";
import { storage } from "../services/storage.js";
import { singleUpload } from "../middleware/upload.js";
import { publish } from "../realtime/hub.js";
import { getOnlineUserIds } from "../realtime/presence.js";
import { autoInvalidate, invalidateCache } from "../lib/cache.js";
import { isSafeMediaUrl } from "../lib/urlSafety.js";
import {
  extractLinksFromMessage,
  extractSphereIdFromConversationName,
  normalizeLinkUrl,
} from "../lib/chatLinkExtractor.js";
import { fetchLinkPreview } from "../services/linkPreview.js";

export const messagingRouter: Router = Router();
messagingRouter.use(requireActor);
messagingRouter.use((_req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  next();
});
messagingRouter.use(autoInvalidate("conversations"));

async function createSystemMessage(
  conversationId: number,
  content: string,
  sender?: { type: "user" | "partner"; id: number },
) {
  try {
    const sysMsg = await prisma.message.create({
      data: {
        conversationId,
        authorId: sender?.type === "partner" ? null : (sender?.id ?? 1),
        partnerId: sender?.type === "partner" ? sender.id : null,
        type: "SYSTEM",
        status: "SENT",
        content,
      },
      include: messageInclude,
    });
    const payload = serializeMessage(sysMsg, { viewerId: null, isReadByViewer: true });
    publish(conversationId, "message_created", { message: payload });
  } catch (err) {
    console.error("[messaging] failed to create system message:", err);
  }
}

function conversationIdOf(req: Request): number {
  const id = parseSlugId(req.params.id, { context: "messaging:conversation" });
  if (!id || !Number.isInteger(id) || id <= 0) throw notFound("Conversation not found.");
  return id;
}

function messageIdOf(param: unknown): number {
  const id = parseSlugId(param, { context: "messaging:message" });
  if (!id || !Number.isInteger(id) || id <= 0) throw notFound("Message not found.");
  return id;
}

function actorDisplayName(actor: AuthActor): string {
  return actor.type === "partner" ? actor.partner.name : actor.user.username;
}

function actorViewerIds(actor: AuthActor): { viewerId: number | null; viewerPartnerId: number | null; readerIdStr: string } {
  return actor.type === "partner"
    ? { viewerId: null, viewerPartnerId: actor.partner.id, readerIdStr: `partner:${actor.partner.id}` }
    : { viewerId: actor.user.id, viewerPartnerId: null, readerIdStr: String(actor.user.id) };
}

function isCreator(
  conversation: { type: string; createdById: number | null; createdByPartnerId?: number | null },
  actor: AuthActor,
): boolean {
  return (
    (actor.type === "user" && conversation.createdById === actor.user.id) ||
    (actor.type === "partner" && conversation.createdByPartnerId === actor.partner.id)
  );
}

/**
 * Load a conversation the caller participates in.
 * 404 rather than 403 for non-participants — a private thread should not confirm
 * its own existence to outsiders.
 */
async function loadConversation(req: Request) {
  const actor = currentActor(req);
  const id = conversationIdOf(req);

  const conversation = await prisma.conversation.findUnique({ where: { id }, include: conversationInclude });
  if (!conversation) throw notFound("Conversation not found.");

  const isMember =
    actor.type === "partner"
      ? (conversation.partnerParticipants ?? []).some((p) => p.partnerId === actor.partner.id)
      : conversation.participants.some((p) => p.userId === actor.user.id);

  if (!isMember) throw notFound("Conversation not found.");

  return { conversation, actor };
}

/** Messages after the caller's last read receipt. */
async function unreadCountFor(conversationId: number, actor: AuthActor): Promise<number> {
  if (actor.type === "partner") {
    const receipt = await prisma.partnerConversationReceipt.findUnique({
      where: { conversationId_partnerId: { conversationId, partnerId: actor.partner.id } },
      select: { lastReadAt: true },
    });
    return prisma.message.count({
      where: {
        conversationId,
        OR: [{ partnerId: null }, { partnerId: { not: actor.partner.id } }],
        ...(receipt ? { createdAt: { gt: receipt.lastReadAt } } : {}),
      },
    });
  }

  const receipt = await prisma.conversationReadReceipt.findUnique({
    where: { conversationId_userId: { conversationId, userId: actor.user.id } },
    select: { lastReadAt: true },
  });

  return prisma.message.count({
    where: {
      conversationId,
      OR: [{ authorId: null }, { authorId: { not: actor.user.id } }],
      ...(receipt ? { createdAt: { gt: receipt.lastReadAt } } : {}),
    },
  });
}

async function lastMessageOf(conversationId: number): Promise<SerializableMessage | null> {
  return prisma.message.findFirst({
    where: { conversationId },
    include: messageInclude,
    orderBy: { createdAt: "desc" },
  });
}

/** Hydrate a page of conversations with per-viewer unread counts and last messages in 3 queries. */
async function serializeMany(conversations: Awaited<ReturnType<typeof prisma.conversation.findMany>>, actor: AuthActor) {
  if (conversations.length === 0) return [];

  const convIds = conversations.map((c) => c.id);
  const [latestRows, unreadRows] = await Promise.all([
    prisma.$queryRaw<Array<{ id: number }>>(
      Prisma.sql`SELECT DISTINCT ON (conversation_id) id FROM messages WHERE conversation_id IN (${Prisma.join(convIds)}) ORDER BY conversation_id, created_at DESC, id DESC`,
    ),
    actor.type === "partner"
      ? prisma.$queryRaw<Array<{ conversation_id: number; unread_count: bigint }>>(
          Prisma.sql`SELECT m.conversation_id, COUNT(*)::bigint AS unread_count FROM messages m LEFT JOIN partner_conversation_receipts r ON r.conversation_id = m.conversation_id AND r.partner_id = ${actor.partner.id} WHERE m.conversation_id IN (${Prisma.join(convIds)}) AND m.partner_id IS DISTINCT FROM ${actor.partner.id} AND (r.last_read_at IS NULL OR m.created_at > r.last_read_at) GROUP BY m.conversation_id`,
        )
      : prisma.$queryRaw<Array<{ conversation_id: number; unread_count: bigint }>>(
          Prisma.sql`SELECT m.conversation_id, COUNT(*)::bigint AS unread_count FROM messages m LEFT JOIN conversation_read_receipts r ON r.conversation_id = m.conversation_id AND r.user_id = ${actor.user.id} WHERE m.conversation_id IN (${Prisma.join(convIds)}) AND m.author_id IS DISTINCT FROM ${actor.user.id} AND (r.last_read_at IS NULL OR m.created_at > r.last_read_at) GROUP BY m.conversation_id`,
        ),
  ]);

  const latestIds = latestRows.map((row) => row.id);
  const latestMessages =
    latestIds.length > 0
      ? await prisma.message.findMany({
          where: { id: { in: latestIds } },
          include: messageInclude,
        })
      : [];

  const lastMessageByConv = new Map<number, SerializableMessage>();
  for (const msg of latestMessages) {
    lastMessageByConv.set(msg.conversationId, msg);
  }

  const unreadByConv = new Map<number, number>();
  for (const row of unreadRows) {
    unreadByConv.set(row.conversation_id, Number(row.unread_count));
  }

  const { viewerId, viewerPartnerId } = actorViewerIds(actor);

  return conversations.map((c) => {
    const conversation = c as unknown as Parameters<typeof serializeConversation>[0];
    return serializeConversation(conversation, {
      viewerId,
      viewerPartnerId,
      unreadCount: unreadByConv.get(conversation.id) ?? 0,
      lastMessage: lastMessageByConv.get(conversation.id) ?? null,
    });
  });
}

// ── Listings ────────────────────────────────────────────────────────────────

async function listConversations(req: Request, res: Response) {
  const actor = currentActor(req);
  const { page, pageSize, skip } = paginationParams(req.query as Record<string, unknown>);

  const where: Prisma.ConversationWhereInput =
    actor.type === "partner"
      ? { partnerParticipants: { some: { partnerId: actor.partner.id } } }
      : { participants: { some: { userId: actor.user.id } } };

  const [total, conversations] = await Promise.all([
    prisma.conversation.count({ where }),
    prisma.conversation.findMany({
      where,
      include: conversationInclude,
      skip,
      take: pageSize,
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  list(res, await serializeMany(conversations, actor), paginate(total, page, pageSize));
}

messagingRouter.get("/user/", listConversations);

const participantRefSchema = z.union([z.number().int().positive(), z.string().regex(/^partner:\d+$/)]);

const createSchema = z
  .object({
    type: z.enum(["private", "group"]).default("private"),
    name: z.string().max(100).optional(),
    participant_ids: z.array(participantRefSchema).default([]),
    partner_ids: z.array(z.number().int().positive()).default([]),
  })
  .refine(
    (val) => val.type === "group" || val.participant_ids.length + val.partner_ids.length === 1,
    { message: "Private conversations must have exactly one recipient.", path: ["participant_ids"] },
  );

/** Shared by POST /, /private/create/ and /group/create/. */
async function createConversation(req: Request, res: Response, forcedType?: "private" | "group") {
  const actor = currentActor(req);
  const body = (req.body ?? {}) as Record<string, any>;

  const rawParticipants = Array.isArray(body.participant_ids)
    ? body.participant_ids
    : body.recipient_id
      ? [body.recipient_id]
      : [];

  const rawPartners = Array.isArray(body.partner_ids)
    ? body.partner_ids
    : body.recipient_partner_id
      ? [Number(body.recipient_partner_id)]
      : [];

  const normalised = {
    type: forcedType ?? body.type ?? "private",
    name: body.name,
    participant_ids: rawParticipants,
    partner_ids: rawPartners,
  };
  const input = createSchema.parse(normalised);

  const userIdsSet = new Set<number>();
  const partnerIdsSet = new Set<number>(input.partner_ids);

  for (const ref of input.participant_ids) {
    if (typeof ref === "string" && ref.startsWith("partner:")) {
      partnerIdsSet.add(Number(ref.slice(8)));
    } else if (typeof ref === "number") {
      userIdsSet.add(ref);
    }
  }

  if (actor.type === "user") userIdsSet.delete(actor.user.id);
  else partnerIdsSet.delete(actor.partner.id);

  const uniqueUserIds = Array.from(userIdsSet);
  const uniquePartnerIds = Array.from(partnerIdsSet);

  const [foundUsers, foundPartners] = await Promise.all([
    uniqueUserIds.length > 0
      ? prisma.user.findMany({ where: { id: { in: uniqueUserIds }, isActive: true }, select: { id: true } })
      : Promise.resolve([]),
    uniquePartnerIds.length > 0
      ? prisma.impactPartner.findMany({ where: { id: { in: uniquePartnerIds }, isActive: true }, select: { id: true } })
      : Promise.resolve([]),
  ]);

  const { viewerId, viewerPartnerId } = actorViewerIds(actor);

  if (input.type === "private") {
    if (foundUsers.length !== uniqueUserIds.length || foundPartners.length !== uniquePartnerIds.length) {
      throw badRequest("One or more participants do not exist.");
    }
    if (uniqueUserIds.length + uniquePartnerIds.length !== 1) {
      throw badRequest("Private conversations must have exactly one distinct recipient.");
    }

    const selfClause: Prisma.ConversationWhereInput =
      actor.type === "user"
        ? { participants: { some: { userId: actor.user.id } } }
        : { partnerParticipants: { some: { partnerId: actor.partner.id } } };

    const targetClause: Prisma.ConversationWhereInput =
      uniquePartnerIds.length === 1
        ? { partnerParticipants: { some: { partnerId: uniquePartnerIds[0] } } }
        : { participants: { some: { userId: uniqueUserIds[0] } } };

    const existing = await prisma.conversation.findFirst({
      where: { type: "PRIVATE", AND: [selfClause, targetClause] },
      include: conversationInclude,
    });

    if (existing) {
      ok(
        res,
        serializeConversation(existing, {
          viewerId,
          viewerPartnerId,
          unreadCount: await unreadCountFor(existing.id, actor),
          lastMessage: await lastMessageOf(existing.id),
        }),
        "Existing conversation found",
      );
      return;
    }
  }

  const validUserIds = input.type === "group" ? foundUsers.map((u) => u.id) : uniqueUserIds;
  const validPartnerIds = input.type === "group" ? foundPartners.map((p) => p.id) : uniquePartnerIds;

  const finalUserIds = actor.type === "user" ? [actor.user.id, ...validUserIds] : validUserIds;
  const finalPartnerIds = actor.type === "partner" ? [actor.partner.id, ...validPartnerIds] : validPartnerIds;

  const conversation = await prisma.conversation.create({
    data: {
      type: input.type === "group" ? "GROUP" : "PRIVATE",
      name: input.name ?? "",
      createdById: input.type === "group" && actor.type === "user" ? actor.user.id : null,
      createdByPartnerId: input.type === "group" && actor.type === "partner" ? actor.partner.id : null,
      ...(finalUserIds.length > 0 ? { participants: { create: finalUserIds.map((userId) => ({ userId })) } } : {}),
      ...(finalPartnerIds.length > 0
        ? { partnerParticipants: { create: finalPartnerIds.map((partnerId) => ({ partnerId })) } }
        : {}),
    },
    include: conversationInclude,
  });

  created(
    res,
    serializeConversation(conversation, { viewerId, viewerPartnerId, unreadCount: 0, lastMessage: null }),
  );
}

messagingRouter.get("/", listConversations);
messagingRouter.post("/", (req, res) => createConversation(req, res));
messagingRouter.post("/private/create/", (req, res) => createConversation(req, res, "private"));
messagingRouter.post("/group/create/", (req, res) => createConversation(req, res, "group"));

// ── Link Preview (WhatsApp-style OpenGraph metadata, SSRF-protected + cached) ─

messagingRouter.get("/link-preview/", async (req, res) => {
  currentActor(req);
  const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
  if (!rawUrl || rawUrl.length > 2048) {
    throw badRequest("Valid url query parameter is required.");
  }
  const preview = await fetchLinkPreview(rawUrl);
  if (!preview) {
    throw badRequest("Unsupported or invalid URL.");
  }
  ok(res, preview);
});

// ── Detail ──────────────────────────────────────────────────────────────────

messagingRouter.get("/:id/", async (req, res) => {
  const { conversation, actor } = await loadConversation(req);
  const { viewerId, viewerPartnerId } = actorViewerIds(actor);
  ok(
    res,
    serializeConversation(conversation, {
      viewerId,
      viewerPartnerId,
      unreadCount: await unreadCountFor(conversation.id, actor),
      lastMessage: await lastMessageOf(conversation.id),
    }),
  );
});

messagingRouter.get("/:id/presence/", async (req, res) => {
  const { conversation } = await loadConversation(req);
  const memberIds = conversation.participants.map((p) => p.userId);
  const onlineUserIds = await getOnlineUserIds(memberIds);
  ok(res, {
    conversation_id: conversation.id,
    conversation_hash_id: encodeHashId(conversation.id),
    online_user_ids: onlineUserIds,
  });
});

messagingRouter.patch("/:id/", async (req, res) => {
  const { conversation, actor } = await loadConversation(req);
  if (conversation.type !== "GROUP") throw badRequest("Private conversations cannot be renamed.");

  const { name } = z.object({ name: z.string().min(1).max(100) }).parse(req.body ?? {});
  const updated = await prisma.conversation.update({
    where: { id: conversation.id },
    data: { name },
    include: conversationInclude,
  });

  const { viewerId, viewerPartnerId } = actorViewerIds(actor);
  const payload = serializeConversation(updated, {
    viewerId,
    viewerPartnerId,
    unreadCount: await unreadCountFor(updated.id, actor),
  });
  publish(conversation.id, "conversation_updated", { conversation: payload });

  const senderName = actorDisplayName(actor);
  void createSystemMessage(
    conversation.id,
    `${senderName} a renommé le groupe en "${name}"`,
    actor.type === "partner" ? { type: "partner", id: actor.partner.id } : { type: "user", id: actor.user.id },
  );

  ok(res, payload);
});

messagingRouter.delete("/:id/", async (req, res) => {
  const { conversation, actor } = await loadConversation(req);
  if (conversation.type !== "GROUP" || !isCreator(conversation, actor)) {
    throw forbidden("Only the group creator can delete this conversation.");
  }

  await prisma.conversation.delete({ where: { id: conversation.id } });
  res.status(204).send();
});

// ── Messages ────────────────────────────────────────────────────────────────

messagingRouter.get("/:id/messages/", async (req, res) => {
  const { conversation, actor } = await loadConversation(req);
  const { viewerId, viewerPartnerId, readerIdStr } = actorViewerIds(actor);
  const pageSize = Math.min(100, Math.max(1, Number(req.query.page_size) || 30));
  const before = req.query.before ? Number(req.query.before) : undefined;
  const after = req.query.after ? Number(req.query.after) : undefined;
  const page = req.query.page ? Math.max(1, Number(req.query.page)) : 1;

  let where: Prisma.MessageWhereInput = { conversationId: conversation.id };

  if (before && Number.isInteger(before)) {
    where = { conversationId: conversation.id, id: { lt: before } };
  } else if (after && Number.isInteger(after)) {
    where = { conversationId: conversation.id, id: { gt: after } };
  }

  const [total, receipt] = await Promise.all([
    prisma.message.count({ where: { conversationId: conversation.id } }),
    actor.type === "partner"
      ? prisma.partnerConversationReceipt.findUnique({
          where: { conversationId_partnerId: { conversationId: conversation.id, partnerId: actor.partner.id } },
          select: { lastReadAt: true },
        })
      : prisma.conversationReadReceipt.findUnique({
          where: { conversationId_userId: { conversationId: conversation.id, userId: actor.user.id } },
          select: { lastReadAt: true },
        }),
  ]);

  const isAscending = Boolean(after);
  const skip = before || after ? 0 : (page - 1) * pageSize;

  const rawMessages = await prisma.message.findMany({
    where,
    include: messageInclude,
    skip,
    take: pageSize,
    orderBy: isAscending ? [{ createdAt: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "desc" }],
  });

  const messages = isAscending ? rawMessages : [...rawMessages].reverse();

  const now = new Date();
  if (actor.type === "partner") {
    await prisma.partnerConversationReceipt.upsert({
      where: { conversationId_partnerId: { conversationId: conversation.id, partnerId: actor.partner.id } },
      create: { conversationId: conversation.id, partnerId: actor.partner.id, lastReadAt: now },
      update: { lastReadAt: now },
    });
    await prisma.message.updateMany({
      where: {
        conversationId: conversation.id,
        OR: [{ partnerId: null }, { partnerId: { not: actor.partner.id } }],
        createdAt: { lte: now },
        status: { not: "READ" },
      },
      data: { status: "READ" },
    });
  } else {
    await prisma.conversationReadReceipt.upsert({
      where: { conversationId_userId: { conversationId: conversation.id, userId: actor.user.id } },
      create: { conversationId: conversation.id, userId: actor.user.id, lastReadAt: now },
      update: { lastReadAt: now },
    });
    await prisma.message.updateMany({
      where: {
        conversationId: conversation.id,
        OR: [{ authorId: null }, { authorId: { not: actor.user.id } }],
        createdAt: { lte: now },
        status: { not: "READ" },
      },
      data: { status: "READ" },
    });
  }

  publish(conversation.id, "conversation_read", {
    conversation_id: String(conversation.id),
    conversation_hash_id: encodeHashId(conversation.id),
    reader_id: readerIdStr,
    timestamp: now.toISOString(),
  });

  const readBefore = receipt?.lastReadAt ?? null;
  list(
    res,
    messages.map((m) => {
      const isMine =
        actor.type === "partner" ? m.partnerId === actor.partner.id : m.authorId === actor.user.id;
      return serializeMessage(m, {
        viewerId,
        viewerPartnerId,
        isReadByViewer: isMine || (readBefore !== null && m.createdAt <= readBefore),
      });
    }),
    paginate(total, page, pageSize),
  );
});

const optionalPositiveInt = z.preprocess(
  (v) => (v === undefined || v === null || v === "" ? undefined : Number(v)),
  z.number().int().positive().optional(),
);
const optionalDuration = z.preprocess(
  (v) => (v === undefined || v === null || v === "" ? undefined : Number(v)),
  z.number().finite().min(0).max(86_400).optional(),
);
const optionalFileSize = z.preprocess(
  (v) => (v === undefined || v === null || v === "" ? undefined : Number(v)),
  z.number().int().min(0).max(500 * 1024 * 1024).optional(),
);
const createMessageSchema = z.object({
  content: z.string().max(10_000).optional().default(""),
  reply_to_id: optionalPositiveInt,
  duration: optionalDuration,
  media_url: z.string().max(2048).optional(),
  media_type: z.string().max(120).optional(),
  file_name: z.string().max(255).optional(),
  file_size: optionalFileSize,
  type: z.string().max(20).optional(),
  topic_tag: z.string().trim().max(40).nullable().optional(),
});

messagingRouter.post("/:id/messages/", singleUpload("file", "chatAttachment"), async (req, res) => {
  const { conversation, actor } = await loadConversation(req);
  const { viewerId, viewerPartnerId } = actorViewerIds(actor);
  const input = createMessageSchema.parse(req.body ?? {});

  const content = input.content.trim();
  const replyToId = input.reply_to_id;
  const duration = input.duration;

  let mediaUrl: string | null = null;
  let mediaType: string | null = null;
  let fileName: string | null = null;
  let fileSize: number | null = null;
  let type: "TEXT" | "IMAGE" | "AUDIO" | "FILE" | "SYSTEM" = "TEXT";

  if (req.file) {
    let contentType = (req.file.mimetype || "").split(";")[0].trim().toLowerCase();
    const isVoiceName = /(^|[/\\_-])(vocal|voice)[_-]/i.test(req.file.originalname);
    if (
      (/\.(webm|oga|ogg|opus)$/i.test(req.file.originalname) && (!contentType || contentType === "application/octet-stream")) ||
      (isVoiceName && contentType === "video/webm")
    ) {
      contentType = /\.ogg$/i.test(req.file.originalname) ? "audio/ogg" : "audio/webm";
    } else if (/\.(m4a|aac)$/i.test(req.file.originalname) && (!contentType || contentType === "application/octet-stream")) {
      contentType = "audio/mp4";
    } else if (/\.mp3$/i.test(req.file.originalname) && (!contentType || contentType === "application/octet-stream")) {
      contentType = "audio/mpeg";
    } else if (/\.wav$/i.test(req.file.originalname) && (!contentType || contentType === "application/octet-stream")) {
      contentType = "audio/wav";
    }

    const stored = await storage.put({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      contentType: contentType || "application/octet-stream",
      prefix: "conversations/media",
    });
    mediaUrl = stored.url;
    mediaType = contentType || stored.contentType;
    fileName = req.file.originalname;
    fileSize = req.file.size;

    if (contentType.startsWith("image/") || /\.(jpg|jpeg|png|gif|webp)$/i.test(req.file.originalname)) {
      type = "IMAGE";
    } else if (
      contentType.startsWith("audio/") ||
      isVoiceName ||
      /\.(oga|ogg|opus|m4a|mp3|wav|aac)$/i.test(req.file.originalname) ||
      (/\.webm$/i.test(req.file.originalname) && Boolean(duration && duration > 0))
    ) {
      type = "AUDIO";
    } else {
      type = "FILE";
    }
  } else if (input.media_url?.trim()) {
    const rawMediaUrl = input.media_url.trim();
    if (!isSafeMediaUrl(rawMediaUrl)) {
      throw badRequest("Invalid media URL.");
    }
    mediaUrl = rawMediaUrl;
    mediaType = input.media_type ?? null;
    fileName = input.file_name ?? null;
    fileSize = input.file_size ?? null;
    if (input.type && ["IMAGE", "AUDIO", "FILE"].includes(input.type.toUpperCase())) {
      type = input.type.toUpperCase() as typeof type;
    }
  }

  if (!content && !mediaUrl) {
    throw badRequest("Message content or media is required.");
  }

  if (replyToId) {
    const parent = await prisma.message.findFirst({
      where: { id: replyToId, conversationId: conversation.id },
      select: { id: true },
    });
    if (!parent) throw badRequest("Parent message not found in this conversation.");
  }

  const message = await prisma.message.create({
    data: {
      conversationId: conversation.id,
      authorId: actor.type === "user" ? actor.user.id : null,
      partnerId: actor.type === "partner" ? actor.partner.id : null,
      content,
      type,
      status: "SENT",
      mediaUrl,
      mediaType,
      fileName,
      fileSize,
      duration: duration && Number.isFinite(duration) ? duration : null,
      replyToId: replyToId || null,
      topicTag: input.topic_tag ? input.topic_tag.toLowerCase() : null,
    },
    include: messageInclude,
  });

  // Bump the conversation so it sorts to the top of the list.
  await prisma.conversation.update({ where: { id: conversation.id }, data: { updatedAt: new Date() } });

  const payload = serializeMessage(message, { viewerId, viewerPartnerId, isReadByViewer: true });
  publish(conversation.id, "message_created", { message: payload });

  // Auto-detect & capture external links sent in a Sphere chat into SphereLink (deduplicated)
  const capturedLinks: Array<{ id: number; title: string; url: string; provider: string; category: string }> = [];
  if (conversation.type === "GROUP" && content) {
    const sphereId = extractSphereIdFromConversationName(conversation.name);
    if (sphereId) {
      const detected = extractLinksFromMessage(content);
      if (detected.length > 0) {
        try {
          const existingLinks = await prisma.sphereLink.findMany({
            where: { sphereId },
            select: { url: true },
          });
          const existingNormalized = new Set(existingLinks.map((l) => normalizeLinkUrl(l.url)));
          const toCreate = detected.filter((d) => !existingNormalized.has(d.normalizedUrl));

          for (const link of toCreate) {
            let resolvedTitle = link.title;
            if (!link.hasExplicitContext) {
              const preview = await fetchLinkPreview(link.url).catch(() => null);
              const ogTitle = preview?.title?.trim();
              if (
                ogTitle &&
                ogTitle.length >= 3 &&
                !/^(sign in|log in|login|connexion|access denied|403|404|error|just a moment)/i.test(ogTitle)
              ) {
                resolvedTitle = ogTitle.slice(0, 140);
              }
            }
            const row = await prisma.sphereLink.create({
              data: {
                sphereId,
                addedById: actor.type === "user" ? actor.user.id : null,
                partnerId: actor.type === "partner" ? actor.partner.id : null,
                title: resolvedTitle,
                url: link.url,
                provider: link.provider,
                category: link.category,
                isPinned: false,
              },
              select: { id: true, title: true, url: true, provider: true, category: true },
            });
            capturedLinks.push(row);
          }

          if (capturedLinks.length > 0) {
            await invalidateCache("spheres").catch(() => undefined);
          }
        } catch {
          // Non-blocking: auto-link capture must never fail sending a chat message
        }
      }
    }
  }

  // Notify human participants (partners don't have in-app Notification rows).
  const others = conversation.participants
    .filter((p) => actor.type !== "user" || p.userId !== actor.user.id)
    .map((p) => p.userId);
  if (others.length > 0) {
    const settings = await prisma.notificationSettings.findMany({
      where: { userId: { in: others } },
      select: { userId: true, inAppMessages: true },
    });
    const muted = new Set(settings.filter((s) => !s.inAppMessages).map((s) => s.userId));

    const senderObj =
      actor.type === "partner"
        ? {
            id: actor.partner.id,
            username: actor.partner.slug,
            firstName: actor.partner.name,
            lastName: "",
            avatar: message.partner?.logo ?? null,
          }
        : {
            id: actor.user.id,
            username: actor.user.username,
            firstName: message.author?.firstName ?? actor.user.username,
            lastName: message.author?.lastName ?? "",
            avatar: message.author?.avatar ?? null,
          };
    const senderLabel = `${senderObj.firstName} ${senderObj.lastName}`.trim() || senderObj.username;

    for (const recipientId of others) {
      if (muted.has(recipientId)) continue;
      await createNotification({
        type: NotificationType.MESSAGE,
        title: "Nouveau message",
        message: `${senderLabel} vous a envoyé un message`,
        recipientId,
        sender: senderObj,
        data: {
          conversation_id: String(conversation.id),
          conversation_hash_id: encodeHashId(conversation.id) ?? String(conversation.id),
          message_id: String(message.id),
          conversation_type: conversation.type.toLowerCase(),
        },
      });
    }
  }

  created(res, capturedLinks.length > 0 ? { ...payload, captured_links: capturedLinks } : payload);
});

/** Author, platform staff, or the creator of a group conversation. */
function canModerateMessage(
  message: { authorId: number | null; partnerId: number | null },
  conversation: { type: string; createdById: number | null; createdByPartnerId?: number | null },
  actor: AuthActor,
): boolean {
  if (actor.type === "user" && message.authorId === actor.user.id) return true;
  if (actor.type === "partner" && message.partnerId === actor.partner.id) return true;
  if (actor.type === "user" && (actor.user.isStaff || actor.user.isSuperuser)) return true;
  return conversation.type === "GROUP" && isCreator(conversation, actor);
}

messagingRouter.patch("/:id/messages/:messageId/", async (req, res) => {
  const { conversation, actor } = await loadConversation(req);
  const { viewerId, viewerPartnerId } = actorViewerIds(actor);
  const messageId = messageIdOf(req.params.messageId);

  const message = await prisma.message.findFirst({
    where: { id: messageId, conversationId: conversation.id },
  });
  if (!message) throw notFound("Message not found.");

  const isMine =
    (actor.type === "user" && message.authorId === actor.user.id) ||
    (actor.type === "partner" && message.partnerId === actor.partner.id);
  if (!isMine) throw forbidden("Vous ne pouvez modifier que vos propres messages.");
  if (message.isDeleted) throw badRequest("Ce message a été supprimé.");

  // Strict 15-minute window enforcement
  const elapsedMs = Date.now() - message.createdAt.getTime();
  if (elapsedMs > 15 * 60 * 1000) {
    throw badRequest("Le délai de 15 minutes pour modifier ce message est expiré.");
  }

  // Audio notes cannot be edited
  if (message.type === "AUDIO" || message.mediaType === "audio") {
    throw badRequest("Les messages vocaux ne peuvent pas être modifiés.");
  }

  const { content } = z.object({ content: z.string().trim().min(1).max(10_000) }).parse(req.body ?? {});
  const updated = await prisma.message.update({
    where: { id: message.id },
    data: { content, isEdited: true, updatedAt: new Date() },
    include: messageInclude,
  });

  const payload = serializeMessage(updated, { viewerId, viewerPartnerId, isReadByViewer: true });
  publish(conversation.id, "message_updated", { message: payload });
  ok(res, payload);
});

messagingRouter.post("/:id/messages/:messageId/pin/", async (req, res) => {
  const { conversation, actor } = await loadConversation(req);
  const { viewerId, viewerPartnerId } = actorViewerIds(actor);
  const messageId = messageIdOf(req.params.messageId);

  const message = await prisma.message.findFirst({
    where: { id: messageId, conversationId: conversation.id, isDeleted: false },
  });
  if (!message) throw notFound("Message not found.");

  const body = z.object({ is_pinned: z.boolean().optional() }).parse(req.body ?? {});
  const nextPinned = body.is_pinned ?? !message.isPinned;

  const updated = await prisma.message.update({
    where: { id: message.id },
    data: { isPinned: nextPinned },
    include: messageInclude,
  });

  const payload = serializeMessage(updated, { viewerId, viewerPartnerId, isReadByViewer: true });
  publish(conversation.id, "message_updated", { message: payload });
  ok(res, payload);
});

messagingRouter.delete("/:id/messages/:messageId/", async (req, res) => {
  const { conversation, actor } = await loadConversation(req);
  const { viewerId, viewerPartnerId } = actorViewerIds(actor);
  const messageId = messageIdOf(req.params.messageId);

  const message = await prisma.message.findFirst({
    where: { id: messageId, conversationId: conversation.id },
  });
  if (!message) throw notFound("Message not found.");
  if (!canModerateMessage(message, conversation, actor)) throw forbidden("You cannot delete this message.");

  // Soft delete message to preserve conversation thread integrity
  const updated = await prisma.message.update({
    where: { id: message.id },
    data: {
      isDeleted: true,
      deletedAt: new Date(),
      content: "Ce message a été supprimé",
      mediaUrl: null,
      mediaType: null,
      fileName: null,
      fileSize: null,
      duration: null,
    },
    include: messageInclude,
  });

  await prisma.messageReaction.deleteMany({ where: { messageId: message.id } });
  await prisma.conversation.update({ where: { id: conversation.id }, data: { updatedAt: new Date() } });

  const payload = serializeMessage(updated, { viewerId, viewerPartnerId });
  publish(conversation.id, "message_deleted", {
    message_id: String(message.id),
    conversation_id: String(conversation.id),
    conversation_hash_id: encodeHashId(conversation.id),
    message: payload,
  });
  ok(res, payload, "Message deleted.");
});

// ── Reactions ───────────────────────────────────────────────────────────────

async function buildAndPublishReactionUpdate(
  conversationId: number,
  messageId: number,
  viewerId: number | null,
) {
  const updatedReactions = await prisma.messageReaction.findMany({
    where: { messageId },
    include: { user: { select: userSelect }, partner: { select: partnerSelect } },
  });

  const { reactions, reactionsSummary } = serializeMessageReactions(updatedReactions, viewerId);

  const payload = {
    message_id: String(messageId),
    conversation_id: String(conversationId),
    conversation_hash_id: encodeHashId(conversationId),
    reactions,
    reactions_summary: reactionsSummary,
  };

  publish(conversationId, "message_reaction_updated", payload);
  return payload;
}

messagingRouter.post("/:id/messages/:messageId/reactions/", async (req, res) => {
  const { conversation, actor } = await loadConversation(req);
  const viewerId = actor.type === "user" ? actor.user.id : null;
  const messageId = messageIdOf(req.params.messageId);

  const message = await prisma.message.findFirst({
    where: { id: messageId, conversationId: conversation.id },
  });
  if (!message) throw notFound("Message not found.");

  const { emoji } = z.object({ emoji: z.string().min(1).max(10) }).parse(req.body ?? {});

  const existing =
    actor.type === "partner"
      ? await prisma.messageReaction.findUnique({
          where: { messageId_partnerId: { messageId, partnerId: actor.partner.id } },
        })
      : await prisma.messageReaction.findUnique({
          where: { messageId_userId: { messageId, userId: actor.user.id } },
        });

  if (existing) {
    if (existing.emoji === emoji) {
      await prisma.messageReaction.delete({ where: { id: existing.id } });
    } else {
      await prisma.messageReaction.update({ where: { id: existing.id }, data: { emoji } });
    }
  } else {
    await prisma.messageReaction.create({
      data: {
        messageId,
        emoji,
        ...(actor.type === "partner" ? { partnerId: actor.partner.id } : { userId: actor.user.id }),
      },
    });
  }

  const payload = await buildAndPublishReactionUpdate(conversation.id, messageId, viewerId);
  ok(res, payload);
});

messagingRouter.delete("/:id/messages/:messageId/reactions/", async (req, res) => {
  const { conversation, actor } = await loadConversation(req);
  const viewerId = actor.type === "user" ? actor.user.id : null;
  const messageId = messageIdOf(req.params.messageId);

  await prisma.messageReaction.deleteMany({
    where: actor.type === "partner" ? { messageId, partnerId: actor.partner.id } : { messageId, userId: actor.user.id },
  });

  const payload = await buildAndPublishReactionUpdate(conversation.id, messageId, viewerId);
  ok(res, payload);
});

// ── Read state ──────────────────────────────────────────────────────────────

messagingRouter.post("/:id/read/", async (req, res) => {
  const { conversation, actor } = await loadConversation(req);
  const { readerIdStr } = actorViewerIds(actor);
  const now = new Date();

  if (actor.type === "partner") {
    await prisma.partnerConversationReceipt.upsert({
      where: { conversationId_partnerId: { conversationId: conversation.id, partnerId: actor.partner.id } },
      create: { conversationId: conversation.id, partnerId: actor.partner.id, lastReadAt: now },
      update: { lastReadAt: now },
    });
    await prisma.message.updateMany({
      where: {
        conversationId: conversation.id,
        OR: [{ partnerId: null }, { partnerId: { not: actor.partner.id } }],
        createdAt: { lte: now },
        status: { not: "READ" },
      },
      data: { status: "READ" },
    });
  } else {
    await prisma.conversationReadReceipt.upsert({
      where: { conversationId_userId: { conversationId: conversation.id, userId: actor.user.id } },
      create: { conversationId: conversation.id, userId: actor.user.id, lastReadAt: now },
      update: { lastReadAt: now },
    });
    await prisma.message.updateMany({
      where: {
        conversationId: conversation.id,
        OR: [{ authorId: null }, { authorId: { not: actor.user.id } }],
        createdAt: { lte: now },
        status: { not: "READ" },
      },
      data: { status: "READ" },
    });
  }

  publish(conversation.id, "conversation_read", {
    conversation_id: String(conversation.id),
    conversation_hash_id: encodeHashId(conversation.id),
    reader_id: readerIdStr,
    timestamp: now.toISOString(),
  });
  ok(res, null, "Conversation marked as read");
});

messagingRouter.post("/:id/unread/", async (req, res) => {
  const { conversation, actor } = await loadConversation(req);

  if (actor.type === "partner") {
    await prisma.partnerConversationReceipt.deleteMany({
      where: { conversationId: conversation.id, partnerId: actor.partner.id },
    });
  } else {
    await prisma.conversationReadReceipt.deleteMany({
      where: { conversationId: conversation.id, userId: actor.user.id },
    });
  }
  ok(res, null, "Conversation marked as unread");
});

// ── Participants ────────────────────────────────────────────────────────────

messagingRouter.get("/:id/participants/", async (req, res) => {
  const { conversation, actor } = await loadConversation(req);
  const { viewerId } = actorViewerIds(actor);
  const [members, partnerMembers] = await Promise.all([
    prisma.conversationMember.findMany({
      where: { conversationId: conversation.id },
      include: { user: { select: userSelect } },
      orderBy: { joinedAt: "asc" },
    }),
    prisma.partnerConversationMember.findMany({
      where: { conversationId: conversation.id },
      include: { partner: { select: partnerSelect } },
      orderBy: { joinedAt: "asc" },
    }),
  ]);

  const { serializePartnerAsActor } = await import("../serializers/partner.js");
  list(res, [
    ...members.map((m) => serializeUser(m.user, { viewerId })),
    ...partnerMembers.map((p) => serializePartnerAsActor(p.partner)),
  ]);
});

messagingRouter.post("/:id/participants/add/", async (req, res) => {
  const { conversation, actor } = await loadConversation(req);
  if (conversation.type !== "GROUP") throw badRequest("Only group conversations have participants to manage.");
  if (!isCreator(conversation, actor)) throw forbidden("Only the conversation creator can add participants.");

  const { user_id: userId } = z.object({ user_id: z.number().int().positive() }).parse(req.body ?? {});

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, firstName: true, lastName: true, username: true } });
  if (!user) throw notFound("User not found.");

  const existing = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId: conversation.id, userId } },
  });
  if (existing) throw conflict("User is already a participant.");

  await prisma.conversationMember.create({ data: { conversationId: conversation.id, userId, role: "MEMBER" } });

  const senderName = actorDisplayName(actor);
  const addedName = `${user.firstName || ""} ${user.lastName || ""}`.trim() || user.username;
  void createSystemMessage(
    conversation.id,
    `${senderName} a ajouté ${addedName} au groupe`,
    actor.type === "partner" ? { type: "partner", id: actor.partner.id } : { type: "user", id: actor.user.id },
  );

  ok(res, null, `${user.firstName} ${user.lastName}`.trim() + " added to conversation");
});

messagingRouter.delete("/:id/participants/:userId/remove/", async (req, res) => {
  const { conversation, actor } = await loadConversation(req);
  if (conversation.type !== "GROUP") throw badRequest("Only group conversations have participants to manage.");
  if (!isCreator(conversation, actor)) throw forbidden("Only the conversation creator can remove participants.");

  const userId = Number(req.params.userId);
  if (userId === conversation.createdById) throw badRequest("Cannot remove the conversation creator.");

  const membership = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId: conversation.id, userId } },
  });
  if (!membership) throw badRequest("User is not a participant.");

  const targetUser = await prisma.user.findUnique({ where: { id: userId }, select: { firstName: true, lastName: true, username: true } });

  await prisma.conversationMember.delete({
    where: { conversationId_userId: { conversationId: conversation.id, userId } },
  });

  const senderName = actorDisplayName(actor);
  const removedName = targetUser ? `${targetUser.firstName || ""} ${targetUser.lastName || ""}`.trim() || targetUser.username : "Un membre";
  void createSystemMessage(
    conversation.id,
    `${senderName} a retiré ${removedName} du groupe`,
    actor.type === "partner" ? { type: "partner", id: actor.partner.id } : { type: "user", id: actor.user.id },
  );

  ok(res, null, "Participant removed from conversation");
});

messagingRouter.post("/:id/leave/", async (req, res) => {
  const { conversation, actor } = await loadConversation(req);

  if (actor.type === "partner") {
    await prisma.partnerConversationMember.deleteMany({
      where: { conversationId: conversation.id, partnerId: actor.partner.id },
    });
  } else {
    const me = actor.user;
    if (conversation.type === "GROUP" && conversation.createdById === me.id) {
      const replacement = conversation.participants.find((p) => p.userId !== me.id);
      if (replacement) {
        await prisma.conversation.update({
          where: { id: conversation.id },
          data: { createdById: replacement.userId },
        });
        await prisma.conversationMember.update({
          where: { conversationId_userId: { conversationId: conversation.id, userId: replacement.userId } },
          data: { role: "OWNER" },
        });
      }
    }
    await prisma.conversationMember.deleteMany({
      where: { conversationId: conversation.id, userId: me.id },
    });
  }

  const [remUsers, remPartners] = await Promise.all([
    prisma.conversationMember.count({ where: { conversationId: conversation.id } }),
    prisma.partnerConversationMember.count({ where: { conversationId: conversation.id } }),
  ]);
  const remaining = remUsers + remPartners;
  const threshold = conversation.type === "GROUP" ? 0 : 1;
  if (remaining <= threshold) {
    await prisma.conversation.delete({ where: { id: conversation.id } });
    ok(res, null, "Conversation deleted after leaving");
    return;
  }

  const senderName = actorDisplayName(actor);
  void createSystemMessage(
    conversation.id,
    `${senderName} a quitté le groupe`,
    actor.type === "partner" ? { type: "partner", id: actor.partner.id } : { type: "user", id: actor.user.id },
  );

  ok(res, null, "You left the conversation");
});

// ── Avatar ──────────────────────────────────────────────────────────────────

messagingRouter.post("/:id/avatar/", singleUpload("avatar", "conversationAvatar"), async (req, res) => {
  const { conversation, actor } = await loadConversation(req);
  const { viewerId, viewerPartnerId } = actorViewerIds(actor);
  if (conversation.type !== "GROUP") throw badRequest("Only group conversations have an avatar.");

  const senderRef = actor.type === "partner" ? ({ type: "partner", id: actor.partner.id } as const) : ({ type: "user", id: actor.user.id } as const);
  const senderName = actorDisplayName(actor);

  // The client sends `remove=true` as a form field rather than issuing a DELETE.
  if (String((req.body as Record<string, unknown>)?.remove ?? "").toLowerCase() === "true") {
    const updated = await prisma.conversation.update({
      where: { id: conversation.id },
      data: { avatarUrl: null },
      include: conversationInclude,
    });
    void createSystemMessage(conversation.id, `${senderName} a supprimé la photo du groupe`, senderRef);
    publish(conversation.id, "conversation_updated", {
      conversation: serializeConversation(updated, { viewerId, viewerPartnerId }),
    });
    ok(res, { avatar_url: null });
    return;
  }

  const file = req.file;
  if (!file) throw badRequest("No avatar file provided.", { avatar: ["This field is required."] });

  const stored = await storage.put({
    buffer: file.buffer,
    originalName: file.originalname,
    contentType: file.mimetype,
    prefix: "conversations/avatars",
  });

  const updated = await prisma.conversation.update({
    where: { id: conversation.id },
    data: { avatarUrl: stored.url },
    include: conversationInclude,
  });

  void createSystemMessage(conversation.id, `${senderName} a mis à jour la photo du groupe`, senderRef);
  publish(conversation.id, "conversation_updated", {
    conversation: serializeConversation(updated, { viewerId, viewerPartnerId }),
  });

  ok(res, { avatar_url: stored.url });
});

