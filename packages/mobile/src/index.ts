/**
 * @cs/mobile — Shared Native & Mobile Web Facade for Sphera & CampusSphere.
 *
 * Designed with zero hard runtime dependencies on Capacitor packages so Web/PWA
 * bundles stay tiny while seamlessly activating native Android/iOS plugins
 * whenever running inside a Capacitor shell (`window.Capacitor.Plugins`).
 */

export type NativePlatform = 'android' | 'ios' | 'web';

interface CapacitorPluginRegistry {
  App?: {
    addListener: (
      eventName: 'backButton' | 'appUrlOpen' | 'appStateChange',
      listenerFunc: (data: any) => void,
    ) => Promise<{ remove: () => Promise<void> }> | { remove: () => Promise<void> };
    exitApp: () => Promise<void>;
    getLaunchUrl: () => Promise<{ url?: string } | undefined> | { url?: string } | undefined;
  };
  Browser?: {
    open: (options: { url: string; presentationStyle?: 'fullscreen' | 'popover' }) => Promise<void>;
    close: () => Promise<void>;
  };
  Camera?: {
    getPhoto: (options: {
      quality?: number;
      allowEditing?: boolean;
      resultType: 'base64' | 'uri' | 'dataUrl';
      source?: 'PROMPT' | 'CAMERA' | 'PHOTOS';
    }) => Promise<{ base64String?: string; dataUrl?: string; format?: string }>;
  };
  Filesystem?: {
    writeFile: (options: {
      path: string;
      data: string;
      directory: 'CACHE' | 'DOCUMENTS' | 'DATA';
      recursive?: boolean;
    }) => Promise<{ uri: string }>;
  };
  Haptics?: {
    impact: (options: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void>;
    notification: (options: { type: 'SUCCESS' | 'WARNING' | 'ERROR' }) => Promise<void>;
  };
  MediaSession?: {
    setMetadata: (options: {
      title?: string;
      artist?: string;
      album?: string;
      artwork: Array<{ src: string; sizes?: string; type?: string }>;
    }) => Promise<void>;
    setPlaybackState: (options: {
      playbackState: 'none' | 'paused' | 'playing';
    }) => Promise<void>;
    setPositionState: (options: {
      duration?: number;
      playbackRate?: number;
      position?: number;
    }) => Promise<void>;
    setActionHandler: (
      options: { action: string },
      handler: ((details: { action?: string; seekTime?: number | null }) => void) | null,
    ) => Promise<void> | void;
  };
  Preferences?: {
    get: (options: { key: string }) => Promise<{ value: string | null }>;
    set: (options: { key: string; value: string }) => Promise<void>;
    remove: (options: { key: string }) => Promise<void>;
  };
  PushNotifications?: {
    checkPermissions: () => Promise<{ receive: 'prompt' | 'granted' | 'denied' }>;
    requestPermissions: () => Promise<{ receive: 'prompt' | 'granted' | 'denied' }>;
    register: () => Promise<void>;
    createChannel?: (channel: {
      id: string;
      name: string;
      description?: string;
      importance?: number;
      visibility?: number;
      sound?: string;
      vibration?: boolean;
    }) => Promise<void>;
    addListener: (
      eventName: 'registration' | 'registrationError' | 'pushNotificationReceived' | 'pushNotificationActionPerformed',
      listenerFunc: (data: any) => void,
    ) => Promise<{ remove: () => Promise<void> }> | { remove: () => Promise<void> };
  };
  Share?: {
    share: (options: {
      title?: string;
      text?: string;
      url?: string;
      files?: string[];
      dialogTitle?: string;
    }) => Promise<{ activityType?: string }>;
    canShare?: () => Promise<{ value: boolean }>;
  };
  SplashScreen?: {
    hide: (options?: { fadeOutDuration?: number }) => Promise<void>;
  };
  StatusBar?: {
    setStyle: (options: { style: 'DARK' | 'LIGHT' | 'DEFAULT' }) => Promise<void>;
    setBackgroundColor: (options: { color: string }) => Promise<void>;
    setOverlaysWebView?: (options: { overlay: boolean }) => Promise<void>;
  };
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: CapacitorPluginRegistry;
}

function getCapacitor(): CapacitorGlobal | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  return cap ?? null;
}

export function isNativePlatform(): boolean {
  const cap = getCapacitor();
  if (cap && typeof cap.isNativePlatform === 'function') {
    try {
      return Boolean(cap.isNativePlatform());
    } catch {
      return false;
    }
  }
  if (typeof window !== 'undefined' && window.location.protocol === 'capacitor:') {
    return true;
  }
  return false;
}

