import React, { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  Brain,
  CalendarBlank,
  CalendarCheck,
  Cards,
  Exam,
  FolderSimple,
  NotePencil,
  BookOpen,
  Sparkle,
  CheckCircle,
  Check,
  ArrowRight,
  ArrowCounterClockwise,
  Spinner as Loader2,
  Target,
  WarningCircle,
} from '@phosphor-icons/react'
import {
  executeChatAction,
  undoChatAction,
  type AgenticStudyTool,
  type ChatActionEnvelope,
  type ChatActionSpec,
  type ChatAttachment,
} from '../../services/spheraApi'
import {
  invalidateSpheraPlanner,
  invalidateSpheraSessions,
  usePlannerSubjectsQuery,
  useSessionsQuery,
} from '../../hooks/useSpheraQueries'

interface ChatActionCardProps {
  envelope: ChatActionEnvelope
  threadId?: number | null
  targetSessionId?: number | null
  targetSubjectId?: number | null
  questionText: string
  answerText: string
  attachments?: ChatAttachment[]
  onNotify?: (message: string, type?: 'success' | 'error') => void
}

interface SessionOptionLike {
  id: number | string
  source_filename?: string
  sourceFilename?: string
  resource_title?: string
}

function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message
    if (typeof msg === 'string' && msg) return msg
  }
  return fallback
}

const COURSE_TOOL_OPTIONS: Array<{ id: AgenticStudyTool; label: string }> = [
  { id: 'fiche', label: 'Fiche' },
  { id: 'quiz', label: 'Quiz' },
  { id: 'flashcards', label: 'Flashcards' },
  { id: 'mindmap', label: 'Mindmap' },
]

