import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  Camera,
  ChatCircle,
  ClipboardText,
  Exam,
  Gift,
  UploadSimple,
  X,
} from '@phosphor-icons/react'
import { captureDocumentPhoto, isNativePlatform } from '@cs/mobile'
import { useSpheraAuth } from '../contexts/SpheraAuthContext'
import {
  type ChatAttachment,
  type ChatMode,
  type RevisionTaskItem,
} from '../services/spheraApi'
import { setPendingUploadFile } from '../store/fileStore'
import { QuotaIndicator } from '../components/app/QuotaIndicator'
import { PasteTextModal } from '../components/app/PasteTextModal'
import {
  ChatComposer,
  type ChatContextSelection,
  type PendingChatAttachment,
} from '../components/app/ChatComposer'
import {
  useAnnalesQuery,
  useChatThreadsQuery,
  usePlannerSubjectsQuery,
  usePlannerTodayQuery,
  useSessionsQuery,
} from '../hooks/useSpheraQueries'
import { encodeHashId } from '../lib/hashids'
import { WelcomeOnboardingModal } from '../components/growth/WelcomeOnboardingModal'
import { ReferralCard } from '../components/growth/ReferralCard'

interface RawDocItem {
  id: number | string
  title?: string
  resource_title?: string
  source_filename?: string
  sourceFilename?: string
  source_title?: string
  updatedAt?: string
  updated_at?: string
  created_at?: string
  createdAt?: string
  content?: {
    isAnnaleWorkspace?: boolean
    sections?: unknown[]
    mode?: string
  }
  artefacts?: Array<{ type?: string }>
  _type?: 'session' | 'annale' | 'chat'
}

const ROTATING_PLACEHOLDERS = [
  'Pose une question à Sphera…',
  'Demande un quiz ou une fiche…',
  'Glisse un PDF ou une photo…',
  'Dicte tes dates d’examens…',
]

const STARTER_PROMPTS = [
  {
    label: 'Quiz sur un sujet',
    prompt: 'Crée-moi un quiz rapide sur la photosynthèse pour tester mes bases',
  },
  {
    label: 'Planifier mes examens',
    prompt: 'Aide-moi à organiser mes révisions pour mes prochains examens',
  },
  {
    label: 'Comprendre un concept',
    prompt: 'Explique-moi le modèle OSI simplement avec une analogie concrète',
  },
]