export function getNativePlatform(): NativePlatform {
  const cap = getCapacitor();
  if (cap && typeof cap.getPlatform === 'function') {
    try {
      const p = cap.getPlatform();
      if (p === 'android' || p === 'ios') return p;
    } catch {
      // fall through
    }
  }
  return 'web';
}

function plugins(): CapacitorPluginRegistry {
  return getCapacitor()?.Plugins ?? {};
}

// ─── Persistent Key-Value Storage (survives WebView eviction) ───────────────

export const nativeStorage = {
  async get(key: string): Promise<string | null> {
    const prefs = plugins().Preferences;
    if (isNativePlatform() && prefs) {
      try {
        const res = await prefs.get({ key });
        return res.value ?? null;
      } catch {
        // fallback to localStorage
      }
    }
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },

  async set(key: string, value: string): Promise<void> {
    try {
      localStorage.setItem(key, value);
    } catch {
      // ignore
    }
    const prefs = plugins().Preferences;
    if (isNativePlatform() && prefs) {
      try {
        await prefs.set({ key, value });
      } catch {
        // ignore
      }
    }
  },

  async remove(key: string): Promise<void> {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
    const prefs = plugins().Preferences;
    if (isNativePlatform() && prefs) {
      try {
        await prefs.remove({ key });
      } catch {
        // ignore
      }
    }
  },
};

// ─── Native Share & File Export ─────────────────────────────────────────────

export interface SharePayload {
  title?: string;
  text?: string;
  url?: string;
  dialogTitle?: string;
}

export function canUseNativeShare(): boolean {
  if (isNativePlatform() && Boolean(plugins().Share)) return true;
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') return true;
  return false;
}

export async function shareContent(payload: SharePayload): Promise<'shared' | 'copied' | 'cancelled'> {
  const nativeShare = plugins().Share;
  if (isNativePlatform() && nativeShare) {
    try {
      await nativeShare.share({
        title: payload.title,
        text: payload.text,
        url: payload.url,
        dialogTitle: payload.dialogTitle || payload.title,
      });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: payload.title,
        text: payload.text,
        url: payload.url,
      });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }

  const fallbackText = payload.url || payload.text || '';
  if (fallbackText && typeof navigator !== 'undefined' && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(fallbackText);
      return 'copied';
    } catch {
      return 'cancelled';
    }
  }
  return 'cancelled';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Saves a Blob (e.g. generated PDF) and opens the OS share/save sheet inside Capacitor,
 * or falls back to a standard anchor download in Web/PWA browsers.
 */
export async function saveAndShareBlob(blob: Blob, filename: string): Promise<void> {
  const safeName = filename.replace(/[^\w.-]+/g, '_');
  const fs = plugins().Filesystem;
  const nativeShare = plugins().Share;

  if (isNativePlatform() && fs && nativeShare) {
    const base64 = await blobToBase64(blob);
    const saved = await fs.writeFile({
      path: safeName,
      data: base64,
      directory: 'CACHE',
      recursive: true,
    });
    await nativeShare.share({
      title: safeName,
      files: [saved.uri],
      dialogTitle: safeName,
    });
    return;
  }

  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = safeName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
  }, 1000);
}

// ─── Native Camera Capture (Course / Exam Sheet Scanner) ────────────────────

export async function captureDocumentPhoto(
  source: 'CAMERA' | 'PHOTOS' | 'PROMPT' = 'PROMPT',
): Promise<File | null> {
  const cam = plugins().Camera;
  if (!isNativePlatform() || !cam) return null;

  try {
    const photo = await cam.getPhoto({
      quality: 85,
      allowEditing: false,
      resultType: 'base64',
      source,
    });
    if (!photo.base64String) return null;

    const ext = (photo.format || 'jpeg').toLowerCase();
    const mime = ext === 'png' ? 'image/png' : 'image/jpeg';
    const binary = window.atob(photo.base64String);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new File([bytes], `cours_${Date.now()}.${ext}`, { type: mime });
  } catch {
    return null;
  }
}

// ─── Haptics & Wake Lock ────────────────────────────────────────────────────

