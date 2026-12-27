import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  Camera,
  Fire,
  GameController,
  Ghost,
  Heart,
  Lightning,
  QrCode,
  SpeakerHigh as Volume2,
  SpeakerSimpleX as VolumeX,
  Spinner as Loader2,
  Timer,
} from '@phosphor-icons/react';
import { Helmet } from 'react-helmet-async';
import confetti from 'canvas-confetti';
import { useQuizSocket } from '../hooks/useQuizSocket';
import { TimerBar } from '../components/quiz-live/TimerBar';
import { QuestionDisplay } from '../components/quiz-live/QuestionDisplay';
import { Leaderboard } from '../components/quiz-live/Leaderboard';
import { QuizPostGameRecap, type RecapItem } from '../components/quiz-live/QuizPostGameRecap';
import { QRCodeScannerModal, type ScannedLiveTarget } from '../components/quiz-live/QRCodeScannerModal';
import { getQuizSessionByCode, getQuizParticipants } from '../services/spheraApi';
import { useSpheraAuth } from '../contexts/SpheraAuthContext';
import { playSound, preloadSounds, toggleMute, getMuteState } from '../utils/audioManager';

export default function QuizLiveJoin() {
  const { t } = useTranslation('live');
  const navigate = useNavigate();
  const [isMuted, setIsMuted] = useState(getMuteState());

  const toggleSound = () => {
    setIsMuted(toggleMute());
  };

  useEffect(() => {
    preloadSounds();
  }, []);

  const [searchParams] = useSearchParams();
  const { user } = useSpheraAuth();

  const urlCode = searchParams.get('code') || '';
  const [roomCodeInput, setRoomCodeInput] = useState(urlCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
  const [displayName, setDisplayName] = useState(user?.username || user?.first_name || '');
  const hasEditedNameRef = useRef(false);

  useEffect(() => {
    if (!hasEditedNameRef.current && !displayName && user) {
      const preferred = user.username || user.first_name || '';
      if (preferred) setDisplayName(preferred);
    }
  }, [user, displayName]);
  const [roomTitle, setRoomTitle] = useState<string>('');

  const [joinedRoomCode, setJoinedRoomCode] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scannedFromQr, setScannedFromQr] = useState(Boolean(urlCode));
  const pseudoInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [answerTime, setAnswerTime] = useState<number>(0);
  const [countdown, setCountdown] = useState<number | null>(null);

  // Local Sprint 60s progression + personal answers map (used for post-game Error Recap!)
  const [sprintIdx, setSprintIdx] = useState(0);
  const [sprintSelected, setSprintSelected] = useState<number | null>(null);
  const [sprintScore, setSprintScore] = useState(0);
  const [sprintStreak, setSprintStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const myAnswersRef = useRef<Map<number, { selectedIndex: number | null; correct: boolean }>>(new Map());

  const {
    participants,
    setParticipants,
    currentQuestion,
    answerResult,
    questionResults,
    leaderboard,
    status,
    mode,
    myParticipantId,
    myLives,
    isEliminated,
    sprintData,
    sprintAnswerResult,
    finishedQuestions,
    countdownActive,
    reconnect,
    joinRoom,
    submitAnswer,
    submitSprintAnswer,
  } = useQuizSocket(joinedRoomCode);

  const lastJoinedKeyRef = useRef<string | null>(null);
  const lastPlayedResultIdxRef = useRef<number | null>(null);

  const handleJoin = async (overrideCode?: string) => {
    const rawCode = (overrideCode ?? roomCodeInput).trim();
    if (!rawCode || !displayName.trim()) {
      setJoinError(t('join.errorMissingFields'));
      return;
    }

    setJoining(true);
    setJoinError(null);
    try {
      const code = rawCode.toUpperCase();
      const res = await getQuizSessionByCode(code);
      if (res?.data) {
        if (res.data.deliveryMode === 'ASYNC_CHALLENGE') {
          navigate(`/live/challenge/${encodeURIComponent(code)}?name=${encodeURIComponent(displayName.trim())}`);
          return;
        }
        setRoomTitle(res.data.title || '');
        myAnswersRef.current.clear();
        setMaxStreak(0);
        setJoinedRoomCode(code);
      } else {
        setJoinError(t('join.errorNotFound'));
      }
    } catch (err: unknown) {
      setJoinError(err instanceof Error ? err.message : t('join.errorConnection'));
    } finally {
      setJoining(false);
    }
  };

  const handleQrDetected = (target: ScannedLiveTarget) => {
    setIsScannerOpen(false);
    setJoinError(null);
    if (target.type === 'challenge') {
      const qs = displayName.trim() ? `?name=${encodeURIComponent(displayName.trim())}` : '';
      navigate(`/live/challenge/${encodeURIComponent(target.roomCode)}${qs}`);
      return;
    }
    setRoomCodeInput(target.roomCode.slice(0, 6));
    setScannedFromQr(true);
    if (displayName.trim()) {
      void handleJoin(target.roomCode);
    } else {
      setTimeout(() => pseudoInputRef.current?.focus(), 60);
    }
  };

  useEffect(() => {
    if (status !== 'connected') {
      lastJoinedKeyRef.current = null;
      return;
    }
    if (status === 'connected' && joinedRoomCode) {
      const joinKey = `${joinedRoomCode}:${displayName}:${user?.id ?? 'guest'}`;
      if (lastJoinedKeyRef.current === joinKey) return;
      lastJoinedKeyRef.current = joinKey;
      joinRoom(displayName, user?.id, 'participant');
    }
  }, [status, joinedRoomCode, joinRoom, displayName, user?.id]);

  useEffect(() => {
    if (currentQuestion) {
      setSelectedOption(null);
      setAnswerTime(Date.now());
    } else {
      setSelectedOption(null);
      lastPlayedResultIdxRef.current = null;
    }
  }, [currentQuestion]);

  // Reset Sprint local cursor whenever a new sprint starts
  useEffect(() => {
    if (sprintData) {
      setSprintIdx(0);
      setSprintSelected(null);
      setSprintScore(0);
      setSprintStreak(0);
      myAnswersRef.current.clear();
    }
  }, [sprintData]);

  // Handle Sprint instant answer feedback & smooth auto-advance to next question
  useEffect(() => {
    if (!sprintAnswerResult || !sprintData) return;
    setSprintScore(sprintAnswerResult.totalScore);
    setSprintStreak(sprintAnswerResult.streak);
    if (sprintAnswerResult.streak > maxStreak) setMaxStreak(sprintAnswerResult.streak);
    playSound(sprintAnswerResult.correct ? 'success' : 'fail');

    const prevEntry = myAnswersRef.current.get(sprintAnswerResult.questionIndex);
    myAnswersRef.current.set(sprintAnswerResult.questionIndex, {
      selectedIndex: prevEntry?.selectedIndex ?? sprintSelected,
      correct: sprintAnswerResult.correct,
    });

    const tmr = setTimeout(() => {
      setSprintSelected(null);
      setSprintIdx((prev) => prev + 1);
    }, 520);
    return () => clearTimeout(tmr);
  }, [sprintAnswerResult, sprintData, maxStreak, sprintSelected]);

  // Track classic/survival answer correctness & max streak
  useEffect(() => {
    if (!answerResult || !currentQuestion) return;
    if (typeof answerResult.streak === 'number' && answerResult.streak > maxStreak) {
      setMaxStreak(answerResult.streak);
    }
    myAnswersRef.current.set(currentQuestion.questionIndex, {
      selectedIndex: selectedOption,
      correct: answerResult.correct,
    });
  }, [answerResult, currentQuestion, selectedOption, maxStreak]);

  useEffect(() => {
    if (countdownActive) {
      playSound('start');
      setCountdown(3);
      myAnswersRef.current.clear();
      setMaxStreak(0);
    } else {
      setCountdown(null);
    }
  }, [countdownActive]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
    setCountdown(null);
  }, [countdown]);

  // Phases: 'join', 'waiting', 'countdown', 'sprint', 'playing', 'results', 'finished'
  let phase = 'join';
  if (joinedRoomCode) {
    if (countdown !== null) phase = 'countdown';
    else if (sprintData) phase = 'sprint';
    else if (!currentQuestion && !leaderboard.length) phase = 'waiting';
    else if (currentQuestion && !questionResults) phase = 'playing';
    else if (questionResults && currentQuestion) phase = 'results';
    else if (leaderboard.length > 0 && !currentQuestion) phase = 'finished';
  }

  useEffect(() => {
    if (phase !== 'waiting' || !joinedRoomCode) return;
    const interval = setInterval(async () => {
      try {
        const res = await getQuizParticipants(joinedRoomCode);
        if (res?.data?.participants && Array.isArray(res.data.participants)) {
          setParticipants(res.data.participants);
        }
      } catch {
        // silent
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [phase, joinedRoomCode, setParticipants]);

  useEffect(() => {
    if (phase !== 'results' || !currentQuestion) return;
    if (selectedOption !== null && !answerResult) return;
    if (lastPlayedResultIdxRef.current === currentQuestion.questionIndex) return;
    lastPlayedResultIdxRef.current = currentQuestion.questionIndex;
    playSound(answerResult?.correct ? 'success' : 'fail');
  }, [phase, currentQuestion, selectedOption, answerResult]);

  useEffect(() => {
    if (phase === 'finished') {
      playSound('podium');
      confetti({
        particleCount: 150,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#22C55E', '#EAB308', '#FFFFFF'],
      });
    }
  }, [phase]);

  const handleAnswer = (index: number) => {
    if (selectedOption !== null || !currentQuestion) return;
    setSelectedOption(index);
    const timeToAnswer = (Date.now() - answerTime) / 1000;
    submitAnswer(currentQuestion.questionIndex, index, timeToAnswer);
  };

  const handleSprintAnswer = (index: number) => {
    if (sprintSelected !== null || !sprintData) return;
    const q = sprintData.questions[sprintIdx];
    if (!q) return;
    setSprintSelected(index);
    myAnswersRef.current.set(q.questionIndex, { selectedIndex: index, correct: false });
    submitSprintAnswer(q.questionIndex, index);
  };

  // Build post-game personal error recap items
  const recapItems: RecapItem[] = finishedQuestions
    .filter((fq) => mode !== 'SPRINT_60S' || myAnswersRef.current.has(fq.questionIndex))
    .map((fq) => {
      const mine = myAnswersRef.current.get(fq.questionIndex);
      return {
        questionIndex: fq.questionIndex,
        question: fq.question,
        options: fq.options,
        selectedIndex: mine?.selectedIndex ?? null,
        correctIndex: fq.correctIndex,
        correct: Boolean(mine?.correct),
        explanation: fq.explanation,
        topicTag: fq.topicTag,
      };
    });

  const activeSprintQuestion = sprintData?.questions?.[sprintIdx] ?? null;

  return (
    <div className="flex flex-col min-h-screen h-auto overflow-y-auto bg-sphera-bg relative font-live">
      <div
        className="absolute inset-0 z-0 pointer-events-none opacity-30"
        style={{
          backgroundImage: `radial-gradient(circle at center, rgba(34, 197, 94, 0.15) 0%, transparent 70%), linear-gradient(rgba(34, 197, 94, 0.25) 1px, transparent 1px), linear-gradient(90deg, rgba(34, 197, 94, 0.25) 1px, transparent 1px)`,
          backgroundSize: '100% 100%, 40px 40px, 40px 40px',
        }}
      />

      <Helmet>
        <title>{t('join.pageTitle')}</title>
      </Helmet>

      {(phase === 'join' || phase === 'waiting') && (
        <Link
          to="/live"
          className="absolute top-5 left-5 z-50 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-sphera-surface-2/90 backdrop-blur border border-sphera-border text-sphera-text-muted hover:text-white hover:border-sphera-green/50 transition-all text-xs font-semibold shadow-lg group"
        >
          <ArrowLeft className="w-4 h-4 text-sphera-green group-hover:-translate-x-0.5 transition-transform" />
          <span>Sphera Live</span>
        </Link>
      )}

      {/* Top-Right Status Pills (Survival Lives + Mute) */}
      <div className="absolute top-5 right-5 z-50 flex items-center gap-2">
        {mode === 'SURVIVAL' && joinedRoomCode && phase !== 'join' && (
          <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sphera-surface-2 border border-sphera-border text-xs font-bold">
            {isEliminated ? (
              <>
                <Ghost className="w-4 h-4 text-zinc-300" weight="duotone" />
                <span className="text-zinc-300">Mode Fantôme</span>
              </>
            ) : (
              <>
                {Array.from({ length: Math.max(0, myLives ?? 3) }).map((_, idx) => (
                  <Heart key={idx} className="w-4 h-4 text-red-500" weight="fill" />
                ))}
              </>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={toggleSound}
          className="p-2.5 rounded-xl bg-sphera-surface-2 border border-sphera-border text-white hover:bg-sphera-surface transition-colors shadow-lg cursor-pointer"
          title={isMuted ? t('join.soundUnmute') : t('join.soundMute')}
        >
          {isMuted ? <VolumeX className="w-5 h-5 text-red-500" /> : <Volume2 className="w-5 h-5 text-sphera-green" />}
        </button>
      </div>

      <main className="flex-1 w-full max-w-5xl mx-auto py-16 sm:py-10 px-4 flex flex-col justify-center min-h-screen relative z-10">
        {joinedRoomCode && status === 'disconnected' && (
          <div className="mb-6 mx-auto w-full max-w-md rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-amber-200">
            <span>Connexion au salon interrompue.</span>
            <button
              type="button"
              onClick={reconnect}
              className="shrink-0 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 px-3 py-1.5 font-semibold text-white cursor-pointer"
            >
              Reconnecter
            </button>
          </div>
        )}

        {/* ─── Gaming / Arcade Join Stage (No generic gray SaaS box!) ─── */}
        {phase === 'join' && (
          <div className="w-full max-w-lg mx-auto flex flex-col items-center text-center space-y-7 animate-fade-in-up">
            {/* Arcade Emblem & Title */}
            <div className="space-y-2.5">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-sphera-green/15 border-2 border-sphera-green/50 flex items-center justify-center shadow-[0_0_32px_rgba(34,197,94,0.32)]">
                <GameController className="w-7 h-7 text-sphera-green" weight="fill" />
              </div>
              <h1 className="font-display text-3xl sm:text-5xl font-black text-white tracking-tight uppercase">
                Sphera <span className="text-sphera-green">Arena</span>
              </h1>
              <p className="text-xs sm:text-sm text-sphera-text-muted max-w-sm mx-auto">
                Entre le code à 6 caractères ou scanne le <strong className="text-white">QR code</strong> projeté par l&apos;hôte pour entrer dans la partie.
              </p>
              {scannedFromQr && roomCodeInput && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sphera-green/12 border border-sphera-green/35 text-[11px] font-bold text-sphera-green">
                  <QrCode className="w-3.5 h-3.5" weight="bold" />
                  <span>Salon pré-rempli via lien / QR code</span>
                </div>
              )}
            </div>

            {/* 6 Individual Neon Arcade Code Slots */}
            <div className="w-full space-y-5">
              <div className="space-y-2">
                <label
                  htmlFor="arcade-room-code"
                  className="block text-[11px] font-extrabold uppercase tracking-[0.2em] text-sphera-green"
                >
                  Code du salon
                </label>
                <div className="relative">
                  <input
                    id="arcade-room-code"
                    type="text"
                    value={roomCodeInput}
                    onChange={(e) =>
                      setRoomCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleJoin();
                    }}
                    maxLength={6}
                    autoComplete="off"
                    spellCheck={false}
                    aria-label={t('join.sessionCodeLabel')}
                    className="peer absolute inset-0 w-full h-full opacity-0 cursor-text z-10"
                  />
                  <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
                    {Array.from({ length: 6 }).map((_, idx) => {
                      const char = roomCodeInput[idx] || '';
                      const isCurrent = idx === roomCodeInput.length;
                      return (
                        <div
                          key={idx}
                          className={`h-14 sm:h-16 rounded-2xl border-2 flex items-center justify-center font-mono text-2xl sm:text-3xl font-black transition-all ${
                            char
                              ? 'bg-sphera-green/12 border-sphera-green text-sphera-green shadow-[0_0_18px_rgba(34,197,94,0.22)]'
                              : isCurrent
                                ? 'bg-sphera-surface-2 border-sphera-green/70 text-white/30 peer-focus:ring-2 peer-focus:ring-sphera-green/40'
                                : 'bg-sphera-surface/80 border-sphera-border/80 text-white/20'
                          }`}
                        >
                          {char || '•'}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Arcade Player Tag Input */}
              <div className="space-y-2">
                <label
                  htmlFor="arcade-pseudo"
                  className="block text-[11px] font-extrabold uppercase tracking-[0.2em] text-sphera-text-muted"
                >
                  Ton pseudo joueur
                </label>
                <input
                  ref={pseudoInputRef}
                  id="arcade-pseudo"
                  type="text"
                  value={displayName}
                  onChange={(e) => {
                    hasEditedNameRef.current = true;
                    setDisplayName(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleJoin();
                  }}
                  placeholder="EX : MAX_L2"
                  maxLength={24}
                  className="w-full text-center font-display text-lg sm:text-xl font-bold tracking-wide bg-sphera-surface/90 border-2 border-sphera-border focus:border-sphera-green rounded-2xl px-4 py-3.5 text-white placeholder:text-sphera-text-muted/40 focus:outline-none focus:shadow-[0_0_20px_rgba(34,197,94,0.18)] transition-all"
                />
              </div>

              {joinError && (
                <div className="p-3 bg-red-500/15 border border-red-500/40 rounded-xl text-red-300 text-xs sm:text-sm font-semibold">
                  {joinError}
                </div>
              )}

              {/* Tactile 3D-press Arcade Start CTA */}
              <button
                type="button"
                onClick={() => void handleJoin()}
                disabled={joining || roomCodeInput.length < 4 || !displayName.trim()}
                className="w-full py-4 px-6 rounded-2xl bg-sphera-green hover:brightness-110 text-black font-display font-black text-base sm:text-lg uppercase tracking-wider border-b-4 border-emerald-700 active:border-b-0 active:translate-y-1 transition-all shadow-[0_0_32px_rgba(34,197,94,0.35)] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
              >
                {joining ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    <Lightning className="w-5 h-5" weight="fill" />
                    <span>Entrer dans l&apos;arène</span>
                  </>
                )}
              </button>

              {/* Interactive Camera QR Scanner CTA */}
              <button
                type="button"
                onClick={() => setIsScannerOpen(true)}
                className="w-full py-3 px-5 rounded-2xl bg-sphera-surface/90 hover:bg-sphera-surface-2 border border-sphera-border hover:border-sphera-green/60 text-white font-display font-bold text-xs sm:text-sm uppercase tracking-wider transition-all flex items-center justify-center gap-2.5 cursor-pointer"
              >
                <QrCode className="w-5 h-5 text-sphera-green" weight="bold" />
                <span>Scanner le QR code avec la caméra</span>
                <Camera className="w-4 h-4 text-sphera-text-muted" />
              </button>
            </div>
          </div>
        )}

        {phase === 'countdown' && (
          <div className="flex items-center justify-center w-full">
            <span className="text-[180px] sm:text-[220px] font-bold tabular-nums animate-pulse drop-shadow-[0_0_30px_rgba(34,197,94,0.8)] text-sphera-green">
              {countdown}
            </span>
          </div>
        )}

        {/* ─── Arcade Waiting Room ─── */}
        {phase === 'waiting' && (
          <div className="w-full max-w-2xl mx-auto text-center flex flex-col items-center gap-6">
            <div className="space-y-1.5">
              {roomTitle && (
                <h1 className="font-display text-2xl sm:text-3xl font-black text-white">{roomTitle}</h1>
              )}
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-sphera-green/12 border border-sphera-green/40 font-mono text-lg sm:text-xl font-black tracking-[0.25em] text-sphera-green">
                {joinedRoomCode}
              </div>
            </div>

            <div className="w-full space-y-3">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-sphera-text-muted px-1">
                <span>Joueurs dans l&apos;arène</span>
                <span className="text-sphera-green">{participants.length} prêt{participants.length > 1 ? 's' : ''}</span>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {participants.map((p, i) => (
                  <div
                    key={p.id ?? i}
                    className="inline-flex items-center gap-2 px-3.5 py-2 bg-sphera-surface-2/90 border border-sphera-border/80 rounded-xl"
                  >
                    <span className="w-2 h-2 rounded-full bg-sphera-green animate-pulse shrink-0" />
                    <span className="text-white font-bold text-sm">{p.displayName}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-sphera-surface-2/80 border border-sphera-green/35 text-xs font-extrabold uppercase tracking-widest text-sphera-green">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{t('join.waitingRoom')}</span>
            </div>
          </div>
        )}

        {/* ─── 60 Seconds of Fame Player Sprint ─── */}
        {phase === 'sprint' && sprintData && (
          <div className="w-full max-w-4xl mx-auto flex flex-col items-center gap-5">
            <div className="w-full flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 text-xs font-bold">
                <Timer className="w-4 h-4" weight="fill" />
                <span>60 Seconds of Fame</span>
              </div>
              <div className="flex items-center gap-2">
                {sprintStreak >= 2 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-500/15 border border-orange-500/35 text-orange-400 text-xs font-bold">
                    <Fire className="w-3.5 h-3.5" weight="fill" />
                    {sprintStreak}
                  </span>
                )}
                <span className="px-3 py-1 rounded-full bg-sphera-surface-2 border border-sphera-green/40 text-sphera-green text-sm font-bold">
                  {sprintScore} pts
                </span>
              </div>
            </div>

            <div className="w-full">
              <TimerBar key={sprintData.startedAt} duration={sprintData.durationSec} />
            </div>

            {activeSprintQuestion ? (
              <QuestionDisplay
                question={activeSprintQuestion.question}
                options={activeSprintQuestion.options}
                questionIndex={activeSprintQuestion.questionIndex}
                totalQuestions={sprintData.totalQuestions}
                selectedAnswer={sprintSelected}
                correctIndex={
                  sprintAnswerResult && sprintAnswerResult.questionIndex === activeSprintQuestion.questionIndex
                    ? sprintAnswerResult.correctIndex
                    : null
                }
                points={activeSprintQuestion.points}
                topicTag={activeSprintQuestion.topicTag}
                onAnswer={handleSprintAnswer}
              />
            ) : (
              <div className="text-center py-12 px-6 rounded-2xl bg-sphera-surface-2 border border-sphera-green/40 space-y-2">
                <p className="text-2xl font-bold text-sphera-green">Sprint terminé !</p>
                <p className="text-sm text-sphera-text-muted">
                  Tu as répondu à toutes les questions ({sprintScore} pts) — en attente de la fin du chrono…
                </p>
              </div>
            )}
          </div>
        )}

        {/* ─── Classic / Survival Active Question ─── */}
        {phase === 'playing' && currentQuestion && (
          <div className="w-full flex flex-col items-center gap-5">
            {mode === 'SURVIVAL' && isEliminated && (
              <div className="px-4 py-2 rounded-full bg-zinc-800/90 border border-zinc-600 text-xs text-zinc-200 inline-flex items-center gap-2">
                <Ghost className="w-4 h-4 text-zinc-300" weight="duotone" />
                <span>Mode Fantôme — tu es éliminé(e), mais continue à répondre pour réviser !</span>
              </div>
            )}
            <div className="w-full max-w-4xl">
              <TimerBar key={currentQuestion.questionIndex} duration={currentQuestion.timeLimit} />
            </div>
            <QuestionDisplay
              question={currentQuestion.question}
              options={currentQuestion.options}
              questionIndex={currentQuestion.questionIndex}
              totalQuestions={currentQuestion.totalQuestions}
              selectedAnswer={selectedOption}
              correctIndex={null}
              points={currentQuestion.points}
              topicTag={currentQuestion.topicTag}
              onAnswer={handleAnswer}
            />
          </div>
        )}

        {/* ─── Classic / Survival Results Screen ─── */}
        {phase === 'results' && currentQuestion && questionResults && (
          <div className="w-full flex flex-col items-center gap-6">
            <div className="text-center space-y-1.5">
              {answerResult ? (
                answerResult.correct ? (
                  <>
                    <h2 className="text-3xl sm:text-4xl font-bold text-sphera-green animate-bounce">
                      {answerResult.isGhost
                        ? 'Bonne réponse ! (Fantôme)'
                        : t('join.pointsEarned', { points: answerResult.pointsEarned })}
                    </h2>
                    {typeof answerResult.streak === 'number' && answerResult.streak >= 2 && !answerResult.isGhost && (
                      <p className="inline-flex items-center gap-1 text-sm font-bold text-orange-400">
                        <Fire className="w-4 h-4" weight="fill" />
                        Série de {answerResult.streak} !
                      </p>
                    )}
                  </>
                ) : (
                  <h2 className="text-2xl sm:text-3xl font-bold text-red-500">
                    {answerResult.timedOut ? t('join.timeExpired') : t('join.wrongAnswer')}
                    {mode === 'SURVIVAL' && typeof answerResult.lives === 'number' && (
                      <span className="block text-xs text-red-300 mt-1">
                        {answerResult.lives > 0
                          ? `Il te reste ${answerResult.lives} vie${answerResult.lives > 1 ? 's' : ''} ❤️`
                          : 'Plus de vies — passage en Mode Fantôme 👻'}
                      </span>
                    )}
                  </h2>
                )
              ) : (
                <h2 className="text-2xl sm:text-3xl font-bold text-sphera-text-muted">{t('join.timeExpired')}</h2>
              )}
            </div>

            <QuestionDisplay
              question={currentQuestion.question}
              options={currentQuestion.options}
              questionIndex={currentQuestion.questionIndex}
              totalQuestions={currentQuestion.totalQuestions}
              selectedAnswer={selectedOption}
              correctIndex={questionResults.correctIndex}
              points={currentQuestion.points}
              topicTag={questionResults.topicTag ?? currentQuestion.topicTag}
              explanation={questionResults.explanation}
              distribution={questionResults.distribution}
            />

            <div className="w-full max-w-4xl mt-4">
              <Leaderboard
                entries={leaderboard}
                highlightUserId={user?.id}
                highlightParticipantId={myParticipantId}
                mode={mode}
              />
            </div>
          </div>
        )}

        {/* ─── Final Podium + Post-Game Error Recap ─── */}
        {phase === 'finished' && (
          <div className="w-full flex flex-col items-center gap-8">
            <div className="text-center">
              <h2 className="text-3xl sm:text-4xl font-live font-bold text-white mb-2">
                {t('join.quizFinishedTitle')}
              </h2>
            </div>

            <Leaderboard
              entries={leaderboard}
              highlightUserId={user?.id}
              highlightParticipantId={myParticipantId}
              mode={mode}
            />

            {joinedRoomCode && (
              <QuizPostGameRecap
                roomCode={joinedRoomCode}
                quizTitle={roomTitle}
                items={recapItems}
                isAuthenticated={Boolean(user)}
                maxStreak={maxStreak}
              />
            )}
          </div>
        )}
      </main>

      <QRCodeScannerModal
        open={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onDetected={handleQrDetected}
      />
    </div>
  );
}
