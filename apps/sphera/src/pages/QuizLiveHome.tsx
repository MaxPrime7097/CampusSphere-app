import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  Fire,
  GameController,
  Lightning as Zap,
  Plus,
  QrCode,
  Spinner as Loader2,
  Timer,
  Trash as Trash2,
  Users,
  WhatsappLogo,
} from '@phosphor-icons/react';
import { getMyQuizSessions, deleteQuizSession } from '../services/spheraApi';
import { DeleteConfirmModal } from '../components/app/DeleteConfirmModal';
import { QRCodeScannerModal, type ScannedLiveTarget } from '../components/quiz-live/QRCodeScannerModal';
import { preloadMusic } from '../utils/audioManager';
import { Helmet } from 'react-helmet-async';

interface LiveSessionSummary {
  id: number;
  roomCode: string;
  title: string;
  mode?: string;
  deliveryMode?: string;
  participantCount?: number;
  createdAt: string;
}

export default function QuizLiveHome() {
  const { t, i18n } = useTranslation('live');
  const [liveSessions, setLiveSessions] = useState<LiveSessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [quizToDelete, setQuizToDelete] = useState<string | null>(null);
  const [quickCode, setQuickCode] = useState('');
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const navigate = useNavigate();

  const handleConfirmDelete = async () => {
    if (!quizToDelete) return;
    try {
      await deleteQuizSession(quizToDelete);
      setLiveSessions((prev) => prev.filter((s) => s.roomCode !== quizToDelete));
    } catch (err) {
      console.error('Erreur suppression:', err);
    } finally {
      setQuizToDelete(null);
    }
  };

  const handleQuickJoin = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const cleaned = quickCode.toUpperCase().replace(/[^A-Z0-9]/g, '').trim();
    if (!cleaned) {
      navigate('/live/join');
      return;
    }
    navigate(`/live/join?code=${encodeURIComponent(cleaned)}`);
  };

  const handleQrDetected = (target: ScannedLiveTarget) => {
    setIsScannerOpen(false);
    if (target.type === 'challenge') {
      navigate(`/live/challenge/${encodeURIComponent(target.roomCode)}`);
      return;
    }
    navigate(`/live/join?code=${encodeURIComponent(target.roomCode)}`);
  };

  useEffect(() => {
    preloadMusic(['lobby', 'question']);
    getMyQuizSessions()
      .then((res) => {
        const d = res?.data;
        setLiveSessions(Array.isArray(d) ? (d as LiveSessionSummary[]) : []);
      })
      .catch((err) => console.error('Erreur chargement live sessions:', err))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="flex flex-col h-full overflow-y-auto pb-12 font-live relative">
      <div
        className="absolute inset-0 z-0 pointer-events-none opacity-20"
        style={{
          backgroundImage: `radial-gradient(circle at top, rgba(34, 197, 94, 0.16) 0%, transparent 70%)`,
        }}
      />

      <Helmet>
        <title>{t('home.pageTitle')}</title>
      </Helmet>

      <main className="flex-1 w-full max-w-5xl mx-auto py-8 sm:py-12 px-4 sm:px-6 relative z-10">
        {/* ─── Clean Centered Hero (Zero Eyebrow) ─── */}
        <div className="text-center mb-10 sm:mb-12 animate-fade-in-up">
          <div className="inline-flex items-center justify-center p-3.5 bg-sphera-green/10 border border-sphera-green/30 rounded-2xl mb-4 sphera-live-pulse shadow-[0_0_28px_rgba(34,197,94,0.2)]">
            <Zap className="w-7 h-7 text-sphera-green" weight="fill" />
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-bold text-white mb-2.5 tracking-tight">
            {t('home.title')} <span className="text-sphera-green">{t('home.titleHighlight')}</span>
          </h1>
          <p className="text-sm sm:text-lg text-sphera-text-muted font-medium max-w-2xl mx-auto">
            {t('home.subtitle')}
          </p>
        </div>

        {/* ─── V2 Redesigned 2-Card Hero (Host + Inline-Code & QR Join Card) ─── */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 mb-14 max-w-4xl mx-auto">
          {/* Card 1: Host / Create */}
          <Link
            to="/live/host"
            className="relative group overflow-hidden bg-sphera-surface-2/95 border border-sphera-border hover:border-sphera-green/60 rounded-3xl p-6 sm:p-7 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_40px_rgba(34,197,94,0.16)] flex flex-col justify-between gap-6"
          >
            <div className="absolute -top-8 -right-8 w-36 h-36 bg-sphera-green/10 rounded-full blur-2xl pointer-events-none transition-transform group-hover:scale-125" />

            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-sphera-green/15 border border-sphera-green/35 flex items-center justify-center group-hover:bg-sphera-green transition-colors">
                  <Plus
                    className="w-7 h-7 text-sphera-green group-hover:text-black transition-colors"
                    weight="bold"
                  />
                </div>
                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                  <span className="px-2 py-0.5 rounded-md bg-sphera-bg/90 border border-sphera-border text-[10px] font-bold text-sphera-green">
                    Clash
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-sphera-bg/90 border border-sphera-border text-[10px] font-bold text-cyan-300">
                    60 s
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-sphera-bg/90 border border-sphera-border text-[10px] font-bold text-orange-300">
                    Survie
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-sphera-bg/90 border border-sphera-border text-[10px] font-bold text-[#25D366]">
                    Défi 48 h
                  </span>
                </div>
              </div>

              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-white mb-1.5 font-display">
                  {t('home.hostTitle')}
                </h2>
                <p className="text-sm text-sphera-text-muted leading-relaxed">
                  Crée une arène en 15 s depuis un prompt, tes Matières 360°, un PDF ou un JSON — en amphi ou sur WhatsApp.
                </p>
              </div>
            </div>

            <div className="w-full py-3 px-4 rounded-xl bg-sphera-green text-black font-extrabold text-sm flex items-center justify-center gap-2 border-b-4 border-emerald-700 group-hover:brightness-110 transition-all">
              <span>{t('home.hostStart')}</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" weight="bold" />
            </div>
          </Link>

          {/* Card 2: Join directly with Code OR QR Scan OR Click Card */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => navigate('/live/join')}
            onKeyDown={(e) => {
              if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                navigate('/live/join');
              }
            }}
            className="relative group overflow-hidden bg-sphera-surface-2/95 border border-sphera-border hover:border-blue-400/60 rounded-3xl p-6 sm:p-7 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_40px_rgba(59,130,246,0.16)] flex flex-col justify-between gap-5 cursor-pointer"
          >
            <div className="absolute -top-8 -right-8 w-36 h-36 bg-blue-500/10 rounded-full blur-2xl pointer-events-none transition-transform group-hover:scale-125" />

            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-blue-500/15 border border-blue-400/35 flex items-center justify-center group-hover:bg-blue-500 transition-colors">
                  <GameController
                    className="w-7 h-7 text-blue-400 group-hover:text-white transition-colors"
                    weight="fill"
                  />
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsScannerOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sphera-bg/90 hover:bg-sphera-green/15 border border-sphera-border hover:border-sphera-green/50 text-xs font-bold text-sphera-green transition-colors cursor-pointer"
                  title="Scanner le QR code avec la caméra"
                >
                  <QrCode className="w-4 h-4" weight="bold" />
                  <span>Scanner QR</span>
                </button>
              </div>

              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-white mb-1.5 font-display">
                  {t('home.joinTitle')}
                </h2>
                <p className="text-sm text-sphera-text-muted leading-relaxed">
                  Entre directement le code du salon, scanne le QR code ou clique pour ouvrir l&apos;arène joueur.
                </p>
              </div>
            </div>

            {/* Inline Quick Code Input inside the Join Card */}
            <form
              onSubmit={handleQuickJoin}
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={quickCode}
                onChange={(e) => setQuickCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                maxLength={6}
                placeholder="CODE SALON"
                aria-label="Code du salon"
                className="flex-1 min-w-0 font-mono text-sm sm:text-base font-bold tracking-[0.2em] uppercase bg-sphera-bg border border-sphera-border focus:border-blue-400 rounded-xl px-3.5 py-3 text-white placeholder:tracking-normal placeholder:font-sans placeholder:font-normal placeholder:text-sphera-text-muted/60 focus:outline-none transition-colors"
              />
              <button
                type="submit"
                className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-blue-500 hover:bg-blue-400 text-white font-extrabold text-sm border-b-4 border-blue-700 active:border-b-0 active:translate-y-0.5 transition-all cursor-pointer"
              >
                <span>Jouer</span>
                <ArrowRight className="w-4 h-4" weight="bold" />
              </button>
            </form>
          </div>
        </div>

        {/* ─── Recent Sessions Grid (with V2.0 mode badges) ─── */}
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-xl sm:text-2xl font-display font-bold text-white">
              {t('home.recentSessions')}
              {liveSessions.length > 0 ? ` (${liveSessions.length})` : ''}
            </h3>
          </div>

          {loading ? (
            <div className="flex justify-center p-12">
              <Loader2 className="w-8 h-8 animate-spin text-sphera-green" />
            </div>
          ) : liveSessions.length === 0 ? (
            <div className="text-center p-10 bg-sphera-surface-2/50 rounded-3xl border border-sphera-border border-dashed">
              <p className="text-sphera-text-muted text-sm sm:text-base">{t('home.noSessions')}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {liveSessions.map((session) => {
                const isAsync = session.deliveryMode === 'ASYNC_CHALLENGE';
                const isSprint = session.mode === 'SPRINT_60S';
                const isSurvival = session.mode === 'SURVIVAL';

                return (
                  <div
                    key={session.id}
                    onClick={() =>
                      navigate(
                        isAsync
                          ? `/live/host?code=${session.roomCode}`
                          : `/live/host?code=${session.roomCode}&reset=1`,
                      )
                    }
                    className="bg-sphera-surface hover:bg-sphera-surface-2 p-5 border border-sphera-border rounded-2xl cursor-pointer transition-all hover:border-sphera-green/50 group relative"
                  >
                    <div className="flex justify-between items-start mb-3.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <div className="p-2 bg-sphera-bg rounded-lg">
                          {isSprint ? (
                            <Timer className="w-4 h-4 text-cyan-400" weight="fill" />
                          ) : isSurvival ? (
                            <Fire className="w-4 h-4 text-orange-400" weight="fill" />
                          ) : (
                            <Zap
                              className="w-4 h-4 text-sphera-text-muted group-hover:text-sphera-green transition-colors"
                              weight="fill"
                            />
                          )}
                        </div>
                        {isAsync && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#25D366]/15 border border-[#25D366]/35 text-[10px] font-bold text-[#25D366]">
                            <WhatsappLogo className="w-3 h-3" weight="fill" />
                            48 h
                          </span>
                        )}
                        {isSprint && (
                          <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 text-[10px] font-bold text-cyan-300">
                            60 s
                          </span>
                        )}
                        {isSurvival && (
                          <span className="px-2 py-0.5 rounded-md bg-orange-500/15 text-[10px] font-bold text-orange-300">
                            Survie
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setQuizToDelete(session.roomCode);
                          }}
                          className="p-1.5 rounded-lg text-sphera-text-muted hover:text-red-500 hover:bg-red-500/10 transition-colors sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                          title={t('home.deleteSession')}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <span className="px-2.5 py-1 bg-sphera-bg rounded-full text-xs font-mono text-sphera-text-muted group-hover:text-white transition-colors border border-sphera-border">
                          {session.roomCode}
                        </span>
                      </div>
                    </div>

                    <h4 className="text-white font-bold text-base mb-2 line-clamp-1">{session.title}</h4>
                    <div className="flex items-center justify-between text-xs text-sphera-text-muted">
                      <span>
                        {new Date(session.createdAt).toLocaleDateString(
                          i18n.language === 'en' ? 'en-US' : 'fr-FR',
                        )}
                      </span>
                      {typeof session.participantCount === 'number' && session.participantCount > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" />
                          {session.participantCount}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      <DeleteConfirmModal
        isOpen={Boolean(quizToDelete)}
        setIsOpen={(open) => {
          if (!open) setQuizToDelete(null);
        }}
        onConfirm={handleConfirmDelete}
        title={t('home.deleteModalTitle')}
        description={t('home.deleteModalDesc')}
      />

      <QRCodeScannerModal
        open={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onDetected={handleQrDetected}
      />
    </div>
  );
}