export async function triggerHaptic(
  kind: 'light' | 'medium' | 'success' | 'error' = 'light',
): Promise<void> {
  const haptics = plugins().Haptics;
  if (isNativePlatform() && haptics) {
    try {
      if (kind === 'success') {
        await haptics.notification({ type: 'SUCCESS' });
      } else if (kind === 'error') {
        await haptics.notification({ type: 'ERROR' });
      } else {
        await haptics.impact({ style: kind === 'medium' ? 'MEDIUM' : 'LIGHT' });
      }
      return;
    } catch {
      // fall through
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    const pattern = kind === 'error' ? [30, 40, 30] : kind === 'success' ? [15, 25, 15] : 12;
    try {
      navigator.vibrate(pattern);
    } catch {
      // ignore
    }
  }
}

let activeWakeLock: { release: () => Promise<void> } | null = null;

export async function setScreenKeepAwake(enabled: boolean): Promise<void> {
  if (typeof navigator === 'undefined') return;
  const wakeLockApi = (navigator as Navigator & {
    wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
  }).wakeLock;

  if (!wakeLockApi) return;

  try {
    if (enabled && !activeWakeLock) {
      activeWakeLock = await wakeLockApi.request('screen');
    } else if (!enabled && activeWakeLock) {
      await activeWakeLock.release();
      activeWakeLock = null;
    }
  } catch {
    // Wake Lock may be rejected when tab is hidden or unsupported
  }
}

// ─── Status Bar, Splash Screen, External Browser ────────────────────────────

export async function syncNativeStatusBar(
  theme: 'dark' | 'light',
  colors?: { light?: string; dark?: string },
): Promise<void> {
  const sb = plugins().StatusBar;
  if (!isNativePlatform() || !sb) return;
  try {
    await sb.setStyle({ style: theme === 'light' ? 'LIGHT' : 'DARK' });
    await sb.setBackgroundColor({
      color: theme === 'light' ? (colors?.light ?? '#F4FBF7') : (colors?.dark ?? '#0D0E10'),
    });
  } catch {
    // ignore
  }
}

export async function hideNativeSplash(): Promise<void> {
  const splash = plugins().SplashScreen;
  if (!isNativePlatform() || !splash) return;
  try {
    await splash.hide({ fadeOutDuration: 220 });
  } catch {
    // ignore
  }
}

/**
 * Opens an external URL (e.g. CampusSphere SSO handoff or OAuth flow).
 * Inside Capacitor, uses Chrome Custom Tabs / SFSafariViewController (`@capacitor/browser`)
 * or standard window navigation for verified App Links so Android can hand off directly
 * to another installed app (like CampusSphere APK).
 */
export async function openExternalUrl(
  url: string,
  options: { preferAppLinkHandoff?: boolean } = {},
): Promise<void> {
  if (typeof window === 'undefined') return;

  if (options.preferAppLinkHandoff) {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }

  const browser = plugins().Browser;
  if (isNativePlatform() && browser) {
    try {
      await browser.open({ url, presentationStyle: 'fullscreen' });
      return;
    } catch {
      // fall through
    }
  }

  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function closeExternalBrowser(): Promise<void> {
  const browser = plugins().Browser;
  if (isNativePlatform() && browser) {
    try {
      await browser.close();
    } catch {
      // ignore if already closed
    }
  }
}

// ─── App Links, Deep Links & Hardware Back Button ───────────────────────────

export interface ParsedDeepLink {
  path: string;
  ssoCode: string | null;
}

const KNOWN_APP_HOSTS = new Set([
  'sphera.campussphere.app',
  'campussphere.app',
  'www.campussphere.app',
  'localhost',
]);

/**
 * Converts an incoming App Link (`https://sphera.campussphere.app/sessions/abc?sso_code=...`)
 * or custom URL scheme (`sphera://auth/callback?sso_code=...`, `sphera://live/join?code=1234`)
 * into a clean internal React Router path + optional `sso_code`.
 */
export function parseIncomingDeepLink(
  rawUrl: string,
  defaultPath = '/app',
): ParsedDeepLink | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    const ssoCode = parsed.searchParams.get('sso_code');

    // Custom scheme: sphera://sessions/123 or campussphere://auth/callback?sso_code=xxx
    if (parsed.protocol === 'sphera:' || parsed.protocol === 'campussphere:') {
      const hostSegment = parsed.host ? `/${parsed.host}` : '';
      const rawPath = `${hostSegment}${parsed.pathname || ''}` || defaultPath;
      const cleanParams = new URLSearchParams(parsed.searchParams);
      cleanParams.delete('sso_code');
      const qs = cleanParams.toString();

      if (rawPath === '/auth/callback') {
        const next = cleanParams.get('next');
        return {
          path: next && next.startsWith('/') ? next : defaultPath,
          ssoCode,
        };
      }

      return {
        path: `${rawPath}${qs ? `?${qs}` : ''}${parsed.hash || ''}`,
        ssoCode,
      };
    }

    // Standard HTTPS App Link
    if (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      KNOWN_APP_HOSTS.has(parsed.hostname.toLowerCase())
    ) {
      const cleanParams = new URLSearchParams(parsed.searchParams);
      cleanParams.delete('sso_code');
      const qs = cleanParams.toString();
      const pathname = parsed.pathname || defaultPath;
      return {
        path: `${pathname}${qs ? `?${qs}` : ''}${parsed.hash || ''}`,
        ssoCode,
      };
    }

    return null;
  } catch {
    return null;
  }
}

