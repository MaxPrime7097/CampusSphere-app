import React from 'react'
import { Link } from 'react-router-dom'
import { Lightning as Zap, Users, Trophy, Clock, ArrowRight, Play, Sparkle } from '@phosphor-icons/react'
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
    <section className="py-20 md:py-28 border-t border-sphera-border/70 bg-[#0f1114] relative overflow-hidden">
      <div className="absolute right-0 top-1/2 -translate-y-1/2 w-[560px] h-[560px] bg-[radial-gradient(circle,rgba(34,197,94,0.08)_0%,transparent_70%)] blur-3xl pointer-events-none" />

      <div className="container mx-auto max-w-6xl px-4 sm:px-6 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Narrative */}
          <Reveal className="lg:col-span-6 space-y-6">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-sphera-green inline-flex items-center gap-2">
              <Zap className="w-3.5 h-3.5" weight="fill" />
              {t('liveSection.badge')}
            </p>

            <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold text-white tracking-tight leading-[1.08]">
              {t('liveSection.titlePrefix')}{' '}
              <span className="text-sphera-green">{t('liveSection.titleHighlight')}</span>
              {t('liveSection.titleSuffix')}
            </h2>

            <p className="text-base md:text-lg text-sphera-text-muted leading-relaxed">
              {t('liveSection.description')}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              {bullets.map((b, idx) => {
                const Icon = b.icon
                return (
                  <div key={idx} className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-sphera-bg border border-sphera-border text-sphera-green shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-white">{b.title}</h3>
                      <p className="text-xs text-sphera-text-muted leading-relaxed">{b.desc}</p>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3.5 pt-3">
              <Link
                to="/live"
                className="sphera-primary-btn text-sm px-6 py-3 inline-flex items-center gap-2 group"
              >
                <Play className="w-4 h-4" weight="fill" />
                <span>{t('liveSection.launchGame')}</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </Link>
              <Link
                to="/sphera-live"
                className="rounded-xl border border-sphera-border bg-sphera-bg hover:border-sphera-green/40 hover:bg-sphera-surface text-white text-sm px-6 py-3 font-semibold transition-colors"
              >
                {t('liveSection.learnMore')}
              </Link>
            </div>
          </Reveal>

          {/* Right: Real Sphera Live Desktop + Mobile Preview */}
          <Reveal delay={120} className="lg:col-span-6">
            <div className="relative group">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-x-4 top-1/2 -translate-y-1/2 h-[72%] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.18)_0%,rgba(34,197,94,0.04)_50%,transparent_75%)] blur-3xl opacity-85"
              />
              <img
                src="/sphera_live_preview.webp"
                alt={t('liveSection.mockup.roomTitle')}
                width={1500}
                height={991}
                loading="lazy"
                decoding="async"
                className="relative z-10 w-full h-auto block select-none drop-shadow-[0_28px_60px_rgba(0,0,0,0.7)] transition-transform duration-700 ease-out group-hover:scale-[1.015]"
              />
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
