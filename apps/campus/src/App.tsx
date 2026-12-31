import React, { lazy, Suspense, useEffect } from "react";
import { Helmet } from "react-helmet-async";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AppLayout } from "./components/layout/AppLayout";
import { RequireAdminRole } from "./components/auth/RequireAdminRole";
import { AdminLayout } from "./admin/components/AdminLayout";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { getProfilePath, type AccountCapabilities } from "./config/accountCapabilities";
import { useAccountCapabilities } from "./hooks/useAccountCapabilities";
import { Spinner as Loader2 } from "@phosphor-icons/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { GlobalErrorBoundary } from "./components/errors/GlobalErrorBoundary";
import { getCampusStatus } from "./services/api";
import { UploadQueueProvider } from "./contexts/UploadQueueContext";
import { DownloadQueueProvider } from "./contexts/DownloadQueueContext";
import { UploadProgressDock } from "./components/upload/UploadProgressDock";
import { AppUpdatePrompt } from "./components/shared/AppUpdatePrompt";
import { CampusNativeBridge } from "./components/mobile/CampusNativeBridge";
import { CampusMobilePrompts } from "./components/mobile/CampusMobilePrompts";
import { isNativePlatform } from "@cs/mobile";

// Lazy loaded pages
const Landing = lazy(() => import("./pages/public/Landing").then(m => ({ default: m.Landing })));
const Login = lazy(() => import("./pages/public/Login").then(m => ({ default: m.Login })));
const Register = lazy(() => import("./pages/public/Register").then(m => ({ default: m.Register })));
const Home = lazy(() => import("./pages/Home").then(m => ({ default: m.Home })));
const Profile = lazy(() => import("./pages/Profile").then(m => ({ default: m.Profile })));
const Messages = lazy(() => import("./pages/Messages").then(m => ({ default: m.Messages })));
const Settings = lazy(() => import("./pages/Settings").then(m => ({ default: m.Settings })));
const NotFound = lazy(() => import("./pages/NotFound"));
const Notifications = lazy(() => import("./pages/Notifications").then(m => ({ default: m.Notifications })));
const SearchResults = lazy(() => import("./pages/SearchResults").then(m => ({ default: m.SearchResults })));
const EditProfile = lazy(() => import("./pages/EditProfile").then(m => ({ default: m.EditProfile })));
const SavedItems = lazy(() => import("./pages/SavedItems").then(m => ({ default: m.SavedItems })));
const Resources = lazy(() => import("./pages/Resources").then(m => ({ default: m.Resources })));
const ResourceDetailRoute = lazy(() => import("./pages/ResourceDetailRoute").then(m => ({ default: m.ResourceDetailRoute })));
const PostDetail = lazy(() => import("./pages/PostDetail").then(m => ({ default: m.PostDetail })));
const Spheres = lazy(() => import("./pages/Spheres").then(m => ({ default: m.Spheres })));
const SphereDetail = lazy(() => import("./pages/SphereDetail").then(m => ({ default: m.SphereDetail })));
const Events = lazy(() => import("./pages/Events").then(m => ({ default: m.Events })));
const EventDetail = lazy(() => import("./pages/EventDetail").then(m => ({ default: m.EventDetail })));
const EventCreate = lazy(() => import("./pages/EventCreate").then(m => ({ default: m.EventCreate })));
const EventEdit = lazy(() => import("./pages/EventEdit").then(m => ({ default: m.EventEdit })));
const AdminPanelRouter = lazy(() => import("./pages/admin/AdminPanelRouter").then(m => ({ default: m.AdminPanelRouter })));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard").then(m => ({ default: m.AdminDashboard })));
const About = lazy(() => import("./pages/public/About").then(m => ({ default: m.About })));
const Contact = lazy(() => import("./pages/public/Contact").then(m => ({ default: m.Contact })));
const DownloadApp = lazy(() => import("./pages/public/DownloadApp").then(m => ({ default: m.DownloadApp })));
const FAQ = lazy(() => import("./pages/public/FAQ").then(m => ({ default: m.FAQ })));
const ForgotPassword = lazy(() => import("./pages/public/ForgotPassword").then(m => ({ default: m.ForgotPassword })));
const ResetPassword = lazy(() => import("./pages/public/ResetPassword").then(m => ({ default: m.ResetPassword })));
const AuthCallback = lazy(() => import("./pages/public/AuthCallback").then(m => ({ default: m.AuthCallback })));
const Onboarding = lazy(() => import("./pages/public/Onboarding").then(m => ({ default: m.Onboarding })));
const Privacy = lazy(() => import("./pages/public/Privacy").then(m => ({ default: m.Privacy })));
const Terms = lazy(() => import("./pages/public/Terms").then(m => ({ default: m.Terms })));
const Connections = lazy(() => import("./pages/Connections").then(m => ({ default: m.Connections })));
const MobileMenu = lazy(() => import("./pages/MobileMenu").then(m => ({ default: m.MobileMenu })));
const SpheraSSORedirect = lazy(() => import("./sphera/pages/SpheraSSORedirect").then(m => ({ default: m.SpheraSSORedirect })));
const SSOBridge = lazy(() => import("./pages/sso/SSOBridge").then(m => ({ default: m.SSOBridge })));
const SSOPopup = lazy(() => import("./pages/sso/SSOPopup").then(m => ({ default: m.SSOPopup })));
const CommunityGuidelines = lazy(() => import("./pages/public/CommunityGuidelines").then(m => ({ default: m.CommunityGuidelines })));
const Copyright = lazy(() => import("./pages/public/Copyright").then(m => ({ default: m.Copyright })));
const CookiePolicy = lazy(() => import("./pages/public/CookiePolicy").then(m => ({ default: m.CookiePolicy })));
const DataDeletion = lazy(() => import("./pages/public/DataDeletion").then(m => ({ default: m.DataDeletion })));
const LegalNotice = lazy(() => import("./pages/public/LegalNotice").then(m => ({ default: m.LegalNotice })));
const TermsOfSale = lazy(() => import("./pages/public/TermsOfSale").then(m => ({ default: m.TermsOfSale })));
const CampusUnlock = lazy(() => import("./pages/public/CampusUnlock").then(m => ({ default: m.CampusUnlock })));
const Policies = lazy(() => import("./pages/public/Policies").then(m => ({ default: m.Policies })));
const ImpactScoreInfo = lazy(() => import("./pages/public/ImpactScoreInfo").then(m => ({ default: m.ImpactScoreInfo })));
const Forbidden = lazy(() => import("./pages/public/Forbidden"));
const AdminDashboardPage = lazy(() => import("./admin/pages/AdminDashboardPage").then(m => ({ default: m.AdminDashboardPage })));
const AdminUsersPage = lazy(() => import("./admin/pages/AdminUsersPage").then(m => ({ default: m.AdminUsersPage })));
const AdminSpheresPage = lazy(() => import("./admin/pages/AdminSpheresPage").then(m => ({ default: m.AdminSpheresPage })));
const AdminModerationPage = lazy(() => import("./admin/pages/AdminModerationPage").then(m => ({ default: m.AdminModerationPage })));
const AdminResourcesPage = lazy(() => import("./admin/pages/AdminResourcesPage").then(m => ({ default: m.AdminResourcesPage })));
const AdminLogsPage = lazy(() => import("./admin/pages/AdminLogsPage").then(m => ({ default: m.AdminLogsPage })));
const AdminVerificationPage = lazy(() => import("./admin/pages/AdminVerificationPage").then(m => ({ default: m.AdminVerificationPage })));
const AdminContactMessagesPage = lazy(() => import("./admin/pages/AdminContactMessagesPage").then(m => ({ default: m.AdminContactMessagesPage })));
const AdminSpheraPage = lazy(() => import("./admin/pages/AdminSpheraPage").then(m => ({ default: m.AdminSpheraPage })));
const AdminAmbassadorsPage = lazy(() => import("./admin/pages/AdminAmbassadorsPage").then(m => ({ default: m.AdminAmbassadorsPage })));
const AdminMarketingHubPage = lazy(() => import("./admin/pages/AdminMarketingHubPage").then(m => ({ default: m.AdminMarketingHubPage })));
const AdminPartnersPage = lazy(() => import("./admin/pages/AdminPartnersPage").then(m => ({ default: m.AdminPartnersPage })));
const BecomePartner = lazy(() => import("./pages/public/BecomePartner").then(m => ({ default: m.BecomePartner })));
const PartnerRegister = lazy(() => import("./pages/public/PartnerRegister").then(m => ({ default: m.PartnerRegister })));
const PartnerLogin = lazy(() => import("./pages/public/PartnerLogin").then(m => ({ default: m.PartnerLogin })));
const PartnersDirectory = lazy(() => import("./pages/PartnersDirectory").then(m => ({ default: m.PartnersDirectory })));
const PartnerProfile = lazy(() => import("./pages/PartnerProfile").then(m => ({ default: m.PartnerProfile })));

