import React from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { useTranslation } from 'react-i18next'
import { MotionConfig, motion } from 'motion/react'
import { SpheraHeader } from '../components/layout/SpheraHeader'
import { SpheraFooter } from '../components/layout/SpheraFooter'
import { useSpheraAuth } from '../contexts/SpheraAuthContext'
import { BorderBeam, SpotlightCard } from '../components/public/StudioEffects'
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  Brain,
  ChatCircle,
  Check,
  FileText,
  Gift,
  GitFork,
  Highlighter,
  Lightning as Zap,
  NotePencil,
  Sparkle,
  Stack,
  Waveform,
} from '@phosphor-icons/react'

const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const

export default function Pricing() {
  const { t } = useTranslation('pricing')
  const { isAuthenticated } = useSpheraAuth()

  const featureCards = [
    { icon: FileText, label: t('features.items.sheets.title'), desc: t('features.items.sheets.description') },
    { icon: NotePencil, label: t('features.items.annales.title'), desc: t('features.items.annales.description') },
    { icon: Brain, label: t('features.items.quiz.title'), desc: t('features.items.quiz.description') },
    { icon: Stack, label: t('features.items.flashcards.title'), desc: t('features.items.flashcards.description') },
    { icon: ChatCircle, label: t('features.items.qa.title'), desc: t('features.items.qa.description') },
    { icon: Highlighter, label: t('features.items.reader.title'), desc: t('features.items.reader.description') },
    { icon: Waveform, label: t('features.items.audio.title'), desc: t('features.items.audio.description') },
    { icon: GitFork, label: t('features.items.mindmap.title'), desc: t('features.items.mindmap.description') },
    { icon: Zap, label: t('features.items.live.title'), desc: t('features.items.live.description') },
  ]

  const cardFeatures = t('card.features', { returnObjects: true }) as string[]
  const proFeatures = t('proCard.features', { returnObjects: true }) as string[]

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
          {/* ── ACT I: Obsidian Hero + Border-Beam Plan Cards ── */}
          <section className="sphera-stage-dark pt-16 pb-24 md:pt-24 md:pb-28 relative overflow-hidden">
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
              <div className="text-center max-w-3xl mx-auto mb-16">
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

              {/* 2-Column Plan Cards */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-5xl mx-auto items-stretch">
                {/* Beta Free Card */}
                <motion.div
                  initial={{ opacity: 0, y: 22 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.16, ease: EDITORIAL_EASE }}
                  className="lg:col-span-7"
                >
                  <SpotlightCard className="h-full rounded-3xl bg-[#101813] border border-sphera-green/50 p-8 sm:p-10 flex flex-col justify-between shadow-[0_32px_90px_-32px_rgba(34,197,94,0.34)]">
                    <BorderBeam />
                    <div className="relative z-10">
                      <div className="flex items-center justify-between gap-3 mb-6">
                        <h2 className="font-display text-xl font-bold text-white">
                          {t('card.planName')}
                        </h2>
                        <span className="font-mono text-[11px] font-semibold uppercase tracking-wider px-3 py-1 rounded-full bg-sphera-green/15 border border-sphera-green/35 text-sphera-green">
                          {t('card.badge')}
                        </span>
                      </div>

                      <div className="mb-6 pb-6 border-b border-white/[0.08]">
                        <span className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-white">
                          {t('card.price')}
                        </span>
                        <span className="block font-mono text-sphera-green/90 mt-2 text-xs sm:text-sm">
                          {t('card.pricePeriod')}
                        </span>
                      </div>

                      {/* Transparent Quota Scale */}
                      <div className="rounded-2xl border border-white/[0.08] bg-black/35 p-4 mb-6 space-y-2 text-xs">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-sphera-text-muted mb-2">
                          {t('card.quotaTitle')}
                        </p>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-zinc-200">{t('card.quotaFullLabel')}</span>
                          <span className="font-mono font-semibold text-white shrink-0">
                            {t('card.quotaFullCost')}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-zinc-200">{t('card.quotaTargetedLabel')}</span>
                          <span className="font-mono font-semibold text-sphera-green shrink-0">
                            {t('card.quotaTargetedCost')}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-white/[0.08]">
                          <span className="text-zinc-200">{t('card.quotaFreeLabel')}</span>
                          <span className="font-mono font-semibold text-emerald-400 shrink-0">
                            {t('card.quotaFreeCost')}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-white/[0.08]">
                          <span className="text-zinc-200">{t('card.quotaReferralLabel')}</span>
                          <span className="font-mono font-semibold text-sphera-green shrink-0">
                            {t('card.quotaReferralCost')}
                          </span>
                        </div>
                      </div>

                      <ul className="space-y-3 mb-8">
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
                  transition={{ duration: 0.6, delay: 0.24, ease: EDITORIAL_EASE }}
                  className="lg:col-span-5"
                >
                  <SpotlightCard className="h-full rounded-3xl bg-[#0f1215] border border-white/[0.09] p-8 sm:p-9 flex flex-col justify-between">
                    <div className="relative z-10">
                      <div className="flex items-center justify-between gap-3 mb-6">
                        <h2 className="font-display text-xl font-bold text-white">
                          {t('proCard.planName')}
                        </h2>
                        <span className="font-mono text-[11px] font-semibold uppercase tracking-wider px-3 py-1 rounded-full bg-white/[0.05] border border-white/[0.1] text-sphera-text-muted">
                          {t('proCard.badge')}
                        </span>
                      </div>

                      <div className="mb-6 pb-6 border-b border-white/[0.08]">
                        <span className="font-display text-3xl font-bold text-white inline-flex items-center gap-2">
                          <Sparkle className="w-6 h-6 text-sphera-green" />
                          {t('proCard.priceLabel')}
                        </span>
                        <span className="block font-mono text-xs text-sphera-green/90 mt-2">
                          {t('proCard.pricePeriod')}
                        </span>
                      </div>

                      <p className="text-sm text-sphera-text-muted leading-relaxed mb-6">
                        {t('proCard.description')}
                      </p>

                      <ul className="space-y-3 mb-8">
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
            </div>
          </section>

          {/* ── ACT II: Warm Ivory Paper — Referral Bonus Strip + 9-Item Editorial Grid ── */}
          <section className="sphera-stage-paper py-24 md:py-28 relative overflow-hidden">
            <div className="container mx-auto px-4 sm:px-6 max-w-6xl relative z-10">
              {/* Referral +3 Highlight on Warm Paper */}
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

              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.55, ease: EDITORIAL_EASE }}
                className="max-w-2xl mb-12"
              >
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700 mb-2.5">
                  {t('features.eyebrow')}
                </p>
                <h2 className="text-3xl sm:text-4xl font-display font-bold tracking-[-0.025em] sphera-ink">
                  {t('features.title')}
                </h2>
              </motion.div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {featureCards.map((f, i) => {
                  const Icon = f.icon
                  return (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, y: 16 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.25 }}
                      transition={{ duration: 0.45, delay: (i % 3) * 0.06, ease: EDITORIAL_EASE }}
                      className="sphera-paper-card sphera-panel-lift rounded-2xl p-6"
                    >
                      <div className="w-10 h-10 rounded-xl bg-emerald-600/10 border border-emerald-600/20 flex items-center justify-center mb-4">
                        <Icon className="w-5 h-5 text-emerald-700" />
                      </div>
                      <h3 className="font-display sphera-ink font-bold text-base mb-1.5">
                        {f.label}
                      </h3>
                      <p className="sphera-ink-muted text-sm leading-relaxed">{f.desc}</p>
                    </motion.div>
                  )
                })}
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
