import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'motion/react'
import {
  AndroidLogo,
  AppleLogo,
  ArrowRight,
  BellRinging,
  Camera,
  DownloadSimple,
  Headphones,
  Lightning,
  ShareNetwork,
} from '@phosphor-icons/react'

const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const

export function MobileAppSection() {
  const { t } = useTranslation('landing')
  const [activeScene, setActiveScene] = useState(0)

  const scenes = [
    {
      tab: t('mobileSection.scene1Tab'),
      icon: Camera,
      title: t('mobileSection.card1Title'),
      desc: t('mobileSection.card1Desc'),
      tilt: -1.8,
    },
    {
      tab: t('mobileSection.scene2Tab'),
      icon: ShareNetwork,
      title: t('mobileSection.card2Title'),
      desc: t('mobileSection.card2Desc'),
      tilt: -0.5,
    },
    {
      tab: t('mobileSection.scene3Tab'),
      icon: Headphones,
      title: t('mobileSection.card3Title'),
      desc: t('mobileSection.card3Desc'),
      tilt: 0.8,
    },
    {
      tab: t('mobileSection.scene4Tab'),
      icon: BellRinging,
      title: t('mobileSection.card4Title'),
      desc: t('mobileSection.card4Desc'),
      tilt: 1.8,
    },
  ]

  const current = scenes[activeScene] ?? scenes[0]
  const CurrentIcon = current.icon

  return (
    <section className="sphera-stage-paper py-24 md:py-32 relative overflow-hidden">
      {/* Subtle warm editorial vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-[-6%] top-1/2 -translate-y-1/2 w-[560px] h-[560px] rounded-full bg-[radial-gradient(circle,rgba(34,197,94,0.14)_0%,transparent_70%)] blur-3xl"
      />

      <div className="container mx-auto px-4 sm:px-6 max-w-6xl relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left: Paper Editorial Narrative + Tactile 4-Scene Switcher */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.6, ease: EDITORIAL_EASE }}
            className="lg:col-span-6 space-y-6"
          >
            <div className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700">
              <AndroidLogo className="w-4 h-4" weight="fill" />
              <AppleLogo className="w-4 h-4" weight="fill" />
              <span>{t('mobileSection.eyebrow')}</span>
            </div>

            <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold tracking-[-0.03em] sphera-ink leading-[1.06]">
              {t('mobileSection.title')}
            </h2>

            <p className="text-base md:text-lg sphera-ink-muted leading-relaxed">
              {t('mobileSection.description')}
            </p>

            {/* Tactile 4-Scene Switcher (symmetric 2x2 on mobile, capsule on sm+) */}
            <div className="space-y-4 pt-1">
              <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto items-center gap-1.5 rounded-2xl sm:rounded-full border border-black/10 bg-white/80 p-1.5">
                {scenes.map((scene, idx) => {
                  const Icon = scene.icon
                  const isActive = idx === activeScene
                  return (
                    <button
                      key={scene.tab}
                      type="button"
                      onClick={() => setActiveScene(idx)}
                      className={`relative inline-flex items-center justify-center gap-1.5 rounded-xl sm:rounded-full px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        isActive ? 'text-white' : 'text-[#252e29] hover:text-black'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="mobile-scene-pill"
                          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                          className="absolute inset-0 rounded-xl sm:rounded-full bg-[#111513]"
                        />
                      )}
                      <Icon
                        className={`relative z-10 w-3.5 h-3.5 shrink-0 ${
                          isActive ? 'text-sphera-green' : 'text-emerald-700'
                        }`}
                      />
                      <span className="relative z-10 whitespace-nowrap">{scene.tab}</span>
                    </button>
                  )
                })}
              </div>

              <div className="sphera-paper-card rounded-2xl p-5 min-h-[120px]">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeScene}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
                    className="flex items-start gap-3.5"
                  >
                    <div className="w-10 h-10 rounded-xl bg-emerald-600/12 border border-emerald-600/20 text-emerald-700 flex items-center justify-center shrink-0">
                      <CurrentIcon className="w-5 h-5" weight="duotone" />
                    </div>
                    <div>
                      <h3 className="font-display text-base font-bold sphera-ink">
                        {current.title}
                      </h3>
                      <p className="text-xs sm:text-sm sphera-ink-muted mt-1 leading-relaxed">
                        {current.desc}
                      </p>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/download"
                className="sphera-shimmer-btn rounded-xl bg-[#111513] hover:bg-emerald-600 text-white font-bold text-sm px-6 py-3.5 inline-flex items-center gap-2 transition-colors shadow-[0_14px_30px_-10px_rgba(17,21,19,0.45)] group"
              >
                <DownloadSimple
                  className="w-4 h-4 text-sphera-green group-hover:text-white transition-colors"
                  weight="bold"
                />
                <span>{t('mobileSection.ctaDownload')}</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link
                to="/demo"
                className="inline-flex items-center gap-2 rounded-xl border border-black/15 bg-white hover:border-emerald-600/50 px-5 py-3.5 text-sm font-semibold sphera-ink transition"
              >
                <Lightning className="w-4 h-4 text-emerald-600" weight="fill" />
                <span>{t('mobileSection.ctaDemo')}</span>
              </Link>
            </div>
          </motion.div>

          {/* Right: High-Contrast Dark 3-iPhone Fan Floating on Warm Ivory Paper */}
          <div className="lg:col-span-6 flex items-center justify-center">
            <motion.div
              initial={{ opacity: 0, y: 30, scale: 0.94 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.25 }}
              animate={{ rotate: current.tilt }}
              transition={{ type: 'spring', stiffness: 180, damping: 22 }}
              className="relative group"
            >
              <img
                src="/previews/mobile-preview.webp"
                alt={t('mobileSection.title')}
                width={1200}
                height={978}
                loading="lazy"
                decoding="async"
                className="relative z-10 w-full max-w-[560px] h-auto block select-none drop-shadow-[0_32px_54px_rgba(18,21,19,0.3)] transition-transform duration-700 ease-out group-hover:scale-[1.03]"
              />
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  )
}