const PageLoader = () => (
  <div className="min-h-screen w-full flex items-center justify-center bg-background">
    <div className="flex flex-col items-center gap-4">
      <div className="relative">
        <img src="/CS.svg" alt="Loading..." className="h-16 w-16 animate-pulse" />
        <div className="absolute inset-0 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
      </div>
      <p className="text-sm font-medium text-muted-foreground animate-pulse">
        Chargement...
      </p>
    </div>
  </div>
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 30 * 60 * 1000,
      refetchOnWindowFocus: false,
      refetchOnMount: false,
      retry: 1,
    },
  },
});

const CampusGate = ({ children, university }: { children: React.ReactNode; university: string }) => {
  const { data: campusStatus, isLoading, isError } = useQuery({
    queryKey: ["campus-status", university],
    queryFn: () => getCampusStatus(university),
    staleTime: 60 * 1000,
  });

  if (isLoading) {
    return <PageLoader />;
  }

  // Non-pilot campuses are locked by default unless explicitly confirmed open
  if (isError || !campusStatus || !campusStatus.isOpen) {
    return <Navigate to={`/campus-unlock?campus=${encodeURIComponent(university)}`} replace />;
  }

  return <>{children}</>;
};

const Protected = ({ children, requireCompleteProfile = true }: { children: React.ReactNode, requireCompleteProfile?: boolean }) => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const capabilities = useAccountCapabilities();
  const location = useLocation();

  if (isLoading) {
    return <PageLoader />;
  }

  if (!isAuthenticated) return <Navigate to="/login" replace />;

  const isPartner = capabilities.kind === "partner";

  if (!isPartner && requireCompleteProfile && user && (!user.is_profile_complete || !user.university)) {
    return <Navigate to="/onboarding" replace />;
  }

  // Campus unlock waitlist: Non-pilot universities stay locked until 50 registered
  if (!isPartner && user && location.pathname !== "/campus-unlock" && location.pathname !== "/onboarding") {
    const rawUniversity = (user.university || "").toLowerCase().trim();
    if (!rawUniversity) {
      return <Navigate to="/onboarding" replace />;
    }
    const isPilot = rawUniversity === "iuc" || rawUniversity.includes("côte") || rawUniversity.includes("cote");
    if (!isPilot) {
      return <CampusGate university={rawUniversity}>{children}</CampusGate>;
    }
  }

  return children;
};

