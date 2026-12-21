import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { z } from "zod";
import {
  deleteMessage,
  markConversationRead,
  sendMessage,
  toggleMessageReaction,
  updateMessage,
} from "@/services/api";
import { storeMediaInCache } from "@/lib/mediaCache";
import { refreshCounts } from "@/hooks/useUnreadCounts";
import type { Conversation, Message } from "@/types";
import { mapMessage, unwrapApiData } from "./messageMappers";

interface UseMessageCrudOptions {
  conversationId: string | undefined;
  activeConvIdRef: MutableRefObject<string | undefined>;
  currentUser: { id?: string | number | null; name?: string | null; username?: string | null; avatar?: string | null } | null | undefined;
  queryClient: QueryClient;
  t: (key: string, options?: any) => string;
  toast: (props: any) => any;
  newMessage: string;
  isSending: boolean;
  replyingTo: Message | null;
  editingMessageId: string | null;
  editingContent: string;
  scrollToBottom: (behavior?: ScrollBehavior) => void;
  resetTypingIndicator: () => void;
  setNewMessage: Dispatch<SetStateAction<string>>;
  setReplyingTo: Dispatch<SetStateAction<Message | null>>;
  setMessages: Dispatch<SetStateAction<Message[]>>;
  setConversations: Dispatch<SetStateAction<Conversation[]>>;
  setIsSending: Dispatch<SetStateAction<boolean>>;
  setEditingMessageId: Dispatch<SetStateAction<string | null>>;
  setEditingContent: Dispatch<SetStateAction<string>>;
  setDeletingMessageIds: Dispatch<SetStateAction<Set<string>>>;
  setReactions: Dispatch<SetStateAction<Record<string, Record<string, string[]>>>>;
  setShowEmojiFor: Dispatch<SetStateAction<string | null>>;
}

