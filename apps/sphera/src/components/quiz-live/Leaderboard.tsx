import React from 'react';
import { useTranslation } from 'react-i18next';
import { Fire, Ghost, Heart, Trophy } from '@phosphor-icons/react';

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
}

export function Leaderboard({
  entries,
  highlightUserId,
  highlightParticipantId,
  mode = 'CLASSIC',
  totalQuestions = 0,
}: LeaderboardProps) {
  const { t } = useTranslation('live');
  const sorted = [...entries].sort((a, b) => b.score - a.score);

  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col gap-5">
      <div className="text-center mb-2">
        <h2 className="text-2xl sm:text-3xl font-live font-bold text-white flex items-center justify-center gap-3">
          <Trophy className="w-7 h-7 text-yellow-500" weight="duotone" />
          {mode === 'SPRINT_60S' ? 'Course en direct · Classement' : t('leaderboard.title')}
        </h2>
      </div>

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
            <div
              key={entry.id ?? `${entry.displayName}-${idx}`}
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

                      {mode === 'SURVIVAL' && (
                        entry.eliminated || (typeof entry.lives === 'number' && entry.lives <= 0) ? (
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
                        ) : null
                      )}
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
            </div>
          );
        })}

        {sorted.length === 0 && (
          <div className="text-center p-8 text-sphera-text-muted bg-sphera-surface rounded-xl border border-sphera-border">
            {t('leaderboard.empty')}
          </div>
        )}
      </div>
    </div>
  );
}
