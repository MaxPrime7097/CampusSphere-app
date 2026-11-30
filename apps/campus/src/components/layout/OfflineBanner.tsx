import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { WifiSlash as WifiOff, ArrowClockwise as RefreshCw } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";

export function OfflineBanner() {
  const { t } = useTranslation("navigation");
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 top-[max(4rem,calc(env(safe-area-inset-top,0px)+3.75rem))] md:top-auto md:bottom-6 z-50 px-3 sm:px-4 flex justify-center pointer-events-none"
    >
      <div className="pointer-events-auto w-full max-w-md md:w-auto flex items-center justify-between md:justify-start gap-3 px-3.5 py-2.5 md:px-4 md:py-2 rounded-2xl md:rounded-full bg-card/95 backdrop-blur-md text-foreground border border-destructive/30 shadow-lg text-xs font-medium campus-animate-slide-up">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 md:h-6 md:w-6 shrink-0 items-center justify-center rounded-full bg-destructive/15 text-destructive">
            <WifiOff className="h-4 w-4 md:h-3.5 md:w-3.5" aria-hidden="true" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-semibold md:font-medium leading-tight truncate">
              {t("offline.connectionLost")}
            </span>
            <span className="text-[11px] text-muted-foreground leading-tight md:hidden">
              {t("offline.subtitle")}
            </span>
          </div>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-9 md:h-8 px-3 md:px-2.5 text-xs md:text-[11px] font-medium shrink-0 rounded-xl md:rounded-full"
          onClick={() => window.location.reload()}
        >
          <RefreshCw className="h-3.5 w-3.5 md:h-3 md:w-3 mr-1.5" aria-hidden="true" />
          {t("offline.refresh")}
        </Button>
      </div>
    </div>
  );
}
