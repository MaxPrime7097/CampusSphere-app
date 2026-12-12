import React, { useRef } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { useTranslation } from 'react-i18next'
import { MotionConfig, motion, useScroll, useSpring, useTransform } from 'motion/react'
import { SpheraHeader } from '../components/layout/SpheraHeader'
import { SpheraFooter } from '../components/layout/SpheraFooter'
import { LiveStudentCursor } from '../components/landing/SpheraLiveSection'
import { SpotlightCard } from '../components/public/StudioEffects'
import {
  ArrowRight,
  CheckCircle,
  DeviceMobile as Smartphone,
  FileArrowUp as FileUp,
  FileCode,
  Flame,
  GameController as Gamepad2,
  GearSix as Settings2,
  GraduationCap,
  Lightning as Zap,
  Play,
  SignIn as LogIn,
  Sparkle as Sparkles,
  SpeakerHigh as Volume2,
  Trophy,
} from '@phosphor-icons/react'

const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const

export default function SpheraLiveShowcase() {
  const { t } = useTranslation('showcase')
  const previewRef = useRef<HTMLDivElement | null>(null)

  const { scrollYProgress } = useScroll({
    target: previewRef,
    offset: ['start end', 'center center'],
  })
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 120, damping: 24, mass: 0.4 })
  const rotateX = useTransform(smoothProgress, [0, 1], [10, 0])
  const scale = useTransform(smoothProgress, [0, 1], [0.94, 1])

  const featureItems = [
    { icon: Smartphone, title: t('features.f1Title'), desc: t('features.f1Desc') },
    { icon: Volume2, title: t('features.f2Title'), desc: t('features.f2Desc') },
    { icon: Trophy, title: t('features.f3Title'), desc: t('features.f3Desc') },
    { icon: Flame, title: t('features.f4Title'), desc: t('features.f4Desc') },
    { icon: Zap, title: t('features.f5Title'), desc: t('features.f5Desc') },
    { icon: Sparkles, title: t('features.f6Title'), desc: t('features.f6Desc') },
  ]

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-col min-h-screen bg-[#090b0d] font-sans selection:bg-sphera-green/30">
        <Helmet>
          <title>{t('seo.title')}</title>
          <meta name="description" content={t('seo.description')} />
          <link rel="canonical" href="https://sphera.campussphere.app/sphera-live" />
          <meta property="og:title" content={t('seo.title')} />
          <meta property="og:description" content={t('seo.description')} />
          <meta property="og:image" content="https://sphera.campussphere.app/sphera_live_preview.png" />
          <meta name="twitter:card" content="summary_large_image" />
          <meta name="twitter:title" content={t('seo.title')} />
          <meta name="twitter:description" content={t('seo.description')} />
          <meta name="twitter:image" content="https://sphera.campussphere.app/sphera_live_preview.png" />
        </Helmet>

        <SpheraHeader />

        <main className="flex-1 overflow-x-clip">
          {/* ── ACT I: Obsidian Hero + 4 Figma Cursors + 3D Scroll Preview ── */}
          <section className="sphera-stage-dark relative pt-16 pb-20 md:pt-24 md:pb-28 overflow-hidden text-center">
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none opacity-45"
              style={{
                backgroundImage: 'radial-gradient(rgba(255,255,255,0.08) 1px, transparent 1px)',
                backgroundSize: '28px 28px',
                maskImage: 'radial-gradient(ellipse 78% 55% at 50% 18%, black 15%, transparent 78%)',
              }}
            />
            <div
              aria-hidden="true"
              className="absolute -top-24 left-1/2 -translate-x-1/2 w-[820px] h-[440px] bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.16)_0%,transparent_70%)] blur-3xl pointer-events-none"
            />

            <div className="container mx-auto max-w-5xl px-4 sm:px-6 relative z-10 flex flex-col items-center">
              <motion.p
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, ease: EDITORIAL_EASE }}
                className="font-mono text-xs uppercase tracking-[0.2em] text-sphera-green mb-4 inline-flex items-center gap-2.5"
              >
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sphera-green opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-sphera-green" />
                </span>
                {t('hero.eyebrow')}
              </motion.p>

              <motion.h1
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.06, ease: EDITORIAL_EASE }}
                className="font-display text-4xl sm:text-5xl md:text-6xl lg:text-[66px] font-bold text-white tracking-[-0.035em] leading-[1.04] mb-6"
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
                className="text-base sm:text-lg md:text-xl text-sphera-text-muted max-w-2xl mb-10 leading-relaxed"
              >
                {t('hero.subtitle')}
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.18, ease: EDITORIAL_EASE }}
                className="flex flex-col sm:flex-row items-center gap-3.5 justify-center mb-10 w-full sm:w-auto"
              >
                <Link
                  to="/live"
                  className="sphera-primary-btn sphera-shimmer-btn text-base px-7 py-3.5 w-full sm:w-auto inline-flex items-center justify-center gap-2 group"
                >
                  <Play className="w-4 h-4" weight="fill" />
                  <span>{t('hero.hostCta')}</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </Link>

                <Link
                  to="/live/join"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.03] hover:bg-white/[0.08] hover:border-sphera-green/45 px-7 py-3.5 text-base font-semibold text-white transition-all"
                >
                  <LogIn className="w-4 h-4 text-sphera-green" />
                  <span>{t('hero.joinCta')}</span>
                </Link>
              </motion.div>

              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6, delay: 0.25 }}
                className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs sm:text-sm text-sphera-text-muted mb-12"
              >
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4 text-sphera-green" /> {t('hero.pills.sso')}
                </span>
                <span className="hidden sm:inline text-white/15">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4 text-sphera-green" /> {t('hero.pills.audio')}
                </span>
                <span className="hidden sm:inline text-white/15">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4 text-sphera-green" /> {t('hero.pills.devices')}
                </span>
              </motion.div>

              {/* 3D Scroll Preview Stage + 4 Figma Student Cursors */}
              <div ref={previewRef} className="w-full max-w-5xl [perspective:1600px] relative py-4">
                <LiveStudentCursor
                  name="Nadia K."
                  tag="+980 pts"
                  color="#22c55e"
                  className="left-4 top-2"
                  animateX={[0, 28, -10, 14]}
                  animateY={[0, 14, 24, 4]}
                  duration={7}
                />
                <LiveStudentCursor
                  name="Boris M."
                  tag="×5"
                  color="#38bdf8"
                  className="right-6 top-0"
                  animateX={[0, -24, 12, -16]}
                  animateY={[0, 18, -4, 12]}
                  duration={6.2}
                />
                <LiveStudentCursor
                  name="Amina T."
                  tag="#1"
                  color="#fbbf24"
                  className="left-8 bottom-4"
                  animateX={[0, 26, 8, -10]}
                  animateY={[0, -14, -4, -18]}
                  duration={7.8}
                />
                <LiveStudentCursor
                  name="Kévin D."
                  tag="×3"
                  color="#ef4444"
                  textColor="#ffffff"
                  className="right-6 bottom-6"
                  animateX={[0, -22, 6, -12]}
                  animateY={[0, -16, -2, -12]}
                  duration={6.8}
                />

                <motion.div
                  style={{ rotateX, scale, transformOrigin: '50% 100%' }}
                  className="relative group will-change-transform"
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-x-6 top-1/2 -translate-y-1/2 h-[72%] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.2)_0%,rgba(34,197,94,0.04)_48%,transparent_72%)] blur-3xl opacity-90"
                  />
                  <img
                    src="/sphera_live_preview.webp"
                    alt={t('mockup.quizTitle')}
                    width={1500}
                    height={991}
                    loading="eager"
                    decoding="async"
                    className="relative z-10 w-full h-auto block select-none drop-shadow-[0_32px_70px_rgba(0,0,0,0.78)] transition-transform duration-700 ease-out group-hover:scale-[1.01]"
                  />
                </motion.div>
              </div>
            </div>
          </section>

          {/* ── ACT II: Warm Ivory Paper — 3 Ways to Create + Study vs Fun Duality ── */}
          <section className="sphera-stage-paper py-24 md:py-32 relative overflow-hidden">
            <div className="container mx-auto max-w-6xl px-4 sm:px-6 relative z-10">
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.6, ease: EDITORIAL_EASE }}
                className="max-w-2xl mb-14"
              >
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700 mb-3">
                  {t('ways.eyebrow')}
                </p>
                <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold tracking-[-0.03em] sphera-ink mb-4 leading-[1.06]">
                  {t('ways.title')}
                </h2>
                <p className="sphera-ink-muted text-base md:text-lg leading-relaxed">
                  {t('ways.subtitle')}
                </p>
              </motion.div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-24">
                {[
                  {
                    num: '01',
                    icon: FileUp,
                    title: t('ways.way1.title'),
                    desc: t('ways.way1.description'),
                    tag: t('ways.way1.tag'),
                  },
                  {
                    num: '02',
                    icon: Settings2,
                    title: t('ways.way2.title'),
                    desc: t('ways.way2.description'),
                    tag: t('ways.way2.tag'),
                  },
                  {
                    num: '03',
                    icon: FileCode,
                    title: t('ways.way3.title'),
                    desc: t('ways.way3.description'),
                    tag: t('ways.way3.tag'),
                  },
                ].map((way, idx) => {
                  const Icon = way.icon
                  return (
                    <motion.div
                      key={way.num}
                      initial={{ opacity: 0, y: 20 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.3 }}
                      transition={{ duration: 0.55, delay: idx * 0.08, ease: EDITORIAL_EASE }}
                      className="sphera-paper-card sphera-panel-lift rounded-3xl p-7 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-6">
                          <div className="w-11 h-11 rounded-xl bg-emerald-600/12 border border-emerald-600/20 flex items-center justify-center text-emerald-700">
                            <Icon className="w-5 h-5" />
                          </div>
                          <span className="font-display text-3xl font-bold text-black/10">
                            {way.num}
                          </span>
                        </div>
                        <h3 className="font-display text-xl font-bold sphera-ink mb-2.5">
                          {way.title}
                        </h3>
                        <p className="text-sm sphera-ink-muted leading-relaxed mb-6">{way.desc}</p>
                      </div>
                      <div className="text-xs font-mono font-semibold text-emerald-800 bg-emerald-500/10 px-3.5 py-2.5 rounded-xl border border-emerald-600/20">
                        {way.tag}
                      </div>
                    </motion.div>
                  )
                })}
              </div>

              {/* Dual Use Cases: Study (Obsidian Contrast) vs Fun (Crisp Paper) */}
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.6, ease: EDITORIAL_EASE }}
                className="max-w-2xl mb-12"
              >
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700 mb-3">
                  {t('universes.eyebrow')}
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.025em] sphera-ink mb-3">
                  {t('universes.title')}
                </h2>
                <p className="sphera-ink-muted text-base md:text-lg">{t('universes.subtitle')}</p>
              </motion.div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Study — Deep Obsidian Contrast */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ duration: 0.55, ease: EDITORIAL_EASE }}
                  className="sphera-stage-dark p-8 sm:p-10 rounded-3xl border border-black/15 shadow-[0_32px_80px_-28px_rgba(12,18,14,0.42)] flex flex-col justify-between"
                >
                  <div>
                    <p className="font-mono text-xs uppercase tracking-wider text-sphera-green inline-flex items-center gap-2 mb-4">
                      <GraduationCap className="w-4 h-4" />
                      {t('universes.study.badge')}
                    </p>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold text-white mb-3">
                      {t('universes.study.title')}
                    </h3>
                    <p className="text-sphera-text-muted text-sm sm:text-base leading-relaxed mb-6">
                      {t('universes.study.description')}
                    </p>
                    <ul className="space-y-3 text-sm text-zinc-100 mb-8">
                      {[
                        t('universes.study.item1'),
                        t('universes.study.item2'),
                        t('universes.study.item3'),
                      ].map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-sphera-green mt-2 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <Link
                    to="/live"
                    className="inline-flex items-center gap-2 text-sphera-green font-semibold text-sm hover:gap-3 transition-all"
                  >
                    {t('universes.study.cta')} <ArrowRight className="w-4 h-4" />
                  </Link>
                </motion.div>

                {/* Fun — Crisp White Paper Card */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ duration: 0.55, delay: 0.08, ease: EDITORIAL_EASE }}
                  className="sphera-paper-card p-8 sm:p-10 rounded-3xl flex flex-col justify-between"
                >
                  <div>
                    <p className="font-mono text-xs font-semibold uppercase tracking-wider text-emerald-700 inline-flex items-center gap-2 mb-4">
                      <Gamepad2 className="w-4 h-4" />
                      {t('universes.fun.badge')}
                    </p>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold sphera-ink mb-3">
                      {t('universes.fun.title')}
                    </h3>
                    <p className="sphera-ink-muted text-sm sm:text-base leading-relaxed mb-6">
                      {t('universes.fun.description')}
                    </p>
                    <ul className="space-y-3 text-sm sphera-ink mb-8">
                      {[
                        t('universes.fun.item1'),
                        t('universes.fun.item2'),
                        t('universes.fun.item3'),
                      ].map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 mt-2 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <Link
                    to="/live"
                    className="inline-flex items-center gap-2 sphera-ink hover:text-emerald-700 font-semibold text-sm hover:gap-3 transition-all"
                  >
                    {t('universes.fun.cta')} <ArrowRight className="w-4 h-4" />
                  </Link>
                </motion.div>
              </div>
            </div>
          </section>

          {/* ── ACT III: Obsidian Hairline Features Grid + Monumental Finale ── */}
          <section className="sphera-stage-dark py-24 md:py-32 relative overflow-hidden">
            <div className="container mx-auto max-w-6xl px-4 sm:px-6">
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.6, ease: EDITORIAL_EASE }}
                className="max-w-2xl mb-14"
              >
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-sphera-green mb-3">
                  {t('features.eyebrow')}
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold text-white mb-4">
                  {t('features.title')}
                </h2>
                <p className="text-sphera-text-muted text-base md:text-lg">
                  {t('features.subtitle')}
                </p>
              </motion.div>

              <div className="border border-white/[0.08] bg-[#0c0f12] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 mb-24">
                {featureItems.map((feat, idx) => {
                  const Icon = feat.icon
                  return (
                    <SpotlightCard
                      key={idx}
                      className="p-7 border-b border-r border-white/[0.08] group"
                    >
                      <div className="relative z-10">
                        <div className="w-10 h-10 rounded-xl bg-sphera-green/10 border border-sphera-green/25 flex items-center justify-center text-sphera-green mb-5">
                          <Icon className="w-5 h-5" />
                        </div>
                        <h3 className="font-display text-lg font-bold text-white mb-2 group-hover:text-sphera-green transition-colors">
                          {feat.title}
                        </h3>
                        <p className="text-sm text-sphera-text-muted leading-relaxed">
                          {feat.desc}
                        </p>
                      </div>
                    </SpotlightCard>
                  )
                })}
              </div>

              {/* Monumental Centered Closing CTA */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.35 }}
                transition={{ duration: 0.6, ease: EDITORIAL_EASE }}
                className="relative py-10 text-center max-w-3xl mx-auto"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-52 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.18)_0%,transparent_70%)] blur-3xl"
                />
                <h2 className="relative z-10 text-3xl sm:text-4xl md:text-5xl font-display font-bold tracking-[-0.03em] text-white mb-4">
                  {t('finalCta.title')}
                </h2>
                <p className="relative z-10 text-base sm:text-lg text-sphera-text-muted max-w-xl mx-auto mb-9">
                  {t('finalCta.subtitle')}
                </p>

                <div className="relative z-10 flex flex-col sm:flex-row items-center justify-center gap-3.5">
                  <Link
                    to="/live"
                    className="sphera-primary-btn sphera-shimmer-btn text-base px-8 py-4 w-full sm:w-auto inline-flex items-center justify-center gap-2 group"
                  >
                    <Play className="w-4 h-4" weight="fill" />
                    <span>{t('finalCta.cta')}</span>
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                  </Link>

                  <Link
                    to="/blogs/sphera-live-quiz-multijoueur-en-direct"
                    className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.03] hover:border-sphera-green/45 hover:bg-white/[0.08] text-white text-base px-7 py-4 font-semibold transition-colors"
                  >
                    {t('finalCta.blogCta')}
                  </Link>
                </div>
              </motion.div>
            </div>
          </section>
        </main>

        <SpheraFooter />
      </div>
    </MotionConfig>
  )
}
