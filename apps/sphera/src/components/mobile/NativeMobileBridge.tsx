import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  closeExternalBrowser,
  decodeSharedFilePayload,
  exitNativeApp,
  hideNativeSplash,
  initNativePush,
  isNativePlatform,
  parseIncomingDeepLink,
  setScreenKeepAwake,
  subscribeNativeAppEvents,
  syncNativeStatusBar,
  type IncomingSharedFilePayload,
} from '@cs/mobile';
import { useSpheraAuth } from '../../contexts/SpheraAuthContext';
import {
  exchangeSsoCode,
  getCurrentUser,
} from '../../services/spheraApi';
import { registerNativeFcmToken } from '../../services/pushNotifications';
import { setPendingUploadFile } from '../../store/fileStore';
import { getSavedTheme } from '../../utils/theme';

const ROOT_EXIT_PATHS = new Set(['/', '/app', '/login']);

/**
 * Coordinates native Capacitor Android/iOS capabilities cleanly without bloating Web builds:
 *   - Splash screen hide & status bar theme sync
 *   - Persistent JWT hydration from Capacitor Preferences
 *   - Hardware Back button navigation (with double-tap exit on root screen)
 *   - Verified App Links & `sphera://` deep links (including APK <-> APK `sso_code` exchange)
 *   - Android `ACTION_SEND` Share Target (WhatsApp / Files PDF → `/create`)
 *   - Native FCM push token registration & tap-to-navigate
 *   - Screen Wake Lock during Sphera Live sessions
 */
export function NativeMobileBridge() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, setUser } = useSpheraAuth();
  const lastBackPressRef = useRef<number>(0);
  const pathnameRef = useRef<string>(location.pathname);

  useEffect(() => {
    pathnameRef.current = location.pathname;
  }, [location.pathname]);

  // 1. Native shell startup: status bar & splash screen hide
  useEffect(() => {
    if (!isNativePlatform()) return;

    const theme = getSavedTheme();
    void syncNativeStatusBar(theme === 'clair' ? 'light' : 'dark');

    const splashTimer = window.setTimeout(() => {
      void hideNativeSplash();
    }, 150);

    return () => window.clearTimeout(splashTimer);
  }, []);

  // 2. App Links, `sphera://` deep links, and Android hardware back button
  useEffect(() => {
    if (!isNativePlatform()) return;

    return subscribeNativeAppEvents({
      onUrlOpen: (rawUrl) => {
        const parsed = parseIncomingDeepLink(rawUrl);
        if (!parsed) return;

        if (parsed.ssoCode) {
          void closeExternalBrowser();
          const destination =
            !parsed.path || parsed.path === '/' || parsed.path.startsWith('/login')
              ? '/app'
              : parsed.path;
          void exchangeSsoCode(parsed.ssoCode)
            .then(() => getCurrentUser())
            .then((u) => {
              if (u) setUser(u);
              navigate(destination, { replace: true });
            })
            .catch((err) => {
              console.warn('[sphera-mobile] SSO code exchange failed:', err);
              navigate('/login', { replace: true });
            });
          return;
        }

        navigate(parsed.path);
      },
      onBackButton: (canGoBack) => {
        if (canGoBack && !ROOT_EXIT_PATHS.has(pathnameRef.current)) {
          navigate(-1);
          return;
        }
        const now = Date.now();
        if (now - lastBackPressRef.current < 2000) {
          void exitNativeApp();
        } else {
          lastBackPressRef.current = now;
        }
      },
    });
  }, [navigate, setUser]);

  // 3. Android Share Target (`ACTION_SEND` forwarded by MainActivity.java)
  useEffect(() => {
    const handleIncomingShare = (event: Event) => {
      const detail = (event as CustomEvent<IncomingSharedFilePayload>).detail;
      if (!detail?.base64) return;
      try {
        const file = decodeSharedFilePayload(detail);
        setPendingUploadFile(file);
        navigate('/create', { state: { fromAndroidShare: true } });
      } catch (err) {
        console.warn('[sphera-mobile] Failed to decode shared file:', err);
      }
    };

    window.addEventListener('sphera:shared-file', handleIncomingShare);
    return () => window.removeEventListener('sphera:shared-file', handleIncomingShare);
  }, [navigate]);

  // 4. Native FCM Push Registration once authenticated
  useEffect(() => {
    if (!isNativePlatform() || !isAuthenticated) return;

    let cleanup = () => {};
    void initNativePush({
      onToken: async (token, platform) => {
        try {
          await registerNativeFcmToken(token, platform);
        } catch (err) {
          console.warn('[sphera-mobile] Failed to register FCM token:', err);
        }
      },
      onNotificationTap: (targetUrl) => {
        navigate(targetUrl);
      },
    }).then((fn) => {
      cleanup = fn;
    });

    return () => cleanup();
  }, [isAuthenticated, navigate]);

  // 5. Keep screen awake during live quizzes (Web + Native)
  useEffect(() => {
    const isLiveSession =
      location.pathname.startsWith('/live/host') || location.pathname.startsWith('/live/join');
    void setScreenKeepAwake(isLiveSession);
    return () => {
      if (isLiveSession) void setScreenKeepAwake(false);
    };
  }, [location.pathname]);

  return null;
}
