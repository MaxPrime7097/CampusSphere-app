/* eslint-disable @typescript-eslint/no-explicit-any */
import { getApiBase, createSingleFlightRefresh } from "@cs/api-client";
import { isNativePlatform, nativeStorage } from "@cs/mobile";
import { normalizeResourceType } from "@/constants/resourceTypes";
import { parseBackendError } from "@/lib/errorUtils";
import type { UserProfile, Sphere, Post, Resource, PostFile } from "@/types";

export {
  parseBackendError,
  translateError,
  translateField,
  formatUserErrorMessage,
  isRateLimitOrQuotaError,
} from "@/lib/errorUtils";

// ============================================================================
// SUPABASE RATE LIMIT HELPERS
// ============================================================================

export type SupabaseRateLimitMetadata = {
  waitSeconds: number | null;
  originalMessage: string;
};

export class SupabaseRateLimitError extends Error {
  readonly waitSeconds: number | null;
  readonly status?: number;

  constructor(message: string, waitSeconds: number | null, status?: number) {
    super(message);
    this.name = "SupabaseRateLimitError";
    this.waitSeconds = waitSeconds;
    this.status = status;
  }
}

function extractWaitSecondsFromMessage(message: string): number | null {
  const sanitized = message.toLowerCase();
  const patterns = [
    /(\d+)\s*(?:s|sec|secs|second|seconds|seconde|secondes)/i,
    /(?:after|dans)\s*(\d+)\s*(?:s|sec|secs|second|seconds|seconde|secondes)?/i,
    /(?:in|wait)\s*(\d+)\s*(?:s|sec|secs|second|seconds|seconde|secondes)?/i,
  ];
  for (const pattern of patterns) {
    const match = sanitized.match(pattern);
    if (match?.[1]) {
      const waitSeconds = Number(match[1]);
      if (Number.isFinite(waitSeconds) && waitSeconds > 0) return waitSeconds;
    }
  }
  return null;
}

export function getSupabaseRateLimitMetadata(error: unknown): SupabaseRateLimitMetadata | null {
  const status = (error as any)?.status ?? (error as any)?.code;
  const message = String((error as any)?.message ?? "");
  const hasTooManyRequestsStatus = Number(status) === 429;
  const mentionsRateLimit = /too many requests|rate limit|security purposes/i.test(message);

  if (!hasTooManyRequestsStatus && !mentionsRateLimit) return null;

  return {
    waitSeconds: extractWaitSecondsFromMessage(message),
    originalMessage: message || "Too many requests",
  };
}

export function withSupabaseRateLimitError(error: unknown): never {
  const metadata = getSupabaseRateLimitMetadata(error);
  if (metadata) {
    throw new SupabaseRateLimitError(metadata.originalMessage, metadata.waitSeconds, Number((error as any)?.status) || undefined);
  }
  throw new Error((error as any)?.message || "Unexpected Supabase error");
}

// ============================================================================
// URL RESOLUTION & TOKENS
// ============================================================================

export const API_BASE_URL = getApiBase(import.meta.env.VITE_API_URL);

