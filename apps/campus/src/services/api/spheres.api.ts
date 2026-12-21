/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  apiFetch,
  getAccessToken,
  normalizePosts,
  normalizeResources,
  normalizeSphere,
  normalizeSpheres,
  unwrapItem,
  unwrapList,
} from "./client";

export interface UpdateSphereMemberRequest {
  status?: "active" | "pending" | "inactive" | "banned";
  role?: "admin" | "moderator" | "member";
  project_role?: string;
}

export interface SphereMemberActionResponse {
  success?: boolean;
  message?: string;
  data?: {
    id?: number | string;
    status?: string;
    role?: string;
  };
}

// ============================================================================
// SPHERE CRUD & LIFECYCLE
// ============================================================================

export async function listSpheres(params?: Record<string, string | number>, token?: string) {
  const query = params
    ? `?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}`
    : "";
  const response = await apiFetch<any>(`api/spheres/${query}`, { token: token || getAccessToken() });
  return normalizeSpheres(unwrapList(response));
}

export async function getSphere(id: number | string, token?: string) {
  const response = await apiFetch<any>(`api/spheres/${id}/`, { token: token || getAccessToken() });
  return normalizeSphere(unwrapItem(response));
}

export async function createSphere(
  data: {
    name: string;
    description?: string;
    category?: string;
    sphere_type?: string;
    is_private?: boolean;
    require_approval?: boolean;
    color?: string;
    icon?: string;
    objective?: string;
    target_audience?: string;
    duration?: string;
    collaboration_types?: string[];
    project_deadline?: string | null;
    project_brief?: string;
    expected_format?: string;
    pinned_rubric_file_id?: number | null;
  },
  token?: string
) {
  const response = await apiFetch<any>("api/spheres/", {
    method: "POST",
    body: data,
    token: token || getAccessToken(),
  });
  return normalizeSphere(unwrapItem(response));
}

export async function updateSphere(
  id: number | string,
  data: Partial<{
    name: string;
    description: string;
    category: string;
    sphere_type: string;
    is_private: boolean;
    require_approval: boolean;
    duration: string;
    auto_delete_on_expiry: boolean;
    objective: string;
    target_audience: string;
    collaboration_types: string[];
    project_deadline: string | null;
    project_brief: string;
    expected_format: string;
    pinned_rubric_file_id: number | null;
  }>,
  token?: string
) {
  return apiFetch<any>(`api/spheres/${id}/`, {
    method: "PUT",
    body: data,
    token: token || getAccessToken(),
  });
}

export async function extendSphereDuration(
  id: number | string,
  duration: string,
  token?: string
) {
  const response = await apiFetch<any>(`api/spheres/${id}/extend-duration/`, {
    method: "POST",
    body: { duration },
    token: token || getAccessToken(),
  });
  return normalizeSphere(unwrapItem(response));
}

export async function deleteSphere(id: number | string, token?: string) {
  return apiFetch<any>(`api/spheres/${id}/`, {
    method: "DELETE",
    token: token || getAccessToken(),
  });
}

export async function joinSphere(id: number | string, payload: Record<string, unknown> = {}, token?: string) {
  return apiFetch<{ success: boolean; data?: any }>(`api/spheres/${id}/join/`, {
    method: "POST",
    body: payload,
    token: token || getAccessToken(),
  });
}

export async function leaveSphere(id: number | string, token?: string) {
  return apiFetch<{ success: boolean }>(`api/spheres/${id}/leave/`, {
    method: "POST",
    token: token || getAccessToken(),
  });
}

export async function cancelSphereJoinRequest(id: number | string, token?: string) {
  return apiFetch<{ success: boolean; message?: string }>(`api/spheres/${id}/cancel-request/`, {
    method: "DELETE",
    token: token || getAccessToken(),
  });
}

// ============================================================================
// SPHERE MEMBERS
// ============================================================================

export async function listSphereMembers(id: number | string, token?: string) {
  const response = await apiFetch<any>(`api/spheres/${id}/members/`, { token: token || getAccessToken() });
  return unwrapList<any>(response);
}

export async function addSphereMember(
  sphereId: number | string,
  data: { user: number | string; role?: string },
  token?: string
) {
  return apiFetch<any>(`api/spheres/${sphereId}/members/`, {
    method: "POST",
    body: {
      user: data.user,
      role: data.role ?? "member",
    },
    token: token || getAccessToken(),
  });
}

export async function updateSphereMember(
  sphereId: number | string,
  memberId: number | string,
  data: UpdateSphereMemberRequest,
  token?: string
) {
  return apiFetch<SphereMemberActionResponse>(`api/spheres/${sphereId}/members/${memberId}/`, {
    method: "PATCH",
    body: data,
    token: token || getAccessToken(),
  });
}

