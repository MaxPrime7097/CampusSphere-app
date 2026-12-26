import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Archive,
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  ArrowsClockwise,
  BookOpen,
  CalendarBlank,
  Cards,
  ChatCircle,
  CheckCircle,
  DotsThreeVertical,
  Exam,
  Fire,
  GitFork,
  NotePencil,
  PencilSimple,
  Plus,
  Question,
  Sparkle,
  Spinner as Loader2,
  Target,
  Waveform,
  X,
} from '@phosphor-icons/react'
import {
  archivePlannerSubject,
  crossAnnaleWithSubject,
  getSubjectWorkspace,
  rebalancePlannerPlan,
  refreshSubjectInsights,
  updatePlannerSubject,
  type SubjectWorkspaceData,
} from '../services/spheraApi'
import { invalidateSpheraPlanner, invalidateSpheraSessions } from '../hooks/useSpheraQueries'
import { encodeHashId, parseSlugId } from '../lib/hashids'
import { SubjectEmbeddedChat } from '../components/subjects/SubjectEmbeddedChat'

type WorkspaceTab = 'courses' | 'annales' | 'radar' | 'tools' | 'chat'

const SUBJECT_COLORS = [
  '#22c55e',
  '#06b6d4',
  '#8b5cf6',
  '#f59e0b',
  '#f43f5e',
  '#3b82f6',
  '#ec4899',
  '#14b8a6',
]

function parseTabParam(raw: string | null): WorkspaceTab {
  if (raw === 'annales' || raw === 'radar' || raw === 'tools' || raw === 'chat') return raw
  return 'courses'
}

function getToolMeta(toolType: string) {
  switch (toolType) {
    case 'fiche':
      return { label: 'Fiche', icon: BookOpen, color: 'text-sphera-green' }
    case 'quiz':
      return { label: 'Quiz', icon: Question, color: 'text-rose-400' }
    case 'flashcards':
      return { label: 'Flashcards', icon: Cards, color: 'text-violet-400' }
    case 'mindmap':
      return { label: 'Mindmap', icon: GitFork, color: 'text-cyan-400' }
    case 'audio':
      return { label: 'Podcast', icon: Waveform, color: 'text-amber-400' }
    case 'note':
      return { label: 'Note', icon: NotePencil, color: 'text-sky-400' }
    default:
      return { label: toolType, icon: BookOpen, color: 'text-sphera-text-muted' }
  }
}

