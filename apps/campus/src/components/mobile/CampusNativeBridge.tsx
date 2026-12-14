import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  closeExternalBrowser,
  decodeSharedFilePayload,
  exitNativeApp,
  hideNativeSplash,
  initNativePush,
  isNativePlatform,
  parseIncomingDeepLink,
  setPendingSharedFile,
  subscribeNativeAppEvents,
  syncNativeStatusBar,
  type IncomingSharedFilePayload,
} from "@cs/mobile";
import { useAuth } from "@/contexts/AuthContext";
import { exchangeSsoCode } from "@/services/api";
import { registerCampusNativeFcmToken } from "@/services/pushNotifications";
import { useToast } from "@/hooks/use-toast";

const ROOT_EXIT_PATHS = new Set(["/", "/home", "/login"]);

/**
 * Coordinates native Capacitor Android/iOS capabilities & bidirectional SSO
 * without bloating Web builds:
 *   - StatusBar theme sync & SplashScreen hide
 *   - Incoming `?sso_code=...` exchange (Web + Verified App Links + `campussphere://`)
 *   - Android Hardware Back button (closes open overlays first, double-tap to exit at root)
 *   - Android `ACTION_SEND` Share Target (WhatsApp / Files PDF & images → `/resources`)
 *   - Native FCM push token registration (`app: "campus"`) & tap-to-navigate
 */
export function CampusNativeBridge() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated, isLoading, refreshUser } = useAuth();
  const { toast } = useToast();
  const lastBackPressRef = useRef<number>(0);
  const pathnameRef = useRef<string>(location.pathname);
  const handledSsoCodesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    pathnameRef.current = location.pathname;
  }, [location.pathname]);

  // 1. Native shell startup: status bar & splash screen hide + live dark-mode sync
  useEffect(() => {
    if (!isNativePlatform()) return;

    const applyBarTheme = () => {
      const isDark = document.documentElement.classList.contains("dark");
      void syncNativeStatusBar(isDark ? "dark" : "light", {
        light: "#FFFFFF",
        dark: "#09090B",
      });
    };

    applyBarTheme();

    const observer = new MutationObserver(applyBarTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    const splashTimer = window.setTimeout(() => {
      void hideNativeSplash();
    }, 150);

    return () => {
      observer.disconnect();
      window.clearTimeout(splashTimer);
    };
  }, []);

  // 2. Web / Initial URL `?sso_code=...` exchange (Sphera → CampusSphere SSO handoff)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const ssoCode = params.get("sso_code");
    if (!ssoCode || handledSsoCodesRef.current.has(ssoCode)) return;
    handledSsoCodesRef.current.add(ssoCode);

    params.delete("sso_code");
    const cleanQs = params.toString();
    const cleanTarget = `${location.pathname || "/"}${cleanQs ? `?${cleanQs}` : ""}${location.hash || ""}`;

    void exchangeSsoCode(ssoCode)
      .then(() => refreshUser())
      .then(() => {
        navigate(cleanTarget === "/login" ? "/" : cleanTarget, { replace: true });
      })
      .catch((err) => {
        console.warn("[campus-mobile] URL sso_code exchange failed:", err);
        navigate(cleanTarget, { replace: true });
      });
  }, [location.hash, location.pathname, location.search, navigate, refreshUser]);

  // 3. App Links (`https://campussphere.app/...`), `campussphere://` deep links, and Back button
  useEffect(() => {
    if (!isNativePlatform()) return;

    return subscribeNativeAppEvents({
      onUrlOpen: (rawUrl) => {
        const parsed = parseIncomingDeepLink(rawUrl, "/");
        if (!parsed) return;

        if (parsed.ssoCode) {
          if (handledSsoCodesRef.current.has(parsed.ssoCode)) return;
          handledSsoCodesRef.current.add(parsed.ssoCode);

          void closeExternalBrowser();
          const destination =
            !parsed.path || parsed.path === "/home" || parsed.path.startsWith("/login")
              ? "/"
              : parsed.path;

          void exchangeSsoCode(parsed.ssoCode)
            .then(() => refreshUser())
            .then(() => {
              navigate(destination, { replace: true });
            })
            .catch((err) => {
              console.warn("[campus-mobile] Native SSO code exchange failed:", err);
              navigate("/login", { replace: true });
            });
          return;
        }

        navigate(parsed.path === "/home" ? "/" : parsed.path);
      },
      onBackButton: (canGoBack) => {
        // First try to dismiss any open Radix modal/drawer/sheet cleanly
        const openDialog = document.querySelector(
          '[role="dialog"][data-state="open"], [data-vaul-drawer][data-state="open"]',
        );
        if (openDialog) {
          document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
          return;
        }

        if (canGoBack && !ROOT_EXIT_PATHS.has(pathnameRef.current)) {
          navigate(-1);
          return;
        }

        const now = Date.now();
        if (now - lastBackPressRef.current < 2000) {
          void exitNativeApp();
        } else {
          lastBackPressRef.current = now;
          toast({
            description: "Appuyez à nouveau pour quitter CampusSphere",
            duration: 1800,
          });
        }
      },
    });
  }, [navigate, refreshUser, toast]);

  // 4. Android Share Target (`ACTION_SEND` forwarded by MainActivity.java)
  useEffect(() => {
    const handleIncomingShare = (event: Event) => {
      const detail = (event as CustomEvent<IncomingSharedFilePayload>).detail;
      if (!detail?.base64) return;
      try {
        const file = decodeSharedFilePayload(detail);
        setPendingSharedFile(file);
        navigate("/resources", { state: { fromAndroidShare: true, sharedAt: Date.now() } });
      } catch (err) {
        console.warn("[campus-mobile] Failed to decode shared file:", err);
      }
    };

    window.addEventListener("campus:shared-file", handleIncomingShare);
    return () => window.removeEventListener("campus:shared-file", handleIncomingShare);
  }, [navigate]);

  // 5. Native FCM Push Registration once auth session is verified (avoid expired-JWT race on cold start)
  useEffect(() => {
    if (!isNativePlatform() || isLoading || !isAuthenticated || !user?.id) return;

    let cleanup = () => {};
    void initNativePush({
      channel: {
        id: "campus_default",
        name: "CampusSphere",
        description: "Messages, commentaires, sphères et activités CampusSphere",
      },
      onToken: async (token, platform) => {
        try {
          await registerCampusNativeFcmToken(token, platform);
        } catch (err) {
          console.warn("[campus-mobile] Failed to register FCM token:", err);
        }
      },
      onNotificationTap: (targetUrl) => {
        navigate(targetUrl);
      },
      onForegroundNotification: (notif) => {
        if (!notif.title && !notif.body) return;
        toast({
          title: notif.title || "CampusSphere",
          description: notif.body,
          duration: 4500,
        });
      },
    }).then((fn) => {
      cleanup = fn;
    });

    return () => cleanup();
  }, [isAuthenticated, isLoading, navigate, toast, user?.id]);

  return null;
}
