/**
 * Conversation and message serialisation — API_CONTRACT §2.
 */

import type {
  Conversation,
  ConversationMember,
  Message,
  MessageReaction,
  PartnerConversationMember,
  Prisma,
} from "@prisma/client";
import { serializeUser, userSelect, type SerializableUser } from "./user.js";
import { partnerSelect, serializePartnerAsActor, type SerializablePartner } from "./partner.js";
import { encodeHashId } from "../lib/hashids.js";

export const messageInclude = {
  author: { select: userSelect },
  partner: { select: partnerSelect },
  replyTo: {
    include: {
      author: { select: userSelect },
      partner: { select: partnerSelect },
    },
  },
  reactions: {
    include: {
      user: { select: userSelect },
      partner: { select: partnerSelect },
    },
  },
} satisfies Prisma.MessageInclude;

export type SerializableMessageReaction = MessageReaction & {
  user: SerializableUser | null;
  partner: SerializablePartner | null;
};

export type SerializableMessage = Message & {
  author: SerializableUser | null;
  partner: SerializablePartner | null;
  replyTo?: (Message & { author: SerializableUser | null; partner: SerializablePartner | null }) | null;
  reactions?: SerializableMessageReaction[];
};

export const conversationInclude = {
  participants: { include: { user: { select: userSelect } } },
  partnerParticipants: { include: { partner: { select: partnerSelect } } },
  createdBy: { select: userSelect },
  createdByPartner: { select: partnerSelect },
} satisfies Prisma.ConversationInclude;

export type SerializableConversation = Conversation & {
  participants: Array<ConversationMember & { user: SerializableUser }>;
  partnerParticipants?: Array<PartnerConversationMember & { partner: SerializablePartner }>;
  createdBy: SerializableUser | null;
  createdByPartner?: SerializablePartner | null;
};

/**
 * Serialize message reactions (from either students or Impact Partners) into
 * the API contract's `reactions` list and `reactions_summary` map.
 */
export function serializeMessageReactions(
  messageReactions: SerializableMessageReaction[] | undefined,
  viewerId: number | null,
): {
  reactions: Array<Record<string, unknown>>;
  reactionsSummary: Record<string, string[]>;
} {
  const reactionsSummary: Record<string, string[]> = {};
  const reactions: Array<Record<string, unknown>> = [];

  if (!messageReactions) {
    return { reactions, reactionsSummary };
  }

  for (const r of messageReactions) {
    const reactorKey = r.partnerId != null ? `partner:${r.partnerId}` : r.userId != null ? String(r.userId) : null;
    if (reactorKey) {
      if (!reactionsSummary[r.emoji]) {
        reactionsSummary[r.emoji] = [];
      }
      reactionsSummary[r.emoji].push(reactorKey);
    }

    reactions.push({
      id: r.id,
      emoji: r.emoji,
      user_id: r.partnerId != null ? `partner:${r.partnerId}` : r.userId,
      partner_id: r.partnerId,
      user: r.partner
        ? serializePartnerAsActor(r.partner)
        : r.user
          ? serializeUser(r.user, { viewerId })
          : null,
      created_at: r.createdAt.toISOString(),
    });
  }

  return { reactions, reactionsSummary };
}

