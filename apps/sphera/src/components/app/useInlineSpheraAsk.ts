import { useState, useRef, useCallback, useEffect } from 'react'
import { streamAskQuestion } from '../../services/spheraApi'
import { normalizeAiResponse } from '../../utils/normalizeAiResponse'

export function stripSuggestionsBlock(raw: string): string {
  if (!raw) return ''
  // Remove complete [SUGGESTIONS]...[/SUGGESTIONS] block
  let cleaned = raw.replace(/\[SUGGESTIONS\][\s\S]*?(?:\[\/SUGGESTIONS\]|$)/gi, '')
  // Also trim any partial opening tag being streamed at the very end (e.g. "[SUG", "[SUGGEST")
  cleaned = cleaned.replace(/\[(?:S(?:U(?:G(?:G(?:E(?:S(?:T(?:I(?:O(?:N(?:S)?)?)?)?)?)?)?)?)?)?)?$/i, '')
  return cleaned.trimEnd()
}

export interface InlineAskEntry {
  prompt: string
  answer: string
  isStreaming: boolean
  error: string | null
  title?: string
}

export function useInlineSpheraAsk({
  sessionId,
  sessionType = 'session',
}: {
  sessionId?: string | number | null
  sessionType?: 'session' | 'annale'
}) {
  const [entries, setEntries] = useState<Record<string, InlineAskEntry>>({})
  const controllersRef = useRef<Record<string, AbortController>>({})

  useEffect(() => {
    return () => {
      Object.values(controllersRef.current).forEach((c) => c.abort())
      controllersRef.current = {}
    }
  }, [])

  const stop = useCallback((key: string) => {
    const ctrl = controllersRef.current[key]
    if (ctrl) {
      ctrl.abort()
      delete controllersRef.current[key]
    }
    setEntries((prev) => {
      const existing = prev[key]
      if (!existing) return prev
      return {
        ...prev,
        [key]: { ...existing, isStreaming: false },
      }
    })
  }, [])

  const close = useCallback((key: string) => {
    const ctrl = controllersRef.current[key]
    if (ctrl) {
      ctrl.abort()
      delete controllersRef.current[key]
    }
    setEntries((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }, [])

  const ask = useCallback(
    async (key: string, prompt: string, title?: string) => {
      if (!sessionId) return false

      // Abort previous stream for this key if any
      if (controllersRef.current[key]) {
        controllersRef.current[key].abort()
      }
      const controller = new AbortController()
      controllersRef.current[key] = controller

      setEntries((prev) => ({
        ...prev,
        [key]: {
          prompt,
          answer: '',
          isStreaming: true,
          error: null,
          title,
        },
      }))

      let streamedText = ''
      try {
        const res = await streamAskQuestion(
          sessionId,
          prompt,
          sessionType,
          (token) => {
            streamedText += token
            const cleanStream = stripSuggestionsBlock(streamedText)
            setEntries((prev) => {
              const cur = prev[key]
              if (!cur) return prev
              return {
                ...prev,
                [key]: { ...cur, answer: cleanStream, isStreaming: true, error: null },
              }
            })
          },
          controller.signal,
          { ephemeral: true }
        )

        const finalAnswer = stripSuggestionsBlock(normalizeAiResponse(streamedText || res?.fullText || ''))
        setEntries((prev) => {
          const cur = prev[key]
          if (!cur) return prev
          return {
            ...prev,
            [key]: { ...cur, answer: finalAnswer, isStreaming: false, error: null },
          }
        })
        return true
      } catch (err: any) {
        if (err?.name === 'AbortError' || controller.signal.aborted) {
          setEntries((prev) => {
            const cur = prev[key]
            if (!cur) return prev
            return {
              ...prev,
              [key]: { ...cur, isStreaming: false },
            }
          })
          return true
        }
        setEntries((prev) => {
          const cur = prev[key]
          if (!cur) return prev
          return {
            ...prev,
            [key]: {
              ...cur,
              isStreaming: false,
              error: err?.message || "Impossible de joindre Sphera pour le moment.",
            },
          }
        })
        return false
      } finally {
        if (controllersRef.current[key] === controller) {
          delete controllersRef.current[key]
        }
      }
    },
    [sessionId, sessionType]
  )

  return { entries, ask, stop, close }
}
