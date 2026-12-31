import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ChatCircle, Plus, Sparkle, Trash } from '@phosphor-icons/react'
import {
  createSubjectChatThread,
  deleteChatThread,
  streamThreadMessage,
  type ChatActionEnvelope,
  type ChatAttachment,
  type ChatMode,
  type ChatThreadItem,
  type WebSource,
} from '../../services/spheraApi'
import { AiMessageItem } from '../app/AiMessageItem'
import {
  ChatComposer,
  type ChatContextSelection,
  type PendingChatAttachment,
} from '../app/ChatComposer'

interface SubjectEmbeddedChatProps {
  subjectId: number
  subjectName: string
  subjectColor: string
  coursesCount: number
  annalesCount: number
  initialThreads: ChatThreadItem[]
  isArchived?: boolean
  onThreadsChanged?: () => void
  onNotify?: (message: string, type?: 'success' | 'error') => void
}

interface FormattedTurn {
  question: string
  answer: string
  sources?: WebSource[]
  attachments?: ChatAttachment[]
  actions?: ChatActionEnvelope[]
  status?: string | null
  searchQuery?: string | null
}

function formatMessagesToTurns(
  msgs: Array<{
    role: string
    content: string
    sources?: WebSource[] | null
    attachments?: ChatAttachment[] | null
  }>,
): FormattedTurn[] {
  const turns: FormattedTurn[] = []
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i]
    if (m.role === 'user') {
      const next = msgs[i + 1]
      const hasAssistant = Boolean(next && next.role === 'assistant')
      turns.push({
        question: m.content,
        answer: hasAssistant ? next.content : '',
        sources: hasAssistant && Array.isArray(next.sources) ? next.sources : undefined,
        attachments: Array.isArray(m.attachments) ? m.attachments : undefined,
      })
      if (hasAssistant) i++
    }
  }
  return turns
}

