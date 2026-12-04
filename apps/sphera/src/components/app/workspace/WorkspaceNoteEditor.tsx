import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CodeSimple,
  ListBullets,
  ListNumbers,
  Note,
  Quotes,
  TextB,
  TextHOne,
  TextHTwo,
  TextItalic,
} from '@phosphor-icons/react'
import { MarkdownRenderer } from '../MarkdownRenderer'

interface WorkspaceNoteEditorProps {
  noteViewMode: 'preview' | 'edit'
  noteText: string
  noteTextareaRef: RefObject<HTMLTextAreaElement>
  onSetNoteViewMode: (mode: 'preview' | 'edit') => void
  onChangeNoteText: (text: string) => void
  onApplyFormatting: (before: string, after?: string) => void
}

export function WorkspaceNoteEditor({
  noteViewMode,
  noteText,
  noteTextareaRef,
  onSetNoteViewMode,
  onChangeNoteText,
  onApplyFormatting,
}: WorkspaceNoteEditorProps) {
  const { t } = useTranslation('study')
  return (
    <div className="space-y-4">
      {noteViewMode === 'preview' ? (
        /* Formatted Preview Mode (Default) */
        <div
          onClick={() => onSetNoteViewMode('edit')}
          className="w-full min-h-[460px] p-6 rounded-xl border border-sphera-border bg-sphera-surface-2/40 text-white cursor-text hover:border-sphera-border/90 transition-all select-text"
          title={t('workspace.noteEditor.previewTooltip')}
        >
          {noteText.trim() ? (
            <MarkdownRenderer content={noteText} className="text-white/95 leading-relaxed text-sm" />
          ) : (
            <div className="flex flex-col items-center justify-center py-20 text-center text-sphera-text-muted">
              <Note weight="duotone" className="w-10 h-10 opacity-30 mb-2.5 text-yellow-400" />
              <p className="text-xs font-medium text-white/80">{t('workspace.noteEditor.emptyTitle')}</p>
              <p className="text-[11px] text-sphera-green mt-1 font-semibold">
                {t('workspace.noteEditor.emptySubtitle')}
              </p>
            </div>
          )}
        </div>
      ) : (
        /* Markdown Edit Mode */
        <>
          {/* Editor Toolbar */}
          <div className="flex items-center gap-1 p-1.5 rounded-xl border border-sphera-border bg-sphera-surface-2/70 overflow-x-auto">
            <button
              type="button"
              onClick={() => onApplyFormatting('# ')}
              className="p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors"
              title={t('workspace.noteEditor.toolbar.h1')}
            >
              <TextHOne className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onApplyFormatting('## ')}
              className="p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors"
              title={t('workspace.noteEditor.toolbar.h2')}
            >
              <TextHTwo className="w-4 h-4" />
            </button>
            <div className="w-[1px] h-4 bg-sphera-border mx-1 shrink-0" />
            <button
              type="button"
              onClick={() => onApplyFormatting('**', '**')}
              className="p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors"
              title={t('workspace.noteEditor.toolbar.bold')}
            >
              <TextB className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onApplyFormatting('*', '*')}
              className="p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors"
              title={t('workspace.noteEditor.toolbar.italic')}
            >
              <TextItalic className="w-4 h-4" />
            </button>
            <div className="w-[1px] h-4 bg-sphera-border mx-1 shrink-0" />
            <button
              type="button"
              onClick={() => onApplyFormatting('- ')}
              className="p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors"
              title={t('workspace.noteEditor.toolbar.bulletList')}
            >
              <ListBullets className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onApplyFormatting('1. ')}
              className="p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors"
              title={t('workspace.noteEditor.toolbar.orderedList')}
            >
              <ListNumbers className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onApplyFormatting('> ')}
              className="p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors"
              title={t('workspace.noteEditor.toolbar.quote')}
            >
              <Quotes className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onApplyFormatting('`', '`')}
              className="p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors"
              title={t('workspace.noteEditor.toolbar.inlineCode')}
            >
              <CodeSimple className="w-4 h-4" />
            </button>
            <div className="w-[1px] h-4 bg-sphera-border mx-1 shrink-0" />
            <button
              type="button"
              onClick={() => onApplyFormatting('\n---\n')}
              className="px-2 py-1 rounded-lg text-[11px] font-mono text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors"
              title={t('workspace.noteEditor.toolbar.horizontalRule')}
            >
              ---
            </button>
          </div>

          {/* Editor Textarea */}
          <textarea
            ref={noteTextareaRef}
            value={noteText}
            onChange={(e) => onChangeNoteText(e.target.value)}
            placeholder={t('workspace.noteEditor.placeholder')}
            className="w-full h-[460px] p-4 rounded-xl border border-sphera-border bg-sphera-surface text-sm text-white focus:outline-none focus:border-sphera-green resize-y font-mono leading-relaxed"
          />
        </>
      )}
    </div>
  )
}
