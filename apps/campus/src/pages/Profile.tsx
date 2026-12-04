import { Suspense, lazy, useState, useEffect, useMemo, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useLocation, useParams } from "react-router-dom";
import {
  getUserByUsername,
  getUserPosts,
  uploadAvatar,
  uploadCoverPhoto,
  updateUserProfile,
  getUserConnections,
  getUserResources,
  connectWithUser,
  disconnectFromUser,
  downloadResource,
  getUserConnectionRelation,
  isApiRequestErrorStatus,
  acceptConnection,
  followPartner,
  unfollowPartner,
} from "@/services/api";
import { useToast } from "@/hooks/use-toast";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn, formatFileSize } from "@/lib/utils";
import { ProfileSkeleton } from "@/components/ui/skeletons";
import { useAuth } from "@/contexts/AuthContext";
import { useDownloadQueue } from "@/contexts/DownloadQueueContext";
import {
  STUDY_YEAR_LABELS,
  FACULTY_LABELS,
  normalizeCanonicalLabel,
  normalizeId,
  NOT_AVAILABLE_TEXT,
} from "@/constants/profileConstants";
import { useTranslation } from "react-i18next";
import {
  ProfileHeader,
  ProfilePostsTab,
  ProfileConnectionsTab,
  ProfileAboutTab,
  ProfileContributionsTab,
  ProfileMoodModal,
} from "@/components/profile";

const ImageUploadModal = lazy(() =>
  import("@/components/modals/ImageUploadModal").then((module) => ({
    default: module.ImageUploadModal,
  }))
);

function isProfilePayloadValid(profile: any): boolean {
  if (!profile || typeof profile !== "object") {
    return false;
  }

  const identifier = profile.id;
  const hasValidIdentifier = identifier !== null && identifier !== undefined && identifier !== "";
  const username = profile.username ?? profile.slug;
  const hasValidUsername = typeof username === "string" && username.trim().length > 0;

  return hasValidIdentifier && hasValidUsername;
}

function getConnectionCounterpart(conn: any, targetUserId: string) {
  const requesterId = normalizeId(conn?.requester ?? conn?.requester_id ?? conn?.requester_info?.id);
  const recipientId = normalizeId(conn?.recipient ?? conn?.recipient_id ?? conn?.recipient_info?.id);

  const isRequesterTarget = requesterId === targetUserId;
  const isRecipientTarget = recipientId === targetUserId;

  if (!isRequesterTarget && !isRecipientTarget) {
    return null;
  }

  const counterpartInfo = isRequesterTarget ? conn?.recipient_info : conn?.requester_info;
  const counterpartId = isRequesterTarget ? recipientId : requesterId;

  return {
    id: normalizeId(counterpartInfo?.id ?? counterpartId ?? conn?.id ?? conn?.user_id),
    name: counterpartInfo?.full_name || counterpartInfo?.name || conn?.name || "Utilisateur",
    username: counterpartInfo?.username || conn?.username || "user",
    avatar: counterpartInfo?.avatar || conn?.avatar || "/placeholder-avatar.jpg",
    mutual: 0,
  };
}

