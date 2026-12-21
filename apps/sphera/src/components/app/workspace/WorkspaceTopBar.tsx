import { useTranslation } from 'react-i18next'
import {
  ArrowLeft,
  CalendarCheck,
  ChatCircle,
  Check,
  CheckCircle,
  Columns,
  Eye,
  FileCode,
  ArrowsOut as Maximize2,
  Note,
  ShareNetwork,
  Spinner,
  Trash,
  X,
} from '@phosphor-icons/react'
import { SubjectPickerPill } from '../../planner/SubjectPickerPill'
import type { ActiveWorkspaceView } from '../StudyWorkspacePanel'

interface WorkspaceTopBarProps {
  activeView: ActiveWorkspaceView | null
  isToolView: boolean
  isAnnale: boolean
  sessionId?: string | number | null
  subjectId?: number | null
  chatHistoryLength: number
  onOpenChat: () => void
  onOpenShare?: () => void
  onOpenDelete?: () => void
  onReturnToDashboard: () => void
  noteText: string
  noteViewMode: 'preview' | 'edit'
  onSetNoteViewMode: (mode: 'preview' | 'edit') => void
  saveSuccessLocal: boolean
  isSavingNoteLocal: boolean
  onSaveCurrentNote: () => void
  setHeaderSlotEl: (el: HTMLDivElement | null) => void
  setProgressSlotEl: (el: HTMLDivElement | null) => void
  isPdfExpanded?: boolean
  onTogglePdfExpanded?: () => void
  pendingTodayTask: { id: number; label: string } | null
  milestoneTaskId: number | null
  completingTaskId: number | null
  onCompleteTodayTask: () => void
  panelFeedback: { message: string; type: 'success' | 'info' | 'error' } | null
}

