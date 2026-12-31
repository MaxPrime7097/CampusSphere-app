import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  ArrowSquareOut,
  CheckCircle,
  Eye,
  FastForward,
  Fire,
  Lightning as Zap,
  Monitor,
  MusicNotes,
  SlidersHorizontal,
  SpeakerHigh as Volume2,
  SpeakerSimpleX as VolumeX,
  Square,
  Timer,
  Users,
} from '@phosphor-icons/react';
import { motion } from 'motion/react';
import { Helmet } from 'react-helmet-async';
import { parseSlugId } from '@cs/types';
import { QuizSetupForm } from '../components/quiz-live/QuizSetupForm';
import { useQuizSocket } from '../hooks/useQuizSocket';
import { TimerBar } from '../components/quiz-live/TimerBar';
import { QuestionDisplay } from '../components/quiz-live/QuestionDisplay';
import { Leaderboard } from '../components/quiz-live/Leaderboard';
import { LobbyInviteCard } from '../components/quiz-live/QRCodeSVG';
import { LobbyReactionsLayer } from '../components/quiz-live/LobbyReactionsLayer';
import { MathText } from '../components/quiz-live/MathText';
import { useSpheraAuth } from '../contexts/SpheraAuthContext';
import {
  cycleAudioMode,
  getAudioMode,
  getMusicPlaybackState,
  playCountdownStep,
  playReactionPopSound,
  playSound,
  preloadMusic,
  preloadSounds,
  setMusicTrack,
  stopMusic,
  subscribeMusicPlaybackState,
  type AudioMode,
  type MusicPlaybackState,
} from '../utils/audioManager';
import {
  getQuizSessionByCode,
  getQuizSessionHostDetails,
  resetQuizSession,
  type QuizLiveConfig,
  type QuizLiveDeliveryMode,
  type QuizLiveMode,
  type QuizLiveQuestionInput,
} from '../services/spheraApi';
import { QuizQuestionsDrawer } from '../components/quiz-live/QuizQuestionsDrawer';
import { ConfirmationModal } from '../components/app/ConfirmationModal';

interface HostSessionState {
  roomCode: string;
  title: string;
  questions: QuizLiveQuestionInput[];
  mode: QuizLiveMode;
  deliveryMode: QuizLiveDeliveryMode;
  expiresAt?: string | null;
  config?: QuizLiveConfig;
}

