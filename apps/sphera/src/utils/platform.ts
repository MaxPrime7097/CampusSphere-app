/**
 * Device, OS, PWA standalone, Capacitor native, and In-App Browser detection.
 *
 * Pure helpers accepting an optional User-Agent string so they are deterministic
 * and easy to unit-test.
 */

export type DeviceOS = 'ios' | 'android' | 'desktop';

export type InAppBrowserName =
  | 'TikTok'
  | 'Instagram'
  | 'Snapchat'
  | 'Facebook'
  | 'WhatsApp'
  | 'LinkedIn'
  | 'X';

export interface PlatformInfo {
  os: DeviceOS;
  isStandalone: boolean;
  isCapacitorNative: boolean;
  isIOSSafari: boolean;
  inAppBrowser: InAppBrowserName | null;
}

function getUA(ua?: string): string {
  if (typeof ua === 'string') return ua;
  if (typeof navigator !== 'undefined') return navigator.userAgent || '';
  return '';
}

export function detectOS(ua?: string, maxTouchPoints?: number): DeviceOS {
  const agent = getUA(ua);
  const touchPoints =
    typeof maxTouchPoints === 'number'
      ? maxTouchPoints
      : typeof navigator !== 'undefined'
        ? navigator.maxTouchPoints || 0
        : 0;

  if (/iPhone|iPad|iPod/i.test(agent)) return 'ios';
  // iPadOS 13+ reports Macintosh with touch points > 1
  if (/Macintosh/i.test(agent) && touchPoints > 1) return 'ios';
  if (/Android/i.test(agent)) return 'android';
  return 'desktop';
}

export function detectInAppBrowser(ua?: string): InAppBrowserName | null {
  const agent = getUA(ua);
  if (!agent) return null;

  if (/BytedanceWebview|musical_ly|TikTok/i.test(agent)) return 'TikTok';
  if (/Instagram/i.test(agent)) return 'Instagram';
  if (/Snapchat/i.test(agent)) return 'Snapchat';
  if (/FBAN|FBAV|FB_IAB|FBIOS|Messenger/i.test(agent)) return 'Facebook';
  if (/WhatsApp/i.test(agent)) return 'WhatsApp';
  if (/LinkedInApp/i.test(agent)) return 'LinkedIn';
  if (/Twitter|X-Client/i.test(agent)) return 'X';

  return null;
}

export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap && typeof cap.isNativePlatform === 'function') {
    try {
      return Boolean(cap.isNativePlatform());
    } catch {
      return false;
    }
  }
  return window.location.protocol === 'capacitor:';
}

export function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  if (isCapacitorNative()) return true;

  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;

  if (typeof window.matchMedia === 'function') {
    if (window.matchMedia('(display-mode: standalone)').matches) return true;
    if (window.matchMedia('(display-mode: fullscreen)').matches) return true;
  }

  return false;
}

export function isIOSSafari(ua?: string, maxTouchPoints?: number): boolean {
  if (detectOS(ua, maxTouchPoints) !== 'ios') return false;
  if (detectInAppBrowser(ua)) return false;

  const agent = getUA(ua);
  const isWebKit = /WebKit/i.test(agent);
  const isThirdPartyBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(agent);
  return isWebKit && !isThirdPartyBrowser;
}

export function getPlatformInfo(): PlatformInfo {
  return {
    os: detectOS(),
    isStandalone: isStandaloneMode(),
    isCapacitorNative: isCapacitorNative(),
    isIOSSafari: isIOSSafari(),
    inAppBrowser: detectInAppBrowser(),
  };
}
