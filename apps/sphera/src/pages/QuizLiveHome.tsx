import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  Fire,
  Lightning as Zap,
  Plus,
  QrCode,
  SignIn as LogIn,
  Spinner as Loader2,
  Timer,
  Trash as Trash2,
  Users,
  WhatsappLogo,
} from '@phosphor-icons/react';
import { getMyQuizSessions, deleteQuizSession } from '../services/spheraApi';
import { DeleteConfirmModal } from '../components/app/DeleteConfirmModal';
import { QRCodeScannerModal, type ScannedLiveTarget } from '../components/quiz-live/QRCodeScannerModal';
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

  const handleQrDetected = (target: ScannedLiveTarget) => {
    setIsScannerOpen(false);
    if (target.type === 'challenge') {
      navigate(`/live/challenge/${encodeURIComponent(target.roomCode)}`);
      return;
    }
    navigate(`/live/join?code=${encodeURIComponent(target.roomCode)}`);
  };

  useEffect(() => {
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
          backgroundImage: `radial-gradient(circle at top, rgba(34, 197, 94, 0.15) 0%, transparent 70%)`,
        }}
      />

      <Helmet>
        <title>{t('home.pageTitle')}</title>
      </Helmet>

      <main className="flex-1 w-full max-w-5xl mx-auto py-10 sm:py-12 px-4 sm:px-6 relative z-10">
        {/* ─── Centered Hero (Zero Eyebrow) ─── */}
        <div className="text-center mb-12 sm:mb-14 animate-fade-in-up">
          <div className="inline-flex items-center justify-center p-4 bg-sphera-green/10 border border-sphera-green/30 rounded-full mb-5 sphera-live-pulse shadow-[0_0_30px_rgba(34,197,94,0.2)]">
            <Zap className="w-8 h-8 text-sphera-green" weight="fill" />
          </div>
          <h1 className="font-display text-4xl sm:text-6xl font-bold text-white mb-3 tracking-tight">
            {t('home.title')} <span className="text-sphera-green">{t('home.titleHighlight')}</span>
          </h1>
          <p className="text-base sm:text-xl text-sphera-text-muted font-medium max-w-2xl mx-auto">
            {t('home.subtitle')}
          </p>
        </div>

        {/* ─── Two Classic Hero Cards: Host + Join (with quick QR Scan button) ─── */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-16 max-w-4xl mx-auto">
          <Link
            to="/live/host"
            className="relative group overflow-hidden bg-sphera-surface-2 border border-sphera-border hover:border-sphera-green/50 rounded-3xl p-7 sm:p-8 transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[0_10px_40px_rgba(34,197,94,0.15)] flex flex-col justify-between"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-sphera-green/5 rounded-bl-full -z-10 transition-transform group-hover:scale-110" />
            <div>
              <div className="w-15 h-15 sm:w-16 sm:h-16 rounded-2xl bg-sphera-green/10 flex items-center justify-center mb-6 group-hover:bg-sphera-green group-hover:text-black transition-colors">
                <Plus className="w-8 h-8 text-sphera-green group-hover:text-black transition-colors" weight="bold" />
              </div>
              <h3 className="text-2xl font-bold text-white mb-2.5 font-display">{t('home.hostTitle')}</h3>
              <p className="text-sphera-text-muted mb-7 text-base sm:text-lg leading-relaxed">{t('home.hostDesc')}</p>
            </div>
            <div className="flex items-center gap-2 text-sphera-green font-bold uppercase tracking-wider text-sm">
              {t('home.hostStart')}{' '}
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" weight="bold" />
            </div>
          </Link>

          <div
            role="button"
            tabIndex={0}
            onClick={() => navigate('/live/join')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                navigate('/live/join');
              }
            }}
            className="relative group overflow-hidden bg-sphera-surface-2 border border-sphera-border hover:border-blue-500/50 rounded-3xl p-7 sm:p-8 transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[0_10px_40px_rgba(59,130,246,0.15)] flex flex-col justify-between cursor-pointer"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 rounded-bl-full -z-10 transition-transform group-hover:scale-110" />
            <div>
              <div className="w-15 h-15 sm:w-16 sm:h-16 rounded-2xl bg-blue-500/10 flex items-center justify-center mb-6 group-hover:bg-blue-500 group-hover:text-white transition-colors">
                <LogIn className="w-8 h-8 text-blue-500 group-hover:text-white transition-colors" />
              </div>
              <h3 className="text-2xl font-bold text-white mb-2.5 font-display">{t('home.joinTitle')}</h3>
              <p className="text-sphera-text-muted mb-7 text-base sm:text-lg leading-relaxed">{t('home.joinDesc')}</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-blue-400 font-bold uppercase tracking-wider text-sm">
                {t('home.joinPlay')}{' '}
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" weight="bold" />
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsScannerOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sphera-bg/90 hover:bg-sphera-green/15 border border-sphera-border hover:border-sphera-green/50 text-xs font-bold text-sphera-green transition-colors cursor-pointer"
              >
                <QrCode className="w-4 h-4" weight="bold" />
                <span>Scanner QR</span>
              </button>
            </div>
          </div>
        </div>

        {/* ─── Recent Sessions Grid (with V2.0 mode badges) ─── */}
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-xl sm:text-2xl font-display font-bold text-white">{t('home.recentSessions')}</h3>
          </div>

          {loading ? (
            <div className="flex justify-center p-12">
              <Loader2 className="w-8 h-8 animate-spin text-sphera-green" />
            </div>
          ) : liveSessions.length === 0 ? (
            <div className="text-center p-12 bg-sphera-surface-2/50 rounded-3xl border border-sphera-border border-dashed">
              <p className="text-sphera-text-muted text-base sm:text-lg">{t('home.noSessions')}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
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
                    className="bg-sphera-surface hover:bg-sphera-surface-2 p-5 sm:p-6 border border-sphera-border rounded-2xl cursor-pointer transition-all hover:border-sphera-green/50 group relative"
                  >
                    <div className="flex justify-between items-start mb-4">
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

                    <h4 className="text-white font-bold text-base sm:text-lg mb-2 line-clamp-1">{session.title}</h4>
                    <div className="flex items-center justify-between text-xs sm:text-sm text-sphera-text-muted">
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
