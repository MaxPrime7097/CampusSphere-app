/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  apiFetch,
  getAccessToken,
  unwrapItem,
} from "./client";

// ============================================================================
// SEARCH
// ============================================================================

export async function globalSearch(query: string, type: string = 'all', limit: number = 10, token?: string) {
  return apiFetch<{ success: boolean; data: any }>(`api/search/?q=${encodeURIComponent(query)}&type=${type}&limit=${limit}`, {
    token: token || getAccessToken(),
  });
}

export async function searchSuggestions(query: string, token?: string) {
  return apiFetch<any[]>(`api/search/suggestions/?q=${encodeURIComponent(query)}`, {
    token: token || getAccessToken(),
  });
}

export async function getFilterOptions(token?: string) {
  return apiFetch<any>("api/filters/", { token: token || getAccessToken() });
}

// ============================================================================
// UPLOAD
// ============================================================================

export async function uploadFile(file: File, type: string = "other", token?: string) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('type', type);
  return apiFetch<any>("api/upload/", {
    method: "POST",
    body: formData,
    token: token || getAccessToken(),
  });
}

export async function uploadAvatar(userId: number | string, file: File, token?: string) {
  const formData = new FormData();
  formData.append('file', file);
  return apiFetch<any>(`api/users/${userId}/avatar/`, {
    method: "POST",
    body: formData,
    token: token || getAccessToken(),
  });
}

export async function uploadCoverPhoto(userId: number | string, file: File, token?: string) {
  const formData = new FormData();
  formData.append('file', file);
  return apiFetch<any>(`api/users/${userId}/cover/`, {
    method: "POST",
    body: formData,
    token: token || getAccessToken(),
  });
}

export async function getUserUploads(token?: string) {
  return apiFetch<any[]>("api/uploads/", { token: token || getAccessToken() });
}

export async function getUploadStats(token?: string) {
  return apiFetch<any>("api/uploads/stats/", { token: token || getAccessToken() });
}

// ============================================================================
// CONTACT MESSAGES
// ============================================================================

export async function submitContactMessage(data: { name: string; email: string; subject: string; message: string; newsletter: boolean }) {
  return apiFetch<any>("api/users/contact/", {
    method: "POST",
    body: data,
  });
}

export async function getContactMessages(token?: string) {
  const response = await apiFetch<any>("api/users/admin/contact-messages/", { token: token || getAccessToken() });
  return unwrapItem<any[]>(response) || [];
}

export async function markContactMessageAsRead(id: number, token?: string) {
  return apiFetch<any>(`api/users/admin/contact-messages/${id}/`, {
    method: "PATCH",
    body: { is_read: true },
    token: token || getAccessToken(),
  });
}

export async function deleteContactMessage(id: number, token?: string) {
  return apiFetch<any>(`api/users/admin/contact-messages/${id}/`, {
    method: "DELETE",
    token: token || getAccessToken(),
  });
}

// ============================================================================
// IN-APP FEEDBACK, BUGS & RATINGS / TESTIMONIALS
// ============================================================================

export type FeedbackAppValue = "campus" | "sphera";
export type FeedbackCategoryType = "bug" | "idea" | "ux" | "support" | "other";
export type FeedbackStatusType = "new" | "in_progress" | "resolved" | "archived";

export interface FeedbackUserBrief {
  id: number;
  username: string;
  name: string;
  email: string;
  avatar: string | null;
  university: string;
  faculty: string;
  is_verified: boolean;
}

export interface AppFeedbackItem {
  id: number;
  user_id: number | null;
  user: FeedbackUserBrief | null;
  name: string;
  email: string;
  app: FeedbackAppValue;
  category: FeedbackCategoryType;
  subject: string;
  message: string;
  page_url: string;
  app_version: string;
  user_agent: string;
  status: FeedbackStatusType;
  admin_note: string;
  created_at: string;
  updated_at: string;
}

export interface AppReviewItem {
  id: number;
  user_id: number;
  user: FeedbackUserBrief | null;
  app: FeedbackAppValue;
  rating: number;
  comment: string;
  allow_public_testimonial: boolean;
  is_featured: boolean;
  is_read: boolean;
  created_at: string;
  updated_at: string;
}

export interface AdminFeedbackSummary {
  total_feedbacks: number;
  new_feedbacks: number;
  total_reviews: number;
  unread_reviews: number;
  public_testimonials: number;
  featured_reviews: number;
  average_rating: number;
  campus_average_rating: number;
  campus_review_count: number;
  sphera_average_rating: number;
  sphera_review_count: number;
  rating_distribution: Record<number, number>;
}

