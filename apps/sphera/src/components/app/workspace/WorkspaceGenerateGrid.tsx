import { useTranslation } from 'react-i18next'
import {
  BookOpen,
  Cards,
  FadersHorizontal,
  FileText,
  GitFork,
  Lightning,
  Note,
  Plus,
  Question,
  Spinner,
  Waveform,
} from '@phosphor-icons/react'
import type { ToolType } from '../../../services/spheraApi'

interface WorkspaceGenerateGridProps {
  isAnnale: boolean
  generatingAnnaleMode: 'rapide' | 'complete' | null
  isGeneratingTool: boolean
  generatingToolType: string | null
  hasFlashcards: boolean
  hasQuiz: boolean
  onGenerateAnnale: (mode: 'rapide' | 'complete') => void
  onNoteTileClick: () => void
  onOpenTool: (tool: ToolType) => void
  onOpenSettingsTab: (tab: 'generation' | 'tools') => void
  onOpenScopeModal: (toolType: 'quiz' | 'flashcards') => void
}

export function WorkspaceGenerateGrid({
  isAnnale,
  generatingAnnaleMode,
  isGeneratingTool,
  generatingToolType,
  hasFlashcards,
  hasQuiz,
  onGenerateAnnale,
  onNoteTileClick,
  onOpenTool,
  onOpenSettingsTab,
  onOpenScopeModal,
}: WorkspaceGenerateGridProps) {
  const { t } = useTranslation('study')
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <span className="text-xs font-semibold uppercase tracking-wider text-white">
          {t('workspace.generateGrid.title')}
        </span>
        <span className="text-[11px] text-sphera-text-muted">{t('workspace.generateGrid.subtitle')}</span>
      </div>

      {isAnnale ? (
        /* Annale Mode: 3 Dedicated Artefacts */
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {/* 1. Correction Rapide */}
          <button
            type="button"
            onClick={() => onGenerateAnnale('rapide')}
            disabled={generatingAnnaleMode !== null}
            className="flex flex-col justify-between p-3.5 rounded-xl border border-sphera-border bg-sphera-surface-2/60 hover:bg-sphera-surface-2 hover:border-amber-500/40 transition-all text-left group cursor-pointer"
          >
            <div className="flex items-center justify-between w-full mb-2">
              <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
                <Lightning weight="duotone" className="w-4 h-4 text-amber-400" />
              </div>
              {generatingAnnaleMode === 'rapide' ? (
                <Spinner className="w-4 h-4 text-amber-400 animate-spin" />
              ) : (
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400">
                  {t('workspace.generateGrid.annaleRapideBadge')}
                </span>
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-white group-hover:text-amber-300 transition-colors">
                {t('workspace.generateGrid.annaleRapideTitle')}
              </p>
              <p className="text-[11px] text-sphera-text-muted mt-0.5">
                {t('workspace.generateGrid.annaleRapideDesc')}
              </p>
            </div>
          </button>

          {/* 2. Correction Complète */}
          <button
            type="button"
            onClick={() => onGenerateAnnale('complete')}
            disabled={generatingAnnaleMode !== null}
            className="flex flex-col justify-between p-3.5 rounded-xl border border-sphera-border bg-sphera-surface-2/60 hover:bg-sphera-surface-2 hover:border-cyan-500/40 transition-all text-left group cursor-pointer"
          >
            <div className="flex items-center justify-between w-full mb-2">
              <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center shrink-0">
                <BookOpen weight="duotone" className="w-4 h-4 text-cyan-400" />
              </div>
              {generatingAnnaleMode === 'complete' ? (
                <Spinner className="w-4 h-4 text-cyan-400 animate-spin" />
              ) : (
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
                  {t('workspace.generateGrid.annaleCompleteBadge')}
                </span>
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-white group-hover:text-cyan-300 transition-colors">
                {t('workspace.generateGrid.annaleCompleteTitle')}
              </p>
              <p className="text-[11px] text-sphera-text-muted mt-0.5">
                {t('workspace.generateGrid.annaleCompleteDesc')}
              </p>
            </div>
          </button>

          {/* 3. Notes / Brouillon */}
          <button
            type="button"
            onClick={onNoteTileClick}
            className="flex flex-col justify-between p-3.5 rounded-xl border border-sphera-border bg-sphera-surface-2/60 hover:bg-sphera-surface-2 hover:border-yellow-500/40 transition-all text-left group cursor-pointer"
          >
            <div className="flex items-center justify-between w-full mb-2">
              <div className="w-8 h-8 rounded-lg bg-yellow-500/10 border border-yellow-500/20 flex items-center justify-center shrink-0">
                <Note weight="duotone" className="w-4 h-4 text-yellow-400" />
              </div>
              <Plus className="w-4 h-4 text-sphera-text-muted group-hover:text-yellow-400 transition-colors" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white group-hover:text-yellow-300 transition-colors">
                {t('workspace.generateGrid.annaleNotesTitle')}
              </p>
              <p className="text-[11px] text-sphera-text-muted mt-0.5">
                {t('workspace.generateGrid.annaleNotesDesc')}
              </p>
            </div>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {/* 1. Podcast */}
          <div
            className={`flex items-center justify-between gap-1.5 p-2 rounded-xl border border-sphera-border bg-sphera-surface-2/60 hover:bg-sphera-surface-2 hover:border-purple-500/40 transition-all group ${isGeneratingTool ? 'opacity-60' : ''}`}
          >
            <button
              type="button"
              onClick={() => onOpenTool('audio')}
              disabled={isGeneratingTool}
              className="flex items-center gap-2.5 min-w-0 flex-1 p-1 rounded-lg text-left disabled:cursor-not-allowed"
            >
              <div className="w-8 h-8 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center shrink-0">
                <Waveform weight="duotone" className="w-4 h-4 text-purple-400" />
              </div>
              <span className="text-xs sm:text-sm font-semibold text-white truncate">
                {t('workspace.toolsShort.audio')}
              </span>
            </button>
            {generatingToolType === 'audio' ? (
              <Spinner className="w-4 h-4 text-purple-400 animate-spin shrink-0 mr-1" />
            ) : (
              <button
                type="button"
                onClick={() => onOpenSettingsTab('generation')}
                className="p-1.5 rounded-lg text-sphera-text-muted hover:text-purple-400 hover:bg-sphera-surface transition-colors shrink-0"
                title={t('workspace.generateGrid.aiPrefsTooltip')}
                aria-label={t('workspace.generateGrid.aiPrefsAriaAudio')}
              >
                <FadersHorizontal className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* 2. Résumé (Fiche) */}
          <div
            className={`flex items-center justify-between gap-1.5 p-2 rounded-xl border border-sphera-border bg-sphera-surface-2/60 hover:bg-sphera-surface-2 hover:border-cyan-500/40 transition-all group ${isGeneratingTool ? 'opacity-60' : ''}`}
          >
            <button
              type="button"
              onClick={() => onOpenTool('fiche')}
              disabled={isGeneratingTool}
              className="flex items-center gap-2.5 min-w-0 flex-1 p-1 rounded-lg text-left disabled:cursor-not-allowed"
            >
              <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center shrink-0">
                <FileText weight="duotone" className="w-4 h-4 text-cyan-400" />
              </div>
              <span className="text-xs sm:text-sm font-semibold text-white truncate">
                {t('workspace.toolsShort.fiche')}
              </span>
            </button>
            {generatingToolType === 'fiche' ? (
              <Spinner className="w-4 h-4 text-cyan-400 animate-spin shrink-0 mr-1" />
            ) : (
              <button
                type="button"
                onClick={() => onOpenSettingsTab('generation')}
                className="p-1.5 rounded-lg text-sphera-text-muted hover:text-cyan-400 hover:bg-sphera-surface transition-colors shrink-0"
                title={t('workspace.generateGrid.aiPrefsTooltip')}
                aria-label={t('workspace.generateGrid.aiPrefsAriaFiche')}
              >
                <FadersHorizontal className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* 3. Flashcards */}
          <div
            className={`flex items-center justify-between gap-1.5 p-2 rounded-xl border border-sphera-border bg-sphera-surface-2/60 hover:bg-sphera-surface-2 hover:border-orange-500/40 transition-all group ${isGeneratingTool ? 'opacity-60' : ''}`}
          >
            <button
              type="button"
              onClick={() => onOpenTool('flashcards')}
              disabled={isGeneratingTool}
              className="flex items-center gap-2.5 min-w-0 flex-1 p-1 rounded-lg text-left disabled:cursor-not-allowed"
            >
              <div className="w-8 h-8 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center shrink-0">
                <Cards weight="duotone" className="w-4 h-4 text-orange-400" />
              </div>
              <span className="text-xs sm:text-sm font-semibold text-white truncate">
                {t('workspace.toolsShort.flashcards')}
              </span>
            </button>
            {generatingToolType === 'flashcards' ? (
              <Spinner className="w-4 h-4 text-orange-400 animate-spin shrink-0 mr-1" />
            ) : (
              <div className="flex items-center gap-1 shrink-0">
                {hasFlashcards && (
                  <button
                    type="button"
                    onClick={() => onOpenScopeModal('flashcards')}
                    className="p-1.5 rounded-lg text-sphera-text-muted hover:text-orange-400 hover:bg-sphera-surface transition-colors shrink-0"
                    title={t('workspace.generateGrid.chapterFlashcardsTooltip')}
                    aria-label={t('workspace.generateGrid.chapterFlashcardsTooltip')}
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenSettingsTab('tools')}
                  className="p-1.5 rounded-lg text-sphera-text-muted hover:text-orange-400 hover:bg-sphera-surface transition-colors shrink-0"
                  title={t('workspace.generateGrid.quizFlashcardsSettingsTooltip')}
                  aria-label={t('workspace.generateGrid.quizFlashcardsSettingsAria')}
                >
                  <FadersHorizontal className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {/* 4. Quiz */}
          <div
            className={`flex items-center justify-between gap-1.5 p-2 rounded-xl border border-sphera-border bg-sphera-surface-2/60 hover:bg-sphera-surface-2 hover:border-rose-500/40 transition-all group ${isGeneratingTool ? 'opacity-60' : ''}`}
          >
            <button
              type="button"
              onClick={() => onOpenTool('quiz')}
              disabled={isGeneratingTool}
              className="flex items-center gap-2.5 min-w-0 flex-1 p-1 rounded-lg text-left disabled:cursor-not-allowed"
            >
              <div className="w-8 h-8 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center justify-center shrink-0">
                <Question weight="duotone" className="w-4 h-4 text-rose-400" />
              </div>
              <span className="text-xs sm:text-sm font-semibold text-white truncate">
                {t('workspace.toolsShort.quiz')}
              </span>
            </button>
            {generatingToolType === 'quiz' ? (
              <Spinner className="w-4 h-4 text-rose-400 animate-spin shrink-0 mr-1" />
            ) : (
              <div className="flex items-center gap-1 shrink-0">
                {hasQuiz && (
                  <button
                    type="button"
                    onClick={() => onOpenScopeModal('quiz')}
                    className="p-1.5 rounded-lg text-sphera-text-muted hover:text-rose-400 hover:bg-sphera-surface transition-colors shrink-0"
                    title={t('workspace.generateGrid.chapterQuizTooltip')}
                    aria-label={t('workspace.generateGrid.chapterQuizTooltip')}
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenSettingsTab('tools')}
                  className="p-1.5 rounded-lg text-sphera-text-muted hover:text-rose-400 hover:bg-sphera-surface transition-colors shrink-0"
                  title={t('workspace.generateGrid.quizFlashcardsSettingsTooltip')}
                  aria-label={t('workspace.generateGrid.quizSettingsAria')}
                >
                  <FadersHorizontal className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {/* 5. Notes */}
          <button
            type="button"
            onClick={onNoteTileClick}
            className="flex items-center justify-between p-3 rounded-xl border border-sphera-border bg-sphera-surface-2/60 hover:bg-sphera-surface-2 hover:border-yellow-500/40 transition-all text-left group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-yellow-500/10 border border-yellow-500/20 flex items-center justify-center shrink-0">
                <Note weight="duotone" className="w-4 h-4 text-yellow-400" />
              </div>
              <span className="text-xs sm:text-sm font-semibold text-white truncate">
                {t('workspace.generateGrid.notesTile')}
              </span>
            </div>
            <Plus className="w-4 h-4 text-sphera-text-muted group-hover:text-yellow-400 transition-colors shrink-0" />
          </button>

          {/* 6. Mindmap */}
          <div
            className={`flex items-center justify-between gap-1.5 p-2 rounded-xl border border-sphera-border bg-sphera-surface-2/60 hover:bg-sphera-surface-2 hover:border-emerald-500/40 transition-all group ${isGeneratingTool ? 'opacity-60' : ''}`}
          >
            <button
              type="button"
              onClick={() => onOpenTool('mindmap')}
              disabled={isGeneratingTool}
              className="flex items-center gap-2.5 min-w-0 flex-1 p-1 rounded-lg text-left disabled:cursor-not-allowed"
            >
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                <GitFork weight="duotone" className="w-4 h-4 text-emerald-400" />
              </div>
              <span className="text-xs sm:text-sm font-semibold text-white truncate">
                {t('workspace.toolsShort.mindmap')}
              </span>
            </button>
            {generatingToolType === 'mindmap' ? (
              <Spinner className="w-4 h-4 text-emerald-400 animate-spin shrink-0 mr-1" />
            ) : (
              <button
                type="button"
                onClick={() => onOpenSettingsTab('generation')}
                className="p-1.5 rounded-lg text-sphera-text-muted hover:text-emerald-400 hover:bg-sphera-surface transition-colors shrink-0"
                title={t('workspace.generateGrid.aiPrefsTooltip')}
                aria-label={t('workspace.generateGrid.aiPrefsAriaMindmap')}
              >
                <FadersHorizontal className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
