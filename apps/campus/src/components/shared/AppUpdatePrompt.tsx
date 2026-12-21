import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowClockwise, X } from "@phosphor-icons/react";
import { isNativePlatform } from "@cs/mobile";
import { Button } from "@/components/ui/button";

const CHECK_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const FOCUS_THROTTLE_MS = 90 * 1000; // 90 seconds
const PRELOAD_RELOAD_KEY = "cs_preload_reload_at";
const CURRENT_BUILD_ID = typeof __APP_BUILD_ID__ !== "undefined" ? __APP_BUILD_ID__ : "";

export function AppUpdatePrompt() {
  const { t } = useTranslation("feed");
  const [swNeedRefresh, setSwNeedRefresh] = useState(false);
  const [versionUpdateAvailable, setVersionUpdateAvailable] = useState(false);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const [latestBuildId, setLatestBuildId] = useState<string>(CURRENT_BUILD_ID);
  const [isUpdating, setIsUpdating] = useState(false);

  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const lastCheckAtRef = useRef<number>(0);
  const reloadingRef = useRef(false);
  const userTriggeredUpdateRef = useRef(false);

  const checkForUpdates = useCallback(async (force = false) => {
    if (import.meta.env.DEV || isNativePlatform()) return;

    const now = Date.now();
    if (!force && now - lastCheckAtRef.current < FOCUS_THROTTLE_MS) return;
    lastCheckAtRef.current = now;

    // 1. Trigger browser SW update check when a registration is active
    try {
      await registrationRef.current?.update();
    } catch {
      // Offline or transient error
    }

    // 2. Fallback check against /version.json (covers private mode / Safari / non-SW contexts)
    if (!CURRENT_BUILD_ID) return;
    try {
      const res = await fetch(`/version.json?t=${now}`, {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      });
      if (!res.ok) return;
      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) return;

      const data = (await res.json()) as { buildId?: string };
      if (data?.buildId && data.buildId !== CURRENT_BUILD_ID) {
        setLatestBuildId(data.buildId);
        setVersionUpdateAvailable(true);
      }
    } catch {
      // Ignore network errors while offline
    }
  }, []);

  // Register Service Worker natively (no workbox-window dependency required)
  useEffect(() => {
    if (import.meta.env.DEV || isNativePlatform() || !("serviceWorker" in navigator)) return;

    let cancelled = false;
    let currentReg: ServiceWorkerRegistration | null = null;

    const watchInstallingWorker = (worker: ServiceWorker | null) => {
      if (!worker) return;
      worker.addEventListener("statechange", () => {
        if (worker.state === "installed" && navigator.serviceWorker.controller && !cancelled) {
          setSwNeedRefresh(true);
        }
      });
    };

    const handleUpdateFound = () => {
      if (currentReg) {
        watchInstallingWorker(currentReg.installing);
      }
    };

    const handleControllerChange = () => {
      if (userTriggeredUpdateRef.current && !reloadingRef.current) {
        reloadingRef.current = true;
        window.location.reload();
      }
    };

    navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);

    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        if (cancelled) return;
        currentReg = reg;
        registrationRef.current = reg;

        if (reg.waiting && navigator.serviceWorker.controller) {
          setSwNeedRefresh(true);
        }

        if (reg.installing) {
          watchInstallingWorker(reg.installing);
        }

        reg.addEventListener("updatefound", handleUpdateFound);
      })
      .catch((error) => {
        console.warn("[pwa] Service worker registration error:", error);
      });

    return () => {
      cancelled = true;
      currentReg?.removeEventListener("updatefound", handleUpdateFound);
      navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange);
    };
  }, []);

  // Periodic + focus / visibility checks + stale lazy-chunk recovery
  useEffect(() => {
    if (import.meta.env.DEV || isNativePlatform()) return;

    const initialTimer = window.setTimeout(() => {
      void checkForUpdates(true);
    }, 15_000);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void checkForUpdates(true);
      }
    }, CHECK_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void checkForUpdates(false);
      }
    };

    const handleFocus = () => {
      void checkForUpdates(false);
    };

    // Recover cleanly once if a lazy-loaded JS chunk disappeared after a new prod deploy
    const handlePreloadError = (event: Event) => {
      const lastReload = Number(sessionStorage.getItem(PRELOAD_RELOAD_KEY) || "0");
      if (Date.now() - lastReload > 30_000) {
        event.preventDefault();
        sessionStorage.setItem(PRELOAD_RELOAD_KEY, String(Date.now()));
        window.location.reload();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("vite:preloadError", handlePreloadError);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("vite:preloadError", handlePreloadError);
    };
  }, [checkForUpdates]);

  const updateKey = swNeedRefresh ? `sw-${latestBuildId}` : `ver-${latestBuildId}`;
  const hasUpdate = swNeedRefresh || versionUpdateAvailable;
  const visible = hasUpdate && dismissedKey !== updateKey;

  const handleApplyUpdate = async () => {
    if (isUpdating) return;
    setIsUpdating(true);
    userTriggeredUpdateRef.current = true;

    try {
      const waiting = registrationRef.current?.waiting;
      if (waiting) {
        waiting.postMessage({ type: "SKIP_WAITING" });
        // Safety fallback reload in case controllerchange doesn't fire promptly
        window.setTimeout(() => {
          if (!reloadingRef.current) {
            reloadingRef.current = true;
            window.location.reload();
          }
        }, 1200);
      } else {
        await registrationRef.current?.update().catch(() => {});
        reloadingRef.current = true;
        window.location.reload();
      }
    } catch {
      window.location.reload();
    }
  };

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] left-3 right-3 sm:left-auto sm:right-5 sm:bottom-5 z-[60] max-w-sm ml-auto animate-in fade-in-0 slide-in-from-bottom-4 duration-200"
    >
      <div className="flex items-start gap-3 rounded-2xl border border-border/80 bg-background/95 backdrop-blur-md p-3.5 shadow-xl">
        <div className="h-9 w-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
          <ArrowClockwise className={`h-4 w-4 ${isUpdating ? "animate-spin" : ""}`} weight="bold" />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground leading-tight">
            {t("appUpdate.title", { defaultValue: "Nouvelle version disponible" })}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5 leading-snug">
            {t("appUpdate.description", {
              defaultValue: "Actualisez pour profiter des dernières améliorations.",
            })}
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleApplyUpdate}
              disabled={isUpdating}
              className="h-8 px-3 rounded-lg text-xs font-semibold gap-1.5"
            >
              <ArrowClockwise className={`h-3.5 w-3.5 ${isUpdating ? "animate-spin" : ""}`} />
              {isUpdating
                ? t("appUpdate.updating", { defaultValue: "Mise à jour..." })
                : t("appUpdate.updateNow", { defaultValue: "Mettre à jour" })}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={isUpdating}
              onClick={() => setDismissedKey(updateKey)}
              className="h-8 px-2.5 rounded-lg text-xs text-muted-foreground"
            >
              {t("appUpdate.later", { defaultValue: "Plus tard" })}
            </Button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDismissedKey(updateKey)}
          disabled={isUpdating}
          aria-label={t("appUpdate.later", { defaultValue: "Plus tard" })}
          className="text-muted-foreground hover:text-foreground transition-colors p-1 -m-1 rounded-lg"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