export function subscribeNativeAppEvents(handlers: {
  onUrlOpen?: (url: string) => void;
  onBackButton?: (canGoBack: boolean) => void;
}): () => void {
  const app = plugins().App;
  if (!isNativePlatform() || !app) return () => {};

  type ListenerResult = Promise<{ remove?: () => unknown }> | { remove?: () => unknown };
  const removers: ListenerResult[] = [];

  if (handlers.onUrlOpen) {
    const cb = handlers.onUrlOpen;
    try {
      removers.push(app.addListener('appUrlOpen', (event) => event?.url && cb(event.url)));
    } catch {
      // ignore plugin registration failure
    }
    // Check cold-start launch URL once
    try {
      void Promise.resolve(app.getLaunchUrl())
        .then((launch) => {
          if (launch?.url) cb(launch.url);
        })
        .catch(() => {});
    } catch {
      // ignore
    }
  }

  if (handlers.onBackButton) {
    const cb = handlers.onBackButton;
    try {
      removers.push(app.addListener('backButton', (event) => cb(Boolean(event?.canGoBack))));
    } catch {
      // ignore
    }
  }

  return () => {
    for (const p of removers) {
      void Promise.resolve(p)
        .then((handle) => handle?.remove?.())
        .catch(() => {});
    }
  };
}

export async function exitNativeApp(): Promise<void> {
  const app = plugins().App;
  if (isNativePlatform() && app) {
    try {
      await app.exitApp();
    } catch {
      // ignore
    }
  }
}

// ─── Native FCM Push Notifications (Android / iOS Capacitor) ────────────────

export async function initNativePush(handlers: {
  onToken: (token: string, platform: 'android' | 'ios') => void | Promise<void>;
  onNotificationTap?: (url: string) => void;
  onForegroundNotification?: (notification: {
    title?: string;
    body?: string;
    url?: string;
  }) => void;
  channel?: {
    id: string;
    name: string;
    description?: string;
  };
}): Promise<() => void> {
  const push = plugins().PushNotifications;
  const platform = getNativePlatform();
  if (!isNativePlatform() || !push || platform === 'web') return () => {};

  type ListenerResult = Promise<{ remove?: () => unknown }> | { remove?: () => unknown };
  const removers: ListenerResult[] = [];

  try {
    removers.push(
      push.addListener('registration', (tokenData: { value?: string }) => {
        if (tokenData?.value) {
          void handlers.onToken(tokenData.value, platform);
        }
      }),
    );

    if (handlers.onNotificationTap) {
      const onTap = handlers.onNotificationTap;
      removers.push(
        push.addListener('pushNotificationActionPerformed', (action: any) => {
          const url = action?.notification?.data?.url;
          if (typeof url === 'string' && url.startsWith('/')) {
            onTap(url);
          }
        }),
      );
    }

    if (handlers.onForegroundNotification) {
      const onFg = handlers.onForegroundNotification;
      removers.push(
        push.addListener('pushNotificationReceived', (notification: any) => {
          const url = notification?.data?.url;
          onFg({
            title: typeof notification?.title === 'string' ? notification.title : undefined,
            body: typeof notification?.body === 'string' ? notification.body : undefined,
            url: typeof url === 'string' && url.startsWith('/') ? url : undefined,
          });
        }),
      );
    }
  } catch {
    // ignore listener errors
  }

  try {
    if (platform === 'android' && typeof push.createChannel === 'function') {
      const ch = handlers.channel ?? {
        id: 'sphera_default',
        name: 'Sphera',
        description: 'Rappels de révision et notifications de générations Sphera',
      };
      await Promise.resolve(
        push.createChannel({
          id: ch.id,
          name: ch.name,
          description: ch.description,
          importance: 4,
          visibility: 1,
          sound: 'default',
          vibration: true,
        }),
      ).catch(() => {});
    }

    let perm = await Promise.resolve(push.checkPermissions());
    if (perm.receive === 'prompt') {
      perm = await Promise.resolve(push.requestPermissions());
    }
    if (perm.receive === 'granted') {
      await Promise.resolve(push.register());
    }
  } catch {
    // Permission denied or FCM not configured yet
  }

  return () => {
    for (const p of removers) {
      void Promise.resolve(p)
        .then((handle) => handle?.remove?.())
        .catch(() => {});
    }
  };
}