export async function removeSphereMember(
  sphereId: number | string,
  memberId: number | string,
  token?: string
) {
  return apiFetch<SphereMemberActionResponse>(`api/spheres/${sphereId}/members/${memberId}/`, {
    method: "DELETE",
    token: token || getAccessToken(),
  });
}

export async function getUserSpheres(token?: string) {
  const response = await apiFetch<any>("api/spheres/user/spheres/", { token: token || getAccessToken() });
  return normalizeSpheres(unwrapList(response));
}

export async function getSphereOverview(id: number | string, token?: string) {
  const response = await apiFetch<any>(`api/spheres/${id}/overview/`, { token: token || getAccessToken() });
  return unwrapItem<any>(response);
}

// ============================================================================
// BANNER & ASSETS
// ============================================================================

export async function uploadSphereBanner(id: number | string, file: File, token?: string) {
  const formData = new FormData();
  formData.append("banner", file);
  return apiFetch<{ success: boolean; banner_image_url: string | null }>(`api/spheres/${id}/banner/`, {
    method: "POST",
    body: formData,
    token: token || getAccessToken(),
  });
}

export async function removeSphereBanner(id: number | string, token?: string) {
  const formData = new FormData();
  formData.append("remove", "true");
  return apiFetch<{ success: boolean; banner_image_url: null }>(`api/spheres/${id}/banner/`, {
    method: "POST",
    body: formData,
    token: token || getAccessToken(),
  });
}

// ============================================================================
// SPHERE POSTS, RESOURCES & FILES
// ============================================================================

export async function getSpherePosts(sphereId: number | string, token?: string) {
  const response = await apiFetch<any>(`api/posts/sphere/${sphereId}/`, { token: token || getAccessToken() });
  return normalizePosts(unwrapList(response));
}

export async function getSphereResources(sphereId: number | string, token?: string) {
  const response = await apiFetch<any>(`api/resources/sphere/${sphereId}/`, { token: token || getAccessToken() });
  return normalizeResources(unwrapList(response));
}

export async function getSphereFiles(sphereId: number | string, token?: string) {
  const response = await apiFetch<any>(`api/spheres/${sphereId}/files/`, { token: token || getAccessToken() });
  return unwrapList<any>(response);
}

export async function uploadSphereFile(
  sphereId: number | string,
  file: File,
  title: string,
  tokenOrOptions?:
    | string
    | {
        token?: string;
        version_group_id?: string;
        category?: "brief" | "deliverable" | "reference" | "slides" | "general";
        is_pinned?: boolean;
      }
) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("title", title);
  let authToken: string | undefined;
  if (typeof tokenOrOptions === "string") {
    authToken = tokenOrOptions;
  } else if (tokenOrOptions) {
    authToken = tokenOrOptions.token;
    if (tokenOrOptions.version_group_id) formData.append("version_group_id", tokenOrOptions.version_group_id);
    if (tokenOrOptions.category) formData.append("category", tokenOrOptions.category);
    if (tokenOrOptions.is_pinned !== undefined) formData.append("is_pinned", String(tokenOrOptions.is_pinned));
  }
  return apiFetch<any>(`api/spheres/${sphereId}/files/`, {
    method: "POST",
    body: formData,
    token: authToken || getAccessToken(),
  });
}

export async function updateSphereFile(
  sphereId: number | string,
  fileId: number | string,
  data: Partial<{
    title: string;
    category: "brief" | "deliverable" | "reference" | "slides" | "general";
    review_status: "draft" | "review" | "final";
    is_pinned: boolean;
    set_as_rubric: boolean;
  }>,
  token?: string
) {
  const response = await apiFetch<any>(`api/spheres/${sphereId}/files/${fileId}/`, {
    method: "PATCH",
    body: data,
    token: token || getAccessToken(),
  });
  return unwrapItem<any>(response);
}

export async function updateMySphereProjectRole(
  sphereId: number | string,
  projectRole: string,
  token?: string
) {
  const response = await apiFetch<any>(`api/spheres/${sphereId}/members/me/role/`, {
    method: "PATCH",
    body: { project_role: projectRole },
    token: token || getAccessToken(),
  });
  return unwrapItem<any>(response);
}

// ============================================================================
// SPHERE ANNOUNCEMENTS
// ============================================================================

export async function listSphereAnnouncements(sphereId: number | string, token?: string) {
  const response = await apiFetch<any>(`api/spheres/${sphereId}/announcements/`, {
    token: token || getAccessToken(),
  });
  return unwrapList<any>(response);
}

export async function createSphereAnnouncement(
  sphereId: number | string,
  data: { title: string; content: string; is_pinned?: boolean },
  token?: string
) {
  const response = await apiFetch<any>(`api/spheres/${sphereId}/announcements/`, {
    method: "POST",
    body: data,
    token: token || getAccessToken(),
  });
  return unwrapItem<any>(response);
}

