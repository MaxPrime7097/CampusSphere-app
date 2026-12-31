import React, { useState, useEffect } from 'react'
import { Copy, Check, ThumbsUp, ThumbsDown, PencilSimple, ArrowCounterClockwise as RotateCcw, NotePencil, CaretDown, CaretUp, Globe, ArrowSquareOut, Sparkle, MagnifyingGlass, BookOpen, Image as ImageIcon, FilePdf, X } from "@phosphor-icons/react";
import { useTranslation } from 'react-i18next'
import { MarkdownRenderer } from './MarkdownRenderer'
import { ChatActionCard } from './ChatActionCard'
import {
  resolveMediaUrl,
  type AgenticStudyTool,
  type ChatActionEnvelope,
  type ChatActionSpec,
  type ChatAttachment,
  type WebSource,
} from '../../services/spheraApi'

interface AiMessageItemProps {
  question: string
  answer: string
  index?: number
  sources?: WebSource[]
  attachments?: ChatAttachment[]
  actions?: ChatActionEnvelope[]
  threadId?: number | null
  targetSessionId?: number | null
  targetSubjectId?: number | null
  onNotify?: (message: string, type?: 'success' | 'error') => void
  status?: string | null
  searchQuery?: string | null
  hasCourseContext?: boolean
  onEdit?: (index: number, newQuestion: string) => void
  onRegenerate?: (index: number) => void
  onCreateNote?: (question: string, answer: string) => void
  onSelectSuggestion?: (question: string) => void
  disabled?: boolean
}

const THINKING_STEPS_FREE = [
  'Réflexion en cours…',
  'Analyse de ta question…',
  'Structuration de la réponse…',
]

const THINKING_STEPS_COURSE = [
  'Lecture de ton cours…',
  'Analyse des passages clés…',
  'Rédaction de la réponse…',
]

const THINKING_STEPS_VISION = [
  'Analyse de l’image…',
  'Lecture des équations et schémas…',
  'Rédaction de la réponse…',
]

/**
 * Safety net: ensures clickable rebound suggestions are ALWAYS written in the
 * student's voice (ready to send as the student's next message), even if an LLM
 * slips into tutor-style phrasing like "Aimerais-tu que je t'explique X ?".
 */
