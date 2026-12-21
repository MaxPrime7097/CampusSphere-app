import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { useTranslation } from 'react-i18next'
import { MotionConfig, motion } from 'motion/react'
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
} from '@phosphor-icons/react'
import { usePwaInstall } from '../hooks/usePwaInstall'
import { SpheraHeader } from '../components/layout/SpheraHeader'
import { SpheraFooter } from '../components/layout/SpheraFooter'
import { BorderBeam, SpotlightCard } from '../components/public/StudioEffects'
import { trackGrowthEvent } from '../utils/growthAttribution'

interface AndroidReleaseManifest {
  version: string
  apkUrl: string
  sizeMb: number | null
  releasedAt: string | null
  playStoreUrl?: string
}

const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const

export default function DownloadApp() {
  const { t } = useTranslation('navigation')
  const { os, canPromptNative, isInstalled, triggerNativeInstall } = usePwaInstall()

  const [release, setRelease] = useState<AndroidReleaseManifest>({
    version: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.5.0',
    apkUrl: (import.meta.env.VITE_ANDROID_APK_URL as string | undefined) || '',
    sizeMb: null,
    releasedAt: null,
    playStoreUrl: (import.meta.env.VITE_PLAY_STORE_URL as string | undefined) || '',
  })
  const [installingPwa, setInstallingPwa] = useState(false)

  useEffect(() => {
    fetch(`/android-release.json?t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Partial<AndroidReleaseManifest> | null) => {
        if (!data) return
        setRelease((prev) => ({
          version: data.version || prev.version,
          apkUrl: data.apkUrl || prev.apkUrl,
          sizeMb: data.sizeMb ?? prev.sizeMb,
          releasedAt: data.releasedAt ?? prev.releasedAt,
          playStoreUrl: data.playStoreUrl || prev.playStoreUrl,
        }))
      })
      .catch(() => {})
  }, [])

  const handleInstallPwa = async () => {
    setInstallingPwa(true)
    await triggerNativeInstall()
    setInstallingPwa(false)
  }

  const hasApk = Boolean(release.apkUrl)

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-col min-h-screen bg-[#090b0d] text-sphera-text font-sans selection:bg-sphera-green/30">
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

        <main className="flex-1 overflow-x-clip">
          {/* ── ACT I: Warm Ivory Paper Editorial Hero + Floating 3-iPhone Fan ── */}
          <section className="sphera-stage-paper pt-16 pb-20 md:pt-24 md:pb-24 relative overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-45"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(18,21,19,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(18,21,19,0.035) 1px, transparent 1px)',
                backgroundSize: '40px 40px',
              }}
            />
            <div className="container mx-auto px-4 sm:px-6 max-w-6xl relative z-10">
              <div className="text-center max-w-3xl mx-auto">
                <motion.p
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, ease: EDITORIAL_EASE }}
                  className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700 mb-3 inline-flex items-center gap-2"
                >
                  <DeviceMobile className="w-3.5 h-3.5" weight="fill" />
                  {t('download.badge', { version: release.version })}
                </motion.p>

                <motion.h1
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.06, ease: EDITORIAL_EASE }}
                  className="text-4xl sm:text-5xl md:text-6xl font-display font-bold tracking-[-0.035em] sphera-ink mb-5 leading-[1.05]"
                >
                  {t('download.heroTitlePart1')}{' '}
                  <span className="text-emerald-600">{t('download.heroTitlePart2')}</span>
                </motion.h1>

                <motion.p
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.12, ease: EDITORIAL_EASE }}
                  className="text-base sm:text-lg sphera-ink-muted max-w-2xl mx-auto leading-relaxed"
                >
                  {t('download.heroSubtitle')}
                </motion.p>

                <motion.div
                  initial={{ opacity: 0, y: 26, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 180, damping: 22, delay: 0.16 }}
                  className="mt-10 relative max-w-xl mx-auto group"
                >
                  <img
                    src="/previews/mobile-preview.webp"
                    alt={t('download.seoTitle')}
                    width={1200}
                    height={978}
                    loading="eager"
                    decoding="async"
                    className="relative z-10 w-full h-auto block select-none drop-shadow-[0_32px_54px_rgba(18,21,19,0.28)] transition-transform duration-700 ease-out group-hover:scale-[1.02]"
                  />
                </motion.div>
              </div>
            </div>
          </section>

          {/* ── ACT II: Obsidian Platform Install Cards + Hairline Capabilities ── */}
          <section className="sphera-stage-dark py-20 md:py-28 relative overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] h-[380px] bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.12)_0%,transparent_70%)] blur-3xl"
            />

            <div className="container mx-auto px-4 sm:px-6 max-w-5xl relative z-10">
              {/* Platform Cards (Android + iPhone) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-16 items-stretch">
                {/* Android Card */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.55, ease: EDITORIAL_EASE }}
                >
                  <SpotlightCard
                    className={`h-full rounded-3xl border p-7 sm:p-8 space-y-6 flex flex-col justify-between transition-colors ${
                      os === 'android'
                        ? 'bg-[#101813] border-sphera-green/50 shadow-[0_28px_74px_-28px_rgba(34,197,94,0.32)]'
                        : 'bg-[#0f1215] border-white/[0.09]'
                    }`}
                  >
                    {os === 'android' && <BorderBeam />}
                    <div className="relative z-10 space-y-5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-2xl bg-sphera-green/15 text-sphera-green flex items-center justify-center shrink-0">
                            <AndroidLogo className="w-6 h-6" weight="fill" />
                          </div>
                          <div>
                            <h2 className="font-display text-xl font-bold text-white">Android</h2>
                            <p className="text-xs text-sphera-text-muted">
                              {t('download.androidSubtitle')}
                            </p>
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
                            className="sphera-primary-btn sphera-shimmer-btn w-full py-3.5 px-5 text-sm flex items-center justify-center gap-2"
                          >
                            <DownloadSimple className="w-4 h-4" weight="bold" />
                            <span>{t('download.playStoreBtn')}</span>
                          </a>
                        ) : hasApk ? (
                          <a
                            href={release.apkUrl}
                            download
                            onClick={() => void trackGrowthEvent('download_click')}
                            className="sphera-primary-btn sphera-shimmer-btn w-full py-3.5 px-5 text-sm flex items-center justify-center gap-2"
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
                            className="sphera-primary-btn sphera-shimmer-btn w-full py-3.5 px-5 text-sm flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <DownloadSimple className="w-4 h-4" weight="bold" />
                            <span>{t('download.installInstantBtn')}</span>
                          </button>
                        ) : (
                          <Link
                            to="/app"
                            className="sphera-primary-btn sphera-shimmer-btn w-full py-3.5 px-5 text-sm flex items-center justify-center gap-2"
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
                            className="w-full h-10 rounded-xl border border-white/[0.1] bg-white/[0.03] text-xs font-semibold text-white hover:border-sphera-green/40 transition cursor-pointer"
                          >
                            {t('download.orInstallPwa')}
                          </button>
                        )}
                      </div>

                      <ol className="space-y-2.5 text-sm text-sphera-text-muted pt-1">
                        <li className="flex items-start gap-2.5">
                          <CheckCircle
                            className="w-4 h-4 text-sphera-green shrink-0 mt-0.5"
                            weight="fill"
                          />
                          <span>{t('download.androidStep1')}</span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <CheckCircle
                            className="w-4 h-4 text-sphera-green shrink-0 mt-0.5"
                            weight="fill"
                          />
                          <span>{t('download.androidStep2')}</span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <CheckCircle
                            className="w-4 h-4 text-sphera-green shrink-0 mt-0.5"
                            weight="fill"
                          />
                          <span>{t('download.androidStep3')}</span>
                        </li>
                      </ol>
                    </div>

                    <p className="relative z-10 text-xs text-sphera-text-muted border-t border-white/[0.08] pt-4">
                      {t('download.playStoreSoon')}
                    </p>
                  </SpotlightCard>
                </motion.div>

                {/* iPhone / iPad Card */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.55, delay: 0.08, ease: EDITORIAL_EASE }}
                >
                  <SpotlightCard
                    className={`h-full rounded-3xl border p-7 sm:p-8 space-y-6 flex flex-col justify-between transition-colors ${
                      os === 'ios'
                        ? 'bg-[#101813] border-sphera-green/50 shadow-[0_28px_74px_-28px_rgba(34,197,94,0.32)]'
                        : 'bg-[#0f1215] border-white/[0.09]'
                    }`}
                  >
                    {os === 'ios' && <BorderBeam />}
                    <div className="relative z-10 space-y-5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-2xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
                            <AppleLogo className="w-6 h-6" weight="fill" />
                          </div>
                          <div>
                            <h2 className="font-display text-xl font-bold text-white">
                              iPhone &amp; iPad
                            </h2>
                            <p className="text-xs text-sphera-text-muted">
                              {t('download.iosSubtitle')}
                            </p>
                          </div>
                        </div>
                        {os === 'ios' && (
                          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-sphera-green/15 border border-sphera-green/35 text-sphera-green">
                            {t('download.yourDevice')}
                          </span>
                        )}
                      </div>

                      <ol className="space-y-2.5">
                        <li className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                          <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
                            <Export className="w-4 h-4" weight="bold" />
                          </div>
                          <p className="text-sm text-zinc-200 leading-snug">
                            <span className="font-semibold text-white mr-1">1.</span>
                            {t('mobile.iosStep1')}
                          </p>
                        </li>
                        <li className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5">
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

                    <div className="relative z-10 border-t border-white/[0.08] pt-4 flex items-center justify-between gap-2">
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
                  </SpotlightCard>
                </motion.div>
              </div>

              {/* Architectural Hairline Capabilities Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-3 border-t border-white/[0.08]">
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
                ].map((feat, idx) => (
                  <motion.div
                    key={feat.title}
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.4 }}
                    transition={{ duration: 0.45, delay: idx * 0.08, ease: EDITORIAL_EASE }}
                    className={`py-7 flex items-start gap-3.5 ${
                      idx > 0 ? 'sm:border-l border-white/[0.08] sm:pl-6' : ''
                    } ${idx < 2 ? 'sm:pr-6' : ''}`}
                  >
                    <div className="w-9 h-9 rounded-xl bg-sphera-green/12 border border-sphera-green/25 text-sphera-green flex items-center justify-center shrink-0">
                      <feat.icon className="w-4 h-4" weight="bold" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-white">{feat.title}</h3>
                      <p className="text-xs text-sphera-text-muted mt-1 leading-relaxed">
                        {feat.desc}
                      </p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          </section>
        </main>

        <SpheraFooter />
      </div>
    </MotionConfig>
  )
}
