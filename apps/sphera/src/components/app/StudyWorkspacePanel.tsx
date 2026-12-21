import React, { useState, useRef, useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ChatCircle } from '@phosphor-icons/react'
import { SpheraSettingsModal } from '../settings/SpheraSettingsModal'
import { ChapterFicheView } from './ChapterFicheView'
import { FicheView, QuizView, FlashcardsView, MindmapView, AudioSummaryView, AnnaleView } from './ResultViews'
import { AiMessageItem } from './AiMessageItem'
import { COMMANDS, type Command } from './commandMenuData'
import { isTextEnglish } from '../../utils/detectLanguage'
import {
  createArtefact,
  correctAnnale,
  togglePlannerTask,
  type ArtefactItem,
  type ChatThreadItem,
  type ToolType,
} from '../../services/spheraApi'
import {
  updateSessionDetailCache,
  usePlannerTodayQuery,
  invalidateSpheraPlanner,
} from '../../hooks/useSpheraQueries'
import { usePodcastPlayer, podcastStore } from '../../utils/podcastPlayerStore'
import { GenerateScopeModal } from './GenerateScopeModal'
import { detectChaptersFromText, type DetectedChapter } from '../../utils/extractChapters'
import type { WorkspaceSlots } from './workspaceSlots'
import { WorkspaceTopBar } from './workspace/WorkspaceTopBar'
import { WorkspaceGenerateGrid } from './workspace/WorkspaceGenerateGrid'
import { WorkspaceArtefactList, type WorkspaceFilterType } from './workspace/WorkspaceArtefactList'
import { WorkspaceNoteEditor } from './workspace/WorkspaceNoteEditor'
import { WorkspaceChatComposer } from './workspace/WorkspaceChatComposer'
import { NewThreadModal } from './workspace/NewThreadModal'

export interface ActiveWorkspaceView {
  type: 'fiche' | 'quiz' | 'flashcards' | 'mindmap' | 'audio' | 'note' | 'annale' | 'chapitres' | 'chat'
  title: string
  artefactId?: number
}

interface StudyWorkspacePanelProps {
  sessionId?: string | number | null
  documentTitle: string
  sessionContent: any
  artefacts: ArtefactItem[]
  threads: ChatThreadItem[]
  activeThreadId?: number | null
  onSelectThread: (threadId: number) => void
  onCreateThread: (title: string) => void
  onDeleteThread?: (threadId: number) => void
  chatHistory: any[]
  isChatting: boolean
  onSendMessage: (question: string) => void
  onStopChat: () => void
  onEditMessage?: (index: number, newQuestion: string) => void
  onRegenerateResponse?: (index: number) => void
  isGeneratingTool?: boolean
  generatingToolType?: string | null
  onGenerateTool: (toolType: ToolType) => Promise<void>
  onDeleteArtefact: (id: number) => void
  onRenameArtefact: (id: number, newTitle: string) => void
  onNewNote: () => Promise<any> | void
  onSaveNote: (id: number, text: string) => void
  onGenerateChapterQuiz: (chapterTitle: string, chapterSummary: string) => void
  onGenerateChapterFlashcards: (chapterTitle: string, chapterSummary: string) => void
  onRegenerateFiche: () => void
  isRegeneratingFiche?: boolean
  isGeneratingArtefact?: boolean
  generatingChapterArtefact?: { type: 'quiz' | 'flashcards'; chapter: string } | null
  isPdfExpanded?: boolean
  onTogglePdfExpanded?: () => void
  rawAnnale?: any
  onOpenShare?: () => void
  onOpenDelete?: () => void
  onArtefactCreated?: (artefact: ArtefactItem) => void
  onCreateNoteWithContent?: (title: string, text: string) => Promise<void>
  extractedText?: string
  initialTool?: ToolType | null
  subjectId?: number | null
}