export function SubjectEmbeddedChat({
  subjectId,
  subjectName,
  subjectColor,
  coursesCount,
  annalesCount,
  initialThreads,
  isArchived = false,
  onThreadsChanged,
  onNotify,
}: SubjectEmbeddedChatProps) {
  const [threads, setThreads] = useState<ChatThreadItem[]>(initialThreads)
  const [activeThreadId, setActiveThreadId] = useState<number | null>(
    initialThreads[0]?.id ?? null,
  )
  const [turns, setTurns] = useState<FormattedTurn[]>(() =>
    initialThreads[0]?.messages ? formatMessagesToTurns(initialThreads[0].messages) : [],
  )
  const [inputValue, setInputValue] = useState('')
  const [mode, setMode] = useState<ChatMode>('tutor')
  const [webSearch, setWebSearch] = useState(false)
  const [pendingAttachments, setPendingAttachments] = useState<PendingChatAttachment[]>([])
  const [isSending, setIsSending] = useState(false)

  const abortRef = useRef<AbortController | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)

  const fixedSubjectContext: ChatContextSelection = useMemo(
    () => ({ type: 'subject', id: subjectId, label: subjectName, color: subjectColor }),
    [subjectId, subjectName, subjectColor],
  )

  // Keep local threads synced when workspace reloads (without clobbering an active stream)
  useEffect(() => {
    if (isSending) return
    setThreads(initialThreads)
    if (!activeThreadId && initialThreads.length > 0) {
      setActiveThreadId(initialThreads[0].id)
      setTurns(formatMessagesToTurns(initialThreads[0].messages || []))
    } else if (activeThreadId) {
      const match = initialThreads.find((t) => t.id === activeThreadId)
      if (match && turns.length === 0 && (match.messages?.length ?? 0) > 0) {
        setTurns(formatMessagesToTurns(match.messages || []))
      }
    }
  }, [initialThreads, activeThreadId, isSending, turns.length])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const scrollToBottom = () => {
    requestAnimationFrame(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight
      }
    })
  }

  const handleSelectThread = (thread: ChatThreadItem) => {
    if (isSending) return
    setActiveThreadId(thread.id)
    setTurns(formatMessagesToTurns(thread.messages || []))
    scrollToBottom()
  }

  const handleCreateNewThread = async () => {
    if (isSending) return
    try {
      const res = await createSubjectChatThread(
        subjectId,
        `Discussion #${threads.length + 1} — ${subjectName}`,
      )
      const created = res.data
      setThreads((prev) => [created, ...prev])
      setActiveThreadId(created.id)
      setTurns([])
      onThreadsChanged?.()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Impossible de créer un nouveau fil.'
      onNotify?.(msg, 'error')
    }
  }

  const handleDeleteThread = async (threadId: number) => {
    if (isSending) return
    try {
      await deleteChatThread(threadId)
      const remaining = threads.filter((t) => t.id !== threadId)
      setThreads(remaining)
      if (activeThreadId === threadId) {
        const next = remaining[0] ?? null
        setActiveThreadId(next?.id ?? null)
        setTurns(next?.messages ? formatMessagesToTurns(next.messages) : [])
      }
      onThreadsChanged?.()
      onNotify?.('Fil supprimé.', 'success')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Impossible de supprimer ce fil.'
      onNotify?.(msg, 'error')
    }
  }

  const handleStop = () => {
    abortRef.current?.abort()
    abortRef.current = null
    setIsSending(false)
    setTurns((prev) => {
      if (prev.length === 0) return prev
      const copy = [...prev]
      const last = copy[copy.length - 1]
      if (last.answer === '...') {
        copy[copy.length - 1] = { ...last, answer: '*(Réponse interrompue)*', status: null }
      }
      return copy
    })
  }

  const sendMessage = async (payload: {
    text: string
    mode: ChatMode
    context: ChatContextSelection
    webSearch: boolean
    attachments: ChatAttachment[]
  }) => {
    const cleanText = payload.text.trim()
    if ((!cleanText && payload.attachments.length === 0) || isSending) return

    setIsSending(true)
    setInputValue('')
    setPendingAttachments([])

    const controller = new AbortController()
    abortRef.current = controller

    try {
      let threadId = activeThreadId
      if (!threadId) {
        const createdRes = await createSubjectChatThread(subjectId, `Chat — ${subjectName}`)
        const createdThread = createdRes.data
        threadId = createdThread.id
        setThreads((prev) => [createdThread, ...prev])
        setActiveThreadId(threadId)
      }

      const displayQuestion =
        cleanText ||
        (payload.attachments.some((a) => a.type === 'image')
          ? 'Analyse cette image'
          : 'Analyse ce document PDF')

      setTurns((prev) => [
        ...prev,
        {
          question: displayQuestion,
          answer: '...',
          attachments: payload.attachments.length > 0 ? payload.attachments : undefined,
          status: null,
        },
      ])
      scrollToBottom()

      let streamedText = ''
      await streamThreadMessage(
        threadId,
        cleanText,
        (token) => {
          streamedText += token
          setTurns((prev) => {
            if (prev.length === 0) return prev
            const copy = [...prev]
            copy[copy.length - 1] = {
              ...copy[copy.length - 1],
              answer: streamedText,
              status: null,
            }
            return copy
          })
          scrollToBottom()
        },
        controller.signal,
        {
          mode: payload.mode,
          contextSubjectId: subjectId,
          webSearch: payload.webSearch,
          attachments: payload.attachments,
          onStatus: (status, query) => {
            setTurns((prev) => {
              if (prev.length === 0) return prev
              const copy = [...prev]
              copy[copy.length - 1] = {
                ...copy[copy.length - 1],
                status,
                searchQuery: query ?? null,
              }
              return copy
            })
          },
          onSources: (sources) => {
            setTurns((prev) => {
              if (prev.length === 0) return prev
              const copy = [...prev]
              copy[copy.length - 1] = { ...copy[copy.length - 1], sources }
              return copy
            })
          },
          onActions: (actions) => {
            setTurns((prev) => {
              if (prev.length === 0) return prev
              const copy = [...prev]
              copy[copy.length - 1] = { ...copy[copy.length - 1], actions }
              return copy
            })
            if (actions.some((a) => a.status === 'executed')) {
              window.dispatchEvent(new CustomEvent('sphera:memory-updated'))
            }
          },
        },
      )

      onThreadsChanged?.()
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return
      const msg = err instanceof Error ? err.message : 'Erreur lors de la discussion.'
      onNotify?.(msg, 'error')
      setTurns((prev) => {
        if (prev.length === 0) return prev
        const copy = [...prev]
        if (copy[copy.length - 1].answer === '...') {
          copy[copy.length - 1] = {
            ...copy[copy.length - 1],
            answer: `*(Erreur : ${msg})*`,
            status: null,
          }
        }
        return copy
      })
    } finally {
      abortRef.current = null
      setIsSending(false)
    }
  }

  const starterPrompts = [
    annalesCount > 0
      ? 'Qu’est-ce qui tombe le plus souvent aux annales dans cette matière ?'
      : `Résume les notions clés de mes cours de ${subjectName}`,
    `Interroge-moi sur mes points faibles en ${subjectName}`,
    `Crée-moi un quiz piège d’examen sur ${subjectName}`,
  ]

  return (
    <div className="rounded-2xl border border-sphera-border bg-sphera-surface-2/60 flex flex-col h-[calc(100dvh-21rem)] min-h-[430px] max-h-[680px] overflow-hidden">
      {/* Persistent Subject Chat Header + Thread Bar */}
      <div className="px-3.5 py-2.5 border-b border-sphera-border bg-sphera-surface-2/90 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: subjectColor || '#22c55e' }}
          />
          <p className="text-xs font-semibold text-white truncate">
            Chat persistant · {subjectName}
          </p>
          <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-sphera-surface border border-sphera-border text-[10px] text-sphera-text-muted">
            {coursesCount} cours · {annalesCount} annale{annalesCount > 1 ? 's' : ''}
          </span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto">
          {threads.length > 1 &&
            threads.slice(0, 4).map((th, idx) => (
              <button
                key={th.id}
                type="button"
                onClick={() => handleSelectThread(th)}
                className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  th.id === activeThreadId
                    ? 'bg-sphera-green/15 text-sphera-green border border-sphera-green/40'
                    : 'bg-sphera-surface text-sphera-text-muted hover:text-white border border-sphera-border'
                }`}
              >
                Fil #{threads.length - idx}
              </button>
            ))}

          {!isArchived && (
            <button
              type="button"
              onClick={() => void handleCreateNewThread()}
              disabled={isSending}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sphera-surface hover:bg-sphera-surface-2 border border-sphera-border text-[11px] font-medium text-white transition-colors cursor-pointer disabled:opacity-50"
              title="Démarrer un nouveau fil dans cette matière"
            >
              <Plus className="w-3 h-3 text-sphera-green" />
              <span>Nouveau fil</span>
            </button>
          )}

          {activeThreadId && !isArchived && (
            <button
              type="button"
              onClick={() => void handleDeleteThread(activeThreadId)}
              disabled={isSending}
              className="p-1 rounded-lg text-sphera-text-muted hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
              title="Supprimer ce fil"
            >
              <Trash className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-2 custom-scrollbar">
        {turns.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-6 px-2">
            <div className="w-11 h-11 rounded-2xl bg-sphera-green/12 border border-sphera-green/25 flex items-center justify-center text-sphera-green mb-3">
              <ChatCircle weight="duotone" className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-white">
              Ton tuteur dédié à {subjectName}
            </h3>
            <p className="text-xs text-sphera-text-muted max-w-md mt-1 leading-relaxed">
              Cette conversation reste toujours attachée à <strong className="text-white">{subjectName}</strong>.
              Sphera connaît automatiquement tous tes cours, tes annales corrigées et ton Radar d&apos;Examen.
            </p>
            {!isArchived && (
              <div className="flex flex-wrap items-center justify-center gap-2 mt-4 max-w-lg">
                {starterPrompts.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() =>
                      void sendMessage({
                        text: p,
                        mode,
                        context: fixedSubjectContext,
                        webSearch,
                        attachments: [],
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-sphera-surface hover:bg-sphera-surface-2 border border-sphera-border hover:border-sphera-green/40 text-xs text-sphera-text-muted hover:text-white transition-all cursor-pointer"
                  >
                    <Sparkle weight="fill" className="w-3 h-3 text-sphera-green shrink-0" />
                    <span className="text-left">{p}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          turns.map((turn, idx) => (
            <AiMessageItem
              key={`${activeThreadId ?? 'new'}-${idx}`}
              question={turn.question}
              answer={turn.answer}
              index={idx}
              sources={turn.sources}
              attachments={turn.attachments}
              actions={turn.actions}
              threadId={activeThreadId}
              targetSessionId={null}
              targetSubjectId={subjectId}
              status={turn.status}
              searchQuery={turn.searchQuery}
              hasCourseContext={coursesCount > 0 || annalesCount > 0}
              onNotify={onNotify}
              disabled={isSending || isArchived}
              onSelectSuggestion={(q) =>
                void sendMessage({
                  text: q,
                  mode,
                  context: fixedSubjectContext,
                  webSearch,
                  attachments: [],
                })
              }
            />
          ))
        )}
      </div>

      {/* Pinned Composer (or read-only notice if archived) */}
      <div className="p-2.5 sm:p-3 border-t border-sphera-border bg-sphera-surface-2/80 shrink-0">
        {isArchived ? (
          <p className="text-center text-xs text-sphera-text-muted py-1.5">
            Cette matière est archivée (lecture seule). Réactive-la pour continuer la discussion.
          </p>
        ) : (
          <ChatComposer
            value={inputValue}
            onChange={setInputValue}
            onSubmit={sendMessage}
            onStop={handleStop}
            isSending={isSending}
            mode={mode}
            onModeChange={setMode}
            context={fixedSubjectContext}
            onContextChange={() => {
              // Context stays permanently pinned to this Matière
            }}
            webSearch={webSearch}
            onWebSearchChange={setWebSearch}
            pendingAttachments={pendingAttachments}
            onPendingAttachmentsChange={setPendingAttachments}
            placeholderOverride={`Pose une question sur ${subjectName}…`}
            onNotify={onNotify}
            menuPlacement="top"
          />
        )}
      </div>
    </div>
  )
}
