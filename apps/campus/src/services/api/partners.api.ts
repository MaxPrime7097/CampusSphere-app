/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  apiFetch,
  getAccessToken,
  normalizePosts,
  normalizeSpheres,
  normalizeUser,
  setAccountType,
  setTokens,
  unwrapItem,
  unwrapList,
} from "./client";
import type { ImpactPartner, PartnerOrganizationType, PartnerSocialLink, UserProfile } from "@/types";

export interface RegisterPartnerInput {
  name: string;
  organizationType: PartnerOrganizationType | string;
  email: string;
  password: string;
  sector?: string;
  city?: string;
  website?: string;
  description?: string;
}

export interface LoginPartnerInput {
  email: string;
  password: string;
}

export interface UpdatePartnerInput {
  name?: string;
  organizationType?: PartnerOrganizationType | string;
  sector?: string;
  description?: string;
  city?: string;
  website?: string;
  socialLinks?: PartnerSocialLink[];
}

function normalizePartner(raw: any): ImpactPartner {
  return {
    id: Number(raw?.id ?? 0),
    slug: String(raw?.slug ?? ""),
    name: String(raw?.name ?? ""),
    email: raw?.email ? String(raw.email) : undefined,
    organizationType: String(raw?.organizationType ?? raw?.organization_type ?? "entreprise").toLowerCase(),
    sector: String(raw?.sector ?? ""),
    description: String(raw?.description ?? ""),
    website: String(raw?.website ?? ""),
    city: String(raw?.city ?? ""),
    logo: raw?.logo ?? raw?.avatar ?? null,
    avatar: raw?.logo ?? raw?.avatar ?? null,
    coverPhoto: raw?.coverPhoto ?? raw?.cover_photo ?? null,
    socialLinks: Array.isArray(raw?.socialLinks ?? raw?.social_links)
      ? (raw?.socialLinks ?? raw?.social_links)
      : [],
    isVerified: Boolean(raw?.isVerified ?? raw?.is_verified ?? false),
    verifiedAt: raw?.verifiedAt ?? raw?.verified_at ?? null,
    isActive: raw?.isActive ?? raw?.is_active ?? true,
    followersCount: Number(raw?.followersCount ?? raw?.followers_count ?? 0),
    postsCount: Number(raw?.postsCount ?? raw?.posts_count ?? 0),
    eventsCount: Number(raw?.eventsCount ?? raw?.events_count ?? 0),
    spheresCount: Number(raw?.spheresCount ?? raw?.spheres_count ?? 0),
    isFollowing: Boolean(raw?.isFollowing ?? raw?.is_following ?? false),
    createdAt: raw?.createdAt ?? raw?.created_at,
    updatedAt: raw?.updatedAt ?? raw?.updated_at,
  };
}

export async function registerPartner(
  data: RegisterPartnerInput,
): Promise<{ partner: ImpactPartner; user: UserProfile | null; tokens: { accessToken: string; refreshToken: string } }> {
  const res = await apiFetch<any>("api/partners/auth/register/", {
    method: "POST",
    body: data,
    skipAuth: true,
  });
  const payload = unwrapItem<any>(res);
  const access = payload?.tokens?.accessToken;
  const refresh = payload?.tokens?.refreshToken;
  if (access) {
    setAccountType("partner");
    setTokens(access, refresh);
  }
  return {
    partner: normalizePartner(payload?.partner),
    user: normalizeUser(payload?.user),
    tokens: payload?.tokens,
  };
}

export async function loginPartner(
  data: LoginPartnerInput,
): Promise<{ partner: ImpactPartner; user: UserProfile | null; tokens: { accessToken: string; refreshToken: string } }> {
  const res = await apiFetch<any>("api/partners/auth/login/", {
    method: "POST",
    body: data,
    skipAuth: true,
  });
  const payload = unwrapItem<any>(res);
  const access = payload?.tokens?.accessToken;
  const refresh = payload?.tokens?.refreshToken;
  if (access) {
    setAccountType("partner");
    setTokens(access, refresh);
  }
  return {
    partner: normalizePartner(payload?.partner),
    user: normalizeUser(payload?.user),
    tokens: payload?.tokens,
  };
}

