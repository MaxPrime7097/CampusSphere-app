export type EventCategory =
  | "conference"
  | "hackathon"
  | "party"
  | "competition"
  | "workshop"
  | "other";

export type EventMode = "campus" | "external";

export type AttendeeStatus = "interested" | "going" | "attended";

export interface EventOrganizer {
  id: string | number;
  name?: string;
  firstName?: string;
  lastName?: string;
  username: string;
  avatar?: string | null;
  email?: string;
  university?: string;
  faculty?: string;
  isVerified?: boolean;
}

export interface EventSphere {
  id: string | number;
  name: string;
  description?: string;
  avatar?: string | null;
  category?: string;
  membersCount?: number;
}

export interface Event {
  id: string | number;
  title: string;
  description?: string;
  category: EventCategory;
  eventMode?: EventMode;
  organizerName?: string | null;
  organizer: EventOrganizer;
  sphere?: EventSphere | null;
  sphereId?: string | number | null;
  startDate: string;
  endDate?: string | null;
  location?: string;
  isOnline: boolean;
  onlineLink?: string | null;
  coverImage?: string | null;
  maxAttendees?: number | null;
  isPublic: boolean;
  isFeatured?: boolean;
  hasTicketing?: boolean;
  registrationUrl?: string | null;
  attendeesCount: number;
  userStatus?: AttendeeStatus | null;
  userTicketCode?: string | null;
  isCheckedIn?: boolean;
  checkedInAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface EventAttendee {
  id: string | number;
  eventId: string | number;
  user: EventOrganizer;
  status: AttendeeStatus;
  ticketCode?: string | null;
  isCheckedIn?: boolean;
  checkedInAt?: string | null;
  registeredAt: string;
}

export interface CreateEventInput {
  title: string;
  description?: string;
  category: EventCategory;
  eventMode?: EventMode;
  organizerName?: string | null;
  startDate: string;
  endDate?: string | null;
  location?: string;
  isOnline?: boolean;
  onlineLink?: string | null;
  coverImage?: string | File | null;
  maxAttendees?: number | null;
  isPublic?: boolean;
  isFeatured?: boolean;
  hasTicketing?: boolean;
  registrationUrl?: string | null;
  sphereId?: string | number | null;
}

export type UpdateEventInput = Partial<CreateEventInput>;

export interface EventFilters {
  category?: string;
  mode?: "all" | EventMode;
  upcoming?: boolean | string;
  sphereId?: string | number;
  search?: string;
  timeframe?: "all" | "today" | "this_week" | "this_month" | "past";
  limit?: number;
  sort?: "start_date" | "recent";
}


export interface CheckInResult {
  success: boolean;
  alreadyCheckedIn: boolean;
  message: string;
  checkedInAt: string;
  attendee: EventAttendee;
}