export function getFullUrl(path: string | null | undefined): string {
  if (!path) return "";
  if (path.startsWith("http") || path.startsWith("data:")) return path;
  const baseUrl = API_BASE_URL.replace(/\/$/, "");
  const cleanPath = path.replace(/^\//, "");
  return `${baseUrl}/${cleanPath}`;
}

export function getAccessToken(): string | undefined {
  try {
    const token = localStorage.getItem("access") || localStorage.getItem("access_token");
    return token || undefined;
  } catch {
    return undefined;
  }
}

export function getRefreshToken(): string | undefined {
  try {
    const token = localStorage.getItem("refresh") || localStorage.getItem("refresh_token");
    return token || undefined;
  } catch {
    return undefined;
  }
}

export function setTokens(access?: string | null, refresh?: string | null) {
  try {
    // Always clear legacy @cs/api-client sphera_* keys on token change/logout so a
    // stale token never overrides the active Campus user session.
    localStorage.removeItem("sphera_access");
    localStorage.removeItem("sphera_refresh");

    if (access == null) {
      localStorage.removeItem("access");
      localStorage.removeItem("access_token");
      if (isNativePlatform()) void nativeStorage.remove("campus_access");
    } else {
      localStorage.setItem("access", access);
      localStorage.setItem("access_token", access);
      if (isNativePlatform()) void nativeStorage.set("campus_access", access);
    }

    if (refresh == null) {
      localStorage.removeItem("refresh");
      localStorage.removeItem("refresh_token");
      if (isNativePlatform()) void nativeStorage.remove("campus_refresh");
    } else {
      localStorage.setItem("refresh", refresh);
      localStorage.setItem("refresh_token", refresh);
      if (isNativePlatform()) void nativeStorage.set("campus_refresh", refresh);
    }
  } catch {
    // ignore storage errors
  }
}

export async function hydrateNativeTokens(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    if (!getAccessToken()) {
      const savedAccess = await nativeStorage.get("campus_access");
      if (savedAccess) {
        localStorage.setItem("access", savedAccess);
        localStorage.setItem("access_token", savedAccess);
      }
    }
    if (!getRefreshToken()) {
      const savedRefresh = await nativeStorage.get("campus_refresh");
      if (savedRefresh) {
        localStorage.setItem("refresh", savedRefresh);
        localStorage.setItem("refresh_token", savedRefresh);
      }
    }
  } catch {
    // ignore hydration errors
  }
}

export type AuthAccountType = "user" | "partner";

const ACCOUNT_TYPE_STORAGE_KEY = "cs_account_type";

export function getAccountType(): AuthAccountType | null {
  try {
    const val = localStorage.getItem(ACCOUNT_TYPE_STORAGE_KEY);
    return val === "partner" || val === "user" ? val : null;
  } catch {
    return null;
  }
}