export async function getMyPartnerProfile(token?: string): Promise<ImpactPartner> {
  const res = await apiFetch<any>("api/partners/me/", { token: token || getAccessToken() });
  return normalizePartner(unwrapItem(res));
}

export async function updateMyPartnerProfile(data: UpdatePartnerInput, token?: string): Promise<ImpactPartner> {
  const res = await apiFetch<any>("api/partners/me/", {
    method: "PATCH",
    body: data,
    token: token || getAccessToken(),
  });
  return normalizePartner(unwrapItem(res));
}

export async function uploadPartnerLogo(file: File, token?: string): Promise<ImpactPartner> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await apiFetch<any>("api/partners/me/logo/", {
    method: "POST",
    body: formData,
    token: token || getAccessToken(),
  });
  const payload = unwrapItem<any>(res);
  return normalizePartner(payload?.partner ?? payload);
}

export async function changePartnerPassword(
  currentPassword: string,
  newPassword: string,
  token?: string,
): Promise<{ message?: string }> {
  const res = await apiFetch<any>("api/partners/me/change-password/", {
    method: "POST",
    body: {
      current_password: currentPassword,
      new_password: newPassword,
    },
    token: token || getAccessToken(),
  });
  const payload = unwrapItem<any>(res);
  const access = payload?.tokens?.accessToken;
  const refresh = payload?.tokens?.refreshToken;
  if (access) {
    setAccountType("partner");
    setTokens(access, refresh);
  }
  return { message: res?.message };
}

export async function uploadPartnerCover(file: File, token?: string): Promise<ImpactPartner> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await apiFetch<any>("api/partners/me/cover/", {
    method: "POST",
    body: formData,
    token: token || getAccessToken(),
  });
  const payload = unwrapItem<any>(res);
  return normalizePartner(payload?.partner ?? payload);
}

export async function getImpactPartners(params?: {
  type?: string;
  search?: string;
  verified?: boolean;
  page?: number;
  pageSize?: number;
}): Promise<ImpactPartner[]> {
  const query = new URLSearchParams();
  if (params?.type && params.type !== "all") query.set("type", params.type);
  if (params?.search?.trim()) query.set("search", params.search.trim());
  if (params?.verified) query.set("verified", "true");
  if (params?.page) query.set("page", String(params.page));
  if (params?.pageSize) query.set("page_size", String(params.pageSize));
  const qs = query.toString() ? `?${query.toString()}` : "";
  const res = await apiFetch<any>(`api/partners/${qs}`);
  return unwrapList(res).map(normalizePartner);
}

export async function getImpactPartner(slugOrId: string | number): Promise<ImpactPartner> {
  const res = await apiFetch<any>(`api/partners/${encodeURIComponent(String(slugOrId))}/`);
  return normalizePartner(unwrapItem(res));
}

export async function getPartnerPosts(slugOrId: string | number) {
  const res = await apiFetch<any>(`api/partners/${encodeURIComponent(String(slugOrId))}/posts/`);
  return normalizePosts(unwrapList(res));
}

