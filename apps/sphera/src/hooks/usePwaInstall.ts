import { useCallback, useEffect, useState } from 'react';
import { getPlatformInfo, type PlatformInfo } from '../utils/platform';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

const INSTALL_DISMISSED_KEY = 'sphera_pwa_install_dismissed_at';
const INAPP_DISMISSED_KEY = 'sphera_inapp_banner_dismissed';
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// Module-level capture so the event is never missed even if it fires before mount
let deferredPromptGlobal: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    deferredPromptGlobal = e as BeforeInstallPromptEvent;
    promptListeners.forEach((cb) => cb());
  });
  window.addEventListener('appinstalled', () => {
    deferredPromptGlobal = null;
    promptListeners.forEach((cb) => cb());
  });
}

function isInstallDismissedRecently(): boolean {
  try {
    const raw = localStorage.getItem(INSTALL_DISMISSED_KEY);
    if (!raw) return false;
    return Date.now() - Number(raw) < DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function openInstallAppGuide() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sphera:open-install-guide'));
  }
}

export function usePwaInstall() {
  const [platform, setPlatform] = useState<PlatformInfo>(() => getPlatformInfo());
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    deferredPromptGlobal,
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => platform.isStandalone);
  const [installDismissed, setInstallDismissed] = useState<boolean>(() =>
    isInstallDismissedRecently(),
  );
  const [inAppDismissed, setInAppDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(INAPP_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const syncPrompt = () => {
      setDeferredPrompt(deferredPromptGlobal);
      const next = getPlatformInfo();
      setPlatform(next);
      if (next.isStandalone) setIsInstalled(true);
    };

    promptListeners.add(syncPrompt);

    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('appinstalled', handleInstalled);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      promptListeners.delete(syncPrompt);
      window.removeEventListener('appinstalled', handleInstalled);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const triggerNativeInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        deferredPromptGlobal = null;
        setDeferredPrompt(null);
        setIsInstalled(true);
      }
      return choice.outcome;
    } catch {
      return 'unavailable';
    }
  }, [deferredPrompt]);

  const dismissInstall = useCallback(() => {
    setInstallDismissed(true);
    try {
      localStorage.setItem(INSTALL_DISMISSED_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const dismissInAppBanner = useCallback(() => {
    setInAppDismissed(true);
    try {
      sessionStorage.setItem(INAPP_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  return {
    ...platform,
    isOnline,
    isInstalled,
    canPromptNative: Boolean(deferredPrompt) && !isInstalled,
    installDismissed,
    inAppDismissed,
    triggerNativeInstall,
    dismissInstall,
    dismissInAppBanner,
  };
}
