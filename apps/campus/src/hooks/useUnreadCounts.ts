import { useEffect, useState } from "react";
import { listNotifications, getUserConversations } from "@/services/api";
import { getAccessToken } from "@/services/api/client";
import { getStoredAccountCapabilities } from "@/config/accountCapabilities";

interface UnreadCounts {
  notifications: number;
  messages: number;
}

const globalCounts: UnreadCounts = { notifications: 0, messages: 0 };
const listeners = new Set<(c: UnreadCounts) => void>();

function notify() {
  listeners.forEach((fn) => fn({ ...globalCounts }));
}

async function fetchCounts() {
  try {
    if (!getAccessToken()) {
      stopUnreadPolling();
      return;
    }
    if (typeof document !== "undefined" && document.visibilityState !== "visible") {
      return;
    }

    const capabilities = getStoredAccountCapabilities();
    const shouldFetchNotifications = capabilities.modules.notifications;

    const [notifs, convs] = await Promise.allSettled([
      shouldFetchNotifications ? listNotifications() : Promise.resolve([]),
      getUserConversations(),
    ]);
    if (!getAccessToken()) {
      stopUnreadPolling();
      return;
    }
    if (!shouldFetchNotifications) {
      globalCounts.notifications = 0;
    } else if (notifs.status === "fulfilled") {
      globalCounts.notifications = (notifs.value || []).filter((n: any) => !n.is_read && !n.read).length;
    }
    if (convs.status === "fulfilled") {
      globalCounts.messages = (convs.value || []).reduce((sum: number, c: any) => sum + Number(c.unread_count || c.unreadCount || 0), 0);
    }
    notify();
  } catch { /* ignore */ }
}

let pollInterval: ReturnType<typeof setInterval> | null = null;

export function startUnreadPolling() {
  if (!getAccessToken()) return;
  void fetchCounts();
  if (!pollInterval) {
    pollInterval = setInterval(() => void fetchCounts(), 45000);
  }
}

export function stopUnreadPolling() {
  if (pollInterval) { clearInterval(pollInterval); pollInterval = null; }
}

export function resetUnreadCounts() {
  stopUnreadPolling();
  globalCounts.notifications = 0;
  globalCounts.messages = 0;
  notify();
}

export function refreshCounts() {
  if (!getAccessToken()) return;
  void fetchCounts();
}

export function useUnreadCounts(): UnreadCounts {
  const [counts, setCounts] = useState<UnreadCounts>({ ...globalCounts });

  useEffect(() => {
    if (!getAccessToken()) return;

    listeners.add(setCounts);
    startUnreadPolling();
    return () => {
      listeners.delete(setCounts);
      if (listeners.size === 0) {
        stopUnreadPolling();
      }
    };
  }, []);

  return counts;
}