export function setAccountType(type: AuthAccountType | null) {
  try {
    if (!type) {
      localStorage.removeItem(ACCOUNT_TYPE_STORAGE_KEY);
    } else {
      localStorage.setItem(ACCOUNT_TYPE_STORAGE_KEY, type);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearTokens() {
  try {
    localStorage.removeItem("access");
    localStorage.removeItem("refresh");
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem(ACCOUNT_TYPE_STORAGE_KEY);
    if (isNativePlatform()) {
      void nativeStorage.remove("campus_access");
      void nativeStorage.remove("campus_refresh");
    }
  } catch {
    // ignore
  }
}

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export class ApiRequestError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
  }
}

export function isApiRequestErrorStatus(error: unknown, status: number): boolean {
  return (
    error instanceof ApiRequestError
      ? error.status === status
      : Boolean((error as any)?.message?.includes?.(`Request failed: ${status}`))
  );
}

// ============================================================================
// NORMALIZERS & UNWRAPPERS
// ============================================================================

export function toArray<T>(value: T[] | null | undefined): T[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

export function toNumber(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

export function unwrapItem<T = any>(response: any): T | null {
  if (!response) return null;
  if (response?.success !== undefined && response?.data !== undefined) {
    return response.data as T;
  }
  return response as T;
}

export function unwrapList<T = any>(response: any): T[] {
  if (!response) return [];
  if (Array.isArray(response)) return response as T[];
  if (response?.success !== undefined && Array.isArray(response?.data)) {
    return response.data as T[];
  }
  if (Array.isArray(response?.results)) {
    return response.results as T[];
  }
  if (Array.isArray(response?.data?.results)) {
    return response.data.results as T[];
  }
  return [];
}

export function normalizeUser(user: any): UserProfile | null {
  if (!user) return null;

  const currentMood = user.currentMood ?? user.current_mood ?? "";

  const firstName = user.firstName ?? user.first_name ?? "";
  const lastName = user.lastName ?? user.last_name ?? "";
  const fullNameFromApi = user.full_name ?? user.name ?? "";
  const constructedName = `${firstName || ""} ${lastName || ""}`.trim();
  const name = fullNameFromApi || constructedName || user.username || "Utilisateur";

  return {
    ...user,
    id: user.id,
    firstName,
    lastName,
    name,
    username: user.username ?? "",
    email: user.email ?? "",
    avatar:
      user.avatar ??
      user.profileImage ??
      user.profile_image ??
      user.avatarUrl ??
      user.avatar_url ??
      user.profilePicture ??
      user.profile_picture ??
      user.image ??
      user.imageUrl ??
      user.image_url ??
      null,
    coverPhoto: user.coverPhoto ?? user.cover_photo ?? null,
    bio: user.bio ?? "",
    university: user.university ?? "",
    faculty: user.faculty ?? "",
    studyYear: user.studyYear ?? user.study_year ?? "",
    studentId: user.studentId ?? user.student_id ?? "",
    campus: user.campus ?? "",
    town: user.town ?? "",
    language: Array.isArray(user.language) ? user.language : (user.language ? [user.language] : []),
    languages: Array.isArray(user.language) ? user.language : (user.language ? [user.language] : []),
    profileVisibility: user.profileVisibility ?? user.profile_visibility ?? "public",
    postVisibility: user.postVisibility ?? user.post_visibility ?? "public",
    dataExportRequestedAt: user.dataExportRequestedAt ?? user.data_export_requested_at ?? null,
    impactScore: Math.max(0, toNumber(user.impactScore ?? user.impact_score, 0)),
    currentMood,
    current_mood: currentMood,
    skills: toArray(user.skills),
    interests: toArray(user.interests),
    previousEducation: toArray(user.previousEducation ?? user.previous_education),
    experiences: toArray(user.experiences),
    portfolioLinks: toArray(user.portfolioLinks ?? user.portfolio_links),
    joinedSpheresCount: user.joinedSpheresCount ?? user.joined_spheres_count ?? 0,
    connectionsCount: user.connectionsCount ?? user.connections_count ?? 0,
    followersCount: toNumber(user.followersCount ?? user.followers_count, 0),
    isFollowing: Boolean(user.isFollowing ?? user.is_following ?? false),
    isPartner: Boolean(user.isPartner ?? user.is_partner ?? ((user.role || "").toLowerCase() === "impact_partner")),
    is_partner: Boolean(user.is_partner ?? user.isPartner ?? ((user.role || "").toLowerCase() === "impact_partner")),
    partnerId: user.partnerId ?? user.partner_id ?? null,
    partner_id: user.partner_id ?? user.partnerId ?? null,
    slug: user.slug ?? undefined,
    role: (user.role || "student").toLowerCase(),
    partnerProfile: user.partnerProfile ?? user.partner_profile ?? null,
    partner_profile: user.partnerProfile ?? user.partner_profile ?? null,
    dateJoined: user.dateJoined ?? user.date_joined ?? null,
    updatedAt: user.updatedAt ?? user.updated_at ?? null,
    phoneNumber: user.phoneNumber ?? user.phone_number ?? "",
    dateOfBirth: user.dateOfBirth ?? user.date_of_birth ?? "",
    isVerified: Boolean(user.is_verified ?? user.isVerified ?? false),
    is_profile_complete:
      Boolean(user.isPartner ?? user.is_partner) || (user.role || "").toLowerCase() === "impact_partner"
        ? true
        : Boolean(
            user.is_profile_complete ??
            user.isProfileComplete ??
            (Boolean(user.university?.trim()) && Boolean(user.faculty?.trim()) && Boolean(user.studyYear?.trim() || user.study_year?.trim()))
          ),
    stats: {
      posts: toNumber(user.posts_count ?? user.stats?.posts, 0),
      connections: toNumber(user.connections_count ?? user.stats?.connections, 0),
      contributions: toNumber(user.contributions_count ?? user.stats?.contributions, 0),
      followers: toNumber(user.followersCount ?? user.followers_count, 0),
    },
  };
}

export function normalizeUsers(users: any[] = []): UserProfile[] {
  return users.map((user) => normalizeUser(user)).filter(Boolean) as UserProfile[];
}

export function normalizeSphere(sphere: any): Sphere | null {
  if (!sphere) return null;

  const createdByInfo = normalizeUser(sphere.created_by_info ?? sphere.createdByInfo ?? sphere.creator_info);
  const sphereType = String(sphere.sphere_type ?? sphere.sphereType ?? sphere.type ?? "communaute").toLowerCase();
  const bannerUrl = sphere.banner_image_url ?? sphere.banner_image ?? sphere.banner_url ?? sphere.bannerUrl ?? sphere.banner ?? null;
  const requireApproval = Boolean(sphere.require_approval ?? sphere.requireApproval ?? false);
  const targetAudience = sphere.target_audience ?? sphere.targetAudience ?? "";
  const expiresAt = sphere.expires_at ?? sphere.expiresAt ?? null;
  const autoDeleteOnExpiry = Boolean(sphere.auto_delete_on_expiry ?? sphere.autoDeleteOnExpiry ?? false);
  const collaborationTypes = toArray(sphere.collaboration_types ?? sphere.collaborationTypes);
  const projectDeadline = sphere.project_deadline ?? sphere.projectDeadline ?? null;
  const projectBrief = sphere.project_brief ?? sphere.projectBrief ?? "";
  const expectedFormat = sphere.expected_format ?? sphere.expectedFormat ?? "";
  const pinnedRubricFileId = sphere.pinned_rubric_file_id ?? sphere.pinnedRubricFileId ?? null;

  return {
    ...sphere,
    project_deadline: projectDeadline,
    projectDeadline,
    project_brief: projectBrief,
    projectBrief,
    expected_format: expectedFormat,
    expectedFormat,
    pinned_rubric_file_id: pinnedRubricFileId,
    pinnedRubricFileId,
    name: sphere.name ?? "",
    description: sphere.description ?? "",
    category: sphere.category ?? "",
    type: sphereType,
    sphere_type: sphereType,
    sphereType,
    color: sphere.color ?? "",
    icon: sphere.icon ?? "",
    banner: bannerUrl,
    banner_image_url: bannerUrl,
    objective: sphere.objective ?? "",
    targetAudience,
    target_audience: targetAudience,
    duration: sphere.duration ?? "",
    expiresAt,
    expires_at: expiresAt,
    autoDeleteOnExpiry,
    auto_delete_on_expiry: autoDeleteOnExpiry,
    collaborationTypes,
    collaboration_types: collaborationTypes,
    isPrivate: Boolean(sphere.is_private ?? sphere.isPrivate ?? false),
    is_private: Boolean(sphere.is_private ?? sphere.isPrivate ?? false),
    requireApproval,
    require_approval: requireApproval,
    memberCount: toNumber(sphere.member_count ?? sphere.memberCount, 0),
    member_count: toNumber(sphere.member_count ?? sphere.memberCount, 0),
    progression: toNumber(sphere.progression ?? sphere.progressionPercentage, 0),
    createdBy: sphere.created_by ?? sphere.createdBy ?? createdByInfo?.id ?? null,
    createdByInfo,
    isMember: Boolean(sphere.is_member ?? sphere.isMember ?? false),
    is_member: Boolean(sphere.is_member ?? sphere.isMember ?? false),
    membershipStatus: sphere.membership_status ?? sphere.membershipStatus ?? null,
    membership_status: sphere.membership_status ?? sphere.membershipStatus ?? null,
    userRole: sphere.user_role ?? sphere.userRole ?? null,
    user_role: sphere.user_role ?? sphere.userRole ?? null,
    createdAt: sphere.created_at ?? sphere.createdAt ?? null,
    updatedAt: sphere.updated_at ?? sphere.updatedAt ?? null,
  };
}

export function normalizeSpheres(spheres: any[] = []): Sphere[] {
  return spheres.map((sphere) => normalizeSphere(sphere)).filter(Boolean) as Sphere[];
}

export function normalizePostFiles(files: any[] | null | undefined): PostFile[] {
  return toArray(files).map((file) => {
    if (typeof file === "string") {
      return {
        id: null,
        name: file.split("/").pop() || "",
        url: getFullUrl(file),
        type: "",
        size: 0,
      };
    }

    return {
      ...file,
      id: file?.id ?? null,
      name: file?.name ?? file?.original_name ?? "",
      url: getFullUrl(file?.url ?? file?.file_url ?? file?.file ?? ""),
      type: file?.type ?? file?.file_type ?? "",
      size: toNumber(file?.size ?? file?.file_size, 0),
    };
  });
}

export function normalizeResource(resource: any): Resource | null {
  if (!resource) return null;

  const authorInfo = normalizeUser(resource.author_info ?? resource.authorInfo);
  const downloads = toNumber(
    resource.download_count ?? resource.downloadCount ?? resource.downloads_count ?? resource.stats?.downloads,
    0
  );
  const views = toNumber(
    resource.view_count ?? resource.viewCount ?? resource.views_count ?? resource.stats?.views,
    0
  );
  const saves = toNumber(
    resource.saves_count ?? resource.savesCount ?? resource.stats?.saves,
    0
  );

  return {
    ...resource,
    title: resource.title ?? "",
    description: resource.description ?? "",
    subject: resource.subject ?? "other",
    type: normalizeResourceType(resource.type),
    category: resource.category ?? "",
    tags: toArray(resource.tags),
    visibility: resource.visibility ?? "public",
    fileUrl: resource.file_url ?? resource.fileUrl ?? resource.file ?? "",
    fileSize: resource.file_size ?? resource.fileSize ?? "",
    isSaved: resource.is_saved ?? resource.isSaved ?? false,
    canEdit: resource.can_edit ?? resource.canEdit ?? false,
    canDelete: resource.can_delete ?? resource.canDelete ?? false,
    downloadCount: downloads,
    viewCount: views,
    stats: {
      ...(resource.stats ?? {}),
      downloads,
      views,
      saves,
    },
    impactScore: Math.max(0, toNumber(resource.impact_score ?? resource.impactScore, 0)),
    userImpactRating: resource.user_impact_rating ?? resource.userImpactRating ?? null,
    author: authorInfo,
    authorId: resource.author ?? resource.author_id ?? authorInfo?.id ?? null,
    authorName: authorInfo?.name ?? resource.author_name ?? "",
    createdAt: resource.created_at ?? resource.createdAt ?? null,
    updatedAt: resource.updated_at ?? resource.updatedAt ?? null,
  };
}

export function normalizeResources(resources: any[] = []): Resource[] {
  return resources.map((resource) => normalizeResource(resource)).filter(Boolean) as Resource[];
}

export function normalizePost(post: any): Post | null {
  if (!post) return null;

  const authorInfo = normalizeUser(post.author_info ?? post.authorInfo ?? post.author);
  const sphereInfo = normalizeSphere(post.sphere_info ?? post.sphereInfo);

  return {
    ...post,
    content: post.content ?? "",
    image: getFullUrl(post.image ?? post.post_image ?? post.banner),
    category: post.category ?? "",
    visibility: post.visibility ?? "public",
    subject: post.subject ?? "",
    type: post.type ?? "",
    audience: post.audience ?? "",
    location: post.location ?? "",
    tags: toArray(post.tags),
    files: normalizePostFiles(post.files),
    allowComments: post.allow_comments ?? post.allowComments ?? true,
    isPinned: post.is_pinned ?? post.isPinned ?? false,
    likesCount: toNumber(post.likes_count ?? post.likesCount, 0),
    commentsCount: toNumber(post.comments_count ?? post.commentsCount, 0),
    impactScore: Math.max(0, toNumber(post.impact_score ?? post.impactScore, 0)),
    userImpactRating: post.user_impact_rating ?? post.userImpactRating ?? null,
    isLiked: post.is_liked ?? post.isLiked ?? false,
    isSaved: post.is_saved ?? post.isSaved ?? false,
    canEdit: post.can_edit ?? post.canEdit ?? false,
    canDelete: post.can_delete ?? post.canDelete ?? false,
    recentComments: toArray(post.recent_comments ?? post.recentComments),
    author: authorInfo,
    authorId: post.author ?? authorInfo?.id ?? null,
    sphere: sphereInfo,
    sphereId: post.sphere ?? sphereInfo?.id ?? null,
    createdAt: post.created_at ?? post.createdAt ?? null,
    updatedAt: post.updated_at ?? post.updatedAt ?? null,
  };
}

export function normalizePosts(posts: any[] = []): Post[] {
  return posts.map((post) => normalizePost(post)).filter(Boolean) as Post[];
}

// ============================================================================
// CORE API FETCH WITH AUTO REFRESH
// ============================================================================

const refreshController = createSingleFlightRefresh({
  getApiBase: () => API_BASE_URL,
  getRefreshToken: () => getRefreshToken() ?? null,
  setTokens,
});

export const performRefreshRaw = refreshController.performRefreshRaw;
export const refreshAccessTokenOnce = refreshController.refreshOnce;

/** Executes fetch with credentials and a single-flight 401 refresh retry when using stored auth. */
export async function fetchWithAuthRefresh(
  url: string,
  options: { method?: string; token?: string; signal?: AbortSignal; headers?: Record<string, string> } = {},
): Promise<Response> {
  const { method = "GET", token, signal, headers: extraHeaders } = options;
  const effectiveToken = token || getAccessToken();

  const doFetch = (bearer?: string) =>
    fetch(url, {
      method,
      headers: {
        ...(extraHeaders ?? {}),
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      },
      credentials: "include",
      signal,
    });

  let response = await doFetch(effectiveToken);

  if (response.status === 401 && !token) {
    const nextToken = await refreshAccessTokenOnce();
    if (nextToken && nextToken !== "TEMPORARY_ERROR") {
      response = await doFetch(nextToken);
    }
  }

  return response;
}

export async function apiFetch<T>(
  path: string,
  options: {
    method?: HttpMethod;
    body?: unknown;
    token?: string;
    headers?: Record<string, string>;
    signal?: AbortSignal;
    skipAuth?: boolean;
    _retry?: boolean;
  } = {}
): Promise<T> {
  const { method = "GET", body, token, headers = {}, signal, skipAuth = false, _retry = false } = options as any;
  const url = path.startsWith("http") ? path : `${API_BASE_URL.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;

  const effectiveToken = skipAuth ? undefined : (token ?? getAccessToken());

  const builtHeaders: Record<string, string> = {
    ...(effectiveToken ? { Authorization: `Bearer ${effectiveToken}` } : {}),
    ...headers,
  };

  if (
    body !== undefined &&
    !(body instanceof FormData) &&
    !Object.prototype.hasOwnProperty.call(builtHeaders, "Content-Type")
  ) {
    builtHeaders["Content-Type"] = "application/json";
  }

  const serializedBody =
    body instanceof FormData
      ? body
      : typeof body === "string"
        ? body
        : body !== undefined
          ? JSON.stringify(body)
          : undefined;

  const res = await fetch(url, {
    method,
    headers: builtHeaders,
    body: serializedBody,
    credentials: "include",
    signal,
  });

  const contentType = (res.headers.get("content-type") || "").toLowerCase();

  if (!res.ok) {
    if (res.status === 401 && !_retry && !skipAuth) {
      const refreshRes = await refreshAccessTokenOnce();
      if (refreshRes && refreshRes !== "TEMPORARY_ERROR") {
        return apiFetch<T>(path, { ...options, token: refreshRes, _retry: true });
      }
      if (refreshRes === "TEMPORARY_ERROR") {
        // Network issue or server hiccup: DO NOT wipe user session!
        throw new ApiRequestError("Problème temporaire de connexion. Veuillez réessayer.", 401);
      }
      // Only clear tokens when the refresh token was definitively rejected (401/403)
      clearTokens();
    }

    let errMsg = `Request failed: ${res.status}`;

    if (contentType.includes("application/json")) {
      try {
        const errJson = await res.json();
        errMsg = parseBackendError(errJson, res.status) || errMsg;
      } catch {
        // parsing json failed, fallback will be used
      }
    } else {
      try {
        const text = await res.text();
        if (text) errMsg = text;
      } catch {
        // ignore
      }
    }

    throw new ApiRequestError(errMsg, res.status);
  }

  if (contentType.includes("application/json")) {
    return (await res.json()) as T;
  }

  return (await res.text()) as unknown as T;
}

export const http = { apiFetch };
