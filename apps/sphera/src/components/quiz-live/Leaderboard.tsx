import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'motion/react';
import confetti from 'canvas-confetti';
import { Crown, Fire, Ghost, Heart, Trophy } from '@phosphor-icons/react';
import { playPodiumRevealSound } from '../../utils/audioManager';

export interface LeaderboardEntry {
  id?: number;
  displayName: string;
  score: number;
  userId?: number;
  streak?: number;
  lives?: number | null;
  eliminated?: boolean;
  answeredCount?: number;
  isCurrentPlayer?: boolean;
}

interface LeaderboardProps {
  entries: LeaderboardEntry[];
  highlightUserId?: number;
  highlightParticipantId?: number | null;
  mode?: 'CLASSIC' | 'SPRINT_60S' | 'SURVIVAL';
  totalQuestions?: number;
  /** Theatrical 3rd → 2nd → 1st podium reveal for final host/player podium screen. */
  animatedReveal?: boolean;
}

export function Leaderboard({
  entries,
  highlightUserId,
  highlightParticipantId,
  mode = 'CLASSIC',
  totalQuestions = 0,
  animatedReveal = false,
}: LeaderboardProps) {
  const { t } = useTranslation('live');
  const sorted = [...entries].sort((a, b) => b.score - a.score);

  // revealStage: 0 = waiting, 1 = #3 visible, 2 = #2 visible, 3 = #1 + full list visible
  const [revealStage, setRevealStage] = useState<number>(animatedReveal && sorted.length > 0 ? 0 : 3);

  useEffect(() => {
    if (!animatedReveal || sorted.length === 0) {
      setRevealStage(3);
      return;
    }

    setRevealStage(0);
    const timers: Array<ReturnType<typeof setTimeout>> = [];

    if (sorted.length >= 3) {
      timers.push(
        setTimeout(() => {
          setRevealStage(1);
          playPodiumRevealSound(3);
        }, 350),
      );
      timers.push(
        setTimeout(() => {
          setRevealStage(2);
          playPodiumRevealSound(2);
        }, 1250),
      );
      timers.push(
        setTimeout(() => {
          setRevealStage(3);
          playPodiumRevealSound(1);
          confetti({
            particleCount: 110,
            spread: 75,
            origin: { y: 0.58 },
            colors: ['#22C55E', '#FACC15', '#FFFFFF'],
          });
        }, 2350),
      );
    } else if (sorted.length === 2) {
      timers.push(
        setTimeout(() => {
          setRevealStage(2);
          playPodiumRevealSound(2);
        }, 350),
      );
      timers.push(
        setTimeout(() => {
          setRevealStage(3);
          playPodiumRevealSound(1);
          confetti({
            particleCount: 100,
            spread: 70,
            origin: { y: 0.58 },
            colors: ['#22C55E', '#FACC15', '#FFFFFF'],
          });
        }, 1350),
      );
    } else {
      timers.push(
        setTimeout(() => {
          setRevealStage(3);
          playPodiumRevealSound(1);
          confetti({
            particleCount: 90,
            spread: 65,
            origin: { y: 0.58 },
            colors: ['#22C55E', '#FACC15', '#FFFFFF'],
          });
        }, 350),
      );
    }

    return () => {
      timers.forEach((tmr) => clearTimeout(tmr));
    };
    // Only re-trigger theatrical sequence when animatedReveal toggles or player count changes
  }, [animatedReveal, sorted.length]);

  const top3 = sorted.slice(0, 3);
  const showVisualPodium = animatedReveal && top3.length > 0;

  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col gap-5">
      <div className="text-center mb-1 flex flex-col items-center gap-1.5">
        <h2 className="text-2xl sm:text-3xl font-live font-bold text-white flex items-center justify-center gap-3">
          <Trophy className="w-7 h-7 text-yellow-500" weight="duotone" />
          {mode === 'SPRINT_60S' ? 'Course en direct · Classement' : t('leaderboard.title')}
        </h2>
        {animatedReveal && revealStage < 3 && (
          <button
            type="button"
            onClick={() => setRevealStage(3)}
            className="text-[11px] font-semibold text-sphera-text-muted hover:text-white transition-colors cursor-pointer"
          >
            Passer l&apos;animation →
          </button>
        )}
      </div>

      {/* ─── Theatrical Chill Lo-Fi Top-3 Podium Stage (3e → 2e → 1er) ─── */}
      {showVisualPodium && (
        <div className="grid grid-cols-3 items-end gap-2.5 sm:gap-4 pt-4 pb-2 px-1">
          {/* 2nd Place (Left) */}
          <div className="flex flex-col items-center">
            {top3[1] && revealStage >= 2 ? (
              <motion.div
                initial={{ opacity: 0, y: 28, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                className="w-full flex flex-col items-center text-center"
              >
                <span className="text-xs sm:text-sm font-bold text-white truncate max-w-full mb-1">
                  {top3[1].displayName}
                </span>
                <span className="text-[11px] font-mono font-bold text-zinc-300 mb-2">
                  {top3[1].score} pts
                </span>
                <div className="w-full h-24 sm:h-28 rounded-t-2xl bg-gradient-to-b from-zinc-300/20 to-zinc-500/10 border border-zinc-400/40 flex flex-col items-center justify-center shadow-[0_0_24px_rgba(212,212,216,0.1)]">
                  <span className="font-display text-2xl sm:text-3xl font-black text-zinc-200">2</span>
                </div>
              </motion.div>
            ) : (
              <div className="w-full h-24 sm:h-28 rounded-t-2xl border border-dashed border-sphera-border/40 bg-sphera-surface/20" />
            )}
          </div>

          {/* 1st Place (Center, Tallest) */}
          <div className="flex flex-col items-center">
            {top3[0] && revealStage >= 3 ? (
              <motion.div
                initial={{ opacity: 0, y: 36, scale: 0.88 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 240, damping: 18 }}
                className="w-full flex flex-col items-center text-center"
              >
                <Crown className="w-7 h-7 text-yellow-400 mb-1 drop-shadow-[0_0_12px_rgba(250,204,21,0.65)]" weight="fill" />
                <span className="text-sm sm:text-base font-black text-white truncate max-w-full mb-0.5">
                  {top3[0].displayName}
                </span>
                <span className="text-xs font-mono font-extrabold text-sphera-green mb-2">
                  {top3[0].score} pts
                </span>
                <div className="w-full h-32 sm:h-36 rounded-t-2xl bg-gradient-to-b from-yellow-400/25 via-sphera-green/15 to-sphera-surface border-2 border-yellow-400/70 flex flex-col items-center justify-center shadow-[0_0_32px_rgba(250,204,21,0.22)]">
                  <span className="font-display text-3xl sm:text-4xl font-black text-yellow-300">1</span>
                </div>
              </motion.div>
            ) : (
              <div className="w-full h-32 sm:h-36 rounded-t-2xl border border-dashed border-yellow-500/25 bg-sphera-surface/20 flex items-center justify-center">
                <span className="text-xs font-mono text-sphera-text-muted/60 animate-pulse">?</span>
              </div>
            )}
          </div>

          {/* 3rd Place (Right) */}
          <div className="flex flex-col items-center">
            {top3[2] && revealStage >= 1 ? (
              <motion.div
                initial={{ opacity: 0, y: 24, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                className="w-full flex flex-col items-center text-center"
              >
                <span className="text-xs sm:text-sm font-bold text-white truncate max-w-full mb-1">
                  {top3[2].displayName}
                </span>
                <span className="text-[11px] font-mono font-bold text-orange-300 mb-2">
                  {top3[2].score} pts
                </span>
                <div className="w-full h-20 sm:h-24 rounded-t-2xl bg-gradient-to-b from-orange-500/20 to-orange-700/10 border border-orange-500/40 flex flex-col items-center justify-center">
                  <span className="font-display text-2xl sm:text-3xl font-black text-orange-300">3</span>
                </div>
              </motion.div>
            ) : (
              <div className="w-full h-20 sm:h-24 rounded-t-2xl border border-dashed border-sphera-border/40 bg-sphera-surface/20" />
            )}
          </div>
        </div>
      )}

      {/* ─── Full Ranking List ─── */}
      {(!animatedReveal || revealStage >= 3) && (
        <div className="flex flex-col gap-2.5">
          {sorted.map((entry, idx) => {
            const isHighlighted =
              Boolean(entry.isCurrentPlayer) ||
              Boolean(highlightParticipantId && entry.id && entry.id === highlightParticipantId) ||
              Boolean(highlightUserId && entry.userId === highlightUserId);

            let rankBadge = (
              <div className="w-8 h-8 rounded-full bg-sphera-surface border border-sphera-border flex items-center justify-center text-sphera-text font-bold text-sm shrink-0">
                {idx + 1}
              </div>
            );

            if (idx === 0) {
              rankBadge = (
                <div className="w-8 h-8 rounded-full bg-yellow-500/20 border border-yellow-500 flex items-center justify-center text-yellow-400 font-bold text-sm shrink-0">
                  1
                </div>
              );
            } else if (idx === 1) {
              rankBadge = (
                <div className="w-8 h-8 rounded-full bg-gray-400/20 border border-gray-400 flex items-center justify-center text-gray-300 font-bold text-sm shrink-0">
                  2
                </div>
              );
            } else if (idx === 2) {
              rankBadge = (
                <div className="w-8 h-8 rounded-full bg-orange-700/20 border border-orange-500 flex items-center justify-center text-orange-400 font-bold text-sm shrink-0">
                  3
                </div>
              );
            }

            const progressPct =
              mode === 'SPRINT_60S' && totalQuestions > 0 && typeof entry.answeredCount === 'number'
                ? Math.min(100, Math.round((entry.answeredCount / totalQuestions) * 100))
                : null;

            return (
              <motion.div
                key={entry.id ?? `${entry.displayName}-${idx}`}
                initial={animatedReveal ? { opacity: 0, y: 10 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: animatedReveal ? Math.min(idx * 0.05, 0.35) : 0 }}
                className={`relative overflow-hidden rounded-xl border p-3.5 sm:p-4 transition-all ${
                  isHighlighted
                    ? 'border-sphera-green bg-sphera-green/10'
                    : entry.eliminated
                      ? 'border-sphera-border/60 bg-sphera-surface-2/50 opacity-70'
                      : 'border-sphera-border bg-sphera-surface-2'
                }`}
              >
                {progressPct !== null && (
                  <div
                    className="absolute inset-y-0 left-0 bg-sphera-green/10 transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                )}

                <div className="relative z-10 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {rankBadge}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`font-medium text-base sm:text-lg truncate ${
                            isHighlighted ? 'text-white font-bold' : 'text-sphera-text'
                          }`}
                        >
                          {entry.displayName} {isHighlighted && t('leaderboard.you')}
                        </span>

                        {typeof entry.streak === 'number' && entry.streak >= 2 && (
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-orange-500/15 border border-orange-500/35 text-orange-400 text-[11px] font-bold">
                            <Fire className="w-3 h-3" weight="fill" />
                            {entry.streak}
                          </span>
                        )}

                        {mode === 'SURVIVAL' &&
                          (entry.eliminated || (typeof entry.lives === 'number' && entry.lives <= 0) ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-700/60 text-zinc-300 text-[11px] font-semibold">
                              <Ghost className="w-3 h-3" weight="duotone" />
                              Fantôme
                            </span>
                          ) : typeof entry.lives === 'number' ? (
                            <span className="inline-flex items-center gap-0.5">
                              {Array.from({ length: entry.lives }).map((_, hIdx) => (
                                <Heart key={hIdx} className="w-3.5 h-3.5 text-red-500" weight="fill" />
                              ))}
                            </span>
                          ) : null)}
                      </div>

                      {mode === 'SPRINT_60S' && typeof entry.answeredCount === 'number' && totalQuestions > 0 && (
                        <p className="text-[11px] text-sphera-text-muted">
                          {entry.answeredCount} / {totalQuestions} questions
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="text-sphera-green font-bold text-lg sm:text-xl shrink-0">
                    {entry.score}{' '}
                    <span className="text-xs font-normal text-sphera-text-muted">{t('leaderboard.pts')}</span>
                  </div>
                </div>
              </motion.div>
            );
          })}

          {sorted.length === 0 && (
            <div className="text-center p-8 text-sphera-text-muted bg-sphera-surface rounded-xl border border-sphera-border">
              {t('leaderboard.empty')}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
