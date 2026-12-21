import { useState, useRef, useEffect } from 'react'
import { Sparkle, Square, X, Copy, Check, Note, ArrowClockwise } from '@phosphor-icons/react'
import { MarkdownRenderer } from './MarkdownRenderer'
import type { InlineAskEntry } from './useInlineSpheraAsk'

export type { InlineAskEntry } from './useInlineSpheraAsk'

export function InlineSpheraAnswerCard({
  entry,
  onStop,
  onClose,
  onRetry,
  onSaveNote,
}: {
  entry: InlineAskEntry
  onStop: () => void
  onClose: () => void
  onRetry?: () => void
  onSaveNote?: (title: string, text: string) => Promise<void> | void
}) {
  const [copied, setCopied] = useState(false)
  const [savedNote, setSavedNote] = useState(false)
  const [savingNote, setSavingNote] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Scroll gently to anchor the top of the card into view when opened
    if (cardRef.current) {
      cardRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [entry.prompt])

  const handleCopy = () => {
    if (!entry.answer) return
    navigator.clipboard.writeText(entry.answer).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    })
  }

  const handleSaveNote = async () => {
    if (!onSaveNote || !entry.answer || savingNote) return
    setSavingNote(true)
    try {
      const noteTitle = entry.title || 'Explication Sphera'
      await onSaveNote(noteTitle, entry.answer)
      setSavedNote(true)
      setTimeout(() => setSavedNote(false), 2500)
    } finally {
      setSavingNote(false)
    }
  }

  return (
    <div
      ref={cardRef}
      className="mt-3 rounded-xl border border-sphera-green/35 bg-sphera-surface-2/90 shadow-lg overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-sphera-border/60 bg-sphera-green/5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-5 h-5 rounded-md bg-sphera-green/15 border border-sphera-green/30 flex items-center justify-center shrink-0">
            <Sparkle weight="fill" className="w-3 h-3 text-sphera-green" />
          </div>
          <span className="text-xs font-semibold text-white truncate">
            {entry.title || 'Explication de Sphera'}
          </span>
          {entry.isStreaming && (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-sphera-green">
              <span className="w-1.5 h-1.5 rounded-full bg-sphera-green animate-pulse" />
              En direct
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {entry.isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-sphera-green text-black font-semibold text-[11px] hover:bg-green-400 transition-colors cursor-pointer"
              title="Arrêter la génération"
            >
              <Square weight="fill" className="w-2.5 h-2.5" />
              <span>Stop</span>
            </button>
          ) : (
            <>
              {entry.answer && (
                <button
                  type="button"
                  onClick={handleCopy}
                  className="p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors cursor-pointer"
                  title="Copier l'explication"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-sphera-green" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              )}
              {entry.answer && onSaveNote && (
                <button
                  type="button"
                  onClick={handleSaveNote}
                  disabled={savingNote}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-sphera-text-muted hover:text-yellow-400 hover:bg-sphera-surface transition-colors cursor-pointer disabled:opacity-50"
                  title="Enregistrer en note"
                >
                  {savedNote ? (
                    <>
                      <Check className="w-3 h-3 text-sphera-green" />
                      <span className="text-sphera-green">Enregistré</span>
                    </>
                  ) : (
                    <>
                      <Note className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Note</span>
                    </>
                  )}
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors cursor-pointer"
            title="Fermer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="px-4 py-3 text-sm text-white/90 leading-relaxed">
        {entry.error ? (
          <div className="flex items-center justify-between gap-3 text-xs text-red-400">
            <span>{entry.error}</span>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-red-300 font-medium transition-colors shrink-0 cursor-pointer"
              >
                <ArrowClockwise className="w-3 h-3" />
                <span>Réessayer</span>
              </button>
            )}
          </div>
        ) : !entry.answer && entry.isStreaming ? (
          <div className="flex items-center gap-2 py-1 text-xs text-sphera-text-muted">
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-sphera-green animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-sphera-green animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-sphera-green animate-bounce" style={{ animationDelay: '300ms' }} />
            </span>
            <span>Sphera analyse la question…</span>
          </div>
        ) : (
          <MarkdownRenderer content={entry.answer} className="text-sm text-white/90 leading-relaxed" />
        )}
      </div>
    </div>
  )
}
