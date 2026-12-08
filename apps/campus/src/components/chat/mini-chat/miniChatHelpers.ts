import type { Message } from "@/types";

export interface MiniChatProps {
  sphereId: string;
  sphereName: string;
  sphereMembers?: any[];
  isExpanded: boolean;
  onToggleExpanded: () => void;
  className?: string;
}

export const QUICK_REACTIONS = ["👍", "❤️", "😂", "🔥", "🎉", "👏"];

export function mapRawMessage(msg: any, currentUserId: string, fallbackSender = "Utilisateur"): Message {
  const author = msg?.author_info || msg?.author || {};
  const senderId = String(author?.id || msg?.author || "");
  const rawType = (msg.type || "").toLowerCase();
  let finalType: "text" | "image" | "audio" | "video" | "file" | "system" = "text";

  if (rawType === "audio" || (msg.media_type && msg.media_type.startsWith("audio/"))) {
    finalType = "audio";
  } else if (
    rawType === "video" ||
    (msg.media_type && msg.media_type.startsWith("video/")) ||
    /\.(mp4|webm|mov|mkv|avi)$/i.test(msg.file_name || "")
  ) {
    finalType = "video";
  } else if (
    rawType === "image" ||
    (msg.media_type && msg.media_type.startsWith("image/")) ||
    /\.(png|jpe?g|gif|webp|svg)$/i.test(msg.file_name || "")
  ) {
    finalType = "image";
  } else if (rawType === "file" || (msg.media_url && !rawType)) {
    finalType = "file";
  }

  const isSystem = Boolean(
    msg.content?.startsWith("📎 J'ai partagé") ||
      msg.content?.startsWith("👋") ||
      msg.content?.startsWith("[SYSTEM]") ||
      rawType === "system"
  );
  if (isSystem) {
    finalType = "system";
  }

  return {
    id: String(msg.id),
    type: finalType,
    status: msg.status || "sent",
    sender: author.name || author.full_name || author.username || fallbackSender,
    senderUsername: author.username || "",
    senderId,
    content: msg.content || "",
    timestamp: msg.created_at || msg.createdAt || null,
    isEdited: Boolean(msg.is_edited),
    isCurrentUser: senderId === String(currentUserId || ""),
    avatar: author.avatar || "/placeholder-avatar.jpg",
    canEdit: msg.can_edit ?? (senderId === String(currentUserId || "") && finalType === "text"),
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
    topicTag: msg.topic_tag ?? msg.topicTag ?? null,
    isPinned: Boolean(msg.is_pinned ?? msg.isPinned ?? false),
  };
}

export function getDateSeparatorLabel(
  timestamp?: string | null,
  opts?: { today?: string; yesterday?: string; locale?: string }
): string {
  const todayLabel = opts?.today ?? "Aujourd'hui";
  const yesterdayLabel = opts?.yesterday ?? "Hier";
  const locale = opts?.locale ?? "fr-FR";
  if (!timestamp) return todayLabel;
  const d = new Date(timestamp);
  if (isNaN(d.getTime())) return todayLabel;
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return todayLabel;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return yesterdayLabel;
  return d.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
}

export interface CachedSphereChat {
  conversationId: string;
  messages: Message[];
  cachedAt: number;
}

export const sphereChatCache = new Map<string, CachedSphereChat>();
