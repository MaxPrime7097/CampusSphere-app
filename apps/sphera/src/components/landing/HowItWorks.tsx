import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowsClockwise,
  BookOpenText,
  Brain,
  CheckCircle,
  FileText,
  Pause,
  Play,
  SlidersHorizontal,
  Sparkle,
  Stack,
  UploadSimple,
  Waveform,
  XCircle,
} from '@phosphor-icons/react'

type WorkshopMode = 'sheet' | 'quiz' | 'card' | 'audio'

const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const

export function HowItWorks() {
  const { t } = useTranslation('landing')
  const [mode, setMode] = useState<WorkshopMode>('sheet')
  const [quizPick, setQuizPick] = useState<'A' | 'B' | 'C' | null>(null)
  const [cardFlipped, setCardFlipped] = useState(false)
  const [audioPlaying, setAudioPlaying] = useState(true)

  const tabs: {
    key: WorkshopMode
    label: string
    icon: React.ComponentType<{ className?: string }>
  }[] = [
    { key: 'sheet', label: t('howItWorks.workshop.tabSheet'), icon: FileText },
    { key: 'quiz', label: t('howItWorks.workshop.tabQuiz'), icon: Brain },
    { key: 'card', label: t('howItWorks.workshop.tabCard'), icon: Stack },
    { key: 'audio', label: t('howItWorks.workshop.tabAudio'), icon: Waveform },
  ]

  const quizOptions: { id: 'A' | 'B' | 'C'; label: string; correct?: boolean }[] = [
    { id: 'A', label: t('howItWorks.workshop.quizOptA') },
    { id: 'B', label: t('howItWorks.workshop.quizOptB'), correct: true },
    { id: 'C', label: t('howItWorks.workshop.quizOptC') },
  ]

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

  return (
    <section className="sphera-stage-paper relative py-24 md:py-32 overflow-hidden">
      {/* Subtle notebook paper grid texture */}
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
        <div className="max-w-4xl mb-14 md:mb-16">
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
                transition={{ duration: 0.75, delay: 0.25, ease: EDITORIAL_EASE }}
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
            transition={{ duration: 0.55, delay: 0.12, ease: EDITORIAL_EASE }}
            className="text-base sm:text-lg sphera-ink-muted max-w-2xl leading-relaxed"
          >
            {t('howItWorks.manifesto.sub')}
          </motion.p>
        </div>

        {/* ── Live Tactile "Metamorphosis" Workshop (Raw Paper -> Playable Sphera Output) ── */}
        <div className="mb-16 md:mb-20">
          {/* Spring Pill Mode Switcher */}
          <div className="flex flex-wrap items-center gap-2 mb-6">
            {tabs.map((tab) => {
              const Icon = tab.icon
              const isActive = mode === tab.key
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setMode(tab.key)}
                  className={`relative inline-flex items-center gap-2 rounded-full px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    isActive ? 'text-white' : 'text-[#1c231f] hover:text-black'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="workshop-active-pill"
                      transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                      className="absolute inset-0 rounded-full bg-[#111513] shadow-[0_10px_28px_-10px_rgba(17,21,19,0.55)]"
                    />
                  )}
                  {!isActive && (
                    <span className="absolute inset-0 rounded-full border border-black/10 bg-white/70" />
                  )}
                  <Icon
                    className={`relative z-10 w-4 h-4 ${
                      isActive ? 'text-sphera-green' : 'text-emerald-700'
                    }`}
                  />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              )
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
            {/* Left: Realistic Raw Handout Sheet */}
            <div className="lg:col-span-5 relative">
              <div
                aria-hidden="true"
                className="hidden sm:block absolute inset-0 rounded-3xl bg-[#ebe7db] border border-black/[0.06] -rotate-2 translate-y-1.5"
              />
              <div className="relative h-full sphera-paper-card rounded-3xl p-6 sm:p-7 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 pb-4 mb-4 border-b border-black/[0.08]">
                    <span className="font-mono text-[11px] uppercase tracking-wider sphera-ink-muted">
                      {t('howItWorks.workshop.rawBadge')}
                    </span>
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
                  </div>
                  <h3 className="font-serif text-lg sm:text-xl font-bold sphera-ink mb-3">
                    {t('howItWorks.workshop.rawTitle')}
                  </h3>
                  <p className="text-sm leading-[1.78] text-[#353d38] font-serif">
                    {t('howItWorks.workshop.rawParagraph')}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-dashed border-black/[0.12] flex items-center justify-between text-xs font-mono text-emerald-800">
                  <span>{t('howItWorks.workshop.rawHint')}</span>
                  <Sparkle className="w-4 h-4 text-emerald-600" weight="fill" />
                </div>
              </div>
            </div>

            {/* Right: Playable Morphing Sphera Studio Result */}
            <div className="lg:col-span-7">
              <div className="sphera-stage-dark relative h-full rounded-3xl border border-black/15 p-6 sm:p-8 shadow-[0_32px_80px_-28px_rgba(12,18,14,0.45)] overflow-hidden flex flex-col justify-between min-h-[340px]">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[radial-gradient(circle,rgba(34,197,94,0.22)_0%,transparent_70%)] blur-3xl"
                />

                <AnimatePresence mode="wait">
                  {mode === 'sheet' && (
                    <motion.div
                      key="sheet"
                      initial={{ opacity: 0, y: 14, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -10, scale: 0.98 }}
                      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                      className="relative z-10 space-y-5"
                    >
                      <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/[0.08]">
                        <span className="font-mono text-xs text-sphera-green inline-flex items-center gap-1.5">
                          <FileText className="w-4 h-4" />
                          {t('howItWorks.workshop.sheetBadge')}
                        </span>
                        <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-sphera-green/15 text-sphera-green border border-sphera-green/30">
                          PDF · Chap. 3
                        </span>
                      </div>

                      <h4 className="font-display text-xl sm:text-2xl font-bold text-white">
                        {t('howItWorks.workshop.sheetTitle')}
                      </h4>

                      <ul className="space-y-3">
                        {[
                          t('howItWorks.workshop.sheetB1'),
                          t('howItWorks.workshop.sheetB2'),
                          t('howItWorks.workshop.sheetB3'),
                        ].map((bullet, idx) => (
                          <motion.li
                            key={idx}
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.08 * idx, duration: 0.35 }}
                            className="flex items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 text-sm text-zinc-100"
                          >
                            <span className="font-mono text-xs font-bold text-sphera-green mt-0.5">
                              0{idx + 1}
                            </span>
                            <span>{bullet}</span>
                          </motion.li>
                        ))}
                      </ul>
                    </motion.div>
                  )}

                  {mode === 'quiz' && (
                    <motion.div
                      key="quiz"
                      initial={{ opacity: 0, y: 14, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -10, scale: 0.98 }}
                      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                      className="relative z-10 space-y-4"
                    >
                      <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/[0.08]">
                        <span className="font-mono text-xs text-sphera-green inline-flex items-center gap-1.5">
                          <Brain className="w-4 h-4" />
                          {t('howItWorks.workshop.quizBadge')}
                        </span>
                        <span className="font-mono text-[11px] text-zinc-400">Q1 / 10</span>
                      </div>

                      <h4 className="font-display text-lg sm:text-xl font-bold text-white">
                        {t('howItWorks.workshop.quizQ')}
                      </h4>

                      <div className="space-y-2.5">
                        {quizOptions.map((opt) => {
                          const picked = quizPick === opt.id
                          const show = quizPick !== null
                          let cls =
                            'border-white/[0.1] bg-white/[0.03] hover:border-sphera-green/50 text-zinc-100'
                          if (show && opt.correct) {
                            cls = 'border-sphera-green bg-sphera-green/15 text-white'
                          } else if (show && picked && !opt.correct) {
                            cls = 'border-red-500/70 bg-red-500/15 text-red-100'
                          }

                          return (
                            <motion.button
                              key={opt.id}
                              type="button"
                              whileTap={{ scale: 0.985 }}
                              onClick={() => setQuizPick(opt.id)}
                              className={`w-full text-left px-4 py-3 rounded-xl border text-sm font-medium flex items-center justify-between gap-3 transition-colors cursor-pointer ${cls}`}
                            >
                              <span className="flex items-center gap-3">
                                <span className="w-6 h-6 rounded-md bg-white/[0.08] font-mono text-xs flex items-center justify-center">
                                  {opt.id}
                                </span>
                                {opt.label}
                              </span>
                              {show && opt.correct && (
                                <CheckCircle className="w-5 h-5 text-sphera-green" weight="fill" />
                              )}
                              {show && picked && !opt.correct && (
                                <XCircle className="w-5 h-5 text-red-400" weight="fill" />
                              )}
                            </motion.button>
                          )
                        })}
                      </div>

                      {quizPick && (
                        <motion.p
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          className={`text-xs sm:text-sm font-medium rounded-xl px-3.5 py-2.5 border ${
                            quizPick === 'B'
                              ? 'border-sphera-green/40 bg-sphera-green/10 text-emerald-200'
                              : 'border-amber-400/40 bg-amber-400/10 text-amber-200'
                          }`}
                        >
                          {quizPick === 'B'
                            ? t('howItWorks.workshop.quizRight')
                            : t('howItWorks.workshop.quizWrong')}
                        </motion.p>
                      )}
                    </motion.div>
                  )}

                  {mode === 'card' && (
                    <motion.div
                      key="card"
                      initial={{ opacity: 0, y: 14, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -10, scale: 0.98 }}
                      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                      className="relative z-10 flex flex-col justify-between h-full gap-4"
                    >
                      <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
                        <span className="font-mono text-xs text-sphera-green inline-flex items-center gap-1.5">
                          <Stack className="w-4 h-4" />
                          {cardFlipped
                            ? t('features.preview.cardBackLabel')
                            : t('features.preview.cardFrontLabel')}
                        </span>
                        <span className="font-mono text-[11px] text-zinc-400">1 / 12</span>
                      </div>

                      <motion.button
                        type="button"
                        onClick={() => setCardFlipped((prev) => !prev)}
                        whileHover={{ scale: 1.01 }}
                        whileTap={{ scale: 0.98 }}
                        className={`flex-1 min-h-[210px] rounded-2xl border p-6 text-left flex flex-col justify-between transition-colors cursor-pointer ${
                          cardFlipped
                            ? 'border-sphera-green/60 bg-[#112217]'
                            : 'border-white/[0.1] bg-white/[0.03] hover:border-sphera-green/40'
                        }`}
                      >
                        <p className="font-display text-lg sm:text-2xl font-bold text-white leading-snug my-auto">
                          {cardFlipped
                            ? t('howItWorks.workshop.cardBack')
                            : t('howItWorks.workshop.cardFront')}
                        </p>
                        <span className="inline-flex items-center gap-2 font-mono text-xs text-sphera-green">
                          <ArrowsClockwise
                            className={`w-4 h-4 transition-transform duration-300 ${
                              cardFlipped ? 'rotate-180' : ''
                            }`}
                          />
                          {t('howItWorks.workshop.cardHint')}
                        </span>
                      </motion.button>
                    </motion.div>
                  )}

                  {mode === 'audio' && (
                    <motion.div
                      key="audio"
                      initial={{ opacity: 0, y: 14, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -10, scale: 0.98 }}
                      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                      className="relative z-10 space-y-4"
                    >
                      <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
                        <span className="font-mono text-xs text-purple-300 inline-flex items-center gap-1.5">
                          <Waveform className="w-4 h-4" />
                          {t('howItWorks.workshop.audioBadge')}
                        </span>
                        <button
                          type="button"
                          onClick={() => setAudioPlaying((p) => !p)}
                          className="w-9 h-9 rounded-full bg-purple-500 hover:bg-purple-400 text-white flex items-center justify-center transition-colors cursor-pointer"
                          aria-label={audioPlaying ? 'Pause' : 'Play'}
                        >
                          {audioPlaying ? (
                            <Pause className="w-4 h-4" weight="fill" />
                          ) : (
                            <Play className="w-4 h-4 ml-0.5" weight="fill" />
                          )}
                        </button>
                      </div>

                      {/* Animated Waveform */}
                      <div className="flex items-end gap-1.5 h-10 px-2">
                        {[32, 74, 48, 95, 62, 86, 40, 100, 68, 52, 90, 44, 78, 60, 88, 38].map(
                          (h, i) => (
                            <motion.span
                              key={i}
                              animate={
                                audioPlaying
                                  ? { scaleY: [0.35, 1, 0.45] }
                                  : { scaleY: 0.35 }
                              }
                              transition={{
                                duration: 1.15,
                                repeat: audioPlaying ? Infinity : 0,
                                repeatType: 'mirror',
                                delay: i * 0.07,
                                ease: 'easeInOut',
                              }}
                              style={{ height: `${h}%`, transformOrigin: 'bottom' }}
                              className="flex-1 rounded-full bg-gradient-to-t from-purple-500 to-fuchsia-300"
                            />
                          ),
                        )}
                      </div>

                      <div className="space-y-2.5">
                        <div className="rounded-2xl border border-purple-400/30 bg-purple-500/10 p-4">
                          <p className="font-mono text-[10px] uppercase tracking-wider text-purple-300 mb-1">
                            {t('howItWorks.workshop.audioSpeakerA')}
                          </p>
                          <p className="text-sm text-zinc-100 leading-relaxed">
                            {t('howItWorks.workshop.audioLineA')}
                          </p>
                        </div>
                        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
                          <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                            {t('howItWorks.workshop.audioSpeakerB')}
                          </p>
                          <p className="text-sm text-zinc-200 leading-relaxed">
                            {t('howItWorks.workshop.audioLineB')}
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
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
