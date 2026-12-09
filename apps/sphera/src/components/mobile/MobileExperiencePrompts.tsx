import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Check,
  Copy,
  DeviceMobile,
  DownloadSimple,
  Export,
  PlusSquare,
  WifiSlash,
  X,
} from '@phosphor-icons/react';
import { usePwaInstall } from '../../hooks/usePwaInstall';

const HIDDEN_INSTALL_PATHS = ['/login', '/register', '/live/host', '/live/join'];
const INSTALL_DELAY_MS = 6_000;

export function MobileExperiencePrompts() {
  const { t } = useTranslation('navigation');
  const location = useLocation();
  const {
    os,
    isOnline,
    isInstalled,
    isIOSSafari,
    inAppBrowser,
    canPromptNative,
    installDismissed,
    inAppDismissed,
    triggerNativeInstall,
    dismissInstall,
    dismissInAppBanner,
  } = usePwaInstall();

  const [delayElapsed, setDelayElapsed] = useState(false);
  const [showIosModal, setShowIosModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDelayElapsed(true), INSTALL_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  // Allow any menu item (e.g. Sidebar UserProfileMenu) to trigger install or open the iOS guide
  useEffect(() => {
    const handleManualTrigger = async () => {
      if (canPromptNative) {
        setInstalling(true);
        await triggerNativeInstall();
        setInstalling(false);
        return;
      }
      if (os === 'ios') {
        setShowIosModal(true);
      }
    };
    window.addEventListener('sphera:open-install-guide', handleManualTrigger);
    return () => window.removeEventListener('sphera:open-install-guide', handleManualTrigger);
  }, [canPromptNative, os, triggerNativeInstall]);

  const handleCopyCurrentUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard API may be blocked in strict webviews
    }
  };

  const handleInstallClick = async () => {
    if (canPromptNative) {
      setInstalling(true);
      await triggerNativeInstall();
      setInstalling(false);
      return;
    }
    if (os === 'ios') {
      setShowIosModal(true);
    }
  };

  const isHiddenRoute = HIDDEN_INSTALL_PATHS.some((p) => location.pathname.startsWith(p));
  const preferredBrowser = os === 'ios' ? 'Safari' : 'Chrome';

  const shouldShowInAppBanner = Boolean(inAppBrowser) && !inAppDismissed && !isInstalled;

  // Show install card on mobile (Android native prompt or iOS Safari/Chrome) when not already installed
  const canShowInstallCard =
    !isInstalled &&
    !installDismissed &&
    !shouldShowInAppBanner &&
    !isHiddenRoute &&
    delayElapsed &&
    (canPromptNative || os === 'ios');

  return (
    <>
      {/* 1. Offline Status Pill */}
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          style={{ paddingTop: 'calc(0.5rem + env(safe-area-inset-top, 0px))' }}
          className="fixed top-0 left-0 right-0 z-[75] flex justify-center px-3 pointer-events-none"
        >
          <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-zinc-950/95 backdrop-blur-md px-3.5 py-1.5 text-xs font-medium text-amber-200 shadow-lg">
            <WifiSlash className="w-3.5 h-3.5 text-amber-400 shrink-0" weight="bold" />
            <span>{t('mobile.offlineBanner')}</span>
          </div>
        </div>
      )}

      {/* 2. In-App Browser Escape Banner (TikTok / Instagram / Snapchat / Facebook) */}
      {shouldShowInAppBanner && inAppBrowser && (
        <div
          role="region"
          aria-label={t('mobile.inAppTitle', { browser: preferredBrowser })}
          style={{ paddingTop: 'calc(0.5rem + env(safe-area-inset-top, 0px))' }}
          className="fixed top-0 left-0 right-0 z-[72] px-3 pb-2 pointer-events-none"
        >
          <div className="pointer-events-auto max-w-md mx-auto rounded-2xl border border-sphera-green/35 bg-zinc-950/95 backdrop-blur-md p-3.5 shadow-2xl text-zinc-100">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-sphera-green/15 text-sphera-green flex items-center justify-center shrink-0">
                <DeviceMobile className="w-4 h-4" weight="bold" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white leading-snug">
                  {t('mobile.inAppTitle', { browser: preferredBrowser })}
                </p>
                <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                  {t('mobile.inAppDesc', { app: inAppBrowser, browser: preferredBrowser })}
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCurrentUrl}
                    className="inline-flex items-center gap-1.5 h-7 px-3 rounded-lg bg-sphera-green text-black font-semibold text-xs hover:brightness-110 transition cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5" weight="bold" />
                        {t('mobile.linkCopied')}
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" weight="bold" />
                        {t('mobile.copyLink')}
                      </>
                    )}
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={dismissInAppBanner}
                aria-label={t('sidebar.close')}
                className="text-zinc-400 hover:text-white p-1 -m-1 rounded-lg transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Smart OS-Aware Install Banner */}
      {canShowInstallCard && !showIosModal && (
        <div
          role="complementary"
          aria-label={t('mobile.installTitle')}
          style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
          className="fixed bottom-4 left-3 right-3 sm:left-auto sm:right-5 sm:bottom-5 z-[65] max-w-sm ml-auto"
        >
          <div className="flex items-start gap-3 rounded-2xl border border-sphera-green/30 bg-zinc-950/95 backdrop-blur-md p-3.5 shadow-2xl text-zinc-100">
            <div className="h-10 w-10 rounded-xl bg-sphera-green/15 border border-sphera-green/25 flex items-center justify-center shrink-0">
              <img src="/sphera_logo.svg" alt="Sphera" className="w-6 h-6" />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white leading-tight">
                {t('mobile.installTitle')}
              </p>
              <p className="text-xs text-zinc-400 mt-0.5 leading-snug">
                {canPromptNative
                  ? t('mobile.installDescAndroid')
                  : isIOSSafari
                    ? t('mobile.installDescIos')
                    : t('mobile.installDescIosChrome')}
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                {canPromptNative || isIOSSafari ? (
                  <button
                    type="button"
                    onClick={handleInstallClick}
                    disabled={installing}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-sphera-green text-black font-semibold text-xs hover:brightness-110 transition disabled:opacity-60 cursor-pointer"
                  >
                    <DownloadSimple className="w-3.5 h-3.5" weight="bold" />
                    {canPromptNative ? t('mobile.installButton') : t('mobile.howToInstall')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleCopyCurrentUrl}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-sphera-green text-black font-semibold text-xs hover:brightness-110 transition cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5" weight="bold" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" weight="bold" />
                    )}
                    {copied ? t('mobile.linkCopied') : t('mobile.copyLink')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={dismissInstall}
                  className="h-8 px-2.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
                >
                  {t('mobile.later')}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={dismissInstall}
              aria-label={t('sidebar.close')}
              className="text-zinc-400 hover:text-zinc-100 transition-colors p-1 -m-1 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 4. iOS Safari 2-Step "Add to Home Screen" Guide Modal */}
      {showIosModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('mobile.iosGuideTitle')}
          className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
          onClick={() => setShowIosModal(false)}
        >
          <div
            style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))' }}
            className="w-full max-w-sm rounded-3xl border border-white/15 bg-zinc-950 p-5 shadow-2xl text-zinc-100 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sphera-green/15 border border-sphera-green/25 flex items-center justify-center shrink-0">
                  <img src="/sphera_logo.svg" alt="Sphera" className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white leading-tight">
                    {t('mobile.iosGuideTitle')}
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5">{t('mobile.iosGuideSubtitle')}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIosModal(false)}
                aria-label={t('sidebar.close')}
                className="text-zinc-400 hover:text-white p-1 rounded-lg transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="space-y-2.5">
              <li className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
                  <Export className="w-4 h-4" weight="bold" />
                </div>
                <p className="text-xs text-zinc-200 leading-snug">
                  <span className="font-semibold text-white mr-1">1.</span>
                  {t('mobile.iosStep1')}
                </p>
              </li>
              <li className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                <div className="w-8 h-8 rounded-xl bg-sphera-green/15 text-sphera-green flex items-center justify-center shrink-0">
                  <PlusSquare className="w-4 h-4" weight="bold" />
                </div>
                <p className="text-xs text-zinc-200 leading-snug">
                  <span className="font-semibold text-white mr-1">2.</span>
                  {t('mobile.iosStep2')}
                </p>
              </li>
            </ol>

            <p className="text-[11px] text-zinc-400 leading-relaxed text-center">
              {t('mobile.iosStepBenefit')}
            </p>

            <button
              type="button"
              onClick={() => {
                setShowIosModal(false);
                dismissInstall();
              }}
              className="w-full h-10 rounded-xl bg-sphera-green text-black font-semibold text-sm hover:brightness-110 transition cursor-pointer"
            >
              {t('mobile.gotIt')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