function mapProfileToViewModel({
  profile,
  posts,
  connections,
  resources,
  resourcesAvailable,
  loading,
}: {
  profile: any;
  posts: any[];
  connections: any[];
  resources: any[];
  resourcesAvailable: boolean;
  loading: boolean;
}) {
  if (!profile || loading) {
    return {
      name: "",
      firstName: "",
      lastName: "",
      username: "",
      email: "",
      phoneNumber: "",
      dateOfBirth: "",
      avatar: "/placeholder-avatar.jpg",
      coverPhoto: null as string | null,
      bio: "",
      town: "",
      language: "",
      impactScore: null as number | null,
      currentMood: "",
      university: "",
      faculty: "",
      studyYear: "",
      studentId: "",
      campus: "",
      previousEducation: [] as any[],
      experiences: [] as any[],
      skills: [] as any[],
      interests: [] as any[],
      portfolioLinks: [] as any[],
      sharedFiles: [] as any[],
      stats: {
        posts: 0,
        connections: 0,
        contributions: null as number | null,
        followers: 0,
      },
      badges: [] as any[],
      isVerified: false,
      role: "student",
      partnerProfile: null as any,
      followersCount: 0,
      isFollowing: false,
    };
  }

  const fullName = `${profile.firstName || ""} ${profile.lastName || ""}`.trim();
  const displayName = fullName || profile.username || "Utilisateur";

  return {
    name: profile.name ?? displayName,
    firstName: profile.firstName ?? "",
    lastName: profile.lastName ?? "",
    username: profile.username ?? profile.slug ?? "",
    email: profile.email ?? "",
    phoneNumber: profile.phone_number ?? profile.phoneNumber ?? "",
    dateOfBirth: profile.date_of_birth ?? profile.dateOfBirth ?? "",
    avatar: profile.avatar ?? "/placeholder-avatar.jpg",
    coverPhoto: profile.coverPhoto ?? null,
    bio: profile.bio ?? "",
    town: profile.town ?? "",
    language: profile.language ?? "",
    impactScore: profile.impactScore ?? null,
    university: profile.university ?? "",
    faculty: profile.faculty ?? "",
    studyYear: profile.studyYear ?? profile.study_year ?? "",
    studentId: profile.studentId ?? "",
    campus: profile.campus ?? "",
    currentMood: profile.current_mood ?? profile.currentMood ?? "",
    isVerified: profile.isVerified ?? profile.is_verified ?? false,
    previousEducation: profile.previousEducation ?? profile.previous_education ?? [],
    experiences: profile.experiences ?? [],
    skills: profile.skills ?? [],
    interests: profile.interests ?? [],
    portfolioLinks: profile.portfolioLinks ?? profile.portfolio_links ?? [],
    sharedFiles: (resources || []).map((resource: any) => ({
      id: resource.id,
      resourceId: resource.id,
      name: resource.title || resource.filename || resource.fileName || "",
      filename: resource.filename || resource.fileName || resource.title || `resource-${resource.id}`,
      subject: resource.subject || "",
      type: resource.type || "",
      size: formatFileSize(resource.fileSize || 0),
      viewCount: Number(resource.viewCount ?? resource.view_count ?? resource.stats?.views ?? 0),
      downloadCount: Number(resource.downloadCount ?? resource.download_count ?? resource.stats?.downloads ?? 0),
    })),
    stats: {
      posts: posts?.length || 0,
      connections: connections?.length || 0,
      contributions: resourcesAvailable ? resources.length : null,
      followers: profile.followersCount ?? profile.followers_count ?? 0,
    },
    role: (profile.role || "student").toLowerCase(),
    partnerProfile: profile.partnerProfile ?? profile.partner_profile ?? null,
    followersCount: profile.followersCount ?? profile.followers_count ?? 0,
    isFollowing: Boolean(profile.isFollowing ?? profile.is_following ?? false),
    badges: [
      ...(profile.is_staff || profile.isStaff
        ? [{ id: "admin", label: "CampusSphere Admin", color: "bg-gradient-to-r from-primary to-accent text-white" }]
        : []),
      ...((profile.role || "").toLowerCase() === "impact_partner"
        ? [{ id: "impact_partner", label: "Impact Partner Vérifié", color: "bg-primary/10 text-primary border border-primary/20" }]
        : []),
    ],
  };
}