interface RequireCapabilityProps {
  check: (capabilities: AccountCapabilities) => boolean;
  fallback?: string | ((capabilities: AccountCapabilities, user: ReturnType<typeof useAuth>["user"]) => string);
  children: React.ReactNode;
}

const RequireCapability = ({ check, fallback = "/", children }: RequireCapabilityProps) => {
  const { user, isLoading } = useAuth();
  const capabilities = useAccountCapabilities();

  if (isLoading) {
    return <PageLoader />;
  }

  if (!check(capabilities)) {
    const target = typeof fallback === "function" ? fallback(capabilities, user) : fallback;
    return <Navigate to={target} replace />;
  }

  return <>{children}</>;
};

const HomeOrLanding = () => {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <PageLoader />;
  if (isAuthenticated) {
    return (
      <Protected>
        <AppLayout>
          <Home />
        </AppLayout>
      </Protected>
    );
  }
  if (isNativePlatform()) {
    return <Navigate to="/login" replace />;
  }
  return <Landing />;
};

const LegacyCsIncRedirect = () => {
  const { pathname, search, hash } = useLocation();
  const nextPath = pathname.replace(/^\/cs-inc(?=\/|$)/, "/cs") || "/cs";
  return <Navigate to={`${nextPath}${search}${hash}`} replace />;
};

