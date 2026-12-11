import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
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
import { Reveal } from '../public/SpheraMotion'
import { BorderBeam, SpotlightCard } from '../public/StudioEffects'

type ToolKey = 'sheets' | 'annales' | 'quiz' | 'flashcards' | 'tutor'

const TOOL_ORDER: ToolKey[] = ['sheets', 'annales', 'quiz', 'flashcards', 'tutor']
const AUTO_ADVANCE_MS = 6500

interface LightboxState {
  src: string
  title: string
  badge?: string
}

export function Features() {
  const { t } = useTranslation('landing')
  const [activeTool, setActiveTool] = useState<ToolKey>('sheets')
  const [autoPlay, setAutoPlay] = useState(true)
  const [isHovered, setIsHovered] = useState(false)
  const [lightbox, setLightbox] = useState<LightboxState | null>(null)

  // Pause auto-advance cleanly if user prefers reduced motion
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setAutoPlay(false)
    }
  }, [])

  // Gentle auto-advance while untouched, immediately stops on manual click/hover/lightbox
  useEffect(() => {
    if (!autoPlay || isHovered || lightbox) return
    const timer = window.setTimeout(() => {
      setActiveTool((current) => {
        const nextIdx = (TOOL_ORDER.indexOf(current) + 1) % TOOL_ORDER.length
        return TOOL_ORDER[nextIdx]
      })
    }, AUTO_ADVANCE_MS)
    return () => window.clearTimeout(timer)
  }, [activeTool, autoPlay, isHovered, lightbox])

  useEffect(() => {
    if (!lightbox) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLightbox(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightbox])

  const handleSelectTool = (key: ToolKey) => {
    setActiveTool(key)
    setAutoPlay(false)
  }

  const flagshipTools: {
    key: ToolKey
    title: string
    desc: string
    badge: string
    image: string
    icon: React.ComponentType<{ className?: string }>
  }[] = [
    {
      key: 'sheets',
      title: t('features.sheetsTitle'),
      desc: t('features.sheetsDesc'),
      badge: t('features.preview.sheetTag'),
      image: '/previews/feature-sheets.webp',
      icon: FileText,
    },
    {
      key: 'annales',
      title: t('features.annalesTitle'),
      desc: t('features.annalesDesc'),
      badge: `${t('features.preview.examModeComplete')} · ${t('features.preview.examModeRapid')}`,
      image: '/previews/feature-annale.webp',
      icon: NotePencil,
    },
    {
      key: 'quiz',
      title: t('features.quizTitle'),
      desc: t('features.quizDesc'),
      badge: t('features.preview.quizScope'),
      image: '/previews/feature-quiz.webp',
      icon: Brain,
    },
    {
      key: 'flashcards',
      title: t('features.flashcardsTitle'),
      desc: t('features.flashcardsDesc'),
      badge: `${t('features.preview.cardFrontLabel')} / ${t('features.preview.cardBackLabel')}`,
      image: '/previews/feature-flashcards.webp',
      icon: Stack,
    },
    {
      key: 'tutor',
      title: t('features.tutorTitle'),
      desc: t('features.tutorDesc'),
      badge: t('features.preview.tutorBadge'),
      image: '/previews/feature-tutor.webp',
      icon: Highlighter,
    },
  ]

  const extraFormats: {
    key: string
    title: string
    badge: string
    desc: string
    image: string
    spanClass: string
    icon: React.ComponentType<{ className?: string }>
  }[] = [
    {
      key: 'podcasts',
      title: t('features.extras.audioTitle'),
      badge: t('features.extras.audioBadge'),
      desc: t('features.extras.audioDesc'),
      image: '/previews/feature-podcasts.webp',
      spanClass: 'lg:col-span-7',
      icon: Waveform,
    },
    {
      key: 'mindmap',
      title: t('features.extras.mapTitle'),
      badge: t('features.extras.mapBadge'),
      desc: t('features.extras.mapDesc'),
      image: '/previews/feature-mindmap.webp',
      spanClass: 'lg:col-span-5',
      icon: GitFork,
    },
    {
      key: 'notes',
      title: t('features.extras.comfortTitle'),
      badge: t('features.extras.comfortBadge'),
      desc: t('features.extras.comfortDesc'),
      image: '/previews/feature-notes.webp',
      spanClass: 'lg:col-span-5',
      icon: Notebook,
    },
    {
      key: 'planner',
      title: t('features.extras.plannerTitle'),
      badge: t('features.extras.plannerBadge'),
      desc: t('features.extras.plannerDesc'),
      image: '/previews/feature-planner.webp',
      spanClass: 'lg:col-span-7',
      icon: CalendarCheck,
    },
  ]

  const activeMeta = flagshipTools.find((tool) => tool.key === activeTool) ?? flagshipTools[0]
  const activeIndex = flagshipTools.findIndex((tool) => tool.key === activeMeta.key)

  return (
    <section className="py-20 md:py-28 border-t border-white/[0.06] relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-10 left-1/2 -translate-x-1/2 w-[900px] h-[420px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.09)_0%,transparent_70%)] blur-3xl"
      />

      <div className="container mx-auto max-w-6xl px-4 sm:px-6 relative z-10">
        {/* Centered Editorial Heading */}
        <Reveal className="max-w-2xl mx-auto text-center mb-10 md:mb-12">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-sphera-green mb-3">
            {t('features.eyebrow')}
          </p>
          <h2 className="font-display text-3xl sm:text-4xl md:text-[44px] font-bold tracking-[-0.025em] text-white mb-4 leading-[1.06]">
            {t('features.title')}
          </h2>
          <p className="text-sphera-text-muted text-base md:text-lg leading-relaxed">
            {t('features.subtitle')}
          </p>
        </Reveal>

        {/* ── Floating Pill Dock (21st.dev / Apple-style selector) ── */}
        <Reveal delay={60} className="mb-8 flex justify-center">
          <div
            role="tablist"
            aria-label={t('features.eyebrow')}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            className="inline-flex max-w-full overflow-x-auto no-scrollbar items-center gap-1.5 rounded-2xl border border-white/[0.09] bg-[#101316]/90 backdrop-blur-md p-1.5 shadow-[0_18px_50px_-20px_rgba(0,0,0,0.85)]"
          >
            {flagshipTools.map((tool) => {
              const Icon = tool.icon
              const isActive = activeTool === tool.key
              return (
                <button
                  key={tool.key}
                  role="tab"
                  aria-selected={isActive}
                  type="button"
                  onClick={() => handleSelectTool(tool.key)}
                  className={`relative shrink-0 inline-flex items-center gap-2 rounded-xl px-3.5 sm:px-4 py-2.5 text-xs sm:text-sm font-medium transition-all duration-200 cursor-pointer overflow-hidden ${
                    isActive
                      ? 'bg-sphera-green/15 text-white border border-sphera-green/45 shadow-[0_0_24px_-6px_rgba(34,197,94,0.45)]'
                      : 'text-sphera-text-muted hover:text-white hover:bg-white/[0.04] border border-transparent'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-sphera-green' : 'text-sphera-text-muted'
                    }`}
                  />
                  <span className="whitespace-nowrap">{tool.title}</span>

                  {isActive && autoPlay && !isHovered && !lightbox && (
                    <span
                      key={`progress-${activeTool}`}
                      aria-hidden="true"
                      className="sphera-tab-progress absolute bottom-0 left-0 right-0 h-[2px] bg-sphera-green/85"
                    />
                  )}
                </button>
              )
            })}
          </div>
        </Reveal>

        {/* ── Full-Width Border-Beam Studio Stage ── */}
        <Reveal delay={110} className="mb-24">
          <div
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            className="relative rounded-[28px] border border-white/[0.08] bg-gradient-to-b from-[#111618] via-[#0d1012] to-[#0a0c0e] p-5 sm:p-8 md:p-10 shadow-[0_40px_110px_-36px_rgba(0,0,0,0.92)] overflow-hidden"
          >
            <BorderBeam />

            {/* Soft Radial Backlight */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[760px] h-[440px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.16)_0%,rgba(16,185,129,0.04)_48%,transparent_72%)] blur-3xl"
            />

            {/* Top Editorial Meta Strip */}
            <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 mb-4 border-b border-white/[0.07]">
              <div className="max-w-2xl">
                <div className="flex flex-wrap items-center gap-2.5 mb-2.5">
                  <span className="font-mono text-[11px] font-semibold text-sphera-green bg-sphera-green/10 border border-sphera-green/30 px-2.5 py-0.5 rounded-full">
                    0{activeIndex + 1} / 0{flagshipTools.length}
                  </span>
                  <span className="font-mono text-[11px] text-sphera-text-muted">
                    {activeMeta.badge}
                  </span>
                </div>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-white mb-1.5">
                  {activeMeta.title}
                </h3>
                <p className="text-sm text-sphera-text-muted leading-relaxed">
                  {activeMeta.desc}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setLightbox({
                      src: activeMeta.image,
                      title: activeMeta.title,
                      badge: activeMeta.badge,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.08] hover:border-sphera-green/40 px-3.5 py-2 text-xs font-mono text-white transition-colors cursor-pointer"
                >
                  <ArrowsOutSimple className="w-3.5 h-3.5 text-sphera-green" />
                  <span>{t('features.zoomHint')}</span>
                </button>
                <Link
                  to="/demo"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sphera-green/15 border border-sphera-green/40 hover:bg-sphera-green hover:text-black px-4 py-2 text-xs sm:text-sm font-semibold text-sphera-green transition-colors group"
                >
                  <span>{t('features.tryLiveDemo')}</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            </div>

            {/* Open Floating Shots.so Preview (no clunky inner box) */}
            <button
              type="button"
              onClick={() =>
                setLightbox({
                  src: activeMeta.image,
                  title: activeMeta.title,
                  badge: activeMeta.badge,
                })
              }
              className="relative z-10 group block w-full max-w-4xl mx-auto pt-2 focus:outline-none cursor-zoom-in"
              aria-label={`${t('features.zoomHint')} — ${activeMeta.title}`}
            >
              <img
                key={activeMeta.key}
                src={activeMeta.image}
                alt={activeMeta.title}
                width={1400}
                height={1012}
                loading={activeMeta.key === 'sheets' ? 'eager' : 'lazy'}
                decoding="async"
                className="sphera-stage-enter w-full h-auto block select-none drop-shadow-[0_32px_68px_rgba(0,0,0,0.78)] transition-transform duration-500 ease-out group-hover:scale-[1.015]"
              />
            </button>
          </div>
        </Reveal>

        {/* ── Asymmetric 12-Col Spotlight Bento Grid (Audio · Map · Notes · Planner) ── */}
        <Reveal className="mb-10 max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-sphera-green mb-2.5">
            {t('features.moreEyebrow')}
          </p>
          <h3 className="font-display text-2xl sm:text-3xl md:text-4xl font-bold tracking-[-0.02em] text-white">
            {t('features.moreTitle')}
          </h3>
        </Reveal>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {extraFormats.map((item, idx) => {
            const Icon = item.icon
            return (
              <Reveal key={item.key} delay={idx * 60} className={item.spanClass}>
                <SpotlightCard className="group h-full rounded-3xl border border-white/[0.08] bg-[#0f1215]/95 hover:border-sphera-green/40 transition-colors duration-300 p-6 sm:p-7 flex flex-col justify-between">
                  <div className="relative z-10">
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <div className="w-10 h-10 rounded-xl bg-sphera-green/10 border border-sphera-green/25 flex items-center justify-center text-sphera-green">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-sphera-green bg-sphera-green/10 border border-sphera-green/25 px-2.5 py-0.5 rounded-full">
                        {item.badge}
                      </span>
                    </div>
                    <h4 className="font-display text-xl font-bold text-white mb-2">
                      {item.title}
                    </h4>
                    <p className="text-xs sm:text-sm text-sphera-text-muted leading-relaxed mb-5 max-w-xl">
                      {item.desc}
                    </p>
                  </div>

                  {/* Seamless Floating Preview inside Spotlight Bento Tile */}
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox({
                        src: item.image,
                        title: item.title,
                        badge: item.badge,
                      })
                    }
                    className="relative z-10 block w-full pt-1 cursor-zoom-in focus:outline-none"
                    aria-label={`${t('features.zoomHint')} — ${item.title}`}
                  >
                    <img
                      src={item.image}
                      alt={item.title}
                      width={1400}
                      height={1012}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-auto block select-none drop-shadow-[0_22px_42px_rgba(0,0,0,0.68)] transition-transform duration-500 ease-out group-hover:scale-[1.025]"
                    />
                    <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-black/80 backdrop-blur-sm border border-white/15 px-2.5 py-1 text-[10px] font-mono text-white/95 opacity-0 group-hover:opacity-100 transition-opacity">
                      <ArrowsOutSimple className="w-3 h-3 text-sphera-green" />
                      {t('features.zoomHint')}
                    </span>
                  </button>
                </SpotlightCard>
              </Reveal>
            )
          })}
        </div>
      </div>

      {/* ── Lightbox Modal for HD Inspection ── */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.title}
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-[80] bg-black/88 backdrop-blur-md flex items-center justify-center p-4 sm:p-8"
        >
          <div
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
              className="sphera-stage-enter w-full max-h-[82vh] object-contain select-none drop-shadow-[0_32px_90px_rgba(0,0,0,0.9)]"
            />
          </div>
        </div>
      )}
    </section>
  )
}