export function ChatActionCard({
  envelope,
  threadId,
  targetSessionId,
  targetSubjectId,
  questionText,
  answerText,
  attachments,
  onNotify,
}: ChatActionCardProps) {
  const { action } = envelope
  const [status, setStatus] = useState<'pending' | 'running' | 'executed' | 'undone' | 'error'>(
    envelope.status === 'executed'
      ? 'executed'
      : envelope.status === 'undone'
        ? 'undone'
        : envelope.status === 'error'
          ? 'error'
          : 'pending',
  )
  const [summary, setSummary] = useState<string | undefined>(envelope.summary)
  const [linkUrl, setLinkUrl] = useState<string | undefined>(envelope.linkUrl)
  const [linkLabel, setLinkLabel] = useState<string | undefined>(envelope.linkLabel)
  const [subjectLink, setSubjectLink] = useState<{ url: string; name: string } | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [selectedSessionId, setSelectedSessionId] = useState<number | ''>(targetSessionId ?? '')
  const [selectedTools, setSelectedTools] = useState<AgenticStudyTool[]>(() =>
    action.type === 'create_course_session' && action.tools.length > 0
      ? Array.from(new Set(action.tools))
      : ['fiche'],
  )

  const { data: rawSubjects = [] } = usePlannerSubjectsQuery()
  const activeSubjects = useMemo(
    () => rawSubjects.filter((s) => s.status !== 'archive'),
    [rawSubjects],
  )

  const initialSubjectSelection = useMemo<number | ''>(() => {
    if (
      (action.type === 'create_course_session' ||
        action.type === 'generate_artefact' ||
        action.type === 'cross_annale_with_subject') &&
      action.subjectId
    ) {
      return action.subjectId
    }
    if (
      (action.type === 'create_course_session' ||
        action.type === 'generate_artefact' ||
        action.type === 'cross_annale_with_subject') &&
      action.subjectName
    ) {
      const needle = action.subjectName.trim().toLowerCase()
      const matched = activeSubjects.find(
        (s) =>
          s.name.trim().toLowerCase() === needle ||
          s.name.trim().toLowerCase().includes(needle) ||
          needle.includes(s.name.trim().toLowerCase()),
      )
      if (matched) return matched.id
      return ''
    }
    if (targetSubjectId) return targetSubjectId
    return ''
  }, [action, activeSubjects, targetSubjectId])

  const [subjectOverride, setSubjectOverride] = useState<number | '' | undefined>(undefined)
  const effectiveSelectedSubjectId =
    subjectOverride !== undefined ? subjectOverride : initialSubjectSelection

  const toggleCourseTool = (toolId: AgenticStudyTool) => {
    setSelectedTools((prev) => {
      if (prev.includes(toolId)) {
        // Keep at least 1 tool selected so the card is always ready to run
        if (prev.length <= 1) return prev
        return prev.filter((t) => t !== toolId)
      }
      return [...prev, toolId]
    })
  }

  const { data: rawSessions = [] } = useSessionsQuery()
  const availableCourses = useMemo<Array<{ id: number; title: string }>>(() => {
    return ((rawSessions || []) as SessionOptionLike[])
      .filter(
        (s) =>
          s.source_filename !== 'Discussion libre' &&
          s.source_filename !== '__sphera_standalone_chat__' &&
          s.sourceFilename !== '__sphera_standalone_chat__',
      )
      .map((s) => ({
        id: Number(s.id),
        title: String(s.resource_title || s.source_filename || `Cours #${s.id}`),
      }))
  }, [rawSessions])

  const effectiveTargetSessionId =
    targetSessionId ?? (typeof selectedSessionId === 'number' ? selectedSessionId : null)

  const hasPdfAttachment = useMemo(
    () => (attachments || []).some((a) => a.type === 'pdf' || /\.pdf$/i.test(a.name || '')),
    [attachments],
  )

  const selectedSubjectObj = useMemo(
    () =>
      typeof effectiveSelectedSubjectId === 'number'
        ? activeSubjects.find((s) => s.id === effectiveSelectedSubjectId) ?? null
        : null,
    [activeSubjects, effectiveSelectedSubjectId],
  )

  const sourceHintLabel = useMemo(() => {
    if (action.type !== 'create_course_session' && action.type !== 'generate_artefact') return null
    if (hasPdfAttachment) return 'Source : PDF joint'
    if (effectiveTargetSessionId && action.useAttachedCourse !== false) return 'Source : cours lié (@)'
    if (selectedSubjectObj && action.useAttachedCourse !== false) {
      return `Source : cours de ${selectedSubjectObj.name} / discussion`
    }
    return 'Source : discussion / cours généré sur le sujet'
  }, [action, effectiveTargetSessionId, hasPdfAttachment, selectedSubjectObj])

  const handleExecute = async () => {
    if (status === 'running') return
    if (action.type === 'save_note' && !effectiveTargetSessionId) {
      setErrorMsg('Sélectionne un cours cible avant d’enregistrer la note.')
      return
    }
    setErrorMsg(null)
    setStatus('running')
    try {
      const storageKeys = (attachments || []).map((a) => a.storageKey).filter(Boolean)
      const chosenSubjectId =
        typeof effectiveSelectedSubjectId === 'number' ? effectiveSelectedSubjectId : undefined
      let actionToRun: ChatActionSpec = action
      if (action.type === 'create_course_session') {
        actionToRun = {
          ...action,
          tools: selectedTools.length > 0 ? selectedTools : action.tools,
          ...(chosenSubjectId !== undefined
            ? { subjectId: chosenSubjectId }
            : subjectOverride === ''
              ? { subjectId: undefined, subjectName: undefined }
              : {}),
        }
      } else if (action.type === 'generate_artefact') {
        actionToRun = {
          ...action,
          ...(chosenSubjectId !== undefined
            ? { subjectId: chosenSubjectId }
            : subjectOverride === ''
              ? { subjectId: undefined, subjectName: undefined }
              : {}),
        }
      } else if (action.type === 'cross_annale_with_subject') {
        actionToRun = {
          ...action,
          ...(chosenSubjectId !== undefined ? { subjectId: chosenSubjectId } : {}),
        }
      }
      const res = await executeChatAction({
        action: actionToRun,
        threadId: threadId ?? undefined,
        targetSessionId: effectiveTargetSessionId,
        targetSubjectId:
          subjectOverride === ''
            ? null
            : chosenSubjectId ?? targetSubjectId ?? null,
        questionText,
        answerText,
        attachmentStorageKeys: storageKeys,
      })
      const data = res?.data
      setStatus('executed')
      setSummary(data?.summary || 'Action effectuée !')
      if (data?.linkUrl) setLinkUrl(data.linkUrl)
      if (data?.linkLabel) setLinkLabel(data.linkLabel)
      if (data?.subjectUrl && data?.subjectName) {
        setSubjectLink({ url: data.subjectUrl, name: data.subjectName })
      }
      invalidateSpheraSessions()
      invalidateSpheraPlanner()
      window.dispatchEvent(new CustomEvent('sphera:memory-updated'))
      if (data?.summary) onNotify?.(data.summary, 'success')
    } catch (err: unknown) {
      setStatus('error')
      setErrorMsg(errorMessage(err, "L'action n'a pas pu être exécutée."))
    }
  }

  const handleUndo = async () => {
    if (!envelope.undoPayload || status === 'running') return
    setStatus('running')
    try {
      const res = await undoChatAction(envelope.undoPayload)
      setStatus('undone')
      setSummary(res?.data?.message || 'Action annulée.')
      invalidateSpheraSessions()
      window.dispatchEvent(new CustomEvent('sphera:memory-updated'))
      onNotify?.(res?.data?.message || 'Action annulée.', 'success')
    } catch (err: unknown) {
      setStatus('executed')
      onNotify?.(errorMessage(err, "Impossible d'annuler cette action."), 'error')
    }
  }

  const meta = (() => {
    switch (action.type) {
      case 'remember_note':
        return {
          icon: Brain,
          accent: 'text-sphera-green',
          title: 'Mémoire d’apprentissage',
          subtitle: action.note,
          cta: 'Mémoriser',
        }
      case 'add_subject_exam':
        return {
          icon: CalendarBlank,
          accent: 'text-cyan-400',
          title: `Matière : ${action.name}`,
          subtitle: action.examDate
            ? `Examen le ${action.examDate}${action.weight ? ` • Priorité ${action.weight}/5` : ''}`
            : 'Ajoutée à ton Planificateur',
          cta: 'Ajouter au planificateur',
        }
      case 'rebalance_plan':
        return {
          icon: CalendarCheck,
          accent: 'text-cyan-400',
          title: 'Mettre à jour mon planning de révisions',
          subtitle:
            action.summary ||
            `Générer un nouveau planning optimisé (${action.dailyLoad ?? 2} séances/jour)`,
          cta: 'Mettre à jour le planning',
        }
      case 'save_note':
        return {
          icon: NotePencil,
          accent: 'text-amber-400',
          title: `Note : ${action.title}`,
          subtitle: effectiveTargetSessionId
            ? 'Enregistrer cette réponse dans les notes du cours'
            : 'Choisis le cours cible ci-dessous pour enregistrer cette note',
          cta: 'Enregistrer la note',
        }
      case 'generate_artefact': {
        const attachesToCourse = Boolean(effectiveTargetSessionId) && action.useAttachedCourse !== false
        return {
          icon: action.toolType === 'flashcards' ? Cards : Exam,
          accent: action.toolType === 'flashcards' ? 'text-violet-400' : 'text-sphera-green',
          title:
            action.toolType === 'flashcards'
              ? `Générer des Flashcards — ${action.topic}`
              : `Générer un Quiz — ${action.topic}`,
          subtitle: attachesToCourse
            ? 'Ajouté directement dans ton cours relié (1 crédit)'
            : 'Crée un module interactif dédié dans ton espace Sphera (1 crédit)',
          cta: action.toolType === 'flashcards' ? 'Créer les flashcards (1 crédit)' : 'Créer le quiz (1 crédit)',
        }
      }
      case 'create_course_session': {
        const count = selectedTools.length
        return {
          icon: BookOpen,
          accent: 'text-sphera-green',
          title: `Créer l’espace cours : ${action.title}`,
          subtitle: `Ajuste les outils souhaités ci-dessous avant de lancer (${count} crédit${count > 1 ? 's' : ''})`,
          cta: `Créer le cours (${count} crédit${count > 1 ? 's' : ''})`,
        }
      }
      case 'cross_annale_with_subject': {
        const subjLabel = selectedSubjectObj?.name || action.subjectName || 'ta matière'
        return {
          icon: Target,
          accent: 'text-orange-400',
          title: action.annaleTitle
            ? `Croiser « ${action.annaleTitle} » avec ${subjLabel}`
            : `Croiser l'annale avec tes cours de ${subjLabel}`,
          subtitle:
            'Met à jour la correction avec les passages précis de tes cours et actualise le Radar d’Examen (1 crédit)',
          cta: 'Croiser avec mes cours (1 crédit)',
        }
      }
    }
  })()

  const Icon = meta.icon

  if (status === 'undone') {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-sphera-surface/60 border border-sphera-border/60 text-xs text-sphera-text-muted">
        <ArrowCounterClockwise className="w-3.5 h-3.5 shrink-0" />
        <span>{summary || 'Action annulée.'}</span>
      </div>
    )
  }

  return (
    <div
      className={`rounded-2xl border p-3 transition-all animate-in fade-in duration-200 ${
        status === 'executed'
          ? 'bg-sphera-green/[0.07] border-sphera-green/35'
          : status === 'error'
            ? 'bg-red-500/[0.06] border-red-400/35'
            : 'bg-sphera-surface-2/85 border-sphera-border hover:border-sphera-green/40'
      }`}
    >
      <div className="flex items-start gap-3">
        <span className="w-9 h-9 rounded-xl bg-sphera-surface border border-sphera-border flex items-center justify-center shrink-0">
          {status === 'running' ? (
            <Loader2 className="w-4 h-4 text-sphera-green animate-spin" />
          ) : status === 'executed' ? (
            <CheckCircle weight="duotone" className="w-4 h-4 text-sphera-green" />
          ) : (
            <Icon weight="duotone" className={`w-4 h-4 ${meta.accent}`} />
          )}
        </span>

        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-xs sm:text-[13px] font-semibold text-white leading-snug">{meta.title}</p>
          <p className="text-[11px] text-sphera-text-muted leading-relaxed">
            {status === 'running'
              ? action.type === 'create_course_session' || action.type === 'generate_artefact'
                ? 'Préparation du contenu et génération en cours dans ton espace Sphera…'
                : 'Exécution en cours dans ton espace Sphera…'
              : status === 'executed' && summary
                ? summary
                : meta.subtitle}
          </p>

          {/* Transparent source hint & target Matière picker for study generation / annale cross */}
          {(sourceHintLabel ||
            action.type === 'cross_annale_with_subject') &&
            status !== 'executed' && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {sourceHintLabel && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-sphera-surface border border-sphera-border/70 text-[10px] font-medium text-sphera-text-muted">
                    {sourceHintLabel}
                  </span>
                )}
                {(action.type === 'create_course_session' ||
                  action.type === 'generate_artefact' ||
                  action.type === 'cross_annale_with_subject') &&
                  activeSubjects.length > 0 && (
                    <label className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sphera-surface border border-sphera-border/70 text-[10px] font-medium text-sphera-text-muted">
                      <FolderSimple className="w-3 h-3 text-sphera-green shrink-0" />
                      <select
                        aria-label="Matière cible"
                        disabled={status === 'running'}
                        value={effectiveSelectedSubjectId}
                        onChange={(e) =>
                          setSubjectOverride(e.target.value ? Number(e.target.value) : '')
                        }
                        className="bg-transparent text-white text-[10px] font-medium focus:outline-none cursor-pointer max-w-[140px]"
                      >
                        <option value="" className="bg-sphera-surface-2 text-sphera-text-muted">
                          {action.subjectName && !selectedSubjectObj
                            ? `Créer « ${action.subjectName} »`
                            : 'Hors matière'}
                        </option>
                        {activeSubjects.map((s) => (
                          <option key={s.id} value={s.id} className="bg-sphera-surface-2 text-white">
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
              </div>
            )}

          {/* Toggleable tool pills for create_course_session so students can adjust tools & credits before running */}
          {action.type === 'create_course_session' && status !== 'executed' && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {COURSE_TOOL_OPTIONS.map((tool) => {
                const active = selectedTools.includes(tool.id)
                return (
                  <button
                    key={tool.id}
                    type="button"
                    disabled={status === 'running'}
                    onClick={() => toggleCourseTool(tool.id)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer disabled:opacity-50 ${
                      active
                        ? 'bg-sphera-green/15 border-sphera-green/45 text-sphera-green'
                        : 'bg-sphera-surface border-sphera-border text-sphera-text-muted hover:text-white hover:border-sphera-border/90'
                    }`}
                  >
                    {active && <Check weight="bold" className="w-3 h-3" />}
                    <span>{tool.label}</span>
                  </button>
                )
              })}
            </div>
          )}

          {errorMsg && (
            <p className="flex items-center gap-1 text-[11px] text-red-400 pt-0.5">
              <WarningCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errorMsg}</span>
            </p>
          )}

          {/* Inline course picker when saving a note from free chat without attached course */}
          {action.type === 'save_note' && status !== 'executed' && !targetSessionId && (
            <div className="pt-1.5">
              <select
                value={selectedSessionId}
                onChange={(e) => setSelectedSessionId(e.target.value ? Number(e.target.value) : '')}
                className="w-full sm:w-auto max-w-full px-2.5 py-1.5 rounded-lg bg-sphera-surface border border-sphera-border text-xs text-white focus:outline-none focus:border-sphera-green"
              >
                <option value="">— Choisir un cours cible —</option>
                {availableCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1.5">
            {(status === 'pending' || status === 'error') && (
              <button
                type="button"
                onClick={handleExecute}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sphera-green hover:bg-green-400 text-black text-xs font-semibold transition-all active:scale-95 cursor-pointer shadow-sm shadow-sphera-green/20"
              >
                <Sparkle weight="fill" className="w-3.5 h-3.5" />
                <span>{status === 'error' ? 'Réessayer' : meta.cta}</span>
              </button>
            )}

            {status === 'executed' && linkUrl && (
              <Link
                to={linkUrl}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sphera-green/15 hover:bg-sphera-green/25 border border-sphera-green/40 text-sphera-green text-xs font-semibold transition-colors"
              >
                <span>{linkLabel || 'Ouvrir'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}

            {status === 'executed' && subjectLink && subjectLink.url !== linkUrl && (
              <Link
                to={subjectLink.url}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sphera-surface hover:bg-sphera-surface-2 border border-sphera-border text-white/90 text-[11px] font-medium transition-colors"
              >
                <FolderSimple className="w-3.5 h-3.5 text-sphera-green" />
                <span>Voir {subjectLink.name}</span>
              </Link>
            )}

            {status === 'executed' && envelope.undoPayload && (
              <button
                type="button"
                onClick={handleUndo}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sphera-surface hover:bg-sphera-surface-2 border border-sphera-border text-[11px] font-medium text-sphera-text-muted hover:text-white transition-colors cursor-pointer"
              >
                <ArrowCounterClockwise className="w-3 h-3" />
                <span>Annuler</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
