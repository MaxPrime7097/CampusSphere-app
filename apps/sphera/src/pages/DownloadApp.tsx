import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import {
  AndroidLogo,
  AppleLogo,
  BellRinging,
  CheckCircle,
  DeviceMobile,
  DownloadSimple,
  Export,
  Globe,
  Headphones,
  PlusSquare,
  WifiSlash,
} from '@phosphor-icons/react';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { SpheraHeader } from '../components/layout/SpheraHeader';
import { SpheraFooter } from '../components/layout/SpheraFooter';
import { Reveal } from '../components/public/SpheraMotion';
import { trackGrowthEvent } from '../utils/growthAttribution';

interface AndroidReleaseManifest {
  version: string;
  apkUrl: string;
  sizeMb: number | null;
  releasedAt: string | null;
  playStoreUrl?: string;
}

export default function DownloadApp() {
  const { t } = useTranslation('navigation');
  const { os, canPromptNative, isInstalled, triggerNativeInstall } = usePwaInstall();

  const [release, setRelease] = useState<AndroidReleaseManifest>({
    version: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.4.0',
    apkUrl: (import.meta.env.VITE_ANDROID_APK_URL as string | undefined) || '',
    sizeMb: null,
    releasedAt: null,
    playStoreUrl: (import.meta.env.VITE_PLAY_STORE_URL as string | undefined) || '',
  });
  const [installingPwa, setInstallingPwa] = useState(false);

  useEffect(() => {
    fetch(`/android-release.json?t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Partial<AndroidReleaseManifest> | null) => {
        if (!data) return;
        setRelease((prev) => ({
          version: data.version || prev.version,
          apkUrl: data.apkUrl || prev.apkUrl,
          sizeMb: data.sizeMb ?? prev.sizeMb,
          releasedAt: data.releasedAt ?? prev.releasedAt,
          playStoreUrl: data.playStoreUrl || prev.playStoreUrl,
        }));
      })
      .catch(() => {});
  }, []);

  const handleInstallPwa = async () => {
    setInstallingPwa(true);
    await triggerNativeInstall();
    setInstallingPwa(false);
  };

  const hasApk = Boolean(release.apkUrl);

  return (
    <div className="flex flex-col min-h-screen bg-sphera-bg text-sphera-text font-sans selection:bg-sphera-green/30">
      <Helmet>
        <title>{t('download.seoTitle')}</title>
        <meta name="description" content={t('download.seoDesc')} />
        <link rel="canonical" href="https://sphera.campussphere.app/download" />
        <meta property="og:title" content={t('download.seoTitle')} />
        <meta property="og:description" content={t('download.seoDesc')} />
        <meta property="og:image" content="https://sphera.campussphere.app/sphera_preview.png" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content="https://sphera.campussphere.app/sphera_preview.png" />
      </Helmet>

      <SpheraHeader />

      <main className="flex-1 pt-16 pb-24 md:pt-24 relative overflow-hidden">
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] h-[420px] bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.1)_0%,transparent_70%)] blur-3xl pointer-events-none" />

        <div className="container mx-auto px-4 sm:px-6 max-w-6xl relative z-10">
          {/* Editorial Hero (matches Pricing / Sphera Live / Blogs) */}
          <Reveal immediate className="text-center max-w-3xl mx-auto mb-16">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-sphera-green mb-3 inline-flex items-center gap-2">
              <DeviceMobile className="w-3.5 h-3.5" weight="fill" />
              {t('download.badge', { version: release.version })}
            </p>
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-display font-bold tracking-[-0.03em] text-white mb-5 leading-[1.06]">
              {t('download.heroTitlePart1')}{' '}
              <span className="text-sphera-green">{t('download.heroTitlePart2')}</span>
            </h1>
            <p className="text-base sm:text-lg text-sphera-text-muted max-w-2xl mx-auto leading-relaxed">
              {t('download.heroSubtitle')}
            </p>

            <div className="mt-10 relative max-w-xl mx-auto group">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-6 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.18)_0%,transparent_72%)] blur-3xl opacity-85"
              />
              <img
                src="/previews/mobile-preview.webp"
                alt={t('download.seoTitle')}
                width={1200}
                height={978}
                loading="eager"
                decoding="async"
                className="relative z-10 w-full h-auto block select-none drop-shadow-[0_24px_50px_rgba(0,0,0,0.7)] transition-transform duration-700 ease-out group-hover:scale-[1.015]"
              />
            </div>
          </Reveal>

          {/* Platform Cards (Android + iPhone) */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-5xl mx-auto mb-16 items-stretch">
            {/* Android Card */}
            <Reveal>
              <div
                className={`h-full rounded-3xl border p-7 sm:p-8 space-y-6 flex flex-col justify-between transition-colors ${
                  os === 'android'
                    ? 'bg-[#121714] border-sphera-green/60 shadow-[0_24px_70px_-28px_rgba(34,197,94,0.28)]'
                    : 'bg-sphera-surface border-sphera-border'
                }`}
              >
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-sphera-green/15 text-sphera-green flex items-center justify-center shrink-0">
                        <AndroidLogo className="w-6 h-6" weight="fill" />
                      </div>
                      <div>
                        <h2 className="font-display text-xl font-bold text-white">Android</h2>
                        <p className="text-xs text-sphera-text-muted">{t('download.androidSubtitle')}</p>
                      </div>
                    </div>
                    {os === 'android' && (
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-sphera-green/15 border border-sphera-green/35 text-sphera-green">
                        {t('download.yourDevice')}
                      </span>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    {release.playStoreUrl ? (
                      <a
                        href={release.playStoreUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => void trackGrowthEvent('download_click')}
                        className="sphera-primary-btn w-full py-3 px-5 text-sm flex items-center justify-center gap-2"
                      >
                        <DownloadSimple className="w-4 h-4" weight="bold" />
                        <span>{t('download.playStoreBtn')}</span>
                      </a>
                    ) : hasApk ? (
                      <a
                        href={release.apkUrl}
                        download
                        onClick={() => void trackGrowthEvent('download_click')}
                        className="sphera-primary-btn w-full py-3 px-5 text-sm flex items-center justify-center gap-2"
                      >
                        <DownloadSimple className="w-4 h-4" weight="bold" />
                        <span>
                          {t('download.downloadApkBtn', { version: release.version })}
                          {release.sizeMb ? ` · ${release.sizeMb} Mo` : ''}
                        </span>
                      </a>
                    ) : canPromptNative ? (
                      <button
                        type="button"
                        onClick={() => void handleInstallPwa()}
                        disabled={installingPwa}
                        className="sphera-primary-btn w-full py-3 px-5 text-sm flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <DownloadSimple className="w-4 h-4" weight="bold" />
                        <span>{t('download.installInstantBtn')}</span>
                      </button>
                    ) : (
                      <Link
                        to="/app"
                        className="sphera-primary-btn w-full py-3 px-5 text-sm flex items-center justify-center gap-2"
                      >
                        <Globe className="w-4 h-4" weight="bold" />
                        <span>{t('download.openWebAppBtn')}</span>
                      </Link>
                    )}

                    {hasApk && canPromptNative && (
                      <button
                        type="button"
                        onClick={() => void handleInstallPwa()}
                        disabled={installingPwa}
                        className="w-full h-10 rounded-xl border border-sphera-border bg-sphera-surface-2 text-xs font-semibold text-white hover:border-sphera-green/40 transition cursor-pointer"
                      >
                        {t('download.orInstallPwa')}
                      </button>
                    )}
                  </div>

                  <ol className="space-y-2.5 text-sm text-sphera-text-muted pt-1">
                    <li className="flex items-start gap-2.5">
                      <CheckCircle className="w-4 h-4 text-sphera-green shrink-0 mt-0.5" weight="fill" />
                      <span>{t('download.androidStep1')}</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle className="w-4 h-4 text-sphera-green shrink-0 mt-0.5" weight="fill" />
                      <span>{t('download.androidStep2')}</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle className="w-4 h-4 text-sphera-green shrink-0 mt-0.5" weight="fill" />
                      <span>{t('download.androidStep3')}</span>
                    </li>
                  </ol>
                </div>

                <p className="text-xs text-sphera-text-muted border-t border-sphera-border/80 pt-4">
                  {t('download.playStoreSoon')}
                </p>
              </div>
            </Reveal>

            {/* iPhone / iPad Card */}
            <Reveal delay={80}>
              <div
                className={`h-full rounded-3xl border p-7 sm:p-8 space-y-6 flex flex-col justify-between transition-colors ${
                  os === 'ios'
                    ? 'bg-[#121714] border-sphera-green/60 shadow-[0_24px_70px_-28px_rgba(34,197,94,0.28)]'
                    : 'bg-sphera-surface border-sphera-border'
                }`}
              >
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
                        <AppleLogo className="w-6 h-6" weight="fill" />
                      </div>
                      <div>
                        <h2 className="font-display text-xl font-bold text-white">iPhone &amp; iPad</h2>
                        <p className="text-xs text-sphera-text-muted">{t('download.iosSubtitle')}</p>
                      </div>
                    </div>
                    {os === 'ios' && (
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-sphera-green/15 border border-sphera-green/35 text-sphera-green">
                        {t('download.yourDevice')}
                      </span>
                    )}
                  </div>

                  <ol className="space-y-2.5">
                    <li className="flex items-center gap-3 rounded-2xl border border-sphera-border bg-sphera-surface-2/80 p-3.5">
                      <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
                        <Export className="w-4 h-4" weight="bold" />
                      </div>
                      <p className="text-sm text-zinc-200 leading-snug">
                        <span className="font-semibold text-white mr-1">1.</span>
                        {t('mobile.iosStep1')}
                      </p>
                    </li>
                    <li className="flex items-center gap-3 rounded-2xl border border-sphera-border bg-sphera-surface-2/80 p-3.5">
                      <div className="w-8 h-8 rounded-xl bg-sphera-green/15 text-sphera-green flex items-center justify-center shrink-0">
                        <PlusSquare className="w-4 h-4" weight="bold" />
                      </div>
                      <p className="text-sm text-zinc-200 leading-snug">
                        <span className="font-semibold text-white mr-1">2.</span>
                        {t('mobile.iosStep2')}
                      </p>
                    </li>
                  </ol>

                  <p className="text-sm text-sphera-text-muted leading-relaxed">
                    {t('download.iosPushNote')}
                  </p>
                </div>

                <div className="border-t border-sphera-border/80 pt-4 flex items-center justify-between gap-2">
                  <span className="text-xs text-sphera-text-muted">
                    {isInstalled ? t('download.alreadyInstalled') : t('download.noAppStoreNeeded')}
                  </span>
                  <Link
                    to="/app"
                    className="text-xs font-semibold text-sphera-green hover:underline shrink-0"
                  >
                    {t('download.openWebAppBtn')} →
                  </Link>
                </div>
              </div>
            </Reveal>
          </section>

          {/* Mobile Capabilities Highlights */}
          <Reveal>
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-5xl mx-auto">
              {[
                {
                  icon: WifiSlash,
                  title: t('download.featOfflineTitle'),
                  desc: t('download.featOfflineDesc'),
                },
                {
                  icon: Headphones,
                  title: t('download.featAudioTitle'),
                  desc: t('download.featAudioDesc'),
                },
                {
                  icon: BellRinging,
                  title: t('download.featPushTitle'),
                  desc: t('download.featPushDesc'),
                },
              ].map((feat) => (
                <div
                  key={feat.title}
                  className="rounded-2xl border border-sphera-border bg-sphera-surface/80 p-5 flex items-start gap-3.5 sphera-panel-lift"
                >
                  <div className="w-9 h-9 rounded-xl bg-sphera-green/15 text-sphera-green flex items-center justify-center shrink-0">
                    <feat.icon className="w-4 h-4" weight="bold" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-white">{feat.title}</h3>
                    <p className="text-xs text-sphera-text-muted mt-1 leading-relaxed">{feat.desc}</p>
                  </div>
                </div>
              ))}
            </section>
          </Reveal>
        </div>
      </main>

      <SpheraFooter />
    </div>
  );
}
