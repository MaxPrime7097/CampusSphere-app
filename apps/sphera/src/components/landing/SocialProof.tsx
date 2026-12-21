import React from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { motion } from 'motion/react'
import { ArrowRight, Brain, GraduationCap, LockKey, ShieldCheck } from '@phosphor-icons/react'
import { useSpheraAuth } from '../../contexts/SpheraAuthContext'
import { SpotlightCard } from '../public/StudioEffects'

const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const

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
    <section className="sphera-stage-dark py-24 md:py-32 relative overflow-hidden">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.6, ease: EDITORIAL_EASE }}
          className="max-w-2xl mb-14"
        >
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-sphera-green mb-3">
            {t('socialProof.eyebrow')}
          </p>
          <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold tracking-[-0.03em] text-white mb-4 leading-[1.06]">
            {t('socialProof.title')}
          </h2>
          <p className="text-sphera-text-muted text-base md:text-lg leading-relaxed">
            {t('socialProof.subtitle')}
          </p>
        </motion.div>

        {/* ── Architectural Hairline Grid with Oversized Editorial Numerals ── */}
        <div className="relative border border-white/[0.09] bg-[#0c0f12] mb-24">
          <span
            aria-hidden="true"
            className="pointer-events-none hidden md:flex items-center justify-center absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-7 h-7 text-sphera-green/80 font-mono text-sm select-none bg-[#0c0f12]"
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
                    ? 'border-t md:border-t-0 md:border-l border-white/[0.09]'
                    : idx === 2
                      ? 'border-t border-white/[0.09]'
                      : 'border-t md:border-l border-white/[0.09]'

              return (
                <SpotlightCard
                  key={pillar.index}
                  className={`p-7 sm:p-10 group transition-colors ${borderClasses}`}
                >
                  <div className="relative z-10">
                    <div className="flex items-start justify-between gap-3 mb-7">
                      <div className="w-10 h-10 rounded-xl bg-sphera-green/10 border border-sphera-green/25 flex items-center justify-center text-sphera-green transition-transform duration-300 group-hover:scale-105">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="font-display text-4xl font-bold tracking-tighter text-white/[0.08] group-hover:text-sphera-green/25 transition-colors select-none">
                        {pillar.index}
                      </span>
                    </div>
                    <h3 className="font-display text-xl font-bold text-white mb-2.5 group-hover:text-sphera-green transition-colors">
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

        {/* ── Monumental Centered Editorial Closing CTA (no boxed-in card) ── */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.35 }}
          transition={{ duration: 0.65, ease: EDITORIAL_EASE }}
          className="relative py-12 sm:py-16 text-center max-w-3xl mx-auto"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-56 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.18)_0%,transparent_70%)] blur-3xl"
          />
          <h3 className="relative z-10 font-display text-3xl sm:text-4xl md:text-5xl font-bold tracking-[-0.03em] text-white leading-[1.08] mb-4">
            {t('socialProof.banner.title')}
          </h3>
          <p className="relative z-10 text-base sm:text-lg text-sphera-text-muted max-w-xl mx-auto mb-8 leading-relaxed">
            {t('socialProof.banner.desc')}
          </p>
          <div className="relative z-10 flex flex-col sm:flex-row items-center justify-center gap-3.5">
            <Link
              to={isAuthenticated ? '/app' : '/register'}
              className="sphera-primary-btn sphera-shimmer-btn px-8 py-4 text-base inline-flex items-center gap-2 group"
            >
              <span>{t('socialProof.banner.cta')}</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <Link
              to="/demo"
              className="rounded-xl border border-white/[0.12] bg-white/[0.03] hover:bg-white/[0.08] hover:border-sphera-green/45 px-7 py-4 text-base font-semibold text-white transition-colors"
            >
              {t('features.tryLiveDemo')}
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
