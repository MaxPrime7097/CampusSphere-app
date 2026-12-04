import { CreatePost } from "@/components/feed/CreatePost";
import { PostCard } from "@/components/feed/PostCard";
import { FriendSuggestions } from "@/components/feed/FriendSuggestions";
import { ResourceFeedCard } from "@/components/feed/ResourceFeedCard";
import { EventFeedCard } from "@/components/feed/EventFeedCard";
import { FeedSidebar } from "@/components/layout/FeedSidebar";
import { WelcomeTeamModal } from "@/components/onboarding/WelcomeTeamModal";
import { FeedVerificationBanner } from "@/components/feed/FeedVerificationBanner";
import { FeedCertificationModal } from "@/components/feed/FeedCertificationModal";
import { useIsMobile } from "@/hooks/use-mobile";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { useState, useEffect, useMemo, Suspense, lazy } from "react";
import { listPosts, listSpheres, listResources } from "@/services/api";
import { getEvents } from "@/services/eventService";
import { Button } from "@/components/ui/button";
import { House as HomeIcon, ArrowClockwise as RefreshCw, Spinner as Loader2 } from "@phosphor-icons/react";
import { useToast } from "@/hooks/use-toast";
import { mapPostToCard } from "@/lib/postCardMapper";
import { PostSkeleton } from "@/components/ui/skeletons";
import { EmptyState } from "@/components/ui/empty-state";
import ModalLoadingFallback from "@/components/shared/ModalLoadingFallback";
import { useAuth } from "@/contexts/AuthContext";
import { useAccountCapabilities } from "@/hooks/useAccountCapabilities";

const VerificationModal = lazy(() =>
  import("@/components/modals/VerificationModal").then((module) => ({
    default: module.VerificationModal,
  }))
);
import { useQuery } from "@tanstack/react-query";
import type { PostCardData, Sphere, Resource } from "@/types";
import type { Event as CampusEvent } from "@/types/events.types";

// ─── Feed item union type ────────────────────────────────────────────────────
type FeedPost = { kind: "post"; data: PostCardData; date: string };
type FeedResource = { kind: "resource"; data: Resource; date: string };
type FeedEvent = { kind: "event"; data: CampusEvent; date: string };
type FeedItem = FeedPost | FeedResource | FeedEvent;

