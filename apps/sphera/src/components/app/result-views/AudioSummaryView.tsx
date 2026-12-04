import React, { useState, useEffect, useRef, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { ArrowCounterClockwise as RotateCcw, ArrowClockwise as RotateCw, Waveform as AudioLines, Play, Pause, SpeakerSimpleHigh, SpeakerSimpleSlash, Download } from '@phosphor-icons/react'
import { Controls } from 'reactflow'
import { usePodcastPlayer, podcastStore, getPodcastVoiceData } from '../../../utils/podcastPlayerStore'
import type { WorkspaceSlots } from '../workspaceSlots'
import { formatText } from './formatText'

function cleanSpokenText(text: string): string {
  if (!text) return '';
  return text
    .replace(/^(?:(?:étudiant|etudiant|student|speaker|locuteur)\s*[ab12]\s*[:\-–—]\s*)/i, '')
    .replace(/^[AB12]\s*[:\-–—]\s*/i, '')
    .trim();
}

function normalizeSpeaker(rawSpeaker: unknown, index: number = 0): 'A' | 'B' {
  if (typeof rawSpeaker === 'number') {
    return rawSpeaker === 2 ? 'B' : 'A';
  }
  const s = String(rawSpeaker || '').trim().toLowerCase();
  if (!s) return index % 2 === 0 ? 'A' : 'B';
  if (s === 'b' || s === '2') return 'B';
  if (s === 'a' || s === '1') return 'A';
  if (
    /\b[b2]\b/i.test(s) ||
    s.includes('étudiant b') ||
    s.includes('etudiant b') ||
    s.includes('student b') ||
    s.includes('speaker b') ||
    s.includes('curieux') ||
    s.includes('interrog') ||
    s.endsWith('b') ||
    s.endsWith('2')
  ) {
    return 'B';
  }
  if (
    /\b[a1]\b/i.test(s) ||
    s.includes('étudiant a') ||
    s.includes('etudiant a') ||
    s.includes('student a') ||
    s.includes('speaker a') ||
    s.includes('explicateur') ||
    s.includes('tuteur') ||
    s.endsWith('a') ||
    s.endsWith('1')
  ) {
    return 'A';
  }
  return index % 2 === 0 ? 'A' : 'B';
}

function LiveVoiceVisualizer({ isPlaying }: { isPlaying: boolean }) {
  const [frequencies, setFrequencies] = useState<number[]>(() =>
    new Array(24).fill(6)
  );
  const animFrameRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isPlaying) {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      setFrequencies(new Array(24).fill(6));
      return;
    }

    const update = () => {
      const data = getPodcastVoiceData(24);
      setFrequencies(data);
      animFrameRef.current = requestAnimationFrame(update);
    };

    animFrameRef.current = requestAnimationFrame(update);
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [isPlaying]);

  return (
    <div className="flex items-center justify-center gap-1 sm:gap-1.5 h-14 py-2 px-4 rounded-xl bg-sphera-surface/50 border border-sphera-border/60 overflow-hidden">
      {frequencies.map((val, i) => (
        <div
          key={i}
          className={`w-1 sm:w-1.5 rounded-full transition-all duration-75 ${
            isPlaying && val > 8
              ? 'bg-gradient-to-t from-purple-600 via-purple-500 to-purple-300 shadow-[0_0_8px_rgba(168,85,247,0.35)]'
              : 'bg-sphera-text-muted/20'
          }`}
          style={{
            height: `${Math.max(8, val)}%`,
            minHeight: '4px',
            maxHeight: '100%',
          }}
        />
      ))}
    </div>
  );
}

