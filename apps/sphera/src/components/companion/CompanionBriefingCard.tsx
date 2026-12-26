import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  CalendarCheck,
  Exam,
  Sparkle,
  Spinner as Loader2,
  Target,
  X,
} from '@phosphor-icons/react'
import {
  acceptCompanionInitiative,
  dismissCompanionInitiative,
  type CompanionBriefingData,
  type CompanionInitiativeItem,
} from '../../services/spheraApi'
import {
  invalidateSpheraBriefing,
  invalidateSpheraPlanner,
  invalidateSpheraSessions,
} from '../../hooks/useSpheraQueries'
import { queryClient } from '../../lib/queryClient'
import { spheraKeys } from '../../hooks/useSpheraQueries'

interface CompanionBriefingCardProps {
  briefing: CompanionBriefingData | null | undefined
  onError?: (message: string) => void
}

function getKindMeta(initiative: CompanionInitiativeItem) {
  switch (initiative.kind) {
    case 'prep_tool_ready':
      return {
        icon: Sparkle,
        iconBg: 'bg-sphera-green/20 border-sphera-green/45 text-sphera-green',
        cardBorder: 'border-sphera-green/45 from-sphera-green/[0.12] via-sphera-surface-2/90 to-sphera-surface-2/75',
        badgeText: 'text-sphera-green',
        eyebrow: 'Prêt par Sphera · 0s d’attente',
      }
    case 'prep_tool_prompt':
      return {
        icon: Sparkle,
        iconBg: 'bg-violet-500/15 border-violet-400/35 text-violet-300',
        cardBorder: 'border-violet-400/35 from-violet-500/[0.08] via-sphera-surface-2/90 to-sphera-surface-2/75',
        badgeText: 'text-violet-300',
        eyebrow: 'Prêt en 1 clic',
      }
    case 'radar_hotspot':
      return {
        icon: Target,
        iconBg: 'bg-orange-500/15 border-orange-400/35 text-orange-400',
        cardBorder: 'border-orange-400/35 from-orange-500/[0.08] via-sphera-surface-2/90 to-sphera-surface-2/75',
        badgeText: 'text-orange-400',
        eyebrow: 'Radar d’Examen',
      }
    case 'cross_annale':
      return {
        icon: Exam,
        iconBg: 'bg-amber-500/15 border-amber-400/35 text-amber-300',
        cardBorder: 'border-amber-400/35 from-amber-500/[0.08] via-sphera-surface-2/90 to-sphera-surface-2/75',
        badgeText: 'text-amber-300',
        eyebrow: 'Croisement Cours ↔ Annale',
      }
    default:
      return {
        icon: CalendarCheck,
        iconBg: 'bg-sphera-green/15 border-sphera-green/30 text-sphera-green',
        cardBorder: 'border-sphera-green/30 from-sphera-green/[0.08] via-sphera-surface-2/85 to-sphera-surface-2/70',
        badgeText: 'text-sphera-green',
        eyebrow: null,
      }
  }
}

export function CompanionBriefingCard({ briefing, onError }: CompanionBriefingCardProps) {
  const navigate = useNavigate()
  const [isAccepting, setIsAccepting] = useState(false)
  const [isDismissing, setIsDismissing] = useState(false)

  const initiative = briefing?.initiative
  if (!initiative) return null

  const meta = getKindMeta(initiative)
  const Icon = meta.icon

  const handleAccept = async () => {
    if (isAccepting || isDismissing) return
    setIsAccepting(true)
    try {
      const res = await acceptCompanionInitiative(initiative.id)
      const targetUrl = res?.data?.targetUrl || initiative.targetUrl
      invalidateSpheraBriefing()
      if (initiative.requiresGeneration) {
        invalidateSpheraSessions()
        invalidateSpheraPlanner()
        window.dispatchEvent(new CustomEvent('sphera:quota-updated'))
      }
      if (targetUrl) {
        navigate(targetUrl)
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "Impossible d'exécuter cette action pour le moment."
      onError?.(msg)
    } finally {
      setIsAccepting(false)
    }
  }

  const handleDismiss = async () => {
    if (isAccepting || isDismissing) return
    setIsDismissing(true)
    try {
      const res = await dismissCompanionInitiative(initiative.id)
      if (res?.data) {
        queryClient.setQueryData(spheraKeys.companionBriefing(), res.data)
      } else {
        invalidateSpheraBriefing()
      }
    } catch {
      invalidateSpheraBriefing()
    } finally {
      setIsDismissing(false)
    }
  }

  return (
    <div
      className={`mb-4 rounded-2xl border bg-gradient-to-r px-3.5 py-2.5 flex items-center justify-between gap-2.5 animate-in fade-in duration-200 ${meta.cardBorder}`}
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <div
          className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${meta.iconBg}`}
        >
          <Icon weight="duotone" className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <p className={`text-[11px] font-semibold leading-tight truncate ${meta.badgeText}`}>
              {initiative.title}
            </p>
            {meta.eyebrow && (
              <span className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-black/25 text-[9px] font-medium text-white/80 shrink-0">
                {meta.eyebrow}
              </span>
            )}
          </div>
          <p className="text-xs text-white/90 truncate mt-0.5" title={initiative.message}>
            {isAccepting && initiative.requiresGeneration
              ? 'Sphera prépare ton outil en direct…'
              : initiative.message}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => void handleAccept()}
          disabled={isAccepting || isDismissing}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sphera-green hover:bg-green-400 text-black text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
        >
          {isAccepting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <>
              <span>{initiative.ctaLabel}</span>
              <ArrowRight weight="bold" className="w-3 h-3" />
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => void handleDismiss()}
          disabled={isAccepting || isDismissing}
          className="p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
          title="Plus tard (ne plus proposer pendant 72h)"
          aria-label="Plus tard"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  )
}
