// Force Vite HMR reload
import React, { Component, Suspense, lazy, useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation, Outlet } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { isNativePlatform } from '@cs/mobile';
import { isStandaloneMode } from './utils/platform';
import { useSpheraAuth } from './contexts/SpheraAuthContext';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import { SidebarLayout } from './components/layout/SidebarLayout';
import { AppUpdatePrompt } from './components/AppUpdatePrompt';
import { MobileExperiencePrompts } from './components/mobile/MobileExperiencePrompts';
import { PushSoftAskBanner } from './components/mobile/PushSoftAskBanner';
import { NativeMobileBridge } from './components/mobile/NativeMobileBridge';
import { podcastStore } from './utils/podcastPlayerStore';
import {
  captureAttributionFromUrl,
  claimStoredAttributionIfAuthenticated,
  getMyGrowthSummary,
  trackGrowthEvent,
} from './utils/growthAttribution';

const GuestResult = lazy(() => import('./pages/GuestResult'));
const SessionDetail = lazy(() => import('./pages/SessionDetail'));
const CreateSession = lazy(() => import('./pages/CreateSession'));
const ChatPage = lazy(() => import('./pages/ChatPage'));
const PlannerPage = lazy(() => import('./pages/PlannerPage'));
const SubjectsHubPage = lazy(() => import('./pages/SubjectsHubPage'));
const SubjectDetailPage = lazy(() => import('./pages/SubjectDetailPage'));
const Pricing = lazy(() => import('./pages/Pricing'));
const Blogs = lazy(() => import('./pages/Blogs'));
const BlogDetail = lazy(() => import('./pages/BlogDetail'));
const Privacy = lazy(() => import('./pages/Privacy'));
const Terms = lazy(() => import('./pages/Terms'));
const LegalNotice = lazy(() => import('./pages/LegalNotice'));
const TermsOfSale = lazy(() => import('./pages/TermsOfSale'));
const SpheraLiveShowcase = lazy(() => import('./pages/SpheraLiveShowcase'));
const QuizLiveHome = lazy(() => import('./pages/QuizLiveHome'));
const QuizLiveHost = lazy(() => import('./pages/QuizLiveHost'));
const QuizLiveJoin = lazy(() => import('./pages/QuizLiveJoin'));
const QuizLiveChallenge = lazy(() => import('./pages/QuizLiveChallenge'));
const OpenResourceHandoff = lazy(() => import('./pages/OpenResourceHandoff'));
const DownloadApp = lazy(() => import('./pages/DownloadApp'));
const PublicSharedView = lazy(() => import('./pages/PublicSharedView'));

function RouteLoader() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
      <div className="w-7 h-7 rounded-full border-2 border-sphera-green/30 border-t-sphera-green animate-spin" />
      <span className="text-xs text-sphera-text-muted">Chargement…</span>
    </div>
  );
}

const NON_STUDY_AUDIO_ROUTES = new Set([
  '/',
  '/login',
  '/register',
  '/live/host',
  '/live/join',
  '/result',
]);

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    if (NON_STUDY_AUDIO_ROUTES.has(pathname)) {
      podcastStore.close();
    }
  }, [pathname]);

  return null;
}

function GrowthAttributionTracker() {
  const location = useLocation();
  const { isAuthenticated, user } = useSpheraAuth();

  // Capture ?ref= & ?utm_* on any navigation and log a deduplicated visit event
  useEffect(() => {
    const captured = captureAttributionFromUrl();
    if (
      captured?.refCode ||
      captured?.utmSource ||
      location.pathname === '/' ||
      location.pathname === '/download'
    ) {
      void trackGrowthEvent('visit', { path: location.pathname });
    }
  }, [location.pathname, location.search]);

  // Claim stored attribution and warm the user's personal referral code once signed in
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    void claimStoredAttributionIfAuthenticated(user.id);
    void getMyGrowthSummary();
  }, [isAuthenticated, user?.id]);

  return null;
}