export function Profile() {
  const { t } = useTranslation("profile");
  const navigate = useNavigate();
  const location = useLocation();
  const { username } = useParams<{ username?: string }>();
  const { toast } = useToast();
  const isMobile = useIsMobile();
  const { user: currentUser, refreshUser } = useAuth();

  const [isFollowing, setIsFollowing] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<string | null>(null);
  const [isRecipient, setIsRecipient] = useState(false);
  const [currentConnectionId, setCurrentConnectionId] = useState<string | null>(null);
  const [isFollowingLoading, setIsFollowingLoading] = useState(false);
  const [relationActionUnavailable, setRelationActionUnavailable] = useState(false);

  const [showCoverPhotoModal, setShowCoverPhotoModal] = useState(false);
  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [showMoodModal, setShowMoodModal] = useState(false);
  const [isSavingMood, setIsSavingMood] = useState(false);
  const downloadQueue = useDownloadQueue();
  const downloadingResourceIds = useMemo(() => {
    const set = new Set<string>();
    for (const it of downloadQueue.items) {
      if (it.kind === "resource" && (it.status === "queued" || it.status === "downloading")) {
        set.add(it.targetId);
      }
    }
    return set;
  }, [downloadQueue.items]);

  const [animateScore, setAnimateScore] = useState(false);
  const prevScoreRef = useRef<number | null>(null);
  const queryClient = useQueryClient();

  const [targetUser, setTargetUser] = useState<any>(() => {
    if (!username || (currentUser && username === currentUser.username)) {
      return currentUser ?? null;
    }
    const cached = queryClient.getQueryData<any>(["profile-user", username]);
    return cached ?? null;
  });
  const [userPosts, setUserPosts] = useState<any[]>(() => {
    const ownerId = targetUser?.id || currentUser?.id;
    if (!ownerId) return [];
    const cached = queryClient.getQueryData<any[]>(["profile-posts", ownerId]);
    return Array.isArray(cached) ? cached : [];
  });
  const [userConnections, setUserConnections] = useState<any[]>(() => {
    const ownerId = targetUser?.id || currentUser?.id;
    if (!ownerId) return [];
    const cached = queryClient.getQueryData<any[]>(["profile-connections", ownerId]);
    if (!Array.isArray(cached)) return [];
    return cached
      .map((conn: any) => getConnectionCounterpart(conn, String(ownerId)))
      .filter(Boolean);
  });
  const [userResources, setUserResources] = useState<any[]>(() => {
    const ownerId = targetUser?.id || currentUser?.id;
    if (!ownerId) return [];
    const cached = queryClient.getQueryData<any[]>(["profile-resources", ownerId]);
    return Array.isArray(cached) ? cached : [];
  });
  const [resourcesAvailable, setResourcesAvailable] = useState(() => {
    const ownerId = targetUser?.id || currentUser?.id;
    if (!ownerId) return false;
    const cached = queryClient.getQueryData<any[]>(["profile-resources", ownerId]);
    return Array.isArray(cached) && cached.length > 0;
  });
  const [loading, setLoading] = useState(() => {
    if (!username) return false;
    if (currentUser && username === currentUser.username) return false;
    const cached = queryClient.getQueryData<any>(["profile-user", username]);
    return !cached;
  });
  const [profileLoadError, setProfileLoadError] = useState(false);
  const [profileUnavailableDueToOnboarding, setProfileUnavailableDueToOnboarding] = useState(false);

  const [activeTab, setActiveTab] = useState("posts");
  const prevUsernameRef = useRef<string | undefined>(username);

  useEffect(() => {
    if (prevUsernameRef.current === username) return;
    prevUsernameRef.current = username;

    const nextTarget =
      !username || (currentUser && username === currentUser.username)
        ? (currentUser ?? null)
        : (queryClient.getQueryData<any>(["profile-user", username]) ?? null);

    setTargetUser(nextTarget);
    prevScoreRef.current = null;
    setProfileLoadError(false);
    setProfileUnavailableDueToOnboarding(false);
    setLoading(Boolean(username && !nextTarget));

    const ownerId = nextTarget?.id;
    if (ownerId) {
      const cachedPosts = queryClient.getQueryData<any[]>(["profile-posts", ownerId]);
      const cachedConns = queryClient.getQueryData<any[]>(["profile-connections", ownerId]);
      const cachedRes = queryClient.getQueryData<any[]>(["profile-resources", ownerId]);
      setUserPosts(Array.isArray(cachedPosts) ? cachedPosts : []);
      setUserConnections(
        Array.isArray(cachedConns)
          ? cachedConns.map((conn: any) => getConnectionCounterpart(conn, String(ownerId))).filter(Boolean)
          : [],
      );
      setUserResources(Array.isArray(cachedRes) ? cachedRes : []);
      setResourcesAvailable(Array.isArray(cachedRes) && cachedRes.length > 0);
    } else {
      setUserPosts([]);
      setUserConnections([]);
      setUserResources([]);
      setResourcesAvailable(false);
    }
  }, [username, currentUser, queryClient]);

  useEffect(() => {
    if (!username && currentUser) {
      setTargetUser(currentUser);
    }
  }, [username, currentUser]);

  const targetUserQuery = useQuery({
    queryKey: ["profile-user", username],
    queryFn: () => getUserByUsername(username!),
    enabled: Boolean(username),
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    retry: false,
    placeholderData: () => {
      if (!username) return undefined;
      if (currentUser && username === currentUser.username) return currentUser;
      return queryClient.getQueryData<any>(["profile-user", username]);
    },
  });

  const targetUserRef = useRef(targetUser);
  targetUserRef.current = targetUser;

  useEffect(() => {
    if (!username) return;

    if (targetUserQuery.isLoading) {
      if (!targetUserRef.current) setLoading(true);
      return;
    }

    if (targetUserQuery.error) {
      const e = targetUserQuery.error;
      console.error("Error loading user:", e);
      const rawMessage = String((e as any)?.message || "").toLowerCase();
      const onboardingRestricted =
        isApiRequestErrorStatus(e, 403) ||
        (isApiRequestErrorStatus(e, 404) && rawMessage.includes("onboarding"));

      setProfileLoadError(true);
      setProfileUnavailableDueToOnboarding(onboardingRestricted);
      setLoading(false);
      return;
    }

    const user = targetUserQuery.data;
    if (user && isProfilePayloadValid(user)) {
      setTargetUser(user);
      setProfileLoadError(false);
      setProfileUnavailableDueToOnboarding(false);
    } else {
      setProfileLoadError(true);
      setProfileUnavailableDueToOnboarding(false);
    }
    setLoading(false);
  }, [username, targetUserQuery.data, targetUserQuery.isLoading, targetUserQuery.error]);

  const postsQuery = useQuery({
    queryKey: ["profile-posts", targetUser?.id],
    queryFn: () => getUserPosts(targetUser!.id),
    enabled: Boolean(targetUser?.id),
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  useEffect(() => {
    if (postsQuery.data) {
      setUserPosts(postsQuery.data || []);
    }
  }, [postsQuery.data]);

  const isOwnProfile = Boolean(!username || (currentUser && username === currentUser.username));

  const user = useMemo(() => {
    return mapProfileToViewModel({
      profile: targetUser,
      posts: userPosts,
      connections: userConnections,
      resources: userResources,
      resourcesAvailable,
      loading,
    });
  }, [targetUser, userPosts, userConnections, userResources, resourcesAvailable, loading]);

  useEffect(() => {
    if (user.impactScore !== prevScoreRef.current && user.impactScore !== null && prevScoreRef.current !== null) {
      setAnimateScore(true);
      const timer = setTimeout(() => setAnimateScore(false), 400);
      prevScoreRef.current = user.impactScore;
      return () => clearTimeout(timer);
    }
    if (user.impactScore !== null && prevScoreRef.current === null) {
      prevScoreRef.current = user.impactScore;
    }
  }, [user.impactScore]);

  const connectionsQuery = useQuery({
    queryKey: ["profile-connections", targetUser?.id],
    queryFn: () => getUserConnections(targetUser!.id),
    enabled: Boolean(targetUser?.id),
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  useEffect(() => {
    if (connectionsQuery.data && targetUser?.id) {
      const profileOwnerId = String(targetUser.id);
      const mapped = (connectionsQuery.data || [])
        .map((conn: any) => getConnectionCounterpart(conn, profileOwnerId))
        .filter(Boolean);
      setUserConnections(mapped as any[]);
    }
  }, [connectionsQuery.data, targetUser?.id]);

  const resourcesQuery = useQuery({
    queryKey: ["profile-resources", targetUser?.id],
    queryFn: () => getUserResources(targetUser!.id),
    enabled: Boolean(targetUser?.id),
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    retry: false,
  });

  useEffect(() => {
    if (resourcesQuery.data) {
      setUserResources(resourcesQuery.data || []);
      setResourcesAvailable(true);
    } else if (resourcesQuery.error) {
      setUserResources([]);
      setResourcesAvailable(false);
    }
  }, [resourcesQuery.data, resourcesQuery.error]);

  const relationQuery = useQuery({
    queryKey: ["profile-relation", targetUser?.id],
    queryFn: () => getUserConnectionRelation(targetUser!.id),
    enabled: Boolean(targetUser?.id && currentUser?.id && !isOwnProfile),
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    retry: false,
  });

  useEffect(() => {
    if (!currentUser?.id || !targetUser?.id || isOwnProfile) {
      setIsFollowing(false);
      setConnectionStatus(null);
      setIsRecipient(false);
      setCurrentConnectionId(null);
      setRelationActionUnavailable(false);
      return;
    }

    if ((targetUser?.role || "").toLowerCase() === "impact_partner") {
      setIsFollowing(Boolean(targetUser.isFollowing ?? targetUser.is_following));
      setConnectionStatus(null);
      setIsRecipient(false);
      setCurrentConnectionId(null);
      setRelationActionUnavailable(false);
      return;
    }

    if (relationQuery.data) {
      const relation = relationQuery.data;
      setRelationActionUnavailable(false);
      setIsFollowing(Boolean(relation.is_connected));
      setConnectionStatus(relation.connection?.status ?? null);
      setIsRecipient(relation.connection?.recipient === currentUser.id);
      setCurrentConnectionId(relation.connection?.id != null ? String(relation.connection.id) : null);
    } else if (relationQuery.error) {
      setIsFollowing(false);
      setConnectionStatus(null);
      setCurrentConnectionId(null);
      setRelationActionUnavailable(isApiRequestErrorStatus(relationQuery.error, 403));
    }
  }, [currentUser?.id, targetUser?.id, targetUser?.role, targetUser?.isFollowing, targetUser?.is_following, isOwnProfile, relationQuery.data, relationQuery.error]);

  useEffect(() => {
    if (isOwnProfile && currentUser) {
      setTargetUser(currentUser);
    }
  }, [currentUser, isOwnProfile]);

  const userPostsData = useMemo(() => {
    if (!userPosts || userPosts.length === 0) return [];

    return userPosts.map((post: any) => ({
      id: post.id,
      author: {
        name: post.author?.name || targetUser?.name || currentUser?.name || "",
        avatar: post.author?.avatar || targetUser?.avatar || currentUser?.avatar || "",
        username: post.author?.username || targetUser?.username || currentUser?.username || "",
        isVerified: post.author?.isVerified || false,
        impactScore: Number(post.author?.impactScore || 0),
      },
      content: post.content || post.text || "",
      createdAt: post.createdAt || post.created_at || null,
      likes: post.likesCount ?? post.likes_count ?? post.likes ?? 0,
      comments: post.commentsCount ?? post.comments_count ?? post.comments ?? 0,
      category: post.category || "Général",
      impactScore: Number(post.impactScore ?? post.impact_score ?? 0),
      isLiked: Boolean(post.isLiked ?? post.is_liked),
      isSaved: Boolean(post.isSaved ?? post.is_saved),
      canEdit: Boolean(post.canEdit ?? post.can_edit),
      canDelete: Boolean(post.canDelete ?? post.can_delete),
      allowComments: post.allowComments !== false && (post as any).allow_comments !== false,
      files: post.files || [],
      image: post.image || null,
    }));
  }, [currentUser, targetUser, userPosts]);

  const displayStudyYear = useMemo(
    () => normalizeCanonicalLabel(user.studyYear, STUDY_YEAR_LABELS) || NOT_AVAILABLE_TEXT,
    [user.studyYear]
  );

  const isTargetPartner = (targetUser?.role || "").toLowerCase() === "impact_partner";

  useEffect(() => {
    if (isTargetPartner && (activeTab === "connections" || activeTab === "contributions")) {
      setActiveTab("posts");
    }
  }, [isTargetPartner, activeTab]);

  const handleFollow = async () => {
    if (!currentUser?.id || !targetUser?.id || isFollowingLoading) return;

    if (isTargetPartner) {
      const previousIsFollowing = isFollowing;
      setIsFollowing(!previousIsFollowing);
      setIsFollowingLoading(true);

      try {
        if (previousIsFollowing) {
          await unfollowPartner(targetUser.id);
          setIsFollowing(false);
          toast({
            title: "Désabonnement",
            description: `Vous ne suivez plus ${user.name}.`,
            duration: 2000,
          });
        } else {
          await followPartner(targetUser.id);
          setIsFollowing(true);
          toast({
            title: "Abonnement réussi",
            description: `Vous suivez désormais ${user.name}.`,
            duration: 2000,
          });
        }
        queryClient.invalidateQueries({ queryKey: ["profile-user", username] });
      } catch (error: any) {
        setIsFollowing(previousIsFollowing);
        toast({
          title: t("toasts.error"),
          description: error?.message || "Une erreur est survenue lors de l'action de suivi.",
          variant: "destructive",
        });
      } finally {
        setIsFollowingLoading(false);
      }
      return;
    }

    const previousIsFollowing = isFollowing;
    const previousConnectionId = currentConnectionId;
    const nextIsFollowing = !previousIsFollowing;

    setIsFollowing(nextIsFollowing);
    setIsFollowingLoading(true);

    try {
      if (previousIsFollowing) {
        if (!previousConnectionId) {
          throw new Error("Connection introuvable pour la suppression.");
        }

        if (connectionStatus === "pending" && isRecipient) {
          await acceptConnection(targetUser.id);
          setConnectionStatus("accepted");
          setIsFollowing(true);
          toast({
            title: t("toasts.accepted"),
            description: t("toasts.acceptedDesc", { name: user.name }),
            duration: 2000,
          });
        } else {
          await disconnectFromUser(targetUser.id);
          setCurrentConnectionId(null);
          setConnectionStatus(null);
          setIsRecipient(false);
          setIsFollowing(false);
          const isDisconnected = previousIsFollowing && connectionStatus === "accepted";
          toast({
            title: isDisconnected ? t("toasts.disconnected") : t("toasts.canceled"),
            description: isDisconnected
              ? t("toasts.disconnectedDesc", { name: user.name })
              : t("toasts.canceledDesc", { name: user.name }),
            duration: 2000,
          });
        }
      } else {
        const response = await connectWithUser(targetUser.id);
        const createdConnectionId =
          response?.id != null ? String(response.id) : response?.data?.id != null ? String(response.data.id) : previousConnectionId;
        setCurrentConnectionId(createdConnectionId ?? null);
        setConnectionStatus("pending");
        setIsRecipient(false);
        toast({
          title: t("toasts.requestSent"),
          description: t("toasts.requestSentDesc", { name: user.name }),
          duration: 2000,
        });
      }
      setRelationActionUnavailable(false);
    } catch (error: any) {
      setIsFollowing(previousIsFollowing);
      setCurrentConnectionId(previousConnectionId);
      if (isApiRequestErrorStatus(error, 403)) {
        setRelationActionUnavailable(true);
      }

      toast({
        title: t("toasts.error"),
        description:
          error?.message ||
          (previousIsFollowing ? t("toasts.errorDesc") : t("toasts.errorDesc")),
        variant: "destructive",
      });
    } finally {
      setIsFollowingLoading(false);
    }
  };

  const handleViewProfile = (profileUsername?: string, connectionName?: string, showToast = false) => {
    if (!profileUsername) {
      toast({
        title: t("toasts.unavailableProfile"),
        description: t("toasts.missingUsername"),
        variant: "destructive",
      });
      return;
    }

    const targetPath = `/profile/${encodeURIComponent(profileUsername)}`;
    if (location.pathname !== targetPath) {
      navigate(targetPath);
    }

    if (showToast && connectionName) {
      toast({
        title: t("toasts.navigatingProfile"),
        description: t("toasts.navigatingProfileDesc", { name: connectionName }),
        duration: 2000,
      });
    }
  };

  const handleDownloadFile = (resourceId?: string | number, fileName?: string) => {
    if (!resourceId) {
      toast({
        title: t("toasts.downloadUnavailable"),
        description: t("toasts.invalidResourceId"),
        variant: "destructive",
      });
      return;
    }

    const found = userResources.find((r: any) => String(r.id) === String(resourceId));
    downloadQueue.enqueueResourceDownload({
      resourceId,
      title: fileName || found?.title || `Ressource #${resourceId}`,
      fileSize: found?.fileSize ?? found?.file_size ?? null,
    });
  };

  const handleMoodChange = async (mood: string) => {
    setIsSavingMood(true);
    try {
      await updateUserProfile({ current_mood: mood });
      await refreshUser();
      setShowMoodModal(false);
      toast({ title: t("toasts.moodUpdated"), description: t("toasts.moodUpdatedDesc"), duration: 2000 });
    } catch (error: any) {
      toast({ title: t("toasts.error"), description: error?.message || t("toasts.errorDesc"), variant: "destructive" });
    } finally {
      setIsSavingMood(false);
    }
  };

  const cardClasses = cn(
    "transition-all duration-200",
    isMobile ? "rounded-none border-x-0 border-t-0 shadow-none bg-card" : "border border-border/40 rounded-2xl bg-card/40 overflow-hidden"
  );

  if (loading) {
    return (
      <div className="min-h-screen w-full bg-gradient-to-br from-background to-accent/20">
        <div className="container max-w-4xl mx-auto py-0 px-0 sm:py-4 space-y-4">
          <ProfileSkeleton cardClasses={cardClasses} />
        </div>
      </div>
    );
  }

  if (!loading && profileLoadError) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-background to-accent/20">
        <div className="container max-w-4xl mx-auto py-6 px-4">
          <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-6 text-center space-y-2">
            <h2 className="text-base font-semibold text-destructive">{t("errors.loadTitle")}</h2>
            <p className="text-sm text-muted-foreground">
              {profileUnavailableDueToOnboarding
                ? t("errors.onboardingPending")
                : t("errors.invalidProfile")}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div key={`${username || "current"}`} className="min-h-screen bg-gradient-to-br from-background to-accent/20">
      <Suspense fallback={null}>
        {showAvatarModal && (
          <ImageUploadModal
            isOpen={showAvatarModal}
            onClose={() => setShowAvatarModal(false)}
            onSave={async (f) => {
              await uploadAvatar(currentUser!.id, f);
              toast({ title: t("toasts.avatarUpdated"), duration: 3000 });
              setShowAvatarModal(false);
              await refreshUser();
            }}
            title={t("avatarModal.title")}
            description={t("avatarModal.desc")}
            currentImage={currentUser?.avatar ?? undefined}
            shape="round"
            aspectRatio={1}
          />
        )}
        {showCoverPhotoModal && (
          <ImageUploadModal
            isOpen={showCoverPhotoModal}
            onClose={() => setShowCoverPhotoModal(false)}
            onSave={async (f) => {
              await uploadCoverPhoto(currentUser!.id, f);
              toast({ title: t("toasts.coverUpdated"), duration: 3000 });
              setShowCoverPhotoModal(false);
              await refreshUser();
            }}
            title={t("coverModal.title")}
            description={t("coverModal.desc")}
            currentImage={currentUser?.coverPhoto ?? undefined}
            shape="rect"
            aspectRatio={16 / 5}
          />
        )}
      </Suspense>

      <div className="container max-w-4xl mx-auto py-0 px-0 sm:py-4 space-y-4">
        <ProfileHeader
          user={user}
          currentUser={currentUser}
          isOwnProfile={isOwnProfile}
          cardClasses={cardClasses}
          animateScore={animateScore}
          isFollowing={isFollowing}
          isFollowingLoading={isFollowingLoading}
          relationActionUnavailable={relationActionUnavailable}
          connectionStatus={connectionStatus}
          isRecipient={isRecipient}
          onFollow={handleFollow}
          onOpenAvatarModal={() => setShowAvatarModal(true)}
          onOpenCoverModal={() => setShowCoverPhotoModal(true)}
          onOpenMoodModal={() => setShowMoodModal(true)}
          onRefreshUser={refreshUser}
        />

        {/* Custom Tabs Bar */}
        <div className="mt-4 campus-animate-slide-up w-full overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <ul className="inline-grid grid-flow-col text-center border-b border-border/40 text-muted-foreground min-w-full">
            {(isTargetPartner
              ? [
                  { id: "posts", label: t("tabs.posts") },
                  { id: "about", label: t("tabs.about") },
                ]
              : [
                  { id: "posts", label: t("tabs.posts") },
                  { id: "about", label: t("tabs.about") },
                  { id: "connections", label: t("tabs.connections") },
                  { id: "contributions", label: t("tabs.contributions") },
                ]
            ).map((tab) => (
              <li key={tab.id}>
                <button
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "w-full flex justify-center px-4 whitespace-nowrap border-b-4 py-4 transition-all duration-200 text-sm font-medium",
                    activeTab === tab.id
                      ? "border-primary text-primary"
                      : "border-transparent hover:text-primary hover:border-primary"
                  )}
                >
                  {tab.label}
                </button>
              </li>
            ))}
          </ul>

          {activeTab === "posts" && <ProfilePostsTab isOwnProfile={isOwnProfile} posts={userPostsData} isLoading={postsQuery.isLoading} />}

          {activeTab === "connections" && (
            <ProfileConnectionsTab connections={userConnections} onViewProfile={handleViewProfile} />
          )}

          {activeTab === "about" && (
            <ProfileAboutTab user={user} isOwnProfile={isOwnProfile} displayStudyYear={displayStudyYear} />
          )}

          {activeTab === "contributions" && (
            <ProfileContributionsTab
              sharedFiles={user.sharedFiles}
              userName={user.name}
              loading={loading}
              resourcesAvailable={resourcesAvailable}
              downloadingIds={downloadingResourceIds}
              onDownloadFile={handleDownloadFile}
            />
          )}
        </div>

        <ProfileMoodModal
          open={showMoodModal}
          onOpenChange={setShowMoodModal}
          currentMood={user.currentMood}
          onSaveMood={handleMoodChange}
          isSaving={isSavingMood}
        />
      </div>
    </div>
  );
}
export default Profile;
