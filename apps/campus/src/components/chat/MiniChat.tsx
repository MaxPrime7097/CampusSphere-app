import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  createWsTicket,
  deleteMessage,
  getConversationMessages,
  getSphereConversation,
  sendMessage,
  toggleMessageReaction,
  togglePinMessage,
  updateMessage,
  uploadSphereFile,
} from "@/services/api";
import { Spinner as Loader2, UploadSimple, PushPin as Pin, Hash } from "@phosphor-icons/react";
import { MediaLightbox } from "./MediaLightbox";
import { storeMediaInCache } from "@/lib/mediaCache";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import type { Message } from "@/types";
import {
  mapRawMessage,
  sphereChatCache,
  type MiniChatProps,
} from "./mini-chat/miniChatHelpers";
import { useMiniChatAudio } from "./mini-chat/useMiniChatAudio";
import { MiniChatHeader } from "./mini-chat/MiniChatHeader";
import { MiniChatMessageList } from "./mini-chat/MiniChatMessageList";
import { MiniChatComposer } from "./mini-chat/MiniChatComposer";

export function MiniChat({
  sphereId,
  sphereName,
  sphereMembers = [],
  isExpanded,
  onToggleExpanded,
  className = "",
}: MiniChatProps) {
  const { t } = useTranslation("messages");
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();

  // Refs
  const pollingRef = useRef<number | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const isInitialLoadRef = useRef(true);
  const prevMessagesLengthRef = useRef<number>(0);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const sphereResourceInputRef = useRef<HTMLInputElement | null>(null);

  // Initialize from cache immediately for 0ms transition without blank screens or spinners!
  const cachedData = sphereChatCache.get(sphereId);
  const [conversationId, setConversationId] = useState<string | null>(
    () => cachedData?.conversationId || null
  );
  const [messages, setMessages] = useState<Message[]>(() => cachedData?.messages || []);
  const [inputContent, setInputContent] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [activeTopicFilter, setActiveTopicFilter] = useState<string>("all");
  const [composerTopicTag, setComposerTopicTag] = useState<string | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(() => !cachedData);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [transportMode, setTransportMode] = useState<"ws" | "polling" | "idle">("idle");
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearchBar, setShowSearchBar] = useState(false);

  // Interactions state
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isEmojiPickerOpen, setIsEmojiPickerOpen] = useState(false);
  const [selectedEmojiCategory, setSelectedEmojiCategory] = useState(0);
  const [lightboxMedia, setLightboxMedia] = useState<{
    url: string;
    type?: string;
    fileName?: string;
  } | null>(null);

  const { isRecording, recordSeconds, startRecording, cancelRecording, stopAndSendRecording } =
    useMiniChatAudio({
      onSendAudio: (file, duration) => handleSend("", file, duration),
      onPermissionError: () =>
        toast({
          title: t("miniChat.micUnavailable"),
          description: t("miniChat.micPermissionDesc"),
          variant: "destructive",
        }),
    });

  // Members role lookup
  const membersMap = useMemo(() => {
    const map = new Map<string, any>();
    for (const m of sphereMembers) {
      if (m.userId) map.set(String(m.userId), m);
      if (m.user_info?.id) map.set(String(m.user_info.id), m);
      if (m.id) map.set(String(m.id), m);
      if (m.username) map.set(String(m.username).toLowerCase(), m);
    }
    return map;
  }, [sphereMembers]);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`;
    }
  }, [inputContent]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // Fetch messages helper
  const fetchMessages = useCallback(async (convId: string, myId: string) => {
    try {
      const data = await getConversationMessages(convId);
      const list = Array.isArray(data) ? data : (data as any)?.results || [];
      const mapped = list.map((m: any) => mapRawMessage(m, myId, t("miniChat.fallbackUser")));
      setMessages((prev) => {
        const messageMap = new Map<string, Message>();
        for (const m of mapped) {
          messageMap.set(m.id, m);
        }
        for (const m of prev) {
          if (m.status === "sending" && !messageMap.has(m.id)) {
            messageMap.set(m.id, m);
          }
        }
        const sorted = Array.from(messageMap.values()).sort((a, b) => {
          const tA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
          const tB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
          return tA - tB;
        });

        // Deep identity check: if unchanged, preserve previous reference to avoid re-rendering and scroll flicker!
        if (prev.length === sorted.length) {
          const isIdentical = prev.every((oldMsg, idx) => {
            const newMsg = sorted[idx];
            return (
              oldMsg.id === newMsg.id &&
              oldMsg.content === newMsg.content &&
              oldMsg.status === newMsg.status &&
              oldMsg.isEdited === newMsg.isEdited &&
              JSON.stringify(oldMsg.reactionsSummary || {}) ===
                JSON.stringify(newMsg.reactionsSummary || {})
            );
          });
          if (isIdentical) {
            return prev;
          }
        }

        // Update persistent cache
        sphereChatCache.set(sphereId, {
          conversationId: convId,
          messages: sorted,
          cachedAt: Date.now(),
        });

        return sorted;
      });
    } catch {
      /* ignore */
    }
  }, [sphereId, t]);

  const stopRealtime = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.onopen = null;
      socketRef.current.onclose = null;
      socketRef.current.onerror = null;
      socketRef.current.onmessage = null;
      socketRef.current.close();
      socketRef.current = null;
    }
    if (pollingRef.current) {
      window.clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
    setTransportMode("idle");
  }, []);

  const startPolling = useCallback((convId: string, myId: string) => {
    if (pollingRef.current) return;
    pollingRef.current = window.setInterval(() => {
      void fetchMessages(convId, myId).catch((): void => {});
    }, 5000);
    setTransportMode("polling");
  }, [fetchMessages]);

  const connectWS = useCallback(async (convId: string, myId: string, isMounted: () => boolean) => {
    stopRealtime();
    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    const apiUrl = (import.meta.env.VITE_API_URL as string | undefined) || "";
    const host =
      (import.meta.env.VITE_API_WS_HOST as string | undefined) ||
      (apiUrl ? apiUrl.replace(/^https?:\/\//, "").replace(/\/$/, "") : window.location.host);

    let ticket: string | null = null;
    try {
      ticket = await createWsTicket();
    } catch {
      if (isMounted()) startPolling(convId, myId);
      return;
    }
    if (!isMounted()) return;

    const ws = new WebSocket(
      `${proto}://${host}/ws/conversations/${convId}/?ticket=${encodeURIComponent(ticket)}`
    );
    socketRef.current = ws;

    ws.onopen = () => {
      if (pollingRef.current) {
        window.clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
      setTransportMode("ws");
    };

    ws.onmessage = (e) => {
      try {
        const payload = JSON.parse(e.data);
        const eventType = payload?.type;
        const data = payload?.payload || {};

        if (eventType === "message_created") {
          const rawMsg = data.message;
          const next = mapRawMessage(rawMsg, myId, t("miniChat.fallbackUser"));
          setMessages((prev) => {
            if (prev.some((x) => x.id === next.id)) return prev;
            let updatedList: Message[];
            if (next.isCurrentUser) {
              const pendingIdx = prev.findIndex(
                (item) =>
                  item.status === "sending" &&
                  item.isCurrentUser &&
                  (item.content === next.content || (item.mediaType && item.mediaType === next.mediaType))
              );
              if (pendingIdx !== -1) {
                const nextList = [...prev];
                nextList[pendingIdx] = next;
                updatedList = nextList;
              } else {
                updatedList = [...prev, next];
              }
            } else {
              updatedList = [...prev, next];
            }

            sphereChatCache.set(sphereId, {
              conversationId: convId,
              messages: updatedList,
              cachedAt: Date.now(),
            });
            return updatedList;
          });
          if (typeof rawMsg?.content === "string" && /https?:\/\//i.test(rawMsg.content)) {
            void queryClient.invalidateQueries({ queryKey: ["sphere-links", sphereId] });
            void queryClient.invalidateQueries({ queryKey: ["sphere-overview", sphereId] });
          }
        } else if (eventType === "message_updated") {
          const next = mapRawMessage(data.message, myId, t("miniChat.fallbackUser"));
          setMessages((prev) => {
            const updated = prev.map((item) => (item.id === next.id ? { ...item, ...next } : item));
            sphereChatCache.set(sphereId, {
              conversationId: convId,
              messages: updated,
              cachedAt: Date.now(),
            });
            return updated;
          });
        } else if (eventType === "message_deleted") {
          const deletedId = String(data?.message_id || "");
          setMessages((prev) => {
            let updated: Message[];
            if (data?.message) {
              const next = mapRawMessage(data.message, myId, t("miniChat.fallbackUser"));
              updated = prev.map((item) => (item.id === deletedId ? { ...item, ...next } : item));
            } else {
              updated = prev.filter((item) => item.id !== deletedId);
            }
            sphereChatCache.set(sphereId, {
              conversationId: convId,
              messages: updated,
              cachedAt: Date.now(),
            });
            return updated;
          });
        } else if (eventType === "message_reaction_updated") {
          const messageId = String(data?.message_id || "");
          const summary = data?.reactions_summary || {};
          if (messageId) {
            setMessages((prev) => {
              const updated = prev.map((item) =>
                item.id === messageId ? { ...item, reactionsSummary: summary } : item
              );
              sphereChatCache.set(sphereId, {
                conversationId: convId,
                messages: updated,
                cachedAt: Date.now(),
              });
              return updated;
            });
          }
        }
      } catch {
        /* ignore */
      }
    };

    ws.onerror = () => startPolling(convId, myId);
    ws.onclose = () => startPolling(convId, myId);
  }, [sphereId, startPolling, stopRealtime, t]);

  // Bootstrap conversation from dedicated endpoint
  useEffect(() => {
    let mounted = true;
    const bootstrap = async () => {
      if (!sphereChatCache.has(sphereId)) {
        setIsBootstrapping(true);
      }
      setLoadError(null);
      try {
        const myId = String(currentUser?.id || "");
        const conv = await getSphereConversation(sphereId);
        if (!mounted) return;

        if (conv?.id || conv?.hash_id) {
          const convId = String(conv.hash_id || conv.id);
          setConversationId(convId);
          await fetchMessages(convId, myId);
          if (!mounted) return;
          void connectWS(convId, myId, () => mounted);
        } else {
          throw new Error(t("miniChat.conversationUnavailable"));
        }
      } catch (err: any) {
        if (mounted && !sphereChatCache.has(sphereId)) {
          setLoadError(err?.message || t("miniChat.loadRoomError"));
        }
      } finally {
        if (mounted) setIsBootstrapping(false);
      }
    };

    void bootstrap();
    return () => {
      mounted = false;
      stopRealtime();
    };
  }, [sphereId, currentUser?.id, retryNonce, fetchMessages, connectWS, stopRealtime, t]);

  // Scroll detection & Smooth scroll
  const handleScroll = () => {
    if (!scrollContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 120;
    setShowScrollBottom(!isNearBottom);
  };

  const scrollToBottom = (behavior: ScrollBehavior = "smooth") => {
    bottomRef.current?.scrollIntoView({ behavior });
  };

  // Only auto-scroll when a brand-new message has actually been added or on initial mount
  useEffect(() => {
    if (isInitialLoadRef.current) {
      if (messages.length > 0) {
        bottomRef.current?.scrollIntoView({ behavior: "auto" });
        isInitialLoadRef.current = false;
        prevMessagesLengthRef.current = messages.length;
      }
      return;
    }

    if (messages.length > prevMessagesLengthRef.current) {
      prevMessagesLengthRef.current = messages.length;
      if (!showScrollBottom) {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
      }
    } else {
      prevMessagesLengthRef.current = messages.length;
    }
  }, [messages.length, showScrollBottom]);

  // Prevent background scroll when chat is expanded
  useEffect(() => {
    if (isExpanded) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [isExpanded]);

  // Escape key handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (editingMessageId) {
          setEditingMessageId(null);
          setEditingText("");
        } else if (replyingTo) {
          setReplyingTo(null);
        } else if (isExpanded) {
          onToggleExpanded();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isExpanded, onToggleExpanded, editingMessageId, replyingTo]);

  // File selection handling
  const handleFilePicked = (file?: File | null) => {
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);

    if (file.size > 50 * 1024 * 1024) {
      toast({
        title: t("miniChat.fileTooLarge"),
        description: t("miniChat.fileTooLargeDesc"),
        variant: "destructive",
      });
      return;
    }

    setAttachedFile(file);
    if (file.type.startsWith("image/") || file.type.startsWith("video/")) {
      setPreviewUrl(URL.createObjectURL(file));
    } else {
      setPreviewUrl(null);
    }
  };

  const removeAttachment = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setAttachedFile(null);
    setPreviewUrl(null);
  };

  const handleFileDrop = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    handleFilePicked(fileList[0]);
  };

  // Upload as sphere resource & announce
  const handleUploadSphereResource = async (file: File) => {
    if (!conversationId) return;
    setIsUploadingFile(true);
    try {
      await uploadSphereFile(sphereId, file, file.name);
      toast({
        title: t("miniChat.resourceAdded"),
        description: t("miniChat.resourceAddedDesc", { name: file.name }),
      });
      const announcement = t("miniChat.resourceAnnouncement", { name: file.name });
      await handleSend(announcement, file);
    } catch (err: any) {
      toast({
        title: t("miniChat.uploadError"),
        description: err?.message || t("miniChat.uploadErrorDesc"),
        variant: "destructive",
      });
    } finally {
      setIsUploadingFile(false);
    }
  };

  // Sending Messages (Text, Audio, Video, Photo, File) with optimistic zero-latency caching
  const handleSend = async (contentToSend?: string, fileToSend?: File, duration?: number) => {
    if (!conversationId) return;

    const content = (contentToSend !== undefined ? contentToSend : inputContent).trim();
    const file = fileToSend || attachedFile || undefined;

    if (!content && !file) return;
    if (isSending) return;

    setInputContent("");
    removeAttachment();

    const currentReplyingTo = replyingTo;
    setReplyingTo(null);

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const isImg = Boolean(file && file.type.startsWith("image/"));
    const isAud = Boolean(file && file.type.startsWith("audio/"));
    const isVid = Boolean(
      file && (file.type.startsWith("video/") || /\.(mp4|webm|mov|mkv|avi)$/i.test(file.name))
    );
    const localMediaUrl = file ? URL.createObjectURL(file) : null;

    const optimisticMsg: Message = {
      id: tempId,
      type: isImg ? "image" : isAud ? "audio" : isVid ? "video" : file ? "file" : "text",
      status: "sending",
      sender: currentUser?.name || currentUser?.username || t("miniChat.me"),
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
      replyToId: currentReplyingTo?.id || null,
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
            created_at: currentReplyingTo.timestamp || undefined,
          }
        : null,
      isDeleted: false,
      deletedAt: null,
      reactions: [],
      reactionsSummary: {},
    };

    setMessages((prev) => [...prev, optimisticMsg]);
    setTimeout(() => scrollToBottom("smooth"), 50);

    setIsSending(true);
    try {
      const res = await sendMessage(conversationId, {
        content: content || undefined,
        file,
        reply_to_id: currentReplyingTo?.id,
        duration,
        topic_tag: composerTopicTag,
      });
      setComposerTopicTag(null);

      const serverMsg = mapRawMessage(res, String(currentUser?.id || ""), t("miniChat.fallbackUser"));

      if (Array.isArray(res?.captured_links) && res.captured_links.length > 0) {
        void queryClient.invalidateQueries({ queryKey: ["sphere-links", sphereId] });
        void queryClient.invalidateQueries({ queryKey: ["sphere-overview", sphereId] });
        const count = res.captured_links.length;
        const firstTitle = res.captured_links[0]?.title || "Lien";
        toast({
          title: count === 1 ? "Lien enregistré dans Fichiers › Liens" : `${count} liens enregistrés dans Fichiers › Liens`,
          description: count === 1 ? `« ${firstTitle} » a été ajouté automatiquement à la boîte à ressources.` : undefined,
        });
      }

      if (file && serverMsg.mediaUrl) {
        void storeMediaInCache(serverMsg.mediaUrl, file, localMediaUrl || undefined);
      }

      const finalMsg = {
        ...serverMsg,
        mediaUrl: localMediaUrl || serverMsg.mediaUrl,
      };

      setMessages((prev) => {
        const alreadyExists = prev.some((m) => String(m.id) === String(serverMsg.id));
        if (alreadyExists) {
          return prev.filter((m) => m.id !== tempId);
        }
        return prev.map((m) => (m.id === tempId ? finalMsg : m));
      });
    } catch (err: any) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setInputContent(content);
      toast({
        title: t("miniChat.sendError"),
        description: err?.message || t("miniChat.sendErrorDesc"),
        variant: "destructive",
      });
    } finally {
      setIsSending(false);
    }
  };

  // Edit message (Within 15 minutes limit)
  const handleStartEdit = (msg: Message) => {
    setEditingMessageId(msg.id);
    setEditingText(msg.content);
  };

  const handleSaveEdit = async () => {
    if (!conversationId || !editingMessageId || !editingText.trim()) return;
    const targetId = editingMessageId;
    const nextContent = editingText.trim();
    setEditingMessageId(null);
    setEditingText("");

    setMessages((prev) =>
      prev.map((m) => (m.id === targetId ? { ...m, content: nextContent, isEdited: true } : m))
    );

    try {
      await updateMessage(conversationId, targetId, nextContent);
    } catch (err: any) {
      toast({
        title: t("miniChat.editError"),
        description: err?.message || t("miniChat.editErrorDesc"),
        variant: "destructive",
      });
      void fetchMessages(conversationId, String(currentUser?.id || ""));
    }
  };

  // Delete message
  const handleDeleteMessage = async (msgId: string) => {
    if (!conversationId) return;

    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId ? { ...m, isDeleted: true, content: t("miniChat.deletedPlaceholder") } : m
      )
    );

    try {
      await deleteMessage(conversationId, msgId);
      toast({ title: t("miniChat.messageDeleted") });
    } catch (err: any) {
      toast({
        title: t("miniChat.error"),
        description: err?.message || t("miniChat.deleteErrorDesc"),
        variant: "destructive",
      });
      void fetchMessages(conversationId, String(currentUser?.id || ""));
    }
  };

  // Toggle Reaction
  const handleToggleReaction = async (messageId: string, emoji: string) => {
    if (!conversationId || !currentUser?.id) return;
    const myId = String(currentUser.id);

    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId) return m;
        const currentSummary = { ...(m.reactionsSummary || {}) };
        const userList = currentSummary[emoji] ? [...currentSummary[emoji]] : [];
        const hasReacted = userList.includes(myId);

        if (hasReacted) {
          const nextUsers = userList.filter((uid) => uid !== myId);
          if (nextUsers.length === 0) {
            delete currentSummary[emoji];
          } else {
            currentSummary[emoji] = nextUsers;
          }
        } else {
          currentSummary[emoji] = [...userList, myId];
        }
        return { ...m, reactionsSummary: currentSummary };
      })
    );

    try {
      await toggleMessageReaction(conversationId, messageId, emoji);
    } catch {
      /* ignore */
    }
  };

  const handleTogglePin = async (msg: Message) => {
    if (!conversationId) return;
    const nextPinned = !msg.isPinned;
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, isPinned: nextPinned } : m))
    );
    try {
      await togglePinMessage(conversationId, msg.id, nextPinned);
      toast({ title: nextPinned ? "Message épinglé" : "Message désépinglé" });
    } catch {
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, isPinned: msg.isPinned } : m))
      );
    }
  };

  const pinnedMessages = useMemo(
    () => messages.filter((m) => m.isPinned && !m.isDeleted),
    [messages]
  );

  // Filter messages by topic / pinned / search
  const filteredMessages = useMemo(() => {
    return messages.filter((m) => {
      if (activeTopicFilter === "pinned" && !m.isPinned) return false;
      if (
        activeTopicFilter !== "all" &&
        activeTopicFilter !== "pinned" &&
        (m.topicTag || "").toLowerCase() !== activeTopicFilter
      ) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        m.content.toLowerCase().includes(q) ||
        m.sender.toLowerCase().includes(q) ||
        (m.fileName && m.fileName.toLowerCase().includes(q))
      );
    });
  }, [messages, searchQuery, activeTopicFilter]);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingOver(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDraggingOver(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingOver(false);
        void handleFileDrop(e.dataTransfer.files);
      }}
      className={`bg-card shadow-xs flex flex-col transition-all duration-200 overflow-hidden ${
        isExpanded
          ? "fixed inset-0 z-50 w-screen h-screen bg-background border-none rounded-none m-0 p-0"
          : "border rounded-2xl h-[620px] md:h-[700px] w-full relative"
      } ${className}`}
    >
      {/* Hidden File Pickers */}
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={(e) => handleFilePicked(e.target.files?.[0])}
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => handleFilePicked(e.target.files?.[0])}
      />
      <input
        ref={sphereResourceInputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleUploadSphereResource(file);
        }}
      />

      {/* Drag Over Overlay */}
      {isDraggingOver && (
        <div className="absolute inset-0 z-50 bg-background/90 backdrop-blur-xs flex flex-col items-center justify-center p-6 border-2 border-dashed border-primary rounded-2xl pointer-events-none transition-all">
          <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center text-primary mb-3 animate-bounce">
            <UploadSimple className="h-8 w-8" />
          </div>
          <p className="text-base font-bold text-foreground">{t("miniChat.dropFileTitle")}</p>
          <p className="text-xs text-muted-foreground mt-1 text-center max-w-xs">
            {t("miniChat.dropFileDesc")}
          </p>
        </div>
      )}

      {/* Uploading Resource Banner */}
      {isUploadingFile && (
        <div className="px-4 py-2 bg-primary/10 border-b border-primary/20 flex items-center justify-center gap-2 text-xs text-primary font-medium flex-shrink-0 animate-pulse">
          <Loader2 className="h-4 w-4 animate-spin shrink-0" />
          <span>{t("miniChat.sharingResource")}</span>
        </div>
      )}

      <MiniChatHeader
        sphereName={sphereName}
        transportMode={transportMode}
        memberCount={sphereMembers.length}
        showSearchBar={showSearchBar}
        searchQuery={searchQuery}
        isExpanded={isExpanded}
        onToggleSearchBar={() => setShowSearchBar((v) => !v)}
        onSearchQueryChange={setSearchQuery}
        onToggleExpanded={onToggleExpanded}
      />

      {/* Lightweight topic filter pills + pinned messages strip */}
      <div className="px-3 py-1.5 border-b border-border/50 bg-muted/15 flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-shrink-0">
        {[
          { id: "all", label: "Tous" },
          { id: "pinned", label: `Épinglés (${pinnedMessages.length})` },
          { id: "decision", label: "#Décision" },
          { id: "recherche", label: "#Recherche" },
          { id: "design", label: "#Design" },
          { id: "dev", label: "#Dev" },
          { id: "soutenance", label: "#Soutenance" },
        ].map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={() => setActiveTopicFilter(chip.id)}
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors border ${
              activeTopicFilter === chip.id
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background text-muted-foreground border-border/60 hover:text-foreground"
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {pinnedMessages.length > 0 && activeTopicFilter !== "pinned" && (
        <button
          type="button"
          onClick={() => setActiveTopicFilter("pinned")}
          className="px-3 py-1.5 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200 hover:bg-amber-500/15 transition-colors flex-shrink-0 text-left"
        >
          <span className="flex items-center gap-1.5 truncate">
            <Pin className="h-3.5 w-3.5 shrink-0 text-amber-600" weight="fill" />
            <strong className="shrink-0">Épinglé :</strong>
            <span className="truncate">{pinnedMessages[pinnedMessages.length - 1].content}</span>
          </span>
          <span className="text-[10px] font-semibold shrink-0 underline">
            Voir ({pinnedMessages.length})
          </span>
        </button>
      )}

      <MiniChatMessageList
        scrollContainerRef={scrollContainerRef}
        bottomRef={bottomRef}
        isExpanded={isExpanded}
        isBootstrapping={isBootstrapping}
        loadError={loadError}
        onRetry={() => setRetryNonce((n) => n + 1)}
        sphereName={sphereName}
        filteredMessages={filteredMessages}
        membersMap={membersMap}
        currentUserId={String(currentUser?.id || "")}
        editingMessageId={editingMessageId}
        editingText={editingText}
        showScrollBottom={showScrollBottom}
        onScroll={handleScroll}
        onScrollToBottom={scrollToBottom}
        onSendQuickReaction={(emoji) => void handleSend(emoji)}
        onStartEdit={handleStartEdit}
        onChangeEditingText={setEditingText}
        onSaveEdit={() => void handleSaveEdit()}
        onCancelEdit={() => setEditingMessageId(null)}
        onDeleteMessage={(msgId) => void handleDeleteMessage(msgId)}
        onReply={setReplyingTo}
        onToggleReaction={(messageId, emoji) => void handleToggleReaction(messageId, emoji)}
        onTogglePin={(msg) => void handleTogglePin(msg)}
        onOpenLightbox={setLightboxMedia}
        onCopyText={(content) => {
          void navigator.clipboard.writeText(content);
          toast({ title: t("miniChat.copiedToClipboard") });
        }}
      />

      {!isBootstrapping && !loadError && (
        <>
          <div className="px-3 pt-1.5 pb-0.5 bg-background border-t border-border/40 flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-shrink-0">
            <span className="text-[10px] text-muted-foreground flex items-center gap-0.5 shrink-0">
              <Hash className="h-3 w-3" /> Sujet :
            </span>
            {["decision", "recherche", "design", "dev", "soutenance"].map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setComposerTopicTag((prev) => (prev === tag ? null : tag))}
                className={`px-2 py-0.5 rounded-full text-[10px] capitalize border transition-colors ${
                  composerTopicTag === tag
                    ? "bg-primary/10 text-primary border-primary/40 font-semibold"
                    : "bg-muted/40 text-muted-foreground border-transparent hover:border-border"
                }`}
              >
                #{tag}
              </button>
            ))}
          </div>
          <MiniChatComposer
          sphereName={sphereName}
          textareaRef={textareaRef}
          fileInputRef={fileInputRef}
          imageInputRef={imageInputRef}
          sphereResourceInputRef={sphereResourceInputRef}
          replyingTo={replyingTo}
          attachedFile={attachedFile}
          previewUrl={previewUrl}
          isRecording={isRecording}
          recordSeconds={recordSeconds}
          inputContent={inputContent}
          isSending={isSending}
          isExpanded={isExpanded}
          isEmojiPickerOpen={isEmojiPickerOpen}
          selectedEmojiCategory={selectedEmojiCategory}
          onCancelReply={() => setReplyingTo(null)}
          onRemoveAttachment={removeAttachment}
          onCancelRecording={cancelRecording}
          onStopAndSendRecording={stopAndSendRecording}
          onStartRecording={() => void startRecording()}
          onChangeInputContent={setInputContent}
          onSend={() => void handleSend()}
          onEmojiPickerOpenChange={setIsEmojiPickerOpen}
          onSelectEmojiCategory={setSelectedEmojiCategory}
        />
        </>
      )}

      <MediaLightbox
        isOpen={Boolean(lightboxMedia)}
        onClose={() => setLightboxMedia(null)}
        mediaUrl={lightboxMedia?.url || ""}
        mediaType={lightboxMedia?.type}
        fileName={lightboxMedia?.fileName}
      />
    </div>
  );
}
