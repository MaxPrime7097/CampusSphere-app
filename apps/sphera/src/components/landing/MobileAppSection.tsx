import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  AndroidLogo,
  AppleLogo,
  ArrowRight,
  Camera,
  DownloadSimple,
  Headphones,
  Lightning,
  ShareNetwork,
} from '@phosphor-icons/react'
import { Reveal } from '../public/SpheraMotion'

export function MobileAppSection() {
  const { t } = useTranslation('landing')

  const highlights = [
    {
      icon: Camera,
      title: t('mobileSection.card1Title'),
      desc: t('mobileSection.card1Desc'),
    },
    {
      icon: ShareNetwork,
      title: t('mobileSection.card2Title'),
      desc: t('mobileSection.card2Desc'),
    },
    {
      icon: Headphones,
      title: t('mobileSection.card3Title'),
      desc: t('mobileSection.card3Desc'),
    },
  ]

  return (
    <section className="py-24 md:py-32 border-t border-white/[0.06] bg-gradient-to-b from-sphera-bg via-[#0d1410] to-sphera-bg relative overflow-hidden">
      {/* Dramatic ambient light behind the floating 3-phone fan */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-[8%] top-1/2 -translate-y-1/2 w-[560px] h-[560px] rounded-full bg-[radial-gradient(circle,rgba(34,197,94,0.16)_0%,rgba(16,185,129,0.04)_45%,transparent_72%)] blur-3xl"
      />

      <div className="container mx-auto px-4 sm:px-6 max-w-6xl relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left: Clean Editorial Copy + Borderless Highlights */}
          <Reveal className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-sphera-green">
              <AndroidLogo className="w-4 h-4" weight="fill" />
              <AppleLogo className="w-4 h-4" weight="fill" />
              <span>{t('mobileSection.eyebrow')}</span>
            </div>

            <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold tracking-[-0.025em] text-white leading-[1.06]">
              {t('mobileSection.title')}
            </h2>

            <p className="text-base md:text-lg text-sphera-text-muted leading-relaxed">
              {t('mobileSection.description')}
            </p>

            <div className="divide-y divide-white/[0.07] border-y border-white/[0.07]">
              {highlights.map((item, idx) => {
                const Icon = item.icon
                return (
                  <div key={idx} className="py-4 flex items-start gap-3.5">
                    <div className="w-9 h-9 rounded-xl bg-sphera-green/12 border border-sphera-green/25 text-sphera-green flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-4 h-4" weight="duotone" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                      <p className="text-xs sm:text-sm text-sphera-text-muted mt-0.5 leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/download"
                className="sphera-primary-btn sphera-shimmer-btn text-sm px-6 py-3 inline-flex items-center gap-2 group"
              >
                <DownloadSimple className="w-4 h-4" weight="bold" />
                <span>{t('mobileSection.ctaDownload')}</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link
                to="/demo"
                className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.07] hover:border-sphera-green/45 px-5 py-3 text-sm font-semibold text-white transition"
              >
                <Lightning className="w-4 h-4 text-sphera-green" weight="fill" />
                <span>{t('mobileSection.ctaDemo')}</span>
              </Link>
            </div>
          </Reveal>

          {/* Right: Unboxed Floating 3-iPhone Fan */}
          <Reveal delay={120} className="lg:col-span-6">
            <div className="relative group flex items-center justify-center">
              <img
                src="/previews/mobile-preview.webp"
                alt={t('mobileSection.title')}
                width={1200}
                height={978}
                loading="lazy"
                decoding="async"
                className="relative z-10 w-full max-w-[560px] h-auto block select-none drop-shadow-[0_36px_72px_rgba(0,0,0,0.8)] transition-transform duration-700 ease-out group-hover:scale-[1.03] group-hover:-translate-y-1"
              />
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
