import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { encodeHashId } from '@cs/types'
import { useTranslation } from 'react-i18next'
import { CheckCircle as CheckCircle2, CaretRight as ChevronRight, Timer, Trophy, XCircle, ArrowCounterClockwise as RotateCcw, Lightning as Zap, Play, Pause, Sparkle as Sparkles, Spinner as Loader2 } from '@phosphor-icons/react'
import type { WorkspaceSlots } from '../workspaceSlots'
import { InlineSpheraAnswerCard } from '../InlineSpheraExplanation'
import { useInlineSpheraAsk } from '../useInlineSpheraAsk'
import { isTextEnglish } from '../../../utils/detectLanguage'
import { createOrPreviewQuizFromStudySession, saveSessionStudyProgress } from '../../../services/spheraApi'
import { invalidateSessionStudyProgress, invalidateSpheraPlanner } from '../../../hooks/useSpheraQueries'
import { formatText } from './formatText'

const TIMER_SECONDS = 30

export function QuizView({
  content,
  sessionId,
  sessionType = 'session',
  artefactId,
  onAskQuestion,
  onPause,
  onSaveNote,
  onStudyComplete,
  workspaceSlots,
}: {
  content: any
  sessionId?: string | number | null
  sessionType?: 'session' | 'annale'
  artefactId?: string | number
  onAskQuestion?: (prompt: string) => void
  onPause?: () => void
  onSaveNote?: (title: string, text: string) => Promise<void> | void
  onStudyComplete?: () => void
  workspaceSlots?: WorkspaceSlots
}) {
  const { t } = useTranslation('study')
  const navigate = useNavigate()
  const [launchingLive, setLaunchingLive] = useState(false)
  const qData = content?.quiz || content || {}
  const questions = Array.isArray(qData.questions) ? qData.questions : []

  const storageKey = useMemo(
    () => `sphera_quiz_prog_${sessionId || 'local'}_${artefactId || 'main'}`,
    [sessionId, artefactId]
  )

  const initialProgress = useMemo(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (
          typeof parsed.currentIndex === 'number' &&
          parsed.currentIndex > 0 &&
          parsed.currentIndex < questions.length &&
          Array.isArray(parsed.answers)
        ) {
          return parsed as {
            currentIndex: number
            score: number
            answers: Array<{ selected: string | null; correct: boolean }>
          }
        }
      }
    } catch {
      // ignore
    }
    return null
  }, [storageKey, questions.length])

  const [activeQuestionIndices, setActiveQuestionIndices] = useState<number[]>(() =>
    questions.map((_: any, i: number) => i)
  )
  const [isRetryMode, setIsRetryMode] = useState(false)
  const [recapFilter, setRecapFilter] = useState<'all' | 'wrong'>('all')
  const [currentIndex, setCurrentIndex] = useState(() => initialProgress?.currentIndex ?? 0)
  const [selectedOption, setSelectedOption] = useState<string | null>(null)
  const [score, setScore] = useState(() => initialProgress?.score ?? 0)
  const [finished, setFinished] = useState(false)
  const [timeLeft, setTimeLeft] = useState(TIMER_SECONDS)
  const [timerActive, setTimerActive] = useState(true)
  const [timerPaused, setTimerPaused] = useState(false)
  const [answers, setAnswers] = useState<Array<{ origIndex?: number; selected: string | null; correct: boolean }>>(
    () => initialProgress?.answers ?? []
  )
  const [showExplanation, setShowExplanation] = useState(false)

  const inlineAsk = useInlineSpheraAsk({ sessionId, sessionType })

  // Save progress automatically whenever user answers or advances (only for full quiz runs)
  useEffect(() => {
    if (isRetryMode || finished || !questions.length) return
    const nextResumeIndex =
      selectedOption !== null ? currentIndex + 1 : currentIndex
    if (nextResumeIndex > 0 && nextResumeIndex < questions.length && answers.length > 0) {
      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify({
            currentIndex: nextResumeIndex,
            score,
            answers,
            total: questions.length,
            timestamp: Date.now(),
          })
        )
      } catch {}
    }
  }, [isRetryMode, currentIndex, selectedOption, score, answers, finished, storageKey, questions.length])

  // Clear saved progress on finish & notify study milestone + sync score to server
  const notifiedCompleteRef = useRef(false)
  useEffect(() => {
    if (finished && !isRetryMode) {
      try {
        localStorage.removeItem(storageKey)
      } catch {}
    }
    if (finished && !notifiedCompleteRef.current) {
      notifiedCompleteRef.current = true
      onStudyComplete?.()
      if (sessionId && sessionType === 'session' && activeQuestionIndices.length > 0) {
        const scorePct = Math.round((score / activeQuestionIndices.length) * 100)
        void saveSessionStudyProgress(sessionId, {
          lastQuizScore: scorePct,
          incrementQuizAttempt: true,
        })
          .then(() => {
            invalidateSessionStudyProgress(sessionId)
            invalidateSpheraPlanner()
          })
          .catch(() => {})
      }
    }
    if (!finished) {
      notifiedCompleteRef.current = false
    }
  }, [finished, isRetryMode, storageKey, onStudyComplete, sessionId, sessionType, score, activeQuestionIndices.length])

  const activeTotal = activeQuestionIndices.length
  const activeOrigIndex = activeQuestionIndices[currentIndex] ?? 0
  const currentQuestion = questions[activeOrigIndex]

  const handleTimeout = useCallback(() => {
    if (selectedOption !== null) return;
    setSelectedOption("__timeout__");
    setTimerActive(false);
    setTimerPaused(false);
    setShowExplanation(true);
    setAnswers(prev => [...prev, { origIndex: activeOrigIndex, selected: null, correct: false }]);
  }, [selectedOption, activeOrigIndex])

  useEffect(() => {
    if (!timerActive || timerPaused || finished || !activeTotal) return;
    if (timeLeft <= 0) {
      handleTimeout();
      return;
    }
    const id = setTimeout(() => setTimeLeft(t => t - 1), 1000);
    return () => clearTimeout(id);
  }, [timeLeft, timerActive, timerPaused, finished, activeTotal, handleTimeout])

  const handleSelect = useCallback((optionLetter: string) => {
    if (selectedOption !== null || !currentQuestion) return;
    setSelectedOption(optionLetter);
    setTimerActive(false);
    setTimerPaused(false);
    setShowExplanation(true);
    const isCorrect = optionLetter === currentQuestion.bonne_reponse;
    if (isCorrect) setScore(s => s + 1);
    setAnswers(prev => [...prev, { origIndex: activeOrigIndex, selected: optionLetter, correct: isCorrect }]);
  }, [selectedOption, currentQuestion, activeOrigIndex])

  const handleNext = useCallback(() => {
    if (selectedOption === null) return;
    if (currentIndex + 1 >= activeTotal) {
      setFinished(true);
    } else {
      setCurrentIndex(i => i + 1);
      setSelectedOption(null);
      setShowExplanation(false);
      setTimeLeft(TIMER_SECONDS);
      setTimerActive(true);
      setTimerPaused(false);
    }
  }, [selectedOption, currentIndex, activeTotal])

  // Keyboard shortcuts: A-D / 1-4 to answer, Enter to advance
  useEffect(() => {
    if (finished || !currentQuestion) return
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return
      }
      if (selectedOption === null) {
        const key = e.key.toUpperCase()
        const letterMap: Record<string, string> = { '1': 'A', '2': 'B', '3': 'C', '4': 'D', A: 'A', B: 'B', C: 'C', D: 'D' }
        const mapped = letterMap[key]
        if (mapped && Array.isArray(currentQuestion.options)) {
          const exists = currentQuestion.options.some((opt: string) => opt.charAt(0).toUpperCase() === mapped)
          if (exists) {
            e.preventDefault()
            handleSelect(mapped)
          }
        }
      } else if (e.key === 'Enter') {
        e.preventDefault()
        handleNext()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [finished, currentQuestion, selectedOption, handleSelect, handleNext])

  if (!questions.length) return <p className="text-sphera-text-muted">{t('resultViews.emptyQuiz')}</p>

  const handleRestart = () => {
    try {
      localStorage.removeItem(storageKey);
    } catch {}
    setActiveQuestionIndices(questions.map((_: any, i: number) => i));
    setIsRetryMode(false);
    setRecapFilter('all');
    setCurrentIndex(0);
    setSelectedOption(null);
    setScore(0);
    setFinished(false);
    setTimeLeft(TIMER_SECONDS);
    setTimerActive(true);
    setTimerPaused(false);
    setAnswers([]);
    setShowExplanation(false);
  }

  const handleRetryWrong = () => {
    const wrongIndices = answers
      .map((ans, idx) => ({ ans, origIdx: ans.origIndex ?? activeQuestionIndices[idx] ?? idx }))
      .filter(({ ans }) => !ans.correct)
      .map(({ origIdx }) => origIdx);

    if (wrongIndices.length === 0) {
      handleRestart();
      return;
    }

    setActiveQuestionIndices(wrongIndices);
    setIsRetryMode(true);
    setRecapFilter('all');
    setCurrentIndex(0);
    setSelectedOption(null);
    setScore(0);
    setFinished(false);
    setTimeLeft(TIMER_SECONDS);
    setTimerActive(true);
    setTimerPaused(false);
    setAnswers([]);
    setShowExplanation(false);
  }

  const triggerAskForQuestion = (key: string, qObj: any, chosen: string | null, qIdx: number) => {
    const qText = qObj?.question || ''
    const rightAns = `${qObj?.bonne_reponse} - ${qObj?.options?.find((o: string) => o.startsWith(qObj?.bonne_reponse)) || ''}`
    const expl = qObj?.explication || ''
    const isEn = isTextEnglish(`${qText} ${rightAns} ${expl}`)
    const myAns =
      chosen && chosen !== '__timeout__'
        ? `${chosen} - ${qObj?.options?.find((o: string) => o.startsWith(chosen)) || ''}`
        : chosen === '__timeout__'
          ? (isEn ? 'Time expired' : 'Temps écoulé')
          : (isEn ? 'Unanswered' : 'Non répondue')
    const prompt = isEn
      ? `Regarding quiz question #${qIdx + 1}:\n"${qText}"\n\nMy answer was: "${myAns}"\nCorrect answer: "${rightAns}"\nExplanation: "${expl}"\n\nExplain clearly and concisely in English why this is the right answer, and provide a concrete example or mnemonic to help remember it.`
      : `Concernant la question ${qIdx + 1} du quiz :\n"${qText}"\n\nMa réponse était : "${myAns}"\nLa bonne réponse est : "${rightAns}"\nExplication : "${expl}"\n\nExplique-moi clairement et de façon concise pourquoi c'est cette réponse, avec un moyen mnémotechnique ou un exemple concret pour bien retenir.`
    if (sessionId) {
      inlineAsk.ask(key, prompt, isEn ? `Explanation • Question ${qIdx + 1}` : `Explication • Question ${qIdx + 1}`)
    } else if (onAskQuestion) {
      onAskQuestion(prompt)
    }
  }

  const timerPercent = (timeLeft / TIMER_SECONDS) * 100;
  const timerColor = timeLeft > 15 ? "bg-sphera-green" : timeLeft > 7 ? "bg-yellow-500" : "bg-red-500";

  const progressPct = finished ? 100 : (activeTotal > 0 ? ((currentIndex + (selectedOption !== null ? 1 : 0)) / activeTotal) * 100 : 0)
  const hasPortal = Boolean(workspaceSlots?.headerSlot)

  const progressBarPortal = workspaceSlots?.progressSlot
    ? createPortal(
        <div className="h-[3px] w-full bg-sphera-surface overflow-hidden">
          <div
            className="h-full bg-sphera-green transition-all duration-300 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>,
        workspaceSlots.progressSlot
      )
    : null

  if (finished) {
    const pct = activeTotal > 0 ? Math.round((score / activeTotal) * 100) : 0;
    const wrongCount = answers.filter((a) => !a.correct).length;
    const visibleAnswers =
      recapFilter === 'wrong'
        ? answers
            .map((ans, idx) => ({ ans, idx, origIdx: ans.origIndex ?? activeQuestionIndices[idx] ?? idx }))
            .filter(({ ans }) => !ans.correct)
        : answers.map((ans, idx) => ({ ans, idx, origIdx: ans.origIndex ?? activeQuestionIndices[idx] ?? idx }));
    
    let message = t('resultViews.quizMessageKeepGoing');
    if (isRetryMode && wrongCount === 0) { message = 'Bravo ! Toutes tes erreurs sont corrigées !'; }
    else if (pct === 100) { message = t('resultViews.quizMessagePerfect'); }
    else if (pct >= 80) { message = t('resultViews.quizMessageGreat'); }
    else if (pct >= 60) { message = t('resultViews.quizMessageGood'); }

    const finishedHeaderPortal = workspaceSlots?.headerSlot
      ? createPortal(
          <div className="flex items-center justify-between gap-2 w-full min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <Trophy className="w-4 h-4 text-sphera-green shrink-0" />
              <span className="text-xs sm:text-sm font-semibold text-white truncate">
                {isRetryMode ? 'Rattrapage' : 'Résultats'} • {score}/{activeTotal} ({pct}%)
              </span>
            </div>
          </div>,
          workspaceSlots.headerSlot
        )
      : null

    const finishedFooterPortal = workspaceSlots?.footerSlot
      ? createPortal(
          <div className="max-w-2xl mx-auto flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={handleRestart}
              className={`${
                wrongCount > 0
                  ? 'flex-1 py-2.5 px-4 rounded-xl bg-sphera-surface border border-sphera-border text-white text-sm font-medium hover:bg-sphera-surface-2'
                  : 'sphera-primary-btn w-full py-3 text-sm sm:text-base'
              } flex items-center justify-center gap-2 transition-colors cursor-pointer`}
            >
              <RotateCcw className="h-4 w-4" />
              <span>{wrongCount > 0 ? t('resultViews.restartAll') : t('resultViews.quizRestartBtn')}</span>
            </button>
            {wrongCount > 0 && (
              <button
                type="button"
                onClick={handleRetryWrong}
                className="flex-1 py-2.5 px-4 rounded-xl bg-sphera-green text-black text-sm font-bold hover:bg-green-400 transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-[0_0_20px_rgba(34,197,94,0.2)]"
              >
                <Zap weight="fill" className="h-4 w-4" />
                <span>Refaire {wrongCount > 1 ? `les ${wrongCount} erreurs` : 'l’erreur'}</span>
              </button>
            )}
          </div>,
          workspaceSlots.footerSlot
        )
      : null

    return (
      <div className="space-y-6 max-w-2xl mx-auto pb-6 animate-in fade-in">
        {finishedHeaderPortal}
        {progressBarPortal}
        {finishedFooterPortal}

        <div className="text-center p-6 sm:p-8 bg-sphera-surface-2 rounded-2xl border border-sphera-border">
          <div className="w-14 h-14 rounded-2xl bg-sphera-green/15 text-sphera-green flex items-center justify-center mx-auto mb-3 border border-sphera-green/30">
            <Trophy className="w-7 h-7" />
          </div>
          <p className="text-lg sm:text-xl text-white font-bold mb-1.5">{message}</p>
          <p className="text-3xl font-bold text-white mb-1.5">
            {score} <span className="text-sphera-text-muted font-normal text-xl">/ {activeTotal}</span>
          </p>
          <p className="text-sm text-sphera-text-muted">{t('resultViews.successRate', { pct })}</p>
          <div className="h-2 w-full bg-sphera-bg rounded-full overflow-hidden mt-5">
            <div className="h-full bg-sphera-green transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
            <h3 className="font-semibold text-white">{t('resultViews.recapTitle')}</h3>
            {wrongCount > 0 && wrongCount < answers.length && (
              <div className="inline-flex p-0.5 rounded-lg bg-sphera-surface border border-sphera-border text-xs">
                <button
                  type="button"
                  onClick={() => setRecapFilter('all')}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    recapFilter === 'all' ? 'bg-sphera-surface-2 text-white font-semibold' : 'text-sphera-text-muted hover:text-white'
                  }`}
                >
                  Toutes ({answers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRecapFilter('wrong')}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    recapFilter === 'wrong' ? 'bg-red-500/20 text-red-400 font-semibold' : 'text-sphera-text-muted hover:text-white'
                  }`}
                >
                  Erreurs ({wrongCount})
                </button>
              </div>
            )}
          </div>
          {visibleAnswers.map(({ ans, origIdx }) => {
            const recapKey = `quiz-recap-${origIdx}`
            const inlineEntry = inlineAsk.entries[recapKey]
            const canAsk = Boolean(sessionId || onAskQuestion)
            const qObj = questions[origIdx]
            return (
              <div key={origIdx} className={`rounded-xl p-4 border text-sm ${ans.correct ? "border-sphera-green/30 bg-sphera-green/5" : "border-red-500/30 bg-red-500/5"}`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {ans.correct ? <CheckCircle2 className="h-5 w-5 text-sphera-green flex-shrink-0" /> : <XCircle className="h-5 w-5 text-red-500 flex-shrink-0" />}
                    <div className="flex-1 text-white leading-relaxed">
                      <span className="font-bold mr-2">Q{origIdx + 1}.</span> {formatText(qObj?.question)}
                    </div>
                    {!ans.correct && (
                      <span className="px-2 py-1 rounded bg-sphera-green/20 text-sphera-green text-xs font-bold border border-sphera-green/30 flex-shrink-0">
                        {qObj?.bonne_reponse}
                      </span>
                    )}
                  </div>
                  {canAsk && (
                    <button
                      type="button"
                      onClick={() => triggerAskForQuestion(recapKey, qObj, ans.selected, origIdx)}
                      disabled={inlineEntry?.isStreaming}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-sphera-border bg-sphera-surface hover:bg-sphera-surface-2 hover:border-sphera-green/40 text-xs text-sphera-text-muted hover:text-sphera-green transition-colors shrink-0 self-end sm:self-center cursor-pointer disabled:opacity-60"
                      title="Obtenir une explication de Sphera directement ici"
                    >
                      <Sparkles weight="fill" className="w-3.5 h-3.5 text-sphera-green" />
                      <span>Demander à Sphera</span>
                    </button>
                  )}
                </div>

                {inlineEntry && (
                  <InlineSpheraAnswerCard
                    entry={inlineEntry}
                    onStop={() => inlineAsk.stop(recapKey)}
                    onClose={() => inlineAsk.close(recapKey)}
                    onRetry={() => triggerAskForQuestion(recapKey, qObj, ans.selected, origIdx)}
                    onSaveNote={onSaveNote}
                  />
                )}
              </div>
            )
          })}
        </div>

        {!workspaceSlots?.footerSlot && (
          <div className="flex flex-col sm:flex-row gap-3 pt-4">
            <button onClick={handleRestart} className="flex-1 py-3 px-4 rounded-xl bg-sphera-surface border border-sphera-border text-white font-medium flex justify-center items-center gap-2 hover:bg-sphera-surface-2 transition-colors">
              <RotateCcw className="h-4 w-4" /> {t('resultViews.quizRestartBtn')}
            </button>
            {wrongCount > 0 && (
              <button onClick={handleRetryWrong} className="flex-1 py-3 px-4 rounded-xl bg-sphera-green text-black font-bold flex justify-center items-center gap-2 hover:bg-green-400 transition-colors">
                <Zap weight="fill" className="h-4 w-4" /> Refaire {wrongCount > 1 ? `les ${wrongCount} erreurs` : 'l’erreur'}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  if (!currentQuestion) return null;

  const activeAskKey = `quiz-q-${activeOrigIndex}`
  const activeInlineEntry = inlineAsk.entries[activeAskKey]
  const canAsk = Boolean(sessionId || onAskQuestion)

  const numericSessionId = sessionType === 'session' && sessionId ? Number(sessionId) : NaN
  const canLaunchSpheraLive = !Number.isNaN(numericSessionId) && numericSessionId > 0 && questions.length > 0

  const handleLaunchSpheraLive = async () => {
    if (!canLaunchSpheraLive || launchingLive) return
    setLaunchingLive(true)
    try {
      const numericArtefactId = artefactId ? Number(artefactId) : undefined
      const res = await createOrPreviewQuizFromStudySession({
        sessionId: numericSessionId,
        ...(numericArtefactId && !Number.isNaN(numericArtefactId) ? { artefactId: numericArtefactId } : {}),
        autoCreate: true,
        mode: 'CLASSIC',
        deliveryMode: 'LIVE',
      })
      if (res?.data?.roomCode) {
        navigate(`/live/host?code=${res.data.roomCode}`)
      }
    } catch {
      navigate(`/live/host?sessionId=${encodeHashId(numericSessionId) ?? numericSessionId}`)
    } finally {
      setLaunchingLive(false)
    }
  }

  const headerPortal = workspaceSlots?.headerSlot
    ? createPortal(
        <div className="flex items-center justify-between gap-2 w-full min-w-0">
          {/* Center/Left: Question counter + Score */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <span className="text-xs sm:text-sm text-sphera-text-muted font-medium whitespace-nowrap">
              <span className="hidden sm:inline">{isRetryMode ? 'Rattrapage ' : 'Question '}</span>
              <span className="sm:hidden">{isRetryMode ? 'R' : 'Q'}</span>
              <span className="text-white font-bold">{currentIndex + 1}</span>
              <span className="text-sphera-text-muted/80">/{activeTotal}</span>
            </span>

            {isRetryMode && (
              <span className="hidden md:inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30 shrink-0">
                Erreurs
              </span>
            )}

            <div className="bg-sphera-surface px-2.5 py-1 rounded-full border border-sphera-border flex items-center gap-1.5 text-xs shrink-0">
              <Trophy className="h-3.5 w-3.5 text-yellow-500 shrink-0" />
              <span className="text-white font-semibold whitespace-nowrap">
                {t('resultViews.points', { count: score })}
              </span>
            </div>
          </div>

          {/* Right: 1-Click Sphera Live (0 credit) + Discreet Restart */}
          <div className="flex items-center gap-1.5 shrink-0">
            {canLaunchSpheraLive && (
              <button
                type="button"
                onClick={() => void handleLaunchSpheraLive()}
                disabled={launchingLive}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-sphera-green/35 bg-sphera-green/10 hover:bg-sphera-green/20 text-xs font-semibold text-sphera-green transition-colors cursor-pointer disabled:opacity-60"
                title="Lancer ce quiz en multijoueur Sphera Live (0 crédit IA)"
              >
                {launchingLive ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Zap weight="fill" className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="hidden md:inline">Jouer en Live</span>
              </button>
            )}
            {(currentIndex > 0 || answers.length > 0 || isRetryMode) && (
              <button
                type="button"
                onClick={handleRestart}
                className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg border border-sphera-border bg-sphera-surface hover:bg-sphera-surface-2 text-xs text-sphera-text-muted hover:text-white transition-colors shrink-0 cursor-pointer"
                title="Recommencer tout le quiz depuis le début"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Recommencer</span>
              </button>
            )}
          </div>
        </div>,
        workspaceSlots.headerSlot
      )
    : null

  const footerPortal = workspaceSlots?.footerSlot
    ? createPortal(
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          {selectedOption === null ? (
            <>
              <div className="hidden sm:flex items-center gap-2 text-xs text-sphera-text-muted min-w-0">
                <span className="truncate">Choisis une réponse</span>
                <span className="px-1.5 py-0.5 rounded bg-sphera-surface border border-sphera-border font-mono text-[10px] text-white/70">
                  A–D
                </span>
              </div>
              <button
                type="button"
                disabled
                className="w-full sm:w-auto sm:min-w-[200px] py-2.5 px-5 rounded-xl bg-sphera-surface border border-sphera-border text-sphera-text-muted/60 font-semibold text-sm flex items-center justify-center gap-2 cursor-not-allowed transition-all"
              >
                {currentIndex + 1 >= activeTotal ? (
                  <>
                    <Trophy className="h-4 w-4" />
                    <span>{t('resultViews.quizSeeResults')}</span>
                  </>
                ) : (
                  <>
                    <span>{t('resultViews.quizNextQuestion')}</span>
                    <ChevronRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleNext}
              className="sphera-primary-btn w-full justify-center py-3 text-sm sm:text-base cursor-pointer shadow-[0_0_20px_rgba(34,197,94,0.2)] animate-in fade-in duration-150"
            >
              {currentIndex + 1 >= activeTotal ? (
                <span className="flex items-center gap-2">
                  <Trophy className="h-5 w-5" /> {t('resultViews.quizSeeResults')}
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <span>{t('resultViews.quizNextQuestion')}</span>
                  <ChevronRight className="h-5 w-5" />
                  <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 ml-1 rounded bg-black/15 text-[10px] font-mono">
                    ↵
                  </span>
                </span>
              )}
            </button>
          )}
        </div>,
        workspaceSlots.footerSlot
      )
    : null

  return (
    <div className="space-y-4 max-w-2xl mx-auto pb-4">
      {headerPortal}
      {progressBarPortal}
      {footerPortal}

      {/* Standalone fallback Header when rendered outside StudyWorkspacePanel */}
      {!hasPortal && (
        <>
          <div className="flex items-center justify-between text-sm">
            <span className="text-sphera-text-muted font-medium">
              {isRetryMode ? 'Rattrapage' : 'Question'} <span className="text-white font-bold">{currentIndex + 1}</span> / {activeTotal}
            </span>
            <div className="flex items-center gap-2">
              {(currentIndex > 0 || answers.length > 0) && (
                <button
                  type="button"
                  onClick={handleRestart}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-sphera-border bg-sphera-surface hover:bg-sphera-surface-2 text-[11px] text-sphera-text-muted hover:text-white transition-colors"
                  title="Recommencer le quiz"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Recommencer</span>
                </button>
              )}
              <div className="bg-sphera-surface px-3 py-1.5 rounded-full border border-sphera-border flex items-center gap-2">
                <Trophy className="h-3.5 w-3.5 text-yellow-500" />
                <span className="text-white font-semibold">{t('resultViews.points', { count: score })}</span>
              </div>
            </div>
          </div>

          <div className="h-1.5 w-full bg-sphera-bg rounded-full overflow-hidden">
            <div className="h-full bg-sphera-green transition-all" style={{ width: `${progressPct}%` }} />
          </div>
        </>
      )}

      {/* Visual Countdown Timer Bar with Pause/Resume control (always visible above question for peripheral awareness) */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            if (selectedOption === null) setTimerPaused((p) => !p)
          }}
          disabled={selectedOption !== null}
          className={`p-1.5 rounded-lg border transition-colors shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-default ${
            timerPaused
              ? 'border-sphera-green/40 bg-sphera-green/15 text-sphera-green'
              : 'border-sphera-border bg-sphera-surface text-sphera-text-muted hover:text-white'
          }`}
          title={timerPaused ? 'Reprendre le chrono' : 'Mettre le chrono en pause'}
        >
          {timerPaused ? <Play weight="fill" className="h-3.5 w-3.5" /> : <Pause weight="fill" className="h-3.5 w-3.5" />}
        </button>
        <div className="flex-1 h-2 bg-sphera-surface rounded-full overflow-hidden border border-sphera-border/60">
          <div
            className={`h-full transition-all duration-1000 ${timerPaused ? 'bg-sphera-text-muted/60' : timerColor}`}
            style={{ width: `${timerPercent}%` }}
          />
        </div>
        <span className={`text-xs font-mono min-w-[2.5rem] text-right shrink-0 ${
          timerPaused
            ? 'text-sphera-green font-semibold'
            : timeLeft <= 7 && selectedOption === null
              ? 'text-red-500 font-bold animate-pulse'
              : 'text-sphera-text-muted'
        }`}>
          {timerPaused ? 'Pause' : `${timeLeft}s`}
        </span>
      </div>

      {/* Question Card */}
      <div className="sphera-card p-5 sm:p-6 border-l-4 border-l-sphera-green">
        <div className="font-medium text-white leading-relaxed text-base sm:text-lg">
          {formatText(currentQuestion.question)}
        </div>
      </div>

      {/* Options */}
      <div className="space-y-2.5">
        {(Array.isArray(currentQuestion.options) ? currentQuestion.options : []).map((option: string) => {
          const letter = option.charAt(0).toUpperCase();
          const correct = letter === currentQuestion.bonne_reponse;
          const chosen = letter === selectedOption;
          
          let btnClass = "w-full text-left flex items-start gap-3.5 border rounded-xl px-4 py-3.5 text-sm transition-all duration-200 ";
          
          if (selectedOption === null) {
            btnClass += "border-sphera-border hover:border-sphera-green/50 hover:bg-sphera-surface cursor-pointer text-sphera-text-muted hover:text-white";
          } else {
            if (correct) btnClass += "border-sphera-green bg-sphera-green/10 text-sphera-green";
            else if (chosen && !correct) btnClass += "border-red-500 bg-red-500/10 text-red-400";
            else btnClass += "border-sphera-border opacity-50 cursor-default text-sphera-text-muted";
          }

          return (
            <button
              key={letter}
              onClick={() => handleSelect(letter)}
              className={btnClass}
              disabled={selectedOption !== null}
            >
              <span className={`flex-shrink-0 h-7 w-7 rounded-full border flex items-center justify-center text-xs font-bold ${
                correct && selectedOption !== null ? 'border-sphera-green text-sphera-green' : 
                chosen && !correct ? 'border-red-500 text-red-500' : 'border-sphera-text-muted text-white bg-sphera-surface'
              }`}>
                {letter}
              </span>
              <span className="leading-relaxed pt-0.5 text-sm sm:text-base">{formatText(option.slice(3))}</span>
              {selectedOption !== null && correct && <CheckCircle2 className="h-5 w-5 text-sphera-green flex-shrink-0 ml-auto mt-0.5" />}
              {selectedOption === letter && !correct && <XCircle className="h-5 w-5 text-red-500 flex-shrink-0 ml-auto mt-0.5" />}
            </button>
          );
        })}
      </div>

      {/* Timeout feedback */}
      {selectedOption === "__timeout__" && (
        <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-4 text-sm text-yellow-500 space-y-3">
          <div>{t('resultViews.timeoutMsg', { answer: currentQuestion.bonne_reponse })}</div>
          {currentQuestion.explication && (
            <div className="text-white/85 text-xs sm:text-sm leading-relaxed">
              {formatText(currentQuestion.explication)}
            </div>
          )}
          {canAsk && (
            <div className="pt-2 border-t border-yellow-500/20 flex justify-end">
              <button
                type="button"
                onClick={() => triggerAskForQuestion(activeAskKey, currentQuestion, selectedOption, activeOrigIndex)}
                disabled={activeInlineEntry?.isStreaming}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-sphera-border bg-sphera-surface hover:bg-sphera-surface-2 hover:border-sphera-green/40 text-xs font-medium text-white hover:text-sphera-green transition-all shadow-xs cursor-pointer disabled:opacity-60"
              >
                <Sparkles weight="fill" className="w-3.5 h-3.5 text-sphera-green" />
                <span>{activeInlineEntry ? 'Redemander à Sphera' : 'Demander à Sphera'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Explication */}
      {showExplanation && selectedOption !== "__timeout__" && (
        <div className={`rounded-xl p-4 sm:p-5 text-sm leading-relaxed border ${
            selectedOption === currentQuestion.bonne_reponse
              ? "bg-sphera-green/10 border-sphera-green/30 text-sphera-green"
              : "bg-red-500/10 border-red-500/30 text-red-400"
          }`}
        >
          <p className="font-bold mb-1.5 text-sm sm:text-base flex items-center gap-2">
            {selectedOption === currentQuestion.bonne_reponse ? (
              <>
                <CheckCircle2 className="w-5 h-5 text-sphera-green" />
                <span>{t('resultViews.correctAnswer')}</span>
              </>
            ) : (
              <>
                <XCircle className="w-5 h-5 text-red-400" />
                <span>{t('resultViews.incorrectAnswer')}</span>
              </>
            )}
          </p>
          <div className="opacity-95 text-white/90">{formatText(currentQuestion.explication)}</div>

          {canAsk && (
            <div className="pt-3 mt-3 border-t border-sphera-border/40 flex justify-end">
              <button
                type="button"
                onClick={() => triggerAskForQuestion(activeAskKey, currentQuestion, selectedOption, activeOrigIndex)}
                disabled={activeInlineEntry?.isStreaming}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-sphera-border bg-sphera-surface hover:bg-sphera-surface-2 hover:border-sphera-green/40 text-xs font-medium text-white hover:text-sphera-green transition-all shadow-xs cursor-pointer disabled:opacity-60"
              >
                <Sparkles weight="fill" className="w-3.5 h-3.5 text-sphera-green" />
                <span>{activeInlineEntry ? 'Redemander à Sphera' : 'Demander à Sphera'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Inline Sphera Streaming Answer (no navigation away from Quiz!) */}
      {activeInlineEntry && (
        <InlineSpheraAnswerCard
          entry={activeInlineEntry}
          onStop={() => inlineAsk.stop(activeAskKey)}
          onClose={() => inlineAsk.close(activeAskKey)}
          onRetry={() => triggerAskForQuestion(activeAskKey, currentQuestion, selectedOption, activeOrigIndex)}
          onSaveNote={onSaveNote}
        />
      )}

      {/* Standalone Next button fallback when rendered outside StudyWorkspacePanel */}
      {!workspaceSlots?.footerSlot && selectedOption !== null && (
        <button onClick={handleNext} className="sphera-primary-btn w-full justify-center py-4 mt-4 text-base">
          {currentIndex + 1 >= activeTotal ? (
            <span className="flex items-center gap-2"><Trophy className="h-5 w-5" /> {t('resultViews.quizSeeResults')}</span>
          ) : (
            <span className="flex items-center gap-2">{t('resultViews.quizNextQuestion')} <ChevronRight className="h-5 w-5" /></span>
          )}
        </button>
      )}
    </div>
  )
}
