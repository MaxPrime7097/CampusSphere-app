/**
 * Multi-channel Push Notification Engine (Web Push VAPID + FCM HTTP v1 + Email Cascade).
 *
 * Implemented directly on Node 22's built-in `node:crypto` + `fetch`:
 *   - Web Push: RFC 8291 (`aes128gcm` payload encryption) + RFC 8292 (VAPID ES256 JWT).
 *     Works across Apple APNs Web Push (iOS 16.4+ installed PWA), Google FCM Web Push,
 *     and Mozilla Autopush with zero external dependencies.
 *   - Android / iOS Capacitor: Firebase Cloud Messaging HTTP v1 API using service-account
 *     RS256 OAuth2 JWT tokens (cached in memory until 5 min before expiry).
 *   - Automatic cleanup of dead/unregistered device subscriptions (404 / 410 / UNREGISTERED).
 */

import crypto from "node:crypto";
import { NotificationType, PushApp, PushPlatform, type PushDevice } from "@prisma/client";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { sendSpheraAlertEmail } from "./email.js";

// ─── Configuration flags ────────────────────────────────────────────────────

export const webPushEnabled = Boolean(
  env.push.vapidPublicKey && env.push.vapidPrivateKey,
);

export const fcmEnabled = Boolean(
  env.push.fcmProjectId && env.push.fcmClientEmail && env.push.fcmPrivateKey,
);

// ─── Base64url & Key helpers ────────────────────────────────────────────────

export function toBase64Url(buf: Buffer | Uint8Array): string {
  return Buffer.from(buf)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function fromBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, "base64");
}

export function hashTokenKey(prefix: "web" | "fcm", rawValue: string): string {
  const digest = crypto.createHash("sha256").update(rawValue.trim()).digest("hex");
  return `${prefix}:${digest}`;
}

/**
 * Generates an uncompressed P-256 VAPID keypair ready for `.env`:
 *   - publicKey: 65-byte raw uncompressed EC point (base64url)
 *   - privateKey: 32-byte raw P-256 scalar (base64url)
 */
export function generateVapidKeyPair(): { publicKey: string; privateKey: string } {
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  return {
    publicKey: toBase64Url(ecdh.getPublicKey()),
    privateKey: toBase64Url(ecdh.getPrivateKey()),
  };
}

/**
 * Converts a raw 32-byte base64url VAPID private key + 65-byte uncompressed public key
 * into a Node `KeyObject` for ES256 signing.
 */
function createVapidPrivateKeyObject(publicKeyB64: string, privateKeyB64: string): crypto.KeyObject {
  const pub = fromBase64Url(publicKeyB64);
  const priv = fromBase64Url(privateKeyB64);
  if (pub.length !== 65 || pub[0] !== 0x04) {
    throw new Error("Invalid VAPID public key (expected 65-byte uncompressed P-256 point)");
  }
  if (priv.length !== 32) {
    throw new Error("Invalid VAPID private key (expected 32-byte P-256 scalar)");
  }
  const x = toBase64Url(pub.subarray(1, 33));
  const y = toBase64Url(pub.subarray(33, 65));
  const d = toBase64Url(priv);
  return crypto.createPrivateKey({
    key: { kty: "EC", crv: "P-256", x, y, d },
    format: "jwk",
  });
}

// ─── RFC 8292: VAPID Authorization Header ───────────────────────────────────

