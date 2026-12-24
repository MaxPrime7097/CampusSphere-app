import React, { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  CalendarBlank,
  ChatCircle,
  Exam,
  FolderSimple,
  MagnifyingGlass,
  Plus,
  ShareNetwork,
  Sparkle,
  Trash,
  X,
} from '@phosphor-icons/react'
import {
  createPlannerSubject,
  deleteAnnale,
  deleteChatThread,
  deleteSession,
  linkSessionToSubject,
  shareAnnale,
  shareSession,
  type StudySubjectItem,
} from '../services/spheraApi'
import {
  invalidateSpheraPlanner,
  invalidateSpheraSessions,
  useAnnalesQuery,
  useChatThreadsQuery,
  usePlannerSubjectsQuery,
  useSessionsQuery,
} from '../hooks/useSpheraQueries'
import { encodeHashId } from '../lib/hashids'
import { buildPublicShareUrl, trackGrowthEvent } from '../utils/growthAttribution'
import { DeleteConfirmModal } from '../components/app/DeleteConfirmModal'
import { ShareModal } from '../components/app/ShareModal'

interface HubDocRecord {
  id: number | string
  title?: string
  resource_title?: string
  source_filename?: string
  sourceFilename?: string
  source_title?: string
  subject_id?: number | null
  subjectId?: number | null
  is_shared?: boolean
  updatedAt?: string
  updated_at?: string
  created_at?: string
  createdAt?: string
  tool_types?: string[]
  content?: {
    isAnnaleWorkspace?: boolean
    sections?: unknown[]
    mode?: string
  }
  artefacts?: Array<{ type?: string }>
  _type: 'session' | 'annale' | 'chat'
}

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

function getDocTitle(item: HubDocRecord): string {
  return (
    item.resource_title ||
    item.title ||
    item.source_filename ||
    item.sourceFilename ||
    item.source_title ||
    (item._type === 'annale'
      ? `Annale #${item.id}`
      : item._type === 'chat'
        ? `Discussion #${item.id}`
        : `Cours #${item.id}`)
  )
}

function getDocSubjectId(item: HubDocRecord): number | null {
  const raw = item.subjectId ?? item.subject_id
  return typeof raw === 'number' && raw > 0 ? raw : null
}

function getDocPath(item: HubDocRecord): string {
  const hashId = encodeHashId(item.id) || item.id
  if (item._type === 'chat') return `/chat/${hashId}`
  if (item._type === 'annale') return `/annales/${hashId}`
  return `/sessions/${hashId}`
}

function formatExamBadge(subject: StudySubjectItem): { label: string; urgent: boolean } {
  if (!subject.examDate || typeof subject.daysUntilExam !== 'number') {
    return { label: 'En cours · Rythme continu', urgent: false }
  }
  if (subject.daysUntilExam < 0) {
    return { label: 'Examen passé', urgent: false }
  }
  if (subject.daysUntilExam === 0) {
    return { label: "Examen aujourd'hui", urgent: true }
  }
  if (subject.daysUntilExam === 1) {
    return { label: 'Examen demain', urgent: true }
  }
  return {
    label: `Examen dans ${subject.daysUntilExam}j`,
    urgent: subject.daysUntilExam <= 10,
  }
}

