import React, { useState, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  FileText,
  Calendar,
  ArrowRight,
  NotePencil as FilePenLine,
  ShareNetwork as Share2,
  Trash as Trash2,
  BookOpen,
  Exam,
  UploadSimple,
  ClipboardText,
  Sparkle,
  ChatCircle,
  Camera,
  Lightning,
} from "@phosphor-icons/react";
import { captureDocumentPhoto, isNativePlatform } from '@cs/mobile'
import { useSpheraAuth } from '../contexts/SpheraAuthContext'
import {
  deleteSession,
  deleteAnnale,
  deleteChatThread,
  shareSession,
  shareAnnale,
  type ChatAttachment,
  type ChatMode,
} from '../services/spheraApi'
import { setPendingUploadFile } from '../store/fileStore'
import { QuotaIndicator } from '../components/app/QuotaIndicator'
import { PasteTextModal } from '../components/app/PasteTextModal'
import { DeleteConfirmModal } from '../components/app/DeleteConfirmModal'
import { ShareModal } from '../components/app/ShareModal'
import { TodayWidget } from '../components/planner/TodayWidget'
import {
  ChatComposer,
  type ChatContextSelection,
  type PendingChatAttachment,
} from '../components/app/ChatComposer'
import { useSessionsQuery, useAnnalesQuery, useChatThreadsQuery, invalidateSpheraSessions } from '../hooks/useSpheraQueries'
import { encodeHashId } from '../lib/hashids'
import { buildPublicShareUrl, trackGrowthEvent } from '../utils/growthAttribution'
import { WelcomeOnboardingModal } from '../components/growth/WelcomeOnboardingModal'
import { ReferralCard } from '../components/growth/ReferralCard'