export default function QuizLiveHost() {
  const { t } = useTranslation('live');
  const [audioMode, setAudioModeState] = useState<AudioMode>(getAudioMode());
  const [musicState, setMusicState] = useState<MusicPlaybackState>(getMusicPlaybackState());

  useEffect(() => {
    preloadSounds();
    preloadMusic();
    const unsub = subscribeMusicPlaybackState(setMusicState);
    return () => {
      unsub();
      stopMusic();
    };
  }, []);

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useSpheraAuth();
  const [session, setSession] = useState<HostSessionState | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [autoAdvanceTimer, setAutoAdvanceTimer] = useState<number | null>(5);
  const [hostViewMode, setHostViewMode] = useState<'projector' | 'animator'>('projector');
  const codeParam = searchParams.get('code');
  const resetParam = searchParams.get('reset');
  const sourceSessionParam = searchParams.get('sessionId');
  const sourceSubjectParam = searchParams.get('subjectId');

  const [isFetchingSession, setIsFetchingSession] = useState(Boolean(codeParam));
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isStopConfirmOpen, setIsStopConfirmOpen] = useState(false);
  const loadedCodeRef = useRef<string | null>(null);

  const {
    participants,
    setParticipants,
    currentQuestion,
    questionResults,
    answerProgress,
    leaderboard,
    status,
    mode: socketMode,
    sprintData,
    raceLeaderboard,
    sprintRemainingSec,
    lobbyReactions,
    countdownActive,
    reconnect,
    startCountdown,
    startQuiz,
    stopQuiz,
    revealNow,
    nextQuestion,
    joinRoom,
  } = useQuizSocket(session && session.deliveryMode !== 'ASYNC_CHALLENGE' ? session.roomCode : null);

  const activeMode: QuizLiveMode = session?.mode ?? socketMode ?? 'CLASSIC';

  // Load session once per codeParam (fixes double-fetch flash when clearing ?reset=1)
  useEffect(() => {
    if (!codeParam) {
      loadedCodeRef.current = null;
      return;
    }
    const normalizedCode = codeParam.toUpperCase().trim();
    if (loadedCodeRef.current === normalizedCode && resetParam !== '1') {
      return;
    }
    loadedCodeRef.current = normalizedCode;
    setIsFetchingSession(true);

    const prepareSession = async () => {
      if (resetParam === '1') {
        try {
          await resetQuizSession(normalizedCode);
          const nextParams = new URLSearchParams(searchParams);
          nextParams.delete('reset');
          setSearchParams(nextParams, { replace: true });
        } catch (e) {
          console.error('Failed to reset session:', e);
        }
      }

      try {
        const res = await getQuizSessionHostDetails(normalizedCode);
        if (res?.data) {
          setSession({
            roomCode: normalizedCode,
            title: res.data.title,
            questions: res.data.questions || [],
            mode: res.data.mode ?? 'CLASSIC',
            deliveryMode: res.data.deliveryMode ?? 'LIVE',
            expiresAt: res.data.expiresAt ?? null,
            config: res.data.config ?? {},
          });
          if (Array.isArray(res.data.participants)) {
            setParticipants(res.data.participants);
          }
        }
      } catch {
        try {
          const res2 = await getQuizSessionByCode(normalizedCode);
          if (res2?.data) {
            setSession({
              roomCode: normalizedCode,
              title: res2.data.title,
              questions: [],
              mode: res2.data.mode ?? 'CLASSIC',
              deliveryMode: res2.data.deliveryMode ?? 'LIVE',
              expiresAt: res2.data.expiresAt ?? null,
              config: res2.data.config ?? {},
            });
          }
        } catch (e2) {
          console.error('Impossible de charger la session:', e2);
          navigate('/live');
        }
      } finally {
        setIsFetchingSession(false);
      }
    };

    void prepareSession();
  }, [codeParam, resetParam, navigate, setParticipants, searchParams, setSearchParams]);

  const prevParticipantsCount = useRef(0);
  const lastJoinedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (participants.length > prevParticipantsCount.current) {
      playSound('join');
    }
    prevParticipantsCount.current = participants.length;
  }, [participants.length]);

  useEffect(() => {
    if (status !== 'connected') {
      lastJoinedKeyRef.current = null;
      return;
    }
    if (status === 'connected' && session?.roomCode && session.deliveryMode !== 'ASYNC_CHALLENGE') {
      const joinKey = `${session.roomCode}:${user?.id ?? 'host'}`;
      if (lastJoinedKeyRef.current === joinKey) return;
      lastJoinedKeyRef.current = joinKey;
      joinRoom(user?.username || user?.first_name || 'Hôte', user?.id, 'host');
    }
  }, [status, session?.roomCode, session?.deliveryMode, joinRoom, user?.id, user?.first_name, user?.username]);

  const handleSessionCreated = (newSession: {
    roomCode: string;
    title: string;
    questions: QuizLiveQuestionInput[];
    mode?: QuizLiveMode;
    deliveryMode?: QuizLiveDeliveryMode;
    expiresAt?: string | null;
    config?: QuizLiveConfig;
  }) => {
    const normalized: HostSessionState = {
      roomCode: newSession.roomCode,
      title: newSession.title,
      questions: newSession.questions || [],
      mode: newSession.mode ?? 'CLASSIC',
      deliveryMode: newSession.deliveryMode ?? 'LIVE',
      expiresAt: newSession.expiresAt ?? null,
      config: newSession.config ?? {},
    };
    loadedCodeRef.current = normalized.roomCode;
    setSession(normalized);
  };

  useEffect(() => {
    if (countdownActive) {
      setCountdown(3);
    } else {
      setCountdown(null);
    }
  }, [countdownActive]);

  useEffect(() => {
    if (countdown === null) return;
    playCountdownStep(countdown);
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
    const goTimer = setTimeout(() => {
      startQuiz();
      setCountdown(null);
    }, 550);
    return () => clearTimeout(goTimer);
  }, [countdown, startQuiz]);

  const handleCycleAudio = () => {
    setAudioModeState(cycleAudioMode());
  };

  // Phases: 'setup', 'async_dashboard', 'waiting', 'countdown', 'sprint', 'playing', 'results', 'finished'
  let phase = 'setup';
  if (session) {
    if (session.deliveryMode === 'ASYNC_CHALLENGE') phase = 'async_dashboard';
    else if (countdown !== null) phase = 'countdown';
    else if (sprintData) phase = 'sprint';
    else if (!currentQuestion && !leaderboard.length) phase = 'waiting';
    else if (currentQuestion && !questionResults) phase = 'playing';
    else if (questionResults && currentQuestion) phase = 'results';
    else if (leaderboard.length > 0 && !currentQuestion) phase = 'finished';
  }

  // Smooth Chill Lo-Fi background music crossfade by Host phase
  useEffect(() => {
    if (phase === 'waiting' || phase === 'async_dashboard') {
      setMusicTrack('lobby');
    } else if (phase === 'playing' || phase === 'results') {
      setMusicTrack('question');
    } else if (phase === 'sprint') {
      setMusicTrack('sprint');
    } else if (phase === 'finished') {
      setMusicTrack('podium');
    } else {
      setMusicTrack(null);
    }
  }, [phase]);

  // Subtle bubble pop when a student sends a floating emoji reaction in the lobby
  const lastReactionIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (phase !== 'waiting' || lobbyReactions.length === 0) return;
    const latest = lobbyReactions[lobbyReactions.length - 1];
    if (latest && latest.id !== lastReactionIdRef.current) {
      lastReactionIdRef.current = latest.id;
      playReactionPopSound();
    }
  }, [phase, lobbyReactions]);

  // Lobby / Async Challenge safety polling
  useEffect(() => {
    if ((phase !== 'waiting' && phase !== 'async_dashboard') || !session?.roomCode) return;
    const pollMs = phase === 'async_dashboard' ? 5000 : 2500;
    const pollInterval = setInterval(async () => {
      try {
        const res = await getQuizSessionHostDetails(session.roomCode);
        if (res?.data && Array.isArray(res.data.participants)) {
          setParticipants(res.data.participants);
        }
      } catch {
        // silent
      }
    }, pollMs);
    return () => clearInterval(pollInterval);
  }, [phase, session?.roomCode, setParticipants]);

  useEffect(() => {
    if (phase === 'results' && autoAdvanceTimer !== null) {
      const timer = setTimeout(() => {
        nextQuestion();
      }, autoAdvanceTimer * 1000);
      return () => clearTimeout(timer);
    }
  }, [phase, autoAdvanceTimer, nextQuestion]);

  // Look up full host question details (correctIndex, explanation, next question preview) for Animator View
  const currentHostQuestion =
    currentQuestion && session?.questions?.[currentQuestion.questionIndex]
      ? session.questions[currentQuestion.questionIndex]
      : null;
  const nextHostQuestion =
    currentQuestion && session?.questions?.[currentQuestion.questionIndex + 1]
      ? session.questions[currentQuestion.questionIndex + 1]
      : null;

  const modeBadge =
    activeMode === 'SPRINT_60S'
      ? { label: '60 Seconds of Fame', icon: Timer, cls: 'bg-cyan-500/15 border-cyan-400/40 text-cyan-300' }
      : activeMode === 'SURVIVAL'
        ? { label: 'Mode Survie (3 vies)', icon: Fire, cls: 'bg-orange-500/15 border-orange-400/40 text-orange-300' }
        : { label: 'Clash Classique', icon: Zap, cls: 'bg-sphera-green/15 border-sphera-green/40 text-sphera-green' };

  if (isFetchingSession) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-sphera-bg font-live relative overflow-hidden">
        <div className="relative z-10 flex flex-col items-center animate-pulse">
          <div className="w-20 h-20 bg-sphera-green/20 rounded-3xl flex items-center justify-center mb-6 border-2 border-sphera-green/50 rotate-12">
            <Zap className="w-10 h-10 text-sphera-green -rotate-12" />
          </div>
          <h1 className="font-display text-3xl font-bold text-white tracking-widest uppercase">
            {t('host.connecting')}
          </h1>
        </div>
      </div>
    );
  }

  const ModeIcon = modeBadge.icon;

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
        <title>{t('host.pageTitle')}</title>
      </Helmet>

      {/* Top-Left Back Button */}
      {(phase === 'setup' || phase === 'waiting' || phase === 'async_dashboard') && (
        <Link
          to="/live"
          className="absolute top-5 left-5 z-50 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-sphera-surface-2/90 backdrop-blur border border-sphera-border text-sphera-text-muted hover:text-white hover:border-sphera-green/50 transition-all text-xs font-semibold shadow-lg group"
        >
          <ArrowLeft className="w-4 h-4 text-sphera-green group-hover:-translate-x-0.5 transition-transform" />
          <span>Sphera Live</span>
        </Link>
      )}

      {/* Top-Right Controls: Projector/Animator Toggle + Sound + Stop */}
      <div className="absolute top-5 right-5 z-50 flex items-center gap-2">
        {(phase === 'playing' || phase === 'results' || phase === 'waiting') && (
          <div className="inline-flex items-center bg-sphera-surface-2/95 border border-sphera-border rounded-xl p-1 shadow-lg">
            <button
              type="button"
              onClick={() => setHostViewMode('projector')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                hostViewMode === 'projector'
                  ? 'bg-sphera-green text-black'
                  : 'text-sphera-text-muted hover:text-white'
              }`}
              title="Vue Projecteur (zéro spoiler en amphi)"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Projecteur</span>
            </button>
            <button
              type="button"
              onClick={() => setHostViewMode('animator')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                hostViewMode === 'animator'
                  ? 'bg-sphera-green text-black'
                  : 'text-sphera-text-muted hover:text-white'
              }`}
              title="Vue Animateur (réponse et aperçu en avance)"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Animateur</span>
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={handleCycleAudio}
          className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-sphera-surface-2 border text-white hover:bg-sphera-surface transition-colors shadow-lg cursor-pointer text-xs font-semibold ${
            audioMode === 'all' && musicState === 'blocked'
              ? 'border-amber-400/70 animate-pulse'
              : 'border-sphera-border'
          }`}
          title={
            audioMode === 'all' && musicState === 'blocked'
              ? 'Clique pour lancer la musique Chill Lo-Fi'
              : audioMode === 'all'
                ? 'Musique Lo-Fi + Effets sonores (cliquer pour SFX seuls)'
                : audioMode === 'sfx_only'
                  ? 'Effets sonores seuls (cliquer pour couper le son)'
                  : 'Son coupé (cliquer pour activer Lo-Fi + SFX)'
          }
        >
          {audioMode === 'all' ? (
            <>
              <MusicNotes
                className={`w-4 h-4 ${musicState === 'blocked' ? 'text-amber-300' : 'text-sphera-green'}`}
                weight="fill"
              />
              <span className={`hidden sm:inline ${musicState === 'blocked' ? 'text-amber-300' : 'text-sphera-green'}`}>
                {musicState === 'blocked' ? 'Lancer Lo-Fi' : 'Lo-Fi'}
              </span>
            </>
          ) : audioMode === 'sfx_only' ? (
            <>
              <Volume2 className="w-4 h-4 text-cyan-400" weight="fill" />
              <span className="hidden sm:inline text-cyan-300">SFX</span>
            </>
          ) : (
            <>
              <VolumeX className="w-4 h-4 text-red-400" />
              <span className="hidden sm:inline text-red-400">Muet</span>
            </>
          )}
        </button>

        {(phase === 'countdown' || phase === 'playing' || phase === 'sprint' || phase === 'results' || phase === 'finished') && (
          <button
            type="button"
            onClick={() => setIsStopConfirmOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-400 hover:text-red-300 transition-all text-xs font-semibold shadow-lg cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-red-400" />
            <span className="hidden sm:inline">{t('host.stopQuiz')}</span>
          </button>
        )}
      </div>

      <main className="flex-1 w-full max-w-5xl mx-auto py-16 sm:py-12 px-4 sm:px-6 flex flex-col justify-center min-h-screen relative z-10">
        {session && session.deliveryMode !== 'ASYNC_CHALLENGE' && status === 'disconnected' && (
          <div className="mb-6 mx-auto w-full max-w-xl rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-amber-200">
            <span>Connexion temps réel interrompue.</span>
            <button
              type="button"
              onClick={reconnect}
              className="shrink-0 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 px-3 py-1.5 font-semibold text-white cursor-pointer"
            >
              Reconnecter
            </button>
          </div>
        )}

        {phase === 'setup' && (
          <QuizSetupForm
            onSessionCreated={handleSessionCreated}
            initialSessionId={sourceSessionParam ? parseSlugId(sourceSessionParam) : null}
            initialSubjectId={sourceSubjectParam ? parseSlugId(sourceSubjectParam) : null}
          />
        )}

        {phase === 'countdown' && countdown !== null && (
          <div className="flex items-center justify-center w-full">
            <motion.div
              key={countdown}
              initial={{ scale: 0.45, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 300, damping: 18 }}
              className="flex flex-col items-center"
            >
              <span className="text-[160px] sm:text-[220px] font-display font-black tabular-nums leading-none drop-shadow-[0_0_35px_rgba(34,197,94,0.75)] text-sphera-green">
                {countdown > 0 ? countdown : 'GO!'}
              </span>
            </motion.div>
          </div>
        )}

        {/* ─── Async Challenge 48 h Host Dashboard ─── */}
        {phase === 'async_dashboard' && session && (
          <div className="w-full max-w-3xl mx-auto flex flex-col items-center text-center">
            <div className="flex flex-wrap items-center justify-center gap-2 mb-3">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${modeBadge.cls}`}>
                <ModeIcon className="w-3.5 h-3.5" weight="fill" />
                <span>{modeBadge.label}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#25D366]/15 border border-[#25D366]/40 text-[#25D366] text-xs font-bold">
                Défi Asynchrone actif
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-display font-bold text-white mb-5">{session.title}</h1>

            <LobbyInviteCard
              roomCode={session.roomCode}
              title={session.title}
              deliveryMode="ASYNC_CHALLENGE"
              mode={session.mode}
            />

            <div className="flex flex-wrap items-center justify-center gap-3 mb-7">
              <Link
                to={`/live/challenge/${session.roomCode}`}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sphera-green text-black font-bold text-sm hover:brightness-110 transition"
              >
                <span>Relever le défi moi-même</span>
                <ArrowSquareOut className="w-4 h-4" weight="bold" />
              </Link>
              <button
                type="button"
                onClick={() => setIsDrawerOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sphera-surface-2 border border-sphera-border hover:border-sphera-green/50 text-xs font-semibold text-white cursor-pointer"
              >
                <Eye className="w-4 h-4 text-sphera-green" />
                <span>Questions ({session.questions.length})</span>
              </button>
            </div>

            <div className="w-full">
              <Leaderboard entries={participants} mode={session.mode} />
            </div>
          </div>
        )}

        {/* ─── Live Waiting Lobby (with QR Code + WhatsApp) ─── */}
        {phase === 'waiting' && session && (
          <div className="w-full max-w-3xl mx-auto text-center flex flex-col items-center">
            <div className="flex flex-wrap items-center justify-center gap-2 mb-3">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${modeBadge.cls}`}>
                <ModeIcon className="w-3.5 h-3.5" weight="fill" />
                <span>{modeBadge.label}</span>
              </span>
            </div>

            {session.title && (
              <h1 className="text-2xl sm:text-3xl font-display font-bold text-white mb-5">{session.title}</h1>
            )}

            <LobbyInviteCard
              roomCode={session.roomCode}
              title={session.title}
              deliveryMode="LIVE"
              mode={session.mode}
            />

            <button
              type="button"
              onClick={() => setIsDrawerOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 mb-6 rounded-full bg-sphera-surface-2 border border-sphera-border hover:border-sphera-green/50 text-sphera-text-muted hover:text-white transition-all text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <Eye className="w-4 h-4 text-sphera-green" />
              <span>{t('host.quizQuestionsBtn', { count: session.questions.length })}</span>
              <span className="text-xs text-sphera-green bg-sphera-green/10 border border-sphera-green/30 px-2 py-0.5 rounded-full font-mono">
                {t('host.viewEditBadge')}
              </span>
            </button>

            <div className="w-full bg-sphera-surface-2/80 backdrop-blur-md border border-sphera-border rounded-2xl p-5 mb-6">
              <h3 className="text-sm sm:text-base font-bold uppercase tracking-wider text-sphera-text-muted mb-4">
                {t('host.participantsCount', { count: participants.length })}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-left">
                {participants.length === 0 ? (
                  <p className="text-sphera-text-muted italic col-span-full text-center py-4 text-sm">
                    {t('host.waitingPlayers')}
                  </p>
                ) : (
                  participants.map((p, i) => (
                    <div
                      key={p.id ?? i}
                      className="flex items-center gap-2.5 px-3.5 py-2.5 bg-sphera-bg border border-sphera-border rounded-xl"
                    >
                      <div className="w-2 h-2 rounded-full bg-sphera-green animate-pulse shrink-0" />
                      <span className="text-white font-medium text-sm truncate">{p.displayName}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {activeMode !== 'SPRINT_60S' && (
              <div className="flex items-center justify-center gap-3 mb-6 bg-sphera-surface px-5 py-3 rounded-xl border border-sphera-border text-xs sm:text-sm">
                <label htmlFor="autoAdvance" className="text-sphera-text-muted font-medium">
                  {t('host.autoAdvance')}
                </label>
                <select
                  id="autoAdvance"
                  value={autoAdvanceTimer === null ? 'manual' : autoAdvanceTimer.toString()}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAutoAdvanceTimer(val === 'manual' ? null : parseInt(val, 10));
                  }}
                  className="bg-sphera-bg border border-sphera-border text-white px-3 py-1.5 rounded-lg focus:outline-none focus:border-sphera-green"
                >
                  <option value="manual">{t('host.autoAdvanceOptions.manual')}</option>
                  <option value="0">{t('host.autoAdvanceOptions.immediate')}</option>
                  <option value="3">{t('host.autoAdvanceOptions.seconds', { count: 3 })}</option>
                  <option value="5">{t('host.autoAdvanceOptions.seconds', { count: 5 })}</option>
                  <option value="10">{t('host.autoAdvanceOptions.seconds', { count: 10 })}</option>
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={startCountdown}
              disabled={participants.length === 0 || status !== 'connected'}
              className="sphera-primary-btn text-base sm:text-lg px-12 py-4 rounded-2xl cursor-pointer"
            >
              {t('host.startQuizBtn')}
            </button>
          </div>
        )}

        {/* ─── 60 Seconds of Fame Live Race Screen (Host) ─── */}
        {phase === 'sprint' && sprintData && (
          <div className="w-full max-w-4xl mx-auto flex flex-col items-center gap-6">
            <div className="w-full flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 text-xs font-bold">
                  <Timer className="w-4 h-4" weight="fill" />
                  <span>60 Seconds of Fame · Course en direct</span>
                </span>
                {sprintRemainingSec !== null && (
                  <span className="font-mono text-sm font-bold text-white bg-sphera-surface-2 px-3 py-1 rounded-full border border-sphera-border">
                    {sprintRemainingSec}s restantes
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={revealNow}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sphera-surface-2 hover:bg-sphera-surface border border-sphera-border hover:border-sphera-green text-xs font-semibold text-white cursor-pointer"
              >
                <FastForward className="w-4 h-4 text-sphera-green" />
                <span>Clôturer le sprint</span>
              </button>
            </div>

            <div className="w-full">
              <TimerBar key={sprintData.startedAt} duration={sprintData.durationSec} urgentThresholdSec={15} />
            </div>

            <Leaderboard
              entries={raceLeaderboard.length > 0 ? raceLeaderboard : participants}
              mode="SPRINT_60S"
              totalQuestions={sprintData.totalQuestions}
            />
          </div>
        )}

        {/* ─── Live Active Question (Classic / Survival) ─── */}
        {phase === 'playing' && currentQuestion && (
          <div className="w-full flex flex-col items-center gap-5">
            <div className="w-full max-w-4xl flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-sphera-surface-2 border border-sphera-border text-xs sm:text-sm font-semibold text-white">
                <Users className="w-4 h-4 text-sphera-green" />
                <span>
                  {answerProgress && answerProgress.questionIndex === currentQuestion.questionIndex
                    ? `${answerProgress.answeredCount} / ${answerProgress.totalActive} ont répondu`
                    : `0 / ${participants.length} ont répondu`}
                </span>
                {answerProgress &&
                  answerProgress.totalActive > 0 &&
                  answerProgress.answeredCount >= answerProgress.totalActive && (
                    <CheckCircle className="w-4 h-4 text-sphera-green" weight="fill" />
                  )}
              </div>

              <button
                type="button"
                onClick={revealNow}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sphera-surface-2 hover:bg-sphera-surface border border-sphera-border hover:border-sphera-green/60 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                <FastForward className="w-4 h-4 text-sphera-green" />
                <span>Révéler maintenant</span>
              </button>
            </div>

            <div className="w-full max-w-4xl">
              <TimerBar key={currentQuestion.questionIndex} duration={currentQuestion.timeLimit} />
            </div>

            <QuestionDisplay
              question={currentQuestion.question}
              options={currentQuestion.options}
              questionIndex={currentQuestion.questionIndex}
              totalQuestions={currentQuestion.totalQuestions}
              selectedAnswer={null}
              correctIndex={null}
              points={currentQuestion.points}
              topicTag={currentQuestion.topicTag}
              explanation={hostViewMode === 'animator' ? currentHostQuestion?.explanation : null}
              highlightAnswerForAnimator={
                hostViewMode === 'animator' && currentHostQuestion ? currentHostQuestion.correctIndex : null
              }
              isHost={true}
            />

            {/* Animator-only Next Question Preview */}
            {hostViewMode === 'animator' && nextHostQuestion && (
              <div className="w-full max-w-4xl rounded-xl border border-sphera-border/70 bg-sphera-surface/70 px-4 py-3 text-left text-xs text-sphera-text-muted">
                <span className="font-bold uppercase tracking-wider text-sphera-green mr-2">
                  Aperçu question suivante :
                </span>
                <MathText text={nextHostQuestion.question} />
              </div>
            )}
          </div>
        )}

        {/* ─── Results Screen ─── */}
        {phase === 'results' && currentQuestion && questionResults && (
          <div className="w-full flex flex-col items-center">
            <div className="w-full max-w-4xl mb-6 flex flex-wrap justify-between items-center gap-3">
              <h2 className="text-xl sm:text-2xl font-bold text-white">{t('host.resultsTitle')}</h2>
              <button type="button" onClick={nextQuestion} className="sphera-primary-btn cursor-pointer">
                {t('host.nextQuestion')}
              </button>
            </div>
            <QuestionDisplay
              question={currentQuestion.question}
              options={currentQuestion.options}
              questionIndex={currentQuestion.questionIndex}
              totalQuestions={currentQuestion.totalQuestions}
              selectedAnswer={null}
              correctIndex={questionResults.correctIndex}
              points={currentQuestion.points}
              topicTag={questionResults.topicTag ?? currentQuestion.topicTag}
              explanation={questionResults.explanation ?? currentHostQuestion?.explanation}
              distribution={questionResults.distribution}
              isHost={true}
            />
            <div className="w-full max-w-4xl mt-10">
              <Leaderboard entries={leaderboard} mode={activeMode} animatedReveal={true} />
            </div>
          </div>
        )}

        {/* ─── Podium / Finished ─── */}
        {phase === 'finished' && (
          <div className="w-full flex flex-col items-center">
            <div className="mb-8 text-center">
              <h2 className="text-3xl sm:text-4xl font-live font-bold text-white mb-2">
                {t('host.quizFinishedTitle')}
              </h2>
              <p className="text-sphera-text-muted">{t('host.finalLeaderboardSubtitle')}</p>
            </div>
            <Leaderboard entries={leaderboard} mode={activeMode} animatedReveal={true} />
            <button
              type="button"
              onClick={() => navigate('/live')}
              className="mt-10 sphera-primary-btn cursor-pointer"
            >
              {t('host.backToDashboard')}
            </button>
          </div>
        )}

        <QuizQuestionsDrawer
          isOpen={isDrawerOpen}
          onClose={() => setIsDrawerOpen(false)}
          roomCode={session?.roomCode || ''}
          initialQuestions={session?.questions || []}
          initialTitle={session?.title}
          onQuestionsUpdated={(updatedQuestions, updatedTitle) => {
            setSession((prev) =>
              prev
                ? {
                    ...prev,
                    questions: updatedQuestions,
                    title: updatedTitle || prev.title,
                  }
                : prev,
            );
          }}
        />

        <ConfirmationModal
          isOpen={isStopConfirmOpen}
          onClose={() => setIsStopConfirmOpen(false)}
          onConfirm={() => {
            setCountdown(null);
            stopQuiz();
          }}
          title={t('host.stopQuizTitle', 'Arrêter la Session Live')}
          description={t(
            'host.stopQuizConfirm',
            'Voulez-vous vraiment stopper définitivement ce quiz pour tous les participants connectés ?',
          )}
          confirmLabel={t('host.stopQuizButton', 'Stopper le Quiz')}
          cancelLabel={t('common.cancel', 'Continuer')}
          variant="danger"
        />
      </main>

      {phase === 'waiting' && <LobbyReactionsLayer reactions={lobbyReactions} />}
    </div>
  );
}