export default function SubjectsHubPage() {
  const navigate = useNavigate()
  const { id: subjectRouteId } = useParams<{ id?: string }>()
  const [searchParams, setSearchParams] = useSearchParams()

  const activeTabParam = searchParams.get('tab') === 'docs' ? 'docs' : 'subjects'
  const focusedSubjectIdParam = Number(subjectRouteId || searchParams.get('subject') || '')
  const focusedSubjectId =
    Number.isInteger(focusedSubjectIdParam) && focusedSubjectIdParam > 0
      ? focusedSubjectIdParam
      : null

  const { data: subjects = [], isLoading: isLoadingSubjects } = usePlannerSubjectsQuery()
  const { data: rawSessions = [], isLoading: isLoadingSessions } = useSessionsQuery()
  const { data: rawAnnales = [], isLoading: isLoadingAnnales } = useAnnalesQuery()
  const { data: rawChats = [], isLoading: isLoadingChats } = useChatThreadsQuery()

  const [docFilter, setDocFilter] = useState<'all' | 'session' | 'annale' | 'chat'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [linkingKey, setLinkingKey] = useState<string | null>(null)

  // Quick-create Matière modal state
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newExamDate, setNewExamDate] = useState('')
  const [newColor, setNewColor] = useState(SUBJECT_COLORS[0])
  const [isCreatingSubject, setIsCreatingSubject] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  // Share & Delete modals
  const [itemToDelete, setItemToDelete] = useState<{
    id: string | number
    type: 'session' | 'annale' | 'chat'
    title: string
  } | null>(null)
  const [shareModalData, setShareModalData] = useState<{ url: string; title: string } | null>(null)

  const allDocs = useMemo<HubDocRecord[]>(() => {
    const sess = ((rawSessions || []) as Array<Omit<HubDocRecord, '_type'>>)
      .filter(
        (s) =>
          s.source_filename !== 'Discussion libre' &&
          s.sourceFilename !== 'Discussion libre' &&
          s.source_filename !== '__sphera_standalone_chat__' &&
          s.sourceFilename !== '__sphera_standalone_chat__',
      )
      .map((s) => {
        const isAnn =
          Boolean(s.content?.isAnnaleWorkspace) ||
          Boolean(s.content?.sections) ||
          Boolean(s.content?.mode) ||
          (Array.isArray(s.artefacts) &&
            s.artefacts.some((a) => a.type === 'annale_rapide' || a.type === 'annale_complete'))
        return { ...s, _type: (isAnn ? 'annale' : 'session') as 'annale' | 'session' }
      })

    const ann = ((rawAnnales || []) as Array<Omit<HubDocRecord, '_type'>>).map((a) => ({
      ...a,
      _type: 'annale' as const,
    }))
    const chats = ((rawChats || []) as Array<Omit<HubDocRecord, '_type'>>).map((c) => ({
      ...c,
      _type: 'chat' as const,
    }))

    return [...sess, ...ann, ...chats].sort((a, b) => {
      const da = new Date(a.updatedAt || a.updated_at || a.created_at || a.createdAt || 0).getTime()
      const db = new Date(b.updatedAt || b.updated_at || b.created_at || b.createdAt || 0).getTime()
      return db - da
    })
  }, [rawSessions, rawAnnales, rawChats])

  const docsBySubject = useMemo(() => {
    const map = new Map<number, HubDocRecord[]>()
    for (const doc of allDocs) {
      if (doc._type === 'chat') continue
      const sid = getDocSubjectId(doc)
      if (sid !== null) {
        const list = map.get(sid) ?? []
        list.push(doc)
        map.set(sid, list)
      }
    }
    return map
  }, [allDocs])

  const uncategorizedDocs = useMemo(
    () => allDocs.filter((d) => d._type !== 'chat' && getDocSubjectId(d) === null),
    [allDocs],
  )

  const filteredAllDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return allDocs.filter((doc) => {
      if (docFilter !== 'all' && doc._type !== docFilter) return false
      if (!q) return true
      return getDocTitle(doc).toLowerCase().includes(q)
    })
  }, [allDocs, docFilter, searchQuery])

  const focusedSubject = useMemo(
    () => (focusedSubjectId ? subjects.find((s) => s.id === focusedSubjectId) ?? null : null),
    [subjects, focusedSubjectId],
  )

  const focusedSubjectDocs = useMemo(
    () => (focusedSubject ? docsBySubject.get(focusedSubject.id) ?? [] : []),
    [focusedSubject, docsBySubject],
  )

  const isLoading = isLoadingSubjects || isLoadingSessions || isLoadingAnnales || isLoadingChats

  const setTab = (tab: 'subjects' | 'docs') => {
    const next = new URLSearchParams(searchParams)
    if (tab === 'docs') next.set('tab', 'docs')
    else next.delete('tab')
    next.delete('subject')
    setSearchParams(next)
  }

  const openSubjectFocus = (subjectId: number) => {
    const next = new URLSearchParams()
    next.set('subject', String(subjectId))
    setSearchParams(next)
  }

  const closeSubjectFocus = () => {
    if (subjectRouteId) {
      navigate('/subjects')
      return
    }
    const next = new URLSearchParams(searchParams)
    next.delete('subject')
    setSearchParams(next)
  }

  const handleOpenSubjectChat = (subject: StudySubjectItem) => {
    navigate('/chat', {
      state: {
        initialContext: {
          type: 'subject' as const,
          id: subject.id,
          label: subject.name,
        },
      },
    })
  }

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = newName.trim()
    if (!trimmed || isCreatingSubject) return
    setCreateError(null)
    setIsCreatingSubject(true)
    try {
      const res = await createPlannerSubject({
        name: trimmed,
        examDate: newExamDate.trim() ? newExamDate.trim() : null,
        color: newColor,
        weight: 3,
      })
      invalidateSpheraPlanner()
      setIsCreateOpen(false)
      setNewName('')
      setNewExamDate('')
      const createdId = Number((res?.data as { id?: number } | undefined)?.id)
      if (Number.isInteger(createdId) && createdId > 0) {
        openSubjectFocus(createdId)
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Impossible de créer cette matière.'
      setCreateError(msg)
    } finally {
      setIsCreatingSubject(false)
    }
  }

  const handleAssignSubject = async (doc: HubDocRecord, subjectId: number | null) => {
    if (doc._type === 'chat') return
    const key = `${doc._type}-${doc.id}`
    setLinkingKey(key)
    try {
      await linkSessionToSubject(doc.id, subjectId, doc._type === 'annale' ? 'annale' : 'session')
      invalidateSpheraSessions()
      invalidateSpheraPlanner()
    } catch (err) {
      console.error('[subjects-hub] failed to assign subject:', err)
    } finally {
      setLinkingKey(null)
    }
  }

  const handleShareClick = async (e: React.MouseEvent, item: HubDocRecord) => {
    e.preventDefault()
    e.stopPropagation()
    const isChat = item._type === 'chat'
    const isAnnale = item._type === 'annale'
    try {
      if (!isChat && !item.is_shared) {
        if (isAnnale) await shareAnnale(item.id)
        else await shareSession(item.id)
      }
      const hashId = encodeHashId(item.id) || item.id
      const url = isChat
        ? `${window.location.origin}/chat/${hashId}`
        : buildPublicShareUrl(isAnnale ? 'annale' : 'session', hashId)
      void trackGrowthEvent('share_click')
      setShareModalData({
        url,
        title: getDocTitle(item),
      })
    } catch (err) {
      console.error('[subjects-hub] share failed:', err)
    }
  }

  const handleDeleteConfirm = async () => {
    if (!itemToDelete) return
    try {
      if (itemToDelete.type === 'annale') {
        await deleteAnnale(itemToDelete.id)
      } else if (itemToDelete.type === 'chat') {
        await deleteChatThread(itemToDelete.id)
      } else {
        await deleteSession(itemToDelete.id)
      }
      invalidateSpheraSessions()
      invalidateSpheraPlanner()
      window.dispatchEvent(new CustomEvent('sphera:session-deleted', { detail: { id: itemToDelete.id } }))
    } catch (err) {
      console.error('[subjects-hub] delete failed:', err)
    } finally {
      setItemToDelete(null)
    }
  }

  return (
    <div className="min-h-full w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      {/* ─── Focused Subject View (Phase 1 Preview of Espace Matière) ─── */}
      {focusedSubject ? (
        <div className="space-y-6 animate-in fade-in duration-150">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={closeSubjectFocus}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-sphera-text-muted hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Toutes mes matières</span>
            </button>
            <Link
              to="/plan"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-sphera-text-muted hover:text-sphera-green transition-colors"
            >
              <CalendarBlank className="w-3.5 h-3.5" />
              <span>Voir dans le planning</span>
            </Link>
          </div>

          {/* Focused Subject Header Card */}
          <div className="rounded-2xl border border-sphera-border bg-sphera-surface-2/85 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-3.5 h-3.5 rounded-full shrink-0"
                    style={{ backgroundColor: focusedSubject.color || '#22c55e' }}
                  />
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-white truncate">
                    {focusedSubject.name}
                  </h1>
                </div>
                {(() => {
                  const badge = formatExamBadge(focusedSubject)
                  return (
                    <p
                      className={`text-xs font-medium ${
                        badge.urgent ? 'text-orange-400' : 'text-sphera-text-muted'
                      }`}
                    >
                      {badge.label}
                      {focusedSubject.examDate ? ` · ${focusedSubject.examDate}` : ''}
                    </p>
                  )
                })()}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleOpenSubjectChat(focusedSubject)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sphera-green hover:bg-green-400 text-black text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Sparkle weight="fill" className="w-3.5 h-3.5" />
                  <span>Parler à Sphera</span>
                </button>
                <Link
                  to={`/create?subject=${focusedSubject.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sphera-surface hover:bg-sphera-surface-2 border border-sphera-border text-white text-xs font-semibold transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 text-sphera-green" />
                  <span>Cours</span>
                </Link>
                <Link
                  to={`/create?mode=annale&subject=${focusedSubject.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sphera-surface hover:bg-sphera-surface-2 border border-sphera-border text-white text-xs font-semibold transition-colors"
                >
                  <Exam className="w-3.5 h-3.5 text-orange-400" />
                  <span>Annale</span>
                </Link>
              </div>
            </div>

            {/* Mastery / Progress Bar */}
            {(() => {
              const score = focusedSubject.masteryScore ?? focusedSubject.progress.pct ?? 0
              const coursesCount = focusedSubjectDocs.filter((d) => d._type === 'session').length
              const annalesCount = focusedSubjectDocs.filter((d) => d._type === 'annale').length
              return (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-sphera-text-muted">
                      {focusedSubject.examDate ? 'Préparation examen' : 'Maîtrise des cours ajoutés'}
                    </span>
                    <span className="font-semibold text-white">
                      {score} % · {coursesCount} cours · {annalesCount} annale{annalesCount > 1 ? 's' : ''}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-sphera-surface overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${score <= 0 ? 0 : Math.max(4, Math.min(100, score))}%`,
                        backgroundColor: focusedSubject.color || '#22c55e',
                      }}
                    />
                  </div>
                </div>
              )
            })()}
          </div>

          {/* Courses & Annales in this Matière */}
          {focusedSubjectDocs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-sphera-border bg-sphera-surface-2/40 p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-white">Aucun document dans {focusedSubject.name} pour l&apos;instant</p>
              <p className="text-xs text-sphera-text-muted max-w-md mx-auto">
                Ajoute ton premier cours (PDF ou photo de cahier) ou une ancienne épreuve — ils apparaîtront ici et Sphera les reliera automatiquement.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <Link
                  to={`/create?subject=${focusedSubject.id}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sphera-green hover:bg-green-400 text-black text-xs font-semibold transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ajouter un cours</span>
                </Link>
                <Link
                  to={`/create?mode=annale&subject=${focusedSubject.id}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sphera-surface border border-sphera-border text-white text-xs font-semibold hover:border-orange-400/50 transition-colors"
                >
                  <Exam className="w-3.5 h-3.5 text-orange-400" />
                  <span>Corriger une annale</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {focusedSubjectDocs.map((doc) => {
                const title = getDocTitle(doc)
                const isAnnale = doc._type === 'annale'
                return (
                  <Link
                    key={`${doc._type}-${doc.id}`}
                    to={getDocPath(doc)}
                    className="rounded-2xl border border-sphera-border bg-sphera-surface-2/75 hover:bg-sphera-surface hover:border-sphera-green/40 p-4 transition-all group flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-sphera-surface border border-sphera-border flex items-center justify-center shrink-0">
                        {isAnnale ? (
                          <Exam className="w-4 h-4 text-orange-400" />
                        ) : (
                          <BookOpen className="w-4 h-4 text-sphera-green" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate group-hover:text-sphera-green transition-colors">
                          {title}
                        </p>
                        <p className="text-[11px] text-sphera-text-muted mt-0.5">
                          {isAnnale ? 'Annale corrigée' : 'Espace cours'} ·{' '}
                          {new Date(
                            doc.updatedAt || doc.updated_at || doc.created_at || doc.createdAt || Date.now(),
                          ).toLocaleDateString('fr-FR')}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-sphera-text-muted group-hover:text-sphera-green shrink-0 mt-1" />
                  </Link>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        /* ─── Main Hub View: Matières Grid + Tous mes docs ─── */
        <div className="space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Mes Matières
              </h1>
              <p className="text-xs sm:text-sm text-sphera-text-muted mt-0.5">
                Tes cours, annales et discussions réunis au même endroit.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCreateError(null)
                  setIsCreateOpen(true)
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sphera-green hover:bg-green-400 text-black text-xs font-semibold transition-colors cursor-pointer"
              >
                <Plus weight="bold" className="w-3.5 h-3.5" />
                <span>Nouvelle matière</span>
              </button>
              <Link
                to="/create"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sphera-surface hover:bg-sphera-surface-2 border border-sphera-border text-white text-xs font-semibold transition-colors"
                title="Importer un cours PDF, une photo ou une annale"
              >
                <BookOpen className="w-3.5 h-3.5 text-sphera-green" />
                <span>Ajouter un cours</span>
              </Link>
            </div>
          </div>

          {/* Segmented View Tabs (Full Width) */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-sphera-surface-2 border border-sphera-border w-full">
            <button
              type="button"
              onClick={() => setTab('subjects')}
              className={`w-full px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer text-center ${
                activeTabParam === 'subjects'
                  ? 'bg-sphera-green text-black shadow-sm'
                  : 'text-sphera-text-muted hover:text-white'
              }`}
            >
              Matières ({subjects.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('docs')}
              className={`w-full px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer text-center ${
                activeTabParam === 'docs'
                  ? 'bg-sphera-green text-black shadow-sm'
                  : 'text-sphera-text-muted hover:text-white'
              }`}
            >
              Tous mes docs ({allDocs.length})
            </button>
          </div>

          {/* ─── TAB 1: MATIÈRES + EN VRAC ─── */}
          {activeTabParam === 'subjects' ? (
            <div className="space-y-8">
              {isLoading && subjects.length === 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-44 rounded-2xl border border-sphera-border bg-sphera-surface-2/60 animate-pulse"
                    />
                  ))}
                </div>
              ) : subjects.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-sphera-border bg-sphera-surface-2/40 p-8 text-center space-y-3">
                  <div className="w-11 h-11 rounded-2xl bg-sphera-green/12 border border-sphera-green/25 flex items-center justify-center mx-auto text-sphera-green">
                    <FolderSimple weight="duotone" className="w-5 h-5" />
                  </div>
                  <h2 className="text-base font-bold text-white">Crée ta première Matière</h2>
                  <p className="text-xs text-sphera-text-muted max-w-md mx-auto leading-relaxed">
                    Regroupe tes chapitres et tes anciennes épreuves par matière (ex. Réseaux, Droit,
                    Anatomie). La date d&apos;examen est optionnelle — tu pourras l&apos;ajouter plus tard.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsCreateOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sphera-green hover:bg-green-400 text-black text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Plus weight="bold" className="w-3.5 h-3.5" />
                    <span>Créer une matière</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {subjects.map((subject) => {
                    const docs = docsBySubject.get(subject.id) ?? []
                    const coursesCount = docs.filter((d) => d._type === 'session').length
                    const annalesCount = docs.filter((d) => d._type === 'annale').length
                    const score = subject.masteryScore ?? subject.progress.pct ?? 0
                    const badge = formatExamBadge(subject)

                    return (
                      <div
                        key={subject.id}
                        className="rounded-2xl border border-sphera-border bg-sphera-surface-2/80 hover:border-sphera-green/40 p-4 flex flex-col justify-between gap-4 transition-all group"
                      >
                        <div className="space-y-3">
                          <button
                            type="button"
                            onClick={() => openSubjectFocus(subject.id)}
                            className="w-full text-left space-y-1.5 cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-3 h-3 rounded-full shrink-0"
                                  style={{ backgroundColor: subject.color || '#22c55e' }}
                                />
                                <h3 className="text-sm font-bold text-white truncate group-hover:text-sphera-green transition-colors">
                                  {subject.name}
                                </h3>
                              </div>
                              <ArrowRight className="w-3.5 h-3.5 text-sphera-text-muted group-hover:text-sphera-green shrink-0" />
                            </div>
                            <p
                              className={`text-[11px] font-medium ${
                                badge.urgent ? 'text-orange-400' : 'text-sphera-text-muted'
                              }`}
                            >
                              {badge.label}
                            </p>
                          </button>

                          {/* Mini Mastery Bar */}
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-sphera-text-muted">
                                {coursesCount} cours · {annalesCount} annale{annalesCount > 1 ? 's' : ''}
                              </span>
                              <span className="font-semibold text-white">{score} %</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-sphera-surface overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{
                                  width: `${score <= 0 ? 0 : Math.max(4, Math.min(100, score))}%`,
                                  backgroundColor: subject.color || '#22c55e',
                                }}
                              />
                            </div>
                          </div>

                          {/* Preview up to 2 docs */}
                          {docs.length > 0 && (
                            <div className="space-y-1 pt-1">
                              {docs.slice(0, 2).map((d) => (
                                <Link
                                  key={`${d._type}-${d.id}`}
                                  to={getDocPath(d)}
                                  className="flex items-center gap-1.5 text-[11px] text-sphera-text-muted hover:text-white truncate transition-colors"
                                >
                                  {d._type === 'annale' ? (
                                    <Exam className="w-3 h-3 text-orange-400 shrink-0" />
                                  ) : (
                                    <BookOpen className="w-3 h-3 text-sphera-green shrink-0" />
                                  )}
                                  <span className="truncate">{getDocTitle(d)}</span>
                                </Link>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Card Footer Actions */}
                        <div className="flex items-center gap-2 pt-2 border-t border-sphera-border/60">
                          <button
                            type="button"
                            onClick={() => handleOpenSubjectChat(subject)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sphera-green/12 hover:bg-sphera-green/20 border border-sphera-green/30 text-sphera-green text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            <Sparkle weight="fill" className="w-3 h-3" />
                            <span>Chat</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openSubjectFocus(subject.id)}
                            className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-sphera-surface hover:bg-sphera-surface-2 border border-sphera-border text-white text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            <span>Ouvrir</span>
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {/* Uncategorized / Hors matière section with 1-click quick organize */}
              {uncategorizedDocs.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-sphera-text-muted">
                      En vrac / Hors matière ({uncategorizedDocs.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('docs')}
                      className="text-xs font-semibold text-sphera-green hover:underline cursor-pointer"
                    >
                      Tout gérer →
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {uncategorizedDocs.slice(0, 6).map((doc) => {
                      const key = `${doc._type}-${doc.id}`
                      const isLinking = linkingKey === key
                      return (
                        <div
                          key={key}
                          className="rounded-xl border border-sphera-border bg-sphera-surface-2/60 p-3 flex items-center justify-between gap-2.5"
                        >
                          <Link
                            to={getDocPath(doc)}
                            className="flex items-center gap-2.5 min-w-0 flex-1 group"
                          >
                            <span className="w-8 h-8 rounded-lg bg-sphera-surface border border-sphera-border flex items-center justify-center shrink-0">
                              {doc._type === 'annale' ? (
                                <Exam className="w-4 h-4 text-orange-400" />
                              ) : (
                                <BookOpen className="w-4 h-4 text-sphera-green" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-white truncate group-hover:text-sphera-green transition-colors">
                                {getDocTitle(doc)}
                              </p>
                              <p className="text-[10px] text-sphera-text-muted">
                                {doc._type === 'annale' ? 'Annale' : 'Cours'}
                              </p>
                            </div>
                          </Link>

                          {subjects.length > 0 && (
                            <select
                              aria-label="Ranger dans une matière"
                              disabled={isLinking}
                              defaultValue=""
                              onChange={(e) => {
                                const val = Number(e.target.value)
                                if (val > 0) void handleAssignSubject(doc, val)
                              }}
                              className="max-w-[130px] px-2 py-1 rounded-lg bg-sphera-surface border border-sphera-border text-[11px] text-sphera-text-muted hover:text-white focus:outline-none focus:border-sphera-green cursor-pointer"
                            >
                              <option value="">{isLinking ? 'En cours…' : 'Ranger ▾'}</option>
                              {subjects.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* ─── TAB 2: FULL LIBRARY (Tous mes docs) ─── */
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {(
                    [
                      { id: 'all', label: 'Tous' },
                      { id: 'session', label: 'Cours' },
                      { id: 'annale', label: 'Annales' },
                      { id: 'chat', label: 'Chats' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setDocFilter(f.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        docFilter === f.id
                          ? 'bg-sphera-green text-black font-semibold'
                          : 'bg-sphera-surface text-sphera-text-muted hover:text-white border border-sphera-border'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <MagnifyingGlass className="w-3.5 h-3.5 text-sphera-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filtrer par titre…"
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-sphera-surface border border-sphera-border text-xs text-white placeholder-sphera-text-muted focus:outline-none focus:border-sphera-green"
                  />
                </div>
              </div>

              {filteredAllDocs.length === 0 ? (
                <div className="rounded-2xl border border-sphera-border bg-sphera-surface-2/50 p-10 text-center">
                  <p className="text-sm font-medium text-white">Aucun document trouvé</p>
                  <p className="text-xs text-sphera-text-muted mt-1">
                    Importe un cours ou démarre une discussion depuis l&apos;onglet Chat.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {filteredAllDocs.map((item) => {
                    const title = getDocTitle(item)
                    const sid = getDocSubjectId(item)
                    const matchedSubj = sid ? subjects.find((s) => s.id === sid) : undefined
                    return (
                      <Link
                        key={`${item._type}-${item.id}`}
                        to={getDocPath(item)}
                        className="rounded-2xl border border-sphera-border bg-sphera-surface-2/75 hover:bg-sphera-surface hover:border-sphera-green/40 p-4 transition-all group flex flex-col justify-between gap-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="w-9 h-9 rounded-xl bg-sphera-surface border border-sphera-border flex items-center justify-center shrink-0">
                            {item._type === 'chat' ? (
                              <ChatCircle className="w-4 h-4 text-sky-400" />
                            ) : item._type === 'annale' ? (
                              <Exam className="w-4 h-4 text-orange-400" />
                            ) : (
                              <BookOpen className="w-4 h-4 text-sphera-green" />
                            )}
                          </span>

                          <div className="flex items-center gap-1">
                            {matchedSubj && (
                              <span
                                className="w-2.5 h-2.5 rounded-full mr-1"
                                style={{ backgroundColor: matchedSubj.color || '#22c55e' }}
                                title={matchedSubj.name}
                              />
                            )}
                            {item._type !== 'chat' && (
                              <button
                                type="button"
                                onClick={(e) => void handleShareClick(e, item)}
                                className="p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface-2 transition-colors cursor-pointer"
                                title="Partager"
                              >
                                <ShareNetwork className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault()
                                e.stopPropagation()
                                setItemToDelete({ id: item.id, type: item._type, title })
                              }}
                              className="p-1.5 rounded-lg text-sphera-text-muted hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                              title="Supprimer"
                            >
                              <Trash className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-white truncate group-hover:text-sphera-green transition-colors">
                            {title}
                          </h3>
                          <div className="flex items-center justify-between text-[11px] text-sphera-text-muted mt-2">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {new Date(
                                item.updatedAt ||
                                  item.updated_at ||
                                  item.created_at ||
                                  item.createdAt ||
                                  Date.now(),
                              ).toLocaleDateString('fr-FR')}
                            </span>
                            <span className="uppercase text-[10px] font-medium px-1.5 py-0.5 rounded bg-sphera-surface border border-sphera-border">
                              {item._type === 'chat'
                                ? 'Chat'
                                : item._type === 'annale'
                                  ? 'Annale'
                                  : 'Cours'}
                            </span>
                          </div>
                        </div>
                      </Link>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ─── Quick Create Matière Modal ─── */}
      {isCreateOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setIsCreateOpen(false)}
        >
          <form
            onSubmit={handleCreateSubject}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-sphera-border bg-sphera-surface-2 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Nouvelle matière</h2>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="p-1 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-white mb-1">
                  Nom de la matière
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ex : Réseaux Informatiques, Droit Civil…"
                  className="w-full px-3 py-2 rounded-xl bg-sphera-surface border border-sphera-border text-sm text-white placeholder-sphera-text-muted focus:outline-none focus:border-sphera-green"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-white mb-1">
                  Date d&apos;examen{' '}
                  <span className="font-normal text-sphera-text-muted">(optionnelle)</span>
                </label>
                <input
                  type="date"
                  value={newExamDate}
                  onChange={(e) => setNewExamDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-sphera-surface border border-sphera-border text-sm text-white focus:outline-none focus:border-sphera-green"
                />
                <p className="text-[11px] text-sphera-text-muted mt-1">
                  Tu ne la connais pas encore ? Laisse vide, Sphera fonctionnera en rythme continu.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-white mb-1.5">Couleur</label>
                <div className="flex items-center gap-2 flex-wrap">
                  {SUBJECT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewColor(c)}
                      className={`w-7 h-7 rounded-full transition-transform cursor-pointer ${
                        newColor === c ? 'ring-2 ring-white ring-offset-2 ring-offset-sphera-surface-2 scale-110' : ''
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={`Couleur ${c}`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {createError && <p className="text-xs text-red-400">{createError}</p>}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="px-3.5 py-2 rounded-xl bg-sphera-surface border border-sphera-border text-xs font-semibold text-sphera-text-muted hover:text-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={!newName.trim() || isCreatingSubject}
                className="px-4 py-2 rounded-xl bg-sphera-green hover:bg-green-400 text-black text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isCreatingSubject ? 'Création…' : 'Créer la matière'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete & Share Modals */}
      <DeleteConfirmModal
        isOpen={Boolean(itemToDelete)}
        setIsOpen={(open) => {
          if (!open) setItemToDelete(null)
        }}
        onConfirm={handleDeleteConfirm}
        title={
          itemToDelete?.type === 'annale'
            ? "Supprimer l'annale ?"
            : itemToDelete?.type === 'chat'
              ? 'Supprimer la discussion ?'
              : 'Supprimer la session ?'
        }
        description="Cette action est irréversible. Toutes les données associées seront définitivement supprimées."
      />

      <ShareModal
        isOpen={Boolean(shareModalData)}
        setIsOpen={(open) => {
          if (!open) setShareModalData(null)
        }}
        url={shareModalData?.url || ''}
        title={shareModalData?.title || 'Lien public'}
      />
    </div>
  )
}
