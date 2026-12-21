/**
 * CampusSphere Push Notifications API client.
 *
 * Manages Web Push (VAPID) subscriptions on iOS 16.4+ PWA, Android Chrome, and Desktop,
 * plus native Capacitor FCM token registration for `app: "campus"`.
 */

import { apiFetch, getAccessToken } from "./api/client";

export interface CampusVapidKeyInfo {
  public_key: string | null;
  web_push_enabled: boolean;
  fcm_enabled: boolean;
}

export interface CampusPushStatus {
  device_count: number;
  platforms: string[];
  web_push_enabled: boolean;
  fcm_enabled: boolean;
}

async function authFetch<T>(path: string, init: { method?: "GET" | "POST" | "DELETE"; body?: unknown } = {}): Promise<T> {
  const cleanPath = path.replace(/^\//, "");
  const json = await apiFetch<{ data?: T } & T>(cleanPath, {
    method: init.method ?? "GET",
    body: init.body,
    token: getAccessToken(),
  });
  return (json?.data !== undefined ? json.data : json) as T;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

export async function fetchCampusVapidKey(): Promise<CampusVapidKeyInfo> {
  return authFetch<CampusVapidKeyInfo>("/api/notifications/push/vapid-key/");
}

export async function fetchCampusPushStatus(): Promise<CampusPushStatus> {
  return authFetch<CampusPushStatus>("/api/notifications/push/status/?app=campus");
}

export async function registerCampusWebPushSubscription(sub: PushSubscription): Promise<void> {
  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    throw new Error("Invalid push subscription payload");
  }

  await authFetch("/api/notifications/push/subscribe/", {
    method: "POST",
    body: {
      platform: "web",
      app: "campus",
      subscription: {
        endpoint: json.endpoint,
        keys: {
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
        },
      },
    },
  });
}

export async function registerCampusNativeFcmToken(
  fcmToken: string,
  platform: "android" | "ios",
): Promise<void> {
  await authFetch("/api/notifications/push/subscribe/", {
    method: "POST",
    body: {
      platform,
      app: "campus",
      fcm_token: fcmToken,
    },
  });
}

export async function unregisterCampusWebPushSubscription(endpoint: string): Promise<void> {
  await authFetch("/api/notifications/push/subscribe/", {
    method: "DELETE",
    body: { endpoint },
  });
}

export async function getActiveCampusWebPushSubscription(): Promise<PushSubscription | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    return null;
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    if (!reg) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeCampusBrowserToPush(): Promise<PushSubscription> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    throw new Error("Les notifications push ne sont pas supportées sur ce navigateur.");
  }

  const vapid = await fetchCampusVapidKey();
  if (!vapid.web_push_enabled || !vapid.public_key) {
    throw new Error("Le service de notifications push n'est pas encore configuré.");
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Permission de notification refusée.");
  }

  let reg = await navigator.serviceWorker.getRegistration("/");
  if (!reg) {
    reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  }
  await navigator.serviceWorker.ready;

  let subscription = await reg.pushManager.getSubscription();
  if (!subscription) {
    subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapid.public_key),
    });
  }

  await registerCampusWebPushSubscription(subscription);
  return subscription;
}

export async function unsubscribeCampusBrowserFromPush(): Promise<void> {
  const existing = await getActiveCampusWebPushSubscription();
  if (!existing) return;
  const endpoint = existing.endpoint;
  await existing.unsubscribe().catch(() => {});
  await unregisterCampusWebPushSubscription(endpoint).catch(() => {});
}
