import { useState, useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useDownloadQueue } from "@/contexts/DownloadQueueContext";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SharedTabsList, SharedTabsTrigger } from "@/components/ui/shared-tabs";
import { ResourceCard } from "@/components/resources/ResourceCard";
import { Button } from "@/components/ui/button";
import { BookmarkSimple, BookOpen, ChatTeardrop, Lightning as Zap, SealCheck as BadgeCheck } from "@phosphor-icons/react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";
import { getSavedPosts, getSavedResources, savePost, saveResource, downloadResource } from "@/services/api";
import { normalizeResourceType, normalizeSubject } from "@/lib/resourceMetadata";
import { ResourceSkeleton } from "@/components/ui/skeletons";
import { EmptyState } from "@/components/ui/empty-state";
import { getResourceUrl, getPostUrl } from "@/lib/utils";
import { formatRelativeTime } from "@/lib/date";

function SavedPostSkeleton() {
  return (
    <div className="flex items-start gap-3 sm:gap-4 p-4 rounded-xl border border-border/40 bg-card/20 animate-pulse">
      <div className="h-9 w-9 rounded-full bg-muted/60 shrink-0" />
      <div className="flex-1 space-y-2">
        <div className="h-3.5 w-1/3 bg-muted/60 rounded" />
        <div className="h-3 w-4/5 bg-muted/60 rounded" />
        <div className="h-3 w-1/4 bg-muted/60 rounded" />
      </div>
      <div className="h-14 w-14 rounded-lg bg-muted/40 shrink-0" />
    </div>
  );
}

interface SavedPostItemProps {
  post: any;
  onUnsave: (e: React.MouseEvent) => void;
  onClick: () => void;
}

function SavedPostItem({ post, onUnsave, onClick }: SavedPostItemProps) {
  const { t } = useTranslation("navigation");
  const thumbnail = post.files?.find((f: any) => {
    const type = (f.type || "").toLowerCase();
    const ext = (f.name?.split(".").pop() || "").toLowerCase();
    return type.startsWith("image/") || ["jpg", "jpeg", "png", "gif", "webp", "avif"].includes(ext);
  })?.url || post.image;

  return (
    <div
      onClick={onClick}
      className="group flex items-start justify-between gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-xl border border-border/50 bg-card/40 hover:bg-muted/30 hover:border-border transition-all cursor-pointer"
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <Avatar className="h-9 w-9 shrink-0 mt-0.5">
          <AvatarImage src={post.author.avatar} />
          <AvatarFallback className="bg-muted text-muted-foreground font-semibold text-xs">
            {post.author.name.slice(0, 1).toUpperCase()}
          </AvatarFallback>
        </Avatar>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-semibold text-xs sm:text-sm text-foreground truncate group-hover:underline">
              {post.author.name}
            </span>
            {post.author.isVerified && (
              <BadgeCheck className="h-3.5 w-3.5 text-primary shrink-0" weight="fill" />
            )}
            <span className="text-xs text-muted-foreground/50">·</span>
            <span className="text-xs text-muted-foreground shrink-0">
              {post.createdAt ? formatRelativeTime(post.createdAt) : t("savedItems.recently")}
            </span>
            {post.category && post.category.toLowerCase() !== "général" && post.category.toLowerCase() !== "general" && (
              <span className="text-[10px] font-medium text-muted-foreground bg-muted/60 px-1.5 py-0.5 rounded shrink-0">
                {post.category}
              </span>
            )}
          </div>

          <p className="text-xs sm:text-sm text-foreground/90 line-clamp-2 leading-relaxed">
            {post.content}
          </p>

          <div className="flex items-center gap-3 pt-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1 font-medium">
              <Zap className="h-3.5 w-3.5 text-primary" weight="fill" />
              {post.impactScore}
            </span>
            <span className="inline-flex items-center gap-1 font-medium">
              <ChatTeardrop className="h-3.5 w-3.5" />
              {post.comments}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {thumbnail && (
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-lg overflow-hidden bg-muted border border-border/30 shrink-0">
            <img
              src={thumbnail}
              alt=""
              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
            />
          </div>
        )}

        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0"
          onClick={onUnsave}
          title={t("savedItems.unsave")}
        >
          <BookmarkSimple className="h-4 w-4 text-primary" weight="fill" />
        </Button>
      </div>
    </div>
  );
}

