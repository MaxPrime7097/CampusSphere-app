import { Fragment, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  getConversationMessages,
  getUserConnections,
  getUserConversations,
  markConversationRead,
  searchUsers,
} from "@/services/api";
import { useTranslation } from "react-i18next";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useAccountCapabilities } from "@/hooks/useAccountCapabilities";
import { isPartnerUser } from "@/config/accountCapabilities";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CaretDown as ChevronDown } from "@phosphor-icons/react";
import type { Conversation, ConversationParticipant, Message } from "@/types";
import { parseSlugId } from "@/lib/hashids";
import {
  ChatDetailsSidebar,
  ChatEmptyState,
  ChatHeader,
  ChatMessageInput,
  ChatMessageItem,
  ConversationList,
  ConversationParticipantsDialog,
  MediaLightbox,
  NewConversationDialog,
  RenameGroupDialog,
} from "@/components/chat";
import {
  formatMessageDateSeparator,
  isDifferentDay,
  mapConversation,
  mapMessage,
  unwrapApiData,
} from "./messages/messageMappers";
import { useMessagesRealtime } from "./messages/useMessagesRealtime";
import { useMessageCrud } from "./messages/useMessageCrud";
import { useConversationActions } from "./messages/useConversationActions";

export function Messages() {
  const { t, i18n } = useTranslation("messages");
  const navigate = useNavigate();
  const { conversationId } = useParams<{ conversationId: string }>();
  const { toast } = useToast();
  const { user: currentUser } = useAuth();
  const capabilities = useAccountCapabilities();
  const queryClient = useQueryClient();

  // Match a conversation by id, hash_id, or numeric id — handles all URL forms
  const isMatchingConv = (conv: Conversation, id: string | undefined): boolean => {
    if (!id) return false;
    if (conv.id === id) return true;
    if (conv.hash_id && conv.hash_id === id) return true;
    const numId = parseSlugId(id);
    if (numId !== null) {
      if (conv.numericId === numId) return true;
      if (parseSlugId(conv.id) === numId) return true;
    }
    return false;
  };

  const [newMessage, setNewMessage] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [messages, setMessages] = useState<Message[]>(() => {
    if (!conversationId) return [];
    const cached = queryClient.getQueryData<any>(["messages", "conversation", conversationId]);
    const rawList = unwrapApiData(cached);
    if (Array.isArray(rawList) && rawList.length > 0) {
      return rawList.map((m: any) => mapMessage(m, String(currentUser?.id || "")));
    }
    return [];
  });
  const [isSending, setIsSending] = useState(false);
  const [showNewConversationModal, setShowNewConversationModal] = useState(false);
  const [showCreateGroupConversationModal, setShowCreateGroupConversationModal] = useState(false);
  const [connectionSearch, setConnectionSearch] = useState("");
  const [isCreatingPrivate, setIsCreatingPrivate] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState("");
  const [transportMode, setTransportMode] = useState<"ws" | "polling" | "idle">("idle");
  const [reactions, setReactions] = useState<Record<string, Record<string, string[]>>>({});
  const [showEmojiFor, setShowEmojiFor] = useState<string | null>(null);
  const [typingUsers, setTypingUsers] = useState<
    Record<string, { username: string; expiresAt: number }>
  >({});
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [showDetailsSidebar, setShowDetailsSidebar] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [lightboxMedia, setLightboxMedia] = useState<{
    url: string;
    type?: string;
    fileName?: string;
  } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const activeConvIdRef = useRef<string | undefined>(conversationId);
  activeConvIdRef.current = conversationId;

  // Seed conversations immediately from TanStack Query cache for 0ms render
  const [conversations, setConversations] = useState<Conversation[]>(() => {
    const cached = queryClient.getQueryData<any>([
      "messages",
      "conversations",
      currentUser?.id || "anon",
    ]);
    const rawList = unwrapApiData(cached);
    if (Array.isArray(rawList) && rawList.length > 0) {
      return rawList.map((c: any) => mapConversation(c, String(currentUser?.id || "")));
    }
    return [];
  });
  const [connections, setConnections] = useState<any[]>(() => {
    const cached = queryClient.getQueryData<any>([
      "messages",
      "connections",
      currentUser?.id || "anon",
    ]);
    const rawList = unwrapApiData(cached);
    if (Array.isArray(rawList) && rawList.length > 0) {
      return rawList
        .map((conn: any) => {
          const isRequester = String(conn.requester) === String(currentUser?.id);
          const counterpart = isRequester ? conn.recipient_info : conn.requester_info;
          const counterpartId = isRequester ? conn.recipient : conn.requester;
          return {
            id: String(counterpart?.id || counterpartId),
            name:
              counterpart?.full_name || counterpart?.name || counterpart?.username || "Utilisateur",
            username: counterpart?.username || "",
            avatar: counterpart?.avatar || "/placeholder-avatar.jpg",
          };
        })
        .filter((contact: any) => contact.id);
    }
    return [];
  });
  const [globalUsers, setGlobalUsers] = useState<any[]>([]);
  const [loadingGlobalUsers, setLoadingGlobalUsers] = useState(false);
  const [loadingConnections, setLoadingConnections] = useState(false);
  const [participantsDialogOpen, setParticipantsDialogOpen] = useState(false);
  const [participants, setParticipants] = useState<ConversationParticipant[]>([]);
  const [loadingParticipants, setLoadingParticipants] = useState(false);
  const [pendingParticipantId, setPendingParticipantId] = useState<string | null>(null);
  const [isUpdatingConversation, setIsUpdatingConversation] = useState(false);
  const [renameDialogOpen, setRenameDialogOpen] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const [deletingMessageIds, setDeletingMessageIds] = useState<Set<string>>(new Set());

  const conversationsQuery = useQuery({
    queryKey: ["messages", "conversations", currentUser?.id || "anon"],
    queryFn: () => getUserConversations(),
    enabled: Boolean(currentUser?.id),
    staleTime: 0,
    gcTime: 10 * 60 * 1000,
    placeholderData: (prev) => prev,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });

  const loadingConversations = conversationsQuery.isLoading && conversations.length === 0;

  const connectionsQuery = useQuery({
    queryKey: ["messages", "connections", currentUser?.id || "anon"],
    queryFn: () => getUserConnections(String(currentUser?.id || "")),
    enabled: Boolean(currentUser?.id) && capabilities.modules.connections,
    staleTime: 60 * 1000,
    gcTime: 5 * 60 * 1000,
    placeholderData: (prev) => prev,
    refetchOnMount: true,
    refetchOnWindowFocus: false,
  });

  const normalizedConnectionSearch = connectionSearch.trim().toLowerCase();
  const globalUsersQuery = useQuery({
    queryKey: ["messages", "global-users", currentUser?.id || "anon", normalizedConnectionSearch],
    queryFn: () => searchUsers(connectionSearch.trim()),
    enabled: normalizedConnectionSearch.length >= 2,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  const conversationMessagesQuery = useQuery({
    queryKey: ["messages", "conversation", conversationId || "none"],
    queryFn: () => getConversationMessages(String(conversationId || "")),
    enabled: Boolean(conversationId),
    staleTime: 0,
    gcTime: 5 * 60 * 1000,
    placeholderData: (prev) => prev,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });

  const scrollToBottom = (behavior: ScrollBehavior = "smooth") => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior,
      });
    } else if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior });
    }
    setShowScrollBottom(false);
  };

  const selectedConv =
    conversations.find((c) => isMatchingConv(c, conversationId)) ??
    conversations.find(
      (c) =>
        c.type === "private" &&
        (c.participants || []).some((p: any) => String(p.id) === String(conversationId))
    );

  const selectedParticipants = selectedConv?.participants || [];
  const isGroupCreator =
    selectedConv?.type === "group" &&
    String(selectedConv?.createdBy || "") === String(currentUser?.id || "");

  const typingList = Object.values(typingUsers).map((u) => u.username);
  let typingLabel = "";
  if (typingList.length === 1) {
    typingLabel = t("typingOne", { name: typingList[0] });
  } else if (typingList.length === 2) {
    typingLabel = t("typingTwo", { name1: typingList[0], name2: typingList[1] });
  } else if (typingList.length > 2) {
    typingLabel = t("typingMany");
  }

  const selectedOnlineIds = ((selectedConv as any)?.onlineUserIds as string[]) || [];
  const onlineCount =
    selectedConv?.type === "group"
      ? selectedConv.participants.filter(
          (p) => String(p.id) !== String(currentUser?.id) && selectedOnlineIds.includes(String(p.id))
        ).length
      : undefined;

  const { resetTypingIndicator, handleMessageInputChange } = useMessagesRealtime({
    conversationId,
    activeConvIdRef,
    currentUser,
    queryClient,
    setNewMessage,
    setMessages,
    setConversations,
    setReactions,
    setTypingUsers,
    setTransportMode,
  });

  const {
    handleSendMessage,
    handleMarkAsRead,
    handleStartEdit,
    handleSaveEdit,
    handleDeleteMessage,
    handleToggleReaction,
    handleSelectEmoji,
  } = useMessageCrud({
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
  });

  const {
    handleCreatePrivateConversation,
    openParticipantsDialog,
    handleRenameConfirm,
    handleAddMember,
    handleRemoveMember,
    handleMarkUnread,
    handleLeaveSelectedConversation,
    handleDeleteSelectedConversation,
    handleAvatarUpload,
    handleRemoveAvatar,
  } = useConversationActions({
    conversationId,
    selectedConv,
    conversations,
    participants,
    renameValue,
    currentUserId: currentUser?.id,
    queryClient,
    navigate,
    t,
    toast,
    handleMarkAsRead,
    setConversations,
    setIsCreatingPrivate,
    setShowNewConversationModal,
    setConnectionSearch,
    setParticipantsDialogOpen,
    setLoadingParticipants,
    setParticipants,
    setIsUpdatingConversation,
    setRenameDialogOpen,
    setPendingParticipantId,
  });

  const handleReply = (message: Message) => {
    setReplyingTo(message);
  };

  const handleCancelReply = () => {
    setReplyingTo(null);
  };

  const handleScrollToMessage = (messageId: string) => {
    const el = document.getElementById(`message-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("bg-primary/20");
      setTimeout(() => el.classList.remove("bg-primary/20"), 1500);
    }
  };

  const handlePrefetchConversation = (targetConvId: string) => {
    if (!targetConvId) return;
    queryClient.prefetchQuery({
      queryKey: ["messages", "conversation", targetConvId],
      queryFn: () => getConversationMessages(targetConvId),
      staleTime: 0,
    });
  };

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 120;
    setShowScrollBottom(!isNearBottom);
  };

  const handleProfileNavigation = (username?: string, displayName?: string) => {
    if (!username) {
      toast({
        title: t("toasts.profileUnavailable"),
        description: t("toasts.profileUnavailableDesc", {
          name: displayName || t("detailsSidebar.user"),
        }),
        variant: "destructive",
      });
      return;
    }
    const candidatePool: Array<{
      id?: string | number;
      username?: string;
      slug?: string;
      isPartner?: boolean;
      is_partner?: boolean;
      role?: string;
    }> = [
      ...(selectedConv?.participants || []),
      ...participants,
    ];
    const matched = candidatePool.find(
      (p) => p?.username === username || p?.slug === username
    );
    const isPartner = Boolean(
      isPartnerUser(matched) ||
        String(matched?.id || "").startsWith("partner:")
    );
    navigate(isPartner ? `/partners/${matched?.slug || username}` : `/profile/${username}`);
  };

  // Instantly handle conversation switch so previous conversation messages NEVER linger!
  useEffect(() => {
    activeConvIdRef.current = conversationId;
    setTypingUsers({});
    setReplyingTo(null);
    if (!conversationId) {
      setMessages([]);
      return;
    }
    void markConversationRead(conversationId).catch((): void => {});
    setConversations((prev) =>
      prev.map((c) => (c.id === conversationId ? { ...c, unread: 0 } : c))
    );
    const cached = queryClient.getQueryData<any>(["messages", "conversation", conversationId]);
    const rawList = unwrapApiData(cached);
    if (Array.isArray(rawList) && rawList.length > 0) {
      setMessages(rawList.map((m: any) => mapMessage(m, String(currentUser?.id || ""))));
    } else {
      setMessages([]);
    }
  }, [conversationId, queryClient, currentUser?.id]);

  useEffect(() => {
    if (conversationsQuery.data) {
      const raw = unwrapApiData(conversationsQuery.data);
      if (Array.isArray(raw)) {
        setConversations(
          raw.map((conv: any) => mapConversation(conv, String(currentUser?.id || "")))
        );
      }
      return;
    }
    if (conversationsQuery.error) {
      toast({
        title: "Erreur",
        description:
          (conversationsQuery.error as any)?.message || "Impossible de charger les conversations",
        variant: "destructive",
      });
    }
  }, [conversationsQuery.data, conversationsQuery.error, currentUser?.id, toast]);

  useEffect(() => {
    if (connectionsQuery.data) {
      const mapped = (connectionsQuery.data || []).map((conn: any) => {
        const isRequester = String(conn.requester) === String(currentUser?.id);
        const counterpart = isRequester ? conn.recipient_info : conn.requester_info;
        const counterpartId = isRequester ? conn.recipient : conn.requester;
        return {
          id: String(counterpart?.id || counterpartId),
          name:
            counterpart?.full_name || counterpart?.name || counterpart?.username || "Utilisateur",
          username: counterpart?.username || "",
          avatar: counterpart?.avatar || "/placeholder-avatar.jpg",
        };
      });
      setConnections(mapped.filter((contact: any) => contact.id));
      setLoadingConnections(false);
      return;
    }
    if (connectionsQuery.isLoading) {
      setLoadingConnections(true);
      return;
    }
    if (connectionsQuery.error) {
      setConnections([]);
      setLoadingConnections(false);
    }
  }, [connectionsQuery.data, connectionsQuery.error, connectionsQuery.isLoading, currentUser?.id]);

  useEffect(() => {
    if (normalizedConnectionSearch.length < 2) {
      setGlobalUsers([]);
      setLoadingGlobalUsers(false);
      return;
    }
    setLoadingGlobalUsers(globalUsersQuery.isLoading);
    if (globalUsersQuery.data) {
      const mapped = (globalUsersQuery.data || [])
        .map((u: any) => ({
          id: String(u.id),
          name: u.full_name || u.username || "Utilisateur",
          username: u.username || "",
          avatar: u.avatar || "/placeholder-avatar.jpg",
        }))
        .filter((u: any) => String(u.id) !== String(currentUser?.id));
      setGlobalUsers(mapped);
      return;
    }
    if (globalUsersQuery.error) {
      setGlobalUsers([]);
    }
  }, [
    connectionSearch,
    currentUser?.id,
    globalUsersQuery.data,
    globalUsersQuery.error,
    globalUsersQuery.isLoading,
    normalizedConnectionSearch,
  ]);

  useEffect(() => {
    if (messages.length > 0) {
      const timer = setTimeout(() => scrollToBottom("smooth"), 100);
      return () => clearTimeout(timer);
    }
  }, [messages.length, conversationId]);

  useEffect(() => {
    if (!conversationId) {
      setMessages([]);
      return;
    }
    if (conversationId !== activeConvIdRef.current) {
      return;
    }

    if (conversationMessagesQuery.data) {
      const rawData = unwrapApiData(conversationMessagesQuery.data) || [];
      const mapped = (Array.isArray(rawData) ? rawData : []).map((msg: any) =>
        mapMessage(msg, String(currentUser?.id || ""))
      );
      setMessages((prev) => {
        if (conversationId !== activeConvIdRef.current) return prev;
        const messageMap = new Map<string, Message>();
        for (const m of mapped) {
          messageMap.set(m.id, m);
        }
        for (const m of prev) {
          if (m.status === "sending" && !messageMap.has(m.id)) {
            messageMap.set(m.id, m);
          }
        }
        return Array.from(messageMap.values()).sort((a, b) => {
          const tA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
          const tB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
          return tA - tB;
        });
      });

      const initialReactions: Record<string, Record<string, string[]>> = {};
      for (const m of mapped) {
        if (m.reactionsSummary && Object.keys(m.reactionsSummary).length > 0) {
          initialReactions[m.id] = m.reactionsSummary;
        }
      }
      setReactions((prev) => ({ ...initialReactions, ...prev }));
      return;
    }

    if (conversationMessagesQuery.error) {
      toast({
        title: "Erreur",
        description: "Impossible de charger les messages",
        variant: "destructive",
      });
    }
  }, [conversationId, conversationMessagesQuery.data, conversationMessagesQuery.error, currentUser?.id, toast]);

  // Canonicalize URL: redirect numeric or unknown form to hash_id
  useEffect(() => {
    if (
      conversationId &&
      selectedConv?.hash_id &&
      conversationId !== selectedConv.hash_id &&
      (/^\d+$/.test(conversationId) || conversationId !== selectedConv.id)
    ) {
      navigate(`/messages/${selectedConv.hash_id}`, { replace: true });
    }
  }, [conversationId, selectedConv, navigate]);

  return (
    <div
      className={`w-full bg-gradient-to-br from-background to-accent/20 overflow-hidden ${
        conversationId && window.innerWidth < 768 ? "app-height-fix-no-nav" : "app-height-fix"
      }`}
    >
      <div className="flex h-full w-full mx-0 overflow-hidden relative">
        <ConversationList
          conversations={conversations}
          selectedConversationId={conversationId}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          loading={loadingConversations}
          onSelectConversation={(id) => {
            navigate(`/messages/${id}`);
            handleMarkAsRead(id);
          }}
          onPrefetchConversation={handlePrefetchConversation}
          onOpenNewPrivate={() => setShowNewConversationModal(true)}
          showCreateGroupModal={showCreateGroupConversationModal}
          onSetShowCreateGroupModal={setShowCreateGroupConversationModal}
          onGroupCreated={(groupData) => {
            const newConversation = mapConversation(groupData, String(currentUser?.id || ""));
            setConversations((prev) => [
              newConversation,
              ...prev.filter((item) => item.id !== newConversation.id),
            ]);
            void queryClient.invalidateQueries({ queryKey: ["messages", "conversations"] });
            toast({
              title: t("toasts.groupCreatedTitle"),
              description: t("toasts.groupCreatedDesc", { name: newConversation.name }),
              duration: 2000,
            });
            navigate(`/messages/${newConversation.id}`);
          }}
        />

        {/* Chat Area */}
        {conversationId && selectedConv ? (
          <div className="flex-1 flex min-w-0 h-full relative overflow-hidden">
            <div className="flex-1 flex flex-col min-w-0 h-full relative bg-slate-50/50 dark:bg-zinc-950/60">
              <ChatHeader
                conversation={selectedConv}
                currentUserId={currentUser?.id != null ? String(currentUser.id) : undefined}
                transportMode={transportMode}
                isUpdatingConversation={isUpdatingConversation}
                typingText={typingLabel}
                onlineCount={onlineCount}
                isDetailsOpen={showDetailsSidebar}
                onToggleDetails={() => setShowDetailsSidebar((prev) => !prev)}
                onBack={() => navigate("/messages")}
                onOpenParticipants={openParticipantsDialog}
                onRenameGroup={() => {
                  setRenameValue(selectedConv.name || "");
                  setRenameDialogOpen(true);
                }}
                onMarkUnread={handleMarkUnread}
                onLeaveConversation={handleLeaveSelectedConversation}
                onDeleteConversation={handleDeleteSelectedConversation}
                onAvatarUpload={handleAvatarUpload}
                onRemoveAvatar={handleRemoveAvatar}
                onNavigateProfile={handleProfileNavigation}
              />

              {/* Messages Scroll Area */}
              <div
                ref={scrollRef}
                onScroll={handleScroll}
                className="flex-1 overflow-y-auto p-2 sm:p-4 scrollbar-thin scroll-smooth relative"
              >
                <div className="min-h-full flex flex-col justify-end space-y-2">
                  {messages.map((message, index) => {
                    const prevMessage = index > 0 ? messages[index - 1] : undefined;
                    const showDateSeparator =
                      index === 0 || isDifferentDay(prevMessage?.timestamp, message.timestamp);
                    const isModerator = Boolean(
                      selectedConv.type === "group" &&
                        String(selectedConv.createdBy || "") === String(currentUser?.id || "")
                    );

                    const isSystemMessage =
                      message.type === "system" ||
                      Boolean(
                        !message.mediaUrl &&
                          /a (mis à jour la photo du groupe|supprimé la photo du groupe|renommé le groupe|ajouté .* au groupe|retiré .* du groupe|quitté le groupe)/i.test(
                            message.content || ""
                          )
                      );

                    if (isSystemMessage) {
                      return (
                        <Fragment key={message.id}>
                          {showDateSeparator && (
                            <div className="flex justify-center my-3.5 select-none">
                              <span className="bg-slate-200/80 dark:bg-zinc-800/80 backdrop-blur-md text-[11px] font-semibold text-slate-600 dark:text-slate-300 px-3.5 py-1 rounded-full shadow-xs">
                                {formatMessageDateSeparator(message.timestamp, t, i18n.language)}
                              </span>
                            </div>
                          )}
                          <div className="flex justify-center my-2 select-none">
                            <span className="bg-slate-200/70 dark:bg-zinc-800/70 border border-slate-300/40 dark:border-zinc-700/40 text-[11px] font-medium text-slate-600 dark:text-slate-300 px-3.5 py-1 rounded-full shadow-xs text-center max-w-md">
                              {message.content}
                            </span>
                          </div>
                        </Fragment>
                      );
                    }

                    return (
                      <Fragment key={message.id}>
                        {showDateSeparator && (
                          <div className="flex justify-center my-3.5 select-none">
                            <span className="bg-slate-200/80 dark:bg-zinc-800/80 backdrop-blur-md text-[11px] font-semibold text-slate-600 dark:text-slate-300 px-3.5 py-1 rounded-full shadow-xs">
                              {formatMessageDateSeparator(message.timestamp, t, i18n.language)}
                            </span>
                          </div>
                        )}
                        <ChatMessageItem
                          message={message}
                          isCurrentUser={message.isCurrentUser}
                          isModerator={isModerator}
                          isGroup={selectedConv.type === "group"}
                          isDeleting={deletingMessageIds.has(message.id)}
                          isEditing={editingMessageId === message.id}
                          editingContent={editingContent}
                          onStartEdit={handleStartEdit}
                          onChangeEditContent={setEditingContent}
                          onSaveEdit={handleSaveEdit}
                          onCancelEdit={() => setEditingMessageId(null)}
                          onDelete={handleDeleteMessage}
                          onReply={handleReply}
                          onScrollToMessage={handleScrollToMessage}
                          messageReactions={reactions[message.id]}
                          onToggleReaction={handleToggleReaction}
                          showEmojiPicker={showEmojiFor === message.id}
                          onToggleEmojiPicker={(msgId) =>
                            setShowEmojiFor((prev) => (prev === msgId ? null : msgId))
                          }
                          onSelectEmoji={handleSelectEmoji}
                          onNavigateProfile={handleProfileNavigation}
                          onOpenMedia={(url, type, name) =>
                            setLightboxMedia({ url, type, fileName: name })
                          }
                        />
                      </Fragment>
                    );
                  })}
                  {typingLabel && (
                    <div className="flex items-center gap-2 py-1 px-2 animate-in fade-in slide-in-from-bottom-2 duration-200">
                      <div className="flex items-center gap-1.5 bg-muted/80 backdrop-blur-sm rounded-2xl px-3.5 py-2 shadow-sm border border-border/40">
                        <span className="w-2 h-2 bg-primary/70 rounded-full animate-bounce [animation-delay:-0.3s]" />
                        <span className="w-2 h-2 bg-primary/70 rounded-full animate-bounce [animation-delay:-0.15s]" />
                        <span className="w-2 h-2 bg-primary/70 rounded-full animate-bounce" />
                        <span className="ml-1 text-xs text-muted-foreground font-medium">
                          {typingLabel}
                        </span>
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>
              </div>

              {/* Floating Scroll-to-bottom button (Telegram style) */}
              {showScrollBottom && (
                <button
                  type="button"
                  onClick={() => scrollToBottom("smooth")}
                  className="absolute right-6 bottom-24 w-10 h-10 rounded-full bg-card/95 backdrop-blur-md shadow-md border border-border/60 flex items-center justify-center text-muted-foreground hover:text-foreground transition-all duration-200 hover:scale-105 active:scale-95 z-20"
                  title={t("scrollBottom")}
                  aria-label={t("scrollBottom")}
                >
                  <ChevronDown className="h-5 w-5" />
                </button>
              )}

              <ChatMessageInput
                value={newMessage}
                onChange={handleMessageInputChange}
                onSend={handleSendMessage}
                isSending={isSending}
                placeholder={t("input.placeholder")}
                replyingTo={replyingTo}
                onCancelReply={handleCancelReply}
              />
            </div>

            {/* Right Details Community / Channel Info Panel */}
            <ChatDetailsSidebar
              conversation={selectedConv}
              currentUserId={currentUser?.id != null ? String(currentUser.id) : undefined}
              messages={messages}
              participants={participants.length > 0 ? participants : selectedConv.participants || []}
              isOpen={showDetailsSidebar}
              isLoading={conversationMessagesQuery.isLoading}
              onClose={() => setShowDetailsSidebar(false)}
              onlineCount={onlineCount}
              onOpenParticipants={openParticipantsDialog}
              onRenameGroup={() => {
                setRenameValue(selectedConv.name || "");
                setRenameDialogOpen(true);
              }}
              onLeaveConversation={handleLeaveSelectedConversation}
              onDeleteConversation={handleDeleteSelectedConversation}
              onAvatarUpload={handleAvatarUpload}
              onNavigateProfile={handleProfileNavigation}
              onOpenMedia={(url, type, name) =>
                setLightboxMedia({ url, type, fileName: name })
              }
            />
          </div>
        ) : (
          <ChatEmptyState onNewMessage={() => setShowNewConversationModal(true)} />
        )}
      </div>

      <NewConversationDialog
        open={showNewConversationModal}
        onOpenChange={setShowNewConversationModal}
        search={connectionSearch}
        onSearchChange={setConnectionSearch}
        connections={connections}
        globalUsers={globalUsers}
        loadingConnections={loadingConnections}
        loadingGlobalUsers={loadingGlobalUsers}
        isCreatingPrivate={isCreatingPrivate}
        onCreatePrivate={handleCreatePrivateConversation}
      />

      <RenameGroupDialog
        open={renameDialogOpen}
        onOpenChange={setRenameDialogOpen}
        value={renameValue}
        onChange={setRenameValue}
        onConfirm={handleRenameConfirm}
        isUpdating={isUpdatingConversation}
      />

      <ConversationParticipantsDialog
        open={participantsDialogOpen}
        onOpenChange={setParticipantsDialogOpen}
        loading={loadingParticipants}
        participants={participants}
        fallbackParticipants={selectedParticipants}
        currentUserId={currentUser?.id != null ? String(currentUser.id) : undefined}
        isGroup={selectedConv?.type === "group"}
        isGroupCreator={isGroupCreator}
        pendingParticipantId={pendingParticipantId}
        connections={connections}
        onRemoveMember={handleRemoveMember}
        onAddMember={handleAddMember}
      />

      <MediaLightbox
        isOpen={Boolean(lightboxMedia)}
        onClose={() => setLightboxMedia(null)}
        mediaUrl={lightboxMedia?.url || null}
        mediaType={lightboxMedia?.type}
        fileName={lightboxMedia?.fileName}
      />
    </div>
  );
}

export default Messages;
