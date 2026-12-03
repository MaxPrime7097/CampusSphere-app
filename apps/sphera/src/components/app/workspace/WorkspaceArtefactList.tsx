import { useTranslation } from 'react-i18next'
import {
  BookOpen,
  Cards,
  CaretRight,
  ChatCircle,
  Check,
  DotsThreeVertical,
  Exam,
  FileText,
  Funnel,
  GitFork,
  Lightning,
  Note,
  PencilSimple,
  Question,
  Spinner,
  Trash,
  Waveform,
} from '@phosphor-icons/react'
import type { ArtefactItem, ToolType } from '../../../services/spheraApi'
import type { ActiveWorkspaceView } from '../StudyWorkspacePanel'

export type WorkspaceFilterType = 'all' | 'fiche' | 'quiz' | 'flashcards' | 'note' | 'audio' | 'mindmap'

const TOOL_COLORS: Record<ToolType, string> = {
  audio: '#a855f7',
  fiche: '#06b6d4',
  flashcards: '#f97316',
  quiz: '#f43f5e',
  mindmap: '#10b981',
}

interface WorkspaceArtefactListProps {
  activeFilter: WorkspaceFilterType
  onSetActiveFilter: (filter: WorkspaceFilterType) => void
  showFilterDropdown: boolean
  onToggleFilterDropdown: () => void
  onCloseFilterDropdown: () => void
  hasDirectAnnaleCorrection: boolean
  generatingAnnaleMode: 'rapide' | 'complete' | null
  generatingToolType: string | null
  generatingChapterArtefact: { type: 'quiz' | 'flashcards'; chapter: string } | null
  generatedTools: ToolType[]
  sessionContent: any
  artefacts: ArtefactItem[]
  chatHistoryLength: number
  menuOpenId: number | null
  onSetMenuOpenId: (id: number | null) => void
  editingArtefactId: number | null
  editingTitle: string
  onSetEditingArtefactId: (id: number | null) => void
  onSetEditingTitle: (title: string) => void
  readToolProgress: (
    toolType: 'quiz' | 'flashcards',
    artefactId?: number | string,
    fallbackTotal?: number
  ) => { current: number; total: number } | null
  onSelectView: (view: ActiveWorkspaceView) => void
  onOpenArtefact: (art: ArtefactItem) => void
  onRenameArtefact: (id: number, newTitle: string) => void
  onDeleteArtefact: (id: number) => void
  showPanelFeedback: (message: string, type?: 'success' | 'info' | 'error', duration?: number) => void
}