export default function Dashboard() {
  const { user } = useSpheraAuth()
  const navigate = useNavigate()

  // Upload & Chat-First State
  const fileInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false)
  const [isReferralModalOpen, setIsReferralModalOpen] = useState(false)
  const [chatPrompt, setChatPrompt] = useState('')
  const [chatMode, setChatMode] = useState<ChatMode>('tutor')
  const [chatContext, setChatContext] = useState<ChatContextSelection>(null)
  const [chatWebSearch, setChatWebSearch] = useState(false)
  const [chatAttachments, setChatAttachments] = useState<PendingChatAttachment[]>([])
  const [isStartingChat, setIsStartingChat] = useState(false)
  const [isDraggingFile, setIsDraggingFile] = useState(false)
  const [placeholderIdx, setPlaceholderIdx] = useState(0)

  // Rotate inspiring placeholder gently when input is empty
  useEffect(() => {
    if (chatPrompt.trim().length > 0) return
    const timer = window.setInterval(() => {
      setPlaceholderIdx((prev) => (prev + 1) % ROTATING_PLACEHOLDERS.length)
    }, 4500)
    return () => window.clearInterval(timer)
  }, [chatPrompt])

  // Close referral modal on Escape
  useEffect(() => {
    if (!isReferralModalOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsReferralModalOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isReferralModalOpen])

  // Data queries
  const { data: sessions = [], isLoading: isLoadingSessions } = useSessionsQuery()
  const { data: annales = [], isLoading: isLoadingAnnales } = useAnnalesQuery()
  const { data: chatThreads = [], isLoading: isLoadingChats } = useChatThreadsQuery()
  const { data: subjects = [] } = usePlannerSubjectsQuery()
  const { data: plannerToday } = usePlannerTodayQuery()

  const recentItems = useMemo(() => {
    const sess = ((sessions || []) as RawDocItem[])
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
    const ann = ((annales || []) as RawDocItem[]).map((a) => ({ ...a, _type: 'annale' as const }))
    const chats = ((chatThreads || []) as RawDocItem[]).map((c) => ({ ...c, _type: 'chat' as const }))

    return [...sess, ...ann, ...chats].sort((a, b) => {
      const da = new Date(a.updatedAt || a.updated_at || a.created_at || a.createdAt || 0).getTime()
      const db = new Date(b.updatedAt || b.updated_at || b.created_at || b.createdAt || 0).getTime()
      return db - da
    })
  }, [sessions, annales, chatThreads])

  const isLoadingAll = isLoadingSessions || isLoadingAnnales || isLoadingChats

  // Show welcome modal once for brand-new users with zero activity
  useEffect(() => {
    if (isLoadingAll || !user?.id || recentItems.length > 0 || subjects.length > 0) return
    const key = `sphera_onboarding_done_${user.id}`
    try {
      if (!localStorage.getItem(key)) {
        setShowOnboarding(true)
      }
    } catch {
      // ignore storage errors
    }
  }, [isLoadingAll, user?.id, recentItems.length, subjects.length])

  const dismissOnboarding = () => {
    setShowOnboarding(false)
    if (user?.id) {
      try {
        localStorage.setItem(`sphera_onboarding_done_${user.id}`, '1')
      } catch {
        // ignore storage errors
      }
    }
  }

  // Compact Companion Briefing: only surfaces when there's a concrete task today or imminent exam (<= 14d)
  const companionBriefing = useMemo(() => {
    if (!plannerToday) return null
    const pendingTask: RevisionTaskItem | undefined = plannerToday.tasks?.find((t) => !t.isDone)
    const imminentExam = plannerToday.upcomingExams?.find((ex) => ex.daysUntilExam >= 0 && ex.daysUntilExam <= 14)

    if (pendingTask) {
      const subjectName = pendingTask.subject?.name
      const targetUrl = pendingTask.sessionId
        ? `/sessions/${encodeHashId(pendingTask.sessionId) || pendingTask.sessionId}?tool=${encodeURIComponent(
            pendingTask.actionType === 'relecture' ? 'fiche' : pendingTask.actionType,
          )}`
        : '/plan'
      return {
        badge: subjectName ? `${subjectName} · Séance du jour` : 'Séance du jour',
        text: `${pendingTask.label} (~${pendingTask.estimatedMinutes} min)`,
        ctaLabel: 'Lancer',
        ctaTo: targetUrl,
      }
    }

    if (imminentExam) {
      const countdown =
        imminentExam.daysUntilExam === 0
          ? "Aujourd'hui"
          : imminentExam.daysUntilExam === 1
            ? 'Demain'
            : `Dans ${imminentExam.daysUntilExam} jours`
      return {
        badge: `Examen ${countdown}`,
        text: `Continue ta préparation sur ${imminentExam.name} pour arriver serein le jour J.`,
        ctaLabel: 'Ouvrir',
        ctaTo: `/subjects/${encodeHashId(imminentExam.id) || imminentExam.id}`,
      }
    }

    return null
  }, [plannerToday])

  const handleFileSelect = (f: File | null) => {
    if (!f) return
    setPendingUploadFile(f)
    navigate('/create')
  }

  const handleScanPhotoClick = async () => {
    if (isNativePlatform()) {
      const photo = await captureDocumentPhoto('CAMERA')
      if (photo) {
        handleFileSelect(photo)
      }
      return
    }
    cameraInputRef.current?.click()
  }

  const handlePasteConfirm = (text: string, title: string) => {
    setIsPasteModalOpen(false)
    const safeTitle = title.replace(/[/\\?%*:|"<>]/g, '-').trim() || 'Notes-de-cours'
    const virtualFile = new File([text], `${safeTitle}.md`, {
      type: 'text/markdown',
      lastModified: Date.now(),
    })
    setPendingUploadFile(virtualFile)
    navigate('/create')
  }

  const handleChatSubmit = (payload: {
    text: string
    mode: ChatMode
    context: ChatContextSelection
    webSearch: boolean
    attachments: ChatAttachment[]
  }) => {
    if ((!payload.text.trim() && payload.attachments.length === 0) || isStartingChat) return
    setIsStartingChat(true)
    navigate('/chat', {
      state: {
        initialQuestion: payload.text.trim(),
        initialMode: payload.mode,
        initialContext: payload.context,
        initialWebSearch: payload.webSearch,
        initialAttachments: payload.attachments,
      },
    })
  }

  const launchStarterPrompt = (prompt: string) => {
    handleChatSubmit({
      text: prompt,
      mode: chatMode,
      context: chatContext,
      webSearch: chatWebSearch,
      attachments: [],
    })
  }

  const getItemPath = (item: RawDocItem) => {
    const hashId = encodeHashId(item.id) || item.id
    if (item._type === 'chat') return `/chat/${hashId}`
    if (item._type === 'annale') return `/annales/${hashId}`
    return `/sessions/${hashId}`
  }

  const firstName = user?.first_name || user?.username || 'Spherian'

  return (
    <div
      className="flex flex-col min-h-full"
      onDragOver={(e) => {
        e.preventDefault()
        setIsDraggingFile(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFile(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setIsDraggingFile(false)
        const f = e.dataTransfer.files?.[0]
        if (f) handleFileSelect(f)
      }}
    >
      {/* Hidden inputs for Quick Affordances */}
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        accept=".pdf,.docx,.txt,.md,.markdown,text/markdown,.png,.jpg,.jpeg,.webp"
        onChange={(e) => {
          if (e.target.files?.[0]) handleFileSelect(e.target.files[0])
          e.target.value = ''
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        className="hidden"
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          if (e.target.files?.[0]) handleFileSelect(e.target.files[0])
          e.target.value = ''
        }}
      />

      <div className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 pt-6 sm:pt-12 pb-10 flex flex-col justify-center">
        {/* ─── Compact Companion Greeting ─── */}
        <div className="text-center mb-5 sm:mb-6">
          <h1 className="font-display text-2xl sm:text-4xl font-bold text-white tracking-tight mb-2">
            Salut {firstName}, sur quoi on bosse ?
          </h1>
          <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
            <QuotaIndicator />
            <button
              type="button"
              onClick={() => setIsReferralModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-sphera-green/10 hover:bg-sphera-green/20 border border-sphera-green/30 text-xs font-semibold text-sphera-green transition-colors cursor-pointer"
              title="Invite un ami et gagnez +3 générations chacun"
            >
              <Gift weight="duotone" className="w-3.5 h-3.5 shrink-0" />
              <span>Inviter · +3</span>
            </button>
          </div>
        </div>

        {/* ─── Companion Briefing Strip (Progressive: only when active task / imminent exam) ─── */}
        {companionBriefing && (
          <div className="mb-4 rounded-2xl border border-sphera-green/30 bg-gradient-to-r from-sphera-green/[0.08] via-sphera-surface-2/85 to-sphera-surface-2/70 px-3.5 py-2.5 flex items-center justify-between gap-3 animate-in fade-in duration-200">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-sphera-green/15 border border-sphera-green/30 flex items-center justify-center shrink-0">
                <CalendarCheck weight="duotone" className="w-4 h-4 text-sphera-green" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-sphera-green leading-tight truncate">
                  {companionBriefing.badge}
                </p>
                <p className="text-xs text-white/90 truncate mt-0.5">{companionBriefing.text}</p>
              </div>
            </div>
            <Link
              to={companionBriefing.ctaTo}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sphera-green hover:bg-green-400 text-black text-xs font-semibold shrink-0 transition-colors"
            >
              <span>{companionBriefing.ctaLabel}</span>
              <ArrowRight weight="bold" className="w-3 h-3" />
            </Link>
          </div>
        )}

        {/* Error feedback */}
        {error && (
          <div className="mb-3 px-3.5 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-red-300 hover:text-white font-semibold cursor-pointer"
            >
              Fermer
            </button>
          </div>
        )}

        {/* ─── Centerpiece: Chat-First Composer ─── */}
        <div
          className={`relative z-20 rounded-[28px] transition-all ${
            isDraggingFile ? 'ring-2 ring-sphera-green/70 bg-sphera-green/5 p-1' : ''
          }`}
        >
          <ChatComposer
            value={chatPrompt}
            onChange={setChatPrompt}
            onSubmit={handleChatSubmit}
            isSending={isStartingChat}
            mode={chatMode}
            onModeChange={setChatMode}
            context={chatContext}
            onContextChange={setChatContext}
            webSearch={chatWebSearch}
            onWebSearchChange={setChatWebSearch}
            pendingAttachments={chatAttachments}
            onPendingAttachmentsChange={setChatAttachments}
            placeholderOverride={ROTATING_PLACEHOLDERS[placeholderIdx]}
            onNotify={(msg, type) => {
              if (type === 'error') setError(msg)
            }}
            menuPlacement="bottom"
          />
        </div>

        {/* ─── Anti-Page-Blanche Affordances (4 Compact Quick Entry Points) ─── */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-sphera-surface-2/80 hover:bg-sphera-surface border border-sphera-border/80 hover:border-sphera-green/45 text-left transition-all cursor-pointer group"
          >
            <span className="w-7 h-7 rounded-lg bg-sphera-green/12 border border-sphera-green/25 flex items-center justify-center text-sphera-green shrink-0 group-hover:scale-105 transition-transform">
              <UploadSimple className="w-3.5 h-3.5" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-white truncate">Importer PDF</span>
              <span className="block text-[10px] text-sphera-text-muted truncate">Cours, DOCX, MD</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleScanPhotoClick()}
            className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-sphera-surface-2/80 hover:bg-sphera-surface border border-sphera-border/80 hover:border-sphera-green/45 text-left transition-all cursor-pointer group"
          >
            <span className="w-7 h-7 rounded-lg bg-sphera-green/12 border border-sphera-green/25 flex items-center justify-center text-sphera-green shrink-0 group-hover:scale-105 transition-transform">
              <Camera className="w-3.5 h-3.5" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-white truncate">Scanner cahier</span>
              <span className="block text-[10px] text-sphera-text-muted truncate">Photo manuscrite</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/create?mode=annale')}
            className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-sphera-surface-2/80 hover:bg-sphera-surface border border-sphera-border/80 hover:border-orange-400/45 text-left transition-all cursor-pointer group"
          >
            <span className="w-7 h-7 rounded-lg bg-orange-500/12 border border-orange-400/25 flex items-center justify-center text-orange-400 shrink-0 group-hover:scale-105 transition-transform">
              <Exam className="w-3.5 h-3.5" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-white truncate">Corriger annale</span>
              <span className="block text-[10px] text-sphera-text-muted truncate">Sujet + barème</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsPasteModalOpen(true)}
            className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-sphera-surface-2/80 hover:bg-sphera-surface border border-sphera-border/80 hover:border-sky-400/45 text-left transition-all cursor-pointer group"
          >
            <span className="w-7 h-7 rounded-lg bg-sky-500/12 border border-sky-400/25 flex items-center justify-center text-sky-400 shrink-0 group-hover:scale-105 transition-transform">
              <ClipboardText className="w-3.5 h-3.5" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-white truncate">Coller texte</span>
              <span className="block text-[10px] text-sphera-text-muted truncate">Notes rapides</span>
            </span>
          </button>
        </div>

        {/* ─── Starter Suggestions (Only for brand-new users with no docs/subjects yet) ─── */}
        {!isLoadingAll && recentItems.length === 0 && subjects.length === 0 && (
          <div className="mt-6 text-center">
            <p className="text-[11px] font-medium text-sphera-text-muted mb-2.5">
              Ou essaie directement une demande :
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {STARTER_PROMPTS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => launchStarterPrompt(item.prompt)}
                  className="px-3 py-1.5 rounded-full bg-sphera-surface hover:bg-sphera-surface-2 border border-sphera-border hover:border-sphera-green/40 text-xs text-sphera-text-muted hover:text-white transition-all cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ─── Quick Access to Active Matières (Compact grid, zero heavy scroll) ─── */}
        {subjects.some((s) => s.status !== 'archive') && (
          <div className="mt-7">
            <div className="flex items-center justify-between mb-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-sphera-text-muted">
                Tes Matières
              </h2>
              <Link
                to="/subjects"
                className="text-xs font-semibold text-sphera-green hover:underline inline-flex items-center gap-1"
              >
                <span>Tout ouvrir</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {subjects
                .filter((s) => s.status !== 'archive')
                .slice(0, 6)
                .map((subj) => (
                  <Link
                    key={subj.id}
                    to={`/subjects/${encodeHashId(subj.id) || subj.id}`}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-sphera-surface-2/85 hover:bg-sphera-surface border border-sphera-border hover:border-sphera-green/40 transition-all min-w-0 group"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: subj.color || '#22c55e' }}
                      />
                      <span className="text-xs font-semibold text-white truncate group-hover:text-sphera-green transition-colors">
                        {subj.name}
                      </span>
                    </div>
                    <span className="text-[10px] font-medium text-sphera-text-muted shrink-0">
                      {typeof subj.daysUntilExam === 'number' && subj.daysUntilExam >= 0
                        ? `J-${subj.daysUntilExam}`
                        : `${subj.sessionsCount} cours`}
                    </span>
                  </Link>
                ))}
            </div>
          </div>
        )}

        {/* ─── Compact Quick-Resume Strip (Top 3 most recent items only; full library lives in /subjects) ─── */}
        {recentItems.length > 0 && (
          <div className="mt-6">
            <div className="flex items-center justify-between mb-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-sphera-text-muted">
                Reprendre rapidement
              </h2>
              <Link
                to="/subjects?tab=docs"
                className="text-xs font-semibold text-sphera-green hover:underline inline-flex items-center gap-1"
              >
                <span>Tous mes docs ({recentItems.length})</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {recentItems.slice(0, 3).map((item) => {
                const title =
                  item.resource_title ||
                  item.title ||
                  item.source_filename ||
                  item.source_title ||
                  (item._type === 'annale' ? `Annale #${item.id}` : `Cours #${item.id}`)
                return (
                  <Link
                    key={`${item._type}-${item.id}`}
                    to={getItemPath(item)}
                    className="flex items-center gap-2.5 p-3 rounded-xl bg-sphera-surface-2/70 hover:bg-sphera-surface border border-sphera-border/80 hover:border-sphera-green/40 transition-all group min-w-0"
                  >
                    <span className="w-8 h-8 rounded-lg bg-sphera-surface border border-sphera-border flex items-center justify-center shrink-0">
                      {item._type === 'chat' ? (
                        <ChatCircle className="w-4 h-4 text-sky-400" />
                      ) : item._type === 'annale' ? (
                        <Exam className="w-4 h-4 text-orange-400" />
                      ) : (
                        <BookOpen className="w-4 h-4 text-sphera-green" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white truncate group-hover:text-sphera-green transition-colors">
                        {title}
                      </p>
                      <p className="text-[10px] text-sphera-text-muted truncate">
                        {item._type === 'chat'
                          ? 'Discussion IA'
                          : item._type === 'annale'
                            ? 'Annale corrigée'
                            : 'Espace cours'}
                      </p>
                    </div>
                  </Link>
                )
              })}
            </div>
          </div>
        )}

      </div>

      {/* Modals */}
      {isReferralModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setIsReferralModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Inviter un ami"
        >
          <div
            className="w-full max-w-lg space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => setIsReferralModalOpen(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sphera-surface-2/95 border border-sphera-border text-xs font-medium text-sphera-text-muted hover:text-white transition-colors cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Fermer</span>
              </button>
            </div>
            <ReferralCard />
          </div>
        </div>
      )}

      <PasteTextModal
        isOpen={isPasteModalOpen}
        onClose={() => setIsPasteModalOpen(false)}
        onConfirm={handlePasteConfirm}
      />

      <WelcomeOnboardingModal
        isOpen={showOnboarding}
        firstName={user?.first_name || user?.username}
        onDismiss={dismissOnboarding}
        onFileCaptured={handleFileSelect}
        onOpenImport={() => navigate('/create')}
        onOpenDemo={() => navigate('/demo')}
      />
    </div>
  )
}