export function useMessageCrud({
  conversationId,
  activeConvIdRef,
  currentUser,
  queryClient,
  t,
  toast,
  newMessage,
  isSending,
  replyingTo,
  editingMessageId,
  editingContent,
  scrollToBottom,
  resetTypingIndicator,
  setNewMessage,
  setReplyingTo,
  setMessages,
  setConversations,
  setIsSending,
  setEditingMessageId,
  setEditingContent,
  setDeletingMessageIds,
  setReactions,
  setShowEmojiFor,
}: UseMessageCrudOptions) {
  const messageSchema = z.object({
    content: z
      .string()
      .trim()
      .min(1, { message: t("validation.tooShort") })
      .max(1000, { message: t("validation.tooLong") }),
  });

  const handleSendMessage = async (file?: File, duration?: number) => {
    if (!conversationId) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: "Veuillez sélectionner une conversation",
      });
      return;
    }

    if (isSending || (!newMessage.trim() && !file)) return;

    if (!file) {
      const validation = messageSchema.safeParse({ content: newMessage });
      if (!validation.success) {
        toast({
          variant: "destructive",
          title: t("validation.invalid", { defaultValue: "Message invalide" }),
          description: validation.error.errors[0].message,
        });
        return;
      }
    }

    const content = newMessage.trim();
    const reply_to_id = replyingTo?.id;
    const currentReplyingTo = replyingTo;

    setNewMessage("");
    setReplyingTo(null);
    resetTypingIndicator();

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const isImg = Boolean(file && file.type.startsWith("image/"));
    const isAud = Boolean(file && file.type.startsWith("audio/"));
    const isVid = Boolean(
      file && (file.type.startsWith("video/") || /\.(mp4|webm|mov|mkv|avi|ogv)$/i.test(file.name))
    );
    const localMediaUrl = file ? URL.createObjectURL(file) : null;

    const optimisticMsg: Message = {
      id: tempId,
      type: isImg ? "image" : isAud ? "audio" : isVid ? "video" : file ? "file" : "text",
      status: "sending",
      sender: currentUser?.name || currentUser?.username || "Moi",
      senderUsername: currentUser?.username || "",
      senderId: String(currentUser?.id || ""),
      content,
      timestamp: new Date().toISOString(),
      isEdited: false,
      isCurrentUser: true,
      avatar: (currentUser as any)?.avatar || "/placeholder-avatar.jpg",
      canEdit: false,
      canDelete: false,
      mediaUrl: localMediaUrl,
      mediaType: isImg ? "image" : isAud ? "audio" : isVid ? "video" : file ? "file" : null,
      fileName: file?.name || null,
      fileSize: file?.size || null,
      duration: duration || null,
      replyToId: reply_to_id || null,
      replyTo: currentReplyingTo
        ? {
            id: currentReplyingTo.id,
            content: currentReplyingTo.content,
            type: currentReplyingTo.type,
            author: currentReplyingTo.senderId,
            author_info: {
              id: currentReplyingTo.senderId,
              name: currentReplyingTo.sender,
              username: currentReplyingTo.senderUsername,
              avatar: currentReplyingTo.avatar,
            },
            created_at: currentReplyingTo.timestamp ?? undefined,
          }
        : null,
      isDeleted: false,
      deletedAt: null,
      reactions: [],
      reactionsSummary: {},
    };

    setMessages((prev) => [...prev, optimisticMsg]);
    setTimeout(() => scrollToBottom("smooth"), 50);

    const targetConversationId = conversationId;
    setIsSending(true);
    try {
      const result = await sendMessage(targetConversationId, {
        content: content || undefined,
        file,
        reply_to_id,
        duration,
      });
      const rawMsg = unwrapApiData(result);
      const serverMsg = mapMessage(rawMsg, String(currentUser?.id || ""));

      if (file && serverMsg.mediaUrl) {
        void storeMediaInCache(serverMsg.mediaUrl, file, localMediaUrl || undefined);
      }
      const finalMsg = {
        ...serverMsg,
        mediaUrl: localMediaUrl || serverMsg.mediaUrl,
      };

      setMessages((prev) => {
        if (activeConvIdRef.current !== targetConversationId) return prev;
        const alreadyHasServerMsg = prev.some((item) => String(item.id) === String(serverMsg.id));
        if (alreadyHasServerMsg) {
          return prev.filter((item) => item.id !== tempId);
        }
        return prev.map((item) => (item.id === tempId ? finalMsg : item));
      });
      queryClient.setQueryData(["messages", "conversation", targetConversationId], (old: any) => {
        const list = unwrapApiData(old) || [];
        if (!Array.isArray(list)) return [rawMsg];
        const filtered = list.filter((m: any) => String(m.id) !== tempId);
        if (filtered.some((m: any) => String(m.id) === String(serverMsg.id))) return filtered;
        return [...filtered, rawMsg];
      });
      void queryClient.invalidateQueries({
        queryKey: ["messages", "conversation", targetConversationId],
        exact: true,
      });
      void queryClient.invalidateQueries({
        queryKey: ["messages", "conversations"],
      });
      setConversations((prev) =>
        prev.map((conversation) =>
          conversation.id === targetConversationId
            ? {
                ...conversation,
                lastMessage:
                  serverMsg.content ||
                  (file
                    ? isImg
                      ? t("item.photo")
                      : isAud
                      ? t("item.voiceMessage")
                      : isVid
                      ? t("item.video")
                      : t("item.document")
                    : ""),
                lastMessageAt: serverMsg.timestamp,
              }
            : conversation
        )
      );
    } catch (e: any) {
      setMessages((prev) => {
        if (activeConvIdRef.current !== targetConversationId) return prev;
        return prev.map((item) => (item.id === tempId ? { ...item, status: "failed" } : item));
      });
      toast({
        variant: "destructive",
        title: t("toasts.sendFailed"),
        description: e?.message || t("toasts.sendFailedDesc"),
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleMarkAsRead = (targetConversationId: string) => {
    void markConversationRead(targetConversationId)
      .then(() => {
        void queryClient.invalidateQueries({ queryKey: ["messages", "conversations"] });
        refreshCounts();
      })
      .catch((): void => {});
    setConversations((prev) =>
      prev.map((conversation) =>
        conversation.id === targetConversationId ? { ...conversation, unread: 0 } : conversation
      )
    );
  };

  const handleStartEdit = (message: any) => {
    setEditingMessageId(message.id);
    setEditingContent(message.content);
  };

  const handleSaveEdit = async () => {
    if (!conversationId || !editingMessageId) return;
    const validation = messageSchema.safeParse({ content: editingContent });
    if (!validation.success) return;
    try {
      const updated = await updateMessage(conversationId, editingMessageId, editingContent);
      const mapped = mapMessage(updated, String(currentUser?.id || ""));
      setMessages((prev) =>
        prev.map((item: any) => (item.id === mapped.id ? { ...item, ...mapped } : item))
      );
      void queryClient.invalidateQueries({
        queryKey: ["messages", "conversation", conversationId],
        exact: true,
      });
      void queryClient.invalidateQueries({
        queryKey: ["messages", "conversations"],
      });
      setEditingMessageId(null);
      setEditingContent("");
    } catch (e: any) {
      toast({
        variant: "destructive",
        title: t("toasts.error"),
        description: e?.message || t("toasts.editMessageFailed"),
      });
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!conversationId) return;
    const targetConvId = conversationId;
    setDeletingMessageIds((prev) => new Set(prev).add(messageId));
    try {
      await deleteMessage(targetConvId, messageId);
      setMessages((prev) => prev.filter((item: any) => item.id !== messageId));
      queryClient.setQueryData(["messages", "conversation", targetConvId], (old: any) => {
        const list = unwrapApiData(old) || [];
        if (!Array.isArray(list)) return [];
        return list.filter((m: any) => String(m.id) !== String(messageId));
      });
      void queryClient.invalidateQueries({
        queryKey: ["messages", "conversation", targetConvId],
        exact: true,
      });
      void queryClient.invalidateQueries({
        queryKey: ["messages", "conversations"],
      });
      toast({
        title: t("toasts.messageDeleted"),
      });
    } catch (e: any) {
      toast({
        variant: "destructive",
        title: t("toasts.error"),
        description: e?.message || t("toasts.deleteMessageFailed"),
      });
    } finally {
      setDeletingMessageIds((prev) => {
        const next = new Set(prev);
        next.delete(messageId);
        return next;
      });
    }
  };

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    setReactions((prev) => {
      const msgR = { ...(prev[messageId] || {}) };
      const uid = String(currentUser?.id || "me");
      const alreadyHadThisOne = (prev[messageId]?.[emoji] || []).includes(uid);
      Object.keys(msgR).forEach((e) => {
        msgR[e] = (msgR[e] || []).filter((u) => u !== uid);
        if (msgR[e].length === 0) delete msgR[e];
      });
      if (!alreadyHadThisOne) msgR[emoji] = [...(msgR[emoji] || []), uid];
      return { ...prev, [messageId]: msgR };
    });

    if (conversationId) {
      try {
        await toggleMessageReaction(conversationId, messageId, emoji);
      } catch (err: any) {
        console.error("Failed to toggle reaction on server:", err);
      }
    }
  };

  const handleSelectEmoji = (messageId: string, emoji: string) => {
    void handleToggleReaction(messageId, emoji);
    setShowEmojiFor(null);
  };

  return {
    handleSendMessage,
    handleMarkAsRead,
    handleStartEdit,
    handleSaveEdit,
    handleDeleteMessage,
    handleToggleReaction,
    handleSelectEmoji,
  };
}