export function AudioSummaryView({
  content,
  sessionId,
  workspaceSlots,
}: {
  content: any;
  sessionId?: string | number | null;
  workspaceSlots?: WorkspaceSlots;
}) {
  const { t } = useTranslation('study');
  const audioData = content?.audio || content || {};
  const dialogue = useMemo<Array<{ speaker: string; text: string }>>(
    () => (Array.isArray(audioData?.dialogue) ? audioData.dialogue : []),
    [audioData?.dialogue],
  );
  const audioUrl: string | undefined = audioData?.audioUrl;

  const podcast = usePodcastPlayer();
  const currentTitle = audioData?.titre || "Cours en audio";

  const isCurrentAudio = podcast.isActive && (
    audioUrl
      ? Boolean(podcast.audioUrl && podcast.audioUrl === audioUrl)
      : !podcast.audioUrl &&
        podcast.title === currentTitle &&
        (sessionId == null || podcast.sessionId == null || String(podcast.sessionId) === String(sessionId))
  );
  const isPlaying = isCurrentAudio && podcast.isPlaying;
  const currentTime = isCurrentAudio ? podcast.currentTime : 0;
  const duration = isCurrentAudio ? podcast.duration : (audioUrl ? 0 : dialogue.length);
  const playbackSpeed = isCurrentAudio ? podcast.playbackSpeed : 1;

  const normalizedDialogue = useMemo(() => {
    const raw = dialogue.map((turn, idx) => ({
      ...turn,
      speaker: normalizeSpeaker(turn.speaker, idx),
    }));
    const hasA = raw.some((t) => t.speaker === 'A');
    const hasB = raw.some((t) => t.speaker === 'B');
    if (!hasA || !hasB) {
      return raw.map((t, idx) => ({
        ...t,
        speaker: (idx % 2 === 0 ? 'A' : 'B') as 'A' | 'B',
      }));
    }
    return raw;
  }, [dialogue]);

  const toggleAudioPlay = () => {
    if (isCurrentAudio) {
      podcastStore.togglePlay();
    } else {
      podcastStore.loadAndPlay(currentTitle, audioUrl, normalizedDialogue, audioData?.lang, sessionId ?? undefined);
    }
  };

  const handleSpeedChange = () => {
    const speeds = [1, 1.25, 1.5, 2];
    const nextIdx = (speeds.indexOf(playbackSpeed) + 1) % speeds.length;
    const nextSpeed = speeds[nextIdx];
    podcastStore.setSpeed(nextSpeed);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = Number(e.target.value);
    podcastStore.seek(time);
  };

  const handleJumpToTurn = (index: number) => {
    if (!isCurrentAudio) {
      podcastStore.loadAndPlay(currentTitle, audioUrl, normalizedDialogue, audioData?.lang, sessionId ?? undefined);
    }
    podcastStore.seekToTurn(index);
  };

  const formatTime = (secs: number) => {
    if (isNaN(secs) || secs < 0) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const audioHeaderPortal = workspaceSlots?.headerSlot
    ? createPortal(
        <div className="flex items-center justify-between gap-2 w-full min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <AudioLines className="w-4 h-4 text-purple-400 shrink-0 hidden sm:block" />
            <span className="text-xs sm:text-sm font-semibold text-white truncate">
              {currentTitle}
            </span>
          </div>
          {audioUrl && (
            <a
              href={audioUrl}
              download="podcast-revision.mp3"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sphera-surface border border-sphera-border text-xs font-medium text-sphera-text-muted hover:text-white hover:bg-sphera-surface-2 transition-colors shrink-0"
              title={t('resultViews.downloadMp3')}
            >
              <Download className="w-3.5 h-3.5 text-purple-400" />
              <span>MP3</span>
            </a>
          )}
        </div>,
        workspaceSlots.headerSlot
      )
    : null

  const audioFooterDock = workspaceSlots?.footerSlot
    ? createPortal(
        <div className="max-w-3xl mx-auto space-y-2">
          {/* Compact Scrubber */}
          <div className="flex items-center gap-2.5">
            <span className="text-[11px] font-mono text-sphera-text-muted w-11 text-right shrink-0">
              {audioUrl
                ? formatTime(currentTime)
                : (dialogue.length > 0 ? `#${Math.min(currentTime + 1, dialogue.length)}` : '0:00')}
            </span>
            {audioUrl ? (
              <input
                type="range"
                min={0}
                max={duration || 100}
                value={currentTime}
                onChange={handleSeek}
                className="flex-1 accent-purple-400 cursor-pointer h-1.5 bg-sphera-surface rounded-lg appearance-none"
              />
            ) : (
              <div className="flex-1 h-1.5 bg-sphera-surface rounded-full overflow-hidden">
                <div
                  className="h-full bg-purple-500 transition-all duration-300"
                  style={{
                    width: `${
                      dialogue.length > 0
                        ? Math.min(100, ((currentTime + 1) / dialogue.length) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            )}
            <span className="text-[11px] font-mono text-sphera-text-muted w-11 shrink-0">
              {audioUrl ? formatTime(duration) : `${dialogue.length} rép.`}
            </span>
          </div>

          {/* Transport Controls */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => podcastStore.toggleMute()}
              className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                podcast.isMuted
                  ? 'bg-red-500/10 border-red-500/30 text-red-400 hover:bg-red-500/20'
                  : 'bg-sphera-surface border-sphera-border text-sphera-text-muted hover:text-white hover:bg-sphera-surface-2'
              }`}
              title={podcast.isMuted ? 'Activer le son' : 'Couper le son'}
            >
              {podcast.isMuted ? <SpeakerSimpleSlash className="w-4 h-4" /> : <SpeakerSimpleHigh className="w-4 h-4" />}
            </button>

            <div className="flex items-center gap-2.5 sm:gap-3.5">
              <button
                type="button"
                onClick={() => podcastStore.skip(-15)}
                className="p-2 rounded-xl text-sphera-text-muted hover:text-white hover:bg-sphera-surface border border-sphera-border/60 transition-colors cursor-pointer"
                title="Reculer de 15s"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={toggleAudioPlay}
                className="w-10 h-10 rounded-full bg-purple-500 hover:bg-purple-400 text-white flex items-center justify-center font-bold shadow-lg shadow-purple-500/25 active:scale-95 transition-all shrink-0 cursor-pointer"
                title={isPlaying ? 'Pause' : 'Lecture'}
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 ml-0.5 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={() => podcastStore.skip(15)}
                className="p-2 rounded-xl text-sphera-text-muted hover:text-white hover:bg-sphera-surface border border-sphera-border/60 transition-colors cursor-pointer"
                title="Avancer de 15s"
              >
                <RotateCw className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleSpeedChange}
              className="px-2.5 py-1.5 rounded-xl bg-sphera-surface border border-sphera-border text-xs font-mono font-medium text-sphera-text-muted hover:text-white hover:border-purple-500/30 transition-colors shrink-0 cursor-pointer"
              title="Vitesse de lecture"
            >
              {playbackSpeed}x
            </button>
          </div>
        </div>,
        workspaceSlots.footerSlot
      )
    : null

  return (
    <div className="flex flex-col gap-5">
      {audioHeaderPortal}
      {audioFooterDock}

      {/* Sleek Podcast Header fallback when outside StudyWorkspacePanel */}
      {!workspaceSlots?.headerSlot && (
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-sphera-border/60">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-0.5">
              <AudioLines className="w-4 h-4 text-purple-400 shrink-0" />
              <span className="text-xs font-bold uppercase tracking-wider text-purple-400">
                {t('resultViews.podcastTitle')}
              </span>
            </div>
            {audioData?.titre && (
              <h2 className="text-base sm:text-lg font-semibold text-white truncate">
                {audioData.titre}
              </h2>
            )}
          </div>

          {audioUrl && (
            <a
              href={audioUrl}
              download="podcast-revision.mp3"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sphera-surface-2 border border-sphera-border text-xs font-medium text-sphera-text-muted hover:text-white hover:bg-sphera-surface transition-colors shrink-0"
              title={t('resultViews.downloadMp3')}
            >
              <Download className="w-3.5 h-3.5 text-purple-400" />
              <span>MP3</span>
            </a>
          )}
        </div>
      )}

      {/* Voice Visualizer (compact when docked, full Studio Player when standalone) */}
      {workspaceSlots?.footerSlot ? (
        <LiveVoiceVisualizer isPlaying={isPlaying} />
      ) : (
        <div className="p-5 sm:p-6 rounded-2xl bg-sphera-surface-2 border border-sphera-border relative overflow-hidden shadow-sm space-y-5">
          {/* Dynamic Voice Visualizer connected to voice harmonics & word boundaries */}
          <LiveVoiceVisualizer isPlaying={isPlaying} />

          {/* Audio Scrubber & Progress */}
          <div className="space-y-1.5">
            {audioUrl ? (
              <input
                type="range"
                min={0}
                max={duration || 100}
                value={currentTime}
                onChange={handleSeek}
                className="w-full accent-purple-400 cursor-pointer h-1.5 bg-sphera-surface rounded-lg appearance-none"
              />
            ) : (
              <div className="h-1.5 w-full bg-sphera-surface rounded-full overflow-hidden">
                <div
                  className="h-full bg-purple-500 transition-all duration-300"
                  style={{
                    width: `${
                      dialogue.length > 0
                        ? Math.min(100, ((currentTime + 1) / dialogue.length) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            )}
            <div className="flex justify-between text-[11px] font-mono text-sphera-text-muted">
              <span>
                {audioUrl
                  ? formatTime(currentTime)
                  : (dialogue.length > 0
                      ? `Réplique ${Math.min(currentTime + 1, dialogue.length)}`
                      : '0:00')}
              </span>
              <span>
                {audioUrl ? formatTime(duration) : `${dialogue.length} répliques`}
              </span>
            </div>
          </div>

          {/* Audio Controls (Left Mute, Center Play/Pause & Skip, Right Speed) */}
          <div className="flex items-center justify-between pt-1">
            {/* Left: Sound Mute / Unmute Button */}
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => podcastStore.toggleMute()}
                className={`p-2.5 rounded-xl border transition-colors cursor-pointer ${
                  podcast.isMuted
                    ? 'bg-red-500/10 border-red-500/30 text-red-400 hover:bg-red-500/20'
                    : 'bg-sphera-surface border-sphera-border text-sphera-text-muted hover:text-white hover:bg-sphera-surface-2'
                }`}
                title={podcast.isMuted ? 'Activer le son' : 'Couper le son'}
              >
                {podcast.isMuted ? <SpeakerSimpleSlash className="w-4 h-4" /> : <SpeakerSimpleHigh className="w-4 h-4" />}
              </button>
            </div>

            {/* Center: Transport Controls (Reculer 15s, Play/Pause, Avancer 15s) */}
            <div className="flex items-center gap-2.5 sm:gap-3.5">
              <button
                type="button"
                onClick={() => podcastStore.skip(-15)}
                className="p-2.5 rounded-xl text-sphera-text-muted hover:text-white hover:bg-sphera-surface border border-sphera-border/60 transition-colors cursor-pointer"
                title="Reculer de 15s"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={toggleAudioPlay}
                className="w-12 h-12 rounded-full bg-purple-500 hover:bg-purple-400 text-white flex items-center justify-center font-bold shadow-lg shadow-purple-500/25 active:scale-95 transition-all shrink-0 cursor-pointer"
                title={isPlaying ? 'Pause' : 'Lecture'}
              >
                {isPlaying ? (
                  <Pause className="w-5 h-5 fill-current" />
                ) : (
                  <Play className="w-5 h-5 ml-0.5 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={() => podcastStore.skip(15)}
                className="p-2.5 rounded-xl text-sphera-text-muted hover:text-white hover:bg-sphera-surface border border-sphera-border/60 transition-colors cursor-pointer"
                title="Avancer de 15s"
              >
                <RotateCw className="w-4 h-4" />
              </button>
            </div>

            {/* Right: Playback Speed Button */}
            <div className="flex items-center">
              <button
                type="button"
                onClick={handleSpeedChange}
                className="px-3 py-1.5 rounded-xl bg-sphera-surface border border-sphera-border text-xs font-mono font-medium text-sphera-text-muted hover:text-white hover:border-purple-500/30 transition-colors shrink-0 cursor-pointer"
                title="Vitesse de lecture"
              >
                {playbackSpeed}x
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dialogue Script */}
      <div className="space-y-4">
        <div className="flex items-center justify-between px-1">
          <h3 className="font-bold text-white text-base">
            {t('resultViews.scriptTitle', { count: dialogue.length })}
          </h3>
          <span className="text-xs text-sphera-text-muted">
            {t('resultViews.discussionTime', {
              minutes: Math.max(1, Math.round(dialogue.length * 0.4)),
            })}
          </span>
        </div>

        {normalizedDialogue.length === 0 ? (
          <div className="p-8 text-center bg-sphera-surface-2 rounded-2xl border border-sphera-border opacity-60">
            <AudioLines className="w-12 h-12 text-sphera-text-muted mx-auto mb-4" />
            <h3 className="text-lg font-medium text-white mb-1">
              {t('resultViews.noAudioDialogue')}
            </h3>
            <p className="text-sm text-sphera-text-muted max-w-md mx-auto">
              {t('resultViews.noAudioDialogueDesc')}
            </p>
          </div>
        ) : (
          normalizedDialogue.map((turn, idx) => {
            const isSpeakerA = turn.speaker === 'A';
            const isCurrentTurn = isCurrentAudio && (
              audioUrl
                ? (duration > 0 ? Math.min(normalizedDialogue.length - 1, Math.floor((currentTime / duration) * normalizedDialogue.length)) === idx : idx === 0)
                : currentTime === idx
            );
            return (
              <div
                key={idx}
                onClick={() => handleJumpToTurn(idx)}
                className={`flex gap-3 sm:gap-4 p-4 rounded-2xl border transition-all cursor-pointer ${
                  isCurrentTurn && isPlaying
                    ? 'bg-purple-500/10 border-purple-500 shadow-[0_0_15px_rgba(168,85,247,0.15)] ring-1 ring-purple-500/30'
                    : isSpeakerA
                      ? 'bg-sphera-surface/80 border-sphera-border hover:border-purple-500/30'
                      : 'bg-sphera-surface-2/80 border-sphera-border hover:border-purple-500/30 ml-3 sm:ml-6'
                }`}
                title="Cliquer pour écouter à partir de cette réplique"
              >
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                    isSpeakerA
                      ? 'bg-purple-500/50 text-purple-400 border border-purple-500/40'
                      : 'bg-purple-500/20 text-purple-400 border border-purple-500/40'
                  }`}
                >
                  {isSpeakerA ? 'A' : 'B'}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-white">
                      {isSpeakerA ? t('resultViews.speakerA') : t('resultViews.speakerB')}
                    </span>
                    <span className="text-[10px] text-sphera-text-muted font-mono">
                      #{idx + 1}
                    </span>
                  </div>
                  <div className="text-sm text-white/90 leading-relaxed">
                    {formatText(cleanSpokenText(turn.text))}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
