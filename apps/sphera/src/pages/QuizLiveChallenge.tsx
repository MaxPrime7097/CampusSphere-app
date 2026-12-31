import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Clock,
  Fire,
  Heart,
  Lightning,
  MusicNotes,
  Play,
  SpeakerHigh as Volume2,
  SpeakerSimpleX as VolumeX,
  Spinner as Loader2,
  Timer,
  Trophy,
  Users,
  WhatsappLogo,
} from '@phosphor-icons/react';
import {
  getQuizChallenge,
  submitQuizChallenge,
  type QuizChallengeData,
  type QuizChallengeSubmitResponse,
} from '../services/spheraApi';
import { getOrCreateQuizGuestToken } from '../hooks/useQuizSocket';
import { useSpheraAuth } from '../contexts/SpheraAuthContext';
import { TimerBar } from '../components/quiz-live/TimerBar';
import { QuestionDisplay } from '../components/quiz-live/QuestionDisplay';
import { Leaderboard } from '../components/quiz-live/Leaderboard';
import { QuizPostGameRecap } from '../components/quiz-live/QuizPostGameRecap';
import {
  cycleAudioMode,
  getAudioMode,
  getMusicPlaybackState,
  playSelectSound,
  playSound,
  preloadMusic,
  preloadSounds,
  setMusicTrack,
  stopMusic,
  subscribeMusicPlaybackState,
  triggerHaptic,
  type AudioMode,
  type MusicPlaybackState,
} from '../utils/audioManager';

