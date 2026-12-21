/**
 * Sphera Push Notifications & Notification Settings API client.
 *
 * Manages Web Push (VAPID) subscriptions on iOS 16.4+ PWA, Android Chrome, and Desktop,
 * plus backend notification preferences synced with `/api/notifications/`.
 */

import { API_BASE, getToken } from './spheraApi';

export interface SpheraNotificationPrefs {
  sphera_study_reminders: boolean;
  sphera_generation_ready: boolean;
  sphera_weekly_quota: boolean;
  system_updates: boolean;
}

export interface VapidKeyInfo {
  public_key: string | null;
  web_push_enabled: boolean;
  fcm_enabled: boolean;
}

async function authFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE.replace(/\/$/, '')}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const json = (await res.json()) as { data?: T } & T;
  return (json.data !== undefined ? json.data : json) as T;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

export async function fetchVapidKey(): Promise<VapidKeyInfo> {
  return authFetch<VapidKeyInfo>('/api/notifications/push/vapid-key/');
}

export async function fetchNotificationPrefs(): Promise<SpheraNotificationPrefs> {
  return authFetch<SpheraNotificationPrefs>('/api/notifications/settings/');
}

export async function updateNotificationPrefs(
  patch: Partial<SpheraNotificationPrefs>,
): Promise<SpheraNotificationPrefs> {
  return authFetch<SpheraNotificationPrefs>('/api/notifications/settings/', {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function registerWebPushSubscription(sub: PushSubscription): Promise<void> {
  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    throw new Error('Invalid push subscription payload');
  }

  await authFetch('/api/notifications/push/subscribe/', {
    method: 'POST',
    body: JSON.stringify({
      platform: 'web',
      app: 'sphera',
      subscription: {
        endpoint: json.endpoint,
        keys: {
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
        },
      },
    }),
  });
}

export async function registerNativeFcmToken(
  fcmToken: string,
  platform: 'android' | 'ios',
): Promise<void> {
  await authFetch('/api/notifications/push/subscribe/', {
    method: 'POST',
    body: JSON.stringify({
      platform,
      app: 'sphera',
      fcm_token: fcmToken,
    }),
  });
}

export async function unregisterWebPushSubscription(endpoint: string): Promise<void> {
  await authFetch('/api/notifications/push/subscribe/', {
    method: 'DELETE',
    body: JSON.stringify({ endpoint }),
  });
}

export async function getActiveWebPushSubscription(): Promise<PushSubscription | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return null;
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    if (!reg) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeBrowserToPush(): Promise<PushSubscription> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    throw new Error('Push API not supported on this browser');
  }

  const vapid = await fetchVapidKey();
  if (!vapid.web_push_enabled || !vapid.public_key) {
    throw new Error('Web Push VAPID is not yet configured on the server');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Permission denied');
  }

  let reg = await navigator.serviceWorker.getRegistration('/');
  if (!reg) {
    reg = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
  }
  await navigator.serviceWorker.ready;

  let subscription = await reg.pushManager.getSubscription();
  if (!subscription) {
    subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapid.public_key),
    });
  }

  await registerWebPushSubscription(subscription);
  return subscription;
}

export async function unsubscribeBrowserFromPush(): Promise<void> {
  const existing = await getActiveWebPushSubscription();
  if (!existing) return;
  const endpoint = existing.endpoint;
  await existing.unsubscribe().catch(() => {});
  await unregisterWebPushSubscription(endpoint).catch(() => {});
}
