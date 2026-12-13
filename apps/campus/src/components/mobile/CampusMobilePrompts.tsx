import { useEffect, useState } from "react";
import { Bell, CloudSlash, DownloadSimple, X } from "@phosphor-icons/react";
import { getNativePlatform, isNativePlatform, openExternalUrl } from "@cs/mobile";
import { useAuth } from "@/contexts/AuthContext";
import { APP_VERSION } from "@/lib/appVersion";
import { useCampusPushNotifications } from "@/hooks/useCampusPushNotifications";

interface AndroidReleaseManifest {
  version: string;
  apkUrl: string;
  releaseNotes?: string;
}

const PUSH_DISMISSED_KEY = "campus_push_banner_dismissed_v1";
const UPDATE_DISMISSED_PREFIX = "campus_apk_update_dismissed_";

function compareSemver(a: string, b: string): number {
  const pa = a.split(".").map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  }
  return 0;
}

export function CampusMobilePrompts() {
  const { isAuthenticated } = useAuth();
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== "undefined" && !navigator.onLine,
  );
  const [apkUpdate, setApkUpdate] = useState<AndroidReleaseManifest | null>(null);
  const [pushDismissed, setPushDismissed] = useState(() => {
    try {
      return localStorage.getItem(PUSH_DISMISSED_KEY) === "1";
    } catch {
      return false;
    }
  });

  const push = useCampusPushNotifications(isAuthenticated && !isNativePlatform());

  // 1. Offline / Online detection
  useEffect(() => {
    const onOffline = () => setIsOffline(true);
    const onOnline = () => setIsOffline(false);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  // 2. Native Android APK update check via /android-release.json
  useEffect(() => {
    if (!isNativePlatform() || getNativePlatform() !== "android") return;
    let cancelled = false;

    const checkUpdate = async () => {
      try {
        const res = await fetch(`https://campussphere.app/android-release.json?t=${Date.now()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as AndroidReleaseManifest;
        if (cancelled || !data?.version || !data?.apkUrl) return;
        if (compareSemver(data.version, APP_VERSION) > 0) {
          const dismissedKey = `${UPDATE_DISMISSED_PREFIX}${data.version}`;
          if (localStorage.getItem(dismissedKey) !== "1") {
            setApkUpdate(data);
          }
        }
      } catch {
        // ignore network errors during update check
      }
    };

    const timer = window.setTimeout(() => {
      void checkUpdate();
    }, 3500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const dismissPush = () => {
    setPushDismissed(true);
    try {
      localStorage.setItem(PUSH_DISMISSED_KEY, "1");
    } catch {
      // ignore
    }
  };

  const dismissUpdate = () => {
    if (!apkUpdate) return;
    try {
      localStorage.setItem(`${UPDATE_DISMISSED_PREFIX}${apkUpdate.version}`, "1");
    } catch {
      // ignore
    }
    setApkUpdate(null);
  };

  const showPushBanner =
    isAuthenticated && !isNativePlatform() && !pushDismissed && push.state === "prompt";

  return (
    <>
      {isOffline && (
        <div
          role="status"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[120] flex items-center gap-2 rounded-full bg-zinc-900/95 text-white border border-white/10 px-4 py-2 text-xs font-medium shadow-lg backdrop-blur-md"
        >
          <CloudSlash className="h-4 w-4 text-[#FF9800] shrink-0" />
          <span>Mode hors-ligne — certaines données peuvent ne pas être à jour.</span>
        </div>
      )}

      {apkUpdate && (
        <div className="fixed bottom-20 md:bottom-5 left-4 right-4 md:left-auto md:right-5 md:max-w-sm z-[115] rounded-2xl border border-[#FF9800]/30 bg-card/95 backdrop-blur-md p-4 shadow-2xl">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-xl bg-[#FF9800]/15 text-[#FF9800] flex items-center justify-center shrink-0">
              <DownloadSimple className="h-5 w-5" weight="bold" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-foreground">
                Mise à jour CampusSphere v{apkUpdate.version}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                {apkUpdate.releaseNotes || "Une nouvelle version Android est disponible."}
              </p>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void openExternalUrl(apkUpdate.apkUrl)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF9800] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#e68900] transition-colors"
                >
                  <DownloadSimple className="h-3.5 w-3.5" weight="bold" />
                  Mettre à jour
                </button>
                <button
                  type="button"
                  onClick={dismissUpdate}
                  className="rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                >
                  Plus tard
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissUpdate}
              aria-label="Fermer"
              className="text-muted-foreground hover:text-foreground p-1"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {showPushBanner && !apkUpdate && (
        <div className="fixed bottom-20 md:bottom-5 left-4 right-4 md:left-auto md:right-5 md:max-w-sm z-[110] rounded-2xl border border-border/70 bg-card/95 backdrop-blur-md p-3.5 shadow-xl">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-xl bg-[#FF9800]/15 text-[#FF9800] flex items-center justify-center shrink-0">
              <Bell className="h-4 w-4" weight="fill" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-foreground">
                Ne rate aucun message ni annale
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Active les alertes push pour tes DM, sphères et réponses sur CampusSphere.
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  disabled={push.isBusy}
                  onClick={() => {
                    void push.enable().then((ok) => {
                      if (ok) dismissPush();
                    });
                  }}
                  className="rounded-lg bg-[#FF9800] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#e68900] disabled:opacity-60 transition-colors"
                >
                  {push.isBusy ? "Activation..." : "Activer"}
                </button>
                <button
                  type="button"
                  onClick={dismissPush}
                  className="rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                >
                  Pas maintenant
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissPush}
              aria-label="Fermer"
              className="text-muted-foreground hover:text-foreground p-1"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
