import type { Conversation, Message, MessageType } from "@/types";

export function formatMessageDateSeparator(
  timestamp: string | null | undefined,
  t: (key: string) => string,
  lang: string
): string {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  if (isNaN(date.getTime())) return "";
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();
  if (isToday) return t("dates.today");

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();
  if (isYesterday) return t("dates.yesterday");

  return date.toLocaleDateString(lang === "en" ? "en-US" : "fr-FR", {
    day: "numeric",
    month: "long",
    year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
}

export function isDifferentDay(d1?: string | null, d2?: string | null): boolean {
  if (!d1 || !d2) return true;
  const date1 = new Date(d1);
  const date2 = new Date(d2);
  if (isNaN(date1.getTime()) || isNaN(date2.getTime())) return true;
  return (
    date1.getDate() !== date2.getDate() ||
    date1.getMonth() !== date2.getMonth() ||
    date1.getFullYear() !== date2.getFullYear()
  );
}

export function unwrapApiData(payload: any) {
  if (payload?.success !== undefined && payload?.data !== undefined) {
    return payload.data;
  }
  return payload;
}

export function mapConversation(rawConv: any, currentUserId?: string): Conversation {
  const conv = unwrapApiData(rawConv) || {};
  const isGroup = (conv.type || conv.conversation_type) === "group";
  const participants = conv.participants_info || conv.participants || [];
  const otherParticipant =
    participants.find((participant: any) => String(participant.id) !== String(currentUserId)) ||
    participants[0];
  const otherParticipantName =
    otherParticipant?.full_name || otherParticipant?.name || otherParticipant?.username;
  const lastMessage = conv.last_message?.content || conv.lastMessage?.content || "";
  const lastMessageAt =
    conv.last_message?.created_at ||
    conv.lastMessage?.createdAt ||
    conv.updated_at ||
    conv.updatedAt ||
    conv.last_message_at ||
    conv.lastMessageAt ||
    null;

  return {
    id: String(conv.hash_id || conv.id),
    hash_id: conv.hash_id ? String(conv.hash_id) : undefined,
    numericId: conv.id ? Number(conv.id) : undefined,
    type: conv.type || conv.conversation_type || "private",
    participants,
    lastMessage,
    lastMessageAt,
    name: isGroup
      ? conv.name || `Groupe (${participants.length} membres)`
      : otherParticipantName || conv.name || (participants.length > 0 ? "Utilisateur" : "Conversation"),
    avatar: isGroup
      ? conv.avatar_url || conv.avatar || null
      : otherParticipant?.avatar || "/placeholder-avatar.jpg",
    unread: Number(conv.unread_count || conv.unreadCount || 0),
    isOnline: false,
    createdBy: String(conv.created_by || conv.createdBy || ""),
  };
}

export function mapMessage(rawMsg: any, currentUserId?: string): Message {
  const msg = unwrapApiData(rawMsg) || {};
  const author = msg.author_info || msg.author || {};
  const senderId = String(author.id || msg.author || "");

  const rawType = String(msg.type || "").toLowerCase();
  const isSysPattern =
    rawType === "system" ||
    (!msg.media_url &&
      /a (mis à jour la photo du groupe|supprimé la photo du groupe|renommé le groupe|ajouté .* au groupe|retiré .* du groupe|quitté le groupe)/i.test(
        msg.content || ""
      ));

  let finalType: MessageType = "text";
  if (isSysPattern) {
    finalType = "system";
  } else if (msg.duration || rawType === "audio" || msg.media_type?.startsWith("audio/")) {
    finalType = "audio";
  } else if (msg.media_type?.startsWith("video/") || rawType === "video") {
    finalType = "video";
  } else if (msg.media_type?.startsWith("image/") || rawType === "image") {
    finalType = "image";
  } else if (rawType === "file") {
    finalType = "file";
  }

  return {
    id: String(msg.id),
    type: finalType,
    status: msg.status || "sent",
    sender: author.name || author.username || "Utilisateur",
    senderUsername: author.username || "",
    senderId,
    content: msg.content || "",
    timestamp: msg.created_at || msg.createdAt || null,
    isEdited: Boolean(msg.is_edited),
    isCurrentUser: senderId === String(currentUserId || ""),
    avatar: author.avatar || "/placeholder-avatar.jpg",
    canEdit: msg.can_edit ?? senderId === String(currentUserId || ""),
    canDelete: msg.can_delete ?? senderId === String(currentUserId || ""),
    mediaUrl: msg.media_url || null,
    mediaType: msg.media_type || null,
    fileName: msg.file_name || null,
    fileSize: msg.file_size || null,
    duration: msg.duration || null,
    replyToId: msg.reply_to_id ? String(msg.reply_to_id) : null,
    replyTo: msg.reply_to
      ? {
          id: String(msg.reply_to.id),
          content: msg.reply_to.content || "",
          type: msg.reply_to.type || "text",
          author: msg.reply_to.author,
          author_info: msg.reply_to.author_info,
          created_at: msg.reply_to.created_at,
        }
      : null,
    isDeleted: Boolean(msg.is_deleted),
    deletedAt: msg.deleted_at || null,
    reactions: msg.reactions || [],
    reactionsSummary: msg.reactions_summary || {},
  };
}
