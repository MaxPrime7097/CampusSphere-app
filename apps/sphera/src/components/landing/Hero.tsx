import React, { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { motion, useScroll, useSpring, useTransform } from 'motion/react'
import {
  ArrowRight,
  ArrowsClockwise,
  CheckCircle,
  FilePdf,
  Lightning as Zap,
  ShieldCheck,
  Sparkle,
  Waveform,
} from '@phosphor-icons/react'
import { useSpheraAuth } from '../../contexts/SpheraAuthContext'
import { InfiniteMarquee } from '../public/StudioEffects'

const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const

export function Hero() {
  const { t } = useTranslation('landing')
  const { isAuthenticated } = useSpheraAuth()
  const [heroCardFlipped, setHeroCardFlipped] = useState(false)

  const sectionRef = useRef<HTMLElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)

  const { scrollYProgress: heroScroll } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  })

  const { scrollYProgress: stageScroll } = useScroll({
    target: stageRef,
    offset: ['start end', 'center center'],
  })

  const smoothStage = useSpring(stageScroll, { stiffness: 120, damping: 24, mass: 0.4 })
  const stageRotateX = useTransform(smoothStage, [0, 1], [11, 0])
  const stageScale = useTransform(smoothStage, [0, 1], [0.94, 1])
  const stageY = useTransform(smoothStage, [0, 1], [28, 0])

  const leftFloatY = useTransform(heroScroll, [0, 1], [0, -70])
  const rightFloatY = useTransform(heroScroll, [0, 1], [0, -95])

  const marqueeItems = t('hero.marqueeItems', { returnObjects: true }) as string[]

  return (
    <section
      ref={sectionRef}
      className="sphera-stage-dark relative pt-14 pb-16 md:pt-20 md:pb-24 overflow-hidden"
    >
      {/* Fine architectural dot field + warm emerald studio zenith glow */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-50"
        style={{
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.085) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
          maskImage: 'radial-gradient(ellipse 80% 56% at 50% 18%, black 15%, transparent 78%)',
        }}
      />
      <div
        aria-hidden="true"
        className="absolute -top-32 left-1/2 -translate-x-1/2 w-[960px] h-[480px] bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.16)_0%,rgba(16,185,129,0.05)_44%,transparent_72%)] blur-3xl pointer-events-none"
      />

      {/* ── Living Interactive Floating Artifacts (Desktop XL) ── */}
      <div className="hidden xl:block pointer-events-none absolute inset-x-0 top-14 max-w-[1440px] mx-auto h-[520px] z-20">
        {/* Top-Left: PDF -> Study Sheet Transformation Card */}
        <motion.div
          style={{ y: leftFloatY }}
          initial={{ opacity: 0, x: -24, y: 18, rotate: -3 }}
          animate={{ opacity: 1, x: 0, y: 0, rotate: -2.5 }}
          transition={{ duration: 0.7, delay: 0.25, ease: EDITORIAL_EASE }}
          className="absolute left-6 top-8 w-[248px] rounded-2xl border border-white/[0.1] bg-[#121619]/90 backdrop-blur-md p-3.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)]"
        >
          <div className="flex items-center gap-3 mb-2.5">
            <div className="w-9 h-9 rounded-xl bg-sphera-green/15 border border-sphera-green/35 text-sphera-green flex items-center justify-center shrink-0">
              <FilePdf className="w-4 h-4" weight="duotone" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                {t('hero.artifacts.pdfTitle')}
              </p>
              <p className="text-[11px] font-mono text-sphera-green/90 truncate">
                {t('hero.artifacts.pdfMeta')}
              </p>
            </div>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 1.1, delay: 0.65, ease: EDITORIAL_EASE }}
              style={{ transformOrigin: 'left' }}
              className="h-full w-full rounded-full bg-gradient-to-r from-sphera-green to-emerald-300"
            />
          </div>
        </motion.div>

        {/* Top-Right: REAL CLICKABLE FLIP FLASHCARD */}
        <motion.button
          type="button"
          onClick={() => setHeroCardFlipped((prev) => !prev)}
          style={{ y: rightFloatY }}
          initial={{ opacity: 0, x: 24, y: 18, rotate: 3 }}
          animate={{ opacity: 1, x: 0, y: 0, rotate: heroCardFlipped ? -1.5 : 2.5 }}
          whileHover={{ scale: 1.04, rotate: 0 }}
          whileTap={{ scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 260, damping: 20 }}
          className={`pointer-events-auto absolute right-6 top-6 w-[238px] text-left rounded-2xl border p-4 backdrop-blur-md shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] cursor-pointer transition-colors ${
            heroCardFlipped
              ? 'border-sphera-green/60 bg-[#122017]/95'
              : 'border-white/[0.12] bg-[#13171b]/90 hover:border-sphera-green/45'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-sphera-green inline-flex items-center gap-1">
              <Sparkle className="w-3 h-3" weight="fill" />
              {t('hero.artifacts.flashcardTag')}
            </span>
            <ArrowsClockwise
              className={`w-3.5 h-3.5 text-sphera-green transition-transform duration-300 ${
                heroCardFlipped ? 'rotate-180' : ''
              }`}
            />
          </div>
          <p className="font-display text-sm font-bold text-white leading-snug">
            {heroCardFlipped ? t('hero.artifacts.flashcardA') : t('hero.artifacts.flashcardQ')}
          </p>
        </motion.button>

        {/* Lower-Left: Podcast Audio Waveform Pill */}
        <motion.div
          style={{ y: rightFloatY }}
          initial={{ opacity: 0, x: -20, y: 24, rotate: 2 }}
          animate={{ opacity: 1, x: 0, y: 0, rotate: 1.8 }}
          transition={{ duration: 0.75, delay: 0.42, ease: EDITORIAL_EASE }}
          className="absolute left-10 top-[250px] w-[232px] rounded-2xl border border-purple-400/25 bg-[#15131c]/90 backdrop-blur-md p-3.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)]"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-purple-300">
              <Waveform className="w-3.5 h-3.5" weight="bold" />
              {t('hero.artifacts.audioTag')}
            </span>
          </div>
          <div className="flex items-end gap-1 h-5 mb-2">
            {[40, 85, 55, 100, 65, 90, 45, 78, 60, 95, 50, 72].map((h, i) => (
              <motion.span
                key={i}
                animate={{ scaleY: [0.45, 1, 0.55] }}
                transition={{
                  duration: 1.4,
                  repeat: Infinity,
                  repeatType: 'mirror',
                  delay: i * 0.1,
                  ease: 'easeInOut',
                }}
                style={{ height: `${h}%`, transformOrigin: 'bottom' }}
                className="flex-1 rounded-full bg-gradient-to-t from-purple-500 to-fuchsia-300"
              />
            ))}
          </div>
          <p className="text-[11px] text-zinc-300 italic truncate">
            {t('hero.artifacts.audioText')}
          </p>
        </motion.div>

        {/* Lower-Right: Score Pill */}
        <motion.div
          style={{ y: leftFloatY }}
          initial={{ opacity: 0, x: 20, y: 24, rotate: -2.5 }}
          animate={{ opacity: 1, x: 0, y: 0, rotate: -2 }}
          transition={{ duration: 0.75, delay: 0.5, ease: EDITORIAL_EASE }}
          className="absolute right-12 top-[265px] rounded-2xl border border-sphera-green/35 bg-[#101913]/92 backdrop-blur-md px-4 py-3 shadow-[0_24px_60px_-20px_rgba(34,197,94,0.28)] flex items-center gap-3"
        >
          <div className="w-9 h-9 rounded-xl bg-sphera-green text-black font-display font-bold text-xs flex items-center justify-center shrink-0">
            A+
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-wider text-sphera-green">
              {t('hero.artifacts.scoreTag')}
            </p>
            <p className="font-display text-base font-bold text-white leading-tight">
              {t('hero.artifacts.scoreValue')}
            </p>
          </div>
        </motion.div>
      </div>

      <div className="container mx-auto max-w-6xl px-4 sm:px-6 relative z-10">
        <div className="max-w-3xl mx-auto text-center">
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: EDITORIAL_EASE }}
            className="font-display text-4xl sm:text-5xl md:text-6xl lg:text-[72px] font-bold tracking-[-0.038em] leading-[1.02] text-white mb-6"
          >
            {t('hero.titleLine1')}{' '}
            <span className="bg-gradient-to-r from-sphera-green via-emerald-300 to-green-400 bg-clip-text text-transparent">
              {t('hero.titleHighlight')}
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.1, ease: EDITORIAL_EASE }}
            className="text-base sm:text-lg md:text-xl text-sphera-text-muted max-w-2xl mx-auto leading-relaxed mb-9"
          >
            {t('hero.subtitle')}
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.18, ease: EDITORIAL_EASE }}
          >
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5">
              <Link
                to={isAuthenticated ? '/app' : '/register'}
                className="sphera-primary-btn sphera-shimmer-btn text-base px-7 py-3.5 w-full sm:w-auto inline-flex items-center justify-center gap-2 group"
              >
                <span>{isAuthenticated ? t('hero.ctaOpenApp') : t('hero.ctaTryFree')}</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
              </Link>
              <Link
                to="/sphera-live"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.03] hover:bg-white/[0.08] hover:border-sphera-green/45 backdrop-blur-sm px-7 py-3.5 text-base font-semibold text-white transition-all"
              >
                <Zap className="w-4 h-4 text-sphera-green" weight="fill" />
                <span>{t('hero.ctaLive')}</span>
              </Link>
            </div>
            <div className="mt-4 flex justify-center">
              <Link
                to="/demo"
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-sphera-text-muted hover:text-sphera-green transition-colors group"
              >
                <span>{t('hero.ctaDemo')}</span>
                <ArrowRight className="w-3.5 h-3.5 text-sphera-green transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </motion.div>

          {/* Quiet factual trust row */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.65, delay: 0.28 }}
            className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs sm:text-sm text-sphera-text-muted"
          >
            <span className="inline-flex items-center gap-1.5">
              <FilePdf className="w-4 h-4 text-sphera-green" />
              {t('hero.proofFormats')}
            </span>
            <span className="hidden sm:inline text-white/15">·</span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4 text-sphera-green" />
              {t('hero.proofBeta')}
            </span>
            <span className="hidden sm:inline text-white/15">·</span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-sphera-green" />
              {t('hero.proofSso')}
            </span>
          </motion.div>
        </div>

        {/* ── Framer-Motion Scroll-Driven 3D Hero Stage ── */}
        <div ref={stageRef} className="mt-10 md:mt-14 max-w-5xl mx-auto [perspective:1600px]">
          <motion.div
            style={{
              rotateX: stageRotateX,
              scale: stageScale,
              y: stageY,
              transformOrigin: '50% 100%',
            }}
            className="relative group will-change-transform"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-x-8 top-1/2 -translate-y-1/2 h-[74%] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.22)_0%,rgba(34,197,94,0.05)_46%,transparent_72%)] blur-3xl opacity-90"
            />
            <img
              src="/sphera_preview.webp"
              alt={t('hero.previewAlt')}
              width={1600}
              height={1101}
              className="relative z-10 w-full h-auto block select-none drop-shadow-[0_32px_70px_rgba(0,0,0,0.75)] transition-transform duration-700 ease-out group-hover:scale-[1.01]"
              loading="eager"
              decoding="async"
            />
          </motion.div>
        </div>

        {/* ── Infinite Discipline & Format Strip ── */}
        {Array.isArray(marqueeItems) && marqueeItems.length > 0 && (
          <div className="mt-12 md:mt-16 pt-8 border-t border-white/[0.07]">
            <p className="text-center font-mono text-[11px] uppercase tracking-[0.2em] text-sphera-text-muted/80 mb-5">
              {t('hero.marqueeLabel')}
            </p>
            <InfiniteMarquee items={marqueeItems} />
          </div>
        )}
      </div>
    </section>
  )
}
