import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowClockwise, X } from '@phosphor-icons/react';

const CHECK_INTERVAL_MS = 5 * 60 * 1000;
const FOCUS_THROTTLE_MS = 90 * 1000;
const PRELOAD_RELOAD_KEY = 'sphera_preload_reload_at';
const CURRENT_BUILD_ID = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : '';

export function AppUpdatePrompt() {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en');

  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [latestBuildId, setLatestBuildId] = useState(CURRENT_BUILD_ID);
  const [dismissedBuildId, setDismissedBuildId] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);

  const lastCheckAtRef = useRef<number>(0);

  const checkVersion = useCallback(async (force = false) => {
    if (import.meta.env.DEV || !CURRENT_BUILD_ID) return;

    const now = Date.now();
    if (!force && now - lastCheckAtRef.current < FOCUS_THROTTLE_MS) return;
    lastCheckAtRef.current = now;

    try {
      const res = await fetch(`/version.json?t=${now}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) return;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return;

      const data = (await res.json()) as { buildId?: string };
      if (data?.buildId && data.buildId !== CURRENT_BUILD_ID) {
        setLatestBuildId(data.buildId);
        setUpdateAvailable(true);
      }
    } catch {
      // Ignore offline / network errors
    }
  }, []);

  useEffect(() => {
    if (import.meta.env.DEV) return;

    const initialTimer = window.setTimeout(() => {
      void checkVersion(true);
    }, 15_000);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkVersion(true);
      }
    }, CHECK_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') void checkVersion(false);
    };
    const handleFocus = () => {
      void checkVersion(false);
    };
    const handlePreloadError = (event: Event) => {
      const lastReload = Number(sessionStorage.getItem(PRELOAD_RELOAD_KEY) || '0');
      if (Date.now() - lastReload > 30_000) {
        event.preventDefault();
        sessionStorage.setItem(PRELOAD_RELOAD_KEY, String(Date.now()));
        window.location.reload();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('vite:preloadError', handlePreloadError);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('vite:preloadError', handlePreloadError);
    };
  }, [checkVersion]);

  const handleUpdate = async () => {
    if (isUpdating) return;
    setIsUpdating(true);
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
    } catch {
      // Best-effort cache cleanup
    }
    window.location.reload();
  };

  if (!updateAvailable || dismissedBuildId === latestBuildId) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-3 right-3 sm:left-auto sm:right-5 sm:bottom-5 z-[70] max-w-sm ml-auto"
    >
      <div className="flex items-start gap-3 rounded-2xl border border-white/15 bg-zinc-950/95 backdrop-blur-md p-3.5 shadow-2xl text-zinc-100">
        <div className="h-9 w-9 rounded-xl bg-sphera-green/15 text-sphera-green flex items-center justify-center shrink-0">
          <ArrowClockwise className={`h-4 w-4 ${isUpdating ? 'animate-spin' : ''}`} weight="bold" />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight">
            {isEn ? 'New version available' : 'Nouvelle version disponible'}
          </p>
          <p className="text-xs text-zinc-400 mt-0.5 leading-snug">
            {isEn
              ? 'Refresh to get the latest Sphera updates.'
              : 'Actualisez pour profiter des dernières améliorations de Sphera.'}
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={handleUpdate}
              disabled={isUpdating}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-sphera-green text-black font-semibold text-xs hover:brightness-110 transition disabled:opacity-60 cursor-pointer"
            >
              <ArrowClockwise className={`h-3.5 w-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
              {isUpdating
                ? isEn
                  ? 'Updating...'
                  : 'Mise à jour...'
                : isEn
                  ? 'Update'
                  : 'Mettre à jour'}
            </button>
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => setDismissedBuildId(latestBuildId)}
              className="h-8 px-2.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
            >
              {isEn ? 'Later' : 'Plus tard'}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDismissedBuildId(latestBuildId)}
          disabled={isUpdating}
          aria-label={isEn ? 'Later' : 'Plus tard'}
          className="text-zinc-400 hover:text-zinc-100 transition-colors p-1 -m-1 rounded-lg cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