const ResourceDownloadSync = (): null => {
  useEffect(() => {
    const bumpResource = (item: any, targetId: string) => {
      if (!item || typeof item !== "object") return item;
      if (String(item.id) !== targetId) return item;
      const current = Number(
        item.downloadCount ?? item.download_count ?? item.downloads_count ?? item.stats?.downloads ?? 0
      );
      const next = (Number.isFinite(current) ? current : 0) + 1;
      return {
        ...item,
        downloadCount: next,
        download_count: next,
        stats: item.stats ? { ...item.stats, downloads: next } : { downloads: next },
      };
    };

    const handler = (event: Event) => {
      const resourceId = String((event as CustomEvent<{ resourceId?: string }>).detail?.resourceId ?? "");
      if (!resourceId) return;

      const listKeys: readonly (readonly unknown[])[] = [
        ["resources"],
        ["home", "recent-resources"],
        ["saved-resources"],
        ["search-discovery-resources"],
      ];

      for (const queryKey of listKeys) {
        queryClient.setQueryData(queryKey, (old: any) => {
          if (Array.isArray(old)) {
            return old.map((item) => bumpResource(item, resourceId));
          }
          if (old && Array.isArray(old.data)) {
            return { ...old, data: old.data.map((item: any) => bumpResource(item, resourceId)) };
          }
          return old;
        });
      }

      queryClient.setQueriesData({ queryKey: ["profile-resources"] }, (old: any) =>
        Array.isArray(old) ? old.map((item) => bumpResource(item, resourceId)) : old
      );

      queryClient.setQueryData(["resource", resourceId], (old: any) =>
        old ? bumpResource(old, resourceId) : old
      );

      queryClient.setQueriesData({ queryKey: ["search"] }, (old: any) => {
        if (!old?.search?.data?.resources || !Array.isArray(old.search.data.resources)) return old;
        return {
          ...old,
          search: {
            ...old.search,
            data: {
              ...old.search.data,
              resources: old.search.data.resources.map((item: any) => bumpResource(item, resourceId)),
            },
          },
        };
      });
    };

    window.addEventListener("resource-downloaded", handler);
    return () => window.removeEventListener("resource-downloaded", handler);
  }, []);

  return null;
};

const ScrollToTop = (): null => {
  const { pathname } = useLocation();
  const { isAuthenticated } = useAuth();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    const isPublic = pathname === '/cs' || pathname.startsWith('/cs/') || pathname === '/download' || pathname === '/login' || pathname === '/register' || pathname === '/partners/login' || pathname === '/partners/register' || pathname === '/become-partner' || pathname === '/forgot-password' || pathname === '/reset-password' || pathname === '/onboarding' || pathname === '/campus-unlock' || (!isAuthenticated && pathname === '/');
    if (isPublic) {
      document.documentElement.classList.remove("dark");
    } else {
      try {
        const storedTheme = localStorage.getItem("theme");
        const shouldBeDark =
          storedTheme === "dark" ||
          (!storedTheme && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
        document.documentElement.classList.toggle("dark", Boolean(shouldBeDark));
      } catch {
        // ignore storage access errors
      }
    }
  }, [pathname, isAuthenticated]);
  return null;
};

