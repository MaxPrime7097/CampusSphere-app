import React from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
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

const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const

interface LiveCursorProps {
  name: string
  tag: string
  color: string
  textColor?: string
  className: string
  animateX: number[]
  animateY: number[]
  duration: number
}

export function LiveStudentCursor({
  name,
  tag,
  color,
  textColor = '#090b0d',
  className,
  animateX,
  animateY,
  duration,
}: LiveCursorProps) {
  return (
    <motion.div
      aria-hidden="true"
      animate={{ x: animateX, y: animateY }}
      transition={{ duration, repeat: Infinity, repeatType: 'mirror', ease: 'easeInOut' }}
      className={`pointer-events-none hidden md:flex items-start gap-1 absolute z-20 ${className}`}
    >
      <svg width="16" height="18" viewBox="0 0 16 18" fill="none" className="shrink-0 drop-shadow">
        <path
          d="M1.2 1.2L14.2 7.2L8.4 9.5L6.1 15.6L1.2 1.2Z"
          fill={color}
          stroke="#090b0d"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
      <div
        style={{ backgroundColor: color, color: textColor }}
        className="mt-2.5 rounded-full px-2.5 py-1 text-[11px] font-mono font-bold shadow-lg whitespace-nowrap flex items-center gap-1.5"
      >
        <span>{name}</span>
        <span className="opacity-80">{tag}</span>
      </div>
    </motion.div>
  )
}

export function SpheraLiveSection() {
  const { t } = useTranslation('landing')

  const bullets = [
    { icon: Users, title: t('liveSection.bullet1Title'), desc: t('liveSection.bullet1Desc') },
    { icon: Clock, title: t('liveSection.bullet2Title'), desc: t('liveSection.bullet2Desc') },
    { icon: Trophy, title: t('liveSection.bullet3Title'), desc: t('liveSection.bullet3Desc') },
    { icon: Sparkle, title: t('liveSection.bullet4Title'), desc: t('liveSection.bullet4Desc') },
  ]

  return (
    <section className="sphera-stage-dark py-24 md:py-32 border-t border-white/[0.06] relative overflow-hidden">
      <div
        aria-hidden="true"
        className="absolute right-0 top-1/2 -translate-y-1/2 w-[680px] h-[540px] bg-[radial-gradient(circle,rgba(34,197,94,0.13)_0%,transparent_68%)] blur-3xl pointer-events-none"
      />

      <div className="container mx-auto max-w-6xl px-4 sm:px-6 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-12 items-center">
          {/* Left Narrative */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.6, ease: EDITORIAL_EASE }}
            className="lg:col-span-5 space-y-6"
          >
            {/* Clean Editorial Eyebrow matching every other section */}
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-sphera-green inline-flex items-center gap-2.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sphera-green opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-sphera-green" />
              </span>
              <span>{t('liveSection.badge')}</span>
            </p>

            <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold text-white tracking-[-0.03em] leading-[1.06]">
              {t('liveSection.titlePrefix')}{' '}
              <span className="text-sphera-green">{t('liveSection.titleHighlight')}</span>
              {t('liveSection.titleSuffix')}
            </h2>

            <p className="text-base md:text-lg text-sphera-text-muted leading-relaxed">
              {t('liveSection.description')}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4 pt-3 border-t border-white/[0.08]">
              {bullets.map((b, idx) => {
                const Icon = b.icon
                return (
                  <div key={idx} className="flex items-start gap-2.5">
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
                className="rounded-xl border border-white/[0.12] bg-white/[0.03] hover:border-sphera-green/45 hover:bg-white/[0.08] text-white text-sm px-6 py-3 font-semibold transition-colors"
              >
                {t('liveSection.learnMore')}
              </Link>
            </div>
          </motion.div>

          {/* Right: Real Sphera Live Preview + 4 Figma Cursors (Green, Blue, Yellow, Red) */}
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ type: 'spring', stiffness: 200, damping: 24 }}
            className="lg:col-span-7"
          >
            <div className="relative group flex flex-col items-center justify-center py-8 sm:py-10">
              {/* Subtle sonar waves */}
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

              {/* 4 Live Figma-style student cursors matching Sphera Live's 4 answer colors */}
              <LiveStudentCursor
                name="Nadia K."
                tag="+980 pts"
                color="#22c55e"
                className="left-2 top-3"
                animateX={[0, 26, -8, 14]}
                animateY={[0, 14, 24, 4]}
                duration={7}
              />
              <LiveStudentCursor
                name="Boris M."
                tag="×5"
                color="#38bdf8"
                className="right-6 top-1"
                animateX={[0, -24, 10, -14]}
                animateY={[0, 18, -6, 12]}
                duration={6.2}
              />
              <LiveStudentCursor
                name="Amina T."
                tag="#1"
                color="#fbbf24"
                className="left-6 bottom-12"
                animateX={[0, 24, 8, -10]}
                animateY={[0, -14, -4, -18]}
                duration={7.8}
              />
              <LiveStudentCursor
                name="Kévin D."
                tag="×3"
                color="#ef4444"
                textColor="#ffffff"
                className="right-4 bottom-10"
                animateX={[0, -22, 6, -12]}
                animateY={[0, -16, -2, -12]}
                duration={6.8}
              />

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
                className="relative z-10 w-full h-auto block select-none drop-shadow-[0_32px_68px_rgba(0,0,0,0.78)] transition-transform duration-700 ease-out group-hover:scale-[1.02]"
              />

              {/* Subtle Live Room Ticker */}
              <div className="relative z-10 mt-5 inline-flex items-center gap-2.5 rounded-full border border-white/[0.09] bg-[#121619]/90 backdrop-blur-md px-4 py-1.5 text-xs font-mono text-zinc-200 shadow-lg">
                <Zap className="w-3.5 h-3.5 text-sphera-green" weight="fill" />
                <span>{t('liveSection.liveTickerRoom')}</span>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