export async function getPartnerEvents(slugOrId: string | number) {
  const res = await apiFetch<any>(`api/partners/${encodeURIComponent(String(slugOrId))}/events/`);
  return unwrapList<any>(res).map((raw: any) => ({
    ...raw,
    startDate: raw?.startDate ?? raw?.start_date ?? "",
    endDate: raw?.endDate ?? raw?.end_date ?? null,
    isOnline: Boolean(raw?.isOnline ?? raw?.is_online),
    onlineLink: raw?.onlineLink ?? raw?.online_link ?? null,
    coverImage: raw?.coverImage ?? raw?.cover_image ?? null,
    maxAttendees: raw?.maxAttendees ?? raw?.max_attendees ?? null,
    isPublic: raw?.isPublic ?? raw?.is_public ?? true,
    isFeatured: Boolean(raw?.isFeatured ?? raw?.is_featured),
    eventMode: raw?.eventMode ?? raw?.event_mode ?? "campus",
    organizerName: raw?.organizerName ?? raw?.organizer_name ?? null,
    hasTicketing: Boolean(raw?.hasTicketing ?? raw?.has_ticketing),
    registrationUrl: raw?.registrationUrl ?? raw?.registration_url ?? null,
    attendeesCount: Number(raw?.attendeesCount ?? raw?.attendees_count ?? 0),
    userStatus: raw?.userStatus ?? raw?.user_status ?? null,
    createdAt: raw?.createdAt ?? raw?.created_at ?? "",
  }));
}

export async function getPartnerSpheres(slugOrId: string | number) {
  const res = await apiFetch<any>(`api/partners/${encodeURIComponent(String(slugOrId))}/spheres/`);
  return normalizeSpheres(unwrapList(res));
}

export async function followPartner(
  partnerId: number | string,
  token?: string,
): Promise<{ isFollowing: boolean; followersCount: number }> {
  const res = await apiFetch<any>(`api/partners/${partnerId}/follow/`, {
    method: "POST",
    token: token || getAccessToken(),
  });
  return unwrapItem(res) || { isFollowing: true, followersCount: 0 };
}

export async function unfollowPartner(
  partnerId: number | string,
  token?: string,
): Promise<{ isFollowing: boolean; followersCount: number }> {
  const res = await apiFetch<any>(`api/partners/${partnerId}/follow/`, {
    method: "DELETE",
    token: token || getAccessToken(),
  });
  return unwrapItem(res) || { isFollowing: false, followersCount: 0 };
}

export async function getPartnerFollowersCount(partnerId: number | string): Promise<number> {
  const res = await apiFetch<any>(`api/partners/${partnerId}/followers-count/`);
  const data = unwrapItem(res);
  return data?.count ?? 0;
}

export async function checkIsFollowingPartner(partnerId: number | string, token?: string): Promise<boolean> {
  const res = await apiFetch<any>(`api/partners/${partnerId}/is-following/`, {
    token: token || getAccessToken(),
  });
  const data = unwrapItem(res);
  return Boolean(data?.isFollowing);
}

// ── Admin Certification & Moderation ────────────────────────────────────────

export async function adminListPartners(
  params?: { status?: string; search?: string },
  token?: string,
): Promise<ImpactPartner[]> {
  const query = new URLSearchParams();
  if (params?.status && params.status !== "all") query.set("status", params.status);
  if (params?.search?.trim()) query.set("search", params.search.trim());
  const qs = query.toString() ? `?${query.toString()}` : "";
  const res = await apiFetch<any>(`api/partners/admin/list/${qs}`, {
    token: token || getAccessToken(),
  });
  return unwrapList(res).map(normalizePartner);
}

export async function adminVerifyPartner(id: number, isVerified: boolean, token?: string): Promise<ImpactPartner> {
  const res = await apiFetch<any>(`api/partners/admin/${id}/verify/`, {
    method: "PATCH",
    body: { isVerified },
    token: token || getAccessToken(),
  });
  return normalizePartner(unwrapItem(res));
}

export async function adminTogglePartnerStatus(id: number, isActive: boolean, token?: string): Promise<ImpactPartner> {
  const res = await apiFetch<any>(`api/partners/admin/${id}/status/`, {
    method: "PATCH",
    body: { isActive },
    token: token || getAccessToken(),
  });
  return normalizePartner(unwrapItem(res));
}

export async function adminDeletePartner(id: number, token?: string): Promise<void> {
  await apiFetch<any>(`api/partners/admin/${id}/`, {
    method: "DELETE",
    token: token || getAccessToken(),
  });
}
