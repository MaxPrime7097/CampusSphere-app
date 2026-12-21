import { useCallback, useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useNavigate } from "react-router-dom";
import {
  ArrowClockwise,
  ArrowRight,
  Buildings,
  CalendarBlank,
  Check,
  FileText,
  MagnifyingGlass,
  MapPin,
  Plus,
  ShieldCheck,
  UsersThree,
  X,
} from "@phosphor-icons/react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useAccountCapabilities } from "@/hooks/useAccountCapabilities";
import { cn } from "@/lib/utils";
import { followPartner, getImpactPartners, unfollowPartner } from "@/services/api";
import type { ImpactPartner } from "@/types";

const ORG_TYPES = [
  { value: "all", label: "Tous" },
  { value: "entreprise", label: "Entreprises" },
  { value: "club", label: "Clubs" },
  { value: "association", label: "Associations" },
  { value: "institution", label: "Institutions" },
] as const;

const ORG_TYPE_LABELS: Record<string, string> = {
  entreprise: "Entreprise",
  club: "Club",
  association: "Association",
  institution: "Institution",
};

export function PartnersDirectory() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, isAuthenticated } = useAuth();
  const capabilities = useAccountCapabilities();

  const [partners, setPartners] = useState<ImpactPartner[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedType, setSelectedType] = useState<string>("all");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [togglingIds, setTogglingIds] = useState<Record<number, boolean>>({});

  const fetchPartners = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (opts?.silent) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      try {
        const list = await getImpactPartners({
          type: selectedType,
          search: search.trim() || undefined,
          verified: verifiedOnly || undefined,
          pageSize: 60,
        });
        setPartners(list);
      } catch (err: unknown) {
        toast({
          variant: "destructive",
          title: "Erreur",
          description: err instanceof Error ? err.message : "Impossible de charger les Impact Partners.",
        });
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [selectedType, search, verifiedOnly, toast]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchPartners();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [fetchPartners]);

  const handleToggleFollow = async (e: React.MouseEvent, partner: ImpactPartner) => {
    e.stopPropagation();
    if (!isAuthenticated) {
      navigate("/login");
      return;
    }
    if (togglingIds[partner.id]) return;

    const prevFollowing = Boolean(partner.isFollowing);
    const nextFollowing = !prevFollowing;

    setTogglingIds((p) => ({ ...p, [partner.id]: true }));
    setPartners((prev) =>
      prev.map((item) =>
        item.id === partner.id
          ? {
              ...item,
              isFollowing: nextFollowing,
              followersCount: Math.max(0, item.followersCount + (nextFollowing ? 1 : -1)),
            }
          : item
      )
    );

    try {
      if (prevFollowing) {
        await unfollowPartner(partner.id);
      } else {
        await followPartner(partner.id);
      }
    } catch (err: unknown) {
      setPartners((prev) =>
        prev.map((item) =>
          item.id === partner.id
            ? {
                ...item,
                isFollowing: prevFollowing,
                followersCount: partner.followersCount,
              }
            : item
        )
      );
      toast({
        variant: "destructive",
        title: "Erreur",
        description: err instanceof Error ? err.message : "Impossible de mettre à jour votre abonnement.",
      });
    } finally {
      setTogglingIds((p) => ({ ...p, [partner.id]: false }));
    }
  };

  const isPartnerViewer = capabilities.kind === "partner";
  const canFollowPartners = capabilities.interactions.canFollowPartners;

  return (
    <div className="min-h-screen bg-background">
      <Helmet>
        <title>Impact Partners | CampusSphere</title>
        <meta
          name="description"
          content="Découvrez les entreprises, clubs, associations et institutions partenaires de CampusSphere."
        />
      </Helmet>

      <div className="container mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8 space-y-6 animate-in fade-in duration-300">
        {/* ─── Top Header (Aligné avec Événements, Sphères & Connexions) ─── */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-2 campus-animate-fade-in">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground">
              Impact Partners
            </h1>
            <p className="text-muted-foreground mt-2 text-sm">
              Découvrez les entreprises, clubs étudiants, associations et institutions engagés auprès des campus.
            </p>
          </div>

          <div className="flex w-full sm:w-auto gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void fetchPartners({ silent: true })}
              disabled={isLoading || isRefreshing}
              className="gap-2"
            >
              <ArrowClockwise className={cn("h-4 w-4", isRefreshing && "animate-spin")} />
              <span className="hidden sm:inline">Actualiser</span>
            </Button>

            {isPartnerViewer ? (
              <Button
                size="sm"
                onClick={() => navigate(`/partners/${user?.slug || user?.username}`)}
                className="bg-primary text-primary-foreground hover:bg-primary/90 gap-2 flex-1 sm:flex-none font-semibold"
              >
                <Buildings className="h-4 w-4" />
                <span>Ma page partenaire</span>
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() => navigate("/cs/become-partner")}
                className="bg-primary text-primary-foreground hover:bg-primary/90 gap-2 flex-1 sm:flex-none font-semibold"
              >
                <Plus className="h-4 w-4" />
                <span>Créer une page</span>
              </Button>
            )}
          </div>
        </div>

        {/* ─── Search & Filters Bar ─── */}
        <div className="space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <MagnifyingGlass className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher un partenaire, un secteur, une ville..."
                className="pl-10 pr-9 text-xs rounded-xl h-10 border-border/80 bg-card focus-visible:ring-primary shadow-xs"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Effacer la recherche"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {ORG_TYPES.map((type) => {
                const active = selectedType === type.value;
                return (
                  <button
                    key={type.value}
                    type="button"
                    onClick={() => setSelectedType(type.value)}
                    className={cn(
                      "px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium transition-colors border",
                      active
                        ? "bg-primary text-primary-foreground border-primary shadow-xs"
                        : "bg-card text-muted-foreground border-border/80 hover:text-foreground hover:bg-muted/50"
                    )}
                  >
                    {type.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setVerifiedOnly((v) => !v)}
                aria-pressed={verifiedOnly}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium transition-colors border",
                  verifiedOnly
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                    : "bg-card text-muted-foreground border-border/80 hover:text-foreground hover:bg-muted/50"
                )}
              >
                <ShieldCheck size={15} weight={verifiedOnly ? "fill" : "duotone"} />
                Certifiés uniquement
              </button>
            </div>
          </div>
        </div>

        {/* ─── Directory Grid ─── */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <Card key={n} className="overflow-hidden border-border rounded-2xl">
                <Skeleton className="h-24 w-full" />
                <div className="p-5 space-y-3">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-9 w-full rounded-xl" />
                </div>
              </Card>
            ))}
          </div>
        ) : partners.length === 0 ? (
          <Card className="p-10 text-center border-dashed border-border rounded-2xl">
            <Buildings size={40} weight="duotone" className="mx-auto text-muted-foreground mb-3" />
            <h3 className="text-lg font-semibold text-foreground">Aucun Impact Partner trouvé</h3>
            <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">
              {search || selectedType !== "all" || verifiedOnly
                ? "Essayez de modifier vos filtres ou votre recherche pour découvrir d'autres organisations."
                : "Les organisations partenaires apparaîtront ici dès leur inscription."}
            </p>
            {(search || selectedType !== "all" || verifiedOnly) && (
              <Button
                variant="outline"
                className="mt-4 rounded-xl"
                onClick={() => {
                  setSearch("");
                  setSelectedType("all");
                  setVerifiedOnly(false);
                }}
              >
                Réinitialiser les filtres
              </Button>
            )}
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {partners.map((partner) => {
              const typeLabel =
                ORG_TYPE_LABELS[(partner.organizationType || "").toLowerCase()] ||
                partner.organizationType ||
                "Organisation";
              const isOwnPage = Boolean(isPartnerViewer && user?.partnerId === partner.id);

              return (
                <Card
                  key={partner.id}
                  onClick={() => navigate(`/partners/${partner.slug}`)}
                  className="group overflow-hidden border-border rounded-2xl bg-card hover:border-primary/40 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <div className="relative h-24 w-full bg-gradient-to-br from-primary/20 via-amber-500/10 to-muted overflow-hidden">
                      {partner.coverPhoto && (
                        <img
                          src={partner.coverPhoto}
                          alt=""
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      )}
                      {partner.isVerified && (
                        <Badge className="absolute top-2.5 right-2.5 bg-emerald-600/95 hover:bg-emerald-600 text-white border-0 gap-1 text-[11px] shadow-sm">
                          <ShieldCheck size={13} weight="fill" />
                          Certifié
                        </Badge>
                      )}
                    </div>

                    <div className="px-5 pb-4">
                      <div className="-mt-8 mb-3 flex items-end justify-between gap-2">
                        <Avatar className="h-16 w-16 border-4 border-card shadow-sm bg-card">
                          <AvatarImage src={partner.logo || partner.avatar || undefined} alt={partner.name} />
                          <AvatarFallback className="bg-primary/10 text-primary font-bold text-lg">
                            {partner.name.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>

                        <Badge variant="secondary" className="text-[11px] font-medium">
                          {typeLabel}
                        </Badge>
                      </div>

                      <h3 className="font-semibold text-base text-foreground group-hover:text-primary transition-colors truncate">
                        {partner.name}
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground mt-1">
                        {partner.sector && <span className="truncate">{partner.sector}</span>}
                        {partner.city && (
                          <span className="inline-flex items-center gap-1 truncate">
                            <MapPin size={12} weight="duotone" />
                            {partner.city}
                          </span>
                        )}
                      </div>

                      <p className="text-xs sm:text-sm text-muted-foreground mt-3 line-clamp-2 min-h-[2.5rem]">
                        {partner.description || "Impact Partner officiel sur CampusSphere."}
                      </p>

                      <div className="flex items-center gap-4 mt-4 pt-3 border-t border-border/60 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <UsersThree size={14} weight="duotone" className="text-primary" />
                          <strong className="text-foreground">{partner.followersCount}</strong> abonnés
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <FileText size={14} weight="duotone" />
                          <strong className="text-foreground">{partner.postsCount ?? 0}</strong> posts
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <CalendarBlank size={14} weight="duotone" />
                          <strong className="text-foreground">{partner.eventsCount ?? 0}</strong> évts
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="px-5 pb-5 pt-1 flex items-center gap-2">
                    {canFollowPartners && !isOwnPage && (
                      <Button
                        size="sm"
                        variant={partner.isFollowing ? "secondary" : "default"}
                        disabled={togglingIds[partner.id]}
                        onClick={(e) => handleToggleFollow(e, partner)}
                        className="flex-1 rounded-xl gap-1.5"
                      >
                        {partner.isFollowing ? (
                          <>
                            <Check size={15} weight="bold" />
                            Suivi
                          </>
                        ) : (
                          <>
                            <Plus size={15} weight="bold" />
                            Suivre
                          </>
                        )}
                      </Button>
                    )}

                    <Button
                      size="sm"
                      variant={isPartnerViewer ? "default" : "outline"}
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/partners/${partner.slug}`);
                      }}
                      className={cn(isPartnerViewer ? "w-full" : "", "rounded-xl gap-1")}
                    >
                      Voir la page
                      <ArrowRight size={14} />
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default PartnersDirectory;
