import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowClockwise,
  ArrowSquareOut,
  Buildings,
  CalendarBlank,
  CheckCircle,
  Clock,
  Envelope,
  Eye,
  Globe,
  MagnifyingGlass,
  MapPin,
  PauseCircle,
  PlayCircle,
  ShieldCheck,
  ShieldSlash,
  Spinner,
  Trash,
  UsersThree,
} from "@phosphor-icons/react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  adminDeletePartner,
  adminListPartners,
  adminTogglePartnerStatus,
  adminVerifyPartner,
} from "@/services/api";
import type { ImpactPartner } from "@/types";

type StatusFilter = "all" | "verified" | "unverified" | "inactive";
type OrgTypeFilter = "all" | "entreprise" | "club" | "association" | "institution";

const ORG_TYPE_LABELS: Record<string, string> = {
  entreprise: "Entreprise",
  club: "Club",
  association: "Association",
  institution: "Institution",
};

function formatShortDate(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function AdminPartnersPage(): JSX.Element {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [filterStatus, setFilterStatus] = useState<StatusFilter>("all");
  const [filterType, setFilterType] = useState<OrgTypeFilter>("all");
  const [search, setSearch] = useState("");
  const [partnerToInspect, setPartnerToInspect] = useState<ImpactPartner | null>(null);
  const [partnerToDelete, setPartnerToDelete] = useState<ImpactPartner | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const { data: partners = [], isLoading, isFetching, refetch } = useQuery({
    queryKey: ["admin-partners"],
    queryFn: () => adminListPartners(),
  });

  const invalidateAdminPartners = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-partners"] });
    queryClient.invalidateQueries({ queryKey: ["impact-partners"] });
  };

  const verifyMutation = useMutation({
    mutationFn: ({ id, isVerified }: { id: number; isVerified: boolean }) =>
      adminVerifyPartner(id, isVerified),
    onMutate: ({ id }) => setBusyId(id),
    onSettled: () => setBusyId(null),
    onSuccess: (updated) => {
      invalidateAdminPartners();
      setPartnerToInspect((prev) => (prev?.id === updated.id ? updated : prev));
      toast({
        title: updated.isVerified ? "Partenaire certifié" : "Certification retirée",
        description: `${updated.name} a bien été mis à jour.`,
      });
    },
    onError: (err: unknown) => {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: err instanceof Error ? err.message : "Impossible de modifier la certification.",
      });
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: number; isActive: boolean }) =>
      adminTogglePartnerStatus(id, isActive),
    onMutate: ({ id }) => setBusyId(id),
    onSettled: () => setBusyId(null),
    onSuccess: (updated) => {
      invalidateAdminPartners();
      setPartnerToInspect((prev) => (prev?.id === updated.id ? updated : prev));
      toast({
        title: updated.isActive ? "Page réactivée" : "Page suspendue",
        description: `${updated.name} est désormais ${updated.isActive ? "active" : "suspendue"}.`,
      });
    },
    onError: (err: unknown) => {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: err instanceof Error ? err.message : "Impossible de modifier le statut du partenaire.",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => adminDeletePartner(id),
    onSuccess: () => {
      invalidateAdminPartners();
      toast({
        title: "Partenaire supprimé",
        description: "La page organisation et ses données associées ont été supprimées.",
      });
      if (partnerToDelete && partnerToInspect?.id === partnerToDelete.id) {
        setPartnerToInspect(null);
      }
      setPartnerToDelete(null);
    },
    onError: (err: unknown) => {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: err instanceof Error ? err.message : "Impossible de supprimer cette page partenaire.",
      });
    },
  });

  const metrics = useMemo(() => {
    const total = partners.length;
    const verified = partners.filter((p) => p.isVerified && p.isActive !== false).length;
    const unverified = partners.filter((p) => !p.isVerified && p.isActive !== false).length;
    const suspended = partners.filter((p) => p.isActive === false).length;
    return { total, verified, unverified, suspended };
  }, [partners]);

  const filteredPartners = useMemo(() => {
    const q = search.trim().toLowerCase();
    return partners.filter((p) => {
      const active = p.isActive !== false;
      if (filterStatus === "verified" && !(p.isVerified && active)) return false;
      if (filterStatus === "unverified" && !(!p.isVerified && active)) return false;
      if (filterStatus === "inactive" && active) return false;

      if (filterType !== "all" && (p.organizationType || "").toLowerCase() !== filterType) {
        return false;
      }

      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        (p.email || "").toLowerCase().includes(q) ||
        (p.sector || "").toLowerCase().includes(q) ||
        (p.city || "").toLowerCase().includes(q)
      );
    });
  }, [partners, filterStatus, filterType, search]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Buildings size={26} weight="duotone" className="text-primary" />
            Gestion des Impact Partners
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Certifiez les pages officielles d'organisations, inspectez leur profil ou suspendez les pages non conformes.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isFetching}
          className="gap-2 self-start sm:self-auto"
        >
          <ArrowClockwise size={16} className={isFetching ? "animate-spin" : ""} />
          Actualiser
        </Button>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total pages</CardDescription>
            <CardTitle className="text-2xl">{metrics.total}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
              <CheckCircle size={15} weight="fill" />
              Certifiées
            </CardDescription>
            <CardTitle className="text-2xl">{metrics.verified}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
              <Clock size={15} weight="duotone" />
              En attente de certification
            </CardDescription>
            <CardTitle className="text-2xl">{metrics.unverified}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-destructive">
              <PauseCircle size={15} weight="duotone" />
              Suspendues
            </CardDescription>
            <CardTitle className="text-2xl">{metrics.suspended}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Filters & Search */}
      <Card>
        <CardContent className="p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "all", label: `Toutes (${metrics.total})` },
                { id: "unverified", label: `Non certifiées (${metrics.unverified})` },
                { id: "verified", label: `Certifiées (${metrics.verified})` },
                { id: "inactive", label: `Suspendues (${metrics.suspended})` },
              ] as const
            ).map((tab) => (
              <Button
                key={tab.id}
                size="sm"
                variant={filterStatus === tab.id ? "default" : "outline"}
                onClick={() => setFilterStatus(tab.id)}
              >
                {tab.label}
              </Button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <Select value={filterType} onValueChange={(v) => setFilterType(v as OrgTypeFilter)}>
              <SelectTrigger className="w-full sm:w-44 h-9">
                <SelectValue placeholder="Type d'organisation" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les types</SelectItem>
                <SelectItem value="entreprise">Entreprises</SelectItem>
                <SelectItem value="club">Clubs</SelectItem>
                <SelectItem value="association">Associations</SelectItem>
                <SelectItem value="institution">Institutions</SelectItem>
              </SelectContent>
            </Select>

            <div className="relative w-full sm:w-72">
              <MagnifyingGlass
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher nom, email, secteur..."
                className="pl-9 h-9"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Partners List */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12 text-muted-foreground gap-2">
          <Spinner size={20} className="animate-spin" />
          Chargement des Impact Partners...
        </div>
      ) : filteredPartners.length === 0 ? (
        <Card className="p-10 text-center">
          <Buildings size={36} weight="duotone" className="mx-auto text-muted-foreground mb-2" />
          <p className="font-medium text-foreground">Aucune page partenaire correspondante</p>
          <p className="text-sm text-muted-foreground mt-1">
            Modifiez vos critères de recherche ou de filtre pour afficher d'autres résultats.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredPartners.map((partner) => {
            const isBusy = busyId === partner.id;
            const isActive = partner.isActive !== false;
            const typeLabel =
              ORG_TYPE_LABELS[(partner.organizationType || "").toLowerCase()] ||
              partner.organizationType;

            return (
              <Card key={partner.id} className="overflow-hidden">
                <CardContent className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <Avatar className="h-12 w-12 shrink-0 border border-border">
                      <AvatarImage src={partner.logo || undefined} alt={partner.name} />
                      <AvatarFallback className="bg-primary/10 text-primary font-bold">
                        {partner.name.slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-base text-foreground truncate">
                          {partner.name}
                        </h3>
                        <Badge variant="secondary" className="text-[11px]">
                          {typeLabel}
                        </Badge>
                        {partner.isVerified ? (
                          <Badge className="bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 gap-1 text-[11px]">
                            <ShieldCheck size={12} weight="fill" />
                            Certifié
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-amber-600 border-amber-500/40 text-[11px]">
                            Non certifié
                          </Badge>
                        )}
                        {!isActive && (
                          <Badge variant="destructive" className="text-[11px]">
                            Suspendu
                          </Badge>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        {partner.email && (
                          <span className="inline-flex items-center gap-1">
                            <Envelope size={13} />
                            {partner.email}
                          </span>
                        )}
                        {partner.sector && <span>{partner.sector}</span>}
                        {partner.city && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin size={13} />
                            {partner.city}
                          </span>
                        )}
                        {partner.website && (
                          <a
                            href={partner.website.startsWith("http") ? partner.website : `https://${partner.website}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            <Globe size={13} />
                            Site
                          </a>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground pt-1">
                        <span className="inline-flex items-center gap-1">
                          <UsersThree size={13} />
                          {partner.followersCount} abonnés
                        </span>
                        <span>{partner.postsCount ?? 0} posts</span>
                        <span>{partner.eventsCount ?? 0} évts</span>
                        <span>{partner.spheresCount ?? 0} sphères</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setPartnerToInspect(partner)}
                      className="gap-1 text-xs"
                    >
                      <Eye size={14} />
                      Détails
                    </Button>

                    <Button size="sm" variant="ghost" asChild className="gap-1 text-xs">
                      <a href={`/partners/${partner.slug}`} target="_blank" rel="noopener noreferrer">
                        Voir
                        <ArrowSquareOut size={14} />
                      </a>
                    </Button>

                    <Button
                      size="sm"
                      variant={partner.isVerified ? "outline" : "default"}
                      disabled={isBusy}
                      onClick={() =>
                        verifyMutation.mutate({ id: partner.id, isVerified: !partner.isVerified })
                      }
                      className="gap-1.5"
                    >
                      {partner.isVerified ? (
                        <>
                          <ShieldSlash size={15} />
                          Retirer badge
                        </>
                      ) : (
                        <>
                          <ShieldCheck size={15} weight="fill" />
                          Certifier
                        </>
                      )}
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() =>
                        statusMutation.mutate({ id: partner.id, isActive: !isActive })
                      }
                      className="gap-1.5"
                    >
                      {isActive ? (
                        <>
                          <PauseCircle size={15} />
                          Suspendre
                        </>
                      ) : (
                        <>
                          <PlayCircle size={15} />
                          Réactiver
                        </>
                      )}
                    </Button>

                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={isBusy}
                      onClick={() => setPartnerToDelete(partner)}
                      className="gap-1"
                    >
                      <Trash size={15} />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Inspection Dialog */}
      <Dialog open={Boolean(partnerToInspect)} onOpenChange={(o) => !o && setPartnerToInspect(null)}>
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          {partnerToInspect && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2.5">
                  <Avatar className="h-10 w-10 border border-border">
                    <AvatarImage src={partnerToInspect.logo || undefined} alt={partnerToInspect.name} />
                    <AvatarFallback className="bg-primary/10 text-primary font-bold">
                      {partnerToInspect.name.slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <span className="truncate block">{partnerToInspect.name}</span>
                    <span className="text-xs font-normal text-muted-foreground">
                      /{partnerToInspect.slug}
                    </span>
                  </div>
                </DialogTitle>
                <DialogDescription>
                  Fiche d'inspection de l'organisation Impact Partner
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 text-sm">
                {partnerToInspect.coverPhoto && (
                  <div className="h-32 w-full rounded-xl overflow-hidden border border-border">
                    <img
                      src={partnerToInspect.coverPhoto}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <Badge variant="secondary">
                    {ORG_TYPE_LABELS[(partnerToInspect.organizationType || "").toLowerCase()] ||
                      partnerToInspect.organizationType}
                  </Badge>
                  {partnerToInspect.isVerified ? (
                    <Badge className="bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 gap-1">
                      <ShieldCheck size={13} weight="fill" />
                      Certifié ({formatShortDate(partnerToInspect.verifiedAt)})
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-amber-600 border-amber-500/40">
                      Non certifié
                    </Badge>
                  )}
                  <Badge variant={partnerToInspect.isActive !== false ? "outline" : "destructive"}>
                    {partnerToInspect.isActive !== false ? "Active" : "Suspendue"}
                  </Badge>
                </div>

                <div className="grid sm:grid-cols-2 gap-3 rounded-xl border border-border/60 bg-muted/30 p-3.5 text-xs">
                  <div>
                    <span className="text-muted-foreground block">Email professionnel</span>
                    <span className="font-medium text-foreground">{partnerToInspect.email || "—"}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Secteur d'activité</span>
                    <span className="font-medium text-foreground">{partnerToInspect.sector || "—"}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Ville</span>
                    <span className="font-medium text-foreground">{partnerToInspect.city || "—"}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Créée le</span>
                    <span className="font-medium text-foreground inline-flex items-center gap-1">
                      <CalendarBlank size={13} />
                      {formatShortDate(partnerToInspect.createdAt)}
                    </span>
                  </div>
                </div>

                {partnerToInspect.website && (
                  <div className="text-xs">
                    <span className="text-muted-foreground block mb-1">Site web officiel</span>
                    <a
                      href={
                        partnerToInspect.website.startsWith("http")
                          ? partnerToInspect.website
                          : `https://${partnerToInspect.website}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-primary hover:underline font-medium"
                    >
                      <Globe size={14} />
                      {partnerToInspect.website}
                      <ArrowSquareOut size={13} />
                    </a>
                  </div>
                )}

                <div>
                  <span className="text-xs text-muted-foreground block mb-1">Présentation</span>
                  <p className="text-xs sm:text-sm text-foreground/90 whitespace-pre-line leading-relaxed rounded-xl border border-border/50 p-3 bg-card">
                    {partnerToInspect.description || "Aucune présentation renseignée."}
                  </p>
                </div>

                {partnerToInspect.socialLinks && partnerToInspect.socialLinks.length > 0 && (
                  <div>
                    <span className="text-xs text-muted-foreground block mb-1.5">Liens sociaux</span>
                    <div className="flex flex-wrap gap-2">
                      {partnerToInspect.socialLinks.map((link, i) => (
                        <a
                          key={`${link.url}-${i}`}
                          href={link.url.startsWith("http") ? link.url : `https://${link.url}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border text-xs hover:bg-muted"
                        >
                          {link.label || link.url}
                          <ArrowSquareOut size={12} />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <DialogFooter className="flex-wrap gap-2 pt-2">
                <Button
                  size="sm"
                  variant={partnerToInspect.isVerified ? "outline" : "default"}
                  disabled={busyId === partnerToInspect.id}
                  onClick={() =>
                    verifyMutation.mutate({
                      id: partnerToInspect.id,
                      isVerified: !partnerToInspect.isVerified,
                    })
                  }
                  className="gap-1.5"
                >
                  {partnerToInspect.isVerified ? (
                    <>
                      <ShieldSlash size={15} />
                      Retirer badge
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={15} weight="fill" />
                      Certifier la page
                    </>
                  )}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busyId === partnerToInspect.id}
                  onClick={() =>
                    statusMutation.mutate({
                      id: partnerToInspect.id,
                      isActive: partnerToInspect.isActive === false,
                    })
                  }
                  className="gap-1.5"
                >
                  {partnerToInspect.isActive !== false ? "Suspendre" : "Réactiver"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={Boolean(partnerToDelete)} onOpenChange={(o) => !o && setPartnerToDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Supprimer cette page Impact Partner ?</DialogTitle>
            <DialogDescription>
              Cette action supprimera définitivement la page <strong>{partnerToDelete?.name}</strong>{" "}
              ainsi que ses publications, événements, sphères et messages associés.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPartnerToDelete(null)}>
              Annuler
            </Button>
            <Button
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => partnerToDelete && deleteMutation.mutate(partnerToDelete.id)}
              className="gap-1.5"
            >
              {deleteMutation.isPending && <Spinner size={15} className="animate-spin" />}
              Supprimer définitivement
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default AdminPartnersPage;