export function buildVapidAuthHeader(
  endpointUrl: string,
  subject: string,
  publicKeyB64: string,
  privateKeyB64: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): string {
  const audience = new URL(endpointUrl).origin;
  const header = toBase64Url(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payload = toBase64Url(
    Buffer.from(
      JSON.stringify({
        aud: audience,
        exp: nowSeconds + 12 * 60 * 60,
        sub: subject,
      }),
    ),
  );

  const signingInput = `${header}.${payload}`;
  const keyObj = createVapidPrivateKeyObject(publicKeyB64, privateKeyB64);
  const sig = crypto.sign("sha256", Buffer.from(signingInput, "utf8"), {
    key: keyObj,
    dsaEncoding: "ieee-p1363",
  });
  const jwt = `${signingInput}.${toBase64Url(sig)}`;
  return `vapid t=${jwt}, k=${publicKeyB64}`;
}

// ─── RFC 8291: Web Push Payload Encryption (aes128gcm) ──────────────────────

export function encryptWebPushPayload(
  plaintext: string | Buffer,
  uaPublicKeyB64: string,
  authSecretB64: string,
): Buffer {
  const uaPublic = fromBase64Url(uaPublicKeyB64);
  const authSecret = fromBase64Url(authSecretB64);
  if (uaPublic.length !== 65 || uaPublic[0] !== 0x04) {
    throw new Error("Invalid client p256dh key");
  }
  if (authSecret.length !== 16) {
    throw new Error("Invalid client auth secret");
  }

  const salt = crypto.randomBytes(16);
  const asEcdh = crypto.createECDH("prime256v1");
  asEcdh.generateKeys();
  const asPublic = asEcdh.getPublicKey();
  const ecdhSecret = asEcdh.computeSecret(uaPublic);

  // IKM = HKDF(salt=authSecret, ikm=ecdhSecret, info="WebPush: info\0" || uaPublic || asPublic, L=32)
  const keyInfo = Buffer.concat([
    Buffer.from("WebPush: info\0", "utf8"),
    uaPublic,
    asPublic,
  ]);
  const ikm = Buffer.from(crypto.hkdfSync("sha256", ecdhSecret, authSecret, keyInfo, 32));

  // CEK (16 bytes) & NONCE (12 bytes) derived with random salt
  const cek = Buffer.from(
    crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0", "utf8"), 16),
  );
  const nonce = Buffer.from(
    crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0", "utf8"), 12),
  );

  // Record payload + final delimiter 0x02
  const data = Buffer.isBuffer(plaintext) ? plaintext : Buffer.from(plaintext, "utf8");
  const padded = Buffer.concat([data, Buffer.from([0x02])]);

  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const encrypted = Buffer.concat([cipher.update(padded), cipher.final()]);
  const authTag = cipher.getAuthTag();

  // Header: salt(16) || rs(4, BE=4096) || idlen(1=65) || keyid(65=asPublic)
  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096, 0);
  const idLen = Buffer.from([asPublic.length]);

  return Buffer.concat([salt, rs, idLen, asPublic, encrypted, authTag]);
}

// ─── Push Payload & Transports ──────────────────────────────────────────────

export interface PushNotificationPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  data?: Record<string, string>;
}

type DeliveryOutcome = "sent" | "expired" | "failed" | "skipped";

async function sendWebPush(
  device: Pick<PushDevice, "app" | "endpoint" | "p256dh" | "auth">,
  payload: PushNotificationPayload,
): Promise<DeliveryOutcome> {
  if (!webPushEnabled || !device.endpoint || !device.p256dh || !device.auth) {
    return "skipped";
  }

  const isCampus = device.app === PushApp.CAMPUS;
  try {
    const json = JSON.stringify({
      title: payload.title,
      body: payload.body,
      url: payload.url || (isCampus ? "/notifications" : "/app"),
      tag: payload.tag || (isCampus ? "campus-alert" : "sphera-alert"),
      icon: payload.icon || "/web-app-manifest-192x192.png",
      data: payload.data ?? {},
    });

    const body = encryptWebPushPayload(json, device.p256dh, device.auth);
    const authorization = buildVapidAuthHeader(
      device.endpoint,
      env.push.vapidSubject,
      env.push.vapidPublicKey,
      env.push.vapidPrivateKey,
    );

    const response = await fetch(device.endpoint, {
      method: "POST",
      headers: {
        Authorization: authorization,
        "Content-Type": "application/octet-stream",
        "Content-Encoding": "aes128gcm",
        TTL: "86400",
        Urgency: "normal",
      },
      body: new Uint8Array(body),
      signal: AbortSignal.timeout(10_000),
    });

    if (response.status >= 200 && response.status < 300) {
      return "sent";
    }
    if (response.status === 404 || response.status === 410) {
      return "expired";
    }
    const errText = await response.text().catch(() => "");
    console.warn(`[push][web] HTTP ${response.status} for endpoint: ${errText.slice(0, 200)}`);
    return "failed";
  } catch (err) {
    console.warn("[push][web] send error:", err);
    return "failed";
  }
}

// ─── FCM HTTP v1 Transport (Android & iOS Capacitor) ────────────────────────

let cachedFcmAccessToken: { token: string; expiresAtMs: number } | null = null;