export async function submitAppFeedback(
  data: {
    app: FeedbackAppValue;
    category: FeedbackCategoryType;
    subject?: string;
    message: string;
    name?: string;
    email?: string;
    page_url?: string;
    app_version?: string;
    user_agent?: string;
  },
  token?: string,
) {
  return apiFetch<{ success: boolean; data: AppFeedbackItem }>("api/feedback/", {
    method: "POST",
    body: data,
    token: token || getAccessToken(),
  });
}

export async function getMyAppReview(app: FeedbackAppValue = "campus", token?: string) {
  const response = await apiFetch<{ success: boolean; data: AppReviewItem | null }>(
    `api/feedback/my-review/?app=${encodeURIComponent(app)}`,
    {
      token: token || getAccessToken(),
    },
  );
  return unwrapItem<AppReviewItem | null>(response) ?? null;
}

export async function submitAppReview(
  data: {
    app: FeedbackAppValue;
    rating: number;
    comment?: string;
    allow_public_testimonial?: boolean;
  },
  token?: string,
) {
  const response = await apiFetch<{ success: boolean; data: AppReviewItem }>("api/feedback/review/", {
    method: "POST",
    body: data,
    token: token || getAccessToken(),
  });
  return unwrapItem<AppReviewItem>(response);
}

export async function getAdminFeedbackSummary(token?: string) {
  const response = await apiFetch<{ success: boolean; data: AdminFeedbackSummary }>("api/feedback/admin/summary/", {
    token: token || getAccessToken(),
  });
  return unwrapItem<AdminFeedbackSummary>(response);
}

export async function getAdminFeedbacks(
  params?: { app?: string; category?: string; status?: string; search?: string; page?: number; page_size?: number },
  token?: string,
) {
  const qs = new URLSearchParams();
  if (params?.app && params.app !== "all") qs.set("app", params.app);
  if (params?.category && params.category !== "all") qs.set("category", params.category);
  if (params?.status && params.status !== "all") qs.set("status", params.status);
  if (params?.search) qs.set("search", params.search);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.page_size) qs.set("page_size", String(params.page_size));
  const query = qs.toString() ? `?${qs.toString()}` : "";
  const response = await apiFetch<{ success: boolean; data: AppFeedbackItem[] }>(
    `api/feedback/admin/items/${query}`,
    {
      token: token || getAccessToken(),
    },
  );
  return unwrapItem<AppFeedbackItem[]>(response) || [];
}

export async function updateAdminFeedback(
  id: number,
  data: { status?: FeedbackStatusType; admin_note?: string },
  token?: string,
) {
  const response = await apiFetch<{ success: boolean; data: AppFeedbackItem }>(
    `api/feedback/admin/items/${id}/`,
    {
      method: "PATCH",
      body: data,
      token: token || getAccessToken(),
    },
  );
  return unwrapItem<AppFeedbackItem>(response);
}

export async function deleteAdminFeedback(id: number, token?: string) {
  return apiFetch<{ success: boolean; message?: string }>(`api/feedback/admin/items/${id}/`, {
    method: "DELETE",
    token: token || getAccessToken(),
  });
}

export async function getAdminReviews(
  params?: { app?: string; rating?: string | number; testimonial_only?: boolean; featured?: boolean; search?: string; page?: number; page_size?: number },
  token?: string,
) {
  const qs = new URLSearchParams();
  if (params?.app && params.app !== "all") qs.set("app", params.app);
  if (params?.rating && String(params.rating) !== "all") qs.set("rating", String(params.rating));
  if (params?.testimonial_only) qs.set("testimonial_only", "true");
  if (params?.featured) qs.set("featured", "true");
  if (params?.search) qs.set("search", params.search);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.page_size) qs.set("page_size", String(params.page_size));
  const query = qs.toString() ? `?${qs.toString()}` : "";
  const response = await apiFetch<{ success: boolean; data: AppReviewItem[] }>(
    `api/feedback/admin/reviews/${query}`,
    {
      token: token || getAccessToken(),
    },
  );
  return unwrapItem<AppReviewItem[]>(response) || [];
}

export async function updateAdminReview(
  id: number,
  data: { is_read?: boolean; is_featured?: boolean },
  token?: string,
) {
  const response = await apiFetch<{ success: boolean; data: AppReviewItem }>(
    `api/feedback/admin/reviews/${id}/`,
    {
      method: "PATCH",
      body: data,
      token: token || getAccessToken(),
    },
  );
  return unwrapItem<AppReviewItem>(response);
}

export async function deleteAdminReview(id: number, token?: string) {
  return apiFetch<{ success: boolean; message?: string }>(`api/feedback/admin/reviews/${id}/`, {
    method: "DELETE",
    token: token || getAccessToken(),
  });
}

// ============================================================================
// HEALTH & INFO
// ============================================================================

export async function healthCheck() {
  return apiFetch<{ status: string }>("api/health/");
}

export async function apiInfo() {
  return apiFetch<any>("api/info/");
}
