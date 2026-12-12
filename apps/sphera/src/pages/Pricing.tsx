import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { SpheraHeader } from '../components/layout/SpheraHeader'
import { SpheraFooter } from '../components/layout/SpheraFooter'
import { useSpheraAuth } from '../contexts/SpheraAuthContext'
import { BorderBeam, SpotlightCard } from '../components/public/StudioEffects'
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  Check,
  CheckCircle,
  Gift,
  SlidersHorizontal,
  Sparkle,
} from '@phosphor-icons/react'

type ProfileKey = 'calm' | 'cc' | 'exams'

interface ComparisonRow {
  label: string
  free: string
  pro: string
}

const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const

export default function Pricing() {
  const { t } = useTranslation('pricing')
  const { isAuthenticated } = useSpheraAuth()
  const [simProfile, setSimProfile] = useState<ProfileKey>('cc')

  const cardFeatures = t('card.features', { returnObjects: true }) as string[]
  const proFeatures = t('proCard.features', { returnObjects: true }) as string[]
  const comparisonRows = t('comparison.rows', { returnObjects: true }) as ComparisonRow[]

  const profiles: {
    key: ProfileKey
    tab: string
    used: string
    percent: number
    summary: string
    items: string[]
  }[] = (['calm', 'cc', 'exams'] as const).map((key) => ({
    key,
    tab: t(`simulator.profiles.${key}.tab`),
    used: t(`simulator.profiles.${key}.used`),
    percent: key === 'calm' ? 65 : key === 'cc' ? 95 : 100,
    summary: t(`simulator.profiles.${key}.summary`),
    items: t(`simulator.profiles.${key}.items`, { returnObjects: true }) as string[],
  }))

  const activeSim = profiles.find((p) => p.key === simProfile) ?? profiles[1]

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-col min-h-screen bg-[#090b0d] font-sans selection:bg-sphera-green/30">
        <Helmet>
          <title>{t('seo.title')}</title>
          <meta name="description" content={t('seo.description')} />
          <link rel="canonical" href="https://sphera.campussphere.app/pricing" />
          <meta property="og:title" content={t('seo.ogTitle')} />
          <meta property="og:description" content={t('seo.ogDescription')} />
          <meta property="og:url" content="https://sphera.campussphere.app/pricing" />
          <meta property="og:type" content="website" />
          <meta property="og:image" content="https://sphera.campussphere.app/sphera_preview.png" />
          <meta name="twitter:card" content="summary_large_image" />
          <meta name="twitter:title" content={t('seo.twitterTitle')} />
          <meta name="twitter:description" content={t('seo.twitterDescription')} />
          <meta name="twitter:image" content="https://sphera.campussphere.app/sphera_preview.png" />
        </Helmet>

        <SpheraHeader />

        <main className="flex-1 overflow-x-clip">
          {/* ── ACT I: Obsidian Hero + Plan Cards Above the Fold + Compact Simulator ── */}
          <section className="sphera-stage-dark pt-16 pb-20 md:pt-24 md:pb-24 relative overflow-hidden">
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none opacity-45"
              style={{
                backgroundImage: 'radial-gradient(rgba(255,255,255,0.08) 1px, transparent 1px)',
                backgroundSize: '28px 28px',
                maskImage: 'radial-gradient(ellipse 75% 55% at 50% 18%, black 15%, transparent 78%)',
              }}
            />
            <div
              aria-hidden="true"
              className="absolute -top-24 left-1/2 -translate-x-1/2 w-[820px] h-[420px] bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.14)_0%,transparent_70%)] blur-3xl pointer-events-none"
            />

            <div className="container mx-auto px-4 sm:px-6 max-w-6xl relative z-10">
              <div className="text-center max-w-3xl mx-auto mb-14">
                <motion.p
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, ease: EDITORIAL_EASE }}
                  className="font-mono text-xs uppercase tracking-[0.2em] text-sphera-green mb-3"
                >
                  {t('hero.eyebrow')}
                </motion.p>
                <motion.h1
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.06, ease: EDITORIAL_EASE }}
                  className="text-4xl sm:text-5xl md:text-6xl font-display font-bold tracking-[-0.035em] text-white mb-5 leading-[1.05]"
                >
                  {t('hero.titlePart1')}{' '}
                  <span className="bg-gradient-to-r from-sphera-green via-emerald-300 to-green-400 bg-clip-text text-transparent">
                    {t('hero.titlePart2')}
                  </span>
                </motion.h1>
                <motion.p
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.12, ease: EDITORIAL_EASE }}
                  className="text-base sm:text-lg text-sphera-text-muted max-w-2xl mx-auto leading-relaxed"
                >
                  {t('hero.subtitle')}
                </motion.p>
              </div>

              {/* 2-Column Plan Cards First */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-5xl mx-auto items-stretch mb-10">
                {/* Beta Free Card */}
                <motion.div
                  initial={{ opacity: 0, y: 22 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.55, delay: 0.14, ease: EDITORIAL_EASE }}
                  className="lg:col-span-7"
                >
                  <SpotlightCard className="h-full rounded-3xl bg-[#101813] border border-sphera-green/50 p-7 sm:p-9 flex flex-col justify-between shadow-[0_32px_90px_-32px_rgba(34,197,94,0.34)]">
                    <BorderBeam />
                    <div className="relative z-10">
                      <div className="flex items-center justify-between gap-3 mb-5">
                        <h2 className="font-display text-xl font-bold text-white">
                          {t('card.planName')}
                        </h2>
                        <span className="font-mono text-[11px] font-semibold uppercase tracking-wider px-3 py-1 rounded-full bg-sphera-green/15 border border-sphera-green/35 text-sphera-green">
                          {t('card.badge')}
                        </span>
                      </div>

                      <div className="mb-6 pb-5 border-b border-white/[0.08]">
                        <span className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-white">
                          {t('card.price')}
                        </span>
                        <span className="block font-mono text-sphera-green/90 mt-2 text-xs sm:text-sm">
                          {t('card.pricePeriod')}
                        </span>
                      </div>

                      <ul className="space-y-3 mb-7">
                        {Array.isArray(cardFeatures) &&
                          cardFeatures.map((f, i) => (
                            <li key={i} className="flex items-start gap-3">
                              <div className="w-5 h-5 rounded-full bg-sphera-green/15 border border-sphera-green/35 flex items-center justify-center shrink-0 mt-0.5">
                                <Check className="w-3 h-3 text-sphera-green" weight="bold" />
                              </div>
                              <span className="text-zinc-100 text-sm leading-relaxed">{f}</span>
                            </li>
                          ))}
                      </ul>
                    </div>

                    <Link
                      to={isAuthenticated ? '/app' : '/register'}
                      className="relative z-10 sphera-primary-btn sphera-shimmer-btn w-full py-3.5 text-sm inline-flex items-center justify-center gap-2 group"
                    >
                      <span>{t('card.cta')}</span>
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </Link>
                  </SpotlightCard>
                </motion.div>

                {/* Coming Soon Pro / Exam Pass Card */}
                <motion.div
                  initial={{ opacity: 0, y: 22 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.55, delay: 0.2, ease: EDITORIAL_EASE }}
                  className="lg:col-span-5"
                >
                  <SpotlightCard className="h-full rounded-3xl bg-[#0f1215] border border-white/[0.09] p-7 sm:p-8 flex flex-col justify-between">
                    <div className="relative z-10">
                      <div className="flex items-center justify-between gap-3 mb-5">
                        <h2 className="font-display text-xl font-bold text-white">
                          {t('proCard.planName')}
                        </h2>
                        <span className="font-mono text-[11px] font-semibold uppercase tracking-wider px-3 py-1 rounded-full bg-white/[0.05] border border-white/[0.1] text-sphera-text-muted">
                          {t('proCard.badge')}
                        </span>
                      </div>

                      <div className="mb-6 pb-5 border-b border-white/[0.08]">
                        <span className="font-display text-3xl font-bold text-white inline-flex items-center gap-2">
                          <Sparkle className="w-6 h-6 text-sphera-green" />
                          {t('proCard.priceLabel')}
                        </span>
                        <span className="block font-mono text-xs text-sphera-green/90 mt-2">
                          {t('proCard.pricePeriod')}
                        </span>
                      </div>

                      <p className="text-sm text-sphera-text-muted leading-relaxed mb-5">
                        {t('proCard.description')}
                      </p>

                      <ul className="space-y-2.5 mb-7">
                        {Array.isArray(proFeatures) &&
                          proFeatures.map((f, i) => (
                            <li key={i} className="flex items-start gap-2.5">
                              <Check className="w-4 h-4 text-sphera-green shrink-0 mt-0.5" />
                              <span className="text-sphera-text-muted text-sm leading-relaxed">
                                {f}
                              </span>
                            </li>
                          ))}
                      </ul>
                    </div>

                    <a
                      href="#waitlist"
                      className="relative z-10 w-full py-3.5 rounded-xl font-semibold text-sm text-white border border-white/[0.12] bg-white/[0.03] hover:border-sphera-green/50 hover:bg-white/[0.08] transition-colors inline-flex items-center justify-center gap-2"
                    >
                      <Bell className="w-4 h-4 text-sphera-green" />
                      {t('proCard.cta')}
                    </a>
                  </SpotlightCard>
                </motion.div>
              </div>

              {/* ── Compact Horizontal Weekly Quota Simulator Strip ── */}
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.5, ease: EDITORIAL_EASE }}
                className="max-w-5xl mx-auto rounded-2xl border border-white/[0.09] bg-[#0e1215]/95 p-5 sm:p-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.07]">
                  <div className="flex items-center gap-2 min-w-0">
                    <SlidersHorizontal className="w-4 h-4 text-sphera-green shrink-0" />
                    <span className="font-display text-sm sm:text-base font-bold text-white truncate">
                      {t('simulator.title')}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 sm:inline-flex w-full sm:w-auto items-center gap-1 rounded-2xl sm:rounded-full border border-white/[0.1] bg-black/45 p-1 shrink-0">
                    {profiles.map((p) => {
                      const active = p.key === simProfile
                      return (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => setSimProfile(p.key)}
                          className={`relative rounded-xl sm:rounded-full px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold text-center whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            active ? 'text-black' : 'text-sphera-text-muted hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="pricing-sim-pill"
                              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                              className="absolute inset-0 rounded-xl sm:rounded-full bg-sphera-green"
                            />
                          )}
                          <span className="relative z-10">{p.tab}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeSim.key}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="pt-4 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center"
                  >
                    <div className="lg:col-span-4 space-y-2">
                      <div className="flex items-baseline gap-2">
                        <span className="font-display text-3xl font-bold text-white">
                          {activeSim.used}
                        </span>
                        <span className="font-mono text-[11px] text-sphera-green">
                          {t('simulator.usedLabel')}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                        <motion.div
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: activeSim.percent / 100 }}
                          transition={{ duration: 0.45, ease: EDITORIAL_EASE }}
                          style={{ transformOrigin: 'left' }}
                          className={`h-full w-full rounded-full ${
                            activeSim.key === 'exams'
                              ? 'bg-gradient-to-r from-sphera-green to-amber-400'
                              : 'bg-sphera-green'
                          }`}
                        />
                      </div>
                      <p className="text-xs text-sphera-text-muted leading-relaxed">
                        {activeSim.summary}
                      </p>
                    </div>

                    <ul className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
                      {Array.isArray(activeSim.items) &&
                        activeSim.items.map((item, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2 text-xs text-zinc-200 leading-snug"
                          >
                            <CheckCircle
                              className="w-3.5 h-3.5 text-sphera-green shrink-0 mt-0.5"
                              weight="fill"
                            />
                            <span>{item}</span>
                          </li>
                        ))}
                    </ul>
                  </motion.div>
                </AnimatePresence>
              </motion.div>
            </div>
          </section>

          {/* ── ACT II: Warm Ivory Paper — Referral Strip + Clean Hairline Comparison Matrix ── */}
          <section className="sphera-stage-paper py-24 md:py-28 relative overflow-hidden">
            <div className="container mx-auto px-4 sm:px-6 max-w-5xl relative z-10">
              {/* Referral +3 Highlight */}
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.55, ease: EDITORIAL_EASE }}
                className="sphera-paper-card rounded-3xl p-6 sm:p-8 mb-16 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5"
              >
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-600/12 border border-emerald-600/20 text-emerald-700 flex items-center justify-center shrink-0">
                    <Gift className="w-5 h-5" weight="duotone" />
                  </div>
                  <div>
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-700">
                      {t('card.quotaReferralCost')}
                    </p>
                    <h2 className="font-display text-xl sm:text-2xl font-bold sphera-ink mt-0.5">
                      {t('card.quotaReferralLabel')}
                    </h2>
                  </div>
                </div>
                <Link
                  to={isAuthenticated ? '/app' : '/register'}
                  className="sphera-shimmer-btn rounded-xl bg-[#111513] hover:bg-emerald-600 text-white font-semibold text-sm px-6 py-3 inline-flex items-center gap-2 transition-colors shrink-0"
                >
                  <span>{t('card.cta')}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </motion.div>

              {/* Editorial Comparison Table */}
              <div className="mb-10">
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700 mb-2.5">
                  {t('comparison.eyebrow')}
                </p>
                <h2 className="text-3xl sm:text-4xl font-display font-bold tracking-[-0.025em] sphera-ink">
                  {t('comparison.title')}
                </h2>
              </div>

              {/* Desktop: Crisp 3-Column Editorial Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b-2 border-black/15">
                      <th className="py-4 pr-4 font-mono text-[11px] uppercase tracking-wider sphera-ink-muted">
                        {t('comparison.colFeature')}
                      </th>
                      <th className="py-4 px-4 font-display text-sm font-bold text-emerald-800 whitespace-nowrap">
                        {t('comparison.colFree')}
                      </th>
                      <th className="py-4 pl-4 font-display text-sm font-bold sphera-ink whitespace-nowrap">
                        {t('comparison.colPro')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.09]">
                    {Array.isArray(comparisonRows) &&
                      comparisonRows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-black/[0.02] transition-colors">
                          <td className="py-4 pr-4 text-sm font-medium sphera-ink">{row.label}</td>
                          <td className="py-4 px-4 font-mono text-xs sm:text-sm font-semibold text-emerald-700 whitespace-nowrap">
                            {row.free}
                          </td>
                          <td className="py-4 pl-4 font-mono text-xs sm:text-sm sphera-ink whitespace-nowrap">
                            {row.pro}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile: Zero-Horizontal-Scroll Stacked Editorial Comparison */}
              <div className="md:hidden divide-y divide-black/[0.1] border-y border-black/[0.1]">
                {Array.isArray(comparisonRows) &&
                  comparisonRows.map((row, idx) => (
                    <div key={idx} className="py-4 space-y-2.5">
                      <p className="text-sm font-semibold sphera-ink leading-snug">{row.label}</p>
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="rounded-xl bg-emerald-600/10 border border-emerald-600/20 px-3 py-2">
                          <span className="block font-mono text-[10px] uppercase tracking-wider text-emerald-800/80 mb-0.5">
                            {t('comparison.colFree')}
                          </span>
                          <span className="font-mono font-bold text-emerald-800">{row.free}</span>
                        </div>
                        <div className="rounded-xl bg-white/80 border border-black/[0.08] px-3 py-2">
                          <span className="block font-mono text-[10px] uppercase tracking-wider sphera-ink-muted mb-0.5">
                            {t('comparison.colPro')}
                          </span>
                          <span className="font-mono font-semibold sphera-ink">{row.pro}</span>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </section>

          {/* ── ACT III: Obsidian Waitlist Section ── */}
          <section className="sphera-stage-dark py-20 md:py-28">
            <div className="container mx-auto px-4 sm:px-6 max-w-3xl">
              <motion.section
                id="waitlist"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.6, ease: EDITORIAL_EASE }}
                className="rounded-3xl bg-[#0f1215] border border-white/[0.09] p-6 sm:p-10 scroll-mt-24"
              >
                <div className="text-center max-w-lg mx-auto mb-8">
                  <p className="font-mono text-xs uppercase tracking-[0.2em] text-sphera-green mb-2.5">
                    {t('waitlist.eyebrow')}
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-display font-bold text-white mb-3">
                    {t('waitlist.title')}
                  </h2>
                  <p className="text-sphera-text-muted text-sm leading-relaxed">
                    {t('waitlist.subtitle')}
                  </p>
                </div>

                <div className="w-full rounded-2xl bg-[#111316] border border-white/[0.08] overflow-hidden p-2 sm:p-4">
                  <iframe
                    src="https://tally.so/embed/vGdQbl?alignLeft=1&hideTitle=1&transparentBackground=1&dynamicHeight=1"
                    loading="lazy"
                    width="100%"
                    height="460"
                    frameBorder="0"
                    marginHeight={0}
                    marginWidth={0}
                    title="Sphera Premium Waitlist"
                    className="w-full rounded-xl"
                  />
                </div>

                <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-sphera-text-muted">
                  <span>{t('waitlist.noSpam')}</span>
                  <a
                    href="https://tally.so/r/vGdQbl"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sphera-green hover:underline font-medium"
                  >
                    {t('waitlist.openExternal')}
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </motion.section>
            </div>
          </section>
        </main>

        <SpheraFooter />
      </div>
    </MotionConfig>
  )
}