async function getFcmAccessToken(): Promise<string | null> {
  if (!fcmEnabled) return null;
  if (cachedFcmAccessToken && Date.now() < cachedFcmAccessToken.expiresAtMs) {
    return cachedFcmAccessToken.token;
  }

  try {
    const now = Math.floor(Date.now() / 1000);
    const header = toBase64Url(Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })));
    const claimSet = toBase64Url(
      Buffer.from(
        JSON.stringify({
          iss: env.push.fcmClientEmail,
          scope: "https://www.googleapis.com/auth/firebase.messaging",
          aud: "https://oauth2.googleapis.com/token",
          iat: now,
          exp: now + 3600,
        }),
      ),
    );
    const signingInput = `${header}.${claimSet}`;
    const signature = crypto.sign("RSA-SHA256", Buffer.from(signingInput, "utf8"), env.push.fcmPrivateKey);
    const assertion = `${signingInput}.${toBase64Url(signature)}`;

    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      console.warn(`[push][fcm] OAuth token failed (${res.status}): ${txt.slice(0, 200)}`);
      return null;
    }

    const json = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!json.access_token) return null;

    cachedFcmAccessToken = {
      token: json.access_token,
      expiresAtMs: Date.now() + Math.max(60, (json.expires_in ?? 3600) - 300) * 1000,
    };
    return cachedFcmAccessToken.token;
  } catch (err) {
    console.warn("[push][fcm] OAuth error:", err);
    return null;
  }
}

