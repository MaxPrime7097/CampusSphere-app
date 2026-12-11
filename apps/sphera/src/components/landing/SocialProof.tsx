import React from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Brain, GraduationCap, LockKey, ShieldCheck } from '@phosphor-icons/react'
import { useSpheraAuth } from '../../contexts/SpheraAuthContext'
import { Reveal } from '../public/SpheraMotion'
import { BorderBeam, SpotlightCard } from '../public/StudioEffects'

export function SocialProof() {
  const { t } = useTranslation('landing')
  const { isAuthenticated } = useSpheraAuth()

  const pillars = [
    {
      index: '01',
      icon: ShieldCheck,
      title: t('socialProof.pillars.fidelity.title'),
      desc: t('socialProof.pillars.fidelity.desc'),
    },
    {
      index: '02',
      icon: Brain,
      title: t('socialProof.pillars.activeRecall.title'),
      desc: t('socialProof.pillars.activeRecall.desc'),
    },
    {
      index: '03',
      icon: LockKey,
      title: t('socialProof.pillars.privacy.title'),
      desc: t('socialProof.pillars.privacy.desc'),
    },
    {
      index: '04',
      icon: GraduationCap,
      title: t('socialProof.pillars.multidisciplinary.title'),
      desc: t('socialProof.pillars.multidisciplinary.desc'),
    },
  ]

  return (
    <section className="py-20 md:py-28 border-t border-white/[0.06] relative overflow-hidden">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 relative z-10">
        <Reveal className="max-w-2xl mb-14">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-sphera-green mb-3">
            {t('socialProof.eyebrow')}
          </p>
          <h2 className="font-display text-3xl sm:text-4xl md:text-[42px] font-bold tracking-[-0.025em] text-white mb-4 leading-[1.08]">
            {t('socialProof.title')}
          </h2>
          <p className="text-sphera-text-muted text-base md:text-lg leading-relaxed">
            {t('socialProof.subtitle')}
          </p>
        </Reveal>

        {/* ── Vercel / Linear Architectural Hairline Grid (no repetitive floating cards) ── */}
        <Reveal delay={60} className="mb-14">
          <div className="relative border border-white/[0.08] bg-[#0c0e11]">
            {/* Crisp architectural corner crosshairs */}
            <span
              aria-hidden="true"
              className="pointer-events-none hidden md:flex items-center justify-center absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-6 h-6 text-sphera-green/70 font-mono text-sm select-none bg-[#0c0e11]"
            >
              +
            </span>

            <div className="grid grid-cols-1 md:grid-cols-2">
              {pillars.map((pillar, idx) => {
                const Icon = pillar.icon
                const borderClasses =
                  idx === 0
                    ? ''
                    : idx === 1
                      ? 'border-t md:border-t-0 md:border-l border-white/[0.08]'
                      : idx === 2
                        ? 'border-t border-white/[0.08]'
                        : 'border-t md:border-l border-white/[0.08]'

                return (
                  <SpotlightCard
                    key={pillar.index}
                    className={`p-7 sm:p-9 lg:p-10 group transition-colors ${borderClasses}`}
                  >
                    <div className="relative z-10">
                      <div className="flex items-center justify-between gap-3 mb-6">
                        <div className="w-10 h-10 rounded-xl bg-sphera-green/10 border border-sphera-green/25 flex items-center justify-center text-sphera-green transition-transform duration-300 group-hover:scale-105">
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="font-mono text-[11px] text-sphera-text-muted/70">
                          {pillar.index}
                        </span>
                      </div>
                      <h3 className="font-display text-lg sm:text-xl font-bold text-white mb-2.5 group-hover:text-sphera-green transition-colors">
                        {pillar.title}
                      </h3>
                      <p className="text-sm text-sphera-text-muted leading-relaxed">
                        {pillar.desc}
                      </p>
                    </div>
                  </SpotlightCard>
                )
              })}
            </div>
          </div>
        </Reveal>

        {/* ── Atmospheric Border-Beam CTA Strip ── */}
        <Reveal delay={140}>
          <div className="relative p-8 sm:p-11 rounded-3xl bg-gradient-to-br from-[#101c15] via-[#0e1312] to-[#0b0e10] border border-white/[0.08] overflow-hidden flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-[0_32px_90px_-34px_rgba(34,197,94,0.3)]">
            <BorderBeam />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[radial-gradient(circle,rgba(34,197,94,0.22)_0%,transparent_70%)] blur-3xl"
            />
            <div className="relative z-10 max-w-xl">
              <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white mb-2">
                {t('socialProof.banner.title')}
              </h3>
              <p className="text-sm sm:text-base text-sphera-text-muted leading-relaxed">
                {t('socialProof.banner.desc')}
              </p>
            </div>
            <Link
              to={isAuthenticated ? '/app' : '/register'}
              className="relative z-10 sphera-primary-btn sphera-shimmer-btn px-7 py-3.5 text-sm sm:text-base shrink-0 inline-flex items-center gap-2 group"
            >
              <span>{t('socialProof.banner.cta')}</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