function mapSavedPosts(
  data: any,
  fallbackUser = "Utilisateur",
  fallbackCategory = "Général"
): any[] {
  return (data || []).map((post: any) => ({
    id: String(post.id),
    author: {
      name: post.author?.name || fallbackUser,
      avatar: post.author?.avatar || "/placeholder-avatar.jpg",
      username: post.author?.username || "user",
    },
    content: post.content || "",
    createdAt: post.createdAt || post.created_at || null,
    likes: Number(post.likesCount ?? post.likes_count ?? 0),
    comments: Number(post.commentsCount ?? post.comments_count ?? 0),
    category: post.category || fallbackCategory,
    impactScore: Number(post.impactScore ?? post.impact_score ?? 0),
    isLiked: Boolean(post.isLiked ?? post.is_liked),
    isSaved: true,
    files: post.files || [],
    image: post.image || null,
    canEdit: Boolean(post.canEdit ?? post.can_edit),
    canDelete: Boolean(post.canDelete ?? post.can_delete),
  }));
}

function mapSavedResources(data: any, unknownAuthor = "Unknown"): any[] {
  return (data || []).map((r: any) => ({
    id: String(r.id),
    title: r.title,
    description: r.description || '',
    subject: normalizeSubject(r.subject),
    type: normalizeResourceType(r.type),
    authorName: r.author?.name || r.author_info?.name || r.author_name || unknownAuthor,
    fileUrl: r.fileUrl || r.file_url || r.file || '',
    fileSize: r.fileSize || r.file_size || '0 MB',
    tags: r.tags || [],
    impactScore: r.impactScore || r.impact_score || 0,
    createdAt: r.createdAt || r.created_at || null,
    viewCount: Number(r.viewCount ?? r.view_count ?? r.views_count ?? r.stats?.views ?? 0),
    downloadCount: Number(r.downloadCount ?? r.download_count ?? r.downloads_count ?? r.stats?.downloads ?? 0),
  }));
}

function SavedLoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation("navigation");
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-destructive/20 bg-destructive/5 p-6 text-center">
      <p className="text-sm font-medium text-destructive">
        {t("savedItems.loadError")}
      </p>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        {t("savedItems.retry")}
      </Button>
    </div>
  );
}

