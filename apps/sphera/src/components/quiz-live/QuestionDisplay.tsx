import React from 'react';
import { useTranslation } from 'react-i18next';
import { Lightbulb, Tag } from '@phosphor-icons/react';
import { MathText } from './MathText';

interface QuestionDisplayProps {
  question: string;
  options: string[];
  questionIndex: number;
  totalQuestions: number;
  selectedAnswer: number | null;
  correctIndex: number | null;
  points?: number;
  topicTag?: string | null;
  explanation?: string | null;
  distribution?: number[];
  onAnswer?: (index: number) => void;
  isHost?: boolean;
  /** When true (Host Animator Mode), subtly outlines the right answer even before reveal */
  highlightAnswerForAnimator?: number | null;
}

export function QuestionDisplay({
  question,
  options,
  questionIndex,
  totalQuestions,
  selectedAnswer,
  correctIndex,
  points,
  topicTag,
  explanation,
  distribution,
  onAnswer,
  isHost = false,
  highlightAnswerForAnimator = null,
}: QuestionDisplayProps) {
  const { t } = useTranslation('live');

  const colors = ['bg-red-500', 'bg-blue-500', 'bg-yellow-500', 'bg-green-500'];
  const letters = ['A', 'B', 'C', 'D'];

  const totalVotes = Array.isArray(distribution)
    ? distribution.reduce((sum, n) => sum + (typeof n === 'number' ? n : 0), 0)
    : 0;

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-5">
      <div className="text-center flex flex-wrap items-center justify-center gap-2.5">
        <span className="text-sphera-text-muted text-sm font-medium uppercase tracking-wider">
          {t('questionDisplay.questionCounter', { current: questionIndex + 1, total: totalQuestions })}
        </span>
        {points !== undefined && (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sphera-green/10 text-sphera-green border border-sphera-green/30">
            {points} {t('questionDisplay.pts')}
          </span>
        )}
        {topicTag && (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-sphera-surface-2 text-sphera-text-muted border border-sphera-border">
            <Tag className="w-3 h-3 text-sphera-green" />
            <span>{topicTag}</span>
          </span>
        )}
      </div>

      <div className="bg-sphera-surface-2 border border-sphera-border rounded-2xl p-6 sm:p-8 text-center shadow-lg">
        <h2 className="text-xl sm:text-3xl md:text-4xl font-live font-bold text-white leading-snug">
          <MathText text={question} />
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
        {options.map((opt, i) => {
          const isSelected = selectedAnswer === i;
          const isCorrect = correctIndex === i;
          const isWrong = correctIndex !== null && selectedAnswer === i && correctIndex !== i;
          const isAnimatorHint =
            correctIndex === null &&
            isHost &&
            highlightAnswerForAnimator !== null &&
            highlightAnswerForAnimator === i;

          const voteCount = Array.isArray(distribution) ? distribution[i] || 0 : 0;
          const votePct = totalVotes > 0 ? Math.round((voteCount / totalVotes) * 100) : 0;

          let containerClass =
            'relative overflow-hidden rounded-xl border p-4 sm:p-5 transition-all text-left flex flex-col justify-center min-h-[82px]';
          let textClass = 'text-white font-medium text-base sm:text-lg z-10';

          if (correctIndex !== null) {
            if (isCorrect) {
              containerClass +=
                ' bg-sphera-green border-sphera-green scale-[1.02] shadow-[0_0_24px_rgba(34,197,94,0.35)]';
              textClass = 'text-black font-bold text-base sm:text-lg z-10';
            } else if (isWrong) {
              containerClass += ' bg-red-900/50 border-red-500 opacity-85';
            } else {
              containerClass += ' bg-sphera-surface border-sphera-border opacity-55';
            }
          } else {
            if (isSelected) {
              containerClass +=
                ' bg-sphera-surface border-sphera-green scale-[1.01] shadow-[0_0_15px_rgba(34,197,94,0.18)]';
            } else if (isAnimatorHint) {
              containerClass += ' bg-sphera-green/10 border-sphera-green/60 border-dashed';
            } else {
              containerClass +=
                ' bg-sphera-surface border-sphera-border hover:border-sphera-text-muted hover:bg-sphera-surface-2 cursor-pointer';
            }
          }

          if (isHost || (selectedAnswer !== null && correctIndex === null)) {
            containerClass = containerClass.replace('cursor-pointer', '');
            containerClass = containerClass.replace('hover:border-sphera-text-muted hover:bg-sphera-surface-2', '');
          }

          const handleClick = () => {
            if (!isHost && selectedAnswer === null && correctIndex === null && onAnswer) {
              onAnswer(i);
            }
          };

          return (
            <button
              key={i}
              type="button"
              onClick={handleClick}
              disabled={isHost || selectedAnswer !== null || correctIndex !== null}
              className={containerClass}
            >
              <div className={`absolute left-0 top-0 bottom-0 w-3 ${colors[i % colors.length]}`} />

              {/* Vote distribution subtle bar on results */}
              {correctIndex !== null && totalVotes > 0 && (
                <div
                  className={`absolute inset-y-0 left-3 transition-all duration-500 ${
                    isCorrect ? 'bg-black/10' : 'bg-white/5'
                  }`}
                  style={{ width: `calc(${votePct}% - 12px)` }}
                />
              )}

              <div className="relative z-10 ml-4 flex items-center justify-between gap-3 w-[calc(100%-1rem)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-md text-xs font-bold flex items-center justify-center shrink-0 ${
                      isCorrect
                        ? 'bg-black/20 text-black'
                        : 'bg-sphera-bg/80 text-sphera-text-muted border border-sphera-border/60'
                    }`}
                  >
                    {letters[i] || i + 1}
                  </span>
                  <span className={textClass}>
                    <MathText text={opt} />
                  </span>
                </div>

                {correctIndex !== null && totalVotes > 0 && (
                  <span
                    className={`shrink-0 text-xs font-mono font-bold px-2 py-0.5 rounded-full ${
                      isCorrect ? 'bg-black/20 text-black' : 'bg-sphera-bg/80 text-sphera-text-muted'
                    }`}
                  >
                    {voteCount} ({votePct}%)
                  </span>
                )}

                {isAnimatorHint && (
                  <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-sphera-green/20 text-sphera-green border border-sphera-green/40">
                    Réponse
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Pedagogical Explanation Card (visible on results OR in Host Animator preview) */}
      {explanation && (correctIndex !== null || (isHost && highlightAnswerForAnimator !== null)) && (
        <div className="rounded-2xl border border-sphera-green/30 bg-sphera-green/[0.07] p-4 sm:p-5 flex items-start gap-3 text-left">
          <Lightbulb className="w-5 h-5 text-sphera-green shrink-0 mt-0.5" weight="duotone" />
          <div className="space-y-1 min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-sphera-green">
              {correctIndex !== null ? 'Explication Sphera' : 'Aperçu Animateur · Explication'}
            </p>
            <p className="text-sm text-white/90 leading-relaxed">
              <MathText text={explanation} />
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