export function Home() {
  const { t } = useTranslation("feed");
  const isMobile = useIsMobile();
  const { toast } = useToast();
  const { user } = useAuth();
  const capabilities = useAccountCapabilities();
  const actorScopeKey = user?.id ?? "anon";
  const [isLoading, setIsLoading] = useState(false);
  const [lastRefresh, setLastRefresh] = useState(new Date());
  const [isVerificationModalOpen, setIsVerificationModalOpen] = useState(false);

  const spheresQuery = useQuery({
    queryKey: ["home", "popular-spheres", actorScopeKey],
    queryFn: () => listSpheres(),
    staleTime: 2 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    select: (spheres) =>
      [...(Array.isArray(spheres) ? spheres : [])]
        .sort((a: Sphere, b: Sphere) => Number(b.memberCount || 0) - Number(a.memberCount || 0))
        .slice(0, 3),
  });

  const [posts, setPosts] = useState<PostCardData[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const postsQuery = useQuery({
    queryKey: ["home", "posts", actorScopeKey],
    queryFn: () => listPosts(),
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    select: (data) => (data || []).map(mapPostToCard),
  });

  const resourcesQuery = useQuery({
    queryKey: ["home", "recent-resources", actorScopeKey],
    queryFn: () => listResources({ limit: 10 }),
    enabled: capabilities.feed.showResources,
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  const eventsQuery = useQuery({
    queryKey: ["home", "feed-events", actorScopeKey],
    queryFn: async (): Promise<CampusEvent[]> => {
      try {
        const allEvents = await getEvents();
        if (!Array.isArray(allEvents) || allEvents.length === 0) return [];

        const now = Date.now();
        const isUpcomingOrOngoing = (e: CampusEvent) => {
          const endMs = e.endDate ? new Date(e.endDate).getTime() : NaN;
          const startMs = e.startDate ? new Date(e.startDate).getTime() : NaN;
          if (!Number.isNaN(endMs) && endMs >= now) return true;
          return !Number.isNaN(startMs) && startMs >= now;
        };

        const upcoming = allEvents
          .filter(isUpcomingOrOngoing)
          .sort((a, b) => new Date(b.createdAt || b.startDate || 0).getTime() - new Date(a.createdAt || a.startDate || 0).getTime());

        if (upcoming.length >= 6) return upcoming.slice(0, 6);

        const upcomingIds = new Set(upcoming.map((e) => String(e.id)));
        const recentFallback = allEvents
          .filter((e) => !upcomingIds.has(String(e.id)))
          .sort((a, b) => new Date(b.createdAt || b.startDate || 0).getTime() - new Date(a.createdAt || a.startDate || 0).getTime())
          .slice(0, Math.max(0, 4 - upcoming.length));

        return [...upcoming, ...recentFallback];
      } catch {
        return [];
      }
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  useEffect(() => {
    if (Array.isArray(postsQuery.data)) {
      setPosts(postsQuery.data);
      setPage(1);
      setHasMore(postsQuery.data.length > 0);
    }
  }, [postsQuery.data]);

  // ─── Merge posts + resources + events sorted by date, keeping upcoming events visible ─
  const feedItems = useMemo<FeedItem[]>(() => {
    const postItems: FeedPost[] = posts.map((p) => ({
      kind: "post",
      data: p,
      date: (p as any).createdAt || "",
    }));

    const resourceItems: FeedResource[] = capabilities.feed.showResources
      ? ((resourcesQuery.data as Resource[]) || []).map((r) => ({
          kind: "resource",
          data: r,
          date: r.createdAt || "",
        }))
      : [];

    const eventItems: FeedEvent[] = ((eventsQuery.data as CampusEvent[]) || []).map((e) => ({
      kind: "event",
      data: e,
      date: e.createdAt || (e as any).created_at || e.startDate || "",
    }));

    const sorted = [...postItems, ...resourceItems, ...eventItems].sort((a, b) => {
      if (!a.date) return 1;
      if (!b.date) return -1;
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    });

    // If upcoming/recent events were published earlier than the latest posts,
    // surface up to 2 of them into visible feed slots so they aren't buried at the bottom.
    const visibleTopWindow = 6;
    const hasEventNearTop = sorted.slice(0, visibleTopWindow).some((item) => item.kind === "event");
    if (!hasEventNearTop && eventItems.length > 0 && sorted.length > visibleTopWindow) {
      const buriedEvents = sorted.filter((item): item is FeedEvent => item.kind === "event").slice(0, 2);
      const buriedSet = new Set<FeedItem>(buriedEvents);
      const rest = sorted.filter((item) => !buriedSet.has(item));
      const slots = [2, 6];
      buriedEvents.forEach((evtItem, idx) => {
        const targetIndex = Math.min(slots[idx] ?? rest.length, rest.length);
        rest.splice(targetIndex, 0, evtItem);
      });
      return rest;
    }

    return sorted;
  }, [posts, resourcesQuery.data, eventsQuery.data, capabilities.feed.showResources]);

  const loadError = postsQuery.error
    ? (postsQuery.error as any)?.message || t("home.loadError")
    : null;

  const isInitialLoading = postsQuery.isLoading && posts.length === 0 && !postsQuery.data;

  const fetchPosts = async () => {
    const result = await postsQuery.refetch();
    const fresh = (result.data || []) as PostCardData[];
    setPosts(fresh);
    setPage(1);
    setHasMore(fresh.length > 0);
  };

  const handleLoadMore = async () => {
    if (isLoadingMore || isLoading || !hasMore) return;
    setIsLoadingMore(true);
    const nextPage = page + 1;
    try {
      const rawNext = await listPosts({ page: nextPage });
      const mappedNext = (rawNext || []).map(mapPostToCard);
      const existingIds = new Set(posts.map((p) => String(p.id)));
      const fresh = mappedNext.filter((p) => !existingIds.has(String(p.id)));
      if (fresh.length === 0) {
        setHasMore(false);
      } else {
        setPosts((prev) => {
          const prevIds = new Set(prev.map((p) => String(p.id)));
          const unique = fresh.filter((p) => !prevIds.has(String(p.id)));
          return unique.length > 0 ? [...prev, ...unique] : prev;
        });
        setPage(nextPage);
      }
    } catch (e: any) {
      toast({
        title: t("home.error"),
        description: e?.message || t("home.loadError"),
        variant: "destructive",
      });
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleRefresh = async () => {
    setIsLoading(true);

    try {
      await Promise.all([
        fetchPosts(),
        capabilities.feed.showResources ? resourcesQuery.refetch() : Promise.resolve(),
        eventsQuery.refetch(),
      ]);
      setLastRefresh(new Date());

      toast({
        title: t("home.refreshedTitle"),
        description: t("home.refreshedDesc"),
        duration: 2000,
      });
    } catch (e: any) {
      toast({
        title: t("home.error"),
        description: e?.message || t("home.refreshError"),
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handlePostCreated = (createdPost: unknown) => {
    const mappedPost = mapPostToCard(createdPost as Record<string, unknown>);
    setPosts((prev) => [mappedPost, ...prev.filter((post) => post.id !== mappedPost.id)]);
  };

  return (
    <div className="min-h-screen bg-background">
      {capabilities.feed.showWelcomeTeam && <WelcomeTeamModal />}
      {capabilities.feed.showCertificationModal && (
        <FeedCertificationModal onOpenVerificationModal={() => setIsVerificationModalOpen(true)} />
      )}
      {capabilities.verificationPolicy === "student_card" && isVerificationModalOpen && (
        <Suspense fallback={<ModalLoadingFallback />}>
          <VerificationModal
            open={isVerificationModalOpen}
            onOpenChange={setIsVerificationModalOpen}
          />
        </Suspense>
      )}
      <div className={isMobile ? "w-full pt-3.5 pb-8" : "container max-w-7xl mx-auto"}>
        <div className={isMobile ? "w-full" : "grid grid-cols-1 lg:grid-cols-12 gap-6 px-4"}>
          {/* Main Feed */}
          <div className={isMobile ? "w-full space-y-4" : "lg:col-span-8 xl:col-span-7 py-6 space-y-4 md:space-y-6"}>

            {/* Verification & Grace Period Banner */}
            {capabilities.feed.showVerificationBanner && (
              <div className={cn("campus-animate-fade-in", isMobile && "px-3.5 sm:px-4")}>
                <FeedVerificationBanner onOpenVerificationModal={() => setIsVerificationModalOpen(true)} />
              </div>
            )}

            {/* Create Post */}
            <div className={cn("campus-animate-slide-up mb-2", isMobile && "px-3.5 sm:px-4")}>
              <CreatePost onPostCreated={handlePostCreated} />
            </div>

            {/* Suggestions carousel (mobile and screens without sidebar) */}
            {capabilities.feed.showFriendSuggestions && (
              <div className={cn(isMobile ? "block" : "lg:hidden")}>
                <FriendSuggestions />
              </div>
            )}

            {/* Feed */}
            <div>
              {loadError && (
                <div className={cn("mb-3", isMobile && "px-3.5 sm:px-4")}>
                  <div className="py-3 px-4 rounded-lg bg-destructive/10 border border-destructive/20 text-sm text-destructive">
                    {loadError}
                  </div>
                </div>
              )}
              {isInitialLoading ? (
                <div className={cn(isMobile && "px-3.5 sm:px-4 space-y-4")}>
                  <PostSkeleton />
                  <PostSkeleton />
                  <PostSkeleton />
                </div>
              ) : feedItems.length === 0 ? (
                <div className={cn(isMobile && "px-3.5 sm:px-4")}>
                  <EmptyState
                    icon={HomeIcon}
                    title={t("home.emptyTitle")}
                    description={t("home.emptyDesc")}
                    actionLabel={t("home.emptyAction")}
                    onAction={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                  />
                </div>
              ) : (
                feedItems.map((item) => (
                  <div
                    key={`${item.kind}-${item.data.id}`}
                    className="campus-animate-fade-in"
                  >
                    {item.kind === "post" ? (
                      <PostCard post={item.data} />
                    ) : item.kind === "resource" ? (
                      <ResourceFeedCard resource={item.data} />
                    ) : (
                      <EventFeedCard event={item.data} />
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Load More */}
            {hasMore && feedItems.length > 0 && (
              <div className="text-center py-6">
                <Button
                  variant="outline"
                  onClick={handleLoadMore}
                  disabled={isLoadingMore || isLoading}
                  className="font-medium"
                >
                  {isLoadingMore ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      {t("home.loading")}
                    </>
                  ) : (
                    t("home.loadMore")
                  )}
                </Button>
              </div>
            )}
          </div>

          {/* Right Sidebar - Desktop Only */}
          {!isMobile && (
            <aside className="hidden lg:block lg:col-span-4 xl:col-span-5 relative">
              <div className="sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto overscroll-contain py-6 pr-2 [scrollbar-gutter:stable] [scrollbar-width:thin] [scrollbar-color:transparent_transparent] hover:[scrollbar-color:hsl(var(--border))_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-transparent hover:[&::-webkit-scrollbar-thumb]:bg-border/70 [&::-webkit-scrollbar-thumb]:rounded-full transition-colors">
                <FeedSidebar />
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
