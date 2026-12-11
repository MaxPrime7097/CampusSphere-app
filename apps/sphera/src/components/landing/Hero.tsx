import React from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ArrowRight,
  CheckCircle,
  FilePdf,
  Lightning as Zap,
  ShieldCheck,
} from '@phosphor-icons/react'
import { useSpheraAuth } from '../../contexts/SpheraAuthContext'
import { Reveal } from '../public/SpheraMotion'
import { InfiniteMarquee, ScrollPerspectiveStage } from '../public/StudioEffects'

export function Hero() {
  const { t } = useTranslation('landing')
  const { isAuthenticated } = useSpheraAuth()
  const marqueeItems = t('hero.marqueeItems', { returnObjects: true }) as string[]

  return (
    <section className="relative pt-14 pb-16 md:pt-20 md:pb-24 overflow-hidden">
      {/* Architectural dot matrix + radial studio spotlight */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-55"
        style={{
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.08) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
          maskImage: 'radial-gradient(ellipse 75% 58% at 50% 18%, black 15%, transparent 78%)',
        }}
      />
      <div
        aria-hidden="true"
        className="absolute -top-32 left-1/2 -translate-x-1/2 w-[920px] h-[460px] bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.16)_0%,rgba(16,185,129,0.05)_42%,transparent_72%)] blur-3xl pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[620px] h-px bg-gradient-to-r from-transparent via-sphera-green/50 to-transparent pointer-events-none"
      />

      <div className="container mx-auto max-w-6xl px-4 sm:px-6 relative z-10">
        <div className="max-w-3xl mx-auto text-center">
          <Reveal immediate>
            <h1 className="font-display text-4xl sm:text-5xl md:text-6xl lg:text-[68px] font-bold tracking-[-0.035em] leading-[1.03] text-white mb-6">
              {t('hero.titleLine1')}{' '}
              <span className="bg-gradient-to-r from-sphera-green via-emerald-300 to-green-400 bg-clip-text text-transparent">
                {t('hero.titleHighlight')}
              </span>
            </h1>
          </Reveal>

          <Reveal immediate delay={80}>
            <p className="text-base sm:text-lg md:text-xl text-sphera-text-muted max-w-2xl mx-auto leading-relaxed mb-9">
              {t('hero.subtitle')}
            </p>
          </Reveal>

          <Reveal immediate delay={140}>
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
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.07] hover:border-sphera-green/45 backdrop-blur-sm px-7 py-3.5 text-base font-semibold text-white transition-all"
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
          </Reveal>

          {/* Quiet factual trust row */}
          <Reveal immediate delay={200}>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs sm:text-sm text-sphera-text-muted">
              <span className="inline-flex items-center gap-1.5">
                <FilePdf className="w-4 h-4 text-sphera-green" />
                {t('hero.proofFormats')}
              </span>
              <span className="hidden sm:inline text-sphera-border">·</span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle className="w-4 h-4 text-sphera-green" />
                {t('hero.proofBeta')}
              </span>
              <span className="hidden sm:inline text-sphera-border">·</span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-sphera-green" />
                {t('hero.proofSso')}
              </span>
            </div>
          </Reveal>
        </div>

        {/* ── Scroll-Driven 3D Perspective Studio Preview ── */}
        <Reveal delay={220} className="mt-10 md:mt-14 max-w-5xl mx-auto">
          <ScrollPerspectiveStage>
            <div className="relative group">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-x-8 top-1/2 -translate-y-1/2 h-[74%] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.2)_0%,rgba(34,197,94,0.05)_46%,transparent_72%)] blur-3xl opacity-90"
              />
              <img
                src="/sphera_preview.webp"
                alt={t('hero.previewAlt')}
                width={1600}
                height={1101}
                className="relative z-10 w-full h-auto block select-none drop-shadow-[0_32px_70px_rgba(0,0,0,0.72)] transition-transform duration-700 ease-out group-hover:scale-[1.01]"
                loading="eager"
                decoding="async"
              />
            </div>
          </ScrollPerspectiveStage>
        </Reveal>

        {/* ── Infinite Discipline & Format Marquee ── */}
        {Array.isArray(marqueeItems) && marqueeItems.length > 0 && (
          <div className="mt-12 md:mt-16 pt-8 border-t border-white/[0.06]">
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
