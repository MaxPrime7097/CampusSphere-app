import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Calendar,
  Clock,
  MapPin,
  Globe,
  UsersThree as Users,
  Check,
  Share,
  ArrowRight,
  ArrowSquareOut,
  DotsThreeVertical as MoreVertical,
  SealCheck as BadgeCheck,
  Sparkle as Sparkles,
  Trophy,
  Code,
  Microphone as Mic,
  BookOpen,
  Compass,
  Megaphone,
  Buildings,
} from "@phosphor-icons/react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn, getEventUrl } from "@/lib/utils";
import { formatRelativeTime } from "@/lib/date";
import { getEventCategoryMeta } from "@/constants/eventCategories";
import { registerToEvent, unregisterFromEvent } from "@/services/eventService";
import { getAccessToken } from "@/services/api/client";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useAccountCapabilities } from "@/hooks/useAccountCapabilities";
import type { Event, AttendeeStatus } from "@/types/events.types";

const CategoryIconMap: Record<string, any> = {
  party: Sparkles,
  competition: Trophy,
  hackathon: Code,
  conference: Mic,
  workshop: BookOpen,
  other: Compass,
};

interface EventFeedCardProps {
  event: Event;
}

export function EventFeedCard({ event }: EventFeedCardProps) {
  const { t, i18n } = useTranslation(["feed", "events"]);
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const capabilities = useAccountCapabilities();

  const [isRegistering, setIsRegistering] = useState(false);
  const [localStatus, setLocalStatus] = useState<AttendeeStatus | null>(event.userStatus || null);
  const [attendeesCount, setAttendeesCount] = useState<number>(Number(event.attendeesCount || 0));

  const isExternal = event.eventMode === "external";
  const eventUrl = getEventUrl(event);
  const meta = getEventCategoryMeta(event.category);
  const CategoryIcon = CategoryIconMap[event.category] || Compass;

  const dateLocale = i18n.language?.startsWith("en") ? "en-US" : "fr-FR";
  const startDate = event.startDate ? new Date(event.startDate) : new Date();
  const isValidStart = !Number.isNaN(startDate.getTime());
  const isPast = isValidStart && startDate < new Date();
  const isFull =
    !isExternal &&
    Boolean(event.maxAttendees) &&
    attendeesCount >= Number(event.maxAttendees) &&
    localStatus !== "going";

  const dayNumber = isValidStart ? startDate.getDate() : "--";
  const monthShort = isValidStart
    ? startDate.toLocaleDateString(dateLocale, { month: "short" }).toUpperCase().replace(".", "")
    : "EVT";
  const formattedDate = isValidStart
    ? startDate.toLocaleDateString(dateLocale, { weekday: "short", day: "numeric", month: "short" })
    : "";
  const formattedTime = isValidStart
    ? startDate.toLocaleTimeString(dateLocale, { hour: "2-digit", minute: "2-digit" })
    : "";

  const categoryLabel = t(`categories.${event.category}Short`, {
    ns: "events",
    defaultValue: meta.shortLabel,
  });

  const announcerName =
    event.organizer?.name ||
    [event.organizer?.firstName, event.organizer?.lastName].filter(Boolean).join(" ") ||
    event.organizer?.username ||
    t("eventCard.defaultOrganizer", { ns: "feed" });
  const announcerAvatar = event.organizer?.avatar;
  const announcerInitial = announcerName.charAt(0).toUpperCase();
  const isAnnouncerVerified = Boolean(
    event.organizer?.isVerified || (event.organizer as any)?.is_verified
  );
  const externalOrganizerName = isExternal ? event.organizerName?.trim() || null : null;
  const publishedDate = event.createdAt || (event as any).created_at || null;
  const relativeTime = publishedDate ? formatRelativeTime(publishedDate) : null;

  const handleCardClick = () => navigate(eventUrl);

  const handleOrganizerClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const org = event.organizer as
      | { username?: string; slug?: string; isPartner?: boolean; is_partner?: boolean; role?: string }
      | undefined;
    const username = org?.username;
    const isOrgPartner = Boolean(
      org?.isPartner ||
        org?.is_partner ||
        (org?.role || "").toLowerCase() === "impact_partner"
    );
    if (isOrgPartner && (org?.slug || username)) {
      navigate(`/partners/${org?.slug || username}`);
      return;
    }
    if (username) {
      navigate(`/profile/${username}`);
    }
  };

  const handleQuickRegister = async (e: React.MouseEvent) => {
    e.stopPropagation();

    if (isExternal) {
      if (event.registrationUrl) {
        window.open(event.registrationUrl, "_blank", "noopener,noreferrer");
      } else {
        navigate(eventUrl);
      }
      return;
    }

    if (isPast || isRegistering) return;

    if (!user && !getAccessToken()) {
      toast({
        title: t("eventCard.toasts.loginRequired", { ns: "feed" }),
        description: t("eventCard.toasts.loginToJoin", { ns: "feed" }),
        duration: 2500,
      });
      return;
    }

    setIsRegistering(true);
    try {
      if (localStatus === "going") {
        await unregisterFromEvent(event.id);
        setLocalStatus(null);
        setAttendeesCount((prev) => Math.max(0, prev - 1));
        toast({
          title: t("card.toasts.unregistered", { ns: "events" }),
          description: t("card.toasts.unregisteredDesc", { ns: "events" }),
          duration: 2000,
        });
      } else {
        await registerToEvent(event.id, "going");
        setLocalStatus("going");
        setAttendeesCount((prev) => prev + 1);
        toast({
          title: t("card.toasts.registered", { ns: "events" }),
          description: t("card.toasts.registeredDesc", { ns: "events", title: event.title }),
          duration: 2000,
        });
      }
    } catch (err: any) {
      toast({
        title: t("card.toasts.error", { ns: "events" }),
        description: err?.message || t("card.toasts.errorDesc", { ns: "events" }),
        variant: "destructive",
      });
    } finally {
      setIsRegistering(false);
    }
  };

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const fullUrl = window.location.origin + eventUrl;
    if (navigator.share) {
      try {
        await navigator.share({
          title: event.title,
          url: fullUrl,
        });
      } catch {
        // User cancelled native share
      }
    } else {
      try {
        await navigator.clipboard.writeText(fullUrl);
        toast({
          title: t("card.toasts.linkCopied", { ns: "events" }),
          description: t("card.toasts.linkCopiedDesc", { ns: "events" }),
          duration: 2000,
        });
      } catch {
        // Clipboard unavailable
      }
    }
  };

  return (
    <article className="border-b border-border/40 py-5 transition-colors hover:bg-muted/[0.02]">
      <div className="px-3.5 sm:px-5 md:px-6">
        {/* ─── Header (consistent with PostCard & ResourceFeedCard) ─────── */}
        <div className="flex items-start justify-between gap-3 pb-3">
          <div
            className="flex items-center gap-3 cursor-pointer hover:opacity-80 transition-opacity min-w-0"
            onClick={handleOrganizerClick}
          >
            <Avatar className="h-10 w-10 shrink-0 border border-border/50">
              <AvatarImage src={announcerAvatar ?? undefined} className="object-cover" />
              <AvatarFallback className="bg-muted text-muted-foreground font-semibold text-xs">
                {announcerInitial}
              </AvatarFallback>
            </Avatar>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h4 className="font-semibold text-sm hover:underline truncate text-foreground">
                  {announcerName}
                </h4>
                {isAnnouncerVerified && (
                  <BadgeCheck className="h-3.5 w-3.5 text-primary shrink-0" weight="fill" />
                )}
                {isExternal && (
                  <span
                    title={t("eventCard.announcerRole", { ns: "feed" })}
                    className="inline-flex items-center gap-1 text-[10px] font-medium text-muted-foreground bg-muted/70 px-1.5 py-0.5 rounded-full shrink-0 border border-border/50"
                  >
                    <Megaphone className="h-3 w-3 text-primary" weight="fill" />
                    <span>{t("eventCard.announcerRole", { ns: "feed" })}</span>
                  </span>
                )}
                <span className="text-xs text-muted-foreground/50">·</span>
                <span className="text-xs text-muted-foreground shrink-0">
                  {relativeTime || t("eventCard.recent", { ns: "feed" })}
                </span>
                <span className="text-xs text-muted-foreground/50">·</span>
                <span className="text-[10px] font-medium text-primary bg-primary/10 px-1.5 py-0.5 rounded shrink-0 border border-primary/20">
                  {t("eventCard.eventBadge", { ns: "feed" })}
                </span>
              </div>
            </div>
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={handleCardClick}>
                <Calendar className="h-4 w-4 mr-2" />
                {t("eventCard.viewEvent", { ns: "feed" })}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleShare}>
                <Share className="h-4 w-4 mr-2" />
                {t("card.share", { ns: "events" })}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* ─── Embedded Event Card ──────────────────────────────────────── */}
        <div
          onClick={handleCardClick}
          className="group rounded-2xl border border-border/60 bg-muted/20 hover:bg-muted/30 hover:border-border/90 transition-all overflow-hidden cursor-pointer"
        >
          {event.coverImage && (
            <div className="relative aspect-[16/8] w-full overflow-hidden bg-muted">
              <img
                src={event.coverImage}
                alt={event.title}
                loading="lazy"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
              {/* Date badge overlay */}
              <div className="absolute top-3 left-3 flex flex-col items-center justify-center min-w-[3rem] px-2 py-1.5 rounded-xl bg-background/95 backdrop-blur-md border border-border/50 shadow-sm text-center">
                <span className="text-sm font-bold text-foreground leading-none">{dayNumber}</span>
                <span className="text-[10px] font-semibold text-primary uppercase leading-none mt-1">
                  {monthShort}
                </span>
              </div>
              {isExternal && (
                <Badge
                  variant="secondary"
                  className="absolute top-3 right-3 bg-background/90 backdrop-blur-md text-foreground border border-border/50 text-[10px]"
                >
                  {event.registrationUrl
                    ? t("card.external", { ns: "events" })
                    : t("card.announcement", { ns: "events" })}
                </Badge>
              )}
            </div>
          )}

          <div className="p-3.5 sm:p-4">
            <div className="flex items-start gap-3 sm:gap-3.5">
              {/* Compact date badge when there is no cover image */}
              {!event.coverImage && (
                <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-xl bg-primary/10 border border-primary/20 flex flex-col items-center justify-center shrink-0 text-center">
                  <span className="text-base sm:text-lg font-bold text-primary leading-none">
                    {dayNumber}
                  </span>
                  <span className="text-[10px] font-semibold text-primary/80 uppercase leading-none mt-1">
                    {monthShort}
                  </span>
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
                  <Badge
                    variant="secondary"
                    className="text-[10px] px-2 py-0.5 h-5 rounded-full font-medium inline-flex items-center gap-1"
                  >
                    <CategoryIcon className="h-3 w-3" />
                    {categoryLabel}
                  </Badge>
                  {!event.coverImage && isExternal && (
                    <Badge variant="outline" className="text-[10px] px-2 py-0.5 h-5 rounded-full">
                      {event.registrationUrl
                        ? t("card.external", { ns: "events" })
                        : t("card.announcement", { ns: "events" })}
                    </Badge>
                  )}
                  {event.sphere?.name && (
                    <span className="text-[11px] font-medium text-muted-foreground bg-background/80 px-2 py-0.5 rounded-full border border-border/40 truncate max-w-[180px]">
                      {event.sphere.name}
                    </span>
                  )}
                </div>

                <h3 className="font-semibold text-sm sm:text-base text-foreground leading-snug line-clamp-2 group-hover:text-primary transition-colors">
                  {event.title}
                </h3>

                {externalOrganizerName && (
                  <div className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-foreground/80">
                    <Buildings className="h-3.5 w-3.5 shrink-0 text-primary/80" weight="duotone" />
                    <span className="truncate">
                      {t("page.organizedBy", { ns: "events", name: externalOrganizerName })}
                    </span>
                  </div>
                )}

                {/* Schedule & location metadata */}
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  {isValidStart && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-primary/80" />
                      <span>
                        {formattedDate} · {formattedTime}
                      </span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 min-w-0">
                    {event.isOnline ? (
                      <>
                        <Globe className="h-3.5 w-3.5 shrink-0 text-primary/80" />
                        <span>{t("sidebar.online", { ns: "feed" })}</span>
                      </>
                    ) : (
                      <>
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-primary/80" />
                        <span className="truncate">
                          {event.location || t("sidebar.campus", { ns: "feed" })}
                        </span>
                      </>
                    )}
                  </span>
                </div>

                {event.description && (
                  <p className="mt-2 text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                    {event.description}
                  </p>
                )}
              </div>
            </div>

            {/* Footer line inside card */}
            <div className="mt-3 pt-2.5 border-t border-border/30 flex items-center justify-between text-xs">
              <span className="text-muted-foreground text-[11px] flex items-center gap-1.5">
                {!isExternal ? (
                  <>
                    <Users className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {t("card.attendees", { ns: "events", count: attendeesCount })}
                      {event.maxAttendees ? ` / ${event.maxAttendees}` : ""}
                    </span>
                  </>
                ) : (
                  <span className="text-muted-foreground">
                    {t("eventCard.externalLabel", { ns: "feed" })}
                  </span>
                )}
              </span>
              <span className="inline-flex items-center gap-1 text-foreground/80 font-medium group-hover:text-foreground group-hover:translate-x-0.5 transition-all">
                {t("eventCard.viewEvent", { ns: "feed" })}
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </div>
        </div>

        {/* ─── Bottom Action Bar ── */}
        {(() => {
          const showAttendAction = isExternal || capabilities.interactions.canAttendEvents;
          return (
            <div className={cn("grid gap-2 pt-3", showAttendAction ? "grid-cols-3" : "grid-cols-2")}>
              {showAttendAction && (
                <Button
                  variant="ghost"
                  type="button"
                  disabled={isRegistering || isPast || isFull}
                  onClick={handleQuickRegister}
                  className={cn(
                    "w-full h-9 sm:h-9.5 px-2 flex items-center justify-center gap-1.5 sm:gap-2 rounded-full text-xs sm:text-sm font-medium border transition-all active:scale-95 select-none",
                    localStatus === "going"
                      ? "bg-primary/15 border-primary/35 text-primary font-semibold hover:bg-primary/20"
                      : "bg-muted/50 hover:bg-muted/80 text-muted-foreground hover:text-foreground border-border/30"
                  )}
                >
                  {isExternal ? (
                    <>
                      <ArrowSquareOut className="h-4 w-4 shrink-0" />
                      <span className="truncate">
                        {event.registrationUrl
                          ? t("card.registerExternalShort", { ns: "events" })
                          : t("card.viewDetails", { ns: "events" })}
                      </span>
                    </>
                  ) : localStatus === "going" ? (
                    <>
                      <Check className="h-4 w-4 shrink-0" weight="bold" />
                      <span className="truncate">{t("card.registered", { ns: "events" })}</span>
                    </>
                  ) : isFull ? (
                    <span className="truncate">{t("detail.full", { ns: "events" })}</span>
                  ) : (
                    <>
                      <Calendar className="h-4 w-4 shrink-0" />
                      <span className="truncate">{t("card.join", { ns: "events" })}</span>
                    </>
                  )}
                </Button>
              )}

              {/* Event details */}
              <Button
                variant="ghost"
                type="button"
                onClick={handleCardClick}
                className="w-full h-9 sm:h-9.5 px-2 flex items-center justify-center gap-1.5 sm:gap-2 rounded-full text-xs sm:text-sm font-medium bg-muted/50 hover:bg-muted/80 text-muted-foreground hover:text-foreground border border-border/30 transition-all active:scale-95"
              >
                <ArrowRight className="h-4 w-4 shrink-0" />
                <span className="truncate">{t("eventCard.details", { ns: "feed" })}</span>
              </Button>

              {/* Share */}
              <Button
                variant="ghost"
                type="button"
                onClick={handleShare}
                className="w-full h-9 sm:h-9.5 px-2 flex items-center justify-center gap-1.5 sm:gap-2 rounded-full text-xs sm:text-sm font-medium bg-muted/50 hover:bg-muted/80 text-muted-foreground hover:text-foreground border border-border/30 transition-all active:scale-95"
              >
                <Share className="h-4 w-4 shrink-0" />
                <span className="truncate">{t("card.share", { ns: "events" })}</span>
              </Button>
            </div>
          );
        })()}
      </div>
    </article>
  );
}