export function WorkspaceTopBar({
  activeView,
  isToolView,
  isAnnale,
  sessionId,
  subjectId = null,
  chatHistoryLength,
  onOpenChat,
  onOpenShare,
  onOpenDelete,
  onReturnToDashboard,
  noteText,
  noteViewMode,
  onSetNoteViewMode,
  saveSuccessLocal,
  isSavingNoteLocal,
  onSaveCurrentNote,
  setHeaderSlotEl,
  setProgressSlotEl,
  isPdfExpanded = false,
  onTogglePdfExpanded,
  pendingTodayTask,
  milestoneTaskId,
  completingTaskId,
  onCompleteTodayTask,
  panelFeedback,
}: WorkspaceTopBarProps) {
  const { t } = useTranslation('study')
  const wordCount = noteText.trim() ? noteText.trim().split(/\s+/).length : 0
  return (
    <>
      <div className="h-14 border-b border-sphera-border flex items-center justify-between gap-2 px-3 sm:px-4 bg-sphera-surface-2/80 backdrop-blur-md shrink-0 z-20">
        <div className="flex items-center gap-2 shrink-0">
          {activeView === null ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenChat}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-sphera-surface hover:bg-sphera-surface-2 border border-sphera-border text-sphera-green hover:border-sphera-green/40 transition-colors shadow-xs"
                title={t('workspace.topBar.openQaTooltip')}
              >
                <ChatCircle weight="duotone" className="w-4 h-4" />
                <span>{t('workspace.views.qaShort')}</span>
                {chatHistoryLength > 0 && (
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-sphera-green/20 text-sphera-green font-mono">
                    {chatHistoryLength}
                  </span>
                )}
              </button>
              {sessionId && (
                <SubjectPickerPill
                  compact
                  value={subjectId}
                  sessionId={sessionId}
                  sessionType={isAnnale ? 'annale' : 'session'}
                />
              )}
              {onOpenShare && (
                <button
                  type="button"
                  onClick={onOpenShare}
                  className="p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors"
                  title={t('workspace.topBar.shareTooltip')}
                >
                  <ShareNetwork className="w-4 h-4" />
                </button>
              )}
              {onOpenDelete && (
                <button
                  type="button"
                  onClick={onOpenDelete}
                  className="p-1.5 rounded-lg text-red-500/60 hover:text-red-500 hover:bg-red-500/10 transition-colors"
                  title={t('workspace.topBar.deleteTooltip')}
                >
                  <Trash className="w-4 h-4" />
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={onReturnToDashboard}
              className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-medium text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors cursor-pointer shrink-0"
              title={t('workspace.topBar.backTooltip')}
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="sm:hidden">{t('workspace.topBar.toolsMobile')}</span>
              <span className="hidden sm:inline">{t('workspace.topBar.backDesktop')}</span>
            </button>
          )}
        </div>

        {/* Dynamic Center/Right Slot for Active Tool Header */}
        {isToolView &&
          (activeView?.type === 'note' ? (
            <div className="flex-1 flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <Note weight="duotone" className="w-4 h-4 text-yellow-400 shrink-0 hidden sm:block" />
                <span className="text-xs sm:text-sm font-semibold text-white truncate">{activeView.title}</span>
                <span className="text-[11px] text-sphera-text-muted hidden md:inline shrink-0">
                  {t('workspace.topBar.wordCount', { count: wordCount })}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <div className="flex items-center p-0.5 rounded-lg bg-sphera-surface border border-sphera-border text-xs">
                  <button
                    type="button"
                    onClick={() => onSetNoteViewMode('preview')}
                    className={`flex items-center gap-1 px-2 py-1 rounded-md transition-colors cursor-pointer ${
                      noteViewMode === 'preview'
                        ? 'bg-sphera-surface-2 text-white font-medium shadow-xs'
                        : 'text-sphera-text-muted hover:text-white'
                    }`}
                    title={t('workspace.topBar.previewTooltip')}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{t('workspace.topBar.previewLabel')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetNoteViewMode('edit')}
                    className={`flex items-center gap-1 px-2 py-1 rounded-md transition-colors cursor-pointer ${
                      noteViewMode === 'edit'
                        ? 'bg-sphera-surface-2 text-white font-medium shadow-xs'
                        : 'text-sphera-text-muted hover:text-white'
                    }`}
                    title={t('workspace.topBar.markdownTooltip')}
                  >
                    <FileCode className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{t('workspace.topBar.markdownLabel')}</span>
                  </button>
                </div>
                {saveSuccessLocal && (
                  <span className="hidden sm:flex items-center gap-1 text-xs text-sphera-green font-medium animate-in fade-in">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                )}
                <button
                  type="button"
                  disabled={isSavingNoteLocal || !activeView.artefactId}
                  onClick={onSaveCurrentNote}
                  className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-sphera-green text-black font-semibold text-xs rounded-lg hover:bg-green-400 transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {isSavingNoteLocal ? (
                    <Spinner className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5 sm:hidden" />
                  )}
                  <span className="hidden sm:inline">
                    {isSavingNoteLocal ? t('workspace.topBar.saving') : t('workspace.topBar.save')}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div ref={setHeaderSlotEl} className="flex-1 flex items-center justify-between gap-2 min-w-0" />
          ))}

        {activeView?.type === 'chat' && (
          <div className="flex-1 flex items-center justify-center min-w-0">
            <span className="text-xs font-semibold text-white/90 truncate flex items-center gap-1.5">
              <ChatCircle weight="duotone" className="w-4 h-4 text-sphera-green shrink-0" />
              <span>{t('workspace.views.qaTitle')}</span>
            </span>
          </div>
        )}

        {onTogglePdfExpanded && (
          <button
            type="button"
            onClick={onTogglePdfExpanded}
            className="hidden md:inline-flex items-center justify-center p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors shrink-0 cursor-pointer"
            title={isPdfExpanded ? t('workspace.topBar.hideDocTooltip') : t('workspace.topBar.showDocTooltip')}
            aria-label={isPdfExpanded ? t('workspace.topBar.hideDocAria') : t('workspace.topBar.showDocAria')}
          >
            {isPdfExpanded ? <Maximize2 className="w-4 h-4" /> : <Columns className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Thin contextual progress bar slot directly anchored under Top Bar */}
      {isToolView && <div ref={setProgressSlotEl} className="w-full shrink-0 z-20" />}

      {/* Contextual "Séance du jour" Planner Bar + Soft Auto-Completion Prompt */}
      {pendingTodayTask && (
        <div
          className={`px-3 sm:px-4 py-2 border-b flex items-center justify-between gap-2.5 shrink-0 z-10 transition-colors ${
            milestoneTaskId === pendingTodayTask.id
              ? 'bg-sphera-green/15 border-sphera-green/35'
              : 'bg-sphera-surface-2/60 border-sphera-border/60'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <CalendarCheck weight="duotone" className="w-4 h-4 text-sphera-green shrink-0" />
            <span className="text-xs text-white/90 truncate">
              {milestoneTaskId === pendingTodayTask.id ? (
                <strong className="text-sphera-green">{t('workspace.topBar.plannerCongrats')}</strong>
              ) : (
                <span className="text-sphera-green font-semibold">{t('workspace.topBar.plannerToday')}</span>
              )}
              <span>{pendingTodayTask.label}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={onCompleteTodayTask}
            disabled={completingTaskId === pendingTodayTask.id}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all shrink-0 cursor-pointer disabled:opacity-50 ${
              milestoneTaskId === pendingTodayTask.id
                ? 'bg-sphera-green hover:bg-sphera-green-hover text-black shadow-sm'
                : 'bg-sphera-surface hover:bg-sphera-green hover:text-black border border-sphera-green/35 text-sphera-green'
            }`}
          >
            {completingTaskId === pendingTodayTask.id ? (
              <Spinner className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCircle weight="fill" className="w-3.5 h-3.5" />
            )}
            <span>
              {milestoneTaskId === pendingTodayTask.id
                ? t('workspace.topBar.plannerValidate')
                : t('workspace.topBar.plannerMarkDone')}
            </span>
          </button>
        </div>
      )}

      {/* Dynamic Panel Feedback Toast */}
      {panelFeedback && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-sphera-surface-2/95 border border-sphera-border shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-top-2 text-xs pointer-events-none">
          {panelFeedback.type === 'success' && <Check className="w-3.5 h-3.5 text-sphera-green shrink-0" />}
          {panelFeedback.type === 'info' && <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0" />}
          {panelFeedback.type === 'error' && <X className="w-3.5 h-3.5 text-red-400 shrink-0" />}
          <span className="font-medium text-white">{panelFeedback.message}</span>
        </div>
      )}
    </>
  )
}
