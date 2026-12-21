import React from 'react'
import { useTranslation } from 'react-i18next'
import { motion } from 'motion/react'
import { ArrowUpRight, ArrowsLeftRight } from '@phosphor-icons/react'

const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const

export function CampusSphereSection() {
  const { t } = useTranslation('landing')

  return (
    <section className="sphera-stage-dark py-20 md:py-24 border-t border-white/[0.07] relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[680px] h-[300px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,152,0,0.12)_0%,rgba(34,197,94,0.06)_50%,transparent_75%)] blur-3xl"
      />

      <div className="container mx-auto max-w-6xl px-4 sm:px-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.35 }}
          transition={{ duration: 0.6, ease: EDITORIAL_EASE }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center"
        >
          {/* Left: Clean Editorial Copy */}
          <div className="lg:col-span-7 space-y-5">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-cs-orange">
              {t('campusSphere.badge')}
            </p>

            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-white leading-[1.08]">
              {t('campusSphere.title')}
            </h2>

            <p className="text-sm sm:text-base text-sphera-text-muted leading-relaxed max-w-xl">
              {t('campusSphere.description')}
            </p>

            <div className="pt-1">
              <a
                href="https://campussphere.app/cs"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-white text-[#090b0d] font-bold text-sm px-6 py-3.5 hover:bg-cs-orange hover:text-white transition-colors duration-200 group shadow-[0_14px_34px_-12px_rgba(255,152,0,0.35)]"
              >
                <span>{t('campusSphere.cta')}</span>
                <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </a>
            </div>
          </div>

          {/* Right: Visual Connected SSO Bridge (Sphera <-> CampusSphere) */}
          <div className="lg:col-span-5 flex items-center justify-center">
            <div className="relative flex flex-wrap items-center justify-center gap-4 sm:gap-6">
              {/* Sphera Emblem */}
              <motion.div
                whileHover={{ y: -4, rotate: -3 }}
                transition={{ type: 'spring', stiffness: 280, damping: 20 }}
                className="flex flex-col items-center gap-2.5"
              >
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-[#101913] border border-sphera-green/40 flex items-center justify-center shadow-[0_20px_50px_-14px_rgba(34,197,94,0.4)]">
                  <img src="/sphera_logo.svg" alt="Sphera" className="w-11 h-11 object-contain" />
                </div>
                <span className="font-mono text-[11px] text-sphera-green">Sphera</span>
              </motion.div>

              {/* Animated SSO Sync Connector */}
              <div className="flex flex-col items-center gap-1.5 -mt-5">
                <div className="w-10 h-10 rounded-full border border-white/[0.14] bg-white/[0.04] flex items-center justify-center text-white">
                  <ArrowsLeftRight className="w-4 h-4 text-sphera-green" weight="bold" />
                </div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-sphera-text-muted">
                  SSO · 1 clic
                </span>
              </div>

              {/* CampusSphere Emblem */}
              <motion.div
                whileHover={{ y: -4, rotate: 3 }}
                transition={{ type: 'spring', stiffness: 280, damping: 20 }}
                className="flex flex-col items-center gap-2.5"
              >
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-[#19140e] border border-cs-orange/45 flex items-center justify-center shadow-[0_20px_50px_-14px_rgba(255,152,0,0.4)]">
                  <img src="/CS.svg" alt="CampusSphere" className="w-12 h-12 object-contain" />
                </div>
                <span className="font-mono text-[11px] text-cs-orange">CampusSphere</span>
              </motion.div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