function SSOCatcher() {
  const navigate = useNavigate();
  const { setUser } = useSpheraAuth();
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const ssoCode = searchParams.get('sso_code');
    if (!ssoCode) return;

    const landedPath = window.location.pathname;
    const landedHash = window.location.hash;

    // Clean URL immediately so the single-use code is stripped from history
    searchParams.delete('sso_code');
    const remaining = searchParams.toString();
    const nextRelativeUrl = `${landedPath}${remaining ? `?${remaining}` : ''}${landedHash}`;
    if (window.history.replaceState) {
      window.history.replaceState({}, document.title, nextRelativeUrl);
    }

    const destination =
      landedPath && landedPath !== '/' && landedPath !== '/login' && landedPath !== '/register'
        ? nextRelativeUrl
        : '/app';

    let cancelled = false;
    import('./services/spheraApi').then(async ({ exchangeSsoCode, getCurrentUser }) => {
      try {
        await exchangeSsoCode(ssoCode);
        const u = await getCurrentUser();
        if (!cancelled && u) {
          setUser(u);
        }
      } catch {
        // Code invalid or expired — fall through cleanly
      } finally {
        if (!cancelled) {
          navigate(destination, { replace: true });
        }
      }
    });

    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useSpheraAuth();
  const location = useLocation();
  const hasPendingSso = new URLSearchParams(location.search).has('sso_code');

  if (isLoading || hasPendingSso) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6">
        <div className="flex items-center justify-center relative overflow-hidden">
          <img
            src="/sphera_logo.svg"
            alt="Sphera"
            className="w-20 h-auto animate-[spin_3s_linear_infinite] relative z-10"
          />
        </div>
        <p className="text-sphera-text-muted text-sm font-medium tracking-wide animate-pulse">
          Initialisation...
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    const nextPath = `${location.pathname}${location.search}${location.hash}`;
    const loginUrl =
      nextPath && nextPath !== '/' && nextPath !== '/app'
        ? `/login?next=${encodeURIComponent(nextPath)}`
        : '/login';
    return <Navigate to={loginUrl} replace />;
  }
  return <>{children}</>;
}

class AppErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown) {
    const message = error instanceof Error ? error.message : String(error || 'Erreur inattendue');
    return { hasError: true, message };
  }

  componentDidCatch(error: unknown) {
    console.error('[sphera] Uncaught render error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-sphera-bg text-white flex flex-col items-center justify-center p-6 text-center gap-4">
          <img src="/sphera_logo.svg" alt="Sphera" className="w-14 h-auto" />
          <h1 className="font-display text-xl font-bold">Une erreur est survenue</h1>
          <p className="text-xs text-sphera-text-muted max-w-sm leading-relaxed">
            Sphera a rencontré un problème d&apos;affichage. Clique ci-dessous pour relancer l&apos;application.
          </p>
          {this.state.message && (
            <code className="text-[11px] font-mono text-zinc-400 bg-sphera-surface border border-sphera-border rounded-lg px-3 py-1.5 max-w-sm break-words">
              {this.state.message}
            </code>
          )}
          <button
            type="button"
            onClick={() => window.location.replace('/login')}
            className="sphera-primary-btn text-sm px-6 py-2.5 cursor-pointer"
          >
            Relancer Sphera
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Inside the native mobile APK or installed PWA, users already chose Sphera:
 * send them directly to `/app` (if logged in) or `/login` (if logged out)
 * instead of showing the marketing landing page.
 */
function HomeRoute() {
  const { isAuthenticated, isLoading } = useSpheraAuth();
  const isAppShell = isNativePlatform() || isStandaloneMode();

  if (!isAppShell) {
    return <Landing />;
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-sphera-bg flex flex-col items-center justify-center gap-5">
        <img src="/sphera_logo.svg" alt="Sphera" className="w-16 h-auto animate-pulse" />
      </div>
    );
  }

  return <Navigate to={isAuthenticated ? '/app' : '/login'} replace />;
}

export default function App() {
  return (
    <AppErrorBoundary>
    <div className="flex flex-col min-h-screen">
      <ScrollToTop />
      {/* SEO meta tags */}
      <Helmet>
        <title>Sphera — Fiches, Corrigés d’Examens & Quiz IA · CampusSphere</title>
        <meta
          name="description"
          content="Sphera transforme tes cours en fiches par chapitres, corrigés d’examens, quiz d’entraînement, cartes mémoire, cours en audio et sessions Sphera Live."
        />
        <link rel="canonical" href="https://sphera.campussphere.app/" />
        <meta property="og:title" content="Sphera — Fiches, Corrigés d’Examens & Quiz IA · CampusSphere" />
        <meta
          property="og:description"
          content="Fiches de cours, corrigés d’examens, quiz, cartes mémoire, cours en audio et Sphera Live — 10 générations offertes / semaine."
        />
        <meta property="og:url" content="https://sphera.campussphere.app/" />
        <meta property="og:type" content="website" />
        <meta property="og:image" content="https://sphera.campussphere.app/sphera_preview.png" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Sphera — Assistante IA de Révision · CampusSphere" />
        <meta
          name="twitter:description"
          content="Ton assistante IA pour réviser, générer des quiz, flashcards, corriger d’anciennes épreuves et jouer sur Sphera Live."
        />
        <meta name="twitter:image" content="https://sphera.campussphere.app/sphera_preview.png" />
      </Helmet>
      <GrowthAttributionTracker />
      <SSOCatcher />
      <NativeMobileBridge />
      <AppUpdatePrompt />
      <MobileExperiencePrompts />
      <PushSoftAskBanner />
      <div className="flex-1">
        <Suspense fallback={<RouteLoader />}>
        <Routes>
          {/* Public */}
          <Route path="/" element={<HomeRoute />} />
          <Route path="/download" element={<DownloadApp />} />
          <Route path="/demo" element={<PublicSharedView kind="demo" />} />
          <Route path="/s/:id" element={<PublicSharedView kind="session" />} />
          <Route path="/a/:id" element={<PublicSharedView kind="annale" />} />
          <Route path="/sphera-live" element={<SpheraLiveShowcase />} />
          <Route path="/pricing" element={<Pricing />} />
          <Route path="/blogs" element={<Blogs />} />
          <Route path="/blogs/:slug" element={<BlogDetail />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/legal-notice" element={<LegalNotice />} />
          <Route path="/mentions-legales" element={<Navigate to="/legal-notice" replace />} />
          <Route path="/terms-of-sale" element={<TermsOfSale />} />
          <Route path="/cgv" element={<Navigate to="/terms-of-sale" replace />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/result" element={<GuestResult />} />
          {/* Protected */}
          <Route element={<ProtectedRoute><SidebarLayout /></ProtectedRoute>}> 
            <Route path="/app" element={<Dashboard />} />
            <Route path="/dashboard" element={<Navigate to="/app" replace />} />
            <Route path="/plan" element={<PlannerPage />} />
            <Route path="/subjects" element={<SubjectsHubPage />} />
            <Route path="/subjects/:id" element={<SubjectDetailPage />} />
            <Route path="/chat" element={<ChatPage />} />
            <Route path="/chat/:threadId" element={<ChatPage />} />
            <Route path="/create" element={<CreateSession />} />
            <Route path="/open-resource" element={<OpenResourceHandoff />} />
            <Route path="/sessions/:id" element={<SessionDetail type="session" />} />
            <Route path="/annales/:id" element={<SessionDetail type="annale" />} />
            <Route path="/live" element={<QuizLiveHome />} />
          </Route>
          
          {/* Sphera Live Fullscreen Routes */}
          <Route element={<ProtectedRoute><Outlet /></ProtectedRoute>}>
            <Route path="/live/host" element={<QuizLiveHost />} />
          </Route>
          <Route path="/live/join" element={<QuizLiveJoin />} />
          <Route path="/live/challenge/:roomCode" element={<QuizLiveChallenge />} />
          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </div>
    </div>
    </AppErrorBoundary>
  );
}