export function serializeMessage(
  message: SerializableMessage,
  ctx: { viewerId: number | null; viewerPartnerId?: number | null; isReadByViewer?: boolean },
): Record<string, unknown> {
  const { reactions, reactionsSummary } = serializeMessageReactions(message.reactions, ctx.viewerId);

  const isDeleted = Boolean(message.isDeleted);
  const authorActor = message.partner
    ? serializePartnerAsActor(message.partner)
    : message.author
      ? serializeUser(message.author, { viewerId: ctx.viewerId })
      : null;

  const replyAuthorActor = message.replyTo
    ? message.replyTo.partner
      ? serializePartnerAsActor(message.replyTo.partner)
      : message.replyTo.author
        ? serializeUser(message.replyTo.author, { viewerId: ctx.viewerId })
        : null
    : null;

  return {
    id: message.id,
    hash_id: encodeHashId(message.id),
    type: (message.type || "TEXT").toLowerCase(),
    status: (message.status || "SENT").toLowerCase(),
    content: isDeleted ? "Ce message a été supprimé" : message.content,
    author: message.partner ? `partner:${message.partner.id}` : message.authorId,
    author_info: authorActor,
    partner_id: message.partnerId,
    conversation: message.conversationId,
    conversation_hash_id: encodeHashId(message.conversationId),
    media_url: isDeleted ? null : message.mediaUrl,
    media_type: isDeleted ? null : message.mediaType,
    file_name: isDeleted ? null : message.fileName,
    file_size: isDeleted ? null : message.fileSize,
    duration: isDeleted ? null : message.duration,
    reply_to_id: message.replyToId,
    reply_to: message.replyTo
      ? {
          id: message.replyTo.id,
          hash_id: encodeHashId(message.replyTo.id),
          content: message.replyTo.isDeleted ? "Ce message a été supprimé" : message.replyTo.content,
          type: (message.replyTo.type || "TEXT").toLowerCase(),
          author: message.replyTo.partner ? `partner:${message.replyTo.partner.id}` : message.replyTo.authorId,
          author_info: replyAuthorActor,
          created_at: message.replyTo.createdAt.toISOString(),
        }
      : null,
    is_deleted: isDeleted,
    deleted_at: message.deletedAt ? message.deletedAt.toISOString() : null,
    reactions,
    reactions_summary: reactionsSummary,
    // `is_read` is the coarse per-message flag the client renders; the precise
    // per-viewer answer is `is_read_by_user`.
    is_read: ctx.isReadByViewer ?? false,
    is_read_by_user: ctx.isReadByViewer ?? false,
    is_edited: message.isEdited ?? false,
    topic_tag: message.topicTag ?? null,
    is_pinned: message.isPinned ?? false,
    created_at: message.createdAt.toISOString(),
    updated_at: message.updatedAt.toISOString(),
  };
}

export interface ConversationViewerContext {
  viewerId: number | null;
  viewerPartnerId?: number | null;
  unreadCount?: number;
  lastMessage?: SerializableMessage | null;
}

export function serializeConversation(
  conversation: SerializableConversation,
  ctx: ConversationViewerContext,
): Record<string, unknown> {
  const hashId = encodeHashId(conversation.id);
  const partnerMembers = conversation.partnerParticipants ?? [];

  const userParticipantsInfo = conversation.participants.map((p) =>
    serializeUser(p.user, { viewerId: ctx.viewerId }),
  );
  const partnerParticipantsInfo = partnerMembers.map((p) => serializePartnerAsActor(p.partner));

  const userMembersList = conversation.participants.map((p) => ({
    user_id: p.userId,
    role: (p.role || "MEMBER").toLowerCase(),
    joined_at: p.joinedAt ? p.joinedAt.toISOString() : undefined,
    user: serializeUser(p.user, { viewerId: ctx.viewerId }),
  }));
  const partnerMembersList = partnerMembers.map((p) => ({
    user_id: `partner:${p.partnerId}`,
    partner_id: p.partnerId,
    is_partner: true,
    role: (p.role || "MEMBER").toLowerCase(),
    joined_at: p.joinedAt ? p.joinedAt.toISOString() : undefined,
    user: serializePartnerAsActor(p.partner),
  }));

  const createdByInfo = conversation.createdByPartner
    ? serializePartnerAsActor(conversation.createdByPartner)
    : conversation.createdBy
      ? serializeUser(conversation.createdBy, { viewerId: ctx.viewerId })
      : null;

  return {
    id: conversation.id,
    hash_id: hashId,
    hashId,
    type: conversation.type.toLowerCase(),
    name: conversation.name,
    avatar: conversation.avatarUrl,
    avatar_url: conversation.avatarUrl,
    participants: [
      ...conversation.participants.map((p) => p.userId),
      ...partnerMembers.map((p) => `partner:${p.partnerId}`),
    ],
    participants_info: [...userParticipantsInfo, ...partnerParticipantsInfo],
    members: [...userMembersList, ...partnerMembersList],
    created_by: conversation.createdByPartner
      ? `partner:${conversation.createdByPartner.id}`
      : conversation.createdById,
    created_by_info: createdByInfo,
    last_message: ctx.lastMessage
      ? serializeMessage(ctx.lastMessage, { viewerId: ctx.viewerId, viewerPartnerId: ctx.viewerPartnerId })
      : null,
    unread_count: ctx.unreadCount ?? 0,
    created_at: conversation.createdAt.toISOString(),
    updated_at: conversation.updatedAt.toISOString(),
  };
}

