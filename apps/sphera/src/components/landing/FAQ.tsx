import React from 'react'
import { useTranslation } from 'react-i18next'
import * as Accordion from '@radix-ui/react-accordion'
import { motion } from 'motion/react'
import { Plus } from '@phosphor-icons/react'

const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const

export function FAQ() {
  const { t } = useTranslation('landing')

  const faqs = [
    { question: t('faq.q1'), answer: t('faq.a1') },
    { question: t('faq.q2'), answer: t('faq.a2') },
    { question: t('faq.q3'), answer: t('faq.a3') },
    { question: t('faq.q4'), answer: t('faq.a4') },
    { question: t('faq.q5'), answer: t('faq.a5') },
    { question: t('faq.q6'), answer: t('faq.a6') },
    { question: t('faq.q7'), answer: t('faq.a7') },
    { question: t('faq.q8'), answer: t('faq.a8') },
    { question: t('faq.q9'), answer: t('faq.a9') },
  ]

  return (
    <section className="sphera-stage-paper py-24 md:py-32 relative" id="faq">
      <div className="container mx-auto px-4 sm:px-6 max-w-6xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-start">
          {/* Left Sticky Editorial Header */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.6, ease: EDITORIAL_EASE }}
            className="lg:col-span-4 lg:sticky lg:top-24"
          >
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700 mb-3">
              {t('faq.eyebrow')}
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] sphera-ink mb-4 leading-[1.08]">
              {t('faq.title')}
            </h2>
            <p className="text-sm sm:text-base sphera-ink-muted leading-relaxed mb-6">
              {t('faq.subtitle')}
            </p>
            <p className="text-xs sphera-ink-muted">
              {t('faq.contactPrompt')}{' '}
              <a
                href="mailto:support@campussphere.app"
                className="text-emerald-700 font-semibold hover:underline"
              >
                support@campussphere.app
              </a>
            </p>
          </motion.div>

          {/* Right: Clean Hairline Editorial Accordion (zero heavy boxes) */}
          <div className="lg:col-span-8">
            <Accordion.Root
              type="single"
              collapsible
              className="divide-y divide-black/[0.11] border-y border-black/[0.11]"
            >
              {faqs.map((faq, index) => (
                <Accordion.Item key={index} value={`item-${index}`} className="group">
                  <Accordion.Header className="flex">
                    <Accordion.Trigger className="flex flex-1 items-center justify-between gap-4 py-6 text-left cursor-pointer">
                      <div className="flex items-baseline gap-4 min-w-0">
                        <span className="font-mono text-[11px] font-semibold text-emerald-700/80 shrink-0">
                          0{index + 1}
                        </span>
                        <span className="font-display font-bold text-base sm:text-lg sphera-ink group-hover:text-emerald-800 transition-colors leading-snug">
                          {faq.question}
                        </span>
                      </div>
                      <span className="w-8 h-8 rounded-full border border-black/[0.12] bg-white/70 flex items-center justify-center shrink-0 transition-all duration-300 group-data-[state=open]:bg-[#111513] group-data-[state=open]:border-[#111513]">
                        <Plus
                          className="w-4 h-4 text-[#121513] transition-transform duration-300 ease-out group-data-[state=open]:rotate-45 group-data-[state=open]:text-sphera-green"
                          weight="bold"
                          aria-hidden
                        />
                      </span>
                    </Accordion.Trigger>
                  </Accordion.Header>
                  <Accordion.Content className="overflow-hidden sphera-ink-muted text-sm sm:text-[15px] leading-relaxed data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
                    <div className="pb-6 pl-0 sm:pl-9 pr-1 sm:pr-4">{faq.answer}</div>
                  </Accordion.Content>
                </Accordion.Item>
              ))}
            </Accordion.Root>
          </div>
        </div>
      </div>
    </section>
  )
}