// ─── Native Media Session (Android Lockscreen Controls & Foreground Audio) ──

export interface NativeMediaMetadata {
  title: string;
  artist: string;
  album: string;
  artwork: Array<{ src: string; sizes?: string; type?: string }>;
}

export interface NativeMediaActionHandlers {
  play?: () => void;
  pause?: () => void;
  stop?: () => void;
  seekbackward?: () => void;
  seekforward?: () => void;
  seekto?: (seekTime: number) => void;
}

export function hasNativeMediaSession(): boolean {
  return isNativePlatform() && getNativePlatform() === 'android' && Boolean(plugins().MediaSession);
}

export async function syncNativeMediaMetadata(meta: NativeMediaMetadata): Promise<void> {
  const ms = plugins().MediaSession;
  if (!hasNativeMediaSession() || !ms) return;
  try {
    await Promise.resolve(ms.setMetadata(meta));
  } catch {
    // Ignore artwork fetch or plugin errors
  }
}

export async function syncNativeMediaPlaybackState(
  playbackState: 'none' | 'paused' | 'playing',
): Promise<void> {
  const ms = plugins().MediaSession;
  if (!hasNativeMediaSession() || !ms) return;
  try {
    await Promise.resolve(ms.setPlaybackState({ playbackState }));
  } catch {
    // Ignore
  }
}

export async function syncNativeMediaPosition(options: {
  duration: number;
  position: number;
  playbackRate: number;
}): Promise<void> {
  const ms = plugins().MediaSession;
  if (!hasNativeMediaSession() || !ms) return;
  if (!Number.isFinite(options.duration) || options.duration <= 0) return;
  try {
    await Promise.resolve(
      ms.setPositionState({
        duration: options.duration,
        position: Math.max(0, Math.min(options.position, options.duration)),
        playbackRate: options.playbackRate || 1,
      }),
    );
  } catch {
    // Ignore
  }
}

export function bindNativeMediaSessionHandlers(handlers: NativeMediaActionHandlers): void {
  const ms = plugins().MediaSession;
  if (!hasNativeMediaSession() || !ms) return;

  const register = (action: string, cb: ((details: { seekTime?: number | null }) => void) | null) => {
    try {
      void Promise.resolve(ms.setActionHandler({ action }, cb)).catch(() => {});
    } catch {
      // Ignore unsupported actions
    }
  };

  if (handlers.play) register('play', () => handlers.play?.());
  if (handlers.pause) register('pause', () => handlers.pause?.());
  if (handlers.stop) register('stop', () => handlers.stop?.());
  if (handlers.seekbackward) register('seekbackward', () => handlers.seekbackward?.());
  if (handlers.seekforward) register('seekforward', () => handlers.seekforward?.());
  if (handlers.seekto) {
    register('seekto', (details) => {
      if (typeof details?.seekTime === 'number' && Number.isFinite(details.seekTime)) {
        handlers.seekto?.(details.seekTime);
      }
    });
  }
}

// ─── Incoming Android Share Target Bridge (WhatsApp / Files → Sphera) ───────

export interface IncomingSharedFilePayload {
  name: string;
  mimeType: string;
  base64: string;
}

let pendingSharedFile: File | null = null;

export function decodeSharedFilePayload(payload: IncomingSharedFilePayload): File {
  const binary = window.atob(payload.base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], payload.name || `document_${Date.now()}.pdf`, {
    type: payload.mimeType || 'application/pdf',
  });
}

export function setPendingSharedFile(file: File | null): void {
  pendingSharedFile = file;
}

export function consumePendingSharedFile(): File | null {
  const file = pendingSharedFile;
  pendingSharedFile = null;
  return file;
}
