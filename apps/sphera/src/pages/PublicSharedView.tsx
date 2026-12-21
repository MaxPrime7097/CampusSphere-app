import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import {
  ArrowRight,
  BookOpen,
  Cards,
  CheckCircle,
  DownloadSimple,
  Exam,
  GitFork,
  Headphones,
  ListChecks,
  Lock,
  ShareNetwork,
  Sparkle,
} from '@phosphor-icons/react';
import { canUseNativeShare, shareContent, triggerHaptic } from '@cs/mobile';
import {
  FicheView,
  QuizView,
  FlashcardsView,
  AudioSummaryView,
  MindmapView,
  AnnaleView,
} from '../components/app/ResultViews';
import {
  getPublicSharedItem,
  saveAttribution,
  trackGrowthEvent,
  type PublicSharedPayload,
} from '../utils/growthAttribution';
import { DEMO_STUDY_SESSION } from '../data/demoCourse';
import { useSpheraAuth } from '../contexts/SpheraAuthContext';

type PublicTab = 'fiche' | 'quiz' | 'flashcards' | 'audio' | 'mindmap' | 'annale';

interface PublicSharedViewProps {
  kind: 'session' | 'annale' | 'demo';
}

export default function PublicSharedView({ kind }: PublicSharedViewProps) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isAuthenticated } = useSpheraAuth();

  const [item, setItem] = useState<PublicSharedPayload | null>(
    kind === 'demo' ? DEMO_STUDY_SESSION : null,
  );
  const [loading, setLoading] = useState(kind !== 'demo');
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<PublicTab>(kind === 'annale' ? 'annale' : 'fiche');
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (kind === 'demo') {
      setItem(DEMO_STUDY_SESSION);
      setLoading(false);
      setActiveTab('fiche');
      void trackGrowthEvent('share_view', { utmSource: 'onboarding_demo', path: '/demo' });
      return;
    }

    if (!id) {
      setError('Lien de partage invalide.');
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    getPublicSharedItem(kind, id)
      .then((data) => {
        if (cancelled) return;
        setItem(data);
        if (data.shared_by?.referral_code) {
          saveAttribution({
            refCode: data.shared_by.referral_code,
            utmSource: 'shared_sheet',
          });
        }
        void trackGrowthEvent('share_view', {
          refCode: data.shared_by?.referral_code ?? undefined,
          utmSource: 'shared_sheet',
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Impossible de charger ce partage.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [kind, id]);

  // Extract content slices from either top-level `content` or generated `artefacts`
  const extractedTools = useMemo(() => {
    if (!item) return {} as Record<PublicTab, unknown>;
    const content = (item.content ?? {}) as Record<string, unknown>;
    const artefacts = Array.isArray(item.artefacts) ? item.artefacts : [];
    const result: Partial<Record<PublicTab, unknown>> = {};

    if (item.kind === 'annale') {
      result.annale = item;
      return result;
    }

    if (item.fiche_content || content.fiche) {
      result.fiche = item.fiche_content || content.fiche;
    }

    const quizArtefact = artefacts.find((a) => a.type === 'quiz');
    if (content.quiz || quizArtefact?.content) {
      result.quiz = content.quiz || quizArtefact?.content;
    }

    const fcArtefact = artefacts.find((a) => a.type === 'flashcards');
    if (content.flashcards || fcArtefact?.content) {
      result.flashcards = content.flashcards || fcArtefact?.content;
    }

    const audioArtefact = artefacts.find((a) => a.type === 'audio');
    if (content.audio || audioArtefact?.content) {
      result.audio = content.audio || audioArtefact?.content;
    }

    const mindmapArtefact = artefacts.find((a) => a.type === 'mindmap');
    if (content.mindmap || mindmapArtefact?.content) {
      result.mindmap = content.mindmap || mindmapArtefact?.content;
    }

    const annaleArtefact = artefacts.find(
      (a) => a.type === 'annale_complete' || a.type === 'annale_rapide',
    );
    if (annaleArtefact?.content) {
      result.annale = annaleArtefact;
    }

    return result;
  }, [item]);

  const availableTabs = useMemo(() => {
    const order: Array<{ id: PublicTab; label: string; icon: typeof BookOpen }> = [
      { id: 'fiche', label: 'Fiche', icon: BookOpen },
      { id: 'quiz', label: 'Quiz', icon: ListChecks },
      { id: 'flashcards', label: 'Flashcards', icon: Cards },
      { id: 'audio', label: 'Podcast audio', icon: Headphones },
      { id: 'mindmap', label: 'Carte mentale', icon: GitFork },
      { id: 'annale', label: "Corrigé d'annale", icon: Exam },
    ];
    return order.filter((t) => Boolean(extractedTools[t.id]));
  }, [extractedTools]);

  useEffect(() => {
    if (availableTabs.length > 0 && !extractedTools[activeTab]) {
      setActiveTab(availableTabs[0].id);
    }
  }, [availableTabs, activeTab, extractedTools]);

  const creatorRef = item?.shared_by?.referral_code || '';
  const signupTarget = isAuthenticated
    ? '/create'
    : `/register?utm_source=${kind === 'demo' ? 'onboarding_demo' : 'shared_sheet'}${
        creatorRef ? `&ref=${encodeURIComponent(creatorRef)}` : ''
      }&next=${encodeURIComponent('/create')}`;

  const handleShareThisPage = async () => {
    void triggerHaptic('light');
    void trackGrowthEvent('share_click', { refCode: creatorRef || undefined });
    const url = window.location.href;
    if (canUseNativeShare()) {
      await shareContent({
        title: item?.title || 'Cours partagé sur Sphera',
        url,
      });
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  const pageTitle = item ? `${item.title} — Sphera` : 'Cours partagé — Sphera';

  return (
    <div className="min-h-screen bg-sphera-bg text-white flex flex-col pb-24">
      <Helmet>
        <title>{pageTitle}</title>
        <meta
          name="description"
          content="Fiche de révision, quiz interactif, flashcards et podcast audio générés gratuitement sur Sphera."
        />
      </Helmet>

      {/* Top Viral Header */}
      <header className="sticky top-0 z-30 border-b border-sphera-border/80 bg-sphera-bg/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-3">
          <Link to={isAuthenticated ? '/app' : '/'} className="flex items-center gap-2.5 min-w-0">
            <img src="/sphera_logo.svg" alt="Sphera" className="w-7 h-7 shrink-0" />
            <span className="font-display font-bold text-base tracking-tight text-white">Sphera</span>
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-sphera-green/15 text-sphera-green border border-sphera-green/30">
              {kind === 'demo' ? 'Démo interactive · 0 quota' : 'Accès libre sans compte'}
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleShareThisPage()}
              className="h-9 px-3 rounded-xl bg-sphera-surface border border-sphera-border hover:border-sphera-green/50 text-xs font-medium text-white inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <CheckCircle className="w-4 h-4 text-sphera-green" weight="fill" />
                  <span>Copié</span>
                </>
              ) : (
                <>
                  <ShareNetwork className="w-4 h-4 text-sphera-green" />
                  <span className="hidden sm:inline">Partager</span>
                </>
              )}
            </button>

            <Link
              to={signupTarget}
              className="h-9 px-3.5 rounded-xl bg-sphera-green text-black font-semibold text-xs inline-flex items-center gap-1.5 hover:brightness-110 transition whitespace-nowrap"
            >
              <Sparkle className="w-3.5 h-3.5" weight="fill" />
              <span>{isAuthenticated ? 'Créer mon cours' : 'Essayer gratuit'}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-4 text-sphera-text-muted">
            <div className="w-8 h-8 rounded-full border-2 border-sphera-green/30 border-t-sphera-green animate-spin" />
            <p className="text-sm">Chargement du cours partagé…</p>
          </div>
        ) : error || !item ? (
          <div className="max-w-md mx-auto my-16 p-8 rounded-2xl border border-sphera-border bg-sphera-surface text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-sphera-surface-2 border border-sphera-border flex items-center justify-center mx-auto text-sphera-text-muted">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-white">Lien indisponible</h1>
            <p className="text-sm text-sphera-text-muted">
              {error || 'Ce cours n’est plus partagé publiquement.'}
            </p>
            <div className="pt-2 flex flex-col sm:flex-row gap-2 justify-center">
              <Link
                to="/demo"
                className="px-4 py-2.5 rounded-xl bg-sphera-surface-2 border border-sphera-border text-sm font-medium text-white hover:border-sphera-green/40 transition"
              >
                Voir un cours exemple
              </Link>
              <Link
                to={signupTarget}
                className="px-4 py-2.5 rounded-xl bg-sphera-green text-black text-sm font-semibold hover:brightness-110 transition"
              >
                Créer ma propre fiche
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Title & Attribution Header */}
            <div className="rounded-2xl border border-sphera-border bg-sphera-surface-2/80 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {item.subject?.name && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sphera-surface border border-sphera-border text-sphera-text-muted font-medium">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: item.subject.color || '#22C55E' }}
                    />
                    {item.subject.name}
                  </span>
                )}
                {item.shared_by?.name && kind !== 'demo' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sphera-green/10 text-sphera-green border border-sphera-green/25 font-medium">
                    Partagé par {item.shared_by.name}
                  </span>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-white leading-snug">
                    {item.title}
                  </h1>
                  <p className="text-xs sm:text-sm text-sphera-text-muted mt-1">
                    {kind === 'demo'
                      ? 'Exemple interactif généré par Sphera : lis la fiche, lance le quiz, retourne les flashcards ou écoute le podcast.'
                      : 'Révise ce cours librement sans compte. Crée le tien en 30s à partir d’un PDF ou d’une photo de cahier.'}
                  </p>
                </div>

                {!isAuthenticated && creatorRef && (
                  <Link
                    to={signupTarget}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sphera-green/15 border border-sphera-green/35 text-xs font-semibold text-sphera-green hover:bg-sphera-green/20 transition"
                  >
                    <span>🎁 +3 générations bonus offertes</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>

              {/* Tool Tabs */}
              {availableTabs.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pt-1 pb-0.5">
                  {availableTabs.map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-sphera-green text-black shadow-sm'
                            : 'bg-sphera-surface text-sphera-text-muted hover:text-white border border-sphera-border'
                        }`}
                      >
                        <Icon className="w-4 h-4" weight={active ? 'fill' : 'regular'} />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Active Study Tool Content */}
            <div className="rounded-2xl border border-sphera-border bg-sphera-surface p-4 sm:p-6">
              {activeTab === 'fiche' && Boolean(extractedTools.fiche) && (
                <FicheView content={extractedTools.fiche} sourceName={item.source_filename} />
              )}
              {activeTab === 'quiz' && Boolean(extractedTools.quiz) && (
                <QuizView
                  content={extractedTools.quiz}
                  sessionId={kind === 'demo' ? 'demo' : `public_${item.hash_id}`}
                />
              )}
              {activeTab === 'flashcards' && Boolean(extractedTools.flashcards) && (
                <FlashcardsView
                  content={extractedTools.flashcards}
                  sessionId={kind === 'demo' ? 'demo' : `public_${item.hash_id}`}
                />
              )}
              {activeTab === 'audio' && Boolean(extractedTools.audio) && (
                <AudioSummaryView
                  content={extractedTools.audio}
                  sessionId={kind === 'demo' ? 'demo' : `public_${item.hash_id}`}
                />
              )}
              {activeTab === 'mindmap' && Boolean(extractedTools.mindmap) && (
                <MindmapView
                  content={extractedTools.mindmap}
                  sessionId={kind === 'demo' ? 'demo' : `public_${item.hash_id}`}
                />
              )}
              {activeTab === 'annale' && Boolean(extractedTools.annale) && (
                <AnnaleView
                  annale={extractedTools.annale}
                  sourceName={item.source_filename}
                />
              )}
            </div>

            {/* End-of-page Viral Conversion Card */}
            <div className="rounded-2xl border border-sphera-green/30 bg-gradient-to-br from-sphera-green/10 via-sphera-surface-2 to-sphera-surface p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-sphera-green font-semibold">
                  <Sparkle className="w-3.5 h-3.5" weight="fill" />
                  10 générations gratuites chaque semaine
                </span>
                <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                  Transforme tes propres cours ou photos de cahier en 30 secondes
                </h2>
                <p className="text-xs sm:text-sm text-sphera-text-muted max-w-xl">
                  Importe un PDF WhatsApp, un polycopié ou une photo : Sphera te génère ta fiche, tes flashcards, ton quiz d’examen et ton podcast audio à écouter hors-ligne.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate(signupTarget)}
                  className="h-11 px-5 rounded-xl bg-sphera-green text-black font-semibold text-sm inline-flex items-center gap-2 hover:brightness-110 transition cursor-pointer"
                >
                  <span>{isAuthenticated ? 'Importer mon cours' : 'Créer ma fiche gratuite'}</span>
                  <ArrowRight className="w-4 h-4" weight="bold" />
                </button>
                <Link
                  to={`/download${creatorRef ? `?ref=${encodeURIComponent(creatorRef)}` : ''}`}
                  className="h-11 px-4 rounded-xl bg-sphera-surface border border-sphera-border hover:border-sphera-green/40 text-white font-medium text-sm inline-flex items-center gap-2 transition"
                >
                  <DownloadSimple className="w-4 h-4 text-sphera-green" />
                  <span>App Mobile</span>
                </Link>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Sticky Bottom Conversion Strip (for guests) */}
      {!isAuthenticated && item && (
        <div className="fixed bottom-0 inset-x-0 z-30 border-t border-sphera-border bg-sphera-bg/95 backdrop-blur-md px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-white truncate">
                Généré en 30s sur Sphera
              </p>
              <p className="text-[11px] text-sphera-text-muted truncate">
                {creatorRef
                  ? `🎁 +3 générations offertes avec le lien de ${item.shared_by.name}`
                  : '10 générations gratuites / semaine · PDF & photos de cahier'}
              </p>
            </div>
            <Link
              to={signupTarget}
              className="shrink-0 h-9 px-4 rounded-xl bg-sphera-green text-black font-semibold text-xs inline-flex items-center gap-1.5 hover:brightness-110 transition"
            >
              <span>Créer mon cours</span>
              <ArrowRight className="w-3.5 h-3.5" weight="bold" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