export default function SubjectDetailPage() {
  const { id: rawId } = useParams<{ id: string }>()
  const parsedId = parseSlugId(rawId)
  const id = parsedId ? (encodeHashId(parsedId) || String(parsedId)) : rawId
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  // Canonicalize legacy numeric URLs (/subjects/1) immediately to Hashids (/subjects/<hash>)
  useLayoutEffect(() => {
    if (rawId && /^\d+$/.test(rawId)) {
      const hash = encodeHashId(Number(rawId))
      if (hash && typeof window !== 'undefined' && window.history.replaceState) {
        const canonicalBase = `/subjects/${hash}`
        if (window.location.pathname !== canonicalBase) {
          window.history.replaceState(null, '', canonicalBase + window.location.search)
        }
      }
    }
  }, [rawId])

  const activeTab = parseTabParam(searchParams.get('tab'))

  const [workspace, setWorkspace] = useState<SubjectWorkspaceData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)

  const [menuOpen, setMenuOpen] = useState(false)
  const [isRefreshingInsights, setIsRefreshingInsights] = useState(false)
  const [isArchiving, setIsArchiving] = useState(false)
  const [crossingAnnaleId, setCrossingAnnaleId] = useState<number | null>(null)
  const [isRebalancing, setIsRebalancing] = useState(false)
  const [toolFilter, setToolFilter] = useState<string>('all')

  // Edit Matière / Exam date modal
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [editName, setEditName] = useState('')
  const [editExamDate, setEditExamDate] = useState('')
  const [editColor, setEditColor] = useState(SUBJECT_COLORS[0])
  const [editWeight, setEditWeight] = useState(3)
  const [isSavingEdit, setIsSavingEdit] = useState(false)

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type })
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev))
    }, 4000)
  }, [])

  const fetchWorkspace = useCallback(
    async (silent = false) => {
      if (!id) return
      if (!silent) setIsLoading(true)
      setLoadError(null)
      try {
        const res = await getSubjectWorkspace(id)
        setWorkspace(res.data)
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Impossible de charger cette matière.'
        setLoadError(msg)
      } finally {
        if (!silent) setIsLoading(false)
      }
    },
    [id],
  )

  useEffect(() => {
    void fetchWorkspace(false)
  }, [fetchWorkspace])

  const setTab = (tab: WorkspaceTab) => {
    const next = new URLSearchParams(searchParams)
    if (tab === 'courses') next.delete('tab')
    else next.set('tab', tab)
    setSearchParams(next, { replace: true })
  }

  const openEditModal = () => {
    if (!workspace) return
    setMenuOpen(false)
    setEditName(workspace.subject.name)
    setEditExamDate(workspace.subject.examDate || '')
    setEditColor(workspace.subject.color || SUBJECT_COLORS[0])
    setEditWeight(workspace.subject.weight || 3)
    setIsEditOpen(true)
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!workspace || !editName.trim() || isSavingEdit) return
    setIsSavingEdit(true)
    try {
      await updatePlannerSubject(workspace.subject.id, {
        name: editName.trim(),
        examDate: editExamDate.trim() ? editExamDate.trim() : null,
        color: editColor,
        weight: editWeight,
      })
      invalidateSpheraPlanner()
      setIsEditOpen(false)
      showToast('Matière mise à jour.', 'success')
      await fetchWorkspace(true)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de la mise à jour.'
      showToast(msg, 'error')
    } finally {
      setIsSavingEdit(false)
    }
  }

  const handleRefreshInsights = async () => {
    if (!workspace || isRefreshingInsights) return
    setMenuOpen(false)
    setIsRefreshingInsights(true)
    try {
      await refreshSubjectInsights(workspace.subject.id)
      invalidateSpheraPlanner()
      await fetchWorkspace(true)
      showToast('Insights et score actualisés.', 'success')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Impossible d'actualiser les insights."
      showToast(msg, 'error')
    } finally {
      setIsRefreshingInsights(false)
    }
  }

  const handleToggleArchive = async () => {
    if (!workspace || isArchiving) return
    setMenuOpen(false)
    setIsArchiving(true)
    try {
      const nextStatus = workspace.subject.status === 'archive' ? 'actif' : 'archive'
      await archivePlannerSubject(workspace.subject.id, nextStatus)
      invalidateSpheraPlanner()
      await fetchWorkspace(true)
      showToast(
        nextStatus === 'archive'
          ? 'Matière archivée (consultable en lecture seule).'
          : 'Matière réactivée !',
        'success',
      )
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Impossible de modifier l'état de la matière."
      showToast(msg, 'error')
    } finally {
      setIsArchiving(false)
    }
  }

  const handleCrossAnnale = async (annaleId: number) => {
    if (!workspace || crossingAnnaleId !== null) return
    setCrossingAnnaleId(annaleId)
    try {
      const res = await crossAnnaleWithSubject(annaleId, { subjectId: workspace.subject.id })
      invalidateSpheraSessions()
      invalidateSpheraPlanner()
      await fetchWorkspace(true)
      const count = res?.data?.crossedCourseCount
      showToast(
        count
          ? `Annale croisée avec ${count} cours — Radar d'Examen mis à jour !`
          : "Annale croisée avec tes cours — Radar d'Examen mis à jour !",
        'success',
      )
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Impossible de croiser cette annale."
      showToast(msg, 'error')
    } finally {
      setCrossingAnnaleId(null)
    }
  }

  const handleCoachAction = async () => {
    if (!workspace?.insights) return
    const rec = workspace.insights.recommendedAction
    switch (rec.kind) {
      case 'add_first_course': {
        const subjectHash = encodeHashId(workspace.subject.id) || workspace.subject.id
        navigate(`/create?subject=${subjectHash}`)
        break
      }
      case 'cross_annale':
        if (rec.targetAnnaleId) {
          await handleCrossAnnale(rec.targetAnnaleId)
        }
        break
      case 'review_radar_hotspot':
      case 'create_recall_tool':
        if (rec.targetSessionId) {
          const hash = encodeHashId(rec.targetSessionId) || rec.targetSessionId
          navigate(`/sessions/${hash}${rec.suggestedTool ? `?tool=${rec.suggestedTool}` : ''}`)
        } else {
          setTab('chat')
        }
        break
      case 'rebalance_new_course':
        if (isRebalancing) return
        setIsRebalancing(true)
        try {
          await rebalancePlannerPlan()
          invalidateSpheraPlanner()
          await fetchWorkspace(true)
          showToast('Planning rééquilibré avec ton nouveau cours !', 'success')
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Impossible de mettre à jour le planning.'
          showToast(msg, 'error')
        } finally {
          setIsRebalancing(false)
        }
        break
      case 'maintain_mastery':
        setTab('chat')
        break
    }
  }

  const filteredTools = useMemo(() => {
    const tools = workspace?.allTools ?? []
    if (toolFilter === 'all') return tools
    return tools.filter((t) => t.toolType === toolFilter)
  }, [workspace?.allTools, toolFilter])

  if (isLoading && !workspace) {
    return (
      <div className="min-h-full w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-5">
        <div className="h-6 w-32 rounded-lg bg-sphera-surface-2 animate-pulse" />
        <div className="h-44 rounded-2xl border border-sphera-border bg-sphera-surface-2/70 animate-pulse" />
        <div className="h-24 rounded-2xl border border-sphera-border bg-sphera-surface-2/50 animate-pulse" />
      </div>
    )
  }

  if (loadError || !workspace) {
    return (
      <div className="min-h-full w-full max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-base font-bold text-white">{loadError || 'Matière introuvable.'}</p>
        <Link
          to="/subjects"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sphera-surface border border-sphera-border text-xs font-semibold text-white hover:border-sphera-green/50"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Retour à Mes Matières</span>
        </Link>
      </div>
    )
  }

  const { subject, insights, courses, annales, allTools, nextTask, chatThreads } = workspace
  const isArchived = subject.status === 'archive'
  const readinessScore = insights?.readinessScore ?? 0
  const readinessLabel =
    insights?.readinessLabel ||
    (subject.examDate ? 'Préparation examen' : 'Maîtrise des cours ajoutés')
  const examRadar = insights?.examRadar ?? []
  const recommendedAction = insights?.recommendedAction

  const examBadge = (() => {
    if (!subject.examDate || typeof subject.daysUntilExam !== 'number') {
      return { text: 'En cours · Rythme continu', urgent: false, missingDate: true }
    }
    if (subject.daysUntilExam < 0) {
      return { text: `Examen passé (${subject.examDate})`, urgent: false, missingDate: false }
    }
    if (subject.daysUntilExam === 0) {
      return { text: `Examen aujourd'hui · ${subject.examDate}`, urgent: true, missingDate: false }
    }
    if (subject.daysUntilExam === 1) {
      return { text: `Examen demain · ${subject.examDate}`, urgent: true, missingDate: false }
    }
    return {
      text: `J-${subject.daysUntilExam} · Examen le ${subject.examDate}`,
      urgent: subject.daysUntilExam <= 10,
      missingDate: false,
    }
  })()

  return (
    <div className="min-h-full w-full max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-5">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-20 md:bottom-6 right-4 z-50 px-4 py-2.5 rounded-xl border text-xs font-semibold shadow-2xl animate-in fade-in slide-in-from-bottom-2 duration-150 ${
            toast.type === 'error'
              ? 'bg-red-950/95 border-red-500/40 text-red-200'
              : 'bg-sphera-surface-2/95 border-sphera-green/45 text-white'
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* Top Navigation & Overflow Menu */}
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/subjects"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-sphera-text-muted hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Mes Matières</span>
        </Link>

        <div className="flex items-center gap-2 relative">
          {nextTask && !isArchived && (
            <Link
              to="/plan"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sphera-surface border border-sphera-border text-[11px] text-sphera-text-muted hover:text-white hover:border-sphera-green/40 transition-colors"
            >
              <CalendarBlank className="w-3.5 h-3.5 text-sphera-green" />
              <span className="truncate max-w-[200px]">Prochaine séance : {nextTask.label}</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="p-2 rounded-xl bg-sphera-surface border border-sphera-border text-sphera-text-muted hover:text-white hover:border-sphera-green/40 transition-colors cursor-pointer"
            aria-label="Options de la matière"
          >
            <DotsThreeVertical className="w-4 h-4" />
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 top-full mt-1.5 w-56 rounded-2xl border border-sphera-border bg-sphera-surface-2 shadow-2xl p-1.5 z-40 space-y-0.5 animate-in fade-in duration-150">
                <button
                  type="button"
                  onClick={openEditModal}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-white hover:bg-sphera-surface transition-colors text-left cursor-pointer"
                >
                  <PencilSimple className="w-3.5 h-3.5 text-sphera-green" />
                  <span>Modifier / date d&apos;examen</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleRefreshInsights()}
                  disabled={isRefreshingInsights}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-white hover:bg-sphera-surface transition-colors text-left cursor-pointer disabled:opacity-50"
                >
                  <ArrowsClockwise
                    className={`w-3.5 h-3.5 text-cyan-400 ${isRefreshingInsights ? 'animate-spin' : ''}`}
                  />
                  <span>Actualiser les insights</span>
                </button>
                <div className="my-1 border-t border-sphera-border/60" />
                <button
                  type="button"
                  onClick={() => void handleToggleArchive()}
                  disabled={isArchiving}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-amber-300 hover:bg-amber-500/10 transition-colors text-left cursor-pointer disabled:opacity-50"
                >
                  {isArchived ? (
                    <>
                      <ArrowCounterClockwise className="w-3.5 h-3.5" />
                      <span>Réactiver cette matière</span>
                    </>
                  ) : (
                    <>
                      <Archive className="w-3.5 h-3.5" />
                      <span>Archiver cette matière</span>
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Archived Read-Only Notice */}
      {isArchived && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Archive className="w-4 h-4 text-amber-300 shrink-0" />
            <p className="text-xs text-amber-100">
              Cette matière est archivée (lecture seule) — tes cours et annales sont conservés, mais
              Sphera n&apos;y envoie plus de rappels.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleToggleArchive()}
            disabled={isArchiving}
            className="px-3 py-1.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-200 text-xs font-semibold shrink-0 cursor-pointer"
          >
            Réactiver
          </button>
        </div>
      )}

      {/* ─── Zone 1: Subject 360° Header Card ─── */}
      <div className="rounded-2xl border border-sphera-border bg-sphera-surface-2/85 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3.5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2.5">
              <span
                className="w-3.5 h-3.5 rounded-full shrink-0"
                style={{ backgroundColor: subject.color || '#22c55e' }}
              />
              <h1 className="font-display text-xl sm:text-2xl font-bold text-white truncate">
                {subject.name}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={examBadge.urgent ? 'text-orange-400 font-semibold' : 'text-sphera-text-muted'}>
                {examBadge.text}
              </span>
              {examBadge.missingDate && !isArchived && (
                <button
                  type="button"
                  onClick={openEditModal}
                  className="text-[11px] font-semibold text-sphera-green hover:underline cursor-pointer"
                >
                  + Fixer la date d&apos;examen
                </button>
              )}
            </div>
          </div>

          {!isArchived && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setTab('chat')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === 'chat'
                    ? 'bg-sphera-green/20 border border-sphera-green/50 text-sphera-green'
                    : 'bg-sphera-green hover:bg-green-400 text-black'
                }`}
              >
                <Sparkle weight="fill" className="w-3.5 h-3.5" />
                <span>Chat de la matière</span>
              </button>
              <Link
                to={`/create?subject=${encodeHashId(subject.id) || subject.id}`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sphera-surface hover:bg-sphera-surface-2 border border-sphera-border text-white text-xs font-semibold transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-sphera-green" />
                <span>Cours</span>
              </Link>
              <Link
                to={`/create?mode=annale&subject=${encodeHashId(subject.id) || subject.id}`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sphera-surface hover:bg-sphera-surface-2 border border-sphera-border text-white text-xs font-semibold transition-colors"
              >
                <Exam className="w-3.5 h-3.5 text-orange-400" />
                <span>Annale</span>
              </Link>
            </div>
          )}
        </div>

        {/* Readiness / Mastery Gauge (honest 0% when empty) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-sphera-text-muted">{readinessLabel}</span>
            <span className="font-semibold text-white">
              {readinessScore} % · {courses.length} cours · {annales.length} annale
              {annales.length > 1 ? 's' : ''}
            </span>
          </div>
          <div className="h-2 rounded-full bg-sphera-surface overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${readinessScore <= 0 ? 0 : Math.max(4, Math.min(100, readinessScore))}%`,
                backgroundColor: subject.color || '#22c55e',
              }}
            />
          </div>
        </div>
      </div>

      {/* ─── Zone 2: Single Priority Coach Sphera Card (Hidden when archived or on Chat tab) ─── */}
      {!isArchived && recommendedAction && activeTab !== 'chat' && (
        <div className="rounded-2xl border border-sphera-green/30 bg-gradient-to-r from-sphera-green/[0.07] via-sphera-surface-2/85 to-sphera-surface-2/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-sphera-green flex items-center gap-1.5">
              <Sparkle weight="fill" className="w-3 h-3" />
              <span>Coach Sphera</span>
            </p>
            <p className="text-sm font-semibold text-white">{recommendedAction.title}</p>
            <p className="text-xs text-sphera-text-muted leading-relaxed">
              {recommendedAction.description}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleCoachAction()}
            disabled={crossingAnnaleId !== null || isRebalancing}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-sphera-green hover:bg-green-400 text-black text-xs font-semibold shrink-0 transition-colors cursor-pointer disabled:opacity-60"
          >
            {crossingAnnaleId !== null || isRebalancing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ArrowRight weight="bold" className="w-3.5 h-3.5" />
            )}
            <span>{recommendedAction.ctaLabel}</span>
          </button>
        </div>
      )}

      {/* ─── Zone 3: Full-Width 5-Tab Bar ─── */}
      <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-sphera-surface-2 border border-sphera-border w-full">
        {(
          [
            { id: 'courses' as const, label: 'Cours', count: courses.length },
            { id: 'annales' as const, label: 'Annales', count: annales.length },
            { id: 'radar' as const, label: 'Radar', count: examRadar.length },
            { id: 'tools' as const, label: 'Outils', count: allTools.length },
            { id: 'chat' as const, label: 'Chat', count: chatThreads.length },
          ]
        ).map((t) => {
          const active = activeTab === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`w-full px-1.5 sm:px-3 py-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                active
                  ? 'bg-sphera-green text-black shadow-sm'
                  : 'text-sphera-text-muted hover:text-white'
              }`}
            >
              <span className="truncate">{t.label}</span>
              {t.count > 0 && (
                <span
                  className={`hidden xs:inline text-[10px] px-1.5 py-0.2 rounded-full ${
                    active ? 'bg-black/15 text-black' : 'bg-sphera-surface text-sphera-text-muted'
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* ─── Tab Content Panels ─── */}
      {activeTab === 'courses' && (
        <div className="space-y-3">
          {courses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-sphera-border bg-sphera-surface-2/40 p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-white">Aucun cours dans {subject.name}</p>
              <p className="text-xs text-sphera-text-muted max-w-md mx-auto">
                Ajoute tes chapitres au fur et à mesure du semestre (PDF, DOCX ou photo de cahier).
              </p>
              {!isArchived && (
                <Link
                  to={`/create?subject=${encodeHashId(subject.id) || subject.id}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sphera-green hover:bg-green-400 text-black text-xs font-semibold"
                >
                  <Plus weight="bold" className="w-3.5 h-3.5" />
                  <span>Ajouter un cours</span>
                </Link>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {courses.map((course) => {
                const hash = encodeHashId(course.id) || course.id
                return (
                  <Link
                    key={course.id}
                    to={`/sessions/${hash}`}
                    className="rounded-2xl border border-sphera-border bg-sphera-surface-2/75 hover:bg-sphera-surface hover:border-sphera-green/40 p-4 transition-all group flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-sphera-surface border border-sphera-border flex items-center justify-center shrink-0">
                          <BookOpen className="w-4 h-4 text-sphera-green" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate group-hover:text-sphera-green transition-colors">
                            {course.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {course.toolTypes.map((tt) => (
                              <span
                                key={tt}
                                className="px-1.5 py-0.5 rounded bg-sphera-surface border border-sphera-border text-[10px] font-medium text-sphera-text-muted capitalize"
                              >
                                {tt}
                              </span>
                            ))}
                            {course.isHotspot && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-orange-500/15 border border-orange-500/35 text-[10px] font-semibold text-orange-300">
                                <Fire weight="fill" className="w-3 h-3" />
                                <span>Annales</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <span
                        className={`text-xs font-bold shrink-0 px-2 py-0.5 rounded-lg ${
                          course.masteryScore === null
                            ? 'bg-sphera-surface text-sphera-text-muted'
                            : course.masteryScore >= 75
                              ? 'bg-sphera-green/15 text-sphera-green'
                              : course.masteryScore >= 50
                                ? 'bg-amber-500/15 text-amber-300'
                                : 'bg-red-500/15 text-red-300'
                        }`}
                      >
                        {course.masteryScore !== null ? `${course.masteryScore} %` : 'À tester'}
                      </span>
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'annales' && (
        <div className="space-y-3">
          {annales.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-sphera-border bg-sphera-surface-2/40 p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-white">Aucune annale dans {subject.name}</p>
              <p className="text-xs text-sphera-text-muted max-w-md mx-auto">
                Ajoute une ancienne épreuve : Sphera la corrigera automatiquement en citant tes cours de{' '}
                <strong className="text-white">{subject.name}</strong> et alimentera ton Radar d&apos;Examen.
              </p>
              {!isArchived && (
                <Link
                  to={`/create?mode=annale&subject=${encodeHashId(subject.id) || subject.id}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/40 text-orange-200 text-xs font-semibold"
                >
                  <Exam className="w-3.5 h-3.5" />
                  <span>Corriger une annale</span>
                </Link>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {annales.map((ann) => {
                const hash = encodeHashId(ann.id) || ann.id
                const isCrossing = crossingAnnaleId === ann.id
                return (
                  <div
                    key={ann.id}
                    className="rounded-2xl border border-sphera-border bg-sphera-surface-2/75 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <Link to={`/annales/${hash}`} className="flex items-start gap-3 min-w-0 flex-1 group">
                      <span className="w-9 h-9 rounded-xl bg-orange-500/12 border border-orange-400/25 flex items-center justify-center shrink-0">
                        <Exam className="w-4 h-4 text-orange-400" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate group-hover:text-sphera-green transition-colors">
                          {ann.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px]">
                          {ann.isCrossed ? (
                            <span className="inline-flex items-center gap-1 text-sphera-green font-medium">
                              <CheckCircle weight="fill" className="w-3.5 h-3.5" />
                              <span>
                                Croisée avec tes cours
                                {ann.citedCount > 0 ? ` (${ann.citedCount} liens)` : ''}
                              </span>
                            </span>
                          ) : (
                            <span className="text-sphera-text-muted">Non encore croisée avec tes cours</span>
                          )}
                          {ann.newCoursesSinceCorrection > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[10px] font-semibold">
                              +{ann.newCoursesSinceCorrection} nouveau
                              {ann.newCoursesSinceCorrection > 1 ? 'x' : ''} cours
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>

                    <div className="flex items-center gap-2 shrink-0">
                      {!isArchived && courses.length > 0 && (!ann.isCrossed || ann.newCoursesSinceCorrection > 0) && (
                        <button
                          type="button"
                          onClick={() => void handleCrossAnnale(ann.id)}
                          disabled={crossingAnnaleId !== null}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sphera-green/15 hover:bg-sphera-green/25 border border-sphera-green/40 text-sphera-green text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {isCrossing ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkle weight="fill" className="w-3.5 h-3.5" />
                          )}
                          <span>{ann.isCrossed ? 'Recroiser (1 cr.)' : 'Croiser (1 cr.)'}</span>
                        </button>
                      )}
                      <Link
                        to={`/annales/${hash}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sphera-surface border border-sphera-border text-xs font-semibold text-white hover:border-sphera-green/40 transition-colors"
                      >
                        <span>Ouvrir</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'radar' && (
        <div className="space-y-3">
          {examRadar.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-sphera-border bg-sphera-surface-2/40 p-8 text-center space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-orange-500/12 border border-orange-400/25 flex items-center justify-center mx-auto text-orange-400">
                <Target weight="duotone" className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-white">Radar d&apos;Examen en attente</h3>
              <p className="text-xs text-sphera-text-muted max-w-md mx-auto leading-relaxed">
                Dès que tu croises une ancienne épreuve avec tes cours de{' '}
                <strong className="text-white">{subject.name}</strong>, Sphera cartographie ici les
                chapitres qui tombent le plus souvent à l&apos;examen face à tes scores actuels.
              </p>
              {!isArchived && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {annales.length > 0 && courses.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => void handleCrossAnnale(annales[0].id)}
                      disabled={crossingAnnaleId !== null}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sphera-green hover:bg-green-400 text-black text-xs font-semibold cursor-pointer"
                    >
                      <Sparkle weight="fill" className="w-3.5 h-3.5" />
                      <span>Croiser « {annales[0].title} » maintenant</span>
                    </button>
                  ) : (
                    <Link
                      to={`/create?mode=annale&subject=${encodeHashId(subject.id) || subject.id}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sphera-green hover:bg-green-400 text-black text-xs font-semibold"
                    >
                      <Exam className="w-3.5 h-3.5" />
                      <span>Ajouter une annale</span>
                    </Link>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {examRadar.map((item) => {
                const targetUrl = item.matchedSessionId
                  ? `/sessions/${encodeHashId(item.matchedSessionId) || item.matchedSessionId}?tool=quiz`
                  : null
                return (
                  <div
                    key={item.key}
                    className="rounded-2xl border border-sphera-border bg-sphera-surface-2/75 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            item.priority === 'high'
                              ? 'bg-orange-500/15 border border-orange-500/35 text-orange-300'
                              : item.priority === 'medium'
                                ? 'bg-amber-500/15 border border-amber-400/30 text-amber-300'
                                : 'bg-sphera-green/15 border border-sphera-green/35 text-sphera-green'
                          }`}
                        >
                          {item.priority === 'high' && <Fire weight="fill" className="w-3 h-3" />}
                          <span>
                            {item.priority === 'high'
                              ? 'Priorité haute'
                              : item.priority === 'medium'
                                ? 'À consolider'
                                : 'Maîtrisé'}
                          </span>
                        </span>
                        <span className="text-xs font-semibold text-white">{item.label}</span>
                      </div>
                      <p className="text-[11px] text-sphera-text-muted">
                        Tombé dans <strong className="text-white">{item.annaleCount}</strong> annale
                        {item.annaleCount > 1 ? 's' : ''} ({item.questionCount} question
                        {item.questionCount > 1 ? 's' : ''})
                        {item.masteryScore !== null
                          ? ` · Ton score actuel : ${item.masteryScore} %`
                          : ' · Pas encore testé'}
                      </p>
                    </div>

                    {targetUrl ? (
                      <Link
                        to={targetUrl}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sphera-surface hover:bg-sphera-surface-2 border border-sphera-border hover:border-sphera-green/45 text-xs font-semibold text-white shrink-0 transition-colors"
                      >
                        <span>Réviser</span>
                        <ArrowRight className="w-3 h-3 text-sphera-green" />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setTab('chat')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sphera-surface hover:bg-sphera-surface-2 border border-sphera-border hover:border-sphera-green/45 text-xs font-semibold text-white shrink-0 transition-colors cursor-pointer"
                      >
                        <span>Travailler au Chat</span>
                        <ArrowRight className="w-3 h-3 text-sphera-green" />
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'tools' && (
        <div className="space-y-4">
          {allTools.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-sphera-border bg-sphera-surface-2/40 p-8 text-center">
              <p className="text-sm font-semibold text-white">Aucun outil généré pour l&apos;instant</p>
              <p className="text-xs text-sphera-text-muted mt-1">
                Toutes tes fiches, flashcards, quiz, mindmaps, podcasts et notes de {subject.name}{' '}
                seront regroupés ici.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {[
                  { id: 'all', label: 'Tous' },
                  { id: 'fiche', label: 'Fiches' },
                  { id: 'quiz', label: 'Quiz' },
                  { id: 'flashcards', label: 'Flashcards' },
                  { id: 'mindmap', label: 'Mindmaps' },
                  { id: 'audio', label: 'Podcasts' },
                  { id: 'note', label: 'Notes' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setToolFilter(f.id)}
                    className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      toolFilter === f.id
                        ? 'bg-sphera-green text-black font-semibold'
                        : 'bg-sphera-surface text-sphera-text-muted hover:text-white border border-sphera-border'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredTools.map((tool) => {
                  const meta = getToolMeta(tool.toolType)
                  const ToolIcon = meta.icon
                  const hash = encodeHashId(tool.sessionId) || tool.sessionId
                  const target =
                    tool.toolType === 'note'
                      ? `/sessions/${hash}`
                      : `/sessions/${hash}?tool=${encodeURIComponent(tool.toolType)}`
                  return (
                    <Link
                      key={tool.key}
                      to={target}
                      className="rounded-xl border border-sphera-border bg-sphera-surface-2/75 hover:bg-sphera-surface hover:border-sphera-green/40 p-3.5 flex items-center gap-3 transition-all group min-w-0"
                    >
                      <span className="w-8 h-8 rounded-lg bg-sphera-surface border border-sphera-border flex items-center justify-center shrink-0">
                        <ToolIcon className={`w-4 h-4 ${meta.color}`} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-white truncate group-hover:text-sphera-green transition-colors">
                          {tool.title}
                        </p>
                        <p className="text-[10px] text-sphera-text-muted truncate">
                          {meta.label} · {tool.sessionTitle}
                        </p>
                      </div>
                    </Link>
                  )
                })}
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === 'chat' && (
        <SubjectEmbeddedChat
          subjectId={subject.id}
          subjectName={subject.name}
          subjectColor={subject.color}
          coursesCount={courses.length}
          annalesCount={annales.length}
          initialThreads={chatThreads}
          isArchived={isArchived}
          onThreadsChanged={() => {
            void fetchWorkspace(true)
          }}
          onNotify={showToast}
        />
      )}

      {/* ─── Edit Subject / Exam Date Modal ─── */}
      {isEditOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setIsEditOpen(false)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-sphera-border bg-sphera-surface-2 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Modifier la matière</h2>
              <button
                type="button"
                onClick={() => setIsEditOpen(false)}
                className="p-1 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-white mb-1">Nom</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-sphera-surface border border-sphera-border text-sm text-white focus:outline-none focus:border-sphera-green"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-white mb-1">
                  Date d&apos;examen{' '}
                  <span className="font-normal text-sphera-text-muted">(optionnelle)</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={editExamDate}
                    onChange={(e) => setEditExamDate(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl bg-sphera-surface border border-sphera-border text-sm text-white focus:outline-none focus:border-sphera-green"
                  />
                  {editExamDate && (
                    <button
                      type="button"
                      onClick={() => setEditExamDate('')}
                      className="px-2.5 py-2 rounded-xl bg-sphera-surface border border-sphera-border text-xs text-sphera-text-muted hover:text-white cursor-pointer"
                    >
                      Effacer
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-white mb-1">
                  Priorité ({editWeight}/5)
                </label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={editWeight}
                  onChange={(e) => setEditWeight(Number(e.target.value))}
                  className="w-full accent-sphera-green"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-white mb-1.5">Couleur</label>
                <div className="flex items-center gap-2 flex-wrap">
                  {SUBJECT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setEditColor(c)}
                      className={`w-7 h-7 rounded-full transition-transform cursor-pointer ${
                        editColor === c
                          ? 'ring-2 ring-white ring-offset-2 ring-offset-sphera-surface-2 scale-110'
                          : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsEditOpen(false)}
                className="px-3.5 py-2 rounded-xl bg-sphera-surface border border-sphera-border text-xs font-semibold text-sphera-text-muted hover:text-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={!editName.trim() || isSavingEdit}
                className="px-4 py-2 rounded-xl bg-sphera-green hover:bg-green-400 text-black text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isSavingEdit ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