async function sendFcmPush(
  device: Pick<PushDevice, "app" | "fcmToken">,
  payload: PushNotificationPayload,
): Promise<DeliveryOutcome> {
  if (!fcmEnabled || !device.fcmToken) return "skipped";

  const accessToken = await getFcmAccessToken();
  if (!accessToken) return "failed";

  const isCampus = device.app === PushApp.CAMPUS;
  try {
    const fcmUrl = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(env.push.fcmProjectId)}/messages:send`;
    const res = await fetch(fcmUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          token: device.fcmToken,
          notification: {
            title: payload.title,
            body: payload.body,
          },
          data: {
            url: payload.url || (isCampus ? "/notifications" : "/app"),
            tag: payload.tag || (isCampus ? "campus-alert" : "sphera-alert"),
            ...(payload.data ?? {}),
          },
          android: {
            priority: "high",
            notification: {
              channel_id: isCampus ? "campus_default" : "sphera_default",
              sound: "default",
            },
          },
        },
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (res.ok) return "sent";
    const text = await res.text().catch(() => "");
    if (res.status === 404 || text.includes("UNREGISTERED")) {
      return "expired";
    }
    console.warn(`[push][fcm] HTTP ${res.status}: ${text.slice(0, 200)}`);
    return "failed";
  } catch (err) {
    console.warn("[push][fcm] send error:", err);
    return "failed";
  }
}

// ─── Device Persistence ─────────────────────────────────────────────────────

export async function upsertWebPushDevice(params: {
  userId: number;
  app: PushApp;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string;
}): Promise<PushDevice> {
  const tokenKey = hashTokenKey("web", params.endpoint);
  return prisma.pushDevice.upsert({
    where: { tokenKey },
    create: {
      userId: params.userId,
      app: params.app,
      platform: PushPlatform.WEB,
      tokenKey,
      endpoint: params.endpoint,
      p256dh: params.p256dh,
      auth: params.auth,
      userAgent: params.userAgent?.slice(0, 300) || null,
      lastActiveAt: new Date(),
    },
    update: {
      userId: params.userId,
      app: params.app,
      p256dh: params.p256dh,
      auth: params.auth,
      userAgent: params.userAgent?.slice(0, 300) || null,
      lastActiveAt: new Date(),
    },
  });
}

export async function upsertFcmDevice(params: {
  userId: number;
  app: PushApp;
  platform: "ANDROID" | "IOS";
  fcmToken: string;
  userAgent?: string;
}): Promise<PushDevice> {
  const tokenKey = hashTokenKey("fcm", params.fcmToken);
  return prisma.pushDevice.upsert({
    where: { tokenKey },
    create: {
      userId: params.userId,
      app: params.app,
      platform: params.platform === "IOS" ? PushPlatform.IOS : PushPlatform.ANDROID,
      tokenKey,
      fcmToken: params.fcmToken,
      userAgent: params.userAgent?.slice(0, 300) || null,
      lastActiveAt: new Date(),
    },
    update: {
      userId: params.userId,
      app: params.app,
      platform: params.platform === "IOS" ? PushPlatform.IOS : PushPlatform.ANDROID,
      userAgent: params.userAgent?.slice(0, 300) || null,
      lastActiveAt: new Date(),
    },
  });
}

export async function removePushDevice(
  userId: number,
  identifier: { endpoint?: string; fcmToken?: string },
): Promise<number> {
  const tokenKey = identifier.endpoint
    ? hashTokenKey("web", identifier.endpoint)
    : identifier.fcmToken
      ? hashTokenKey("fcm", identifier.fcmToken)
      : null;

  if (!tokenKey) return 0;
  const { count } = await prisma.pushDevice.deleteMany({
    where: { userId, tokenKey },
  });
  return count;
}

// ─── Fan-out & Cascade Orchestrator ─────────────────────────────────────────

/**
 * Sends a push notification to all registered devices for a user (FCM native first,
 * then Web Push VAPID) and automatically prunes expired subscriptions.
 */
export async function sendPushToUser(
  userId: number,
  app: PushApp,
  payload: PushNotificationPayload,
): Promise<{ sentCount: number; attemptedCount: number }> {
  const devices = await prisma.pushDevice.findMany({
    where: { userId, app },
    orderBy: { lastActiveAt: "desc" },
  });

  if (devices.length === 0) {
    return { sentCount: 0, attemptedCount: 0 };
  }

  // Prioritize native Capacitor devices first, then Web Push devices
  const ordered = [...devices].sort((a, b) => {
    const rank = (p: PushPlatform) => (p === PushPlatform.WEB ? 1 : 0);
    return rank(a.platform) - rank(b.platform);
  });

  const expiredIds: number[] = [];
  let sentCount = 0;

  await Promise.all(
    ordered.map(async (device) => {
      const outcome =
        device.platform === PushPlatform.WEB
          ? await sendWebPush(device, payload)
          : await sendFcmPush(device, payload);
      if (outcome === "sent") sentCount += 1;
      if (outcome === "expired") expiredIds.push(device.id);
    }),
  );

  if (expiredIds.length > 0) {
    await prisma.pushDevice
      .deleteMany({ where: { id: { in: expiredIds } } })
      .catch(() => {});
  }

  return { sentCount, attemptedCount: ordered.length };
}

export type SpheraAlertCategory = "studyReminders" | "generationReady" | "weeklyQuota";

export interface DeliverSpheraAlertInput {
  userId: number;
  category: SpheraAlertCategory;
  title: string;
  body: string;
  url?: string;
  tag?: string;
  /** If true and push reaches 0 devices, send a Resend/SMTP email fallback. */
  emailFallback?: boolean;
  emailSubject?: string;
  emailCtaLabel?: string;
}

/**
 * Adaptive multi-channel cascade for Sphera:
 *   1. Check user's Sphera notification preference for `category`.
 *   2. Deliver via native Android/iOS Push (FCM) and/or Web Push (iOS 16.4+ PWA / Desktop).
 *   3. If `emailFallback` is enabled and no push device was reached, fall back to Email.
 */
export async function deliverSpheraAlert(
  input: DeliverSpheraAlertInput,
): Promise<{ channel: "push" | "email" | "none" }> {
  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: {
      id: true,
      email: true,
      firstName: true,
      username: true,
      isActive: true,
      notificationSetting: true,
    },
  });

  if (!user || !user.isActive) return { channel: "none" };

  const settings = user.notificationSetting;
  const isAllowed =
    input.category === "studyReminders"
      ? (settings?.spheraStudyReminders ?? true)
      : input.category === "generationReady"
        ? (settings?.spheraGenerationReady ?? true)
        : (settings?.spheraWeeklyQuota ?? true);

  if (!isAllowed) return { channel: "none" };

  const pushResult = await sendPushToUser(user.id, PushApp.SPHERA, {
    title: input.title,
    body: input.body,
    url: input.url || "/app",
    tag: input.tag || `sphera-${input.category}`,
  });

  if (pushResult.sentCount > 0) {
    return { channel: "push" };
  }

  if (input.emailFallback && user.email) {
    const emailed = await sendSpheraAlertEmail({
      to: user.email,
      firstName: user.firstName || user.username,
      subject: input.emailSubject || `Sphera · ${input.title}`,
      heading: input.title,
      message: input.body,
      ctaLabel: input.emailCtaLabel || "Ouvrir Sphera",
      path: input.url || "/app",
    });
    if (emailed) return { channel: "email" };
  }

  return { channel: "none" };
}

// ─── CampusSphere Native & Web Push Delivery ────────────────────────────────

export function resolveCampusNotificationUrl(
  type: NotificationType,
  data: Record<string, unknown>,
): string {
  const str = (key: string) => {
    const val = data[key];
    return typeof val === "string" || typeof val === "number" ? String(val).trim() : "";
  };

  switch (type) {
    case NotificationType.MESSAGE: {
      const convId = str("conversation_id");
      return convId ? `/messages?conversation=${encodeURIComponent(convId)}` : "/messages";
    }
    case NotificationType.POST_LIKE:
    case NotificationType.POST_COMMENT:
    case NotificationType.COMMENT_REPLY:
    case NotificationType.MENTION_POST:
    case NotificationType.MENTION_COMMENT: {
      const postId = str("post_id");
      return postId ? `/posts/${encodeURIComponent(postId)}` : "/notifications";
    }
    case NotificationType.SPHERE_INVITATION:
    case NotificationType.SPHERE_JOIN_REQUEST:
    case NotificationType.SPHERE_ANNOUNCEMENT:
    case NotificationType.TASK_ASSIGNED:
    case NotificationType.TASK_COMPLETED:
    case NotificationType.TASK_BLOCKED:
    case NotificationType.TASK_DEADLINE_REMINDER:
    case NotificationType.MILESTONE_REMINDER: {
      const sphereId = str("sphere_id");
      return sphereId ? `/spheres/${encodeURIComponent(sphereId)}` : "/spheres";
    }
    case NotificationType.RESOURCE_SHARED: {
      const resourceId = str("resource_id");
      return resourceId ? `/resources/${encodeURIComponent(resourceId)}` : "/resources";
    }
    case NotificationType.NEW_EVENT:
    case NotificationType.EVENT_REMINDER: {
      const eventId = str("event_id");
      return eventId ? `/events/${encodeURIComponent(eventId)}` : "/events";
    }
    case NotificationType.CONNECTION_REQUEST:
    case NotificationType.CONNECTION_ACCEPTED:
      return "/connections";
    default:
      return "/notifications";
  }
}

export async function deliverCampusNotificationPush(input: {
  recipientId: number;
  type: NotificationType;
  title: string;
  message: string;
  data?: Record<string, unknown>;
}): Promise<{ sentCount: number; attemptedCount: number }> {
  const user = await prisma.user.findUnique({
    where: { id: input.recipientId },
    select: {
      id: true,
      isActive: true,
      notificationSetting: true,
    },
  });

  if (!user || !user.isActive) return { sentCount: 0, attemptedCount: 0 };

  const settings = user.notificationSetting;
  let allowed = true;
  switch (input.type) {
    case NotificationType.POST_LIKE:
      allowed = settings?.pushPostLikes ?? true;
      break;
    case NotificationType.POST_COMMENT:
    case NotificationType.COMMENT_REPLY:
    case NotificationType.MENTION_POST:
    case NotificationType.MENTION_COMMENT:
      allowed = settings?.pushPostComments ?? true;
      break;
    case NotificationType.SPHERE_INVITATION:
    case NotificationType.SPHERE_JOIN_REQUEST:
    case NotificationType.SPHERE_ANNOUNCEMENT:
      allowed = settings?.pushSphereInvitations ?? true;
      break;
    case NotificationType.TASK_ASSIGNED:
    case NotificationType.TASK_COMPLETED:
    case NotificationType.TASK_BLOCKED:
    case NotificationType.TASK_DEADLINE_REMINDER:
    case NotificationType.MILESTONE_REMINDER:
      allowed = settings?.pushTaskAssignments ?? true;
      break;
    case NotificationType.MESSAGE:
      allowed = settings?.pushMessages ?? true;
      break;
    case NotificationType.SYSTEM:
    case NotificationType.VERIFICATION_STATUS:
      allowed = settings?.systemUpdates ?? true;
      break;
    default:
      allowed = true;
  }

  if (!allowed) {
    console.info(`[push][campus] skipped by user setting: user=${user.id} type=${input.type}`);
    return { sentCount: 0, attemptedCount: 0 };
  }

  const dataRecord = input.data ?? {};
  const url = resolveCampusNotificationUrl(input.type, dataRecord);

  const result = await sendPushToUser(user.id, PushApp.CAMPUS, {
    title: input.title,
    body: input.message,
    url,
    tag: `campus-${input.type.toLowerCase()}`,
    data: {
      type: input.type.toLowerCase(),
    },
  });
  console.info(
    `[push][campus] user=${user.id} type=${input.type} sent=${result.sentCount}/${result.attemptedCount}`,
  );
  return result;
}
