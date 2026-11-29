import {
  API_BASE_URL,
  apiFetch as clientApiFetch,
  getAccessToken,
  unwrapItem,
  unwrapList,
} from "@/services/api/client";
import type {
  Event,
  EventAttendee,
  CreateEventInput,
  UpdateEventInput,
  EventFilters,
  AttendeeStatus,
  EventCategory,
} from "@/types/events.types";

type FetchOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: Record<string, unknown> | FormData;
};

async function apiFetch<T>(path: string, options: FetchOptions = {}): Promise<T> {
  const { method = "GET", body } = options;
  const normalizedPath = path.replace(/^\//, "");
  const [pathname, query] = normalizedPath.split("?");
  const withSlash = pathname.endsWith("/") ? pathname : `${pathname}/`;
  const finalPath = query ? `${withSlash}?${query}` : withSlash;

  const response = await clientApiFetch<any>(finalPath, {
    method,
    body,
    token: getAccessToken(),
  });

  if (response && typeof response === "object" && "data" in response) {
    return response.data as T;
  }
  return response as T;
}

function normalizeEvent(raw: any): Event {
  return {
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
    userTicketCode: raw?.userTicketCode ?? raw?.user_ticket_code ?? null,
    isCheckedIn: Boolean(raw?.isCheckedIn ?? raw?.is_checked_in),
    checkedInAt: raw?.checkedInAt ?? raw?.checked_in_at ?? null,
    createdAt: raw?.createdAt ?? raw?.created_at ?? "",
    updatedAt: raw?.updatedAt ?? raw?.updated_at ?? "",
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Service Methods
// ─────────────────────────────────────────────────────────────────────────────

export async function getEvents(filters?: EventFilters): Promise<Event[]> {
  const params = new URLSearchParams();
  if (filters?.category && filters.category !== "all") {
    params.append("category", filters.category);
  }
  if (filters?.mode && filters.mode !== "all") {
    params.append("mode", filters.mode);
  }
  if (filters?.upcoming) {
    params.append("upcoming", "true");
  }
  if (filters?.sphereId) {
    params.append("sphereId", String(filters.sphereId));
  }
  if (filters?.search) {
    params.append("search", filters.search);
  }
  if (filters?.timeframe && filters.timeframe !== "all") {
    params.append("timeframe", filters.timeframe);
  }
  if (filters?.limit && Number.isInteger(filters.limit) && filters.limit > 0) {
    params.append("limit", String(filters.limit));
  }
  if (filters?.sort) {
    params.append("sort", filters.sort);
  }

  const qs = params.toString();
  const result = await apiFetch<Event[]>(`api/events/${qs ? `?${qs}` : ""}`);
  const items = Array.isArray(result) ? result : unwrapList(result);
  return items.map(normalizeEvent);
}

export async function getEventById(id: string | number): Promise<Event> {
  const result = await apiFetch<Event>(`api/events/${id}/`);
  return normalizeEvent(unwrapItem(result));
}

export async function createEvent(input: CreateEventInput): Promise<Event> {
  let coverImageUrl = typeof input.coverImage === "string" ? input.coverImage : null;

  if (input.coverImage instanceof File) {
    try {
      const formData = new FormData();
      formData.append("file", input.coverImage);
      formData.append("type", "cover");
      const uploadRes = await apiFetch<{ url?: string; file_url?: string; file?: string }>("api/upload/", {
        method: "POST",
        body: formData,
      });
      const returnedUrl = uploadRes?.url || uploadRes?.file_url || uploadRes?.file;
      if (returnedUrl) {
        coverImageUrl = returnedUrl;
      }
    } catch {
      coverImageUrl = URL.createObjectURL(input.coverImage);
    }
  }

  const payload = {
    ...input,
    coverImage: coverImageUrl,
  };

  return await apiFetch<Event>("api/events", {
    method: "POST",
    body: payload as any,
  });
}

export async function updateEvent(id: string | number, input: UpdateEventInput): Promise<Event> {
  let coverImageUrl = typeof input.coverImage === "string" ? input.coverImage : input.coverImage === null ? null : undefined;

  if (input.coverImage instanceof File) {
    try {
      const formData = new FormData();
      formData.append("file", input.coverImage);
      formData.append("type", "cover");
      const uploadRes = await apiFetch<{ url?: string; file_url?: string; file?: string }>("api/upload/", {
        method: "POST",
        body: formData,
      });
      const returnedUrl = uploadRes?.url || uploadRes?.file_url || uploadRes?.file;
      if (returnedUrl) {
        coverImageUrl = returnedUrl;
      }
    } catch {
      coverImageUrl = URL.createObjectURL(input.coverImage);
    }
  }

  const payload = {
    ...input,
    ...(coverImageUrl !== undefined ? { coverImage: coverImageUrl } : {}),
  };

  return await apiFetch<Event>(`api/events/${id}`, {
    method: "PUT",
    body: payload as any,
  });
}

export async function deleteEvent(id: string | number): Promise<boolean> {
  await apiFetch(`api/events/${id}`, { method: "DELETE" });
  return true;
}

export async function registerToEvent(
  id: string | number,
  status: AttendeeStatus
): Promise<{ success: boolean; status: AttendeeStatus; ticketCode?: string }> {
  const res = await apiFetch<{ success: boolean; status: AttendeeStatus; ticketCode?: string; ticket_code?: string }>(`api/events/${id}/register`, {
    method: "POST",
    body: { status },
  });
  return {
    success: true,
    status,
    ticketCode: res?.ticketCode || res?.ticket_code,
  };
}

export async function unregisterFromEvent(id: string | number): Promise<boolean> {
  await apiFetch(`api/events/${id}/register`, { method: "DELETE" });
  return true;
}

export async function getEventAttendees(id: string | number): Promise<EventAttendee[]> {
  const result = await apiFetch<EventAttendee[]>(`api/events/${id}/attendees`);
  return Array.isArray(result) ? result : [];
}

export async function checkInAttendee(
  eventId: string | number,
  ticketCodeOrUserId: string | number
): Promise<{ success: boolean; alreadyCheckedIn: boolean; message: string; attendee: EventAttendee }> {
  const isCode = typeof ticketCodeOrUserId === "string" && ticketCodeOrUserId.startsWith("CS-EVT-");
  const payload = isCode ? { ticketCode: ticketCodeOrUserId } : { userId: Number(ticketCodeOrUserId) };

  return await apiFetch<{
    success: boolean;
    alreadyCheckedIn: boolean;
    message: string;
    attendee: EventAttendee;
  }>(`api/events/${eventId}/check-in`, {
    method: "POST",
    body: payload as any,
  });
}

export async function exportAttendeesCsv(eventId: string | number, eventTitle?: string): Promise<void> {
  const token = getAccessToken();
  const url = `${API_BASE_URL.replace(/\/$/, "")}/api/events/${eventId}/attendees/export/`;

  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error("Erreur lors du téléchargement du fichier.");
  const blob = await res.blob();
  const downloadUrl = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = downloadUrl;
  a.download = `participants-event-${eventId}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(downloadUrl);
}

export async function getMyEvents(): Promise<{ created: Event[]; registered: Event[] }> {
  const result = await apiFetch<{ created: Event[]; registered: Event[] }>("api/events/mine");
  return result || { created: [], registered: [] };
}