export async function updateSphereAnnouncement(
  sphereId: number | string,
  announcementId: number | string,
  data: Partial<{ title: string; content: string; is_pinned: boolean }>,
  token?: string
) {
  const response = await apiFetch<any>(`api/spheres/${sphereId}/announcements/${announcementId}/`, {
    method: "PATCH",
    body: data,
    token: token || getAccessToken(),
  });
  return unwrapItem<any>(response);
}

export async function deleteSphereAnnouncement(
  sphereId: number | string,
  announcementId: number | string,
  token?: string
) {
  return apiFetch<any>(`api/spheres/${sphereId}/announcements/${announcementId}/`, {
    method: "DELETE",
    token: token || getAccessToken(),
  });
}

// ============================================================================
// SPHERE MILESTONES
// ============================================================================

export async function listSphereMilestones(sphereId: number | string, token?: string) {
  const response = await apiFetch<any>(`api/spheres/${sphereId}/milestones/`, {
    token: token || getAccessToken(),
  });
  return unwrapList<any>(response);
}

export async function createSphereMilestone(
  sphereId: number | string,
  data: { title: string; description?: string; due_date?: string | null; status?: "todo" | "in_progress" | "done" },
  token?: string
) {
  const response = await apiFetch<any>(`api/spheres/${sphereId}/milestones/`, {
    method: "POST",
    body: data,
    token: token || getAccessToken(),
  });
  return unwrapItem<any>(response);
}

export async function updateSphereMilestone(
  sphereId: number | string,
  milestoneId: number | string,
  data: Partial<{ title: string; description: string; due_date: string | null; status: "todo" | "in_progress" | "done"; position: number }>,
  token?: string
) {
  const response = await apiFetch<any>(`api/spheres/${sphereId}/milestones/${milestoneId}/`, {
    method: "PATCH",
    body: data,
    token: token || getAccessToken(),
  });
  return unwrapItem<any>(response);
}

export async function deleteSphereMilestone(
  sphereId: number | string,
  milestoneId: number | string,
  token?: string
) {
  return apiFetch<any>(`api/spheres/${sphereId}/milestones/${milestoneId}/`, {
    method: "DELETE",
    token: token || getAccessToken(),
  });
}

// ============================================================================
// SPHERE PROJECT HUB (LINKS, MEETING NOTES, CHECKLIST)
// ============================================================================

export async function listSphereLinks(sphereId: number | string, token?: string) {
  const response = await apiFetch<any>(`api/spheres/${sphereId}/links/`, { token: token || getAccessToken() });
  return unwrapList<any>(response);
}

export async function createSphereLink(
  sphereId: number | string,
  data: { title: string; url: string; category?: string; is_pinned?: boolean },
  token?: string
) {
  const response = await apiFetch<any>(`api/spheres/${sphereId}/links/`, {
    method: "POST",
    body: data,
    token: token || getAccessToken(),
  });
  return unwrapItem<any>(response);
}

export async function updateSphereLink(
  sphereId: number | string,
  linkId: number | string,
  data: Partial<{ title: string; url: string; category: string; is_pinned: boolean }>,
  token?: string
) {
  const response = await apiFetch<any>(`api/spheres/${sphereId}/links/${linkId}/`, {
    method: "PATCH",
    body: data,
    token: token || getAccessToken(),
  });
  return unwrapItem<any>(response);
}

export async function deleteSphereLink(sphereId: number | string, linkId: number | string, token?: string) {
  return apiFetch<any>(`api/spheres/${sphereId}/links/${linkId}/`, {
    method: "DELETE",
    token: token || getAccessToken(),
  });
}

export async function listSphereMeetingNotes(sphereId: number | string, token?: string) {
  const response = await apiFetch<any>(`api/spheres/${sphereId}/meeting-notes/`, { token: token || getAccessToken() });
  return unwrapList<any>(response);
}

export async function createSphereMeetingNote(
  sphereId: number | string,
  data: {
    title: string;
    decisions: string;
    action_items?: Array<{ title: string; assignee_id?: number | null; assignee_name?: string; due_date?: string | null }>;
    next_meeting_at?: string | null;
    is_pinned?: boolean;
  },
  token?: string
) {
  const response = await apiFetch<any>(`api/spheres/${sphereId}/meeting-notes/`, {
    method: "POST",
    body: data,
    token: token || getAccessToken(),
  });
  return unwrapItem<any>(response);
}

export async function deleteSphereMeetingNote(sphereId: number | string, noteId: number | string, token?: string) {
  return apiFetch<any>(`api/spheres/${sphereId}/meeting-notes/${noteId}/`, {
    method: "DELETE",
    token: token || getAccessToken(),
  });
}