export function StudyWorkspacePanel({
  sessionId,
  documentTitle,
  sessionContent,
  artefacts,
  activeThreadId,
  onCreateThread,
  chatHistory,
  isChatting,
  onSendMessage,
  onStopChat,
  onEditMessage,
  onRegenerateResponse,
  isGeneratingTool = false,
  generatingToolType = null,
  onGenerateTool,
  onDeleteArtefact,
  onRenameArtefact,
  onNewNote,
  onSaveNote,
  onGenerateChapterQuiz,
  onGenerateChapterFlashcards,
  onRegenerateFiche,
  isRegeneratingFiche = false,
  isGeneratingArtefact = false,
  generatingChapterArtefact = null,
  isPdfExpanded = false,
  onTogglePdfExpanded,
  rawAnnale,
  onOpenShare,
  onOpenDelete,
  onArtefactCreated,
  onCreateNoteWithContent,
  extractedText = '',
  initialTool = null,
  subjectId = null,
}: StudyWorkspacePanelProps) {
  const { t } = useTranslation('study')
  // Scope modal state for Quiz and Flashcards
  const [scopeModal, setScopeModal] = useState<{ isOpen: boolean; toolType: 'quiz' | 'flashcards' }>({
    isOpen: false,
    toolType: 'quiz',
  })

  // Synchronized chapters: sync with Résumé (fiche) if generated, otherwise extract client-side
  const detectedChapters: DetectedChapter[] = useMemo(() => {
    const ficheChapitres = sessionContent?.fiche_content?.chapitres || sessionContent?.fiche?.chapitres
    if (Array.isArray(ficheChapitres) && ficheChapitres.length > 0) {
      return ficheChapitres.map((c: any, idx: number) => ({
        id: c.id || `chap-${idx + 1}`,
        numero: c.numero ?? idx + 1,
        titre: c.titre,
        resume: c.resume || c.titre,
      }))
    }
    return detectChaptersFromText(extractedText || sessionContent?.extracted_text || '')
  }, [sessionContent, extractedText])

  const podcast = usePodcastPlayer()

  // Pause podcast if switching to a different session
  useEffect(() => {
    if (podcast.isActive && podcast.sessionId && podcast.sessionId !== sessionId) {
      podcastStore.pause()
    }
  }, [sessionId, podcast.sessionId, podcast.isActive])

  const isAnnale = Boolean(
    rawAnnale ||
      sessionContent?.sections ||
      sessionContent?.corrections ||
      sessionContent?.mode ||
      sessionContent?.isAnnaleWorkspace ||
      artefacts.some((a) => a.type === 'annale_rapide' || a.type === 'annale_complete')
  )

  const hasDirectAnnaleCorrection = Boolean(
    (sessionContent?.sections && sessionContent.sections.length > 0) ||
      (sessionContent?.corrections && sessionContent.corrections.length > 0) ||
      (rawAnnale?.sections && rawAnnale.sections.length > 0) ||
      (rawAnnale?.corrections && rawAnnale.corrections.length > 0) ||
      (rawAnnale?.content?.sections && rawAnnale.content.sections.length > 0) ||
      (rawAnnale?.content?.corrections && rawAnnale.content.corrections.length > 0)
  )

  // Active view: default to AnnaleView ONLY if there is already a direct correction, otherwise null (dashboard)
  const [activeView, setActiveView] = useState<ActiveWorkspaceView | null>(() =>
    isAnnale && hasDirectAnnaleCorrection ? { type: 'annale', title: t('workspace.views.annaleDefault') } : null
  )

  // Auto-open requested tool when arriving from Planner (?tool=fiche|flashcards|quiz|mindmap|audio)
  const handledInitialToolRef = useRef<string | null>(null)
  useEffect(() => {
    if (!initialTool || !sessionContent) return
    const key = `${sessionId ?? ''}:${initialTool}`
    if (handledInitialToolRef.current === key) return

    const validTools: ToolType[] = ['fiche', 'quiz', 'flashcards', 'mindmap', 'audio']
    if (!validTools.includes(initialTool)) return

    const hasFiche = Boolean(sessionContent?.fiche_content || sessionContent?.fiche)
    const hasToolContent = initialTool === 'fiche' ? hasFiche : Boolean(sessionContent?.[initialTool])
    const matchingArtefact = artefacts.find((a) => a.type === initialTool)

    const titles: Record<ToolType, string> = {
      fiche: t('workspace.toolTitles.fiche'),
      quiz: t('workspace.toolTitles.quiz'),
      flashcards: t('workspace.toolTitles.flashcards'),
      mindmap: t('workspace.toolTitles.mindmap'),
      audio: t('workspace.toolTitles.audio'),
    }

    if (hasToolContent) {
      handledInitialToolRef.current = key
      setActiveView({ type: initialTool, title: titles[initialTool] })
    } else if (matchingArtefact) {
      handledInitialToolRef.current = key
      setActiveView({
        type: initialTool,
        title: matchingArtefact.title || titles[initialTool],
        artefactId: matchingArtefact.id,
      })
    } else if (initialTool === 'quiz' || initialTool === 'flashcards') {
      handledInitialToolRef.current = key
      setScopeModal({ isOpen: true, toolType: initialTool })
    }
  }, [initialTool, sessionId, sessionContent, artefacts, t])

  const [generatingAnnaleMode, setGeneratingAnnaleMode] = useState<'rapide' | 'complete' | null>(null)
  const [panelFeedback, setPanelFeedback] = useState<{
    message: string
    type: 'success' | 'info' | 'error'
  } | null>(null)
  const feedbackTimeoutRef = useRef<any>(null)
  const [justCreatedArtefact, setJustCreatedArtefact] = useState<ArtefactItem | null>(null)

  const showPanelFeedback = (
    message: string,
    type: 'success' | 'info' | 'error' = 'success',
    duration = 3000
  ) => {
    if (feedbackTimeoutRef.current) clearTimeout(feedbackTimeoutRef.current)
    setPanelFeedback({ message, type })
    feedbackTimeoutRef.current = setTimeout(() => {
      setPanelFeedback(null)
    }, duration)
  }

  const handleGenerateAnnale = async (mode: 'rapide' | 'complete') => {
    if (!sessionId) return
    const artType = mode === 'rapide' ? 'annale_rapide' : 'annale_complete'
    const existing = artefacts.find((a) => a.type === artType)
    if (existing) {
      setActiveView({
        type: 'annale',
        title: existing.title,
        artefactId: existing.id,
      })
      return
    }

    setGeneratingAnnaleMode(mode)
    try {
      if (rawAnnale || isAnnale) {
        try {
          const res = await correctAnnale(sessionId, mode)
          const updatedAnnale = res?.data ?? res
          if (updatedAnnale) {
            updateSessionDetailCache(sessionId, 'annale', () => updatedAnnale)
            if (typeof onGenerateTool === 'function') {
              onGenerateTool('annale' as any)
            }
            setActiveView({
              type: 'annale',
              title: mode === 'rapide' ? t('workspace.views.annaleRapideTitle') : t('workspace.views.annaleCompleteTitle'),
            })
            showPanelFeedback(
              mode === 'rapide'
                ? t('workspace.feedback.annaleRapideAvailable')
                : t('workspace.feedback.annaleCompleteAvailable'),
              'success'
            )
            return
          }
        } catch (annaleErr: any) {
          console.warn('[StudyWorkspacePanel] correctAnnale fallback to createArtefact:', annaleErr)
        }
      }

      const res = await createArtefact(sessionId, {
        type: artType,
        title: mode === 'rapide' ? t('workspace.views.annaleRapideTitle') : t('workspace.views.annaleCompleteTitle'),
        subtitle: mode === 'rapide' ? t('workspace.views.annaleRapideSubtitle') : t('workspace.views.annaleCompleteSubtitle'),
      })
      if (res?.data) {
        setJustCreatedArtefact(res.data)
        if (onArtefactCreated) {
          onArtefactCreated(res.data)
        }
        setActiveView({
          type: 'annale',
          title: res.data.title,
          artefactId: res.data.id,
        })
        showPanelFeedback(
          mode === 'rapide'
            ? t('workspace.feedback.annaleRapideAvailable')
            : t('workspace.feedback.annaleCompleteAvailable'),
          'success'
        )
      }
    } catch (err: any) {
      console.error("Erreur lors de la génération de l'annale:", err)
      showPanelFeedback(t('workspace.feedback.annaleError'), 'error')
    } finally {
      setGeneratingAnnaleMode(null)
    }
  }

  const handleCreateNoteFromAi = async (question: string, answer: string) => {
    const snippet = question.length > 35 ? question.slice(0, 35) + '…' : question
    const cleanTitle = t('workspace.noteFromAi.titlePrefix', { title: snippet })
    const noteBody = t('workspace.noteFromAi.body', { question, answer })

    if (onCreateNoteWithContent) {
      await onCreateNoteWithContent(cleanTitle, noteBody)
      return
    }

    if (!sessionId) return
    try {
      const res = await createArtefact(sessionId, {
        type: 'note',
        title: cleanTitle,
        subtitle: t('workspace.noteFromAi.subtitle'),
        content: { text: noteBody },
      })
      if (res?.data && onArtefactCreated) {
        onArtefactCreated(res.data)
      }
    } catch (err: any) {
      console.error('Erreur création note depuis chat:', err)
    }
  }

  // Settings modal
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsTab, setSettingsTab] = useState<
    'profile' | 'generation' | 'tools' | 'quota' | 'stats' | 'appearance'
  >('generation')

  const handleOpenSettingsTab = (tab: 'generation' | 'tools') => {
    setSettingsTab(tab)
    setSettingsOpen(true)
  }

  // Filter in "Mes outils"
  const [activeFilter, setActiveFilter] = useState<WorkspaceFilterType>('all')
  const [showFilterDropdown, setShowFilterDropdown] = useState(false)

  // Note editor local buffer, view mode ('preview' by default) & formatting
  const [noteText, setNoteText] = useState('')
  const [noteViewMode, setNoteViewMode] = useState<'preview' | 'edit'>('preview')
  const noteTextareaRef = useRef<HTMLTextAreaElement>(null)
  const [isSavingNoteLocal, setIsSavingNoteLocal] = useState(false)
  const [saveSuccessLocal, setSaveSuccessLocal] = useState(false)

  const handleNoteTileClick = async () => {
    setNoteText('')
    setNoteViewMode('edit')
    setActiveView({
      type: 'note',
      title: t('workspace.views.newNote'),
    })
    showPanelFeedback(t('workspace.feedback.newNoteReady'), 'success')
    try {
      const created = await (onNewNote() as any)
      if (created?.id) {
        setJustCreatedArtefact(created)
        setActiveView((prev) =>
          prev?.type === 'note' && !prev.artefactId
            ? {
                ...prev,
                title: created.title || t('workspace.views.newNote'),
                artefactId: created.id,
              }
            : prev
        )
      }
    } catch {
      // ignore
    }
  }

  const applyFormatting = (before: string, after = '') => {
    const textarea = noteTextareaRef.current
    if (!textarea) return
    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const selected = noteText.substring(start, end)
    const fallbackText = t('workspace.noteFromAi.defaultSelectedText')
    const replacement = `${before}${selected || fallbackText}${after}`
    const updated = noteText.substring(0, start) + replacement + noteText.substring(end)
    setNoteText(updated)
    setTimeout(() => {
      textarea.focus()
      textarea.setSelectionRange(
        start + before.length,
        start + before.length + (selected ? selected.length : fallbackText.length)
      )
    }, 0)
  }

  const handleSaveCurrentNote = async () => {
    if (!activeView?.artefactId) return
    setIsSavingNoteLocal(true)
    try {
      await onSaveNote(activeView.artefactId, noteText)
      setSaveSuccessLocal(true)
      showPanelFeedback(t('workspace.feedback.noteSaved'), 'success')
      setTimeout(() => setSaveSuccessLocal(false), 2000)
    } finally {
      setIsSavingNoteLocal(false)
    }
  }

  // Artefact renaming modal/state
  const [menuOpenId, setMenuOpenId] = useState<number | null>(null)
  const [editingArtefactId, setEditingArtefactId] = useState<number | null>(null)
  const [editingTitle, setEditingTitle] = useState('')

  // New thread create modal
  const [showNewThreadModal, setShowNewThreadModal] = useState(false)
  const [newThreadTitle, setNewThreadTitle] = useState('')

  // Chat input & Scroll to bottom handling
  const [chatMessage, setChatMessage] = useState('')
  const [showCommandMenu, setShowCommandMenu] = useState(false)
  const [commandFilter, setCommandFilter] = useState('')
  const [commandActiveIdx, setCommandActiveIdx] = useState(0)
  const chatInputRef = useRef<HTMLInputElement>(null)
  const mainScrollRef = useRef<HTMLDivElement>(null)
  const [showScrollBottom, setShowScrollBottom] = useState(false)

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTo({
        top: mainScrollRef.current.scrollHeight,
        behavior,
      })
    }
  }

  // Auto-scroll chat to bottom ONLY on entering chat view or switching active thread
  useEffect(() => {
    if (activeView?.type === 'chat') {
      const timer = setTimeout(() => {
        scrollToBottom('auto')
      }, 60)
      return () => clearTimeout(timer)
    }
  }, [activeView?.type, activeThreadId])

  const handleMainScroll = () => {
    if (!mainScrollRef.current || activeView?.type !== 'chat') {
      if (showScrollBottom) setShowScrollBottom(false)
      return
    }
    const { scrollTop, scrollHeight, clientHeight } = mainScrollRef.current
    const distanceFromBottom = scrollHeight - scrollTop - clientHeight
    setShowScrollBottom(distanceFromBottom > 120)
  }

  const handleOpenTool = (tool: ToolType) => {
    if (tool === 'quiz' || tool === 'flashcards') {
      const hasContent = sessionContent && sessionContent[tool]
      if (!hasContent) {
        setScopeModal({ isOpen: true, toolType: tool })
        return
      }
    }
    const hasContent = sessionContent && sessionContent[tool]
    if (hasContent) {
      const titles: Record<ToolType, string> = {
        fiche: t('workspace.toolTitles.fiche'),
        quiz: t('workspace.toolTitles.quiz'),
        flashcards: t('workspace.toolTitles.flashcards'),
        mindmap: t('workspace.toolTitles.mindmap'),
        audio: t('workspace.toolTitles.audio'),
      }
      setActiveView({ type: tool, title: titles[tool] || tool })
    } else {
      onGenerateTool(tool) // generates in background, shows in "Mes outils"
    }
  }

  const handleOpenArtefact = (art: ArtefactItem) => {
    if (art.type === 'note') {
      setNoteText(art.content?.text || '')
      setNoteViewMode('preview')
      setActiveView({
        type: 'note',
        title: art.title,
        artefactId: art.id,
      })
      return
    }
    if (art.type === 'annale_rapide' || art.type === 'annale_complete') {
      setActiveView({
        type: 'annale',
        title: art.title,
        artefactId: art.id,
      })
      return
    }
    setActiveView({
      type: art.type as any,
      title: art.title,
      artefactId: art.id,
    })
  }

  const handleSendChat = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const trimmed = chatMessage.trim()
    if (!trimmed || isChatting) return
    onSendMessage(trimmed)
    setChatMessage('')
    setShowCommandMenu(false)
    setActiveView({ type: 'chat', title: t('workspace.views.qaShort') })
    setTimeout(() => scrollToBottom('smooth'), 100)
  }

  const handleChatInputChange = (val: string) => {
    setChatMessage(val)
    const match = val.match(/@([a-zA-Z0-9_-]*)$/)
    if (match) {
      setShowCommandMenu(true)
      setCommandFilter('@' + match[1])
      setCommandActiveIdx(0)
    } else if (!val.includes('@') && showCommandMenu) {
      setShowCommandMenu(false)
    }
  }

  const handleCommandSelect = (cmd: Command) => {
    setShowCommandMenu(false)
    if (cmd.category === 'tool' && cmd.toolType) {
      setChatMessage('')
      handleOpenTool(cmd.toolType as ToolType)
      return
    }
    const isDocEn = isTextEnglish(sessionContent?.extracted_text || documentTitle)
    const templateToUse = isDocEn ? cmd.templateEn || cmd.template : cmd.template
    if (templateToUse) {
      setChatMessage((prev) => {
        const atIdx = prev.lastIndexOf('@')
        if (atIdx !== -1) {
          return prev.slice(0, atIdx) + templateToUse
        }
        return templateToUse || ''
      })
      setTimeout(() => chatInputRef.current?.focus(), 50)
    }
  }

  const handleChatKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (showCommandMenu) {
      const search = commandFilter.replace(/^@/, '').toLowerCase().trim()
      const filtered = COMMANDS.filter(
        (c) =>
          c.trigger.toLowerCase().includes(search) ||
          (c.aliases && c.aliases.some((a) => a.toLowerCase().includes(search))) ||
          c.label.toLowerCase().includes(search) ||
          c.description.toLowerCase().includes(search)
      )
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setCommandActiveIdx((i) => Math.min(i + 1, filtered.length - 1))
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setCommandActiveIdx((i) => Math.max(i - 1, 0))
        return
      }
      if (e.key === 'Enter') {
        e.preventDefault()
        if (filtered[commandActiveIdx]) {
          handleCommandSelect(filtered[commandActiveIdx])
        }
        return
      }
      if (e.key === 'Escape') {
        setShowCommandMenu(false)
        return
      }
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (!isChatting) {
        handleSendChat()
      }
    }
  }

  const activeArtefactObj = activeView?.artefactId
    ? artefacts.find((a) => a.id === activeView.artefactId) ||
      (justCreatedArtefact?.id === activeView.artefactId ? justCreatedArtefact : null)
    : null

  const generatedTools = (['fiche', 'quiz', 'flashcards', 'mindmap', 'audio'] as ToolType[]).filter(
    (t) => sessionContent && sessionContent[t] !== undefined
  )

  // Workspace portal slots for tool headers, thin progress bar, and fixed bottom action dock
  const [headerSlotEl, setHeaderSlotEl] = useState<HTMLDivElement | null>(null)
  const [progressSlotEl, setProgressSlotEl] = useState<HTMLDivElement | null>(null)
  const [footerSlotEl, setFooterSlotEl] = useState<HTMLDivElement | null>(null)

  const workspaceSlots: WorkspaceSlots = useMemo(
    () => ({
      headerSlot: headerSlotEl,
      progressSlot: progressSlotEl,
      footerSlot: footerSlotEl,
    }),
    [headerSlotEl, progressSlotEl, footerSlotEl]
  )

  const isToolView = activeView !== null && activeView.type !== 'chat'

  // Proactive Planner link: detect if this session has a pending task scheduled for today
  const { data: plannerToday } = usePlannerTodayQuery(Boolean(sessionId))
  const [completingTaskId, setCompletingTaskId] = useState<number | null>(null)
  const [milestoneTaskId, setMilestoneTaskId] = useState<number | null>(null)

  const pendingTodayTask = useMemo(() => {
    if (!sessionId || !plannerToday?.tasks?.length) return null
    const numericId = Number(sessionId)
    return (
      plannerToday.tasks.find((t) => !t.isDone && t.sessionId !== null && Number(t.sessionId) === numericId) || null
    )
  }, [sessionId, plannerToday])

  const handleStudyMilestone = () => {
    if (pendingTodayTask) {
      setMilestoneTaskId(pendingTodayTask.id)
    }
  }

  const handleCompleteTodayTask = async () => {
    if (!pendingTodayTask || completingTaskId === pendingTodayTask.id) return
    setCompletingTaskId(pendingTodayTask.id)
    try {
      await togglePlannerTask(pendingTodayTask.id, true)
      setMilestoneTaskId(null)
      invalidateSpheraPlanner()
      showPanelFeedback(t('workspace.feedback.plannerValidated'), 'success', 3200)
    } catch (err) {
      console.error('[StudyWorkspacePanel] Failed to complete planner task:', err)
      showPanelFeedback(t('workspace.feedback.plannerError'), 'error')
    } finally {
      setCompletingTaskId(null)
    }
  }

  const readToolProgress = (
    toolType: 'quiz' | 'flashcards',
    artefactId?: number | string,
    fallbackTotal?: number
  ): { current: number; total: number } | null => {
    try {
      const prefix = toolType === 'quiz' ? 'sphera_quiz_prog' : 'sphera_fc_prog'
      const raw = localStorage.getItem(`${prefix}_${sessionId || 'local'}_${artefactId || 'main'}`)
      if (!raw) return null
      const parsed = JSON.parse(raw)
      if (typeof parsed.currentIndex === 'number' && parsed.currentIndex > 0) {
        const total = typeof parsed.total === 'number' && parsed.total > 0 ? parsed.total : fallbackTotal || 0
        if (total > 0 && parsed.currentIndex >= total) return null
        return { current: parsed.currentIndex, total }
      }
    } catch {}
    return null
  }

  const handleReturnToDashboard = () => {
    if (activeView && (activeView.type === 'quiz' || activeView.type === 'flashcards')) {
      const prog = readToolProgress(activeView.type, activeView.artefactId)
      if (prog) {
        const totalPart = prog.total ? `/${prog.total}` : ''
        const label =
          activeView.type === 'quiz'
            ? t('workspace.feedback.quizProgressSaved', { current: prog.current + 1, totalPart })
            : t('workspace.feedback.flashcardsProgressSaved', { current: prog.current + 1, totalPart })
        showPanelFeedback(label, 'info', 2400)
      }
    }
    setActiveView(null)
  }

  const handleSaveInlineNote = async (title: string, text: string) => {
    if (onCreateNoteWithContent) {
      await onCreateNoteWithContent(title, text)
      showPanelFeedback(t('workspace.feedback.inlineNoteSaved'), 'success')
      return
    }
    if (!sessionId) return
    try {
      const res = await createArtefact(sessionId, {
        type: 'note',
        title,
        subtitle: t('workspace.noteFromAi.inlineSubtitle'),
        content: { text },
      })
      if (res?.data && onArtefactCreated) {
        onArtefactCreated(res.data)
      }
      showPanelFeedback(t('workspace.feedback.inlineNoteSaved'), 'success')
    } catch (err: any) {
      console.error('Erreur création note inline:', err)
      showPanelFeedback(t('workspace.feedback.inlineNoteError'), 'error')
    }
  }

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 bg-sphera-bg overflow-hidden relative">
      {/* ─── 1. TOP BAR ─── */}
      <WorkspaceTopBar
        activeView={activeView}
        isToolView={isToolView}
        isAnnale={isAnnale}
        sessionId={sessionId}
        subjectId={subjectId}
        chatHistoryLength={chatHistory.length}
        onOpenChat={() => setActiveView({ type: 'chat', title: t('workspace.views.qaTitle') })}
        onOpenShare={onOpenShare}
        onOpenDelete={onOpenDelete}
        onReturnToDashboard={handleReturnToDashboard}
        noteText={noteText}
        noteViewMode={noteViewMode}
        onSetNoteViewMode={setNoteViewMode}
        saveSuccessLocal={saveSuccessLocal}
        isSavingNoteLocal={isSavingNoteLocal}
        onSaveCurrentNote={handleSaveCurrentNote}
        setHeaderSlotEl={setHeaderSlotEl}
        setProgressSlotEl={setProgressSlotEl}
        isPdfExpanded={isPdfExpanded}
        onTogglePdfExpanded={onTogglePdfExpanded}
        pendingTodayTask={pendingTodayTask}
        milestoneTaskId={milestoneTaskId}
        completingTaskId={completingTaskId}
        onCompleteTodayTask={handleCompleteTodayTask}
        panelFeedback={panelFeedback}
      />

      {/* ─── 2. MAIN SCROLLABLE BODY ─── */}
      <div
        ref={mainScrollRef}
        onScroll={handleMainScroll}
        className="flex-1 overflow-y-auto min-h-0 custom-scrollbar p-4 sm:p-5 relative"
      >
        {activeView === null ? (
          /* DASHBOARD VIEW: "Générer" grid + "Mes outils" */
          <div className="max-w-3xl mx-auto space-y-6">
            <WorkspaceGenerateGrid
              isAnnale={isAnnale}
              generatingAnnaleMode={generatingAnnaleMode}
              isGeneratingTool={isGeneratingTool}
              generatingToolType={generatingToolType}
              hasFlashcards={Boolean(sessionContent?.flashcards)}
              hasQuiz={Boolean(sessionContent?.quiz)}
              onGenerateAnnale={handleGenerateAnnale}
              onNoteTileClick={handleNoteTileClick}
              onOpenTool={handleOpenTool}
              onOpenSettingsTab={handleOpenSettingsTab}
              onOpenScopeModal={(toolType) => setScopeModal({ isOpen: true, toolType })}
            />

            <WorkspaceArtefactList
              activeFilter={activeFilter}
              onSetActiveFilter={setActiveFilter}
              showFilterDropdown={showFilterDropdown}
              onToggleFilterDropdown={() => setShowFilterDropdown((v) => !v)}
              onCloseFilterDropdown={() => setShowFilterDropdown(false)}
              hasDirectAnnaleCorrection={hasDirectAnnaleCorrection}
              generatingAnnaleMode={generatingAnnaleMode}
              generatingToolType={generatingToolType}
              generatingChapterArtefact={generatingChapterArtefact}
              generatedTools={generatedTools}
              sessionContent={sessionContent}
              artefacts={artefacts}
              chatHistoryLength={chatHistory.length}
              menuOpenId={menuOpenId}
              onSetMenuOpenId={setMenuOpenId}
              editingArtefactId={editingArtefactId}
              editingTitle={editingTitle}
              onSetEditingArtefactId={setEditingArtefactId}
              onSetEditingTitle={setEditingTitle}
              readToolProgress={readToolProgress}
              onSelectView={setActiveView}
              onOpenArtefact={handleOpenArtefact}
              onRenameArtefact={onRenameArtefact}
              onDeleteArtefact={onDeleteArtefact}
              showPanelFeedback={showPanelFeedback}
            />
          </div>
        ) : (
          /* ACTIVE ITEM VIEW: Full content of the opened tool/artefact */
          <div
            className={`${activeView.type === 'mindmap' ? 'w-full h-full' : 'max-w-3xl mx-auto'} animate-in fade-in slide-in-from-bottom-2 duration-300`}
          >
            {activeView.type === 'note' && (
              <WorkspaceNoteEditor
                noteViewMode={noteViewMode}
                noteText={noteText}
                noteTextareaRef={noteTextareaRef}
                onSetNoteViewMode={setNoteViewMode}
                onChangeNoteText={setNoteText}
                onApplyFormatting={applyFormatting}
              />
            )}

            {activeView.type === 'fiche' &&
              (sessionContent?.fiche_content || sessionContent?.fiche ? (
                <ChapterFicheView
                  fiche={sessionContent?.fiche_content || sessionContent?.fiche}
                  sessionId={sessionId}
                  sessionType={isAnnale ? 'annale' : 'session'}
                  onGenerateChapterQuiz={onGenerateChapterQuiz}
                  onGenerateChapterFlashcards={onGenerateChapterFlashcards}
                  onRegenerateFiche={onRegenerateFiche}
                  onSaveNote={handleSaveInlineNote}
                  onAllChaptersMastered={handleStudyMilestone}
                  isRegenerating={isRegeneratingFiche}
                  isGeneratingItem={isGeneratingArtefact}
                  generatingChapterArtefact={generatingChapterArtefact}
                  workspaceSlots={workspaceSlots}
                />
              ) : (
                <FicheView content={sessionContent?.fiche} workspaceSlots={workspaceSlots} />
              ))}

            {activeView.type === 'quiz' && (
              <QuizView
                content={activeArtefactObj?.content || sessionContent?.quiz}
                sessionId={sessionId}
                sessionType={isAnnale ? 'annale' : 'session'}
                artefactId={activeView.artefactId}
                onPause={() => setActiveView(null)}
                onSaveNote={handleSaveInlineNote}
                onStudyComplete={handleStudyMilestone}
                workspaceSlots={workspaceSlots}
                onAskQuestion={(prompt) => {
                  onSendMessage(prompt)
                  setActiveView({ type: 'chat', title: t('workspace.views.qaTitle') })
                }}
              />
            )}

            {activeView.type === 'flashcards' && (
              <FlashcardsView
                content={activeArtefactObj?.content || sessionContent?.flashcards}
                sessionId={sessionId}
                sessionType={isAnnale ? 'annale' : 'session'}
                artefactId={activeView.artefactId}
                onPause={() => setActiveView(null)}
                onSaveNote={handleSaveInlineNote}
                onStudyComplete={handleStudyMilestone}
                workspaceSlots={workspaceSlots}
                onAskQuestion={(prompt) => {
                  onSendMessage(prompt)
                  setActiveView({ type: 'chat', title: t('workspace.views.qaTitle') })
                }}
              />
            )}

            {activeView.type === 'mindmap' && (
              <MindmapView
                content={activeArtefactObj?.content || sessionContent?.mindmap || sessionContent}
                sessionId={sessionId}
                sessionType={isAnnale ? 'annale' : 'session'}
                artefactId={activeView.artefactId}
                onGenerateBranchQuiz={(branchTitle, branchSummary) => {
                  onGenerateChapterQuiz(branchTitle, branchSummary)
                  showPanelFeedback(
                    t('workspace.feedback.branchQuizStarted', { branch: branchTitle }),
                    'info'
                  )
                }}
                onSaveNote={handleSaveInlineNote}
                workspaceSlots={workspaceSlots}
              />
            )}

            {activeView.type === 'audio' && (
              <AudioSummaryView
                content={activeArtefactObj?.content || sessionContent?.audio || sessionContent}
                sessionId={sessionId}
                workspaceSlots={workspaceSlots}
              />
            )}

            {activeView.type === 'annale' &&
              (activeArtefactObj?.content || rawAnnale || sessionContent) && (
                <AnnaleView
                  annale={
                    activeArtefactObj
                      ? {
                          ...(typeof activeArtefactObj.content === 'object' ? activeArtefactObj.content : {}),
                          mode:
                            activeArtefactObj.type === 'annale_rapide'
                              ? 'rapide'
                              : activeArtefactObj.content?.mode ||
                                (activeArtefactObj.type === 'annale_complete' ? 'complete' : undefined),
                          type: activeArtefactObj.type,
                        }
                      : rawAnnale || sessionContent
                  }
                  sessionId={sessionId}
                  sessionType={rawAnnale ? 'annale' : 'session'}
                  onSaveNote={handleSaveInlineNote}
                  workspaceSlots={workspaceSlots}
                  onAskQuestion={(prompt) => {
                    setActiveView({ type: 'chat', title: t('workspace.views.qaTitle') })
                    onSendMessage(prompt)
                  }}
                />
              )}

            {activeView.type === 'chat' && (
              <div className="flex flex-col gap-3 pb-6">
                {chatHistory.length === 0 ? (
                  <div className="text-center p-12 bg-sphera-surface-2 rounded-2xl border border-sphera-border">
                    <ChatCircle className="w-10 h-10 text-sphera-text-muted mx-auto mb-4 opacity-50" />
                    <p className="text-white font-medium mb-1">{t('workspace.chat.emptyTitle')}</p>
                    <p className="text-sm text-sphera-text-muted">
                      {t('workspace.chat.emptyDesc')}
                    </p>
                  </div>
                ) : (
                  chatHistory.map((msg, i) => (
                    <AiMessageItem
                      key={i}
                      index={i}
                      question={msg.question}
                      answer={msg.answer}
                      onEdit={onEditMessage || (() => {})}
                      onRegenerate={onRegenerateResponse || (() => {})}
                      onCreateNote={handleCreateNoteFromAi}
                      onSelectSuggestion={(sug) => {
                        onSendMessage(sug)
                        setTimeout(() => scrollToBottom('smooth'), 100)
                      }}
                      disabled={isChatting}
                    />
                  ))
                )}
                {/* Floating scroll to bottom button */}
                {showScrollBottom && (
                  <div className="sticky bottom-2 flex justify-center z-20 pointer-events-none pb-1">
                    <button
                      type="button"
                      onClick={() => scrollToBottom('smooth')}
                      className="pointer-events-auto flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-sphera-surface-2/95 border border-sphera-border text-white text-xs font-medium shadow-2xl hover:border-sphera-green/50 hover:bg-sphera-surface backdrop-blur-md animate-in fade-in slide-in-from-bottom-2 transition-all cursor-pointer"
                      title={t('workspace.chat.scrollBottomTooltip')}
                    >
                      <ArrowDown className="w-3.5 h-3.5 text-sphera-green" />
                      <span>{t('workspace.chat.latestMessages')}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ─── 3. BOTTOM AREA: Q&A CHAT INPUT (Dashboard/Chat) OR CONTEXTUAL TOOL FOOTER DOCK ─── */}
      <WorkspaceChatComposer
        isToolView={isToolView}
        activeViewType={activeView?.type}
        sessionId={sessionId}
        documentTitle={documentTitle}
        extractedText={sessionContent?.extracted_text}
        chatHistory={chatHistory}
        podcast={podcast}
        setFooterSlotEl={setFooterSlotEl}
        chatInputRef={chatInputRef}
        chatMessage={chatMessage}
        isChatting={isChatting}
        showCommandMenu={showCommandMenu}
        commandFilter={commandFilter}
        commandActiveIdx={commandActiveIdx}
        onSelectView={setActiveView}
        onChatInputChange={handleChatInputChange}
        onChatKeyDown={handleChatKeyDown}
        onSendChat={handleSendChat}
        onStopChat={onStopChat}
        onToggleCommandMenu={() => {
          if (showCommandMenu) {
            setShowCommandMenu(false)
          } else {
            setShowCommandMenu(true)
            setCommandFilter('')
            setCommandActiveIdx(0)
            chatInputRef.current?.focus()
          }
        }}
        onCloseCommandMenu={() => setShowCommandMenu(false)}
        onCommandSelect={handleCommandSelect}
        onSetChatMessage={setChatMessage}
      />

      {/* New thread modal (Bottom-sheet drawer on mobile, centered on desktop) */}
      <NewThreadModal
        isOpen={showNewThreadModal}
        newThreadTitle={newThreadTitle}
        onChangeTitle={setNewThreadTitle}
        onClose={() => setShowNewThreadModal(false)}
        onCreateThread={onCreateThread}
      />

      {/* Sphera Settings Modal directly reachable from tile settings icons */}
      <SpheraSettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        initialTab={settingsTab}
      />

      {/* Scope Modal for Quiz & Flashcards */}
      <GenerateScopeModal
        isOpen={scopeModal.isOpen}
        onClose={() => setScopeModal((prev) => ({ ...prev, isOpen: false }))}
        toolType={scopeModal.toolType}
        chapters={detectedChapters}
        onGenerateFull={() => {
          onGenerateTool(scopeModal.toolType)
          showPanelFeedback(
            scopeModal.toolType === 'quiz'
              ? t('workspace.feedback.fullQuizStarted')
              : t('workspace.feedback.fullFlashcardsStarted'),
            'info'
          )
        }}
        onGenerateChapter={(chapterTitle, chapterSummary) => {
          if (scopeModal.toolType === 'quiz') {
            onGenerateChapterQuiz(chapterTitle, chapterSummary)
          } else {
            onGenerateChapterFlashcards(chapterTitle, chapterSummary)
          }
        }}
        isGenerating={isGeneratingTool || isGeneratingArtefact}
      />
    </div>
  )
}