export default function QuizLiveChallenge() {
  const { roomCode = '' } = useParams<{ roomCode: string }>();
  const [searchParams] = useSearchParams();
  const { user } = useSpheraAuth();

  const [challenge, setChallenge] = useState<QuizChallengeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState(
    searchParams.get('name') || user?.username || user?.first_name || '',
  );
  const hasEditedNameRef = useRef(Boolean(searchParams.get('name')));

  useEffect(() => {
    if (!hasEditedNameRef.current && !displayName && user) {
      const preferred = user.username || user.first_name || '';
      if (preferred) setDisplayName(preferred);
    }
  }, [user, displayName]);
  const [phase, setPhase] = useState<'intro' | 'playing' | 'submitting' | 'done'>('intro');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [result, setResult] = useState<QuizChallengeSubmitResponse | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [audioMode, setAudioModeState] = useState<AudioMode>(getAudioMode());
  const [musicState, setMusicState] = useState<MusicPlaybackState>(getMusicPlaybackState());

  const startedAtRef = useRef<number>(0);
  const questionStartRef = useRef<number>(0);
  const answersRef = useRef<Array<{ questionIndex: number; selectedIndex: number | null; timeToAnswerSec: number }>>([]);
  const hasSubmittedRef = useRef(false);

  useEffect(() => {
    preloadSounds();
    preloadMusic();
    const unsub = subscribeMusicPlaybackState(setMusicState);
    return () => {
      unsub();
      stopMusic();
    };
  }, []);

  // Optional Chill Lo-Fi soundtrack for solo Async Challenge
  useEffect(() => {
    if (phase === 'intro') {
      setMusicTrack('lobby');
    } else if (phase === 'playing') {
      setMusicTrack(challenge?.mode === 'SPRINT_60S' ? 'sprint' : 'question');
    } else if (phase === 'done') {
      setMusicTrack('podium');
    } else {
      setMusicTrack(null);
    }
  }, [phase, challenge?.mode]);

  useEffect(() => {
    if (!roomCode) return;
    setLoading(true);
    setLoadError(null);
    getQuizChallenge(roomCode.toUpperCase().trim())
      .then((res) => {
        if (res?.data) setChallenge(res.data);
        else setLoadError('Défi introuvable.');
      })
      .catch((err: unknown) => {
        setLoadError(err instanceof Error ? err.message : 'Impossible de charger ce défi.');
      })
      .finally(() => setLoading(false));
  }, [roomCode]);

  const finishAndSubmit = useCallback(async () => {
    if (!challenge || hasSubmittedRef.current) return;
    hasSubmittedRef.current = true;
    setPhase('submitting');
    setSubmitError(null);

    try {
      const elapsedTotalSec = Math.round((Date.now() - startedAtRef.current) / 1000);
      const guestToken = !user ? getOrCreateQuizGuestToken() : undefined;
      const res = await submitQuizChallenge(challenge.roomCode, {
        displayName: displayName.trim() || 'Joueur',
        guestToken,
        elapsedTotalSec,
        answers: answersRef.current,
      });
      setResult(res.data);
      setPhase('done');
      playSound('podium');
      confetti({
        particleCount: 120,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#22C55E', '#EAB308', '#FFFFFF'],
      });
    } catch (err: unknown) {
      hasSubmittedRef.current = false;
      setSubmitError(err instanceof Error ? err.message : 'Erreur lors de la soumission.');
      setPhase('intro');
    }
  }, [challenge, displayName, user]);

  const handleStartChallenge = () => {
    if (!challenge || challenge.expired || !displayName.trim()) return;
    hasSubmittedRef.current = false;
    answersRef.current = [];
    startedAtRef.current = Date.now();
    questionStartRef.current = Date.now();
    setCurrentIdx(0);
    setSelectedOption(null);
    setPhase('playing');
    playSound('start');
  };

  const advanceOrFinish = useCallback(
    (selected: number | null) => {
      if (!challenge) return;
      const q = challenge.questions[currentIdx];
      if (!q) return;
      const elapsedSec = Math.max(0.2, (Date.now() - questionStartRef.current) / 1000);
      answersRef.current.push({
        questionIndex: q.questionIndex,
        selectedIndex: selected,
        timeToAnswerSec: elapsedSec,
      });

      const nextIdx = currentIdx + 1;
      if (nextIdx >= challenge.questions.length) {
        void finishAndSubmit();
      } else {
        setSelectedOption(null);
        setCurrentIdx(nextIdx);
        questionStartRef.current = Date.now();
      }
    },
    [challenge, currentIdx, finishAndSubmit],
  );

  const handleSelectOption = (optIdx: number) => {
    if (selectedOption !== null) return;
    setSelectedOption(optIdx);
    playSelectSound();
    triggerHaptic('select');
    setTimeout(() => {
      advanceOrFinish(optIdx);
    }, 280);
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://sphera.campussphere.net';
  const shareUrl = `${origin}/live/challenge/${encodeURIComponent(roomCode.toUpperCase())}`;

  if (loading) {
    return (
      <div className="min-h-screen bg-sphera-bg flex flex-col items-center justify-center gap-3 text-sphera-text-muted">
        <Loader2 className="w-8 h-8 animate-spin text-sphera-green" />
        <p className="text-sm">Chargement du défi Sphera…</p>
      </div>
    );
  }

  if (loadError || !challenge) {
    return (
      <div className="min-h-screen bg-sphera-bg flex flex-col items-center justify-center p-6 text-center gap-4">
        <p className="text-lg font-bold text-white">{loadError || 'Défi introuvable'}</p>
        <Link
          to="/live/join"
          className="px-5 py-2.5 rounded-xl bg-sphera-green text-black font-bold text-sm"
        >
          Rejoindre un autre salon
        </Link>
      </div>
    );
  }

  const sprintDuration = challenge.config?.sprintDurationSec ?? 60;
  const activeQuestion = challenge.questions[currentIdx];

  const modeMeta =
    challenge.mode === 'SPRINT_60S'
      ? { label: `60 Seconds of Fame (${sprintDuration}s)`, icon: Timer, color: 'text-cyan-300 border-cyan-400/40 bg-cyan-500/15' }
      : challenge.mode === 'SURVIVAL'
        ? { label: `Mode Survie (${challenge.config?.initialLives ?? 3} vies)`, icon: Fire, color: 'text-orange-300 border-orange-400/40 bg-orange-500/15' }
        : { label: 'Défi Vitesse & Série', icon: Lightning, color: 'text-sphera-green border-sphera-green/40 bg-sphera-green/15' };
  const ModeIcon = modeMeta.icon;

  return (
    <div className="min-h-screen bg-sphera-bg text-white font-live relative overflow-x-hidden">
      <Helmet>
        <title>{challenge.title} — Défi Sphera Live</title>
      </Helmet>

      <div
        className="absolute inset-0 z-0 pointer-events-none opacity-25"
        style={{
          backgroundImage: `radial-gradient(circle at top, rgba(34, 197, 94, 0.2) 0%, transparent 65%)`,
        }}
      />

      {phase !== 'playing' && (
        <Link
          to={user ? '/live' : '/'}
          className="absolute top-5 left-5 z-20 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-sphera-surface-2/90 border border-sphera-border text-xs font-semibold text-sphera-text-muted hover:text-white"
        >
          <ArrowLeft className="w-4 h-4 text-sphera-green" />
          <span>Sphera</span>
        </Link>
      )}

      {/* Top-Right Solo Audio Mixer */}
      <div className="absolute top-5 right-5 z-20">
        <button
          type="button"
          onClick={() => setAudioModeState(cycleAudioMode())}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sphera-surface-2/90 border text-xs font-semibold text-white hover:bg-sphera-surface transition-colors cursor-pointer ${
            audioMode === 'all' && musicState === 'blocked'
              ? 'border-amber-400/70 animate-pulse'
              : 'border-sphera-border'
          }`}
          title={
            audioMode === 'all' && musicState === 'blocked'
              ? 'Clique pour lancer la musique Lo-Fi'
              : 'Musique Lo-Fi / SFX / Muet'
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
      </div>

      <main className="relative z-10 max-w-4xl mx-auto px-4 py-16 sm:py-12 min-h-screen flex flex-col justify-center">
        {/* ─── Arcade Challenge Intro Stage (No heavy card wrapper) ─── */}
        {phase === 'intro' && (
          <div className="w-full max-w-xl mx-auto space-y-8">
            <div className="space-y-5 text-center">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-extrabold uppercase tracking-wider ${modeMeta.color}`}>
                  <ModeIcon className="w-3.5 h-3.5" weight="fill" />
                  <span>{modeMeta.label}</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sphera-surface border border-sphera-border text-xs text-sphera-text-muted">
                  <Users className="w-3.5 h-3.5 text-sphera-green" />
                  <span>{challenge.participantCount} joueur{challenge.participantCount > 1 ? 's' : ''}</span>
                </span>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl font-black text-white tracking-tight">
                {challenge.title}
              </h1>

              <p className="text-xs sm:text-sm text-sphera-text-muted">
                {challenge.questionCount} questions · Zéro compte requis
                {challenge.expiresAt && !challenge.expired && (
                  <> · Clôture le {new Date(challenge.expiresAt).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</>
                )}
              </p>

              {challenge.expired ? (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/35 text-amber-200 text-sm font-semibold">
                  Ce défi est clôturé — consulte le classement final ci-dessous !
                </div>
              ) : (
                <div className="space-y-4 pt-2 max-w-md mx-auto">
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-[0.2em] text-sphera-text-muted mb-2">
                      Ton pseudo joueur
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => {
                        hasEditedNameRef.current = true;
                        setDisplayName(e.target.value);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleStartChallenge();
                      }}
                      placeholder="EX : ALEX_L2"
                      maxLength={24}
                      className="w-full text-center font-display text-lg font-bold tracking-wide bg-sphera-surface/90 border-2 border-sphera-border focus:border-sphera-green rounded-2xl px-4 py-3.5 text-white placeholder:text-sphera-text-muted/40 focus:outline-none focus:shadow-[0_0_20px_rgba(34,197,94,0.18)] transition-all"
                    />
                  </div>

                  {submitError && (
                    <p className="text-xs text-red-300 bg-red-500/15 border border-red-500/35 rounded-xl p-2.5">
                      {submitError}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={handleStartChallenge}
                    disabled={!displayName.trim()}
                    className="w-full inline-flex items-center justify-center gap-2 bg-sphera-green hover:brightness-110 text-black font-display font-black text-base sm:text-lg uppercase tracking-wider rounded-2xl px-6 py-4 border-b-4 border-emerald-700 active:border-b-0 active:translate-y-1 shadow-[0_0_30px_rgba(34,197,94,0.35)] disabled:opacity-40 transition-all cursor-pointer"
                  >
                    <Play className="w-5 h-5" weight="fill" />
                    <span>Lancer le défi</span>
                  </button>
                </div>
              )}
            </div>

            {challenge.leaderboard.length > 0 && (
              <Leaderboard entries={challenge.leaderboard} mode={challenge.mode} />
            )}
          </div>
        )}

        {/* ─── Playing Phase ─── */}
        {phase === 'playing' && activeQuestion && (
          <div className="w-full space-y-5">
            <div className="flex items-center justify-between text-xs text-sphera-text-muted">
              <span className="font-semibold text-white">{challenge.title}</span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sphera-surface-2 border border-sphera-border">
                {challenge.mode === 'SURVIVAL' ? (
                  <>
                    <Heart className="w-3.5 h-3.5 text-red-500" weight="fill" />
                    <span>Survie</span>
                  </>
                ) : (
                  <>
                    <Clock className="w-3.5 h-3.5 text-sphera-green" />
                    <span>
                      {currentIdx + 1} / {challenge.questions.length}
                    </span>
                  </>
                )}
              </span>
            </div>

            {challenge.mode === 'SPRINT_60S' ? (
              <TimerBar
                key="async-sprint-timer"
                duration={sprintDuration}
                onExpire={() => void finishAndSubmit()}
              />
            ) : (
              <TimerBar
                key={`async-q-${activeQuestion.questionIndex}`}
                duration={activeQuestion.timeLimit}
                onExpire={() => advanceOrFinish(null)}
              />
            )}

            <QuestionDisplay
              question={activeQuestion.question}
              options={activeQuestion.options}
              questionIndex={activeQuestion.questionIndex}
              totalQuestions={challenge.questions.length}
              selectedAnswer={selectedOption}
              correctIndex={null}
              points={activeQuestion.points}
              topicTag={activeQuestion.topicTag}
              onAnswer={handleSelectOption}
            />
          </div>
        )}

        {/* ─── Submitting ─── */}
        {phase === 'submitting' && (
          <div className="flex flex-col items-center justify-center gap-3 py-16">
            <Loader2 className="w-9 h-9 animate-spin text-sphera-green" />
            <p className="text-sm font-semibold text-white">Calcul de ton classement…</p>
          </div>
        )}

        {/* ─── Done: Rank + Share Score + Leaderboard + Error Recap ─── */}
        {phase === 'done' && result && (
          <div className="w-full flex flex-col items-center gap-7">
            <div className="w-full max-w-2xl rounded-3xl border border-sphera-green/45 bg-sphera-surface-2/90 p-6 sm:p-7 text-center space-y-3 shadow-[0_0_40px_rgba(34,197,94,0.16)]">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow-500/15 border border-yellow-400/40 text-yellow-300 text-xs font-bold">
                <Trophy className="w-4 h-4" weight="fill" />
                <span>
                  Classé #{result.rank} sur {result.totalParticipants}
                </span>
              </div>

              <h2 className="font-display text-4xl sm:text-5xl font-black text-sphera-green">
                {result.score} pts
              </h2>
              <p className="text-sm text-sphera-text-muted">
                {result.correctCount} bonne{result.correctCount > 1 ? 's' : ''} réponse
                {result.correctCount > 1 ? 's' : ''} sur {result.totalAnswered}
                {result.maxStreak >= 2 ? ` · Série max ${result.maxStreak} 🔥` : ''}
              </p>

              <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `🔥 J'ai fait ${result.score} pts (#${result.rank}) sur « ${challenge.title} » ! Tu peux battre mon score ici : ${shareUrl}`,
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#25D366]/15 hover:bg-[#25D366]/25 border border-[#25D366]/45 text-xs sm:text-sm font-bold text-[#25D366] transition"
                >
                  <WhatsappLogo className="w-4 h-4" weight="fill" />
                  <span>Défier mes potes sur WhatsApp</span>
                </a>
              </div>
            </div>

            <Leaderboard
              entries={result.leaderboard}
              highlightUserId={user?.id}
              highlightParticipantId={result.participantId}
              mode={challenge.mode}
              animatedReveal={true}
            />

            <QuizPostGameRecap
              roomCode={challenge.roomCode}
              quizTitle={challenge.title}
              items={result.review}
              isAuthenticated={Boolean(user)}
              maxStreak={result.maxStreak}
            />
          </div>
        )}
      </main>
    </div>
  );
}
