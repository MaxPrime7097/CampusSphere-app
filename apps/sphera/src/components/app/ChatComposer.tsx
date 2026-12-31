import React, { useState, useEffect, useRef, useMemo } from 'react'
import {
  Plus,
  Paperclip,
  At,
  Globe,
  CaretDown,
  CaretRight,
  ArrowLeft,
  ArrowUp,
  Square,
  Check,
  X,
  BookOpen,
  ChatCircle,
  MagnifyingGlass,
  FilePdf,
  Spinner as Loader2,
  Microphone,
} from '@phosphor-icons/react'
import {
  getChatCapabilities,
  transcribeChatAudio,
  uploadChatAttachment,
  type ChatAttachment,
  type ChatMode,
} from '../../services/spheraApi'
import { usePlannerSubjectsQuery, useSessionsQuery } from '../../hooks/useSpheraQueries'
import {
  CHAT_MODES,
  MAX_ATTACHMENT_BYTES,
  MAX_CHAT_ATTACHMENTS,
  compressImageIfNeeded,
  type ChatContextSelection,
  type PendingChatAttachment,
} from './chatComposerHelpers'

export type { ChatContextSelection, PendingChatAttachment } from './chatComposerHelpers'

interface ChatComposerProps {
  value: string
  onChange: (value: string) => void
  onSubmit: (payload: {
    text: string
    mode: ChatMode
    context: ChatContextSelection
    webSearch: boolean
    attachments: ChatAttachment[]
  }) => void
  onStop?: () => void
  isSending?: boolean
  mode: ChatMode
  onModeChange: (mode: ChatMode) => void
  context: ChatContextSelection
  onContextChange: (context: ChatContextSelection) => void
  webSearch: boolean
  onWebSearchChange: (enabled: boolean) => void
  pendingAttachments: PendingChatAttachment[]
  onPendingAttachmentsChange: React.Dispatch<React.SetStateAction<PendingChatAttachment[]>>
  onNotify?: (message: string, type?: 'success' | 'error') => void
  /** Direction menus open: 'top' for ChatPage pinned bottom bar, 'bottom' for Dashboard hero bar */
  menuPlacement?: 'top' | 'bottom'
  /** Optional dynamic placeholder override (e.g. rotating ideas on Chat-First Home) */
  placeholderOverride?: string
  textareaRef?: React.RefObject<HTMLTextAreaElement>
}

interface SpeechRecognitionResultItem {
  isFinal: boolean
  [index: number]: { transcript?: string } | undefined
}

interface SpeechRecognitionResultEvent {
  resultIndex: number
  results: ArrayLike<SpeechRecognitionResultItem>
}

interface SpeechRecognitionErrorEvent {
  error?: string
}

interface SpeechRecognitionInstance {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance

interface BrowserSpeechWindow extends Window {
  SpeechRecognition?: SpeechRecognitionCtor
  webkitSpeechRecognition?: SpeechRecognitionCtor
  webkitAudioContext?: typeof AudioContext
}

interface ComposerSessionLike {
  id: number | string
  source_filename?: string
  sourceFilename?: string
  resource_title?: string
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message
    if (typeof msg === 'string' && msg) return msg
  }
  return fallback
}

function extractErrorName(err: unknown): string | undefined {
  if (err instanceof Error) return err.name
  if (typeof err === 'object' && err !== null && 'name' in err) {
    const name = (err as { name?: unknown }).name
    if (typeof name === 'string') return name
  }
  return undefined
}

