import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BellRinging, Check, DeviceMobile, X } from '@phosphor-icons/react';
import { useSpheraAuth } from '../../contexts/SpheraAuthContext';
import { usePushNotifications } from '../../hooks/usePushNotifications';
import { openInstallAppGuide } from '../../hooks/usePwaInstall';

const SOFT_ASK_DISMISSED_KEY = 'sphera_push_soft_ask_dismissed_at';
const COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

function wasDismissedRecently(): boolean {
  try {
    const raw = localStorage.getItem(SOFT_ASK_DISMISSED_KEY);
    if (!raw) return false;
    return Date.now() - Number(raw) < COOLDOWN_MS;
  } catch {
    return false;
  }
}

/**
 * Contextual Soft-Ask Push Notification Banner.
 *
 * Never fires on cold landing — only appears once the authenticated student
 * experiences Sphera's value (starts a generation, creates a session, or opens
 * their revision planner).
 */
export function PushSoftAskBanner() {
  const { t } = useTranslation('navigation');
  const { isAuthenticated } = useSpheraAuth();
  const location = useLocation();
  const { pushState, isBusy, enablePush } = usePushNotifications(isAuthenticated);

  const [triggered, setTriggered] = useState(false);
  const [dismissed, setDismissed] = useState<boolean>(() => wasDismissedRecently());
  const [justEnabled, setJustEnabled] = useState(false);

  // Contextual triggers: generation started, session created, or visiting Planner
  useEffect(() => {
    if (!isAuthenticated || dismissed) return;

    const trigger = () => setTriggered(true);
    window.addEventListener('sphera:generation-started', trigger);
    window.addEventListener('sphera:session-created', trigger);

    return () => {
      window.removeEventListener('sphera:generation-started', trigger);
      window.removeEventListener('sphera:session-created', trigger);
    };
  }, [isAuthenticated, dismissed]);

  useEffect(() => {
    if (!isAuthenticated || dismissed) return;
    if (location.pathname.startsWith('/plan')) {
      const timer = window.setTimeout(() => setTriggered(true), 2500);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [isAuthenticated, dismissed, location.pathname]);

  const handleDismiss = () => {
    setDismissed(true);
    setTriggered(false);
    try {
      localStorage.setItem(SOFT_ASK_DISMISSED_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
  };

  const handleEnable = async () => {
    if (pushState === 'ios-needs-install') {
      handleDismiss();
      openInstallAppGuide();
      return;
    }
    const ok = await enablePush();
    if (ok) {
      setJustEnabled(true);
      window.setTimeout(() => {
        setJustEnabled(false);
        setTriggered(false);
      }, 2200);
    }
  };

  const isEligibleState = pushState === 'prompt' || pushState === 'ios-needs-install';
  if (!isAuthenticated || (!justEnabled && (!triggered || dismissed || !isEligibleState))) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-live="polite"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      className="fixed bottom-4 left-3 right-3 sm:left-auto sm:right-5 sm:bottom-5 z-[68] max-w-sm ml-auto"
    >
      <div className="flex items-start gap-3 rounded-2xl border border-sphera-green/35 bg-zinc-950/95 backdrop-blur-md p-3.5 shadow-2xl text-zinc-100">
        <div className="h-9 w-9 rounded-xl bg-sphera-green/15 text-sphera-green flex items-center justify-center shrink-0">
          {justEnabled ? (
            <Check className="w-4 h-4" weight="bold" />
          ) : pushState === 'ios-needs-install' ? (
            <DeviceMobile className="w-4 h-4" weight="bold" />
          ) : (
            <BellRinging className="w-4 h-4" weight="bold" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white leading-tight">
            {justEnabled
              ? t('mobile.pushEnabledTitle')
              : pushState === 'ios-needs-install'
                ? t('mobile.pushIosTitle')
                : t('mobile.pushSoftAskTitle')}
          </p>
          <p className="text-xs text-zinc-400 mt-0.5 leading-snug">
            {justEnabled
              ? t('mobile.pushEnabledDesc')
              : pushState === 'ios-needs-install'
                ? t('mobile.pushIosDesc')
                : t('mobile.pushSoftAskDesc')}
          </p>
          {!justEnabled && (
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={handleEnable}
                disabled={isBusy}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-sphera-green text-black font-semibold text-xs hover:brightness-110 transition disabled:opacity-60 cursor-pointer"
              >
                <BellRinging className="w-3.5 h-3.5" weight="bold" />
                {pushState === 'ios-needs-install'
                  ? t('mobile.howToInstall')
                  : t('mobile.pushEnableBtn')}
              </button>
              <button
                type="button"
                onClick={handleDismiss}
                disabled={isBusy}
                className="h-8 px-2.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
              >
                {t('mobile.later')}
              </button>
            </div>
          )}
        </div>

        {!justEnabled && (
          <button
            type="button"
            onClick={handleDismiss}
            aria-label={t('sidebar.close')}
            className="text-zinc-400 hover:text-zinc-100 p-1 -m-1 rounded-lg transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