export function WorkspaceArtefactList({
  activeFilter,
  onSetActiveFilter,
  showFilterDropdown,
  onToggleFilterDropdown,
  onCloseFilterDropdown,
  hasDirectAnnaleCorrection,
  generatingAnnaleMode,
  generatingToolType,
  generatingChapterArtefact,
  generatedTools,
  sessionContent,
  artefacts,
  chatHistoryLength,
  menuOpenId,
  onSetMenuOpenId,
  editingArtefactId,
  editingTitle,
  onSetEditingArtefactId,
  onSetEditingTitle,
  readToolProgress,
  onSelectView,
  onOpenArtefact,
  onRenameArtefact,
  onDeleteArtefact,
  showPanelFeedback,
}: WorkspaceArtefactListProps) {
  const { t } = useTranslation('study')
  const toolLabels: Record<ToolType, string> = {
    audio: t('workspace.toolsShort.audio'),
    fiche: t('workspace.toolsShort.fiche'),
    flashcards: t('workspace.toolsShort.flashcards'),
    quiz: t('workspace.toolsShort.quiz'),
    mindmap: t('workspace.toolsShort.mindmap'),
  }
  const isAnnaleFilter = activeFilter === ('annale' as any)
  const filteredArtefacts = artefacts.filter(
    (art) =>
      activeFilter === 'all' ||
      activeFilter === art.type ||
      (isAnnaleFilter && (art.type === 'annale_rapide' || art.type === 'annale_complete'))
  )
  const filteredTools = generatedTools.filter((t) => activeFilter === 'all' || activeFilter === t)

  return (
    <div className="space-y-3 pt-2">
      <div className="flex items-center justify-between px-1">
        <span className="text-xs font-semibold uppercase tracking-wider text-white">
          {t('workspace.artefactList.title')}
        </span>
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sphera-surface-2 text-sphera-text-muted border border-sphera-border">
            {(activeFilter === 'all' && chatHistoryLength > 0 ? 1 : 0) +
              filteredTools.length +
              filteredArtefacts.length +
              (hasDirectAnnaleCorrection && (activeFilter === 'all' || isAnnaleFilter) ? 1 : 0) +
              (generatingToolType &&
              !generatedTools.includes(generatingToolType as ToolType) &&
              (activeFilter === 'all' || activeFilter === generatingToolType)
                ? 1
                : 0) +
              (generatingAnnaleMode && (activeFilter === 'all' || isAnnaleFilter) ? 1 : 0) +
              (generatingChapterArtefact &&
              (activeFilter === 'all' || activeFilter === generatingChapterArtefact.type)
                ? 1
                : 0)}
          </span>

          {/* Filter Menu Toggle */}
          <div className="relative">
            <button
              type="button"
              onClick={onToggleFilterDropdown}
              className={`p-1.5 rounded-lg border transition-colors ${
                activeFilter !== 'all'
                  ? 'bg-sphera-green/15 text-sphera-green border-sphera-green/30'
                  : 'text-sphera-text-muted hover:text-white border-sphera-border bg-sphera-surface-2/60'
              }`}
              title={t('workspace.artefactList.filterTooltip')}
            >
              <Funnel className="w-3.5 h-3.5" />
            </button>

            {showFilterDropdown && (
              <div className="absolute right-0 top-full mt-1.5 w-44 p-1.5 rounded-xl border border-sphera-border bg-sphera-surface-2 shadow-2xl z-30 text-xs animate-in fade-in zoom-in-95 duration-150 space-y-0.5">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase text-sphera-text-muted tracking-wider">
                  {t('workspace.artefactList.filterHeader')}
                </div>
                {[
                  { id: 'all', label: t('workspace.artefactList.filters.all') },
                  { id: 'annale', label: t('workspace.artefactList.filters.annale') },
                  { id: 'fiche', label: t('workspace.artefactList.filters.fiche') },
                  { id: 'quiz', label: t('workspace.artefactList.filters.quiz') },
                  { id: 'flashcards', label: t('workspace.artefactList.filters.flashcards') },
                  { id: 'note', label: t('workspace.artefactList.filters.note') },
                  { id: 'audio', label: t('workspace.artefactList.filters.audio') },
                  { id: 'mindmap', label: t('workspace.artefactList.filters.mindmap') },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSetActiveFilter(item.id as any)
                      onCloseFilterDropdown()
                    }}
                    className={`flex items-center justify-between w-full px-2 py-1.5 rounded-lg text-left transition-colors ${
                      activeFilter === item.id
                        ? 'bg-sphera-surface text-sphera-green font-medium'
                        : 'text-white/80 hover:bg-sphera-surface/60 hover:text-white'
                    }`}
                  >
                    <span>{item.label}</span>
                    {activeFilter === item.id && <Check className="w-3.5 h-3.5 text-sphera-green" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Corrigé de l'annale direct item in Mes outils */}
      {hasDirectAnnaleCorrection && (activeFilter === 'all' || isAnnaleFilter) && (
        <button
          type="button"
          onClick={() => onSelectView({ type: 'annale', title: t('workspace.artefactList.directAnnaleTitle') })}
          className="flex items-center gap-3 p-3 rounded-xl border border-sphera-border bg-sphera-surface-2/60 hover:bg-sphera-surface-2 transition-all text-left w-full group mb-2"
        >
          <div className="w-8 h-8 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center shrink-0">
            <Exam weight="duotone" className="w-4 h-4 text-orange-400" />
          </div>
          <div className="flex-1 min-w-0">
            <span className="text-sm font-semibold text-white block truncate">
              {t('workspace.artefactList.directAnnaleTitle')}
            </span>
            <span className="text-[11px] text-sphera-text-muted">
              {t('workspace.artefactList.directAnnaleDesc')}
            </span>
          </div>
          <CaretRight className="w-4 h-4 text-sphera-text-muted group-hover:text-white transition-colors" />
        </button>
      )}

      {/* Generating Annale mode indicator */}
      {generatingAnnaleMode && (activeFilter === 'all' || isAnnaleFilter) && (
        <div className="flex items-center gap-3 p-3 rounded-xl border border-sphera-border bg-sphera-surface-2/60 w-full animate-pulse mb-2">
          <div className="w-8 h-8 rounded-lg bg-sphera-surface flex items-center justify-center shrink-0">
            <Spinner className="w-4 h-4 text-sphera-green animate-spin" />
          </div>
          <div className="flex-1 min-w-0">
            <span className="text-sm font-semibold text-white truncate block">
              {generatingAnnaleMode === 'rapide'
                ? t('workspace.views.annaleRapideTitle')
                : t('workspace.views.annaleCompleteTitle')}
            </span>
            <span className="text-[11px] text-sphera-text-muted">
              {t('workspace.artefactList.generatingAnnaleDesc')}
            </span>
          </div>
        </div>
      )}

      {/* Discussion Q&A item in Mes outils */}
      {(activeFilter === 'all' || activeFilter === ('chat' as any)) && (
        <button
          type="button"
          onClick={() => onSelectView({ type: 'chat', title: t('workspace.views.qaTitle') })}
          className="flex items-center gap-3 p-3 rounded-xl border border-sphera-border bg-sphera-surface-2/60 hover:bg-sphera-surface-2 hover:border-sphera-green/40 transition-all text-left w-full group mb-2 cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-sphera-green/10 border border-sphera-green/20 flex items-center justify-center shrink-0">
            <ChatCircle weight="duotone" className="w-4 h-4 text-sphera-green" />
          </div>
          <div className="flex-1 min-w-0">
            <span className="text-sm font-semibold text-white block truncate">{t('workspace.views.qaTitle')}</span>
            <span className="text-[11px] text-sphera-text-muted">
              {chatHistoryLength > 0
                ? t('workspace.artefactList.qaDescCount', { count: chatHistoryLength })
                : t('workspace.artefactList.qaDescEmpty')}
            </span>
          </div>
          <CaretRight className="w-4 h-4 text-sphera-text-muted group-hover:text-white transition-colors" />
        </button>
      )}

      {filteredTools.map((tool) => {
        const getToolIcon = () => {
          switch (tool) {
            case 'audio':
              return <Waveform weight="duotone" className="w-4 h-4 text-purple-400" />
            case 'fiche':
              return <FileText weight="duotone" className="w-4 h-4 text-cyan-400" />
            case 'flashcards':
              return <Cards weight="duotone" className="w-4 h-4 text-orange-400" />
            case 'quiz':
              return <Question weight="duotone" className="w-4 h-4 text-rose-400" />
            case 'mindmap':
              return <GitFork weight="duotone" className="w-4 h-4 text-emerald-400" />
            default:
              return null
          }
        }
        const fallbackTotal =
          tool === 'quiz'
            ? Array.isArray(sessionContent?.quiz?.questions)
              ? sessionContent.quiz.questions.length
              : 0
            : tool === 'flashcards'
              ? Array.isArray(sessionContent?.flashcards?.cartes)
                ? sessionContent.flashcards.cartes.length
                : 0
              : 0
        const toolProg =
          tool === 'quiz' || tool === 'flashcards' ? readToolProgress(tool, undefined, fallbackTotal) : null
        const progPct =
          toolProg && toolProg.total > 0 ? Math.min(100, Math.round((toolProg.current / toolProg.total) * 100)) : 0

        return (
          <button
            key={tool}
            type="button"
            onClick={() => onSelectView({ type: tool, title: toolLabels[tool] })}
            className="flex items-center gap-3 p-3 rounded-xl border border-sphera-border bg-sphera-surface-2/60 hover:bg-sphera-surface-2 transition-all text-left w-full group mb-2 cursor-pointer"
          >
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border"
              style={{ backgroundColor: `${TOOL_COLORS[tool]}15`, borderColor: `${TOOL_COLORS[tool]}30` }}
            >
              {getToolIcon()}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-white truncate">{toolLabels[tool]}</span>
                {toolProg && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-sphera-green/15 text-sphera-green border border-sphera-green/30 shrink-0">
                    {t('workspace.artefactList.inProgressBadge', {
                      current: toolProg.current,
                      totalPart: toolProg.total ? `/${toolProg.total}` : '',
                    })}
                  </span>
                )}
              </div>
              {toolProg && toolProg.total > 0 && (
                <div className="mt-1.5 h-1 w-full max-w-[160px] bg-sphera-bg rounded-full overflow-hidden">
                  <div className="h-full bg-sphera-green rounded-full transition-all" style={{ width: `${progPct}%` }} />
                </div>
              )}
            </div>
            <CaretRight className="w-4 h-4 text-sphera-text-muted group-hover:text-white transition-colors shrink-0" />
          </button>
        )
      })}

      {generatingToolType && !generatedTools.includes(generatingToolType as ToolType) && (
        <div className="flex items-center gap-3 p-3 rounded-xl border border-sphera-border bg-sphera-surface-2/60 w-full animate-pulse mb-2">
          <div className="w-8 h-8 rounded-lg bg-sphera-surface flex items-center justify-center shrink-0">
            <Spinner className="w-4 h-4 text-sphera-green animate-spin" />
          </div>
          <span className="text-sm text-sphera-text-muted">{t('workspace.artefactList.generatingTool')}</span>
        </div>
      )}

      {generatingChapterArtefact &&
        (activeFilter === 'all' || activeFilter === generatingChapterArtefact.type) && (
          <div className="flex items-center gap-3 p-3 rounded-xl border border-sphera-border bg-sphera-surface-2/60 w-full animate-pulse mb-2">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border"
              style={{
                backgroundColor: generatingChapterArtefact.type === 'quiz' ? '#f43f5e15' : '#f9731615',
                borderColor: generatingChapterArtefact.type === 'quiz' ? '#f43f5e30' : '#f9731630',
              }}
            >
              <Spinner className="w-4 h-4 text-sphera-green animate-spin" />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-sm font-semibold text-white truncate block">
                {generatingChapterArtefact.type === 'quiz'
                  ? t('workspace.toolsShort.quiz')
                  : t('workspace.toolsShort.flashcards')}{' '}
                - {generatingChapterArtefact.chapter}
              </span>
              <span className="text-[11px] text-sphera-text-muted">
                {t('workspace.artefactList.creatingChapterArtefact')}
              </span>
            </div>
          </div>
        )}

      {filteredArtefacts.length === 0 &&
      filteredTools.length === 0 &&
      (!hasDirectAnnaleCorrection || (activeFilter !== 'all' && !isAnnaleFilter)) &&
      (!generatingToolType || (activeFilter !== 'all' && activeFilter !== generatingToolType)) &&
      (!generatingAnnaleMode || (activeFilter !== 'all' && !isAnnaleFilter)) &&
      (!generatingChapterArtefact ||
        (activeFilter !== 'all' && activeFilter !== generatingChapterArtefact.type)) &&
      (activeFilter !== 'all' || chatHistoryLength === 0) ? (
        <div className="p-6 rounded-2xl border border-dashed border-sphera-border bg-sphera-surface/40 text-center">
          <p className="text-xs text-sphera-text-muted">{t('workspace.artefactList.emptyTitle')}</p>
          <p className="text-[11px] text-sphera-text-muted/70 mt-1">
            {t('workspace.artefactList.emptyDesc')}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredArtefacts.map((art) => {
            const getIcon = () => {
              switch (art.type) {
                case 'quiz':
                  return <Question weight="duotone" className="w-4 h-4 text-rose-400" />
                case 'flashcards':
                  return <Cards weight="duotone" className="w-4 h-4 text-orange-400" />
                case 'audio':
                  return <Waveform weight="duotone" className="w-4 h-4 text-purple-400" />
                case 'mindmap':
                  return <GitFork weight="duotone" className="w-4 h-4 text-emerald-400" />
                case 'note':
                  return <Note weight="duotone" className="w-4 h-4 text-yellow-400" />
                case 'annale_rapide':
                  return <Lightning weight="duotone" className="w-4 h-4 text-amber-400" />
                case 'annale_complete':
                  return <BookOpen weight="duotone" className="w-4 h-4 text-cyan-400" />
                default:
                  return <FileText weight="duotone" className="w-4 h-4 text-cyan-400" />
              }
            }

            const getBadgeBg = () => {
              switch (art.type) {
                case 'quiz':
                  return 'bg-rose-500/10 border-rose-500/20'
                case 'flashcards':
                  return 'bg-orange-500/10 border-orange-500/20'
                case 'audio':
                  return 'bg-purple-500/10 border-purple-500/20'
                case 'mindmap':
                  return 'bg-emerald-500/10 border-emerald-500/20'
                case 'note':
                  return 'bg-yellow-500/10 border-yellow-500/20'
                case 'annale_rapide':
                  return 'bg-amber-500/10 border-amber-500/20'
                case 'annale_complete':
                  return 'bg-cyan-500/10 border-cyan-500/20'
                default:
                  return 'bg-cyan-500/10 border-cyan-500/20'
              }
            }

            return (
              <div
                key={art.id}
                onClick={() => onOpenArtefact(art)}
                className="group relative flex items-center justify-between p-3 rounded-xl border border-sphera-border bg-sphera-surface-2/50 hover:bg-sphera-surface-2 hover:border-sphera-border/90 transition-all cursor-pointer shadow-xs"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${getBadgeBg()}`}>
                    {getIcon()}
                  </div>

                  <div className="min-w-0 flex-1">
                    {editingArtefactId === art.id ? (
                      <input
                        type="text"
                        value={editingTitle}
                        onChange={(e) => onSetEditingTitle(e.target.value)}
                        onBlur={() => {
                          if (editingTitle.trim() && editingTitle.trim() !== art.title) {
                            onRenameArtefact(art.id, editingTitle.trim())
                            showPanelFeedback(t('workspace.feedback.toolRenamed'), 'success')
                          }
                          onSetEditingArtefactId(null)
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            if (editingTitle.trim() && editingTitle.trim() !== art.title) {
                              onRenameArtefact(art.id, editingTitle.trim())
                              showPanelFeedback(t('workspace.feedback.toolRenamed'), 'success')
                            }
                            onSetEditingArtefactId(null)
                          } else if (e.key === 'Escape') {
                            onSetEditingArtefactId(null)
                          }
                        }}
                        autoFocus
                        onClick={(e) => e.stopPropagation()}
                        className="w-full text-xs bg-sphera-surface border border-sphera-green rounded px-2 py-1 text-white focus:outline-none"
                      />
                    ) : (
                      (() => {
                        const artFallbackTotal =
                          art.type === 'quiz'
                            ? Array.isArray(art.content?.questions)
                              ? art.content.questions.length
                              : 0
                            : art.type === 'flashcards'
                              ? Array.isArray(art.content?.cartes)
                                ? art.content.cartes.length
                                : 0
                              : 0
                        const artProg =
                          art.type === 'quiz' || art.type === 'flashcards'
                            ? readToolProgress(art.type, art.id, artFallbackTotal)
                            : null
                        const artProgPct =
                          artProg && artProg.total > 0
                            ? Math.min(100, Math.round((artProg.current / artProg.total) * 100))
                            : 0
                        return (
                          <>
                            <div className="flex items-center gap-2 min-w-0">
                              <p className="text-xs sm:text-sm font-semibold text-white truncate">{art.title}</p>
                              {artProg && (
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-sphera-green/15 text-sphera-green border border-sphera-green/30 shrink-0">
                                  {t('workspace.artefactList.inProgressBadge', {
                                    current: artProg.current,
                                    totalPart: artProg.total ? `/${artProg.total}` : '',
                                  })}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-sphera-text-muted truncate mt-0.5">
                              {art.subtitle ||
                                (art.targetChapter
                                  ? t('workspace.artefactList.chapterSubtitle', { chapter: art.targetChapter })
                                  : t('workspace.artefactList.generatedBySphera'))}
                            </p>
                            {artProg && artProg.total > 0 && (
                              <div className="mt-1.5 h-1 w-full max-w-[160px] bg-sphera-bg rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-sphera-green rounded-full transition-all"
                                  style={{ width: `${artProgPct}%` }}
                                />
                              </div>
                            )}
                          </>
                        )
                      })()
                    )}
                  </div>
                </div>

                {/* Three dots menu */}
                <div className="relative shrink-0 ml-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onSetMenuOpenId(menuOpenId === art.id ? null : art.id)
                    }}
                    className="p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors opacity-70 group-hover:opacity-100"
                  >
                    <DotsThreeVertical weight="bold" className="w-4 h-4" />
                  </button>

                  {menuOpenId === art.id && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute right-0 top-full mt-1 w-32 p-1 rounded-xl border border-sphera-border bg-sphera-surface-2 shadow-2xl z-30 text-xs animate-in fade-in zoom-in-95 duration-150"
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onSetMenuOpenId(null)
                          onSetEditingArtefactId(art.id)
                          onSetEditingTitle(art.title)
                        }}
                        className="flex items-center gap-2 w-full px-2.5 py-1.5 rounded-lg text-left text-white/90 hover:bg-sphera-surface transition-colors"
                      >
                        <PencilSimple className="w-3.5 h-3.5" />
                        <span>{t('workspace.artefactList.rename')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onSetMenuOpenId(null)
                          onDeleteArtefact(art.id)
                          showPanelFeedback(t('workspace.feedback.toolDeleted'), 'info')
                        }}
                        className="flex items-center gap-2 w-full px-2.5 py-1.5 rounded-lg text-left text-red-400 hover:bg-red-500/10 transition-colors"
                      >
                        <Trash className="w-3.5 h-3.5" />
                        <span>{t('workspace.artefactList.delete')}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
