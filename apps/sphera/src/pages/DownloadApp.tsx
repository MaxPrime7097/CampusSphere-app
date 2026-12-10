import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import {
  AndroidLogo,
  AppleLogo,
  ArrowLeft,
  BellRinging,
  CheckCircle,
  DownloadSimple,
  Export,
  Globe,
  Headphones,
  PlusSquare,
  ShieldCheck,
  WifiSlash,
} from '@phosphor-icons/react';
import { usePwaInstall } from '../hooks/usePwaInstall';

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
    <div className="min-h-screen bg-sphera-bg text-sphera-text safe-pt safe-pb">
      <Helmet>
        <title>{t('download.seoTitle')}</title>
        <meta name="description" content={t('download.seoDesc')} />
        <link rel="canonical" href="https://sphera.campussphere.app/download" />
      </Helmet>

      {/* Top Bar */}
      <header className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-4 flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-xs font-medium text-sphera-text-muted hover:text-white transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('download.backHome')}</span>
        </Link>
        <Link to="/app" className="inline-flex items-center gap-2">
          <img src="/sphera_logo.svg" alt="Sphera" className="w-6 h-6" />
          <span className="font-display font-bold text-sm text-white">Sphera</span>
        </Link>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-10">
        {/* Hero */}
        <section className="text-center max-w-2xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sphera-green/10 border border-sphera-green/30 text-sphera-green text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" weight="bold" />
            <span>{t('download.badge', { version: release.version })}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-white tracking-tight">
            {t('download.heroTitle')}
          </h1>
          <p className="text-sm sm:text-base text-sphera-text-muted leading-relaxed">
            {t('download.heroSubtitle')}
          </p>
        </section>

        {/* Highlights */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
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
              className="rounded-2xl border border-sphera-border bg-sphera-surface p-4 flex items-start gap-3"
            >
              <div className="w-9 h-9 rounded-xl bg-sphera-green/15 text-sphera-green flex items-center justify-center shrink-0">
                <feat.icon className="w-4 h-4" weight="bold" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-white">{feat.title}</h2>
                <p className="text-xs text-sphera-text-muted mt-0.5 leading-snug">{feat.desc}</p>
              </div>
            </div>
          ))}
        </section>

        {/* Platform Cards (Android + iPhone) */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Android Card */}
          <div
            className={`rounded-3xl border p-6 space-y-5 flex flex-col justify-between ${
              os === 'android'
                ? 'border-sphera-green/60 bg-sphera-surface shadow-lg ring-1 ring-sphera-green/20'
                : 'border-sphera-border bg-sphera-surface'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-sphera-green/15 text-sphera-green flex items-center justify-center">
                    <AndroidLogo className="w-6 h-6" weight="fill" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-white">Android</h2>
                    <p className="text-xs text-sphera-text-muted">{t('download.androidSubtitle')}</p>
                  </div>
                </div>
                {os === 'android' && (
                  <span className="text-[10px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-sphera-green/15 text-sphera-green">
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
                    className="w-full h-11 rounded-xl bg-sphera-green text-black font-semibold text-sm flex items-center justify-center gap-2 hover:brightness-110 transition"
                  >
                    <DownloadSimple className="w-4 h-4" weight="bold" />
                    <span>{t('download.playStoreBtn')}</span>
                  </a>
                ) : hasApk ? (
                  <a
                    href={release.apkUrl}
                    download
                    className="w-full h-11 rounded-xl bg-sphera-green text-black font-semibold text-sm flex items-center justify-center gap-2 hover:brightness-110 transition"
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
                    className="w-full h-11 rounded-xl bg-sphera-green text-black font-semibold text-sm flex items-center justify-center gap-2 hover:brightness-110 transition cursor-pointer disabled:opacity-60"
                  >
                    <DownloadSimple className="w-4 h-4" weight="bold" />
                    <span>{t('download.installInstantBtn')}</span>
                  </button>
                ) : (
                  <Link
                    to="/app"
                    className="w-full h-11 rounded-xl bg-sphera-green text-black font-semibold text-sm flex items-center justify-center gap-2 hover:brightness-110 transition"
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

              <ol className="space-y-2 text-xs text-sphera-text-muted pt-1">
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-sphera-green shrink-0 mt-0.5" />
                  <span>{t('download.androidStep1')}</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-sphera-green shrink-0 mt-0.5" />
                  <span>{t('download.androidStep2')}</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-sphera-green shrink-0 mt-0.5" />
                  <span>{t('download.androidStep3')}</span>
                </li>
              </ol>
            </div>

            <p className="text-[11px] text-sphera-text-muted border-t border-sphera-border pt-3">
              {t('download.playStoreSoon')}
            </p>
          </div>

          {/* iPhone / iPad Card */}
          <div
            className={`rounded-3xl border p-6 space-y-5 flex flex-col justify-between ${
              os === 'ios'
                ? 'border-sphera-green/60 bg-sphera-surface shadow-lg ring-1 ring-sphera-green/20'
                : 'border-sphera-border bg-sphera-surface'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-sky-500/15 text-sky-400 flex items-center justify-center">
                    <AppleLogo className="w-6 h-6" weight="fill" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-white">iPhone &amp; iPad</h2>
                    <p className="text-xs text-sphera-text-muted">{t('download.iosSubtitle')}</p>
                  </div>
                </div>
                {os === 'ios' && (
                  <span className="text-[10px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-sphera-green/15 text-sphera-green">
                    {t('download.yourDevice')}
                  </span>
                )}
              </div>

              <ol className="space-y-2.5">
                <li className="flex items-center gap-3 rounded-2xl border border-sphera-border bg-sphera-surface-2 p-3">
                  <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
                    <Export className="w-4 h-4" weight="bold" />
                  </div>
                  <p className="text-xs text-zinc-200 leading-snug">
                    <span className="font-semibold text-white mr-1">1.</span>
                    {t('mobile.iosStep1')}
                  </p>
                </li>
                <li className="flex items-center gap-3 rounded-2xl border border-sphera-border bg-sphera-surface-2 p-3">
                  <div className="w-8 h-8 rounded-xl bg-sphera-green/15 text-sphera-green flex items-center justify-center shrink-0">
                    <PlusSquare className="w-4 h-4" weight="bold" />
                  </div>
                  <p className="text-xs text-zinc-200 leading-snug">
                    <span className="font-semibold text-white mr-1">2.</span>
                    {t('mobile.iosStep2')}
                  </p>
                </li>
              </ol>

              <p className="text-xs text-sphera-text-muted leading-relaxed">
                {t('download.iosPushNote')}
              </p>
            </div>

            <div className="border-t border-sphera-border pt-3 flex items-center justify-between gap-2">
              <span className="text-[11px] text-sphera-text-muted">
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
        </section>
      </main>
    </div>
  );
}
