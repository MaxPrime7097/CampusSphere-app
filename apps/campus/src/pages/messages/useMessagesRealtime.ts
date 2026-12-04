import { useCallback, useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { QueryClient } from "@tanstack/react-query";
import {
  createWsTicket,
  getConversationMessages,
  getConversationPresence,
  markConversationRead,
} from "@/services/api";
import type { Conversation, Message } from "@/types";
import { mapConversation, mapMessage, unwrapApiData } from "./messageMappers";

interface UseMessagesRealtimeOptions {
  conversationId: string | undefined;
  activeConvIdRef: MutableRefObject<string | undefined>;
  currentUser: { id?: string | number | null } | null | undefined;
  queryClient: QueryClient;
  setNewMessage: Dispatch<SetStateAction<string>>;
  setMessages: Dispatch<SetStateAction<Message[]>>;
  setConversations: Dispatch<SetStateAction<Conversation[]>>;
  setReactions: Dispatch<SetStateAction<Record<string, Record<string, string[]>>>>;
  setTypingUsers: Dispatch<SetStateAction<Record<string, { username: string; expiresAt: number }>>>;
  setTransportMode: Dispatch<SetStateAction<"ws" | "polling" | "idle">>;
}

export function useMessagesRealtime({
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
}: UseMessagesRealtimeOptions) {
  const socketRef = useRef<WebSocket | null>(null);
  const pollingRef = useRef<number | null>(null);
  const wsRetryRef = useRef<number>(0);
  const wsReconnectTimerRef = useRef<number | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const lastTypingSentRef = useRef<number>(0);

  const sendTypingIndicator = (isTyping: boolean) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: "typing", is_typing: isTyping }));
    }
  };

  const resetTypingIndicator = () => {
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    sendTypingIndicator(false);
    lastTypingSentRef.current = 0;
  };

  const handleMessageInputChange = (value: string) => {
    setNewMessage(value);
    const now = Date.now();
    if (value.trim().length > 0) {
      if (now - lastTypingSentRef.current > 2000) {
        lastTypingSentRef.current = now;
        sendTypingIndicator(true);
      }
      if (typingTimeoutRef.current) {
        window.clearTimeout(typingTimeoutRef.current);
      }
      typingTimeoutRef.current = window.setTimeout(() => {
        sendTypingIndicator(false);
        lastTypingSentRef.current = 0;
      }, 2500);
    } else {
      resetTypingIndicator();
    }
  };

  // Clean up expired typers
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setTypingUsers((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const [id, info] of Object.entries(next)) {
          if (info.expiresAt < now) {
            delete next[id];
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [setTypingUsers]);

  const stopRealtime = useCallback(() => {
    if (wsReconnectTimerRef.current) {
      window.clearTimeout(wsReconnectTimerRef.current);
      wsReconnectTimerRef.current = null;
    }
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
  }, [setTransportMode]);

  const currentUserId = currentUser?.id;

  const fetchConversationMessages = useCallback(async (targetConversationId: string) => {
    if (targetConversationId !== activeConvIdRef.current) return;
    try {
      const data = await getConversationMessages(targetConversationId);
      if (targetConversationId !== activeConvIdRef.current) return;
      queryClient.setQueryData(["messages", "conversation", targetConversationId], data);

      const rawData = unwrapApiData(data) || [];
      const mapped = (Array.isArray(rawData) ? rawData : []).map((msg: any) =>
        mapMessage(msg, String(currentUserId || ""))
      );
      setMessages((prev) => {
        if (targetConversationId !== activeConvIdRef.current) return prev;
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
    } catch {
      // ignore
    }
  }, [activeConvIdRef, currentUserId, queryClient, setMessages, setReactions]);

  const startPolling = useCallback((targetConversationId: string) => {
    if (targetConversationId !== activeConvIdRef.current) return;
    if (pollingRef.current) window.clearInterval(pollingRef.current);
    pollingRef.current = window.setInterval(() => {
      if (targetConversationId !== activeConvIdRef.current) {
        if (pollingRef.current) {
          window.clearInterval(pollingRef.current);
          pollingRef.current = null;
        }
        return;
      }
      void fetchConversationMessages(targetConversationId).catch((): void => {});
    }, 3000);
    setTransportMode("polling");
  }, [activeConvIdRef, fetchConversationMessages, setTransportMode]);

  // Active conversation WebSocket connection + polling fallback
  useEffect(() => {
    if (!conversationId) {
      stopRealtime();
      return;
    }

    let cancelled = false;
    const wsProtocol = window.location.protocol === "https:" ? "wss" : "ws";
    const apiUrl = (import.meta.env.VITE_API_URL as string | undefined) || "";
    const wsHost =
      (import.meta.env.VITE_API_WS_HOST as string | undefined) ||
      (apiUrl ? apiUrl.replace(/^https?:\/\//, "").replace(/\/$/, "") : window.location.host);

    const openConversationWs = async () => {
      let ticket: string | null = null;
      try {
        ticket = await createWsTicket();
      } catch {
        if (!cancelled && conversationId === activeConvIdRef.current) {
          startPolling(conversationId);
        }
        return;
      }
      if (cancelled || conversationId !== activeConvIdRef.current) return;

      const wsUrl = `${wsProtocol}://${wsHost}/ws/conversations/${conversationId}/?ticket=${encodeURIComponent(ticket)}`;
      const ws = new WebSocket(wsUrl);
      socketRef.current = ws;

      ws.onopen = () => {
        wsRetryRef.current = 0;
        if (pollingRef.current) {
          window.clearInterval(pollingRef.current);
          pollingRef.current = null;
        }
        setTransportMode("ws");
      };

      ws.onmessage = (event) => {
        if (conversationId !== activeConvIdRef.current) return;
        try {
          const payload = JSON.parse(event.data);
          const eventType = payload?.type;
          const data = payload?.payload || {};
          if (eventType === "message_created") {
            const rawMsg = data.message;
            const next = mapMessage(rawMsg, String(currentUserId || ""));
            setMessages((prev) => {
              if (prev.some((item: any) => String(item.id) === String(next.id))) {
                return prev;
              }
              if (next.isCurrentUser) {
                const pendingIdx = prev.findIndex(
                  (item: any) =>
                    item.status === "sending" &&
                    item.isCurrentUser &&
                    (item.content === next.content || (item.mediaType && item.mediaType === next.mediaType))
                );
                if (pendingIdx !== -1) {
                  const nextList = [...prev];
                  nextList[pendingIdx] = next;
                  return nextList;
                }
              }
              return [...prev, next];
            });
            queryClient.setQueryData(["messages", "conversation", conversationId], (old: any) => {
              const list = unwrapApiData(old) || [];
              if (!Array.isArray(list)) return [rawMsg];
              if (list.some((m: any) => String(m.id) === String(next.id))) return list;
              return [...list, rawMsg];
            });
            setConversations((prev) =>
              prev.map((conversation) =>
                conversation.id === String(conversationId)
                  ? {
                      ...conversation,
                      lastMessage: next.content,
                      lastMessageAt: next.timestamp,
                      unread: next.isCurrentUser ? conversation.unread : conversation.unread + 1,
                    }
                  : conversation
              )
            );
            if (!next.isCurrentUser) {
              void markConversationRead(conversationId);
            }
          }
          if (eventType === "message_updated") {
            const next = mapMessage(data.message, String(currentUserId || ""));
            setMessages((prev) =>
              prev.map((item: any) => (item.id === next.id ? { ...item, ...next } : item))
            );
          }
          if (eventType === "message_deleted") {
            const deletedId = String(data?.message_id || "");
            if (data?.message) {
              const next = mapMessage(data.message, String(currentUserId || ""));
              setMessages((prev) =>
                prev.map((item: any) => (item.id === deletedId ? { ...item, ...next } : item))
              );
            } else {
              setMessages((prev) => prev.filter((item: any) => item.id !== deletedId));
            }
          }
          if (eventType === "message_reaction_updated") {
            const messageId = String(data?.message_id || "");
            const summary = data?.reactions_summary || {};
            if (messageId) {
              setReactions((prev) => ({
                ...prev,
                [messageId]: summary,
              }));
            }
          }
          if (eventType === "conversation_updated") {
            if (data?.conversation) {
              const updatedConv = mapConversation(data.conversation, String(currentUserId || ""));
              setConversations((prev) =>
                prev.map((c) => (c.id === updatedConv.id ? { ...c, ...updatedConv } : c))
              );
            }
          }
          if (eventType === "conversation_read") {
            const readerId = String(data?.reader_id || "");
            if (readerId === String(currentUserId || "")) {
              setConversations((prev) =>
                prev.map((conversation) =>
                  conversation.id === String(conversationId)
                    ? { ...conversation, unread: 0 }
                    : conversation
                )
              );
            } else {
              const readTimestamp = data?.timestamp ? new Date(data.timestamp).getTime() : Date.now();
              setMessages((prev) =>
                prev.map((m) => {
                  if (m.isCurrentUser && m.status !== "read") {
                    const msgTime = m.timestamp ? new Date(m.timestamp).getTime() : 0;
                    if (msgTime <= readTimestamp) {
                      return { ...m, status: "read" };
                    }
                  }
                  return m;
                })
              );
              queryClient.setQueryData(["messages", "conversation", conversationId], (old: any) => {
                const list = unwrapApiData(old) || [];
                if (!Array.isArray(list)) return old;
                return list.map((m: any) => {
                  const isAuthor =
                    String(m.author || m.author_info?.id) === String(currentUserId || "");
                  if (isAuthor) {
                    return { ...m, status: "read", is_read: true, is_read_by_user: true };
                  }
                  return m;
                });
              });
            }
          }
          if (eventType === "user_typing") {
            const typerId = String(data?.user_id || "");
            if (typerId && typerId !== String(currentUserId)) {
              const isTyping = Boolean(data?.is_typing);
              const username = data?.username || "Quelqu'un";
              setTypingUsers((prev) => {
                if (!isTyping) {
                  const next = { ...prev };
                  delete next[typerId];
                  return next;
                }
                return {
                  ...prev,
                  [typerId]: { username, expiresAt: Date.now() + 3500 },
                };
              });
            }
          }
          if (eventType === "presence_state") {
            const onlineIds = (data?.online_user_ids || []).map((id: any) => String(id));
            setConversations((prev) =>
              prev.map((conv) => {
                if (conv.id === String(conversationId)) {
                  const other = (conv.participants || []).find(
                    (p: any) => String(p.id) !== String(currentUserId)
                  );
                  const isOnline = other ? onlineIds.includes(String(other.id)) : false;
                  return { ...conv, isOnline, onlineUserIds: onlineIds };
                }
                return conv;
              })
            );
          }
          if (eventType === "user_presence") {
            const userId = String(data?.user_id || "");
            const isOnline = Boolean(data?.is_online ?? data?.status === "online");
            if (userId === String(currentUserId)) return;

            setConversations((prev) =>
              prev.map((conv) => {
                if (conv.id === String(conversationId)) {
                  const other = (conv.participants || []).find(
                    (p: any) => String(p.id) !== String(currentUserId)
                  );
                  const isOther = other && String(other.id) === userId;
                  const prevOnline: string[] = ((conv as any).onlineUserIds as string[]) || [];
                  const nextOnline = isOnline
                    ? Array.from(new Set([...prevOnline, userId]))
                    : prevOnline.filter((id) => id !== userId);
                  return {
                    ...conv,
                    isOnline: isOther ? isOnline : conv.isOnline,
                    onlineUserIds: nextOnline,
                  };
                }
                return conv;
              })
            );
          }
        } catch {
          // ignore
        }
      };

      ws.onerror = () => {
        // onclose handles retry with exponential backoff and polling fallback
      };
      ws.onclose = () => {
        if (cancelled || conversationId !== activeConvIdRef.current) return;
        wsRetryRef.current += 1;
        if (wsRetryRef.current <= 3) {
          if (wsReconnectTimerRef.current) {
            window.clearTimeout(wsReconnectTimerRef.current);
          }
          const delayMs = 1500 * wsRetryRef.current;
          wsReconnectTimerRef.current = window.setTimeout((): void => {
            wsReconnectTimerRef.current = null;
            if (!cancelled && conversationId === activeConvIdRef.current) {
              void fetchConversationMessages(conversationId).catch((): void => {});
              void openConversationWs();
            }
          }, delayMs);
        } else {
          startPolling(conversationId);
        }
      };
    };

    void openConversationWs();

    return () => {
      cancelled = true;
      stopRealtime();
    };
  }, [
    conversationId,
    currentUserId,
    activeConvIdRef,
    fetchConversationMessages,
    queryClient,
    setConversations,
    setMessages,
    setReactions,
    setTransportMode,
    setTypingUsers,
    startPolling,
    stopRealtime,
  ]);

  // Fetch initial presence for conversation
  useEffect(() => {
    if (!conversationId) return;
    void getConversationPresence(conversationId)
      .then((res) => {
        const onlineIds = (res?.online_user_ids || []).map((id: any) => String(id));
        setConversations((prev) =>
          prev.map((conv) => {
            if (conv.id === String(conversationId)) {
              const other = (conv.participants || []).find(
                (p: any) => String(p.id) !== String(currentUser?.id)
              );
              const isOnline = other ? onlineIds.includes(String(other.id)) : false;
              return { ...conv, isOnline, onlineUserIds: onlineIds };
            }
            return conv;
          })
        );
      })
      .catch((): void => {});
  }, [conversationId, currentUser?.id, setConversations]);

  // Global cross-conversation message event listener (from AppLayout notification socket)
  useEffect(() => {
    const handleGlobalMessage = (e: Event) => {
      const customEvent = e as CustomEvent;
      const data = customEvent.detail;
      const targetConvId = String(data?.conversation_id || data?.target_id || "");
      if (targetConvId) {
        setConversations((prev) => {
          const existing = prev.find((c) => c.id === targetConvId);
          if (!existing) return prev;
          const updated = {
            ...existing,
            lastMessage: data?.message || data?.title || existing.lastMessage,
            lastMessageAt: new Date().toISOString(),
            unread: targetConvId === conversationId ? existing.unread : existing.unread + 1,
          };
          return [updated, ...prev.filter((c) => c.id !== targetConvId)];
        });
      }
    };
    window.addEventListener("campus:message_received", handleGlobalMessage);
    return () => window.removeEventListener("campus:message_received", handleGlobalMessage);
  }, [conversationId, setConversations]);

  return {
    sendTypingIndicator,
    resetTypingIndicator,
    handleMessageInputChange,
  };
}
