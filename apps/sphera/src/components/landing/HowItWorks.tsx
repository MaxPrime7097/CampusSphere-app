import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'motion/react'
import {
  BookOpenText,
  CheckCircle,
  Clock,
  SlidersHorizontal,
  Sparkle,
  UploadSimple,
  WarningCircle,
} from '@phosphor-icons/react'

type CompareMode = 'before' | 'after'

const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const

export function HowItWorks() {
  const { t } = useTranslation('landing')
  const [mode, setMode] = useState<CompareMode>('after')

  const beforePoints = t('howItWorks.compare.beforePoints', { returnObjects: true }) as string[]
  const afterPoints = t('howItWorks.compare.afterPoints', { returnObjects: true }) as string[]

  const steps = [
    {
      index: '01',
      icon: UploadSimple,
      title: t('howItWorks.step1Title'),
      desc: t('howItWorks.step1Desc'),
      meta: t('howItWorks.step1Meta'),
    },
    {
      index: '02',
      icon: SlidersHorizontal,
      title: t('howItWorks.step2Title'),
      desc: t('howItWorks.step2Desc'),
      meta: t('howItWorks.step2Meta'),
    },
    {
      index: '03',
      icon: BookOpenText,
      title: t('howItWorks.step3Title'),
      desc: t('howItWorks.step3Desc'),
      meta: t('howItWorks.step3Meta'),
    },
  ]

  const isAfter = mode === 'after'

  return (
    <section className="sphera-stage-paper relative py-24 md:py-32 overflow-hidden">
      {/* Subtle notebook grid texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(18,21,19,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(18,21,19,0.035) 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
      />

      <div className="container mx-auto max-w-6xl px-4 sm:px-6 relative z-10">
        {/* ── Editorial Manifesto with Scroll-Triggered Highlighter Stroke ── */}
        <div className="max-w-4xl mb-12 md:mb-14">
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.5 }}
            transition={{ duration: 0.5, ease: EDITORIAL_EASE }}
            className="font-mono text-xs uppercase tracking-[0.2em] text-emerald-700 font-semibold mb-5"
          >
            {t('howItWorks.manifesto.kicker')}
          </motion.p>

          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.65, ease: EDITORIAL_EASE }}
            className="font-display text-3xl sm:text-5xl md:text-[56px] font-bold tracking-[-0.035em] leading-[1.06] sphera-ink mb-6"
          >
            <span className="sphera-ink-muted font-semibold block sm:inline">
              {t('howItWorks.manifesto.line1')}
            </span>{' '}
            <span>{t('howItWorks.manifesto.line2Prefix')} </span>
            <span className="relative inline-block">
              <motion.span
                aria-hidden="true"
                initial={{ scaleX: 0 }}
                whileInView={{ scaleX: 1 }}
                viewport={{ once: true, amount: 0.6 }}
                transition={{ duration: 0.75, delay: 0.22, ease: EDITORIAL_EASE }}
                style={{ transformOrigin: 'left center' }}
                className="absolute -inset-x-1.5 bottom-1 sm:bottom-1.5 h-[0.42em] rounded-md bg-sphera-green/45 -z-0"
              />
              <span className="relative z-10">{t('howItWorks.manifesto.line2Highlight')}</span>
            </span>
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.5 }}
            transition={{ duration: 0.55, delay: 0.1, ease: EDITORIAL_EASE }}
            className="text-base sm:text-lg sphera-ink-muted max-w-2xl leading-relaxed"
          >
            {t('howItWorks.manifesto.sub')}
          </motion.p>
        </div>

        {/* ── Tactile Before / After Night-Before-Exam Switcher ── */}
        <div className="mb-16 md:mb-20">
          {/* Big Tactile Spring Toggle (symmetric 2-col on mobile, pill on sm+) */}
          <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto items-center gap-1.5 rounded-2xl sm:rounded-full border border-black/10 bg-white/85 p-1.5 mb-7 shadow-[0_12px_32px_-16px_rgba(18,21,19,0.2)]">
            {(
              [
                { key: 'before' as const, label: t('howItWorks.compare.beforeTab') },
                { key: 'after' as const, label: t('howItWorks.compare.afterTab') },
              ]
            ).map((opt) => {
              const active = mode === opt.key
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setMode(opt.key)}
                  className={`relative inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl sm:rounded-full px-3 sm:px-5 py-2.5 text-[11px] sm:text-sm font-semibold text-center transition-colors cursor-pointer ${
                    active ? 'text-white' : 'text-[#242c27] hover:text-black'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="compare-night-pill"
                      transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                      className={`absolute inset-0 rounded-xl sm:rounded-full ${
                        opt.key === 'after' ? 'bg-[#111513]' : 'bg-rose-600'
                      }`}
                    />
                  )}
                  <Clock
                    className={`relative z-10 w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
                      active
                        ? opt.key === 'after'
                          ? 'text-sphera-green'
                          : 'text-rose-200'
                        : 'text-black/45'
                    }`}
                  />
                  <span className="relative z-10 leading-tight">{opt.label}</span>
                </button>
              )
            })}
          </div>

          {/* Morphing Editorial Comparison Stage */}
          <motion.div
            layout
            transition={{ type: 'spring', stiffness: 260, damping: 28 }}
            className={`relative rounded-3xl p-6 sm:p-9 md:p-11 overflow-hidden transition-colors duration-500 ${
              isAfter
                ? 'sphera-stage-dark border border-black/15 shadow-[0_34px_90px_-30px_rgba(12,18,14,0.48)]'
                : 'bg-white border border-rose-500/20 shadow-[0_24px_70px_-28px_rgba(185,28,28,0.16)]'
            }`}
          >
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute -top-28 -right-24 w-80 h-80 rounded-full blur-3xl transition-opacity duration-500 ${
                isAfter
                  ? 'bg-[radial-gradient(circle,rgba(34,197,94,0.25)_0%,transparent_70%)] opacity-100'
                  : 'bg-[radial-gradient(circle,rgba(244,63,94,0.18)_0%,transparent_70%)] opacity-100'
              }`}
            />

            <AnimatePresence mode="wait">
              <motion.div
                key={mode}
                initial={{ opacity: 0, y: 14, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.985 }}
                transition={{ type: 'spring', stiffness: 300, damping: 28 }}
                className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center"
              >
                {/* Left: Headline + Points */}
                <div className="lg:col-span-8 space-y-5">
                  <span
                    className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] ${
                      isAfter ? 'text-sphera-green' : 'text-rose-600'
                    }`}
                  >
                    {isAfter ? (
                      <Sparkle className="w-3.5 h-3.5" weight="fill" />
                    ) : (
                      <WarningCircle className="w-3.5 h-3.5" weight="fill" />
                    )}
                    {isAfter
                      ? t('howItWorks.compare.afterTag')
                      : t('howItWorks.compare.beforeTag')}
                  </span>

                  <h3
                    className={`font-display text-2xl sm:text-3xl md:text-4xl font-bold tracking-[-0.025em] leading-[1.1] ${
                      isAfter ? 'text-white' : 'sphera-ink'
                    }`}
                  >
                    {isAfter
                      ? t('howItWorks.compare.afterHeadline')
                      : t('howItWorks.compare.beforeHeadline')}
                  </h3>

                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                    {(isAfter ? afterPoints : beforePoints).map((pt, idx) => (
                      <motion.li
                        key={idx}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.05, duration: 0.3 }}
                        className={`flex items-start gap-2.5 rounded-2xl border p-4 text-sm leading-relaxed ${
                          isAfter
                            ? 'border-white/[0.08] bg-white/[0.03] text-zinc-100'
                            : 'border-rose-500/15 bg-rose-50/55 text-[#332729]'
                        }`}
                      >
                        {isAfter ? (
                          <CheckCircle
                            className="w-4 h-4 text-sphera-green shrink-0 mt-0.5"
                            weight="fill"
                          />
                        ) : (
                          <WarningCircle
                            className="w-4 h-4 text-rose-500 shrink-0 mt-0.5"
                            weight="fill"
                          />
                        )}
                        <span>{pt}</span>
                      </motion.li>
                    ))}
                  </ul>
                </div>

                {/* Right: Bold Visual Contrast Metrics */}
                <div className="lg:col-span-4 flex flex-col gap-4">
                  <div
                    className={`rounded-2xl border p-5 ${
                      isAfter
                        ? 'border-sphera-green/35 bg-sphera-green/[0.08]'
                        : 'border-rose-500/20 bg-rose-50/70'
                    }`}
                  >
                    <p
                      className={`font-mono text-[11px] uppercase tracking-wider mb-1 ${
                        isAfter ? 'text-sphera-green' : 'text-rose-700'
                      }`}
                    >
                      {isAfter
                        ? t('howItWorks.compare.afterMetricLabel')
                        : t('howItWorks.compare.beforeMetricLabel')}
                    </p>
                    <p
                      className={`font-display text-4xl sm:text-5xl font-bold tracking-tight ${
                        isAfter ? 'text-white' : 'text-rose-700'
                      }`}
                    >
                      {isAfter
                        ? t('howItWorks.compare.afterMetricValue')
                        : t('howItWorks.compare.beforeMetricValue')}
                    </p>
                    <div
                      className={`mt-4 h-2 w-full rounded-full overflow-hidden ${
                        isAfter ? 'bg-white/10' : 'bg-rose-200/70'
                      }`}
                    >
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: isAfter ? 0.92 : 0.22 }}
                        transition={{ duration: 0.7, ease: EDITORIAL_EASE }}
                        style={{ transformOrigin: 'left' }}
                        className={`h-full w-full rounded-full ${
                          isAfter ? 'bg-sphera-green' : 'bg-rose-500'
                        }`}
                      />
                    </div>
                  </div>

                  <div
                    className={`rounded-2xl border p-5 ${
                      isAfter
                        ? 'border-white/[0.09] bg-white/[0.03]'
                        : 'border-black/[0.08] bg-[#faf8f3]'
                    }`}
                  >
                    <p
                      className={`font-mono text-[11px] uppercase tracking-wider mb-1 ${
                        isAfter ? 'text-zinc-400' : 'sphera-ink-muted'
                      }`}
                    >
                      {isAfter
                        ? t('howItWorks.compare.afterTimeLabel')
                        : t('howItWorks.compare.beforeTimeLabel')}
                    </p>
                    <p
                      className={`font-display text-3xl sm:text-4xl font-bold tracking-tight ${
                        isAfter ? 'text-sphera-green' : 'sphera-ink'
                      }`}
                    >
                      {isAfter
                        ? t('howItWorks.compare.afterTimeValue')
                        : t('howItWorks.compare.beforeTimeValue')}
                    </p>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </motion.div>
        </div>

        {/* ── Clean Editorial 3-Step Hairline Index on Warm Paper ── */}
        <div className="grid grid-cols-1 md:grid-cols-3 border-t border-black/[0.1]">
          {steps.map((step, idx) => {
            const Icon = step.icon
            return (
              <motion.div
                key={step.index}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.5, delay: idx * 0.08, ease: EDITORIAL_EASE }}
                className={`pt-7 pb-2 md:py-8 ${
                  idx > 0 ? 'md:border-l border-black/[0.1] md:pl-8' : ''
                } ${idx < 2 ? 'md:pr-8' : ''}`}
              >
                <div className="flex items-center justify-between gap-3 mb-3.5">
                  <span className="inline-flex items-center gap-2 font-mono text-xs font-bold text-emerald-700">
                    {step.index}
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-wider sphera-ink-muted">
                    {step.meta}
                  </span>
                </div>
                <h3 className="font-display text-lg sm:text-xl font-bold sphera-ink mb-2">
                  {step.title}
                </h3>
                <p className="text-sm sphera-ink-muted leading-relaxed">{step.desc}</p>
              </motion.div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
