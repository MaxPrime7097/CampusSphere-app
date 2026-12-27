import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { playSound, playUrgentTickSound } from '../../utils/audioManager';

interface TimerBarProps {
  duration: number;
  onExpire?: () => void;
  /** Threshold in seconds when the soft urgent tick starts (default 5s). */
  urgentThresholdSec?: number;
  /** Play subtle audio ticks during final seconds (default true). */
  playAudioTicks?: boolean;
}

export function TimerBar({
  duration,
  onExpire,
  urgentThresholdSec = 5,
  playAudioTicks = true,
}: TimerBarProps) {
  const { t } = useTranslation('live');
  const [secondsLeft, setSecondsLeft] = useState(duration);
  const barRef = useRef<HTMLDivElement>(null);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  useEffect(() => {
    const startTime = Date.now();
    const totalMs = Math.max(1, duration * 1000);
    let rAF: number;
    let lastSecond = duration;
    const tickedSeconds = new Set<number>();

    const updateTimer = () => {
      const elapsed = Date.now() - startTime;
      const remainingMs = Math.max(0, totalMs - elapsed);
      const remainingFraction = remainingMs / totalMs;
      const currentSec = Math.ceil(remainingMs / 1000);

      // Direct DOM update at 60fps: continuous smooth progress with zero CSS transition interference
      if (barRef.current) {
        barRef.current.style.width = `${(remainingFraction * 100).toFixed(2)}%`;
      }

      if (currentSec !== lastSecond) {
        lastSecond = currentSec;
        setSecondsLeft(currentSec);

        if (playAudioTicks && currentSec <= urgentThresholdSec && currentSec > 0 && !tickedSeconds.has(currentSec)) {
          tickedSeconds.add(currentSec);
          if (currentSec <= 3) {
            playUrgentTickSound(currentSec);
          } else {
            playUrgentTickSound(currentSec);
          }
          if (currentSec === 1) {
            playSound('tick', 0.35);
          }
        }
      }

      if (remainingMs > 0) {
        rAF = requestAnimationFrame(updateTimer);
      } else {
        if (barRef.current) {
          barRef.current.style.width = '0%';
        }
        setSecondsLeft(0);
        if (onExpireRef.current) {
          onExpireRef.current();
        }
      }
    };

    if (barRef.current) {
      barRef.current.style.width = '100%';
    }
    setSecondsLeft(duration);

    rAF = requestAnimationFrame(updateTimer);

    return () => cancelAnimationFrame(rAF);
  }, [duration, urgentThresholdSec, playAudioTicks]);

  const isCritical = secondsLeft <= Math.min(5, urgentThresholdSec) && secondsLeft > 0;
  const isWarning = !isCritical && secondsLeft <= duration * 0.3;

  const colorClass = isCritical
    ? 'bg-gradient-to-r from-red-500 to-amber-500 shadow-[0_0_16px_rgba(239,68,68,0.55)]'
    : isWarning
      ? 'bg-amber-500'
      : 'bg-sphera-green';

  return (
    <div className="w-full">
      <div className="flex justify-between items-center text-sm text-sphera-text-muted mb-2 font-medium">
        <span className="inline-flex items-center gap-2">
          <span>{t('timer.timeRemaining')}</span>
          {isCritical && (
            <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/35 text-[10px] font-bold uppercase tracking-wider text-red-300 animate-pulse">
              Derniers instants
            </span>
          )}
        </span>
        <span
          className={`font-mono text-2xl font-bold tabular-nums transition-all duration-200 ${
            isCritical
              ? 'text-red-400 scale-110 animate-pulse drop-shadow-[0_0_10px_rgba(239,68,68,0.65)]'
              : isWarning
                ? 'text-amber-400'
                : 'text-sphera-green'
          }`}
        >
          {secondsLeft}s
        </span>
      </div>
      <div
        className={`h-4 w-full bg-sphera-surface-2 rounded-full overflow-hidden p-0.5 border transition-colors duration-300 ${
          isCritical ? 'border-red-500/50 shadow-[0_0_20px_rgba(239,68,68,0.18)]' : 'border-sphera-border/50'
        }`}
      >
        <div
          ref={barRef}
          className={`h-full ${colorClass} transition-colors duration-300 rounded-full`}
          style={{ width: '100%' }}
        />
      </div>
    </div>
  );
}