export async function createTasksFromMeetingNote(sphereId: number | string, noteId: number | string, token?: string) {
  const response = await apiFetch<any>(`api/spheres/${sphereId}/meeting-notes/${noteId}/create-tasks/`, {
    method: "POST",
    token: token || getAccessToken(),
  });
  return unwrapItem<any>(response);
}

export async function listSphereChecklist(sphereId: number | string, token?: string) {
  const response = await apiFetch<any>(`api/spheres/${sphereId}/checklist/`, { token: token || getAccessToken() });
  return unwrapList<any>(response);
}

export async function createSphereChecklistItem(
  sphereId: number | string,
  data: { section?: "review" | "defense"; label: string; assignee_id?: number | null },
  token?: string
) {
  const response = await apiFetch<any>(`api/spheres/${sphereId}/checklist/`, {
    method: "POST",
    body: data,
    token: token || getAccessToken(),
  });
  return unwrapItem<any>(response);
}

export async function updateSphereChecklistItem(
  sphereId: number | string,
  itemId: number | string,
  data: Partial<{ label: string; is_checked: boolean; section: "review" | "defense"; assignee_id: number | null }>,
  token?: string
) {
  const response = await apiFetch<any>(`api/spheres/${sphereId}/checklist/${itemId}/`, {
    method: "PATCH",
    body: data,
    token: token || getAccessToken(),
  });
  return unwrapItem<any>(response);
}

export async function deleteSphereChecklistItem(sphereId: number | string, itemId: number | string, token?: string) {
  return apiFetch<any>(`api/spheres/${sphereId}/checklist/${itemId}/`, {
    method: "DELETE",
    token: token || getAccessToken(),
  });
}

// ============================================================================
// SPHERA PROJECT COPILOT
// ============================================================================

export async function listSphereCopilotArtifacts(sphereId: number | string, token?: string) {
  const response = await apiFetch<any>(`api/sphera/spheres/${sphereId}/copilot/artifacts/`, {
    token: token || getAccessToken(),
  });
  return unwrapList<any>(response);
}

export async function generateSphereKickoffPlan(
  sphereId: number | string,
  data: { sphere_file_id?: number; brief_text?: string; deadline?: string | null },
  token?: string
) {
  const response = await apiFetch<any>(`api/sphera/spheres/${sphereId}/copilot/kickoff/`, {
    method: "POST",
    body: data,
    token: token || getAccessToken(),
  });
  return unwrapItem<any>(response);
}

export async function applySphereKickoffPlan(
  sphereId: number | string,
  data: {
    artifact_id?: number | null;
    plan: any;
    deadline?: string | null;
    rubric_file_id?: number | null;
    replace_existing_milestones?: boolean;
    task_assignments?: Record<string, number | null>;
  },
  token?: string
) {
  const response = await apiFetch<any>(`api/sphera/spheres/${sphereId}/copilot/kickoff/apply/`, {
    method: "POST",
    body: data,
    token: token || getAccessToken(),
  });
  return unwrapItem<any>(response);
}

export async function auditSphereDeliverable(
  sphereId: number | string,
  data: { deliverable_file_id: number; rubric_file_id?: number | null },
  token?: string
) {
  const response = await apiFetch<any>(`api/sphera/spheres/${sphereId}/copilot/audit/`, {
    method: "POST",
    body: data,
    token: token || getAccessToken(),
  });
  return unwrapItem<any>(response);
}

export async function generateSphereDefenseCoach(
  sphereId: number | string,
  data: { deliverable_file_id: number; duration_minutes?: number },
  token?: string
) {
  const response = await apiFetch<any>(`api/sphera/spheres/${sphereId}/copilot/defense/`, {
    method: "POST",
    body: data,
    token: token || getAccessToken(),
  });
  return unwrapItem<any>(response);
}

export async function summarizeMeetingNotesAI(
  sphereId: number | string,
  rawNotes: string,
  token?: string
) {
  const response = await apiFetch<any>(`api/sphera/spheres/${sphereId}/copilot/meeting-summary/`, {
    method: "POST",
    body: { raw_notes: rawNotes },
    token: token || getAccessToken(),
  });
  return unwrapItem<any>(response);
}

export async function deleteSphereFile(
  sphereId: number | string,
  fileId: number | string,
  token?: string
) {
  return apiFetch<any>(`api/spheres/${sphereId}/files/${fileId}/`, {
    method: "DELETE",
    token: token || getAccessToken(),
  });
}

export async function getSphereConversation(sphereId: number | string, token?: string) {
  const response = await apiFetch<any>(`api/spheres/${sphereId}/conversation/`, {
    token: token || getAccessToken(),
  });
  return unwrapItem<any>(response);
}