export function SavedItems() {
  const { t } = useTranslation("navigation");
  const queryClient = useQueryClient();
  const [savedPosts, setSavedPosts] = useState<any[]>(() => {
    const cached = queryClient.getQueryData<any[]>(["saved-posts"]);
    return cached
      ? mapSavedPosts(cached, t("savedItems.fallbackUser"), t("savedItems.fallbackCategory"))
      : [];
  });
  const [savedResources, setSavedResources] = useState<any[]>(() => {
    const cached = queryClient.getQueryData<any[]>(["saved-resources"]);
    return cached ? mapSavedResources(cached, t("savedItems.unknownAuthor")) : [];
  });
  const downloadQueue = useDownloadQueue();
  const downloadingIds = useMemo(() => {
    const set = new Set<string>();
    for (const it of downloadQueue.items) {
      if (it.kind === "resource" && (it.status === "queued" || it.status === "downloading")) {
        set.add(it.targetId);
      }
    }
    return set;
  }, [downloadQueue.items]);
  const { toast } = useToast();
  const navigate = useNavigate();

  const savedPostsQuery = useQuery({
    queryKey: ["saved-posts"],
    queryFn: () => getSavedPosts(),
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  const savedResourcesQuery = useQuery({
    queryKey: ["saved-resources"],
    queryFn: () => getSavedResources(),
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  const loading =
    (savedPostsQuery.isLoading || savedResourcesQuery.isLoading) &&
    savedPosts.length === 0 &&
    savedResources.length === 0 &&
    !savedPostsQuery.data &&
    !savedResourcesQuery.data;

  useEffect(() => {
    if (savedPostsQuery.data) {
      setSavedPosts(
        mapSavedPosts(savedPostsQuery.data, t("savedItems.fallbackUser"), t("savedItems.fallbackCategory"))
      );
    }
  }, [savedPostsQuery.data, t]);

  useEffect(() => {
    if (savedResourcesQuery.data) {
      setSavedResources(mapSavedResources(savedResourcesQuery.data, t("savedItems.unknownAuthor")));
    }
  }, [savedResourcesQuery.data, t]);

  const handleDownload = (e: React.MouseEvent, resourceId: string) => {
    e.stopPropagation();
    const match = savedResources.find((r) => String(r.id) === String(resourceId));
    downloadQueue.enqueueResourceDownload({
      resourceId,
      title: match?.title || t("savedItems.resourceFallback", { id: resourceId }),
      fileSize: match?.fileSize ?? match?.file_size ?? null,
    });
  };

  const handleUnsaveResource = async (e: React.MouseEvent, resourceId: string) => {
    e.stopPropagation();
    try {
      await saveResource(resourceId);
      setSavedResources((prev) => prev.filter((r) => r.id !== resourceId));
      queryClient.setQueryData(["saved-resources"], (old: any) =>
        Array.isArray(old) ? old.filter((r: any) => String(r.id) !== String(resourceId)) : []
      );
      toast({ title: t("savedItems.toasts.resourceRemoved"), duration: 2000 });
    } catch (err: any) {
      toast({ title: t("savedItems.errorTitle"), description: err?.message, variant: "destructive" });
    }
  };

  const handleUnsavePost = async (e: React.MouseEvent, postId: string) => {
    e.stopPropagation();
    try {
      await savePost(postId);
      setSavedPosts((prev) => prev.filter((p) => p.id !== postId));
      queryClient.setQueryData(["saved-posts"], (old: any) =>
        Array.isArray(old) ? old.filter((p: any) => String(p.id) !== String(postId)) : []
      );
      toast({
        title: t("savedItems.toasts.postRemoved"),
        description: t("savedItems.toasts.postRemovedDesc"),
        duration: 2000,
      });
    } catch (err: any) {
      toast({
        title: t("savedItems.errorTitle"),
        description: err?.message || t("savedItems.toasts.removeFailed"),
        variant: "destructive",
      });
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-3xl mx-auto py-6 md:py-8 px-4 sm:px-6 space-y-6 animate-in fade-in duration-300">
        <div className="mb-6">
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
            {t("savedItems.title")}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t("savedItems.subtitle")}
          </p>
        </div>

        <Tabs defaultValue="posts" className="w-full">
          <SharedTabsList containerClassName="mb-6">
            <SharedTabsTrigger value="posts">{t("savedItems.tabs.posts")}</SharedTabsTrigger>
            <SharedTabsTrigger value="resources">{t("savedItems.tabs.resources")}</SharedTabsTrigger>
          </SharedTabsList>

          <TabsContent value="posts" className="space-y-3">
            {loading ? (
              <>
                <SavedPostSkeleton />
                <SavedPostSkeleton />
                <SavedPostSkeleton />
              </>
            ) : savedPostsQuery.isError && savedPosts.length === 0 ? (
              <SavedLoadError onRetry={() => void savedPostsQuery.refetch()} />
            ) : savedPosts.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title={t("savedItems.emptyPosts.title")}
                description={t("savedItems.emptyPosts.description")}
              />
            ) : (
              savedPosts.map((post) => (
                <SavedPostItem
                  key={post.id}
                  post={post}
                  onClick={() => navigate(getPostUrl(post))}
                  onUnsave={(e) => handleUnsavePost(e, post.id)}
                />
              ))
            )}
          </TabsContent>

          <TabsContent value="resources">
            {loading ? (
              <div className="flex flex-col">
                {Array.from({ length: 6 }).map((_, i) => <ResourceSkeleton key={i} />)}
              </div>
            ) : savedResourcesQuery.isError && savedResources.length === 0 ? (
              <SavedLoadError onRetry={() => void savedResourcesQuery.refetch()} />
            ) : savedResources.length === 0 ? (
              <EmptyState
                icon={BookmarkSimple}
                title={t("savedItems.emptyResources.title")}
                description={t("savedItems.emptyResources.description")}
                actionLabel={t("savedItems.emptyResources.action")}
                onAction={() => navigate("/resources")}
              />
            ) : (
              <div className="flex flex-col">
                {savedResources.map((resource) => (
                  <ResourceCard
                    key={resource.id}
                    resource={resource}
                    isDownloading={downloadingIds.has(resource.id)}
                    isSaved={true}
                    onDownload={(e) => handleDownload(e, resource.id)}
                    onSave={(e) => handleUnsaveResource(e, resource.id)}
                    onPreview={(e) => { e.stopPropagation(); navigate(getResourceUrl(resource)); }}
                  />
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
