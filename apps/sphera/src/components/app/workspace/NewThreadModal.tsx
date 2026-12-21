import { useTranslation } from 'react-i18next'
import { ChatCircle } from '@phosphor-icons/react'
import { SpheraDrawerHandle } from '../../shared/SpheraDrawerModal'

interface NewThreadModalProps {
  isOpen: boolean
  newThreadTitle: string
  onChangeTitle: (title: string) => void
  onClose: () => void
  onCreateThread: (title: string) => void
}

export function NewThreadModal({
  isOpen,
  newThreadTitle,
  onChangeTitle,
  onClose,
  onCreateThread,
}: NewThreadModalProps) {
  const { t } = useTranslation('study')
  if (!isOpen) return null

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl border border-sphera-border max-sm:border-x-0 max-sm:border-b-0 bg-sphera-surface-2 shadow-2xl overflow-hidden max-sm:pb-[env(safe-area-inset-bottom,0px)] max-sm:animate-in max-sm:slide-in-from-bottom sm:animate-in sm:zoom-in-95 duration-200"
      >
        <SpheraDrawerHandle />
        <div className="p-5 pt-2 sm:pt-5 space-y-4">
          <div className="flex items-center gap-2">
            <ChatCircle weight="duotone" className="w-5 h-5 text-sphera-green" />
            <h3 className="text-sm font-semibold text-white">{t('workspace.newThreadModal.title')}</h3>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (newThreadTitle.trim()) {
                onCreateThread(newThreadTitle.trim())
                onChangeTitle('')
                onClose()
              }
            }}
            className="space-y-3"
          >
            <input
              type="text"
              value={newThreadTitle}
              onChange={(e) => onChangeTitle(e.target.value)}
              placeholder={t('workspace.newThreadModal.placeholder')}
              autoFocus
              className="w-full px-3 py-2 text-xs rounded-xl border border-sphera-border bg-sphera-surface text-white placeholder:text-sphera-text-muted focus:outline-none focus:border-sphera-green"
            />
            <div className="flex items-center justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg text-sphera-text-muted hover:text-white transition-colors"
              >
                {t('workspace.newThreadModal.cancel')}
              </button>
              <button
                type="submit"
                disabled={!newThreadTitle.trim()}
                className="px-3 py-1.5 rounded-lg bg-sphera-green text-black font-semibold hover:bg-green-400 disabled:opacity-50 transition-colors"
              >
                {t('workspace.newThreadModal.create')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
