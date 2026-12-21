import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { CheckCircle as CheckCircle2, Trophy, ArrowCounterClockwise as RotateCcw, ArrowCounterClockwise as RefreshCcw, BookOpen, Sparkle as Sparkles } from '@phosphor-icons/react'
import type { WorkspaceSlots } from '../workspaceSlots'
import { InlineSpheraAnswerCard } from '../InlineSpheraExplanation'
import { useInlineSpheraAsk } from '../useInlineSpheraAsk'
import { isTextEnglish } from '../../../utils/detectLanguage'
import { saveSessionStudyProgress } from '../../../services/spheraApi'
import { invalidateSessionStudyProgress, invalidateSpheraPlanner } from '../../../hooks/useSpheraQueries'
import { formatText } from './formatText'

export function FlashcardsView({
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
  const fData = content?.flashcards || content || {}
  const cartes = Array.isArray(fData.cartes) ? fData.cartes : []
  const total = cartes.length

  const storageKey = useMemo(
    () => `sphera_fc_prog_${sessionId || 'local'}_${artefactId || 'main'}`,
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
          parsed.currentIndex < total &&
          Array.isArray(parsed.known)
        ) {
          return parsed as {
            currentIndex: number
            known: number[]
            review: number[]
          }
        }
      }
    } catch {}
    return null
  }, [storageKey, total])

  const [deckIndices, setDeckIndices] = useState<number[]>(() => cartes.map((_: any, i: number) => i))
  const [isReviewSubset, setIsReviewSubset] = useState(false)
  const [currentIndex, setCurrentIndex] = useState(() => initialProgress?.currentIndex ?? 0)
  const [flipped, setFlipped] = useState(false)
  const [known, setKnown] = useState<Set<number>>(() => new Set(initialProgress?.known ?? []))
  const [review, setReview] = useState<Set<number>>(() => new Set(initialProgress?.review ?? []))
  const [finished, setFinished] = useState(false)

  const activeTotal = deckIndices.length

  const inlineAsk = useInlineSpheraAsk({ sessionId, sessionType })

  // Save progress automatically (only for full deck runs) + sync mastery to server on finish
  const fcNotifiedCompleteRef = useRef(false)
  useEffect(() => {
    if (finished && !fcNotifiedCompleteRef.current) {
      fcNotifiedCompleteRef.current = true
      onStudyComplete?.()
      if (sessionId && sessionType === 'session' && total > 0) {
        void saveSessionStudyProgress(sessionId, {
          flashcardsMastered: known.size,
          flashcardsTotal: total,
        })
          .then(() => {
            invalidateSessionStudyProgress(sessionId)
            invalidateSpheraPlanner()
          })
          .catch(() => {})
      }
    }
    if (!finished) {
      fcNotifiedCompleteRef.current = false
    }
  }, [finished, onStudyComplete, sessionId, sessionType, known.size, total])

  useEffect(() => {
    if (!isReviewSubset && currentIndex > 0 && currentIndex < total && !finished && (known.size > 0 || review.size > 0)) {
      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify({
            currentIndex,
            known: Array.from(known),
            review: Array.from(review),
            total,
            timestamp: Date.now(),
          })
        )
      } catch {}
    }
  }, [isReviewSubset, currentIndex, total, known, review, finished, storageKey])

  // Clear when finished
  useEffect(() => {
    if (finished && !isReviewSubset) {
      try {
        localStorage.removeItem(storageKey)
      } catch {}
    }
  }, [finished, isReviewSubset, storageKey])

  const advance = useCallback(() => {
    setFlipped(false);
    if (currentIndex + 1 >= activeTotal) {
      setFinished(true);
    } else {
      setCurrentIndex(i => i + 1);
    }
  }, [currentIndex, activeTotal])

  const handleKnew = useCallback(() => {
    const origIdx = deckIndices[currentIndex]
    if (origIdx !== undefined) {
      setKnown(prev => new Set(prev).add(origIdx));
    }
    advance();
  }, [deckIndices, currentIndex, advance])

  const handleReview = useCallback(() => {
    const origIdx = deckIndices[currentIndex]
    if (origIdx !== undefined) {
      setReview(prev => new Set(prev).add(origIdx));
    }
    advance();
  }, [deckIndices, currentIndex, advance])

  // Keyboard shortcuts: Space/Enter to flip, Left/Right arrows to rate
  useEffect(() => {
    if (finished || !activeTotal) return
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return
      }
      if (!flipped && (e.code === 'Space' || e.key === 'Enter')) {
        e.preventDefault()
        setFlipped(true)
      } else if (flipped && e.key === 'ArrowLeft') {
        e.preventDefault()
        handleReview()
      } else if (flipped && e.key === 'ArrowRight') {
        e.preventDefault()
        handleKnew()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [finished, activeTotal, flipped, handleReview, handleKnew])

  if (!total) return <p className="text-sphera-text-muted">{t('resultViews.emptyFlashcards')}</p>

  const activeOrigIndex = deckIndices[currentIndex] ?? 0
  const currentCard = cartes[activeOrigIndex]

  const handleRestart = () => {
    try {
      localStorage.removeItem(storageKey);
    } catch {}
    setDeckIndices(cartes.map((_: any, i: number) => i));
    setIsReviewSubset(false);
    setCurrentIndex(0);
    setFlipped(false);
    setKnown(new Set());
    setReview(new Set());
    setFinished(false);
  }

  const handleRestartReview = () => {
    const remainingIndices = deckIndices.filter((origIdx) => !known.has(origIdx));
    if (remainingIndices.length === 0) {
      handleRestart();
      return;
    }
    setDeckIndices(remainingIndices);
    setIsReviewSubset(true);
    setCurrentIndex(0);
    setFlipped(false);
    setKnown(new Set());
    setReview(new Set());
    setFinished(false);
  }

  const triggerAskForCard = (key: string, card: any, idxLabel: number) => {
    const isEn = isTextEnglish(`${card?.recto || ''} ${card?.verso || ''}`)
    const prompt = isEn
      ? `Regarding flashcard #${idxLabel + 1}:\n- Front (Concept / Question): "${card.recto}"\n- Back (Answer / Definition): "${card.verso}"\n\nPlease explain this concept clearly in English with a concrete example and a short tip to remember it.`
      : `Concernant la carte mémoire #${idxLabel + 1} :\n- Recto (Concept / Question) : "${card.recto}"\n- Verso (Réponse / Définition) : "${card.verso}"\n\nPeux-tu approfondir ce concept avec une explication claire, un exemple concret et une astuce pour bien le retenir ?`
    if (sessionId) {
      inlineAsk.ask(key, prompt, isEn ? `Explanation • Card ${idxLabel + 1}` : `Explication • Carte ${idxLabel + 1}`)
    } else if (onAskQuestion) {
      onAskQuestion(prompt)
    }
  }

  const hasPortal = Boolean(workspaceSlots?.headerSlot)
  const progressPct = finished ? 100 : (activeTotal > 0 ? (currentIndex / activeTotal) * 100 : 0)
  const canAsk = Boolean(sessionId || onAskQuestion)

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
    const knownCount = known.size;
    const reviewCount = activeTotal - knownCount;
    const reviewCards = deckIndices
      .filter((origIdx) => !known.has(origIdx))
      .map((origIdx) => ({ card: cartes[origIdx], origIdx }));

    const finishedHeaderPortal = workspaceSlots?.headerSlot
      ? createPortal(
          <div className="flex items-center gap-2 min-w-0">
            <Trophy className="w-4 h-4 text-sphera-green shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-white truncate">
              Bilan • {knownCount}/{activeTotal} maîtrisées
            </span>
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
              className="flex-1 py-2.5 px-4 rounded-xl bg-sphera-surface border border-sphera-border text-white text-sm font-medium flex justify-center items-center gap-2 hover:bg-sphera-surface-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" /> {t('resultViews.restartAll')}
            </button>
            {reviewCards.length > 0 && (
              <button
                type="button"
                onClick={handleRestartReview}
                className="flex-1 py-2.5 px-4 rounded-xl bg-sphera-green text-black text-sm font-semibold flex justify-center items-center gap-2 hover:bg-green-400 transition-colors cursor-pointer"
              >
                <RefreshCcw className="h-4 w-4" /> {t('resultViews.reviewCardsBtn', { count: reviewCount })}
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
            {knownCount === activeTotal ? <Trophy className="w-7 h-7" /> : <BookOpen className="w-7 h-7" />}
          </div>
          <p className="text-3xl font-bold text-white mb-1.5">
            {knownCount} <span className="text-sphera-text-muted font-normal text-xl">/ {activeTotal} {t('resultViews.memorized', { count: knownCount })}</span>
          </p>
          <p className="text-sm text-sphera-text-muted">
            {reviewCount > 0 ? t('resultViews.cardsToReview', { count: reviewCount }) : t('resultViews.allMastered')}
          </p>
          <div className="h-2 w-full bg-sphera-bg rounded-full overflow-hidden mt-5">
            <div className="h-full bg-sphera-green transition-all" style={{ width: `${activeTotal > 0 ? (knownCount / activeTotal) * 100 : 100}%` }} />
          </div>
        </div>

        {reviewCards.length > 0 && (
          <div className="space-y-3">
            <h3 className="font-semibold text-white flex items-center gap-2 mb-3">
              <RefreshCcw className="h-5 w-5 text-yellow-500" /> {t('resultViews.flashcardsToReview')}
            </h3>
            {reviewCards.map(({ card, origIdx }) => {
              const reviewKey = `fc-review-${origIdx}`
              const inlineEntry = inlineAsk.entries[reviewKey]
              return (
                <div key={origIdx} className="border border-red-500/30 bg-red-500/5 rounded-xl p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-red-400 mb-1">{formatText(card.recto)}</p>
                      <div className="text-sm text-sphera-text-muted leading-relaxed">{formatText(card.verso)}</div>
                    </div>
                    {canAsk && (
                      <button
                        type="button"
                        onClick={() => triggerAskForCard(reviewKey, card, origIdx)}
                        disabled={inlineEntry?.isStreaming}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-sphera-border bg-sphera-surface hover:bg-sphera-surface-2 hover:border-sphera-green/40 text-xs text-sphera-text-muted hover:text-sphera-green transition-colors shrink-0 self-end sm:self-center cursor-pointer disabled:opacity-60"
                        title="Demander de l'aide à Sphera directement ici"
                      >
                        <Sparkles weight="fill" className="w-3.5 h-3.5 text-sphera-green" />
                        <span>Demander à Sphera</span>
                      </button>
                    )}
                  </div>

                  {inlineEntry && (
                    <InlineSpheraAnswerCard
                      entry={inlineEntry}
                      onStop={() => inlineAsk.stop(reviewKey)}
                      onClose={() => inlineAsk.close(reviewKey)}
                      onRetry={() => triggerAskForCard(reviewKey, card, origIdx)}
                      onSaveNote={onSaveNote}
                    />
                  )}
                </div>
              )
            })}
          </div>
        )}

        {!workspaceSlots?.footerSlot && (
          <div className="flex flex-col sm:flex-row gap-3 pt-4">
            <button onClick={handleRestart} className="flex-1 py-3 px-4 rounded-xl bg-sphera-surface border border-sphera-border text-white font-medium flex justify-center items-center gap-2 hover:bg-sphera-surface-2 transition-colors">
              <RotateCcw className="h-4 w-4" /> {t('resultViews.restartAll')}
            </button>
            {reviewCards.length > 0 && (
              <button onClick={handleRestartReview} className="flex-1 py-3 px-4 rounded-xl bg-sphera-green text-black font-semibold flex justify-center items-center gap-2 hover:bg-green-400 transition-colors">
                <RefreshCcw className="h-4 w-4" /> {t('resultViews.reviewCardsBtn', { count: reviewCount })}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  const activeCardAskKey = `fc-card-${activeOrigIndex}`
  const activeCardInlineEntry = inlineAsk.entries[activeCardAskKey]

  const headerPortal = workspaceSlots?.headerSlot
    ? createPortal(
        <div className="flex items-center justify-between gap-2 w-full min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <span className="text-xs sm:text-sm text-sphera-text-muted font-medium whitespace-nowrap">
              <span className="hidden sm:inline">{isReviewSubset ? 'Révision ' : 'Carte '}</span>
              <span className="text-white font-bold">{currentIndex + 1}</span>
              <span className="text-sphera-text-muted/80">/{activeTotal}</span>
            </span>

            {isReviewSubset && (
              <span className="hidden md:inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30 shrink-0">
                À revoir
              </span>
            )}

            {known.size > 0 && (
              <span className="bg-sphera-green/10 text-sphera-green border border-sphera-green/20 px-2 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 shrink-0">
                <CheckCircle2 className="h-3 w-3" /> {known.size}
              </span>
            )}
            {review.size > 0 && (
              <span className="bg-yellow-500/10 text-yellow-500 border border-yellow-500/20 px-2 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 shrink-0">
                ↩ {review.size}
              </span>
            )}
          </div>

          {(currentIndex > 0 || isReviewSubset) && (
            <button
              type="button"
              onClick={handleRestart}
              className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg border border-sphera-border bg-sphera-surface hover:bg-sphera-surface-2 text-xs text-sphera-text-muted hover:text-white transition-colors shrink-0 cursor-pointer"
              title="Recommencer tout le paquet depuis le début"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Recommencer</span>
            </button>
          )}
        </div>,
        workspaceSlots.headerSlot
      )
    : null

  const footerPortal = workspaceSlots?.footerSlot
    ? createPortal(
        <div className="max-w-2xl mx-auto">
          {flipped ? (
            <div className="flex gap-2.5 sm:gap-3 animate-in fade-in duration-150">
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); handleReview(); }}
                className="flex-1 py-3 rounded-xl border-2 border-red-500/40 text-red-400 font-semibold text-sm sm:text-base hover:bg-red-500/10 hover:border-red-500 transition-colors flex justify-center items-center gap-2 cursor-pointer"
              >
                <span>↩ {t('resultViews.toReview')}</span>
                <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded bg-red-500/15 text-[10px] font-mono">←</span>
              </button>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); handleKnew(); }}
                className="flex-1 py-3 rounded-xl bg-sphera-green text-black font-bold text-sm sm:text-base hover:bg-green-400 transition-colors flex justify-center items-center gap-2 cursor-pointer shadow-[0_0_20px_rgba(34,197,94,0.2)]"
              >
                <CheckCircle2 className="h-5 w-5" />
                <span>{t('resultViews.iKnewIt')}</span>
                <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded bg-black/15 text-[10px] font-mono">→</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setFlipped(true)}
              className="w-full py-3 rounded-xl border border-sphera-border text-white bg-sphera-surface hover:bg-sphera-surface-2 hover:border-sphera-green/40 font-semibold text-sm sm:text-base transition-colors flex justify-center items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{t('resultViews.flipCard')}</span>
              <span className="hidden sm:inline-flex px-1.5 py-0.5 ml-1 rounded bg-sphera-surface-2 border border-sphera-border text-[10px] font-mono text-sphera-text-muted">
                Espace
              </span>
            </button>
          )}
        </div>,
        workspaceSlots.footerSlot
      )
    : null

  return (
    <div className="max-w-2xl mx-auto pb-6 space-y-4">
      {headerPortal}
      {progressBarPortal}
      {footerPortal}

      {/* Standalone fallback Header when outside StudyWorkspacePanel */}
      {!hasPortal && (
        <>
          <div className="flex items-center justify-between text-sm">
            <span className="text-sphera-text-muted font-medium">
              {isReviewSubset ? 'Révision' : 'Carte'} <span className="text-white font-bold">{currentIndex + 1}</span> / {activeTotal}
            </span>
            <div className="flex items-center gap-2">
              {currentIndex > 0 && (
                <button
                  type="button"
                  onClick={handleRestart}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-sphera-border bg-sphera-surface hover:bg-sphera-surface-2 text-[11px] text-sphera-text-muted hover:text-white transition-colors"
                  title="Recommencer le paquet"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Recommencer</span>
                </button>
              )}
              {known.size > 0 && (
                <span className="bg-sphera-green/10 text-sphera-green border border-sphera-green/20 px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> {t('resultViews.knownBadge', { count: known.size })}
                </span>
              )}
              {review.size > 0 && (
                <span className="bg-yellow-500/10 text-yellow-500 border border-yellow-500/20 px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1">
                  ↩ {t('resultViews.reviewBadge', { count: review.size })}
                </span>
              )}
            </div>
          </div>
          
          <div className="h-1.5 w-full bg-sphera-bg rounded-full overflow-hidden">
            <div className="h-full bg-sphera-green transition-all" style={{ width: `${progressPct}%` }} />
          </div>
        </>
      )}

      {/* Carte flip 3D réelle */}
      <div className="perspective-1000 w-full min-h-[340px] sm:min-h-[380px]">
        <div
          onClick={() => setFlipped(!flipped)}
          className={`relative w-full h-full min-h-[340px] sm:min-h-[380px] cursor-pointer transition-transform duration-700 transform-style-3d ${
            flipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* Front (Question) */}
          <div className="absolute inset-0 backface-hidden rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-center text-center bg-gradient-to-br from-sphera-surface to-sphera-surface-2 border-2 border-sphera-border shadow-xl hover:border-sphera-border/80">
            <div className="absolute top-6">
              <span className="px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border border-sphera-border text-sphera-text-muted">
                {t('resultViews.questionTerm')}
              </span>
            </div>
            
            <div className="text-xl md:text-2xl leading-relaxed mt-4 font-bold text-white w-full max-h-[220px] overflow-y-auto scrollbar-thin">
              {formatText(currentCard.recto)}
            </div>

            <p className="absolute bottom-6 text-xs text-sphera-text-muted font-medium flex items-center gap-2">
              {t('resultViews.clickToFlip')} <RotateCcw className="w-3 h-3" />
            </p>
          </div>

          {/* Back (Réponse) */}
          <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-center text-center bg-gradient-to-br from-sphera-green/10 to-sphera-surface-2 border-2 border-sphera-green/50 shadow-[0_0_40px_rgba(34,197,94,0.15)]">
            <div className="absolute top-6">
              <span className="px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border border-sphera-green/30 text-sphera-green">
                {t('resultViews.answerDef')}
              </span>
            </div>
            
            <div className="text-xl md:text-2xl leading-relaxed mt-4 font-normal text-white/90 w-full max-h-[220px] overflow-y-auto scrollbar-thin">
              {formatText(currentCard.verso)}
            </div>
          </div>
        </div>
      </div>

      {/* Ask Sphera button when flipped (inline!) */}
      {flipped && canAsk && (
        <div className="flex justify-center animate-in fade-in duration-200">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              triggerAskForCard(activeCardAskKey, currentCard, activeOrigIndex)
            }}
            disabled={activeCardInlineEntry?.isStreaming}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-sphera-border bg-sphera-surface hover:bg-sphera-surface-2 hover:border-sphera-green/40 text-xs font-medium text-white hover:text-sphera-green transition-all shadow-xs cursor-pointer disabled:opacity-60"
          >
            <Sparkles weight="fill" className="w-3.5 h-3.5 text-sphera-green" />
            <span>{activeCardInlineEntry ? 'Redemander à Sphera' : 'Demander des explications à Sphera'}</span>
          </button>
        </div>
      )}

      {/* Inline Sphera Explanation directly beneath card */}
      {activeCardInlineEntry && (
        <InlineSpheraAnswerCard
          entry={activeCardInlineEntry}
          onStop={() => inlineAsk.stop(activeCardAskKey)}
          onClose={() => inlineAsk.close(activeCardAskKey)}
          onRetry={() => triggerAskForCard(activeCardAskKey, currentCard, activeOrigIndex)}
          onSaveNote={onSaveNote}
        />
      )}

      {/* Standalone Actions fallback when rendered outside StudyWorkspacePanel */}
      {!workspaceSlots?.footerSlot && (
        <div className="pt-2 h-16">
          {flipped ? (
            <div className="flex gap-3 animate-in fade-in zoom-in duration-300">
              <button
                onClick={(e) => { e.stopPropagation(); handleReview(); }}
                className="flex-1 py-3.5 rounded-xl border-2 border-red-500/40 text-red-400 font-semibold hover:bg-red-500/10 hover:border-red-500 transition-colors flex justify-center items-center gap-2"
              >
                ↩ {t('resultViews.toReview')}
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); handleKnew(); }}
                className="flex-1 py-3.5 rounded-xl bg-sphera-green text-black font-bold hover:bg-green-400 transition-colors flex justify-center items-center gap-2"
              >
                <CheckCircle2 className="h-5 w-5" /> {t('resultViews.iKnewIt')}
              </button>
            </div>
          ) : (
            <button
              onClick={() => setFlipped(true)}
              className="w-full py-3.5 rounded-xl border border-sphera-border text-white bg-sphera-surface hover:bg-sphera-surface-2 font-medium transition-colors flex justify-center items-center gap-2"
            >
              <RotateCcw className="h-4 w-4" /> {t('resultViews.flipCard')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