// Force Vite HMR reload
export default function Dashboard() {
  const { t } = useTranslation('study')
  const { user } = useSpheraAuth()
  const navigate = useNavigate()
  
  // Upload & Chat State
  const fileInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false)
  const [chatPrompt, setChatPrompt] = useState('')
  const [chatMode, setChatMode] = useState<ChatMode>('tutor')
  const [chatContext, setChatContext] = useState<ChatContextSelection>(null)
  const [chatWebSearch, setChatWebSearch] = useState(false)
  const [chatAttachments, setChatAttachments] = useState<PendingChatAttachment[]>([])
  const [isStartingChat, setIsStartingChat] = useState(false)
  const [isDraggingFile, setIsDraggingFile] = useState(false)

  // Quick Action Modals State
  const [itemToDelete, setItemToDelete] = useState<{ id: string | number; type: 'session' | 'annale' | 'chat'; title: string } | null>(null)
  const [shareModalData, setShareModalData] = useState<{ url: string; title: string } | null>(null)

  // Pagination & Quick Filter for Récents (6 per page + view all toggle)
  const [displayLimit, setDisplayLimit] = useState(6)
  const [showAll, setShowAll] = useState(false)
  const [recentFilter, setRecentFilter] = useState<'all' | 'session' | 'annale' | 'chat'>('all')

  const hasSessionInProgress = React.useCallback((sessionId: string | number): boolean => {
    try {
      const qPrefix = `sphera_quiz_prog_${sessionId}_`
      const fPrefix = `sphera_fc_prog_${sessionId}_`
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (key && (key.startsWith(qPrefix) || key.startsWith(fPrefix))) {
          const raw = localStorage.getItem(key)
          if (!raw) continue
          const parsed = JSON.parse(raw)
          if (typeof parsed.currentIndex === 'number' && parsed.currentIndex > 0) {
            if (!parsed.total || parsed.currentIndex < parsed.total) return true
          }
        }
      }
    } catch {}
    return false
  }, [])

  // TanStack Query Sessions, Annales & Chats
  const { data: sessions = [], isLoading: isLoadingSessions } = useSessionsQuery()
  const { data: annales = [], isLoading: isLoadingAnnales } = useAnnalesQuery()
  const { data: chatThreads = [], isLoading: isLoadingChats } = useChatThreadsQuery()

  const allItems = React.useMemo(() => {
    const sess = (sessions || [])
      .filter((s: any) => s.source_filename !== 'Discussion libre' && s.sourceFilename !== 'Discussion libre' && s.source_filename !== '__sphera_standalone_chat__' && s.sourceFilename !== '__sphera_standalone_chat__')
      .map((s: any) => {
        const isAnn = s.content?.isAnnaleWorkspace || s.content?.sections || s.content?.mode || (Array.isArray(s.artefacts) && s.artefacts.some((a: any) => a.type === 'annale_rapide' || a.type === 'annale_complete'))
        return { ...s, _type: isAnn ? 'annale' : 'session' }
      })
    const ann = (annales || []).map((a: any) => ({ ...a, _type: 'annale' }))
    const chats = (chatThreads || []).map((c: any) => ({ ...c, _type: 'chat' }))

    return [...sess, ...ann, ...chats].sort((a, b) => {
      const da = new Date(a.updatedAt || a.updated_at || a.created_at || a.createdAt || 0).getTime()
      const db = new Date(b.updatedAt || b.updated_at || b.created_at || b.createdAt || 0).getTime()
      return db - da
    })
  }, [sessions, annales, chatThreads])

  const isLoadingAll = (isLoadingSessions || isLoadingAnnales || isLoadingChats)
  const showSkeleton = isLoadingAll && allItems.length === 0

  React.useEffect(() => {
    if (isLoadingAll || !user?.id || allItems.length > 0) return
    const key = `sphera_onboarding_done_${user.id}`
    try {
      if (!localStorage.getItem(key)) {
        setShowOnboarding(true)
      }
    } catch {
      // ignore
    }
  }, [isLoadingAll, user?.id, allItems.length])

  const dismissOnboarding = () => {
    setShowOnboarding(false)
    if (user?.id) {
      try {
        localStorage.setItem(`sphera_onboarding_done_${user.id}`, '1')
      } catch {
        // ignore
      }
    }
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
  const filteredItems = React.useMemo(
    () => (recentFilter === 'all' ? allItems : allItems.filter((item) => item._type === recentFilter)),
    [allItems, recentFilter]
  )
  const displayedItems = showAll ? filteredItems : filteredItems.slice(0, displayLimit)

  const getItemIcon = (type: string) => {
    if (type === 'chat') {
      return <ChatCircle className="w-5 h-5 text-sky-400" />
    }
    if (type === 'annale') {
      return <Exam className="w-5 h-5 text-orange-400" />
    }
    return <BookOpen className="w-5 h-5 text-sphera-green" />
  }

  const getItemPath = (item: any) => {
    const hashId = encodeHashId(item.id) || item.id
    if (item._type === 'chat') return `/chat/${hashId}`
    if (item._type === 'annale') return `/annales/${hashId}`
    return `/sessions/${hashId}`
  }

  const handleFileSelect = (f: File | null) => {
    if (!f) return
    setPendingUploadFile(f)
    navigate('/create')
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
      window.dispatchEvent(new CustomEvent('sphera:session-deleted', { detail: { id: itemToDelete.id } }))
    } catch (e) {
      console.error("Erreur lors de la suppression:", e)
    } finally {
      setItemToDelete(null)
    }
  }

  const handleShareClick = async (e: React.MouseEvent, item: any) => {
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
        title: item.title || item.resource_title || (isChat ? 'Discussion partagée' : isAnnale ? 'Annale partagée' : 'Session partagée')
      })
    } catch (e) {
      console.error("Erreur partage:", e)
    }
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
    // Navigate immediately so ChatPage creates the thread and streams with all chosen options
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

  return (
    <div className="flex flex-col h-full overflow-y-auto pb-12">
      <main className="flex-1 w-full max-w-5xl mx-auto py-8 px-0 sm:px-4">
        
        {/* Welcome Area */}
        <div className="text-center mb-8 mt-6 px-4 sm:px-0">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mb-2">
            Salut {user?.first_name || user?.username || 'Spherian'}, prêt à apprendre ?
          </h1>
          <p className="text-sphera-text-muted text-sm sm:text-base max-w-xl mx-auto">
            Génère des fiches & quiz à partir de tes cours, ou échange directement avec ton tuteur IA.
          </p>
          <div className="flex justify-center mt-3">
            <QuotaIndicator />
          </div>
        </div>

        {/* Proactive Daily Revision Planner Widget */}
        <TodayWidget />

        {/* ─── Action Cards (Télécharger / Scanner Photo / Coller) ─── */}
        <div className="max-w-2xl mx-auto mb-4 px-4 sm:px-0">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            
            {/* Card 1: Télécharger */}
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault()
                setIsDraggingFile(true)
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={(e) => {
                e.preventDefault()
                setIsDraggingFile(false)
                const f = e.dataTransfer.files?.[0]
                if (f) handleFileSelect(f)
              }}
              className={`relative bg-sphera-surface-2 border rounded-2xl p-5 transition-all cursor-pointer group flex flex-col justify-between overflow-hidden shadow-sm hover:shadow-lg ${
                isDraggingFile
                  ? 'border-sphera-green bg-sphera-green/5 ring-2 ring-sphera-green/20'
                  : 'border-sphera-border hover:border-sphera-green/40 hover:bg-sphera-surface'
              }`}
            >
              {/* Upload Card */}
              <div className="flex items-center justify-between mb-4">
                <div className="w-10 h-10 rounded-xl bg-sphera-surface border border-sphera-border group-hover:border-sphera-green/40 flex items-center justify-center text-sphera-green transition-all shadow-sm">
                  <UploadSimple className="w-5 h-5 group-hover:scale-110 transition-transform" />
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-white group-hover:text-sphera-green transition-colors mb-0.5">
                  Télécharger
                </h3>
                <p className="text-xs text-sphera-text-muted">
                  PDF, DOCX, TXT, MD ou Images
                </p>
              </div>

              {/* Hidden file input */}
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                accept=".pdf,.docx,.txt,.md,.markdown,text/markdown,.png,.jpg,.jpeg,.webp"
                onChange={(e) => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
              />
            </div>

            {/* Card 2: Scanner un cahier (Photo) */}
            <div
              onClick={() => void handleScanPhotoClick()}
              className="relative bg-sphera-surface-2 border border-sphera-border hover:border-sphera-green/40 hover:bg-sphera-surface rounded-2xl p-5 transition-all cursor-pointer group flex flex-col justify-between shadow-sm hover:shadow-lg"
            >
              <div className="flex items-center justify-between mb-4">
                <div className="w-10 h-10 rounded-xl bg-sphera-surface border border-sphera-border group-hover:border-sphera-green/40 flex items-center justify-center text-sphera-green transition-all shadow-sm">
                  <Camera className="w-5 h-5 group-hover:scale-110 transition-transform" />
                </div>
                <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-sphera-green/15 text-sphera-green font-semibold">
                  Rapide
                </span>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-white group-hover:text-sphera-green transition-colors mb-0.5">
                  Scanner un cahier
                </h3>
                <p className="text-xs text-sphera-text-muted">
                  Photo de cahier ou polycopié
                </p>
              </div>

              <input
                ref={cameraInputRef}
                type="file"
                className="hidden"
                accept="image/*"
                capture="environment"
                onChange={(e) => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
              />
            </div>

            {/* Card 3: Coller */}
            <div
              onClick={() => setIsPasteModalOpen(true)}
              className="relative bg-sphera-surface-2 border border-sphera-border hover:border-sphera-green/40 hover:bg-sphera-surface rounded-2xl p-5 transition-all cursor-pointer group flex flex-col justify-between shadow-sm hover:shadow-lg"
            >
              <div className="flex items-center justify-between mb-4">
                <div className="w-10 h-10 rounded-xl bg-sphera-surface border border-sphera-border group-hover:border-sphera-green/40 flex items-center justify-center text-sphera-green transition-all shadow-sm">
                  <ClipboardText className="w-5 h-5 group-hover:scale-110 transition-transform" />
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-white group-hover:text-sphera-green transition-colors mb-0.5">
                  Coller
                </h3>
                <p className="text-xs text-sphera-text-muted">
                  Texte copié ou rédigé directement
                </p>
              </div>
            </div>

          </div>
        </div>

        {/* ─── Universal Chat Input Bar (Unified Option B Composer) ─── */}
        <div className="max-w-2xl mx-auto mb-14 px-4 sm:px-0 relative z-20">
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
            onNotify={(msg, type) => {
              if (type === 'error') setError(msg)
            }}
            menuPlacement="bottom"
          />
        </div>

        {/* Paste Text Modal */}
        <PasteTextModal
          isOpen={isPasteModalOpen}
          onClose={() => setIsPasteModalOpen(false)}
          onConfirm={handlePasteConfirm}
        />

        {/* Section Header: Récents + Quick Filters + Voir tout */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 px-4 sm:px-0">
          <div className="flex items-center justify-between sm:justify-start gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">Récents</h2>
              {filteredItems.length > 0 && (
                <span className="text-xs text-sphera-text-muted">({filteredItems.length})</span>
              )}
            </div>
            {filteredItems.length > 6 && (
              <button
                type="button"
                onClick={() => setShowAll(prev => !prev)}
                className="sm:hidden text-xs font-semibold text-sphera-green hover:underline cursor-pointer transition-colors"
              >
                {showAll ? 'Réduire' : 'Voir tout'}
              </button>
            )}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3">
            {/* Filter Pills */}
            {allItems.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {[
                  { id: 'all' as const, label: 'Tous' },
                  { id: 'session' as const, label: 'Cours' },
                  { id: 'annale' as const, label: 'Annales' },
                  { id: 'chat' as const, label: 'Chats' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setRecentFilter(f.id)
                      setDisplayLimit(6)
                      setShowAll(false)
                    }}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      recentFilter === f.id
                        ? 'bg-sphera-green text-black font-semibold'
                        : 'bg-sphera-surface text-sphera-text-muted hover:text-white border border-sphera-border'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            {filteredItems.length > 6 && (
              <button
                type="button"
                onClick={() => setShowAll(prev => !prev)}
                className="hidden sm:inline-block text-xs font-semibold text-sphera-green hover:underline cursor-pointer transition-colors shrink-0"
              >
                {showAll ? 'Réduire' : 'Voir tout'}
              </button>
            )}
          </div>
        </div>

        {/* Unified Récents Grid */}
        <>
          {showSkeleton ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 px-4 sm:px-0">
              {[1, 2, 3, 4, 5, 6].map(idx => (
                <div key={idx} className="sphera-card p-5 block rounded-2xl animate-pulse">
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-10 h-10 rounded-lg bg-sphera-surface-2" />
                    <div className="flex gap-2">
                      <div className="w-7 h-7 rounded-lg bg-sphera-surface-2" />
                      <div className="w-7 h-7 rounded-lg bg-sphera-surface-2" />
                    </div>
                  </div>
                  <div className="h-4 bg-sphera-surface-2 rounded w-3/4 mb-2" />
                  <div className="h-3 bg-sphera-surface-2/60 rounded w-1/2 mb-4" />
                  <div className="flex items-center justify-between pt-2 border-t border-sphera-border/40">
                    <div className="h-3 bg-sphera-surface-2 rounded w-20" />
                    <div className="h-4 bg-sphera-surface-2 rounded w-16" />
                  </div>
                </div>
              ))}
            </div>
          ) : displayedItems.length === 0 ? (
            recentFilter === 'all' ? (
              <div className="space-y-4 mx-4 sm:mx-0">
                <div className="p-6 sm:p-8 bg-sphera-surface-2 rounded-2xl border border-sphera-border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
                  <div className="space-y-1.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-sphera-green font-semibold">
                      <Lightning className="w-3.5 h-3.5" weight="fill" />
                      Démarre en 30 secondes
                    </span>
                    <h3 className="text-base sm:text-lg font-bold text-white">
                      Pas de cours sous la main ? Teste Sphera en 1 clic
                    </h3>
                    <p className="text-xs sm:text-sm text-sphera-text-muted max-w-lg">
                      Explore un exemple interactif complet (fiche, quiz, flashcards et podcast audio) sans consommer ton quota, ou prends ton cahier en photo.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <Link
                      to="/demo"
                      className="h-10 px-4 rounded-xl bg-sphera-green text-black font-semibold text-xs inline-flex items-center gap-1.5 hover:brightness-110 transition"
                    >
                      <Lightning className="w-4 h-4" weight="fill" />
                      <span>Voir la démo (0 quota)</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleScanPhotoClick()}
                      className="h-10 px-4 rounded-xl bg-sphera-surface border border-sphera-border hover:border-sphera-green/40 text-white font-medium text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Camera className="w-4 h-4 text-sphera-green" />
                      <span>Photo cahier</span>
                    </button>
                  </div>
                </div>

                <ReferralCard compact />
              </div>
            ) : (
              <div className="text-center p-10 bg-sphera-surface-2 rounded-2xl border border-sphera-border mx-4 sm:mx-0">
                <BookOpen className="w-11 h-11 text-sphera-green/50 mx-auto mb-3" />
                <p className="text-white font-medium mb-1">
                  Aucun élément dans cette catégorie
                </p>
                <p className="text-sm text-sphera-text-muted">
                  Essayez un autre filtre ou créez un nouveau contenu ci-dessus.
                </p>
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 px-4 sm:px-0">
              {displayedItems.map(item => {
                const itemTitle = item.title || item.resource_title || (item._type === 'chat' ? 'Discussion' : `Session #${item.id}`)
                const itemSubtitle = item._type === 'chat'
                  ? (item.messages?.length ? `${item.messages.length} message(s)` : 'Discussion libre')
                  : `Extrait de ${item.source_filename || 'document'}`
                const toolCount = Array.isArray(item.tool_types) ? item.tool_types.length : 0
                const toolLabels: Record<string, string> = {
                  fiche: 'Fiche',
                  quiz: 'Quiz',
                  flashcards: 'Cartes',
                  mindmap: 'Schéma',
                  audio: 'Audio',
                }
                const itemBadge = item._type === 'chat'
                  ? 'Chat'
                  : item._type === 'annale'
                    ? 'Annale'
                    : toolCount === 1
                      ? (toolLabels[item.tool_types[0]] || item.tool_types[0])
                      : toolCount > 1
                        ? `${toolCount} outils`
                        : 'Cours'
                const isInProgress = item._type !== 'chat' && hasSessionInProgress(item.id)

                return (
                  <Link 
                    key={`${item._type}-${item.id}`} 
                    to={getItemPath(item)}
                    className="sphera-card p-5 group hover:-translate-y-0.5 hover:border-sphera-border/80 hover:bg-sphera-surface-2 transition-all block rounded-2xl"
                  >
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2">
                        <div className="w-10 h-10 rounded-lg bg-sphera-bg border border-sphera-border flex items-center justify-center shrink-0">
                          {getItemIcon(item._type)}
                        </div>
                        {item.subject?.name && (
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 ring-2 ring-sphera-bg shadow-xs"
                            style={{ backgroundColor: item.subject.color || '#22c55e' }}
                            title={`Matière : ${item.subject.name}`}
                            aria-label={`Matière : ${item.subject.name}`}
                          />
                        )}
                        {isInProgress && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sphera-green/15 text-sphera-green border border-sphera-green/30">
                            <span className="w-1.5 h-1.5 rounded-full bg-sphera-green" />
                            En cours
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        {item._type !== 'chat' && (
                          <button
                            type="button"
                            onClick={(e) => handleShareClick(e, item)}
                            className="p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors cursor-pointer"
                            title="Partager"
                          >
                            <Share2 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setItemToDelete({
                              id: item.id,
                              type: item._type,
                              title: itemTitle
                            });
                          }}
                          className="p-1.5 rounded-lg text-sphera-text-muted hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                          title="Supprimer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <ArrowRight className="w-4 h-4 text-sphera-text-muted opacity-0 group-hover:opacity-100 transition-opacity ml-1" />
                      </div>
                    </div>
                    <h3 className="text-white font-medium mb-1 line-clamp-1">{itemTitle}</h3>
                    <p className="text-xs text-sphera-text-muted mb-4 line-clamp-1">{itemSubtitle}</p>
                    
                    <div className="flex items-center justify-between text-xs text-sphera-text-muted">
                      <span className="flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5" />
                        {new Date(item.updatedAt || item.updated_at || item.created_at || item.createdAt || Date.now()).toLocaleDateString('fr-FR')}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[11px] font-medium uppercase tracking-wider border ${
                        item._type === 'chat'
                          ? 'bg-sky-500/10 border-sky-500/30 text-sky-400'
                          : item._type === 'annale'
                            ? 'bg-orange-500/10 border-orange-500/30 text-orange-400'
                            : 'bg-sphera-surface border-sphera-border text-white/80'
                      }`}>
                        {itemBadge}
                      </span>
                    </div>
                  </Link>
                )
              })}
            </div>
          )}

          {/* Button Voir plus (+6) */}
          {!showAll && filteredItems.length > displayLimit && (
            <div className="flex justify-center mt-8 px-4 sm:px-0">
              <button
                type="button"
                onClick={() => setDisplayLimit(prev => prev + 6)}
                className="px-6 py-2.5 rounded-full border border-sphera-border bg-sphera-surface hover:bg-sphera-surface-2 text-white text-xs font-semibold transition-all shadow-sm hover:border-sphera-green/40 cursor-pointer"
              >
                Voir plus (+{Math.min(6, filteredItems.length - displayLimit)})
              </button>
            </div>
          )}
        </>
      </main>

      <DeleteConfirmModal
        isOpen={Boolean(itemToDelete)}
        setIsOpen={(open) => {
          if (!open) setItemToDelete(null)
        }}
        onConfirm={handleDeleteConfirm}
        title={itemToDelete?.type === 'annale' ? "Supprimer l'annale ?" : itemToDelete?.type === 'chat' ? "Supprimer la discussion ?" : "Supprimer la session ?"}
        description="Cette action est irréversible. Toutes les données associées seront définitivement supprimées."
      />

      <WelcomeOnboardingModal
        isOpen={showOnboarding}
        firstName={user?.first_name || user?.username}
        onDismiss={dismissOnboarding}
        onFileCaptured={handleFileSelect}
        onOpenImport={() => navigate('/create')}
        onOpenDemo={() => navigate('/demo')}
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
