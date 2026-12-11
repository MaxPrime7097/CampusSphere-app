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

type ToolKey = 'sheets' | 'annales' | 'quiz' | 'flashcards' | 'tutor'

interface LightboxState {
  src: string
  title: string
  badge?: string
}

export function Features() {
  const { t } = useTranslation('landing')
  const [activeTool, setActiveTool] = useState<ToolKey>('sheets')
  const [lightbox, setLightbox] = useState<LightboxState | null>(null)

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
    icon: React.ComponentType<{ className?: string }>
  }[] = [
    {
      key: 'podcasts',
      title: t('features.extras.audioTitle'),
      badge: t('features.extras.audioBadge'),
      desc: t('features.extras.audioDesc'),
      image: '/previews/feature-podcasts.webp',
      icon: Waveform,
    },
    {
      key: 'mindmap',
      title: t('features.extras.mapTitle'),
      badge: t('features.extras.mapBadge'),
      desc: t('features.extras.mapDesc'),
      image: '/previews/feature-mindmap.webp',
      icon: GitFork,
    },
    {
      key: 'notes',
      title: t('features.extras.comfortTitle'),
      badge: t('features.extras.comfortBadge'),
      desc: t('features.extras.comfortDesc'),
      image: '/previews/feature-notes.webp',
      icon: Notebook,
    },
    {
      key: 'planner',
      title: t('features.extras.plannerTitle'),
      badge: t('features.extras.plannerBadge'),
      desc: t('features.extras.plannerDesc'),
      image: '/previews/feature-planner.webp',
      icon: CalendarCheck,
    },
  ]

  const activeMeta = flagshipTools.find((tool) => tool.key === activeTool) ?? flagshipTools[0]
  const activeIndex = flagshipTools.findIndex((tool) => tool.key === activeMeta.key)

  return (
    <section className="py-20 md:py-28 border-t border-sphera-border/70 relative overflow-hidden">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal className="max-w-2xl mb-14">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-sphera-green mb-3">
            {t('features.eyebrow')}
          </p>
          <h2 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-white mb-4">
            {t('features.title')}
          </h2>
          <p className="text-sphera-text-muted text-base md:text-lg leading-relaxed">
            {t('features.subtitle')}
          </p>
        </Reveal>

        {/* ── 5 Flagship Tools Real Studio Showcase ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start mb-20">
          {/* Left: 5 Flagship Tool Tabs */}
          <Reveal className="lg:col-span-5 space-y-2.5">
            {flagshipTools.map((tool, index) => {
              const Icon = tool.icon
              const isActive = activeTool === tool.key
              return (
                <button
                  key={tool.key}
                  type="button"
                  onClick={() => setActiveTool(tool.key)}
                  className={`w-full text-left rounded-2xl border p-4 sm:p-5 transition-all duration-200 flex items-start gap-3.5 cursor-pointer ${
                    isActive
                      ? 'bg-[#141916] border-sphera-green/60 shadow-[0_12px_36px_-18px_rgba(34,197,94,0.35)]'
                      : 'bg-sphera-surface/60 border-sphera-border hover:border-sphera-border/80 hover:bg-sphera-surface'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                      isActive
                        ? 'bg-sphera-green text-black border-sphera-green'
                        : 'bg-sphera-surface-2 text-sphera-green border-sphera-border'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <h3
                        className={`font-display text-sm sm:text-base font-bold transition-colors ${
                          isActive ? 'text-white' : 'text-sphera-text'
                        }`}
                      >
                        {tool.title}
                      </h3>
                      <span className="font-mono text-[10px] text-sphera-text-muted">
                        0{index + 1}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-sphera-text-muted leading-relaxed">
                      {tool.desc}
                    </p>
                  </div>
                </button>
              )
            })}
          </Reveal>

          {/* Right: Real Product Screenshot Stage */}
          <Reveal delay={120} className="lg:col-span-7 lg:sticky lg:top-24">
            <div className="rounded-3xl border border-sphera-border/90 bg-[#0f1215] p-4 sm:p-6 flex flex-col justify-between relative overflow-hidden shadow-[0_28px_80px_-28px_rgba(0,0,0,0.85)]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[480px] h-[300px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.16)_0%,transparent_70%)] blur-3xl"
              />

              {/* Top Caption Bar */}
              <div className="relative z-10 flex items-center justify-between gap-3 pb-3.5 mb-2 border-b border-sphera-border/70">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono text-[11px] text-sphera-green bg-sphera-green/10 border border-sphera-green/25 px-2.5 py-0.5 rounded-full shrink-0">
                    0{activeIndex + 1} · {activeMeta.badge}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setLightbox({
                      src: activeMeta.image,
                      title: activeMeta.title,
                      badge: activeMeta.badge,
                    })
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-mono text-sphera-text-muted hover:text-white transition-colors cursor-pointer shrink-0"
                  aria-label={`${t('features.zoomHint')} — ${activeMeta.title}`}
                >
                  <ArrowsOutSimple className="w-3.5 h-3.5 text-sphera-green" />
                  <span className="hidden sm:inline">{t('features.zoomHint')}</span>
                </button>
              </div>

              {/* Floating Shots.so Preview */}
              <button
                type="button"
                onClick={() =>
                  setLightbox({
                    src: activeMeta.image,
                    title: activeMeta.title,
                    badge: activeMeta.badge,
                  })
                }
                className="relative z-10 group block w-full py-2 sm:py-3 focus:outline-none cursor-zoom-in"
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
                  className="w-full h-auto block select-none drop-shadow-[0_24px_48px_rgba(0,0,0,0.65)] transition-transform duration-500 ease-out group-hover:scale-[1.015]"
                />
              </button>

              {/* Bottom Direct Link to Real Interactive Demo */}
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pt-3.5 mt-1 border-t border-sphera-border/70">
                <p className="text-xs sm:text-sm text-sphera-text-muted line-clamp-1">
                  <span className="text-white font-semibold">{activeMeta.title}</span>
                </p>
                <Link
                  to="/demo"
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-sphera-green hover:text-emerald-300 transition-colors group shrink-0"
                >
                  <span>{t('features.tryLiveDemo')}</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            </div>
          </Reveal>
        </div>

        {/* ── Complementary Formats ("Et pour réviser autrement") ── */}
        <Reveal className="mb-8">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-sphera-green mb-2">
            {t('features.moreEyebrow')}
          </p>
          <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {t('features.moreTitle')}
          </h3>
        </Reveal>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {extraFormats.map((item, idx) => {
            const Icon = item.icon
            return (
              <Reveal key={item.key} delay={idx * 60}>
                <div className="sphera-panel-lift h-full rounded-3xl border border-sphera-border bg-sphera-surface/80 p-5 sm:p-6 flex flex-col justify-between hover:border-sphera-green/40 relative overflow-hidden">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <div className="w-10 h-10 rounded-xl bg-sphera-green/10 border border-sphera-green/20 flex items-center justify-center text-sphera-green">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-sphera-green bg-sphera-green/10 border border-sphera-green/25 px-2.5 py-0.5 rounded-full">
                        {item.badge}
                      </span>
                    </div>
                    <h4 className="font-display text-lg sm:text-xl font-bold text-white mb-2">
                      {item.title}
                    </h4>
                    <p className="text-xs sm:text-sm text-sphera-text-muted leading-relaxed mb-5">
                      {item.desc}
                    </p>
                  </div>

                  {/* Real Feature Screenshot */}
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox({
                        src: item.image,
                        title: item.title,
                        badge: item.badge,
                      })
                    }
                    className="group relative rounded-2xl border border-sphera-border/70 bg-[#0d1012] p-2 sm:p-3 overflow-hidden cursor-zoom-in focus:outline-none hover:border-sphera-green/40 transition-colors"
                    aria-label={`${t('features.zoomHint')} — ${item.title}`}
                  >
                    <img
                      src={item.image}
                      alt={item.title}
                      width={1400}
                      height={1012}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-auto block select-none transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                    />
                    <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-lg bg-black/75 backdrop-blur-sm border border-white/10 px-2 py-1 text-[10px] font-mono text-white/90 opacity-0 group-hover:opacity-100 transition-opacity">
                      <ArrowsOutSimple className="w-3 h-3 text-sphera-green" />
                      {t('features.zoomHint')}
                    </span>
                  </button>
                </div>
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
          className="fixed inset-0 z-[80] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 sm:p-8"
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
              className="w-full max-h-[82vh] object-contain select-none drop-shadow-[0_32px_90px_rgba(0,0,0,0.9)]"
            />
          </div>
        </div>
      )}
    </section>
  )
}
