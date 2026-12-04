import { Helmet } from "react-helmet-async";
import { parseSlugId, encodeHashId } from "@/lib/hashids";
import { getEventUrl, getSphereUrl, formatSlugToLabel } from "@/lib/utils";
import { sanitizeHref } from "@/utils/urlSafety";
import { useState, useMemo, useEffect, useLayoutEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Calendar, Check, ArrowLeft, Sparkle as Sparkles, Trophy, Code, Microphone as Mic, BookOpen, Compass, WarningCircle as AlertCircle, Ticket, CheckCircle as CheckCircle2, SealCheck as BadgeCheck, ArrowSquareOut, Buildings, Megaphone, ShareNetwork as Share2 } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { EventAttendeesModal } from "@/components/events/EventAttendeesModal";
import { EventShareModal } from "@/components/events/EventShareModal";
import { EventTicketModal } from "@/components/events/EventTicketModal";
import { EventScannerModal } from "@/components/events/EventScannerModal";
import { getEventCategoryMeta } from "@/constants/eventCategories";
import {
  getEventById,
  getEventAttendees,
  registerToEvent,
  unregisterFromEvent,
  deleteEvent,
  exportAttendeesCsv,
} from "@/services/eventService";
import { useAuth } from "@/contexts/AuthContext";
import { useAccountCapabilities } from "@/hooks/useAccountCapabilities";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "react-i18next";
import type { AttendeeStatus, EventAttendee } from "@/types/events.types";

const CategoryIconMap: Record<string, any> = {
  party: Sparkles,
  competition: Trophy,
  hackathon: Code,
  conference: Mic,
  workshop: BookOpen,
  other: Compass,
};

function getUserDisplayName(user: any, fallback = "Utilisateur"): string {
  if (!user) return fallback;
  return (
    user.name ||
    user.full_name ||
    `${user.firstName || user.first_name || ""} ${user.lastName || user.last_name || ""}`.trim() ||
    user.username ||
    fallback
  );
}

function getUserInitial(user: any, fallback = "U"): string {
  const name = getUserDisplayName(user, fallback);
  return name.slice(0, 1).toUpperCase();
}

function getOrganizerProfilePath(
  organizer:
    | { username?: string; slug?: string; isPartner?: boolean; is_partner?: boolean; role?: string }
    | null
    | undefined
): string {
  const isPartner = Boolean(
    organizer?.isPartner ||
      organizer?.is_partner ||
      (organizer?.role || "").toLowerCase() === "impact_partner"
  );
  if (isPartner) {
    return `/partners/${organizer?.slug || organizer?.username || ""}`;
  }
  return `/profile/${organizer?.username || ""}`;
}

