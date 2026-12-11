import React from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Lightning as Zap, FilePdf, CheckCircle, ShieldCheck } from '@phosphor-icons/react'
import { useSpheraAuth } from '../../contexts/SpheraAuthContext'
import { Reveal } from '../public/SpheraMotion'

export function Hero() {
  const { t } = useTranslation('landing')
  const { isAuthenticated } = useSpheraAuth()

  return (
    <section className="relative pt-14 pb-20 md:pt-20 md:pb-28 overflow-hidden">
      {/* Subtle architectural grid + restrained emerald top glow */}
      <div
        className="absolute inset-0 pointer-events-none opacity-40"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
          maskImage: 'radial-gradient(ellipse 75% 60% at 50% 15%, black 15%, transparent 80%)',
        }}
      />
      <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[760px] h-[420px] bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.12)_0%,transparent_70%)] blur-3xl pointer-events-none" />

      <div className="container mx-auto max-w-6xl px-4 sm:px-6 relative z-10">
        <div className="max-w-3xl mx-auto text-center">
          <Reveal immediate>
            <h1 className="font-display text-4xl sm:text-5xl md:text-6xl lg:text-[68px] font-bold tracking-[-0.03em] leading-[1.04] text-white mb-6">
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
                className="sphera-primary-btn text-base px-7 py-3.5 w-full sm:w-auto inline-flex items-center justify-center gap-2 group"
              >
                <span>{isAuthenticated ? t('hero.ctaOpenApp') : t('hero.ctaTryFree')}</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
              </Link>
              <Link
                to="/sphera-live"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-sphera-border bg-sphera-surface hover:bg-sphera-surface-2 hover:border-sphera-green/40 px-7 py-3.5 text-base font-semibold text-white transition-all"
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

          {/* Quiet factual trust row (no pill clutter) */}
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

        {/* ── Real Sphera Studio Desktop + Mobile Preview ── */}
        <Reveal delay={240} className="mt-10 md:mt-14 max-w-5xl mx-auto">
          <div className="relative group">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-x-6 top-1/2 -translate-y-1/2 h-[72%] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.16)_0%,rgba(34,197,94,0.04)_45%,transparent_72%)] blur-3xl opacity-85"
            />
            <img
              src="/sphera_preview.webp"
              alt={t('hero.previewAlt')}
              width={1600}
              height={1101}
              className="relative z-10 w-full h-auto block select-none drop-shadow-[0_28px_60px_rgba(0,0,0,0.65)] transition-transform duration-700 ease-out group-hover:scale-[1.01]"
              loading="eager"
              decoding="async"
            />
          </div>
        </Reveal>
      </div>
    </section>
  )
}
