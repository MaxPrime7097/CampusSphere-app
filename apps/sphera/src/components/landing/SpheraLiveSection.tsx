import React from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Clock,
  Lightning as Zap,
  Play,
  Sparkle,
  Trophy,
  Users,
} from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { Reveal } from '../public/SpheraMotion'

export function SpheraLiveSection() {
  const { t } = useTranslation('landing')

  const bullets = [
    { icon: Users, title: t('liveSection.bullet1Title'), desc: t('liveSection.bullet1Desc') },
    { icon: Clock, title: t('liveSection.bullet2Title'), desc: t('liveSection.bullet2Desc') },
    { icon: Trophy, title: t('liveSection.bullet3Title'), desc: t('liveSection.bullet3Desc') },
    { icon: Sparkle, title: t('liveSection.bullet4Title'), desc: t('liveSection.bullet4Desc') },
  ]

  return (
    <section className="py-20 md:py-28 border-t border-white/[0.06] bg-[#0b0d0f] relative overflow-hidden">
      <div
        aria-hidden="true"
        className="absolute right-0 top-1/2 -translate-y-1/2 w-[680px] h-[540px] bg-[radial-gradient(circle,rgba(34,197,94,0.12)_0%,transparent_68%)] blur-3xl pointer-events-none"
      />

      <div className="container mx-auto max-w-6xl px-4 sm:px-6 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-12 items-center">
          {/* Left Narrative */}
          <Reveal className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2.5 rounded-full border border-sphera-green/30 bg-sphera-green/[0.08] px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-sphera-green">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sphera-green opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-sphera-green" />
              </span>
              <Zap className="w-3.5 h-3.5" weight="fill" />
              <span>{t('liveSection.badge')}</span>
            </div>

            <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold text-white tracking-[-0.025em] leading-[1.06]">
              {t('liveSection.titlePrefix')}{' '}
              <span className="text-sphera-green">{t('liveSection.titleHighlight')}</span>
              {t('liveSection.titleSuffix')}
            </h2>

            <p className="text-base md:text-lg text-sphera-text-muted leading-relaxed">
              {t('liveSection.description')}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5 pt-2 border-t border-white/[0.07]">
              {bullets.map((b, idx) => {
                const Icon = b.icon
                return (
                  <div key={idx} className="flex items-start gap-3 pt-1">
                    <div className="w-8 h-8 rounded-lg bg-sphera-green/10 border border-sphera-green/25 text-sphera-green flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-white">{b.title}</h3>
                      <p className="text-xs text-sphera-text-muted mt-0.5 leading-relaxed">
                        {b.desc}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                to="/live"
                className="sphera-primary-btn sphera-shimmer-btn text-sm px-6 py-3 inline-flex items-center gap-2 group"
              >
                <Play className="w-4 h-4" weight="fill" />
                <span>{t('liveSection.launchGame')}</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </Link>
              <Link
                to="/sphera-live"
                className="rounded-xl border border-white/[0.1] bg-white/[0.03] hover:border-sphera-green/45 hover:bg-white/[0.07] text-white text-sm px-6 py-3 font-semibold transition-colors"
              >
                {t('liveSection.learnMore')}
              </Link>
            </div>
          </Reveal>

          {/* Right: Real Sphera Live Desktop + Mobile Preview with Live Sonar Rings */}
          <Reveal delay={120} className="lg:col-span-6">
            <div className="relative group flex items-center justify-center py-4">
              {/* Subtle concentric sonar waves */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
              >
                <span className="sphera-sonar-ring absolute w-72 h-72 sm:w-96 sm:h-96 rounded-full border border-sphera-green/20" />
                <span
                  className="sphera-sonar-ring absolute w-72 h-72 sm:w-96 sm:h-96 rounded-full border border-sphera-green/15"
                  style={{ animationDelay: '2.25s' }}
                />
              </div>

              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-x-4 top-1/2 -translate-y-1/2 h-[72%] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.22)_0%,rgba(34,197,94,0.05)_50%,transparent_75%)] blur-3xl opacity-90"
              />
              <img
                src="/sphera_live_preview.webp"
                alt={t('liveSection.mockup.roomTitle')}
                width={1500}
                height={991}
                loading="lazy"
                decoding="async"
                className="relative z-10 w-full h-auto block select-none drop-shadow-[0_32px_68px_rgba(0,0,0,0.75)] transition-transform duration-700 ease-out group-hover:scale-[1.02]"
              />
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