function normalizeStudentSuggestion(raw: string): string {
  const s = raw.trim().replace(/^[-*•\d.]+\s*/, '')
  if (!s) return ''

  // French tutor-voice patterns -> student voice
  const frJeT = s.match(
    /^(?:aimerais-tu|veux-tu|souhaites-tu|voulez-vous|est-ce que tu veux|est-ce que tu aimerais)\s+que\s+je\s+t['’](.+)$/i,
  )
  if (frJeT) {
    return `Peux-tu m'${frJeT[1].trim()}`
  }

  const frJeTe = s.match(
    /^(?:aimerais-tu|veux-tu|souhaites-tu|voulez-vous|est-ce que tu veux|est-ce que tu aimerais)\s+que\s+je\s+te\s+(.+)$/i,
  )
  if (frJeTe) {
    return `Peux-tu me ${frJeTe[1].trim()}`
  }

  const frJe = s.match(
    /^(?:aimerais-tu|veux-tu|souhaites-tu|voulez-vous|est-ce que tu veux|est-ce que tu aimerais)\s+que\s+j(?:e\s+|['’])(.+)$/i,
  )
  if (frJe) {
    return `Peux-tu ${frJe[1].trim()}`
  }

  const frQuOn = s.match(
    /^(?:aimerais-tu|veux-tu|souhaites-tu|voulez-vous|est-ce que tu veux|est-ce que tu aimerais)\s+qu['’]on\s+(.+)$/i,
  )
  if (frQuOn) {
    return `Pouvons-nous ${frQuOn[1].trim()}`
  }

  const frInf = s.match(
    /^(?:aimerais-tu|veux-tu|souhaites-tu|voulez-vous|est-ce que tu veux|est-ce que tu aimerais)\s+(.+)$/i,
  )
  if (frInf) {
    const rest = frInf[1].trim()
    return `Je voudrais ${rest}`
  }

  // English tutor-voice patterns -> student voice
  const enMeTo = s.match(/^(?:would you like|do you want)\s+me\s+to\s+(.+)$/i)
  if (enMeTo) {
    return `Can you ${enMeTo[1].trim()}`
  }

  const enShallI = s.match(/^(?:shall i|should i|can i)\s+(.+)$/i)
  if (enShallI) {
    return `Can you ${enShallI[1].trim()}`
  }

  const enTo = s.match(/^(?:would you like|do you want)\s+to\s+(.+)$/i)
  if (enTo) {
    return `Let's ${enTo[1].trim()}`
  }

  return s
}

export function AiMessageItem({ question, answer, index, sources, attachments, actions, threadId, targetSessionId, targetSubjectId, onNotify, status, searchQuery, hasCourseContext, onEdit, onRegenerate, onCreateNote, onSelectSuggestion, disabled }: AiMessageItemProps) {
  const { t } = useTranslation('study')
  const [copied, setCopied] = useState(false)
  const [noteSaved, setNoteSaved] = useState(false)
  const [feedback, setFeedback] = useState<'up' | 'down' | null>(null)
  const [isEditing, setIsEditing] = useState(false)
  const [editText, setEditText] = useState(question)
  const [isQuestionExpanded, setIsQuestionExpanded] = useState(false)
  const [thinkingStepIdx, setThinkingStepIdx] = useState(0)
  const [sourcesExpanded, setSourcesExpanded] = useState(true)
  const [lightboxImage, setLightboxImage] = useState<{ url: string; name: string } | null>(null)

  const isLoading = answer === '...'

  useEffect(() => {
    if (!isLoading) {
      setThinkingStepIdx(0)
      return
    }
    const interval = setInterval(() => {
      setThinkingStepIdx((prev) => (prev + 1) % 3)
    }, 2200)
    return () => clearInterval(interval)
  }, [isLoading])

  const isLongQuestion = React.useMemo(() => {
    if (!question) return false
    return question.length > 260 || question.split('\n').length > 4
  }, [question])

  const { cleanAnswer, suggestions, parsedActions } = React.useMemo(() => {
    if (!answer) {
      return { cleanAnswer: '', suggestions: [] as string[], parsedActions: [] as ChatActionEnvelope[] }
    }

    // Extract complete [ACTION]{...}[/ACTION] blocks (for historical reloads when SSE actions aren't in memory)
    const VALID_STUDY_TOOLS = new Set<string>(['fiche', 'quiz', 'flashcards', 'mindmap'])
    const rawLight: ChatActionSpec[] = []
    const rawHeavy: ChatActionSpec[] = []
    for (const m of answer.matchAll(/\[ACTION\]([\s\S]*?)\[\/ACTION\]/gi)) {
      const rawJson = (m[1] || '').trim()
      if (!rawJson) continue
      try {
        const parsed = JSON.parse(rawJson) as ChatActionSpec
        if (!parsed || typeof parsed.type !== 'string') continue
        if (parsed.type === 'remember_note' || parsed.type === 'add_subject_exam') {
          if (rawLight.length < 5) rawLight.push(parsed)
        } else if (parsed.type === 'create_course_session') {
          const cleanTools = Array.isArray(parsed.tools)
            ? Array.from(
                new Set(
                  parsed.tools
                    .map((t) => String(t).trim().toLowerCase())
                    .filter((t): t is AgenticStudyTool => VALID_STUDY_TOOLS.has(t)),
                ),
              )
            : []
          rawHeavy.push({
            ...parsed,
            tools: cleanTools.length > 0 ? cleanTools.slice(0, 4) : ['fiche'],
          })
        } else {
          rawHeavy.push(parsed)
        }
      } catch {
        // Ignore malformed/partial JSON while streaming
      }
    }

    // Mirror backend auto-merge for multiple study generation blocks in the same turn
    const studyGen = rawHeavy.filter(
      (a): a is Extract<ChatActionSpec, { type: 'generate_artefact' | 'create_course_session' }> =>
        a.type === 'generate_artefact' || a.type === 'create_course_session',
    )
    const otherHeavy = rawHeavy.filter(
      (a) => a.type !== 'generate_artefact' && a.type !== 'create_course_session',
    )
    let mergedStudy: ChatActionSpec[] = studyGen
    if (studyGen.length >= 2) {
      const combinedTools: AgenticStudyTool[] = []
      let title = ''
      let useAttachedCourse: boolean | undefined
      let subjectId: number | undefined
      let subjectName: string | undefined
      for (const act of studyGen) {
        if (!subjectId && act.subjectId) subjectId = act.subjectId
        if (!subjectName && act.subjectName) subjectName = act.subjectName
        if (act.type === 'create_course_session') {
          if (!title) title = act.title
          for (const t of act.tools) {
            if (!combinedTools.includes(t)) combinedTools.push(t)
          }
          if (act.useAttachedCourse === false) useAttachedCourse = false
        } else {
          if (!title) title = act.topic
          if (!combinedTools.includes(act.toolType)) combinedTools.push(act.toolType)
          if (act.useAttachedCourse === false) useAttachedCourse = false
        }
      }
      mergedStudy = [
        {
          type: 'create_course_session',
          title: title || 'Session de révision',
          tools: combinedTools.length > 0 ? combinedTools.slice(0, 4) : ['fiche'],
          ...(useAttachedCourse !== undefined ? { useAttachedCourse } : {}),
          ...(subjectId !== undefined ? { subjectId } : {}),
          ...(subjectName ? { subjectName } : {}),
        },
      ]
    }

    const finalParsedSpecs = [...rawLight, ...[...otherHeavy, ...mergedStudy].slice(0, 2)]
    const extractedActions: ChatActionEnvelope[] = finalParsedSpecs.map((spec, idx) => {
      const isAutoType = spec.type === 'remember_note' || spec.type === 'add_subject_exam'
      return {
        id: `parsed-${index ?? 0}-${idx}`,
        action: spec,
        status: isAutoType ? 'executed' : 'pending',
        ...(spec.type === 'add_subject_exam'
          ? { linkUrl: '/subjects', linkLabel: 'Voir mes matières' }
          : {}),
      }
    })

    const completeMatch = answer.match(/\[SUGGESTIONS\]([\s\S]*?)\[\/SUGGESTIONS\]/i)
    // Strip complete/incomplete [ACTION] and [SUGGESTIONS] blocks + partial opening tags during streaming
    let clean = answer
      .replace(/\[ACTION\][\s\S]*?(?:\[\/ACTION\]|$)/gi, '')
      .replace(/\[SUGGESTIONS\][\s\S]*?(?:\[\/SUGGESTIONS\]|$)/gi, '')
    clean = clean
      .replace(/\[(?:S(?:U(?:G(?:G(?:E(?:S(?:T(?:I(?:O(?:N(?:S)?)?)?)?)?)?)?)?)?)?)?$/i, '')
      .replace(/\[(?:A(?:C(?:T(?:I(?:O(?:N)?)?)?)?)?)?$/i, '')
      .trimEnd()

    const list = completeMatch
      ? completeMatch[1]
          .split('\n')
          .map(normalizeStudentSuggestion)
          .filter(Boolean)
          .slice(0, 2)
      : []

    return { cleanAnswer: clean, suggestions: list, parsedActions: extractedActions }
  }, [answer, index])

  const effectiveActions = actions && actions.length > 0 ? actions : parsedActions

  useEffect(() => {
    setEditText(question)
  }, [question])

  const [questionCopied, setQuestionCopied] = useState(false)

  const handleCopyQuestion = () => {
    navigator.clipboard.writeText(question)
    setQuestionCopied(true)
    setTimeout(() => setQuestionCopied(false), 2000)
  }

  const handleCopy = () => {
    navigator.clipboard.writeText(cleanAnswer)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleFeedback = (type: 'up' | 'down') => {
    setFeedback(prev => (prev === type ? null : type))
  }

  const handleSaveEdit = () => {
    const trimmed = editText.trim()
    if (!trimmed) return
    setIsEditing(false)
    if (trimmed !== question && onEdit && index !== undefined) {
      onEdit(index, trimmed)
    }
  }

  const isVisionThinking =
    status === 'analyzing_image' || Boolean(attachments && attachments.some((a) => a.type === 'image'))
  const isCourseThinking = !isVisionThinking && (status === 'reading_course' || Boolean(hasCourseContext))
  const thinkingSteps = isVisionThinking
    ? THINKING_STEPS_VISION
    : isCourseThinking
      ? THINKING_STEPS_COURSE
      : THINKING_STEPS_FREE
  const currentThinkingLabel = thinkingSteps[thinkingStepIdx % thinkingSteps.length]

  useEffect(() => {
    if (!lightboxImage) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxImage(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lightboxImage])

  return (
    <div className="flex flex-col gap-5 py-4 border-b border-sphera-border/30 last:border-b-0 animate-in fade-in duration-300">
      {/* 1. User Message: Aligned Right with edit and copy options */}
      <div className="flex justify-end w-full group">
        {isEditing ? (
          <div className="w-full max-w-[85%] sm:max-w-[75%] bg-sphera-surface-2 border border-sphera-green/50 rounded-2xl p-3 shadow-lg flex flex-col gap-2">
            <textarea
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  handleSaveEdit()
                } else if (e.key === 'Escape') {
                  setIsEditing(false)
                  setEditText(question)
                }
              }}
              rows={Math.min(5, Math.max(2, editText.split('\n').length))}
              className="w-full bg-sphera-surface/80 text-white text-sm rounded-xl p-2.5 border border-sphera-border focus:border-sphera-green focus:outline-none resize-none leading-relaxed"
              placeholder={t('aiMessage.editPlaceholder')}
              autoFocus
            />
            <div className="flex items-center justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false)
                  setEditText(question)
                }}
                className="px-3 py-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors cursor-pointer"
              >
                {t('aiMessage.cancel')}
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={!editText.trim()}
                className="px-3 py-1.5 rounded-lg bg-sphera-green text-black font-medium hover:bg-green-400 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {t('aiMessage.send')}
              </button>
            </div>
          </div>
        ) : (
          <div className="relative flex items-center gap-1.5 max-w-[85%] sm:max-w-[75%]">
            <button
              type="button"
              onClick={handleCopyQuestion}
              title={questionCopied ? "Copié !" : "Copier la question"}
              aria-label="Copier la question"
              className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface-2 shrink-0 cursor-pointer"
            >
              {questionCopied ? (
                <Check className="w-3.5 h-3.5 text-sphera-green" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
            {onEdit && index !== undefined && !disabled && (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                title={t('aiMessage.editTooltip')}
                aria-label={t('aiMessage.editTooltip')}
                className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity p-1.5 rounded-lg text-sphera-text-muted hover:text-white hover:bg-sphera-surface-2 shrink-0 cursor-pointer"
              >
                <PencilSimple className="w-3.5 h-3.5" />
              </button>
            )}
            <div className="px-4 py-2.5 rounded-2xl rounded-tr-xs bg-sphera-surface-2 border border-sphera-border/70 text-white text-sm leading-relaxed shadow-sm space-y-2">
              {attachments && attachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {attachments.map((att, aIdx) => {
                    const resolvedUrl = resolveMediaUrl(att.url)
                    if (att.type === 'image') {
                      return (
                        <button
                          key={`${att.storageKey}-${aIdx}`}
                          type="button"
                          onClick={() => setLightboxImage({ url: resolvedUrl, name: att.name })}
                          title={`Agrandir ${att.name}`}
                          className="group/img relative overflow-hidden rounded-xl border border-sphera-border/80 hover:border-sphera-green/60 bg-sphera-bg transition-all cursor-zoom-in"
                        >
                          <img
                            src={resolvedUrl}
                            alt={att.name}
                            loading="lazy"
                            className="max-h-44 max-w-[220px] object-cover block group-hover/img:scale-[1.02] transition-transform"
                          />
                        </button>
                      )
                    }
                    return (
                      <a
                        key={`${att.storageKey}-${aIdx}`}
                        href={resolvedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-sphera-surface border border-sphera-border/80 hover:border-sphera-green/50 text-xs text-white/90 hover:text-white transition-colors max-w-[240px]"
                      >
                        <FilePdf weight="duotone" className="w-4 h-4 text-rose-400 shrink-0" />
                        <span className="truncate font-medium">{att.name}</span>
                      </a>
                    )
                  })}
                </div>
              )}
              <p className={`whitespace-pre-wrap break-words ${isLongQuestion && !isQuestionExpanded ? 'line-clamp-4' : ''}`}>
                {question}
              </p>
              {isLongQuestion && (
                <button
                  type="button"
                  onClick={() => setIsQuestionExpanded((prev) => !prev)}
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-sphera-green hover:text-green-300 transition-colors cursor-pointer"
                >
                  {isQuestionExpanded ? (
                    <>
                      <CaretUp className="w-3 h-3" />
                      <span>Réduire</span>
                    </>
                  ) : (
                    <>
                      <CaretDown className="w-3 h-3" />
                      <span>Voir plus</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 2. AI Response: Full-width, NO bubble, NO avatar, beautiful modern typography */}
      <div className="w-full flex flex-col items-start pr-1 sm:pr-4">
        {isLoading ? (
          status === 'searching_web' ? (
            /* Live Web Search Progress (Phase 1: querying Tavily) */
            <div className="my-1.5 flex flex-col gap-2 px-3.5 py-2.5 rounded-2xl bg-sky-500/[0.07] border border-sky-400/25 max-w-md animate-in fade-in duration-200">
              <div className="flex items-center gap-2">
                <span className="relative flex h-5 w-5 items-center justify-center shrink-0">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-sky-400/25 animate-ping" />
                  <Globe weight="duotone" className="relative w-4 h-4 text-sky-400" />
                </span>
                <span className="text-xs sm:text-[13px] font-semibold sphera-shimmer-text-sky">
                  Recherche sur le web…
                </span>
              </div>
              {searchQuery && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sphera-surface/80 border border-sphera-border/70 text-[11px] text-sphera-text-muted max-w-full">
                  <MagnifyingGlass className="w-3 h-3 text-sky-400 shrink-0" />
                  <span className="truncate">« {searchQuery} »</span>
                </div>
              )}
            </div>
          ) : sources && sources.length > 0 ? (
            /* Live Web Search Progress (Phase 2: sources retrieved, synthesizing answer) */
            <div className="my-1.5 flex flex-col gap-2 px-3.5 py-2.5 rounded-2xl bg-sky-500/[0.06] border border-sky-400/25 max-w-md animate-in fade-in duration-200">
              <div className="flex items-center gap-2.5">
                <div className="flex items-center -space-x-1.5 shrink-0">
                  {sources.slice(0, 4).map((src, idx) => (
                    <span
                      key={idx}
                      className="w-5 h-5 rounded-full bg-sphera-surface-2 border border-sphera-border flex items-center justify-center overflow-hidden shadow-xs"
                    >
                      {src.favicon ? (
                        <img
                          src={src.favicon}
                          alt=""
                          className="w-3 h-3 object-contain"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none'
                          }}
                        />
                      ) : (
                        <Globe className="w-3 h-3 text-sky-400" />
                      )}
                    </span>
                  ))}
                </div>
                <span className="text-xs sm:text-[13px] font-semibold sphera-shimmer-text-sky">
                  {sources.length} source{sources.length > 1 ? 's' : ''} consultée{sources.length > 1 ? 's' : ''} — Synthèse en cours…
                </span>
              </div>
            </div>
          ) : (
            /* Modern ChatGPT/Claude-style Shimmering Thinking State */
            <div className="my-2 flex items-center gap-2.5 py-1 px-0.5 animate-in fade-in duration-200">
              <span className="relative flex h-5 w-5 items-center justify-center shrink-0">
                <span className="absolute inline-flex h-full w-full rounded-full bg-sphera-green/20 animate-ping [animation-duration:2.2s]" />
                {isVisionThinking ? (
                  <ImageIcon weight="duotone" className="relative w-4 h-4 text-sphera-green" />
                ) : isCourseThinking ? (
                  <BookOpen weight="duotone" className="relative w-4 h-4 text-sphera-green" />
                ) : (
                  <Sparkle weight="duotone" className="relative w-4 h-4 text-sphera-green" />
                )}
              </span>
              <span className="text-xs sm:text-[13px] font-medium sphera-shimmer-text tracking-[-0.01em]">
                {currentThinkingLabel}
              </span>
            </div>
          )
        ) : (
          <div className="w-full space-y-3">
            <MarkdownRenderer content={cleanAnswer} className="text-white/95" />

            {/* Interactive Hybrid Agentic Action Cards */}
            {effectiveActions.length > 0 && !isLoading && (
              <div className="pt-1 space-y-2">
                {effectiveActions.map((env) => (
                  <ChatActionCard
                    key={env.id}
                    envelope={env}
                    threadId={threadId}
                    targetSessionId={targetSessionId}
                    targetSubjectId={targetSubjectId}
                    questionText={question}
                    answerText={cleanAnswer}
                    attachments={attachments}
                    onNotify={onNotify}
                  />
                ))}
              </div>
            )}

            {/* Grounded Web Sources strip (Perplexity / ChatGPT Search style) */}
            {sources && sources.length > 0 && (
              <div className="pt-2 space-y-2">
                <button
                  type="button"
                  onClick={() => setSourcesExpanded((prev) => !prev)}
                  className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-sphera-surface-2/75 hover:bg-sphera-surface-2 border border-sphera-border/70 hover:border-sky-400/40 text-[11px] font-semibold text-white/85 transition-all cursor-pointer"
                >
                  <span className="flex items-center -space-x-1.5">
                    {sources.slice(0, 3).map((src, idx) => (
                      <span
                        key={idx}
                        className="w-4 h-4 rounded-full bg-sphera-surface border border-sphera-border flex items-center justify-center overflow-hidden"
                      >
                        {src.favicon ? (
                          <img
                            src={src.favicon}
                            alt=""
                            className="w-2.5 h-2.5 object-contain"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = 'none'
                            }}
                          />
                        ) : (
                          <Globe className="w-2.5 h-2.5 text-sky-400" />
                        )}
                      </span>
                    ))}
                  </span>
                  <span className="text-sky-300/95">
                    {sources.length} source{sources.length > 1 ? 's' : ''} web
                  </span>
                  {sourcesExpanded ? (
                    <CaretUp className="w-3 h-3 text-sphera-text-muted" />
                  ) : (
                    <CaretDown className="w-3 h-3 text-sphera-text-muted" />
                  )}
                </button>

                {sourcesExpanded && (
                  <div className="flex flex-wrap gap-1.5 animate-in fade-in duration-150">
                    {sources.map((src, sIdx) => (
                      <a
                        key={`${src.url}-${sIdx}`}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`${src.title} — ${src.url}`}
                        className="group/src inline-flex items-center gap-1.5 max-w-[235px] px-2.5 py-1 rounded-lg bg-sphera-surface-2/80 hover:bg-sphera-surface-2 border border-sphera-border/70 hover:border-sky-400/50 text-[11px] text-white/85 hover:text-white transition-all"
                      >
                        <span className="inline-flex items-center justify-center w-4 h-4 rounded-sm bg-sky-500/15 text-sky-300 font-bold text-[10px] shrink-0">
                          {sIdx + 1}
                        </span>
                        {src.favicon ? (
                          <img
                            src={src.favicon}
                            alt=""
                            className="w-3 h-3 rounded-xs shrink-0 object-contain"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = 'none'
                            }}
                          />
                        ) : (
                          <Globe className="w-3 h-3 text-sphera-text-muted shrink-0" />
                        )}
                        <span className="truncate font-medium">{src.title || src.domain}</span>
                        <ArrowSquareOut className="w-3 h-3 text-sphera-text-muted group-hover/src:text-sky-300 shrink-0" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Action Toolbar: Copy, Thumbs Up, Thumbs Down */}
            <div className="flex items-center gap-1 pt-2 text-sphera-text-muted">
              <button
                type="button"
                onClick={handleCopy}
                title={t('aiMessage.copy')}
                aria-label={t('aiMessage.copy')}
                className="flex items-center gap-1.5 px-2 py-1 rounded-md text-xs hover:text-white hover:bg-sphera-surface-2 transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-sphera-green" />
                    <span className="text-sphera-green text-[11px]">{t('aiMessage.copied')}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span className="text-[11px]">{t('aiMessage.copy')}</span>
                  </>
                )}
              </button>

              <span className="text-sphera-border px-1">•</span>

              <button
                type="button"
                onClick={() => handleFeedback('up')}
                title={t('aiMessage.helpful')}
                aria-label={t('aiMessage.helpful')}
                className={`p-1.5 rounded-md text-xs transition-colors ${
                  feedback === 'up'
                    ? 'text-sphera-green bg-sphera-green/10'
                    : 'hover:text-white hover:bg-sphera-surface-2'
                }`}
              >
                <ThumbsUp className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => handleFeedback('down')}
                title={t('aiMessage.improve')}
                aria-label={t('aiMessage.improve')}
                className={`p-1.5 rounded-md text-xs transition-colors ${
                  feedback === 'down'
                    ? 'text-red-400 bg-red-400/10'
                    : 'hover:text-white hover:bg-sphera-surface-2'
                }`}
              >
                <ThumbsDown className="w-3.5 h-3.5" />
              </button>

              {onCreateNote && !isLoading && (
                <>
                  <span className="text-sphera-border px-1">•</span>
                  <button
                    type="button"
                    onClick={() => {
                      onCreateNote(question, cleanAnswer)
                      setNoteSaved(true)
                      setTimeout(() => setNoteSaved(false), 2200)
                    }}
                    title="Enregistrer cette réponse dans mes notes"
                    aria-label="En créer une note"
                    className="flex items-center gap-1.5 px-2 py-1 rounded-md text-xs text-sphera-text-muted hover:text-amber-300 hover:bg-amber-400/10 transition-colors active:scale-95 cursor-pointer"
                  >
                    {noteSaved ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-amber-400" />
                        <span className="text-amber-400 text-[11px] font-medium">Note enregistrée !</span>
                      </>
                    ) : (
                      <>
                        <NotePencil className="w-3.5 h-3.5 text-amber-400/80" />
                        <span className="text-[11px] text-zinc-300 hover:text-white">En créer une note</span>
                      </>
                    )}
                  </button>
                </>
              )}

              {onRegenerate && index !== undefined && !disabled && (
                <>
                  <span className="text-sphera-border px-1">•</span>
                  <button
                    type="button"
                    onClick={() => onRegenerate(index)}
                    title={t('aiMessage.regenerate')}
                    aria-label={t('aiMessage.regenerate')}
                    className="flex items-center gap-1.5 px-2 py-1 rounded-md text-xs text-sphera-text-muted hover:text-white hover:bg-sphera-surface-2 transition-colors active:scale-95"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="text-[11px] hidden sm:inline">{t('aiMessage.regenerate')}</span>
                  </button>
                </>
              )}
            </div>

            {/* Rebound Follow-up Suggestions (No icons, clean text pills) */}
            {suggestions.length > 0 && onSelectSuggestion && !isLoading && (
              <div className="mt-4 pt-3 border-t border-sphera-border/50 flex flex-col gap-2">
                {suggestions.map((sug, sIdx) => (
                  <button
                    key={sIdx}
                    type="button"
                    disabled={disabled}
                    onClick={() => onSelectSuggestion(sug)}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl border border-sphera-border/70 hover:border-sphera-green/50 bg-sphera-surface-2/40 hover:bg-sphera-surface-2 text-xs text-sphera-text hover:text-white transition-all cursor-pointer leading-relaxed disabled:opacity-50"
                  >
                    <span>{sug}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Full-screen Image Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setLightboxImage(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            aria-label="Fermer l'aperçu"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxImage.url}
            alt={lightboxImage.name}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] max-w-[92vw] rounded-2xl border border-white/15 shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  )
}
