import type { FormEvent, KeyboardEvent, RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { At as AtSign, Pause, Play, PaperPlaneTilt as Send, Square, Waveform, X } from '@phosphor-icons/react'
import { CommandMenu, type Command } from '../CommandMenu'
import { QuestionSuggestions } from '../QuestionSuggestions'
import { isTextEnglish } from '../../../utils/detectLanguage'
import { podcastStore, type usePodcastPlayer } from '../../../utils/podcastPlayerStore'
import type { ActiveWorkspaceView } from '../StudyWorkspacePanel'

function formatPodcastTime(secs: number) {
  if (isNaN(secs) || secs < 0) return '0:00'
  const m = Math.floor(secs / 60)
  const s = Math.floor(secs % 60)
  return `${m}:${s < 10 ? '0' : ''}${s}`
}

interface WorkspaceChatComposerProps {
  isToolView: boolean
  activeViewType?: ActiveWorkspaceView['type']
  sessionId?: string | number | null
  documentTitle: string
  extractedText?: string
  chatHistory: any[]
  podcast: ReturnType<typeof usePodcastPlayer>
  setFooterSlotEl: (el: HTMLDivElement | null) => void
  chatInputRef: RefObject<HTMLInputElement>
  chatMessage: string
  isChatting: boolean
  showCommandMenu: boolean
  commandFilter: string
  commandActiveIdx: number
  onSelectView: (view: ActiveWorkspaceView) => void
  onChatInputChange: (val: string) => void
  onChatKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void
  onSendChat: (e?: FormEvent) => void
  onStopChat: () => void
  onToggleCommandMenu: () => void
  onCloseCommandMenu: () => void
  onCommandSelect: (cmd: Command) => void
  onSetChatMessage: (msg: string) => void
}

export function WorkspaceChatComposer({
  isToolView,
  activeViewType,
  sessionId,
  documentTitle,
  extractedText,
  chatHistory,
  podcast,
  setFooterSlotEl,
  chatInputRef,
  chatMessage,
  isChatting,
  showCommandMenu,
  commandFilter,
  commandActiveIdx,
  onSelectView,
  onChatInputChange,
  onChatKeyDown,
  onSendChat,
  onStopChat,
  onToggleCommandMenu,
  onCloseCommandMenu,
  onCommandSelect,
  onSetChatMessage,
}: WorkspaceChatComposerProps) {
  const { t } = useTranslation('study')
  if (isToolView) {
    return (
      <>
        {/* Persistent Podcast Mini-Widget when audio plays in background inside another tool */}
        {podcast.isActive && podcast.sessionId === sessionId && activeViewType !== 'audio' && (
          <div className="shrink-0 w-full bg-sphera-surface-2/90 border-t border-sphera-border/70 px-3 py-2 sm:px-4 z-30 backdrop-blur-md">
            <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() =>
                  onSelectView({
                    type: 'audio',
                    title: podcast.title || t('workspace.composer.audioFallbackTitle'),
                  })
                }
                className="flex items-center gap-2 min-w-0 text-left hover:opacity-80 transition-opacity group cursor-pointer"
                title={t('workspace.composer.openAudioTooltip')}
              >
                <div className="w-6 h-6 rounded-md bg-purple-500/15 border border-purple-500/30 flex items-center justify-center shrink-0">
                  <Waveform className="w-3.5 h-3.5 text-purple-400" />
                </div>
                <span className="text-xs font-medium text-white truncate max-w-[180px] sm:max-w-md group-hover:text-purple-300 transition-colors">
                  {podcast.title}
                </span>
                <span className="text-[10px] text-sphera-text-muted font-mono shrink-0">
                  {podcast.audioUrl
                    ? `${formatPodcastTime(podcast.currentTime)} / ${formatPodcastTime(podcast.duration)}`
                    : `${podcast.currentTime}/${podcast.duration || 0}`}
                </span>
              </button>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => podcastStore.togglePlay()}
                  className="w-7 h-7 rounded-full bg-purple-500 text-black flex items-center justify-center shadow-md hover:brightness-110 active:scale-95 transition-all cursor-pointer"
                  title={
                    podcast.isPlaying
                      ? t('workspace.composer.pauseTooltip')
                      : t('workspace.composer.resumeTooltip')
                  }
                >
                  {podcast.isPlaying ? (
                    <Pause weight="fill" className="w-3.5 h-3.5" />
                  ) : (
                    <Play weight="fill" className="w-3.5 h-3.5 ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => podcastStore.close()}
                  className="p-1 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors cursor-pointer"
                  title={t('workspace.composer.closePlayerTooltip')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Contextual Footer Dock Slot (auto-hidden via empty:hidden when tool has no footer actions) */}
        <div
          ref={setFooterSlotEl}
          className="empty:hidden shrink-0 w-full bg-sphera-surface-2/95 border-t border-sphera-border px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-3 z-30 backdrop-blur-md"
        />
      </>
    )
  }

  return (
    <div className="shrink-0 w-full bg-sphera-surface-2/95 border-t border-sphera-border px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-3 z-30 backdrop-blur-md">
      {/* Question suggestions */}
      {sessionId && (
        <div className="max-w-3xl mx-auto mb-2">
          <QuestionSuggestions
            sessionId={sessionId}
            askedQuestions={chatHistory.map((m) => m.question)}
            onSelect={(q) => {
              onSetChatMessage(q)
              chatInputRef.current?.focus()
            }}
          />
        </div>
      )}

      {/* Persistent Podcast Mini-Widget */}
      {podcast.isActive && podcast.sessionId === sessionId && (
        <div className="max-w-3xl mx-auto mb-2.5">
          <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-sphera-surface/90 border border-sphera-border shadow-lg backdrop-blur-md animate-in fade-in slide-in-from-bottom-2 duration-300">
            {/* Left: Animated Icon + Title (clickable to return to podcast view) */}
            <button
              type="button"
              onClick={() =>
                onSelectView({
                  type: 'audio',
                  title: podcast.title || t('workspace.composer.audioFallbackTitle'),
                })
              }
              className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-80 transition-opacity group cursor-pointer"
              title={t('workspace.composer.openAudioTooltip')}
            >
              <div className="w-7 h-7 rounded-lg bg-purple-500/15 border border-purple-500/30 flex items-center justify-center shrink-0">
                {podcast.isPlaying ? (
                  <div className="flex items-center gap-0.5 h-3.5">
                    <span className="w-0.5 h-full bg-purple-400 rounded-full animate-pulse" />
                    <span className="w-0.5 h-2 bg-purple-400 rounded-full animate-pulse" style={{ animationDelay: '0.2s' }} />
                    <span className="w-0.5 h-3 bg-purple-400 rounded-full animate-pulse" style={{ animationDelay: '0.4s' }} />
                  </div>
                ) : (
                  <Waveform className="w-4 h-4 text-purple-400" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-purple-400">
                    {t('workspace.composer.audioInProgress')}
                  </span>
                  <span className="text-[10px] text-sphera-text-muted">•</span>
                  <span className="text-[10px] text-sphera-text-muted font-mono">
                    {podcast.audioUrl
                      ? `${formatPodcastTime(podcast.currentTime)} / ${formatPodcastTime(podcast.duration)}`
                      : t('workspace.composer.audioLines', {
                          current: podcast.currentTime,
                          total: podcast.duration || 0,
                        })}
                  </span>
                </div>
                <p className="text-xs font-medium text-white truncate max-w-[200px] sm:max-w-md group-hover:text-purple-300 transition-colors">
                  {podcast.title}
                </p>
              </div>
            </button>

            {/* Right: Controls (Play/Pause & Close) */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => podcastStore.togglePlay()}
                className="w-7 h-7 rounded-full bg-purple-500 text-black flex items-center justify-center shadow-md hover:brightness-110 active:scale-95 transition-all cursor-pointer"
                title={
                  podcast.isPlaying
                    ? t('workspace.composer.pauseTooltip')
                    : t('workspace.composer.resumeTooltip')
                }
              >
                {podcast.isPlaying ? (
                  <Pause weight="fill" className="w-3.5 h-3.5" />
                ) : (
                  <Play weight="fill" className="w-3.5 h-3.5 ml-0.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => podcastStore.close()}
                className="p-1 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface-2 transition-colors cursor-pointer"
                title={t('workspace.composer.closePlayerTooltip')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Input box */}
      <div className="max-w-3xl mx-auto relative">
        <CommandMenu
          isVisible={showCommandMenu}
          filter={commandFilter}
          activeIndex={commandActiveIdx}
          isEnglish={isTextEnglish(extractedText || documentTitle)}
          onSelect={onCommandSelect}
          onClose={onCloseCommandMenu}
        />

        <div className="flex items-center gap-2 bg-sphera-surface border border-sphera-border rounded-full p-1.5 pl-3 sm:pl-4 shadow-[0_0_20px_rgba(0,0,0,0.3)] focus-within:border-sphera-green/50 transition-colors">
          <button
            type="button"
            onClick={onToggleCommandMenu}
            title={t('workspace.composer.quickCommandsTooltip')}
            className={`p-1.5 rounded-full transition-colors shrink-0 ${
              showCommandMenu
                ? 'bg-sphera-green text-black'
                : 'text-sphera-text-muted hover:text-sphera-green hover:bg-sphera-surface-2'
            }`}
          >
            <AtSign className="w-4 h-4" />
          </button>
          <input
            ref={chatInputRef}
            type="text"
            placeholder={t('workspace.composer.placeholder')}
            value={chatMessage}
            onChange={(e) => onChatInputChange(e.target.value)}
            onKeyDown={onChatKeyDown}
            className="flex-1 min-w-0 bg-transparent border-none text-sm text-white placeholder-sphera-text-muted outline-none focus:ring-0"
          />
          {isChatting ? (
            <button
              type="button"
              onClick={onStopChat}
              title={t('workspace.composer.stopResponse')}
              aria-label={t('workspace.composer.stopResponse')}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-sphera-green hover:bg-green-400 text-black flex items-center justify-center transition-all flex-shrink-0 shadow-[0_0_15px_rgba(34,197,94,0.3)] animate-in fade-in cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSendChat()}
              disabled={!chatMessage.trim()}
              title={t('workspace.composer.sendQuestion')}
              aria-label={t('workspace.composer.sendQuestion')}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-sphera-green text-black flex items-center justify-center hover:bg-green-400 disabled:opacity-50 disabled:hover:bg-sphera-green transition-colors flex-shrink-0 shadow-[0_0_15px_rgba(34,197,94,0.3)] cursor-pointer"
            >
              <Send weight="fill" className="w-3.5 h-3.5 sm:w-4 sm:h-4 ml-0.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
