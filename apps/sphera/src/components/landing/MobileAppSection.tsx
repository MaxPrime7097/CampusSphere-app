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
    <section className="py-20 md:py-28 border-t border-sphera-border/70 bg-sphera-bg relative overflow-hidden">
      <div className="absolute -bottom-24 right-1/4 w-[620px] h-[340px] bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.09)_0%,transparent_70%)] blur-3xl pointer-events-none" />

      <div className="container mx-auto px-4 sm:px-6 max-w-6xl relative z-10">
        <Reveal className="rounded-3xl border border-sphera-border bg-[#111513] p-7 sm:p-10 md:p-12 relative overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-6 space-y-5">
              <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-sphera-green">
                <AndroidLogo className="w-4 h-4" weight="fill" />
                <AppleLogo className="w-4 h-4" weight="fill" />
                <span>{t('mobileSection.eyebrow')}</span>
              </div>

              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white leading-[1.1]">
                {t('mobileSection.title')}
              </h2>

              <p className="text-sm sm:text-base text-sphera-text-muted leading-relaxed">
                {t('mobileSection.description')}
              </p>

              <div className="space-y-3 pt-1">
                {highlights.map((item, idx) => {
                  const Icon = item.icon
                  return (
                    <div key={idx} className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-sphera-green/12 border border-sphera-green/25 text-sphera-green flex items-center justify-center shrink-0 mt-0.5">
                        <Icon className="w-4 h-4" weight="duotone" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                        <p className="text-xs text-sphera-text-muted mt-0.5 leading-relaxed">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  to="/download"
                  className="sphera-primary-btn text-sm px-5 py-3 inline-flex items-center gap-2 group"
                >
                  <DownloadSimple className="w-4 h-4" weight="bold" />
                  <span>{t('mobileSection.ctaDownload')}</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
                <Link
                  to="/demo"
                  className="inline-flex items-center gap-2 rounded-xl border border-sphera-border bg-sphera-surface hover:bg-sphera-surface-2 hover:border-sphera-green/40 px-5 py-3 text-sm font-semibold text-white transition"
                >
                  <Lightning className="w-4 h-4 text-sphera-green" weight="fill" />
                  <span>{t('mobileSection.ctaDemo')}</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6 relative group flex items-center justify-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.2)_0%,rgba(34,197,94,0.04)_52%,transparent_75%)] blur-3xl opacity-85"
              />
              <img
                src="/previews/mobile-preview.webp"
                alt={t('mobileSection.title')}
                width={1200}
                height={978}
                loading="lazy"
                decoding="async"
                className="relative z-10 w-full max-w-[540px] h-auto block select-none drop-shadow-[0_28px_56px_rgba(0,0,0,0.7)] transition-transform duration-700 ease-out group-hover:scale-[1.02]"
              />
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