export function ChatComposer({
  value,
  onChange,
  onSubmit,
  onStop,
  isSending = false,
  mode,
  onModeChange,
  context,
  onContextChange,
  webSearch,
  onWebSearchChange,
  pendingAttachments,
  onPendingAttachmentsChange,
  onNotify,
  menuPlacement = 'top',
  placeholderOverride,
  textareaRef: externalTextareaRef,
}: ChatComposerProps) {
  const internalTextareaRef = useRef<HTMLTextAreaElement>(null)
  const textareaRef = externalTextareaRef ?? internalTextareaRef
  const fileInputRef = useRef<HTMLInputElement>(null)
  const plusMenuRef = useRef<HTMLDivElement>(null)
  const modeMenuRef = useRef<HTMLDivElement>(null)

  const [plusMenuOpen, setPlusMenuOpen] = useState(false)
  const [plusView, setPlusView] = useState<'main' | 'context'>('main')
  const [contextSearch, setContextSearch] = useState('')
  const [modeMenuOpen, setModeMenuOpen] = useState(false)
  const [webSearchAvailable, setWebSearchAvailable] = useState<boolean | null>(null)
  const [voiceServerAvailable, setVoiceServerAvailable] = useState<boolean | null>(null)

  // Voice Dictation Pro state (Groq Whisper + live waveform + browser Web Speech API fallback)
  const [voiceState, setVoiceState] = useState<'idle' | 'recording' | 'transcribing'>('idle')
  const [voiceEngine, setVoiceEngine] = useState<'whisper' | 'browser' | null>(null)
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const [waveformLevels, setWaveformLevels] = useState<number[]>(() => Array(14).fill(0.18))
  const [liveBrowserInterim, setLiveBrowserInterim] = useState('')

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const audioCtxRef = useRef<AudioContext | null>(null)
  const animFrameRef = useRef<number | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const cancelRecordingRef = useRef(false)
  const speechRecognitionRef = useRef<SpeechRecognitionInstance | null>(null)
  const pendingCaretPosRef = useRef<number | null>(null)
  const stopVoiceHandlerRef = useRef<() => void>(() => {})
  const cancelVoiceHandlerRef = useRef<() => void>(() => {})
  const valueRef = useRef(value)
  valueRef.current = value

  const { data: rawSessions = [] } = useSessionsQuery()
  const { data: plannerSubjects = [] } = usePlannerSubjectsQuery()

  useEffect(() => {
    let mounted = true
    getChatCapabilities()
      .then((res) => {
        if (!mounted) return
        if (typeof res?.data?.webSearch === 'boolean') {
          setWebSearchAvailable(res.data.webSearch)
        }
        if (typeof res?.data?.voice === 'boolean') {
          setVoiceServerAvailable(res.data.voice)
        }
      })
      .catch(() => {})
    return () => {
      mounted = false
    }
  }, [])

  const cleanupVoiceResources = () => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current)
      animFrameRef.current = null
    }
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop())
      mediaStreamRef.current = null
    }
    mediaRecorderRef.current = null
    audioChunksRef.current = []
    setWaveformLevels(Array(14).fill(0.18))
    setRecordingSeconds(0)
    setLiveBrowserInterim('')
  }

  useEffect(() => {
    return () => {
      cancelRecordingRef.current = true
      try {
        speechRecognitionRef.current?.stop?.()
      } catch {}
      cleanupVoiceResources()
    }
  }, [])

  const appendTranscribedText = (spoken: string) => {
    const clean = spoken.trim()
    if (!clean) return
    const current = valueRef.current.trim()
    const combined = current ? `${current} ${clean}` : clean
    pendingCaretPosRef.current = combined.length
    onChange(combined)
  }

  // Place caret reliably at the very end once the textarea remounts with the transcribed value
  useEffect(() => {
    if (voiceState !== 'idle' || pendingCaretPosRef.current === null) return
    const targetPos = pendingCaretPosRef.current
    const frameId = requestAnimationFrame(() => {
      const el = textareaRef.current
      if (!el) return
      pendingCaretPosRef.current = null
      el.style.height = 'auto'
      el.style.height = `${Math.min(el.scrollHeight, 128)}px`
      el.focus()
      const safePos = Math.min(targetPos, el.value.length)
      el.setSelectionRange(safePos, safePos)
      el.scrollTop = el.scrollHeight
    })
    return () => cancelAnimationFrame(frameId)
  }, [voiceState, value, textareaRef])

  const startBrowserSpeechFallback = () => {
    const browserWin = window as BrowserSpeechWindow
    const SpeechRec = browserWin.SpeechRecognition || browserWin.webkitSpeechRecognition
    if (!SpeechRec) {
      onNotify?.("La dictée vocale n'est pas prise en charge par ce navigateur.", 'error')
      return
    }
    try {
      const rec = new SpeechRec()
      rec.lang = 'fr-FR'
      rec.continuous = true
      rec.interimResults = true
      let finalTranscript = ''

      rec.onresult = (event: SpeechRecognitionResultEvent) => {
        let interim = ''
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript || ''
          if (event.results[i].isFinal) {
            finalTranscript += (finalTranscript ? ' ' : '') + piece.trim()
          } else {
            interim += piece
          }
        }
        setLiveBrowserInterim((finalTranscript + (interim ? ` ${interim}` : '')).trim())
      }

      rec.onerror = (event: SpeechRecognitionErrorEvent) => {
        if (event?.error !== 'aborted' && event?.error !== 'no-speech') {
          onNotify?.('Impossible d’accéder au micro pour la dictée.', 'error')
        }
        cleanupVoiceResources()
        setVoiceState('idle')
        setVoiceEngine(null)
      }

      rec.onend = () => {
        speechRecognitionRef.current = null
        const canceled = cancelRecordingRef.current
        const textToInsert = finalTranscript.trim()
        cleanupVoiceResources()
        setVoiceState('idle')
        setVoiceEngine(null)
        if (!canceled && textToInsert) {
          appendTranscribedText(textToInsert)
        }
      }

      cancelRecordingRef.current = false
      speechRecognitionRef.current = rec
      setVoiceEngine('browser')
      setVoiceState('recording')
      setRecordingSeconds(0)
      timerRef.current = setInterval(() => {
        setRecordingSeconds((s) => s + 1)
      }, 1000)
      rec.start()
    } catch {
      onNotify?.("Impossible de démarrer la dictée vocale.", 'error')
      cleanupVoiceResources()
      setVoiceState('idle')
      setVoiceEngine(null)
    }
  }

  const startVoiceRecording = async () => {
    if (isSending || voiceState !== 'idle') return
    setPlusMenuOpen(false)
    setModeMenuOpen(false)

    // If server Groq Whisper is explicitly unavailable or MediaRecorder missing, use native browser speech
    if (voiceServerAvailable === false || typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      startBrowserSpeechFallback()
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaStreamRef.current = stream

      // Pick best cross-browser MIME (Chrome/Edge/Firefox webm -> Safari/iOS mp4 -> ogg)
      const mimeCandidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ]
      const chosenMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || ''
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream)

      audioChunksRef.current = []
      cancelRecordingRef.current = false
      mediaRecorderRef.current = recorder

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data)
        }
      }

      recorder.onstop = async () => {
        const canceled = cancelRecordingRef.current
        const chunks = [...audioChunksRef.current]
        const finalMime = recorder.mimeType || chosenMime || 'audio/webm'
        cleanupVoiceResources()

        if (canceled || chunks.length === 0) {
          setVoiceState('idle')
          setVoiceEngine(null)
          return
        }

        const ext = finalMime.includes('mp4') ? 'm4a' : finalMime.includes('ogg') ? 'ogg' : 'webm'
        const blob = new Blob(chunks, { type: finalMime })
        if (blob.size < 400) {
          setVoiceState('idle')
          setVoiceEngine(null)
          return
        }

        setVoiceState('transcribing')
        try {
          const res = await transcribeChatAudio(blob, `dictation.${ext}`)
          const text = res?.data?.text?.trim() || ''
          if (text) {
            appendTranscribedText(text)
          } else {
            onNotify?.('Aucune parole détectée. Réessaie en parlant plus près du micro.', 'error')
          }
        } catch (err: unknown) {
          console.warn('[sphera-voice] Groq Whisper failed:', err)
          onNotify?.(
            extractErrorMessage(err, 'Transcription indisponible — vérifie ta connexion ou réessaie.'),
            'error',
          )
        } finally {
          setVoiceState('idle')
          setVoiceEngine(null)
        }
      }

      // Live real-time audio waveform driven by actual microphone volume
      try {
        const AudioCtx = window.AudioContext || (window as BrowserSpeechWindow).webkitAudioContext
        if (AudioCtx) {
          const ctx = new AudioCtx()
          audioCtxRef.current = ctx
          const source = ctx.createMediaStreamSource(stream)
          const analyser = ctx.createAnalyser()
          analyser.fftSize = 64
          source.connect(analyser)
          const data = new Uint8Array(analyser.frequencyBinCount)

          const tick = () => {
            if (!audioCtxRef.current) return
            analyser.getByteFrequencyData(data)
            const bars: number[] = []
            for (let i = 0; i < 14; i++) {
              const sample = data[i + 1] ?? 0
              bars.push(Math.max(0.16, Math.min(1, sample / 165)))
            }
            setWaveformLevels(bars)
            animFrameRef.current = requestAnimationFrame(tick)
          }
          animFrameRef.current = requestAnimationFrame(tick)
        }
      } catch {
        // Waveform visualization is optional; recording continues cleanly
      }

      setVoiceEngine('whisper')
      setVoiceState('recording')
      setRecordingSeconds(0)
      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => {
          if (prev + 1 >= 180) {
            // Auto-stop at 3 min to keep payloads fast
            stopAndConfirmVoiceRecording()
            return 180
          }
          return prev + 1
        })
      }, 1000)

      recorder.start(250)
    } catch (err: unknown) {
      cleanupVoiceResources()
      setVoiceState('idle')
      setVoiceEngine(null)
      const errName = extractErrorName(err)
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        onNotify?.("Accès au micro refusé. Autorise le micro dans ton navigateur.", 'error')
      } else {
        startBrowserSpeechFallback()
      }
    }
  }

  const cancelVoiceRecording = () => {
    cancelRecordingRef.current = true
    if (voiceEngine === 'browser' && speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.stop()
      } catch {}
      return
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop()
    } else {
      cleanupVoiceResources()
      setVoiceState('idle')
      setVoiceEngine(null)
    }
  }

  const stopAndConfirmVoiceRecording = () => {
    cancelRecordingRef.current = false
    if (voiceEngine === 'browser' && speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.stop()
      } catch {}
      return
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop()
    }
  }

  stopVoiceHandlerRef.current = stopAndConfirmVoiceRecording
  cancelVoiceHandlerRef.current = cancelVoiceRecording

  // Keyboard shortcuts while actively recording voice: Enter confirms & transcribes, Escape cancels
  useEffect(() => {
    if (voiceState !== 'recording') return
    const handleVoiceKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return
      if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault()
        stopVoiceHandlerRef.current()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        cancelVoiceHandlerRef.current()
      }
    }
    window.addEventListener('keydown', handleVoiceKeyDown)
    return () => window.removeEventListener('keydown', handleVoiceKeyDown)
  }, [voiceState])

  const formattedRecordingTime = `${Math.floor(recordingSeconds / 60)}:${String(recordingSeconds % 60).padStart(2, '0')}`

  const availableCourses = useMemo<Array<{ id: number; title: string }>>(() => {
    return ((rawSessions || []) as ComposerSessionLike[])
      .filter(
        (s) =>
          s.source_filename !== 'Discussion libre' &&
          s.source_filename !== '__sphera_standalone_chat__' &&
          s.sourceFilename !== '__sphera_standalone_chat__',
      )
      .map((s) => ({
        id: Number(s.id),
        title: s.resource_title || s.source_filename || `Cours #${s.id}`,
      }))
  }, [rawSessions])

  useEffect(() => {
    if (!plusMenuOpen && !modeMenuOpen) return
    const handleOutside = (e: MouseEvent) => {
      if (plusMenuOpen && plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) {
        setPlusMenuOpen(false)
        setPlusView('main')
      }
      if (modeMenuOpen && modeMenuRef.current && !modeMenuRef.current.contains(e.target as Node)) {
        setModeMenuOpen(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPlusMenuOpen(false)
        setPlusView('main')
        setModeMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [plusMenuOpen, modeMenuOpen])

  const handleAddFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList)
    if (files.length === 0) return

    const remainingSlots = MAX_CHAT_ATTACHMENTS - pendingAttachments.length
    if (remainingSlots <= 0) {
      onNotify?.(`Maximum ${MAX_CHAT_ATTACHMENTS} pièces jointes par message.`, 'error')
      return
    }

    for (const rawFile of files.slice(0, remainingSlots)) {
      const isImage = rawFile.type.startsWith('image/')
      const isPdf = rawFile.type === 'application/pdf' || /\.pdf$/i.test(rawFile.name)
      if (!isImage && !isPdf) {
        onNotify?.(`Format non supporté : ${rawFile.name} (images ou PDF uniquement).`, 'error')
        continue
      }
      if (rawFile.size > MAX_ATTACHMENT_BYTES) {
        onNotify?.(`${rawFile.name} dépasse la limite de 12 Mo.`, 'error')
        continue
      }

      const tempId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const previewUrl = isImage ? URL.createObjectURL(rawFile) : undefined

      onPendingAttachmentsChange((prev) => [
        ...prev,
        {
          tempId,
          name: rawFile.name || (isImage ? 'capture.png' : 'document.pdf'),
          type: isPdf ? 'pdf' : 'image',
          previewUrl,
          uploading: true,
        },
      ])

      try {
        const prepared = isImage ? await compressImageIfNeeded(rawFile) : rawFile
        const res = await uploadChatAttachment(prepared)
        const uploaded = res?.data
        if (!uploaded) throw new Error('Upload invalide')
        onPendingAttachmentsChange((prev) =>
          prev.map((item) =>
            item.tempId === tempId
              ? { ...item, uploading: false, uploaded, name: uploaded.name }
              : item,
          ),
        )
        if (uploaded.type === 'pdf' && uploaded.hasText === false) {
          onNotify?.(
            'PDF scanné détecté (peu de texte extractible) — une capture d’écran donnera un meilleur résultat.',
            'error',
          )
        }
      } catch (err: unknown) {
        console.error('Erreur upload pièce jointe:', err)
        onPendingAttachmentsChange((prev) => prev.filter((item) => item.tempId !== tempId))
        if (previewUrl) URL.revokeObjectURL(previewUrl)
        onNotify?.(extractErrorMessage(err, "Impossible d'envoyer la pièce jointe."), 'error')
      }
    }
  }

  const handleRemovePendingAttachment = (tempId: string) => {
    onPendingAttachmentsChange((prev) => {
      const target = prev.find((p) => p.tempId === tempId)
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((p) => p.tempId !== tempId)
    })
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items
    if (!items) return
    const pastedFiles: File[] = []
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      if (item.kind === 'file') {
        const f = item.getAsFile()
        if (f && (f.type.startsWith('image/') || f.type === 'application/pdf')) {
          pastedFiles.push(f)
        }
      }
    }
    if (pastedFiles.length > 0) {
      e.preventDefault()
      void handleAddFiles(pastedFiles)
    }
  }

  const isUploadingAttachments = pendingAttachments.some((a) => a.uploading)
  const readyAttachments = useMemo(
    () => pendingAttachments.map((a) => a.uploaded).filter((a): a is ChatAttachment => Boolean(a)),
    [pendingAttachments],
  )

  const currentModeObj = CHAT_MODES.find((m) => m.id === mode) ?? CHAT_MODES[0]
  const CurrentModeIcon = currentModeObj.icon

  const triggerSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const trimmed = value.trim()
    if ((!trimmed && readyAttachments.length === 0) || isSending || isUploadingAttachments) return
    setPlusMenuOpen(false)
    setModeMenuOpen(false)
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }
    onSubmit({
      text: trimmed,
      mode,
      context,
      webSearch,
      attachments: readyAttachments,
    })
  }

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onChange(e.target.value)
    e.target.style.height = 'auto'
    e.target.style.height = `${Math.min(e.target.scrollHeight, 128)}px`
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      triggerSubmit()
    }
  }

  const hasActiveChips = Boolean(context || webSearch || pendingAttachments.length > 0)
  const popoverVerticalClass =
    menuPlacement === 'top'
      ? 'bottom-full mb-2.5 slide-in-from-bottom-2'
      : 'top-full mt-2.5 slide-in-from-top-2'

  return (
    <div className="w-full relative">
      {/* Active Context / Forced Web / Pending Attachments Chips (shown ONLY when active!) */}
      {hasActiveChips && (
        <div className="flex flex-wrap items-center gap-1.5 mb-2 px-1 animate-in fade-in duration-150">
          {context && (
            <span className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-sphera-green/12 border border-sphera-green/40 text-[11px] font-medium text-white max-w-[240px]">
              {context.type === 'subject' ? (
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: context.color || '#22c55e' }}
                />
              ) : (
                <At className="w-3.5 h-3.5 text-sphera-green shrink-0" />
              )}
              <span className="truncate">{context.label}</span>
              <button
                type="button"
                onClick={() => onContextChange(null)}
                title="Revenir en discussion libre"
                aria-label="Retirer le contexte"
                className="p-0.5 rounded-full text-sphera-text-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}

          {webSearch && (
            <span className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/45 text-[11px] font-medium text-sky-300">
              <Globe weight="duotone" className="w-3.5 h-3.5 shrink-0" />
              <span>Web forcé</span>
              <button
                type="button"
                onClick={() => onWebSearchChange(false)}
                title="Repasser en recherche Web automatique"
                aria-label="Désactiver la recherche Web forcée"
                className="p-0.5 rounded-full text-sky-300/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}

          {pendingAttachments.map((att) => (
            <div
              key={att.tempId}
              className="relative flex items-center gap-2 rounded-xl border border-sphera-border bg-sphera-surface-2/95 p-1 pr-2 shadow-sm"
            >
              {att.type === 'image' && att.previewUrl ? (
                <div className="relative w-8 h-8 rounded-lg overflow-hidden bg-sphera-bg shrink-0">
                  <img src={att.previewUrl} alt={att.name} className="w-full h-full object-cover" />
                  {att.uploading && (
                    <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                      <Loader2 className="w-3.5 h-3.5 text-sphera-green animate-spin" />
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-7 h-7 rounded-lg bg-rose-500/12 border border-rose-400/25 flex items-center justify-center shrink-0">
                  {att.uploading ? (
                    <Loader2 className="w-3.5 h-3.5 text-rose-400 animate-spin" />
                  ) : (
                    <FilePdf weight="duotone" className="w-3.5 h-3.5 text-rose-400" />
                  )}
                </div>
              )}
              <span className="text-[11px] font-medium text-white truncate max-w-[120px]">{att.name}</span>
              <button
                type="button"
                onClick={() => handleRemovePendingAttachment(att.tempId)}
                title="Retirer cette pièce jointe"
                aria-label="Retirer cette pièce jointe"
                className="p-0.5 rounded-full text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif,application/pdf"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            void handleAddFiles(e.target.files)
            e.target.value = ''
          }
        }}
      />

      {/* Unified Rounded Pill Composer (or Sleek Inline Voice Recording Bar) */}
      {voiceState !== 'idle' ? (
        <div className="relative flex items-center gap-2.5 bg-sphera-surface-2/95 border border-sphera-green/55 rounded-[26px] p-1.5 pl-3.5 pr-2 shadow-2xl backdrop-blur-xl animate-in fade-in duration-150">
          <div className="flex items-center gap-2 shrink-0">
            <span className="relative flex h-2.5 w-2.5">
              <span
                className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  voiceState === 'recording' ? 'bg-red-500 animate-ping' : 'bg-sphera-green animate-ping'
                }`}
              />
              <span
                className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                  voiceState === 'recording' ? 'bg-red-500' : 'bg-sphera-green'
                }`}
              />
            </span>
            <span className="text-xs font-mono font-semibold text-white tabular-nums">
              {voiceState === 'transcribing' ? 'Transcription…' : formattedRecordingTime}
            </span>
          </div>

          {/* Live Voice Waveform or Browser Interim Preview */}
          <div className="flex-1 min-w-0 flex items-center justify-center gap-[3px] h-8 overflow-hidden px-1">
            {voiceState === 'transcribing' ? (
              <div className="flex items-center gap-2 text-xs text-sphera-text-muted">
                <Loader2 className="w-3.5 h-3.5 text-sphera-green animate-spin" />
                <span className="truncate sphera-shimmer-text font-medium">
                  Conversion de ta voix en texte…
                </span>
              </div>
            ) : liveBrowserInterim ? (
              <p className="text-xs text-white/90 truncate w-full">{liveBrowserInterim}</p>
            ) : (
              waveformLevels.map((lvl, idx) => (
                <span
                  key={idx}
                  className="w-[3px] rounded-full bg-sphera-green/85 transition-all duration-75"
                  style={{ height: `${Math.round(lvl * 24)}px` }}
                />
              ))
            )}
          </div>

          {voiceState === 'recording' && (
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="hidden md:inline text-[10px] text-sphera-text-muted/85 pr-1 select-none">
                Entrée ✓ · Échap ✕
              </span>
              <button
                type="button"
                onClick={cancelVoiceRecording}
                title="Annuler l'enregistrement (Échap)"
                aria-label="Annuler l'enregistrement"
                className="w-8 h-8 rounded-full bg-sphera-surface border border-sphera-border text-sphera-text-muted hover:text-white hover:border-red-400/50 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={stopAndConfirmVoiceRecording}
                title="Terminer et transcrire (Entrée)"
                aria-label="Terminer et transcrire"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-sphera-green hover:bg-green-400 text-black flex items-center justify-center shadow-md shadow-sphera-green/25 transition-transform active:scale-95 cursor-pointer"
              >
                <Check weight="bold" className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      ) : (
      <form
        onSubmit={triggerSubmit}
        className="relative flex items-center gap-1.5 sm:gap-2 bg-sphera-surface-2/95 hover:bg-sphera-surface-2 border border-sphera-border hover:border-sphera-border/90 focus-within:border-sphera-green/60 rounded-[26px] p-1.5 pl-2 shadow-2xl backdrop-blur-xl transition-all"
      >
        {/* 1. Unified '+' Actions Menu (Attachments, @ Context, Web Search) */}
        <div ref={plusMenuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              setModeMenuOpen(false)
              setPlusView('main')
              setContextSearch('')
              setPlusMenuOpen((prev) => !prev)
            }}
            disabled={isSending}
            title="Ajouter un fichier, relier un cours (@) ou activer la recherche Web"
            aria-label="Ouvrir le menu d'options"
            aria-expanded={plusMenuOpen}
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-all cursor-pointer disabled:opacity-40 ${
              plusMenuOpen
                ? 'bg-sphera-green/15 text-sphera-green rotate-45'
                : 'text-sphera-text-muted hover:text-white hover:bg-sphera-surface'
            }`}
          >
            <Plus weight="bold" className="w-4 h-4" />
          </button>

          {plusMenuOpen && (
            <div
              className={`absolute left-0 ${popoverVerticalClass} w-[min(19.5rem,calc(100vw-2rem))] rounded-2xl border border-sphera-border bg-sphera-surface-2 shadow-2xl p-2 z-50 animate-in fade-in duration-150`}
            >
              {plusView === 'main' ? (
                <div className="space-y-1">
                  {/* Action 1: Paperclip — Photos & PDF */}
                  <button
                    type="button"
                    disabled={pendingAttachments.length >= MAX_CHAT_ATTACHMENTS}
                    onClick={() => {
                      setPlusMenuOpen(false)
                      fileInputRef.current?.click()
                    }}
                    className="w-full flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-sphera-surface text-left transition-colors cursor-pointer disabled:opacity-45"
                  >
                    <span className="w-8 h-8 rounded-lg bg-sphera-surface border border-sphera-border flex items-center justify-center text-white shrink-0">
                      <Paperclip className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white">Ajouter photos &amp; fichiers</p>
                      <p className="text-[11px] text-sphera-text-muted truncate">
                        Photo d&apos;exo, schéma ou PDF (ou Ctrl+V)
                      </p>
                    </div>
                  </button>

                  {/* Action 2: @ — Contexte de cours / matière */}
                  <button
                    type="button"
                    onClick={() => {
                      setPlusView('context')
                      setContextSearch('')
                    }}
                    className="w-full flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-sphera-surface text-left transition-colors cursor-pointer"
                  >
                    <span
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                        context
                          ? 'bg-sphera-green/15 border-sphera-green/40 text-sphera-green'
                          : 'bg-sphera-surface border-sphera-border text-white'
                      }`}
                    >
                      <At className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white">Contexte de cours</p>
                      <p className="text-[11px] text-sphera-text-muted truncate">
                        {context ? `Actif : ${context.label}` : 'Discussion libre (hors cours)'}
                      </p>
                    </div>
                    <CaretRight className="w-3.5 h-3.5 text-sphera-text-muted shrink-0" />
                  </button>

                  {/* Action 3: Globe — Recherche Web */}
                  <button
                    type="button"
                    onClick={() => {
                      if (webSearchAvailable === false && !webSearch) {
                        onNotify?.(
                          'Recherche Web indisponible : configure TAVILY_API_KEY côté serveur.',
                          'error',
                        )
                        return
                      }
                      onWebSearchChange(!webSearch)
                      setPlusMenuOpen(false)
                    }}
                    className="w-full flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-sphera-surface text-left transition-colors cursor-pointer"
                  >
                    <span
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                        webSearch
                          ? 'bg-sky-500/15 border-sky-400/45 text-sky-300'
                          : 'bg-sphera-surface border-sphera-border text-sky-300/90'
                      }`}
                    >
                      <Globe weight={webSearch ? 'duotone' : 'regular'} className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-white">Recherche sur le web</p>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                            webSearch
                              ? 'bg-sky-500/20 text-sky-300'
                              : webSearchAvailable === false
                                ? 'bg-sphera-surface text-sphera-text-muted'
                                : 'bg-sphera-surface text-sphera-text-muted'
                          }`}
                        >
                          {webSearch ? 'Forcé' : webSearchAvailable === false ? 'Off' : 'Auto'}
                        </span>
                      </div>
                      <p className="text-[11px] text-sphera-text-muted truncate">
                        {webSearch
                          ? 'Forcée sur chaque message (cliquer pour Auto)'
                          : 'S’active seule si besoin • cliquer pour forcer'}
                      </p>
                    </div>
                  </button>
                </div>
              ) : (
                /* Sub-view: Searchable @ Course / Subject Picker */
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1 pb-1 border-b border-sphera-border/60">
                    <button
                      type="button"
                      onClick={() => setPlusView('main')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-white/90 hover:text-sphera-green transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Contexte de cours</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPlusMenuOpen(false)
                        setPlusView('main')
                      }}
                      className="text-sphera-text-muted hover:text-white cursor-pointer"
                      aria-label="Fermer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {availableCourses.length + plannerSubjects.length > 5 && (
                    <div className="relative">
                      <MagnifyingGlass className="w-3.5 h-3.5 text-sphera-text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={contextSearch}
                        onChange={(e) => setContextSearch(e.target.value)}
                        placeholder="Rechercher un cours ou une matière..."
                        className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-sphera-surface border border-sphera-border text-xs text-white placeholder-sphera-text-muted focus:outline-none focus:border-sphera-green"
                      />
                    </div>
                  )}

                  <div className="max-h-56 overflow-y-auto space-y-1 custom-scrollbar">
                    <button
                      type="button"
                      onClick={() => {
                        onContextChange(null)
                        setPlusMenuOpen(false)
                        setPlusView('main')
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                        !context
                          ? 'bg-sphera-green/15 text-white font-semibold'
                          : 'text-white/80 hover:bg-sphera-surface'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <ChatCircle weight="duotone" className="w-3.5 h-3.5 text-sphera-green shrink-0" />
                        <span>Discussion libre (hors cours)</span>
                      </span>
                      {!context && <Check className="w-3.5 h-3.5 text-sphera-green shrink-0" />}
                    </button>

                    {plannerSubjects.length > 0 && (
                      <>
                        <div className="px-2 pt-1.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-sphera-text-muted">
                          Mes matières
                        </div>
                        {plannerSubjects
                          .filter(
                            (s) =>
                              !contextSearch.trim() ||
                              s.name.toLowerCase().includes(contextSearch.toLowerCase()),
                          )
                          .map((s) => {
                            const isSelected = context?.type === 'subject' && context.id === s.id
                            return (
                              <button
                                key={`subj-${s.id}`}
                                type="button"
                                onClick={() => {
                                  onContextChange({
                                    type: 'subject',
                                    id: s.id,
                                    label: s.name,
                                    color: s.color,
                                  })
                                  setPlusMenuOpen(false)
                                  setPlusView('main')
                                }}
                                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-sphera-green/15 text-white font-semibold'
                                    : 'text-white/85 hover:bg-sphera-surface'
                                }`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: s.color || '#22c55e' }}
                                  />
                                  <span className="truncate">{s.name}</span>
                                </span>
                                {isSelected && <Check className="w-3.5 h-3.5 text-sphera-green shrink-0" />}
                              </button>
                            )
                          })}
                      </>
                    )}

                    {availableCourses.length > 0 && (
                      <>
                        <div className="px-2 pt-1.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-sphera-text-muted">
                          Mes cours
                        </div>
                        {availableCourses
                          .filter(
                            (c) =>
                              !contextSearch.trim() ||
                              c.title.toLowerCase().includes(contextSearch.toLowerCase()),
                          )
                          .slice(0, 15)
                          .map((c) => {
                            const isSelected = context?.type === 'session' && context.id === c.id
                            return (
                              <button
                                key={`sess-${c.id}`}
                                type="button"
                                onClick={() => {
                                  onContextChange({ type: 'session', id: c.id, label: c.title })
                                  setPlusMenuOpen(false)
                                  setPlusView('main')
                                }}
                                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-sphera-green/15 text-white font-semibold'
                                    : 'text-white/85 hover:bg-sphera-surface'
                                }`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <BookOpen className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                                  <span className="truncate">{c.title}</span>
                                </span>
                                {isSelected && <Check className="w-3.5 h-3.5 text-sphera-green shrink-0" />}
                              </button>
                            )
                          })}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 2. Textarea with Dynamic Mode-Aware Placeholder */}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={handleTextareaChange}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          rows={1}
          placeholder={
            pendingAttachments.length > 0
              ? 'Question sur ta pièce jointe…'
              : placeholderOverride && mode === 'tutor' && !context
                ? placeholderOverride
                : currentModeObj.placeholder
          }
          className={`flex-1 min-w-0 bg-transparent border-0 text-xs sm:text-sm text-white placeholder-sphera-text-muted outline-none focus:ring-0 resize-none max-h-32 py-1.5 px-1 leading-relaxed ${
            !value ? 'whitespace-nowrap overflow-hidden text-ellipsis' : ''
          }`}
        />

        {/* 3. Single Pedagogical Mode Selector Pill (Option B) */}
        <div ref={modeMenuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              setPlusMenuOpen(false)
              setPlusView('main')
              setModeMenuOpen((prev) => !prev)
            }}
            disabled={isSending}
            title={`Méthode d'apprentissage : ${currentModeObj.label} — ${currentModeObj.tagline}`}
            aria-label={`Méthode d'apprentissage : ${currentModeObj.label}`}
            aria-expanded={modeMenuOpen}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] sm:text-xs font-medium border transition-all cursor-pointer disabled:opacity-40 ${
              mode !== 'tutor' || modeMenuOpen
                ? 'bg-sphera-surface border-sphera-green/45 text-white'
                : 'bg-sphera-surface/70 border-sphera-border/70 text-sphera-text-muted hover:text-white hover:border-sphera-border'
            }`}
          >
            <CurrentModeIcon weight="duotone" className={`w-3.5 h-3.5 shrink-0 ${currentModeObj.accentClass}`} />
            <span className="hidden xs:inline sm:inline">{currentModeObj.label}</span>
            <CaretDown className="w-3 h-3 text-sphera-text-muted shrink-0" />
          </button>

          {modeMenuOpen && (
            <div
              className={`absolute right-0 ${popoverVerticalClass} w-[min(21rem,calc(100vw-2rem))] rounded-2xl border border-sphera-border bg-sphera-surface-2 shadow-2xl p-2.5 z-50 animate-in fade-in duration-150`}
            >
              <div className="px-2 pb-2 mb-1.5 border-b border-sphera-border/60">
                <p className="text-xs font-bold text-white">Méthode d&apos;apprentissage</p>
                <p className="text-[11px] text-sphera-text-muted mt-0.5">
                  Choisis comment Sphera t&apos;accompagne dans cette discussion.
                </p>
              </div>
              <div className="space-y-1">
                {CHAT_MODES.map((m) => {
                  const Icon = m.icon
                  const isSelected = mode === m.id
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        onModeChange(m.id)
                        setModeMenuOpen(false)
                        textareaRef.current?.focus()
                      }}
                      className={`w-full flex items-start gap-2.5 p-2.5 rounded-xl text-left border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-sphera-green/12 border-sphera-green/40'
                          : 'bg-transparent border-transparent hover:bg-sphera-surface'
                      }`}
                    >
                      <span className="w-8 h-8 rounded-lg bg-sphera-surface border border-sphera-border flex items-center justify-center shrink-0 mt-0.5">
                        <Icon weight="duotone" className={`w-4 h-4 ${m.accentClass}`} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-white">{m.label}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-sphera-surface border border-sphera-border/70 text-sphera-text-muted">
                              {m.badge}
                            </span>
                          </div>
                          {isSelected && <Check className="w-3.5 h-3.5 text-sphera-green shrink-0" />}
                        </div>
                        <p className="text-[11px] font-medium text-white/85 mt-0.5">{m.tagline}</p>
                        <p className="text-[11px] text-sphera-text-muted leading-snug mt-0.5">
                          {m.description}
                        </p>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* 4. Voice Dictation Pro Button (Groq Whisper + Browser fallback) */}
        {!isSending && (
          <button
            type="button"
            onClick={startVoiceRecording}
            disabled={isUploadingAttachments}
            title="Dicter au micro (transcription instantanée)"
            aria-label="Dicter au micro"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full text-sphera-text-muted hover:text-white hover:bg-sphera-surface disabled:opacity-40 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <Microphone className="w-4 h-4" />
          </button>
        )}

        {/* 5. Primary Send / Stop Action */}
        {isSending && onStop ? (
          <button
            type="button"
            onClick={onStop}
            title="Arrêter la réponse"
            aria-label="Arrêter la réponse"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-sphera-green hover:bg-green-400 text-black flex items-center justify-center shrink-0 transition-all shadow-[0_0_15px_rgba(34,197,94,0.3)] cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={(!value.trim() && readyAttachments.length === 0) || isUploadingAttachments || isSending}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-sphera-green hover:bg-green-400 disabled:opacity-40 text-black flex items-center justify-center shrink-0 transition-transform active:scale-95 shadow-md shadow-sphera-green/20 cursor-pointer"
            title="Envoyer"
            aria-label="Envoyer"
          >
            {isSending ? (
              <Loader2 className="w-4 h-4 animate-spin text-black" />
            ) : (
              <ArrowUp className="w-4 h-4 font-bold" />
            )}
          </button>
        )}
      </form>
      )}
    </div>
  )
}