const App = (): React.ReactElement => (
  <GlobalErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <UploadQueueProvider>
        <DownloadQueueProvider>
          <Helmet>
          <title>CampusSphere - Le réseau social qui connecte les étudiants</title>
          <meta name="description" content="CampusSphere est le réseau social moderne dédié aux étudiants. Connectez-vous, partagez et grandissez avec la communauté." />
          <link rel="canonical" href="https://campussphere.app/" />
        </Helmet>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <CampusNativeBridge />
          <CampusMobilePrompts />
          <ResourceDownloadSync />
          <ScrollToTop />
          <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* Auth routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/register/complete" element={<Navigate to="/onboarding" replace />} />
            <Route path="/complete-profile" element={<Navigate to="/onboarding" replace />} />
            <Route path="/onboarding" element={
              <Protected requireCompleteProfile={false}>
                <Onboarding />
              </Protected>
            } />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/campus-unlock" element={<CampusUnlock />} />

            {/* SSO endpoints for Sphera cross-app authentication */}
            <Route path="/sso/bridge" element={<SSOBridge />} />
            <Route path="/sso/popup" element={<SSOPopup />} />

            {/* Root: Landing for guests/crawlers, Home for authenticated members */}
            <Route path="/" element={<HomeOrLanding />} />
            <Route path="/home" element={<Navigate to="/" replace />} />
            <Route path="/profile" element={
              <Protected>
                <AppLayout>
                  <Profile />
                </AppLayout>
              </Protected>
            } />
            <Route path="/profile/edit" element={
              <Protected>
                <RequireCapability
                  check={(c) => c.modules.profileEdit}
                  fallback={(_c, user) => getProfilePath(user)}
                >
                  <AppLayout>
                    <EditProfile />
                  </AppLayout>
                </RequireCapability>
              </Protected>
            } />
            <Route path="/profile/:username" element={
              <Protected>
                <AppLayout>
                  <Profile />
                </AppLayout>
              </Protected>
            } />
            <Route path="/partners/register" element={<PartnerRegister />} />
            <Route path="/partners/login" element={<PartnerLogin />} />
            <Route path="/partners" element={
              <AppLayout>
                <PartnersDirectory />
              </AppLayout>
            } />
            <Route path="/partners/:slug" element={
              <AppLayout>
                <PartnerProfile />
              </AppLayout>
            } />
            <Route path="/profile/partner/:slug" element={
              <AppLayout>
                <PartnerProfile />
              </AppLayout>
            } />
            <Route path="/profile/impact-partner/:slug" element={
              <AppLayout>
                <PartnerProfile />
              </AppLayout>
            } />
            <Route path="/partner/:slug" element={
              <AppLayout>
                <PartnerProfile />
              </AppLayout>
            } />
            <Route path="/messages" element={
              <Protected>
                <AppLayout>
                  <Messages />
                </AppLayout>
              </Protected>
            } />
            <Route path="/messages/:conversationId" element={
              <Protected>
                <AppLayout>
                  <Messages />
                </AppLayout>
              </Protected>
            } />
            <Route path="/settings" element={
              <Protected>
                <AppLayout>
                  <Settings />
                </AppLayout>
              </Protected>
            } />
            <Route path="/notifications" element={
              <Protected>
                <RequireCapability check={(c) => c.modules.notifications}>
                  <AppLayout>
                    <Notifications />
                  </AppLayout>
                </RequireCapability>
              </Protected>
            } />
            <Route path="/search" element={
              <Protected>
                <AppLayout>
                  <SearchResults />
                </AppLayout>
              </Protected>
            } />
            <Route path="/saved" element={
              <Protected>
                <RequireCapability check={(c) => c.modules.savedItems}>
                  <AppLayout>
                    <SavedItems />
                  </AppLayout>
                </RequireCapability>
              </Protected>
            } />
            <Route path="/resources" element={
              <Protected>
                <RequireCapability check={(c) => c.modules.resources}>
                  <AppLayout>
                    <Resources />
                  </AppLayout>
                </RequireCapability>
              </Protected>
            } />
            <Route path="/resources/:id" element={
              <RequireCapability check={(c) => c.modules.resources}>
                <AppLayout>
                  <ResourceDetailRoute />
                </AppLayout>
              </RequireCapability>
            } />
            <Route path="/posts/:id" element={
              <AppLayout>
                <PostDetail />
              </AppLayout>
            } />
            <Route path="/spheres" element={
              <Protected>
                <AppLayout>
                  <Spheres />
                </AppLayout>
              </Protected>
            } />
            <Route path="/spheres/:id" element={
              <Protected>
                <AppLayout>
                  <SphereDetail />
                </AppLayout>
              </Protected>
            } />
            <Route path="/events" element={
              <Protected>
                <AppLayout>
                  <Events />
                </AppLayout>
              </Protected>
            } />
            <Route path="/events/create" element={
              <Protected>
                <AppLayout>
                  <EventCreate />
                </AppLayout>
              </Protected>
            } />
            <Route path="/events/:id" element={
              <Protected>
                <AppLayout>
                  <EventDetail />
                </AppLayout>
              </Protected>
            } />
            <Route path="/events/:id/edit" element={
              <Protected>
                <AppLayout>
                  <EventEdit />
                </AppLayout>
              </Protected>
            } />
            <Route path="/connections" element={
              <Protected>
                <RequireCapability check={(c) => c.modules.connections}>
                  <AppLayout>
                    <Connections />
                  </AppLayout>
                </RequireCapability>
              </Protected>
            } />
            {/* ─── Mobile Menu ─── */}
            <Route path="/menu" element={
              <AppLayout>
                <MobileMenu />
              </AppLayout>
            } />

            {/* ─── Sphera SSO Direct Redirect ─── */}
            <Route path="/sphera" element={<Protected><RequireCapability check={(c) => c.modules.spheraSso}><SpheraSSORedirect /></RequireCapability></Protected>} />
            <Route path="/sphera/sso" element={<Protected><RequireCapability check={(c) => c.modules.spheraSso}><SpheraSSORedirect /></RequireCapability></Protected>} />
            <Route path="/sphera/*" element={<Protected><RequireCapability check={(c) => c.modules.spheraSso}><SpheraSSORedirect /></RequireCapability></Protected>} />

            {/* Rétrocompatibilité : anciennes URLs → nouvelles */}
            <Route path="/study-sessions" element={<Protected><RequireCapability check={(c) => c.modules.spheraSso}><SpheraSSORedirect /></RequireCapability></Protected>} />
            <Route path="/study-sessions/:id" element={<Protected><RequireCapability check={(c) => c.modules.spheraSso}><SpheraSSORedirect /></RequireCapability></Protected>} />

            {/* Admin routes - v2 panel */}
            <Route path="/admin" element={
              <Protected>
                <RequireAdminRole>
                  <Navigate to="/admin/dashboard" replace />
                </RequireAdminRole>
              </Protected>
            } />
            <Route path="/admin/*" element={
              <Protected>
                <RequireAdminRole>
                  <AdminLayout />
                </RequireAdminRole>
              </Protected>
            }>
              <Route path="dashboard" element={<AdminDashboardPage />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="partners" element={<AdminPartnersPage />} />
              <Route path="verification" element={<AdminVerificationPage />} />
              <Route path="spheres" element={<AdminSpheresPage />} />
              <Route path="moderation" element={<AdminModerationPage />} />
              <Route path="resources" element={<AdminResourcesPage />} />
              <Route path="sphera" element={<AdminSpheraPage />} />
              <Route path="ambassadors" element={<AdminAmbassadorsPage />} />
              <Route path="marketing" element={<AdminMarketingHubPage />} />
              <Route path="logs" element={<AdminLogsPage />} />
              <Route path="contact" element={<AdminContactMessagesPage />} />
              <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
            </Route>

            {/* Legacy admin route */}
            <Route path="/cs/private/admin" element={
              <Protected>
                <RequireAdminRole>
                  <AdminDashboard />
                </RequireAdminRole>
              </Protected>
            } />

            {/* Public pages */}
            <Route path="/cs" element={<Landing />} />
            <Route path="/download" element={<DownloadApp />} />
            <Route path="/cs/download" element={<DownloadApp />} />
            <Route path="/cs/about" element={<About />} />
            <Route path="/become-partner" element={<BecomePartner />} />
            <Route path="/cs/become-partner" element={<BecomePartner />} />
            <Route path="/cs/impact-score" element={<ImpactScoreInfo />} />
            <Route path="/impact-score" element={<Navigate to="/cs/impact-score" replace />} />
            <Route path="/contact" element={<Navigate to="/cs/contact" replace />} />
            <Route path="/cs/contact" element={<Contact />} />
            <Route path="/cs/faq" element={<FAQ />} />
            <Route path="/cs/policies" element={<Policies />} />
            <Route path="/cs/policies/privacy" element={<Privacy />} />
            <Route path="/cs/policies/terms" element={<Terms />} />
            <Route path="/cs/policies/community-guidelines" element={<CommunityGuidelines />} />
            <Route path="/cs/policies/copyright" element={<Copyright />} />
            <Route path="/cs/policies/cookiepolicy" element={<CookiePolicy />} />
            <Route path="/cs/policies/cookie-policy" element={<Navigate to="/cs/policies/cookiepolicy" replace />} />
            <Route path="/cs/policies/datadeletion" element={<DataDeletion />} />
            <Route path="/cs/policies/legal-notice" element={<LegalNotice />} />
            <Route path="/cs/policies/mentions-legales" element={<LegalNotice />} />
            <Route path="/cs/policies/terms-of-sale" element={<TermsOfSale />} />
            <Route path="/cs/policies/cgv" element={<TermsOfSale />} />

            {/* Rétrocompatibilité SEO & liens existants : /cs-inc/* → /cs/* */}
            <Route path="/cs-inc" element={<LegacyCsIncRedirect />} />
            <Route path="/cs-inc/*" element={<LegacyCsIncRedirect />} />

            <Route path="/403" element={<Forbidden />} />

            {/* 404 */}
            <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
        {!isNativePlatform() && <SpeedInsights />}
        <UploadProgressDock />
        <AppUpdatePrompt />
      </TooltipProvider>
      </DownloadQueueProvider>
      </UploadQueueProvider>
    </AuthProvider>
  </QueryClientProvider>
</GlobalErrorBoundary>
);

export default App;