export function EventDetail() {
  const { t, i18n } = useTranslation("events");
  const dateLocale = i18n.language === "en" ? "en-US" : "fr-FR";
  const { id: rawParam } = useParams<{ id: string }>();
  const realId = parseSlugId(rawParam) ?? rawParam;
  const id = realId ? String(realId) : undefined;
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const capabilities = useAccountCapabilities();

  // Pre-emptive immediate address bar rewrite if rawParam is pure numeric
  useLayoutEffect(() => {
    if (typeof window === "undefined" || !rawParam) return;
    if (/^\d+$/.test(rawParam)) {
      const parsed = Number(rawParam);
      if (Number.isInteger(parsed) && parsed > 0) {
        const hash = encodeHashId(parsed);
        if (hash && window.location.pathname !== `/events/${hash}`) {
          window.history.replaceState(null, "", `/events/${hash}`);
        }
      }
    }
  }, [rawParam]);

  const [isAttendeesOpen, setIsAttendeesOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isTicketOpen, setIsTicketOpen] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  // Fetch Event details
  const {
    data: event,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["event", id],
    queryFn: () => getEventById(id!),
    enabled: Boolean(id),
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    placeholderData: () => {
      if (!id) return undefined;
      const eventsQueries = queryClient.getQueriesData<any[]>({ queryKey: ["events"] });
      for (const [, eventsList] of eventsQueries) {
        if (Array.isArray(eventsList)) {
          const match = eventsList.find(
            (e: any) => String(e.id) === String(id) || e.slug === id || e.hash_id === id
          );
          if (match) return match;
        }
      }
      return undefined;
    },
  });

  // Fetch Attendees (campus events only)
  const { data: attendees = [] } = useQuery<EventAttendee[]>({
    queryKey: ["event-attendees", id],
    queryFn: () => getEventAttendees(id!),
    enabled: Boolean(id) && event?.eventMode !== "external",
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  const confirmedAttendees = useMemo<EventAttendee[]>(() => {
    return (attendees as EventAttendee[]).filter(
      (a: EventAttendee) => a.status === "going" || a.status === "attended" || Boolean(a.isCheckedIn)
    );
  }, [attendees]);

  // Register mutation
  const registerMutation = useMutation({
    mutationFn: (status: AttendeeStatus) => registerToEvent(id!, status),
    onSuccess: (data, status) => {
      queryClient.invalidateQueries({ queryKey: ["event", id] });
      queryClient.invalidateQueries({ queryKey: ["events"] });
      queryClient.invalidateQueries({ queryKey: ["event-attendees", id] });
      const eventHasTicketing = event?.eventMode !== "external" && Boolean(event?.hasTicketing);
      toast({
        title: status === "going" ? t("detail.toasts.registered") : t("detail.toasts.interested"),
        description:
          status === "going"
            ? eventHasTicketing
              ? t("detail.toasts.registeredTicketDesc")
              : t("detail.toasts.registeredDesc")
            : t("detail.toasts.interestedDesc"),
      });
      if (status === "going" && eventHasTicketing) {
        setIsTicketOpen(true);
      }
    },
    onError: (err: any) => {
      toast({
        title: t("card.toasts.error"),
        description: err?.message || t("card.toasts.errorDesc"),
        variant: "destructive",
      });
    },
  });

  // Unregister mutation
  const unregisterMutation = useMutation({
    mutationFn: () => unregisterFromEvent(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["event", id] });
      queryClient.invalidateQueries({ queryKey: ["events"] });
      queryClient.invalidateQueries({ queryKey: ["event-attendees", id] });
      toast({
        title: t("detail.toasts.unregistered"),
        description: t("detail.toasts.unregisteredDesc"),
      });
    },
    onError: (err: any) => {
      toast({
        title: t("card.toasts.error"),
        description: err?.message || t("card.toasts.errorDesc"),
        variant: "destructive",
      });
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: () => deleteEvent(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
      toast({
        title: t("detail.toasts.deleted"),
        description: t("detail.toasts.deletedDesc"),
      });
      navigate("/events");
    },
    onError: (err: any) => {
      toast({
        title: t("card.toasts.error"),
        description: err?.message || t("detail.toasts.deleteFailed"),
        variant: "destructive",
      });
    },
  });

  const handleExportAttendees = async () => {
    try {
      await exportAttendeesCsv(id!);
      toast({
        title: t("attendeesModal.exportSuccess"),
        description: t("attendeesModal.exportSuccessDesc"),
      });
    } catch {
      toast({
        title: t("attendeesModal.exportError"),
        description: t("attendeesModal.exportErrorDesc"),
        variant: "destructive",
      });
    }
  };

  const handleAttendeeUpdated = () => {
    queryClient.invalidateQueries({ queryKey: ["event", id] });
    queryClient.invalidateQueries({ queryKey: ["event-attendees", id] });
  };

  const isInitialLoading = isLoading && !event;

  if (isInitialLoading) {
    return (
      <div className="container mx-auto max-w-5xl px-4 py-8 space-y-6 animate-pulse">
        <div className="h-9 w-36 bg-muted rounded-xl" />
        <div className="h-64 sm:h-80 w-full bg-muted rounded-2xl" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="h-16 bg-muted rounded-xl" />
            <div className="h-40 bg-muted rounded-xl" />
          </div>
          <div className="h-80 bg-muted rounded-2xl" />
        </div>
      </div>
    );
  }

  if (isError || !event) {
    return (
      <div className="container mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <div className="h-14 w-14 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
          <AlertCircle className="h-7 w-7" />
        </div>
        <h2 className="text-xl font-bold text-foreground">{t("detail.notFound")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("detail.notFoundDesc")}
        </p>
        <Button onClick={() => navigate("/events")} className="rounded-xl mt-2">
          {t("detail.back")}
        </Button>
      </div>
    );
  }

  const isOrganizer = Boolean(
    currentUser?.id &&
      event.organizer?.id &&
      String(currentUser.id) === String(event.organizer.id)
  );
  const isExternal = event.eventMode === "external";
  const hasTicketing = !isExternal && Boolean(event.hasTicketing);
  const userRegistration = !isExternal
    ? attendees.find((a: EventAttendee) => a.user?.id === currentUser?.id)
    : undefined;
  const isRegistered = Boolean(userRegistration);
  const isCheckedIn = Boolean(userRegistration?.isCheckedIn);

  const meta = getEventCategoryMeta(event.category);
  const IconComponent = CategoryIconMap[event.category] || Calendar;

  const startDate = new Date(event.startDate);
  const endDate = event.endDate ? new Date(event.endDate) : null;
  const isPast = startDate < new Date();

  // Progress capacity calculation
  const capacityPercent = event.maxAttendees
    ? Math.min(100, Math.round((event.attendeesCount / event.maxAttendees) * 100))
    : null;

  // Add to Google Calendar URL
  const gcalUrl = () => {
    const startIso = startDate.toISOString().replace(/-|:|.\d\d\d/g, "");
    const endIso = (endDate || new Date(startDate.getTime() + 2 * 60 * 60 * 1000))
      .toISOString()
      .replace(/-|:|.\d\d\d/g, "");
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
      event.title
    )}&details=${encodeURIComponent(event.description || "")}&location=${encodeURIComponent(
      event.location || ""
    )}&dates=${startIso}/${endIso}`;
  };

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:px-6 md:py-8 space-y-6">
      {/* Back and actions header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate("/events")}
          className="rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground self-start gap-1.5"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t("detail.back")}</span>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          {/* Action: Ticket Modal (ONLY if Campus + ticketing enabled + registered) */}
          {hasTicketing && isRegistered && (
            <Button
              size="sm"
              onClick={() => setIsTicketOpen(true)}
              className="rounded-xl text-xs font-semibold bg-primary text-primary-foreground shadow-xs gap-1.5"
            >
              <Ticket className="h-3.5 w-3.5" />
              <span>{t("detail.myTicket")}</span>
            </Button>
          )}

          {/* Action: Organizer / Author Controls */}
          {isOrganizer && (
            <>
              {hasTicketing && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsScannerOpen(true)}
                  className="rounded-xl text-xs font-medium gap-1.5 text-muted-foreground hover:text-foreground"
                >
                  <span>{t("detail.scanEntries")}</span>
                </Button>
              )}

              {!isExternal && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportAttendees}
                  className="rounded-xl text-xs font-medium gap-1.5 text-muted-foreground hover:text-foreground"
                >
                  <span>{t("detail.exportCsv")}</span>
                </Button>
              )}

              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/events/${event.id}/edit`)}
                className="rounded-xl text-xs font-medium gap-1.5"
              >
                <span>{t("detail.editEvent")}</span>
              </Button>

              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  if (confirm(t("detail.deleteConfirm"))) {
                    deleteMutation.mutate();
                  }
                }}
                className="rounded-xl text-xs font-semibold gap-1.5"
              >
                <span>{t("detail.deleteEvent")}</span>
              </Button>
            </>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsShareOpen(true)}
            className="rounded-xl text-xs font-medium gap-1.5"
          >
            <span>{t("detail.share")}</span>
          </Button>
        </div>
      </div>

      {/* Hero Banner Cover */}
      <div className="relative w-full overflow-hidden rounded-none sm:rounded-2xl border border-border/40 bg-muted aspect-[21/9] min-h-[220px] max-h-[380px] shadow-xs">
        {event.coverImage ? (
          <img
            src={event.coverImage}
            alt={event.title}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className={`h-full w-full bg-gradient-to-br ${meta.gradient} opacity-90 flex items-center justify-center`}>
            <IconComponent className="h-20 w-20 text-white/30" />
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />

        {/* Category & Status Badges */}
        <div className="absolute top-4 left-4 flex flex-wrap gap-2">
          <Badge
            className="bg-background/90 text-foreground border border-border/40 backdrop-blur-md px-3 py-1 text-xs font-semibold shadow-xs"
          >
            {t(`categories.${event.category}Short` as any, { defaultValue: meta.label })}
          </Badge>

          {event.isOnline && (
            <Badge className="bg-background/80 text-foreground border border-border/40 font-semibold text-xs backdrop-blur-md px-3 py-1">
              {t("page.online")}
            </Badge>
          )}

          {isExternal && (
            <Badge className="bg-background/80 text-foreground border border-border/40 font-semibold text-xs backdrop-blur-md px-3 py-1 flex items-center gap-1">
              <ArrowSquareOut className="h-3 w-3" />
              <span>{event.registrationUrl ? t("detail.externalRegistration") : t("detail.externalShowcase")}</span>
            </Badge>
          )}
        </div>

        {/* Title & Date on Cover bottom */}
        <div className="absolute bottom-5 left-5 right-5 text-white space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-white/90 flex-wrap">
            <span className="capitalize">
              {startDate.toLocaleDateString(dateLocale, {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
            </span>
            <span>•</span>
            <span>
              {startDate.toLocaleTimeString(dateLocale, { hour: "2-digit", minute: "2-digit" })}
              {endDate &&
                ` - ${endDate.toLocaleTimeString(dateLocale, { hour: "2-digit", minute: "2-digit" })}`}
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold tracking-tight text-white drop-shadow-sm">
            {event.title}
          </h1>
        </div>
      </div>

      {/* Main Grid: Content (Left) & Actions/Logistics (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 md:gap-8">
        {/* Left column: Continuous fluid flow without cards */}
        <div className="lg:col-span-2 space-y-6">
          {/* Organizer / Announcer Row */}
          {isExternal && event.organizerName ? (
            <div className="pb-6 border-b border-border/30 space-y-3">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                  <Buildings className="h-5 w-5 text-primary" />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] font-medium text-muted-foreground block">
                    {t("detail.organizedByLabel")}
                  </span>
                  <span className="font-semibold text-foreground text-sm sm:text-base truncate block">
                    {event.organizerName}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/20">
                <Link
                  to={getOrganizerProfilePath(event.organizer)}
                  className="flex items-center gap-2 hover:opacity-85 transition-opacity min-w-0"
                >
                  <Avatar className="h-6 w-6 border border-border/60 shrink-0">
                    <AvatarImage src={event.organizer.avatar || undefined} />
                    <AvatarFallback className="font-semibold text-[10px] bg-muted text-muted-foreground">
                      {getUserInitial(event.organizer, "A")}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-xs text-muted-foreground truncate">
                    {t("detail.sharedByLabel")}{" "}
                    <span className="font-medium text-foreground">
                      {getUserDisplayName(event.organizer, t("detail.organizer"))}
                    </span>
                    {" • "}
                    {formatSlugToLabel(event.organizer.faculty) ||
                      formatSlugToLabel(event.organizer.university) ||
                      "Membre CampusSphere"}
                  </span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between pb-6 border-b border-border/30">
              <Link
                to={getOrganizerProfilePath(event.organizer)}
                className="flex items-center gap-3 hover:opacity-85 transition-opacity min-w-0"
              >
                <Avatar className="h-11 w-11 border border-border/60 shrink-0">
                  <AvatarImage src={event.organizer.avatar || undefined} />
                  <AvatarFallback className="font-semibold text-xs bg-muted text-muted-foreground">
                    {getUserInitial(event.organizer, "O")}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-semibold text-foreground text-sm truncate">
                      {getUserDisplayName(event.organizer, t("detail.organizer"))}
                    </span>
                    {event.organizer.isVerified && (
                      <BadgeCheck className="h-4 w-4 text-primary shrink-0" weight="fill" />
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    {isExternal ? t("detail.announcedByLabel") : t("detail.organizer")} •{" "}
                    {formatSlugToLabel(event.organizer.faculty) ||
                      formatSlugToLabel(event.organizer.university) ||
                      "Membre CampusSphere"}
                  </p>
                </div>
              </Link>

              <Button
                size="sm"
                variant="outline"
                onClick={() => navigate(getOrganizerProfilePath(event.organizer))}
                className="rounded-lg text-xs font-medium shrink-0"
              >
                {t("detail.viewProfile")}
              </Button>
            </div>
          )}

          {/* Description Section */}
          <div className="pb-6 border-b border-border/30 space-y-3">
            <h2 className="text-base font-bold text-foreground">
              {t("detail.description")}
            </h2>

            <div className="text-sm text-foreground/90 leading-relaxed whitespace-pre-line space-y-3 font-normal">
              {event.description || t("detail.noDescription")}
            </div>
          </div>

          {/* Associated Sphere Widget (if linked) */}
          {event.sphere && (
            <div className="pb-6 border-b border-border/30">
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-border/30 bg-muted/20">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar className="h-9 w-9 border border-border/40 shrink-0">
                    <AvatarImage src={event.sphere.avatar || undefined} />
                    <AvatarFallback className="font-semibold text-xs bg-muted text-muted-foreground">
                      {event.sphere.name.slice(0, 1).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider block">
                      {isExternal ? t("detail.associatedSphere") : t("detail.organizingSphere")}
                    </span>
                    <h3 className="text-sm font-semibold text-foreground truncate">{event.sphere.name}</h3>
                  </div>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const target = event.sphere ? getSphereUrl(event.sphere) : (event.sphereId ? `/spheres/${encodeHashId(event.sphereId) || event.sphereId}` : "/spheres");
                    navigate(target);
                  }}
                  className="rounded-lg text-xs font-medium shrink-0"
                >
                  {t("detail.visitSphere")}
                </Button>
              </div>
            </div>
          )}

          {/* Attendees Preview Section (Campus events only) */}
          {!isExternal && (
            <div className="pb-6 border-b border-border/30 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-foreground">
                  {t("detail.attendeesTitle", { count: event.attendeesCount || confirmedAttendees.length })}
                </h3>
                {confirmedAttendees.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setIsAttendeesOpen(true)}
                    className="text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    {t("detail.viewAll")}
                  </button>
                )}
              </div>

              {confirmedAttendees.length > 0 ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {confirmedAttendees.slice(0, 8).map((att: EventAttendee) => {
                    const attName = getUserDisplayName(att.user, "Participant");
                    const initial = getUserInitial(att.user, "P");
                    const profileUrl = att.user?.username ? `/profile/${att.user.username}` : "#";

                    return (
                      <Link
                        key={att.id}
                        to={profileUrl}
                        className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-muted/40 hover:bg-muted border border-border/50 text-xs font-medium text-foreground transition-colors group max-w-[220px]"
                        title={attName}
                      >
                        <Avatar className="h-6 w-6 border border-border/50 shrink-0">
                          <AvatarImage src={att.user?.avatar || undefined} alt={attName} />
                          <AvatarFallback className="text-[10px] font-semibold bg-muted text-muted-foreground">
                            {initial}
                          </AvatarFallback>
                        </Avatar>
                        <span className="truncate group-hover:underline">{attName}</span>
                      </Link>
                    );
                  })}

                  {confirmedAttendees.length > 8 && (
                    <button
                      type="button"
                      onClick={() => setIsAttendeesOpen(true)}
                      className="inline-flex items-center px-3 py-1 rounded-full bg-muted/20 hover:bg-muted border border-border/40 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    >
                      +{confirmedAttendees.length - 8} {t("card.attendees", { count: confirmedAttendees.length - 8 })}
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">{t("detail.beFirstToJoin")}</p>
              )}
            </div>
          )}
        </div>

        {/* Right column: Sticky RSVP / External Action & Info Sidebar */}
        <div className="space-y-6">
          <div className="sticky top-20 p-5 rounded-2xl border border-border/40 bg-card shadow-xs space-y-5">
            {isExternal ? (
              /* External / Showcase Sidebar Header & Actions */
              <div className="space-y-4">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                    <Megaphone className="h-3.5 w-3.5" />
                    <span>{t("detail.externalEventInfo")}</span>
                  </span>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {event.registrationUrl ? t("detail.externalEventHint") : t("detail.freeAccessHint")}
                  </p>
                </div>

                <div className="space-y-2 pt-2 border-t border-border/40">
                  {isPast ? (
                    <Button disabled className="w-full rounded-xl text-xs" variant="outline">
                      {t("detail.eventFinished")}
                    </Button>
                  ) : sanitizeHref(event.registrationUrl) ? (
                    <>
                      <Button
                        asChild
                        size="lg"
                        className="w-full rounded-xl font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs transition-all py-5 text-sm gap-2"
                      >
                        <a href={sanitizeHref(event.registrationUrl)!} target="_blank" rel="noopener noreferrer">
                          <span>{t("detail.registerExternal")}</span>
                          <ArrowSquareOut className="h-4 w-4 shrink-0" />
                        </a>
                      </Button>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <Button asChild variant="outline" size="sm" className="rounded-xl text-xs font-medium gap-1.5">
                          <a href={gcalUrl()} target="_blank" rel="noopener noreferrer">
                            <Calendar className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">Google Agenda</span>
                          </a>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setIsShareOpen(true)}
                          className="rounded-xl text-xs font-medium gap-1.5"
                        >
                          <Share2 className="h-3.5 w-3.5 shrink-0" />
                          <span>{t("detail.share")}</span>
                        </Button>
                      </div>
                    </>
                  ) : (
                    <>
                      <Button
                        asChild
                        size="lg"
                        className="w-full rounded-xl font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs transition-all py-5 text-sm gap-2"
                      >
                        <a href={gcalUrl()} target="_blank" rel="noopener noreferrer">
                          <Calendar className="h-4 w-4 shrink-0" />
                          <span>{t("detail.addToGcal")}</span>
                        </a>
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setIsShareOpen(true)}
                        className="w-full rounded-xl text-xs font-medium gap-1.5"
                      >
                        <Share2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{t("detail.share")}</span>
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ) : (
              /* Campus Event RSVP Header & Actions */
              <>
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {t("detail.rsvpStatus")}
                  </span>
                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="text-lg font-bold text-foreground">
                        {event.attendeesCount}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t("card.attendees", { count: event.attendeesCount })}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsAttendeesOpen(true)}
                      className="text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {t("detail.viewList")}
                    </button>
                  </div>

                  {/* Capacity Progress Bar */}
                  {event.maxAttendees && (
                    <div className="mt-3 space-y-1.5">
                      <div className="flex justify-between text-[11px] text-muted-foreground font-medium">
                        <span>{t("detail.spotsRemaining")}</span>
                        <span>
                          {t("detail.spotsRemainingOf", { left: Math.max(0, event.maxAttendees - event.attendeesCount), total: event.maxAttendees })}
                        </span>
                      </div>
                      <Progress value={capacityPercent || 0} className="h-1.5 rounded-full" />
                    </div>
                  )}
                </div>

                {/* Registration Action Buttons */}
                <div className="space-y-2 pt-2 border-t border-border/40">
                  {isPast ? (
                    <Button disabled className="w-full rounded-xl text-xs" variant="outline">
                      {t("detail.eventFinished")}
                    </Button>
                  ) : !capabilities.interactions.canAttendEvents ? (
                    <div className="grid grid-cols-2 gap-2">
                      <Button asChild variant="outline" size="sm" className="rounded-xl text-xs font-medium gap-1.5">
                        <a href={gcalUrl()} target="_blank" rel="noopener noreferrer">
                          <Calendar className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">Google Agenda</span>
                        </a>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setIsShareOpen(true)}
                        className="rounded-xl text-xs font-medium gap-1.5"
                      >
                        <Share2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{t("detail.share")}</span>
                      </Button>
                    </div>
                  ) : isRegistered ? (
                    <div className="space-y-2.5">
                      <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center justify-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                        <span>{hasTicketing && isCheckedIn ? t("detail.checkedInBadge") : t("detail.youAreAttending")}</span>
                      </div>

                      {hasTicketing && (
                        <Button
                          onClick={() => setIsTicketOpen(true)}
                          className="w-full rounded-xl font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs transition-all py-5 text-xs gap-1.5"
                        >
                          <Ticket className="h-4 w-4" />
                          <span>{t("detail.viewTicketAndQr")}</span>
                        </Button>
                      )}

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => unregisterMutation.mutate()}
                        disabled={unregisterMutation.isPending}
                        className="w-full rounded-xl text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                      >
                        {t("detail.cancelParticipation")}
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Button
                        onClick={() => registerMutation.mutate("going")}
                        disabled={registerMutation.isPending}
                        className="w-full rounded-xl font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs transition-all py-5 text-sm gap-2"
                      >
                        <Check className="h-4 w-4" />
                        <span>
                          {registerMutation.isPending
                            ? t("detail.registering")
                            : hasTicketing
                            ? t("detail.gettingTicket")
                            : t("detail.iParticipate")}
                        </span>
                      </Button>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Event Logistics & Time/Location */}
            <div className="space-y-3 pt-4 border-t border-border/40 text-xs text-muted-foreground">
              {/* Date & Time */}
              <div className="space-y-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80 block">
                  {t("detail.dateAndTime")}
                </span>
                <span className="font-medium text-foreground block capitalize">
                  {startDate.toLocaleDateString(dateLocale, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </span>
                <span className="text-[11px] text-muted-foreground block">
                  {startDate.toLocaleTimeString(dateLocale, { hour: "2-digit", minute: "2-digit" })}
                  {endDate &&
                    ` - ${endDate.toLocaleTimeString(dateLocale, { hour: "2-digit", minute: "2-digit" })}`}
                </span>
                <div>
                  <a
                    href={gcalUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block text-[11px] font-medium text-muted-foreground hover:text-foreground hover:underline mt-0.5"
                  >
                    {t("detail.addToGcal")}
                  </a>
                </div>
              </div>

              {/* Location */}
              <div className="space-y-0.5 pt-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80 block">
                  {event.isOnline ? t("page.online") : t("detail.locationTitle")}
                </span>
                <span className="font-medium text-foreground block truncate">
                  {event.location || (event.isOnline ? t("detail.onlineMeeting") : t("page.campus"))}
                </span>

                {event.isOnline && sanitizeHref(event.onlineLink) && (
                  <div className="pt-1.5">
                    <Button
                      size="sm"
                      asChild
                      variant="outline"
                      className="rounded-lg text-xs font-medium"
                    >
                      <a href={sanitizeHref(event.onlineLink)!} target="_blank" rel="noopener noreferrer">
                        {t("detail.joinMeeting")}
                      </a>
                    </Button>
                  </div>
                )}
              </div>

              {/* External Registration Link in Logistics */}
              {sanitizeHref(event.registrationUrl) && (
                <div className="space-y-0.5 pt-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80 block">
                    {t("detail.externalRegistration")}
                  </span>
                  <a
                    href={sanitizeHref(event.registrationUrl)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline break-all pt-0.5"
                  >
                    <span>{t("detail.accessRegistrationSite")}</span>
                    <ArrowSquareOut className="h-3.5 w-3.5 shrink-0" />
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Attendees Modal (Campus events only) */}
      {!isExternal && (
        <EventAttendeesModal
          open={isAttendeesOpen}
          onOpenChange={setIsAttendeesOpen}
          attendees={attendees}
          eventTitle={event.title}
          eventId={event.id}
          isOrganizer={isOrganizer}
          hasTicketing={hasTicketing}
          onOpenScanner={hasTicketing ? () => setIsScannerOpen(true) : undefined}
          onAttendeeUpdated={handleAttendeeUpdated}
        />
      )}

      {/* Ticket Modal (Only when ticketing is enabled) */}
      {hasTicketing && (
        <EventTicketModal
          open={isTicketOpen}
          onOpenChange={setIsTicketOpen}
          event={event}
        />
      )}

      {/* Scanner Check-in Modal (Only when ticketing is enabled) */}
      {hasTicketing && (
        <EventScannerModal
          open={isScannerOpen}
          onOpenChange={setIsScannerOpen}
          event={event}
          attendees={attendees}
          onCheckInSuccess={handleAttendeeUpdated}
        />
      )}

      {/* Share Modal */}
      <EventShareModal
        open={isShareOpen}
        onOpenChange={setIsShareOpen}
        event={event}
      />
    </div>
  );
}
