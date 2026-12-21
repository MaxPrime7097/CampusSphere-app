import React, { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowRight,
  ArrowsOutSimple,
  Brain,
  CalendarCheck,
  FileText,
  GitFork,
  Highlighter,
  NotePencil,
  Notebook,
  Stack,
  Waveform,
  X,
} from '@phosphor-icons/react'

type ToolKey = 'sheets' | 'annales' | 'quiz' | 'flashcards' | 'tutor'

interface LightboxState {
  src: string
  title: string
  badge?: string
}

const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const

export function Features() {
  const { t } = useTranslation('landing')
  const [activeTool, setActiveTool] = useState<ToolKey>('sheets')
  const [deckIndex, setDeckIndex] = useState(0)
  const [lightbox, setLightbox] = useState<LightboxState | null>(null)
  const chapterRefs = useRef<Partial<Record<ToolKey, HTMLDivElement | null>>>({})

  // Track which narrative chapter is centered in the viewport on desktop scrollytelling
  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return
    const entriesMap = new Map<Element, ToolKey>()

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const key = entriesMap.get(entry.target)
            if (key) setActiveTool(key)
          }
        }
      },
      { rootMargin: '-38% 0px -38% 0px', threshold: 0.05 },
    )

    const keys: ToolKey[] = ['sheets', 'annales', 'quiz', 'flashcards', 'tutor']
    for (const key of keys) {
      const node = chapterRefs.current[key]
      if (node) {
        entriesMap.set(node, key)
        observer.observe(node)
      }
    }

    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!lightbox) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLightbox(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightbox])

  const flagshipTools: {
    key: ToolKey
    num: string
    title: string
    desc: string
    badge: string
    image: string
    glow: string
    icon: React.ComponentType<{ className?: string }>
  }[] = [
    {
      key: 'sheets',
      num: '01',
      title: t('features.sheetsTitle'),
      desc: t('features.sheetsDesc'),
      badge: t('features.preview.sheetTag'),
      image: '/previews/feature-sheets.webp',
      glow: 'rgba(34, 197, 94, 0.22)',
      icon: FileText,
    },
    {
      key: 'annales',
      num: '02',
      title: t('features.annalesTitle'),
      desc: t('features.annalesDesc'),
      badge: `${t('features.preview.examModeComplete')} · ${t('features.preview.examModeRapid')}`,
      image: '/previews/feature-annale.webp',
      glow: 'rgba(245, 158, 11, 0.2)',
      icon: NotePencil,
    },
    {
      key: 'quiz',
      num: '03',
      title: t('features.quizTitle'),
      desc: t('features.quizDesc'),
      badge: t('features.preview.quizScope'),
      image: '/previews/feature-quiz.webp',
      glow: 'rgba(56, 189, 248, 0.2)',
      icon: Brain,
    },
    {
      key: 'flashcards',
      num: '04',
      title: t('features.flashcardsTitle'),
      desc: t('features.flashcardsDesc'),
      badge: `${t('features.preview.cardFrontLabel')} / ${t('features.preview.cardBackLabel')}`,
      image: '/previews/feature-flashcards.webp',
      glow: 'rgba(251, 146, 60, 0.2)',
      icon: Stack,
    },
    {
      key: 'tutor',
      num: '05',
      title: t('features.tutorTitle'),
      desc: t('features.tutorDesc'),
      badge: t('features.preview.tutorBadge'),
      image: '/previews/feature-tutor.webp',
      glow: 'rgba(34, 197, 94, 0.24)',
      icon: Highlighter,
    },
  ]

  const deckCards: {
    key: string
    title: string
    badge: string
    desc: string
    image: string
    accent: string
    icon: React.ComponentType<{ className?: string }>
  }[] = [
    {
      key: 'podcasts',
      title: t('features.extras.audioTitle'),
      badge: t('features.extras.audioBadge'),
      desc: t('features.extras.audioDesc'),
      image: '/previews/feature-podcasts.webp',
      accent: 'text-purple-300 border-purple-400/30 bg-purple-500/12',
      icon: Waveform,
    },
    {
      key: 'mindmap',
      title: t('features.extras.mapTitle'),
      badge: t('features.extras.mapBadge'),
      desc: t('features.extras.mapDesc'),
      image: '/previews/feature-mindmap.webp',
      accent: 'text-sky-300 border-sky-400/30 bg-sky-500/12',
      icon: GitFork,
    },
    {
      key: 'notes',
      title: t('features.extras.comfortTitle'),
      badge: t('features.extras.comfortBadge'),
      desc: t('features.extras.comfortDesc'),
      image: '/previews/feature-notes.webp',
      accent: 'text-amber-300 border-amber-400/30 bg-amber-500/12',
      icon: Notebook,
    },
    {
      key: 'planner',
      title: t('features.extras.plannerTitle'),
      badge: t('features.extras.plannerBadge'),
      desc: t('features.extras.plannerDesc'),
      image: '/previews/feature-planner.webp',
      accent: 'text-sphera-green border-sphera-green/35 bg-sphera-green/12',
      icon: CalendarCheck,
    },
  ]

  const activeMeta = flagshipTools.find((tool) => tool.key === activeTool) ?? flagshipTools[0]

  return (
    <section className="sphera-stage-dark relative py-24 md:py-32 border-t border-white/[0.06]">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 relative z-10">
        {/* Editorial Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.6, ease: EDITORIAL_EASE }}
          className="max-w-2xl mb-16 md:mb-20"
        >
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-sphera-green mb-3">
            {t('features.eyebrow')}
          </p>
          <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold tracking-[-0.03em] text-white mb-4 leading-[1.06]">
            {t('features.title')}
          </h2>
          <p className="text-sphera-text-muted text-base md:text-lg leading-relaxed">
            {t('features.subtitle')}
          </p>
        </motion.div>

        {/* ── ACT III-A: Sticky 5-Chapter Scrollytelling ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start mb-28 md:mb-36">
          {/* Left: Scrolling Narrative Chapters */}
          <div className="lg:col-span-5 space-y-10 lg:space-y-0">
            {flagshipTools.map((tool) => {
              const Icon = tool.icon
              const isActive = activeTool === tool.key
              return (
                <div
                  key={tool.key}
                  ref={(el) => {
                    chapterRefs.current[tool.key] = el
                  }}
                  onClick={() => setActiveTool(tool.key)}
                  className={`relative lg:min-h-[42vh] flex flex-col justify-center lg:py-10 lg:pl-7 lg:border-l transition-all duration-500 cursor-pointer ${
                    isActive
                      ? 'lg:border-sphera-green opacity-100'
                      : 'lg:border-white/[0.09] lg:opacity-40 hover:lg:opacity-75'
                  }`}
                >
                  {/* Active emerald marker dot on timeline */}
                  {isActive && (
                    <motion.span
                      layoutId="scrolly-active-rail"
                      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                      className="hidden lg:block absolute -left-[3px] top-1/2 -translate-y-1/2 w-[5px] h-14 rounded-full bg-sphera-green shadow-[0_0_20px_rgba(34,197,94,0.8)]"
                    />
                  )}

                  <div className="flex items-center gap-3 mb-3">
                    <span className="font-mono text-xs font-bold text-sphera-green">
                      {tool.num}
                    </span>
                    <span className="w-5 h-px bg-white/15" />
                    <span className="font-mono text-[11px] text-sphera-text-muted">
                      {tool.badge}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 mb-3">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                        isActive
                          ? 'bg-sphera-green text-black border-sphera-green'
                          : 'bg-white/[0.04] text-sphera-green border-white/[0.1]'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                      {tool.title}
                    </h3>
                  </div>

                  <p className="text-sm sm:text-base text-sphera-text-muted leading-relaxed mb-5 lg:mb-0">
                    {tool.desc}
                  </p>

                  {/* Mobile-only inline spring preview */}
                  <motion.button
                    type="button"
                    initial={{ opacity: 0, y: 18, scale: 0.97 }}
                    whileInView={{ opacity: 1, y: 0, scale: 1 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{ type: 'spring', stiffness: 220, damping: 24 }}
                    onClick={(e) => {
                      e.stopPropagation()
                      setLightbox({ src: tool.image, title: tool.title, badge: tool.badge })
                    }}
                    className="lg:hidden block w-full mt-2 cursor-zoom-in focus:outline-none"
                    aria-label={`${t('features.zoomHint')} — ${tool.title}`}
                  >
                    <img
                      src={tool.image}
                      alt={tool.title}
                      width={1400}
                      height={1012}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-auto block select-none drop-shadow-[0_24px_48px_rgba(0,0,0,0.75)]"
                    />
                  </motion.button>
                </div>
              )
            })}
          </div>

          {/* Right: Desktop STICKY Morphing Stage */}
          <div className="hidden lg:block lg:col-span-7 lg:sticky lg:top-24">
            <div className="relative py-6">
              {/* Dynamic ambient mood backlight matching active chapter */}
              <motion.div
                key={`glow-${activeMeta.key}`}
                aria-hidden="true"
                initial={{ opacity: 0.3 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6 }}
                style={{
                  background: `radial-gradient(ellipse at center, ${activeMeta.glow} 0%, transparent 70%)`,
                }}
                className="pointer-events-none absolute -inset-6 blur-3xl rounded-full"
              />

              {/* Floating Shots.so Stage with Spring Morph */}
              <div className="relative min-h-[460px] flex items-center justify-center">
                <AnimatePresence mode="wait">
                  <motion.button
                    key={activeMeta.key}
                    type="button"
                    initial={{ opacity: 0, y: 26, scale: 0.94, rotate: -1.8 }}
                    animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
                    exit={{ opacity: 0, y: -20, scale: 0.95, rotate: 1.5 }}
                    transition={{ type: 'spring', stiffness: 240, damping: 24 }}
                    onClick={() =>
                      setLightbox({
                        src: activeMeta.image,
                        title: activeMeta.title,
                        badge: activeMeta.badge,
                      })
                    }
                    className="relative z-10 group block w-full cursor-zoom-in focus:outline-none"
                    aria-label={`${t('features.zoomHint')} — ${activeMeta.title}`}
                  >
                    <img
                      src={activeMeta.image}
                      alt={activeMeta.title}
                      width={1400}
                      height={1012}
                      loading={activeMeta.key === 'sheets' ? 'eager' : 'lazy'}
                      decoding="async"
                      className="w-full h-auto block select-none drop-shadow-[0_36px_74px_rgba(0,0,0,0.82)] transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                    />
                  </motion.button>
                </AnimatePresence>
              </div>

              {/* Clean Floating Action Bar beneath the visual */}
              <div className="relative z-10 mt-5 flex items-center justify-between gap-4 border-t border-white/[0.08] pt-4">
                <div className="flex items-center gap-2">
                  {flagshipTools.map((tool) => (
                    <button
                      key={tool.key}
                      type="button"
                      onClick={() => setActiveTool(tool.key)}
                      aria-label={tool.title}
                      className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                        activeTool === tool.key
                          ? 'w-8 bg-sphera-green'
                          : 'w-2 bg-white/20 hover:bg-white/40'
                      }`}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox({
                        src: activeMeta.image,
                        title: activeMeta.title,
                        badge: activeMeta.badge,
                      })
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-mono text-sphera-text-muted hover:text-white transition-colors cursor-pointer"
                  >
                    <ArrowsOutSimple className="w-3.5 h-3.5 text-sphera-green" />
                    {t('features.zoomHint')}
                  </button>
                  <span className="text-white/15">·</span>
                  <Link
                    to="/demo"
                    className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-sphera-green hover:text-emerald-300 transition-colors group"
                  >
                    <span>{t('features.tryLiveDemo')}</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ── ACT III-B: Expandable Horizontal Accordion Gallery (Audio · Mindmap · Notes · Planner) ── */}
        <div className="border-t border-white/[0.08] pt-20 md:pt-24">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div className="max-w-2xl">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-sphera-green mb-2.5">
                {t('features.moreEyebrow')}
              </p>
              <h3 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-white leading-[1.08]">
                {t('features.moreTitle')}
              </h3>
            </div>
            <p className="font-mono text-xs text-sphera-text-muted shrink-0">
              0{deckIndex + 1} / 0{deckCards.length} · {t('features.deckHint')}
            </p>
          </div>

          {/* Desktop: 4-Blade Expandable Horizontal Studio Gallery */}
          <div className="hidden lg:flex items-stretch gap-3 h-[540px]">
            {deckCards.map((card, idx) => {
              const Icon = card.icon
              const isOpen = idx === deckIndex
              return (
                <div
                  key={card.key}
                  role="button"
                  tabIndex={0}
                  onClick={() => setDeckIndex(idx)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setDeckIndex(idx)
                    }
                  }}
                  style={{ flex: isOpen ? 5.2 : 0.78 }}
                  className={`relative rounded-3xl border overflow-hidden transition-[flex-grow,border-color,background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-sphera-green ${
                    isOpen
                      ? 'border-sphera-green/45 bg-gradient-to-b from-[#121815] via-[#0e1214] to-[#0b0d0f] shadow-[0_32px_90px_-34px_rgba(34,197,94,0.28)]'
                      : 'border-white/[0.08] bg-[#0e1114] hover:border-sphera-green/35 hover:bg-[#12161a]'
                  }`}
                >
                  {isOpen ? (
                    <motion.div
                      key={`open-${card.key}`}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.32, delay: 0.08 }}
                      className="h-full p-7 flex flex-col justify-between relative"
                    >
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-20 right-0 w-80 h-80 rounded-full bg-[radial-gradient(circle,rgba(34,197,94,0.16)_0%,transparent_70%)] blur-3xl"
                      />

                      {/* Top Meta */}
                      <div className="relative z-10 flex items-start justify-between gap-4">
                        <div className="max-w-lg">
                          <div className="flex items-center gap-2.5 mb-2.5">
                            <span className="font-mono text-xs font-bold text-sphera-green">
                              0{idx + 1}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${card.accent}`}
                            >
                              <Icon className="w-3 h-3" />
                              {card.badge}
                            </span>
                          </div>
                          <h4 className="font-display text-2xl font-bold text-white mb-1.5">
                            {card.title}
                          </h4>
                          <p className="text-sm text-sphera-text-muted leading-relaxed">
                            {card.desc}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setLightbox({ src: card.image, title: card.title, badge: card.badge })
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.1] hover:border-sphera-green/45 px-3 py-2 text-xs font-mono text-white transition-colors shrink-0 cursor-pointer"
                        >
                          <ArrowsOutSimple className="w-3.5 h-3.5 text-sphera-green" />
                          {t('features.zoomHint')}
                        </button>
                      </div>

                      {/* Large Crisp Preview */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setLightbox({ src: card.image, title: card.title, badge: card.badge })
                        }}
                        className="relative z-10 group mt-3 flex-1 min-h-0 flex items-center justify-center cursor-zoom-in focus:outline-none"
                        aria-label={`${t('features.zoomHint')} — ${card.title}`}
                      >
                        <img
                          src={card.image}
                          alt={card.title}
                          width={1400}
                          height={1012}
                          loading="lazy"
                          decoding="async"
                          className="max-h-[345px] w-auto object-contain select-none drop-shadow-[0_26px_54px_rgba(0,0,0,0.8)] transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                        />
                      </button>
                    </motion.div>
                  ) : (
                    /* Collapsed Blade: Index + Icon + Crisp Vertical Label */
                    <div className="h-full py-6 px-3 flex flex-col items-center justify-between text-center">
                      <span className="font-mono text-xs font-bold text-sphera-text-muted">
                        0{idx + 1}
                      </span>

                      <span className="[writing-mode:vertical-rl] rotate-180 font-display text-base font-bold tracking-tight text-zinc-300 whitespace-nowrap select-none">
                        {card.title}
                      </span>

                      <div className="w-10 h-10 rounded-xl bg-white/[0.04] border border-white/[0.1] text-sphera-green flex items-center justify-center">
                        <Icon className="w-5 h-5" />
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* Mobile & Tablet: Clean Vertical Expandable Accordion */}
          <div className="lg:hidden space-y-3">
            {deckCards.map((card, idx) => {
              const Icon = card.icon
              const isOpen = idx === deckIndex
              return (
                <div
                  key={card.key}
                  className={`rounded-2xl border overflow-hidden transition-colors ${
                    isOpen
                      ? 'border-sphera-green/45 bg-[#111614]'
                      : 'border-white/[0.08] bg-[#0e1114]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setDeckIndex(idx)}
                    className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-xs font-bold text-sphera-green">
                        0{idx + 1}
                      </span>
                      <div className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/[0.1] text-sphera-green flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="font-display text-base font-bold text-white truncate">
                        {card.title}
                      </span>
                    </div>
                    <span
                      className={`font-mono text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full border shrink-0 ${card.accent}`}
                    >
                      {card.badge}
                    </span>
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.32, ease: EDITORIAL_EASE }}
                        className="overflow-hidden"
                      >
                        <div className="px-5 pb-5 space-y-4">
                          <p className="text-sm text-sphera-text-muted leading-relaxed">
                            {card.desc}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setLightbox({
                                src: card.image,
                                title: card.title,
                                badge: card.badge,
                              })
                            }
                            className="block w-full cursor-zoom-in focus:outline-none"
                          >
                            <img
                              src={card.image}
                              alt={card.title}
                              width={1400}
                              height={1012}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-auto block select-none drop-shadow-[0_20px_40px_rgba(0,0,0,0.75)]"
                            />
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* ── Lightbox Modal for HD Inspection ── */}
      <AnimatePresence>
        {lightbox && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={lightbox.title}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightbox(null)}
            className="fixed inset-0 z-[80] bg-black/88 backdrop-blur-md flex items-center justify-center p-4 sm:p-8"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              onClick={(event) => event.stopPropagation()}
              className="relative max-w-6xl w-full flex flex-col items-center"
            >
              <div className="w-full flex items-center justify-between gap-4 mb-3 px-1">
                <div className="flex items-center gap-2.5 min-w-0">
                  <h3 className="font-display text-base sm:text-lg font-bold text-white truncate">
                    {lightbox.title}
                  </h3>
                  {lightbox.badge && (
                    <span className="hidden sm:inline-flex font-mono text-[11px] text-sphera-green bg-sphera-green/10 border border-sphera-green/25 px-2.5 py-0.5 rounded-full">
                      {lightbox.badge}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setLightbox(null)}
                  aria-label={t('features.closePreview')}
                  className="w-9 h-9 rounded-xl border border-white/15 bg-white/5 hover:bg-white/15 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" weight="bold" />
                </button>
              </div>
              <img
                src={lightbox.src}
                alt={lightbox.title}
                className="w-full max-h-[75vh] sm:max-h-[82vh] object-contain select-none drop-shadow-[0_32px_90px_rgba(0,0,0,0.9)]"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
