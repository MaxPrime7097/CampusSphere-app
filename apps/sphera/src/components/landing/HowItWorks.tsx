import React from 'react'
import { useTranslation } from 'react-i18next'
import {
  BookOpenText,
  Brain,
  Camera,
  FilePdf,
  FileText,
  Headphones,
  NotePencil,
  SlidersHorizontal,
  UploadSimple,
} from '@phosphor-icons/react'
import { Reveal } from '../public/SpheraMotion'

export function HowItWorks() {
  const { t } = useTranslation('landing')

  const inputs = [
    { icon: FilePdf, label: t('howItWorks.flow.input1') },
    { icon: Camera, label: t('howItWorks.flow.input2') },
    { icon: NotePencil, label: t('howItWorks.flow.input3') },
  ]

  const outputs = [
    { icon: FileText, label: t('howItWorks.flow.output1') },
    { icon: Brain, label: t('howItWorks.flow.output2') },
    { icon: Headphones, label: t('howItWorks.flow.output3') },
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
    <section className="py-20 md:py-28 border-t border-white/[0.06] bg-[#0b0d0f] relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[720px] h-[360px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(34,197,94,0.1)_0%,transparent_70%)] blur-3xl"
      />

      <div className="container mx-auto max-w-6xl px-4 sm:px-6 relative z-10">
        <Reveal className="max-w-2xl mx-auto text-center mb-14 md:mb-16">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-sphera-green mb-3">
            {t('howItWorks.eyebrow')}
          </p>
          <h2 className="font-display text-3xl sm:text-4xl md:text-[42px] font-bold tracking-[-0.025em] text-white mb-4 leading-[1.08]">
            {t('howItWorks.title')}
          </h2>
          <p className="text-sphera-text-muted text-base md:text-lg leading-relaxed">
            {t('howItWorks.subtitle')}
          </p>
        </Reveal>

        {/* ── 21st.dev Animated Beam Flow Diagram ── */}
        <Reveal delay={80} className="mb-14 md:mb-16">
          <div className="relative rounded-3xl border border-white/[0.07] bg-[#0f1215]/90 px-5 py-8 sm:px-8 sm:py-10 md:px-12 md:py-12 overflow-hidden">
            {/* Subtle dot pattern inside stage */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-45"
              style={{
                backgroundImage: 'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)',
                backgroundSize: '20px 20px',
              }}
            />

            {/* Desktop SVG Animated Beams */}
            <svg
              aria-hidden="true"
              viewBox="0 0 900 260"
              preserveAspectRatio="none"
              className="hidden md:block pointer-events-none absolute inset-0 w-full h-full"
            >
              <defs>
                <linearGradient id="spheraBeamGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="rgba(34,197,94,0)" />
                  <stop offset="50%" stopColor="rgba(134,239,172,0.95)" />
                  <stop offset="100%" stopColor="rgba(34,197,94,0)" />
                </linearGradient>
              </defs>

              {/* Static subtle guide paths */}
              <g fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1.5">
                <path d="M 225 56 C 325 56, 345 130, 415 130" />
                <path d="M 225 130 L 415 130" />
                <path d="M 225 204 C 325 204, 345 130, 415 130" />
                <path d="M 485 130 C 555 130, 575 56, 675 56" />
                <path d="M 485 130 L 675 130" />
                <path d="M 485 130 C 555 130, 575 204, 675 204" />
              </g>

              {/* Animated emerald pulses flowing input -> hub -> output */}
              <g fill="none" stroke="url(#spheraBeamGrad)" strokeWidth="2.2" strokeLinecap="round">
                <path
                  d="M 225 56 C 325 56, 345 130, 415 130"
                  className="sphera-beam-pulse"
                  style={{ animationDelay: '0s' }}
                />
                <path
                  d="M 225 130 L 415 130"
                  className="sphera-beam-pulse"
                  style={{ animationDelay: '0.8s' }}
                />
                <path
                  d="M 225 204 C 325 204, 345 130, 415 130"
                  className="sphera-beam-pulse"
                  style={{ animationDelay: '1.6s' }}
                />
                <path
                  d="M 485 130 C 555 130, 575 56, 675 56"
                  className="sphera-beam-pulse"
                  style={{ animationDelay: '0.55s' }}
                />
                <path
                  d="M 485 130 L 675 130"
                  className="sphera-beam-pulse"
                  style={{ animationDelay: '1.35s' }}
                />
                <path
                  d="M 485 130 C 555 130, 575 204, 675 204"
                  className="sphera-beam-pulse"
                  style={{ animationDelay: '2.15s' }}
                />
              </g>
            </svg>

            <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 items-center gap-6 md:gap-4">
              {/* Left Inputs */}
              <div className="md:col-span-4 flex flex-col gap-3">
                {inputs.map((item, idx) => {
                  const Icon = item.icon
                  return (
                    <div
                      key={idx}
                      className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-[#13171b]/95 px-4 py-3 shadow-[0_10px_28px_-14px_rgba(0,0,0,0.8)]"
                    >
                      <div className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/[0.08] text-sphera-text flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4 text-sphera-green" weight="duotone" />
                      </div>
                      <span className="text-xs sm:text-sm font-medium text-white truncate">
                        {item.label}
                      </span>
                    </div>
                  )
                })}
              </div>

              {/* Center Sphera AI Hub */}
              <div className="md:col-span-4 flex flex-col items-center justify-center py-2">
                <div className="relative flex items-center justify-center">
                  <span
                    aria-hidden="true"
                    className="sphera-sonar-ring absolute w-24 h-24 rounded-full border border-sphera-green/35"
                  />
                  <span
                    aria-hidden="true"
                    className="sphera-sonar-ring absolute w-24 h-24 rounded-full border border-sphera-green/25"
                    style={{ animationDelay: '2.2s' }}
                  />
                  <div className="relative z-10 w-20 h-20 rounded-2xl border border-sphera-green/50 bg-[#101813] shadow-[0_0_48px_-8px_rgba(34,197,94,0.55)] flex items-center justify-center">
                    <img
                      src="/sphera_logo.svg"
                      alt="Sphera IA"
                      className="w-11 h-11 object-contain"
                    />
                  </div>
                </div>
                <p className="mt-4 font-display text-sm font-bold text-white tracking-tight">
                  {t('howItWorks.flow.coreTitle')}
                </p>
                <p className="font-mono text-[11px] text-sphera-green/90">
                  {t('howItWorks.flow.coreSub')}
                </p>
              </div>

              {/* Right Outputs */}
              <div className="md:col-span-4 flex flex-col gap-3">
                {outputs.map((item, idx) => {
                  const Icon = item.icon
                  return (
                    <div
                      key={idx}
                      className="flex items-center gap-3 rounded-2xl border border-sphera-green/25 bg-[#111914]/95 px-4 py-3 shadow-[0_10px_28px_-14px_rgba(34,197,94,0.22)]"
                    >
                      <div className="w-9 h-9 rounded-xl bg-sphera-green/12 border border-sphera-green/30 text-sphera-green flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" weight="duotone" />
                      </div>
                      <span className="text-xs sm:text-sm font-semibold text-white truncate">
                        {item.label}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </Reveal>

        {/* ── Clean Hairline 3-Step Strip (no repetitive card boxes) ── */}
        <div className="grid grid-cols-1 md:grid-cols-3 border-t border-white/[0.08]">
          {steps.map((step, idx) => {
            const Icon = step.icon
            return (
              <Reveal
                key={step.index}
                delay={idx * 80}
                className={`pt-7 pb-2 md:py-8 ${
                  idx > 0 ? 'md:border-l border-white/[0.08] md:pl-8' : ''
                } ${idx < 2 ? 'md:pr-8' : ''}`}
              >
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div className="inline-flex items-center gap-2.5">
                    <span className="font-mono text-xs font-semibold text-sphera-green">
                      {step.index}
                    </span>
                    <span className="w-4 h-px bg-sphera-green/40" />
                    <Icon className="w-4 h-4 text-sphera-green" />
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-sphera-text-muted">
                    {step.meta}
                  </span>
                </div>
                <h3 className="font-display text-lg sm:text-xl font-bold text-white mb-2">
                  {step.title}
                </h3>
                <p className="text-sm text-sphera-text-muted leading-relaxed">{step.desc}</p>
              </Reveal>
            )
          })}
        </div>
      </div>
    </section>
  )
}
