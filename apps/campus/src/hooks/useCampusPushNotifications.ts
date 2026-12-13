import { useCallback, useEffect, useState } from "react";
import { isNativePlatform } from "@cs/mobile";
import {
  getActiveCampusWebPushSubscription,
  subscribeCampusBrowserToPush,
  unsubscribeCampusBrowserFromPush,
} from "@/services/pushNotifications";

export type CampusPushDeviceState =
  | "native"
  | "subscribed"
  | "prompt"
  | "denied"
  | "ios_safari_needs_pwa"
  | "unsupported";

function isIosSafariNotStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isIos = /iPad|iPhone|iPod/i.test(ua);
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return isIos && !isStandalone;
}

export function useCampusPushNotifications(enabled: boolean) {
  const [state, setState] = useState<CampusPushDeviceState>(() => {
    if (isNativePlatform()) return "native";
    if (isIosSafariNotStandalone()) return "ios_safari_needs_pwa";
    if (typeof window === "undefined" || !("Notification" in window) || !("PushManager" in window)) {
      return "unsupported";
    }
    if (Notification.permission === "denied") return "denied";
    return "prompt";
  });
  const [isBusy, setIsBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    if (isNativePlatform()) {
      setState("native");
      return;
    }
    if (isIosSafariNotStandalone()) {
      setState("ios_safari_needs_pwa");
      return;
    }
    if (typeof window === "undefined" || !("Notification" in window) || !("PushManager" in window)) {
      setState("unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setState("denied");
      return;
    }
    const existing = await getActiveCampusWebPushSubscription();
    setState(existing ? "subscribed" : "prompt");
  }, [enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const enable = useCallback(async () => {
    setIsBusy(true);
    try {
      await subscribeCampusBrowserToPush();
      setState("subscribed");
      return true;
    } catch {
      await refresh();
      return false;
    } finally {
      setIsBusy(false);
    }
  }, [refresh]);

  const disable = useCallback(async () => {
    setIsBusy(true);
    try {
      await unsubscribeCampusBrowserFromPush();
      setState("prompt");
    } finally {
      setIsBusy(false);
    }
  }, []);

  return { state, isBusy, enable, disable, refresh };
}
