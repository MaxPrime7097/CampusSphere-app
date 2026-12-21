import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarBlank, MapPin, VideoCamera, Plus, ArrowRight, UsersThree, Spinner as Loader2 } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getEvents } from "@/services/eventService";

interface SphereEventsTabProps {
  sphereId: string;
  canCreateEvent: boolean;
}

export function SphereEventsTab({ sphereId, canCreateEvent }: SphereEventsTabProps) {
  const navigate = useNavigate();

  const eventsQuery = useQuery({
    queryKey: ["sphere-events", sphereId],
    queryFn: () => getEvents({ sphereId }),
    enabled: Boolean(sphereId),
    staleTime: 60 * 1000,
  });

  const events = eventsQuery.data ?? [];
  const now = Date.now();
  const upcoming = events.filter((e) => new Date(e.startDate).getTime() >= now);
  const past = events.filter((e) => new Date(e.startDate).getTime() < now);

  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString("fr-FR", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <div className="space-y-5 mt-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CalendarBlank className="h-4 w-4 text-primary" />
          <h3 className="font-bold text-sm">Événements de la communauté</h3>
          <Badge variant="secondary" className="text-xs">
            {events.length}
          </Badge>
        </div>
        {canCreateEvent && (
          <Button
            size="sm"
            className="bg-secondary text-secondary-foreground hover:bg-muted border border-border/60 gap-1.5 text-xs"
            onClick={() => navigate(`/events/create?sphereId=${encodeURIComponent(sphereId)}`)}
          >
            <Plus className="h-3.5 w-3.5" />
            Créer un événement
          </Button>
        )}
      </div>

      {eventsQuery.isLoading ? (
        <div className="flex items-center justify-center py-12 gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Chargement des événements...
        </div>
      ) : events.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-14 gap-3 text-center border rounded-xl bg-card/50">
          <div className="h-14 w-14 rounded-2xl bg-sky-500/10 flex items-center justify-center">
            <CalendarBlank className="h-7 w-7 text-sky-500" />
          </div>
          <div className="max-w-sm">
            <p className="font-semibold text-sm">Aucun événement planifié</p>
            <p className="text-xs text-muted-foreground mt-1">
              {canCreateEvent
                ? "Créez une rencontre, un atelier ou un événement de promo lié à cette sphère."
                : "Aucun événement n'a encore été annoncé dans cette communauté."}
            </p>
          </div>
          {canCreateEvent && (
            <Button
              size="sm"
              variant="outline"
              className="text-xs gap-1.5"
              onClick={() => navigate(`/events/create?sphereId=${encodeURIComponent(sphereId)}`)}
            >
              <Plus className="h-3.5 w-3.5" /> Planifier le premier événement
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {upcoming.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                À venir ({upcoming.length})
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {upcoming.map((ev) => (
                  <div
                    key={ev.id}
                    onClick={() => navigate(`/events/${ev.id}`)}
                    className="group border rounded-xl bg-card p-4 hover:border-primary/40 transition-all cursor-pointer flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="secondary" className="text-[10px] capitalize">
                          {ev.category}
                        </Badge>
                        <span className="text-[11px] font-medium text-primary">{fmtDate(ev.startDate)}</span>
                      </div>
                      <h4 className="font-semibold text-sm group-hover:text-primary transition-colors line-clamp-1">
                        {ev.title}
                      </h4>
                      {ev.description && (
                        <p className="text-xs text-muted-foreground line-clamp-2">{ev.description}</p>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border/40">
                      <span className="flex items-center gap-1 truncate">
                        {ev.isOnline ? (
                          <>
                            <VideoCamera className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                            <span>En ligne</span>
                          </>
                        ) : (
                          <>
                            <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
                            <span className="truncate">{ev.location || "Campus"}</span>
                          </>
                        )}
                      </span>
                      <span className="flex items-center gap-1 text-primary font-medium shrink-0">
                        <UsersThree className="h-3.5 w-3.5" />
                        {ev.attendeesCount ?? 0}
                        <ArrowRight className="h-3 w-3 ml-1" />
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {past.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Passés ({past.length})
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 opacity-75">
                {past.map((ev) => (
                  <div
                    key={ev.id}
                    onClick={() => navigate(`/events/${ev.id}`)}
                    className="border rounded-xl bg-card/70 p-3 hover:border-border cursor-pointer flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{ev.title}</p>
                      <p className="text-[11px] text-muted-foreground">{fmtDate(ev.startDate)}</p>
                    </div>
                    <Badge variant="outline" className="text-[10px] shrink-0">
                      Terminé
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
