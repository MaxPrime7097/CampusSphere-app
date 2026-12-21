import { Suspense, lazy, useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowSquareOut,
  Buildings,
  CalendarBlank,
  Camera,
  ChatCircleText,
  Check,
  Globe,
  MapPin,
  PencilSimple,
  Plus,
  SealCheck as BadgeCheck,
  ShieldCheck,
  Spinner,
  Stack,
  Tag,
  Trash,
  UsersThree,
} from "@phosphor-icons/react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OptimizedImage } from "@/components/ui/optimized-image";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { EventFeedCard } from "@/components/feed/EventFeedCard";
import { PartnerCityCombobox } from "@/components/forms/PartnerCityCombobox";
import { SectorCombobox } from "@/components/forms/SectorCombobox";
import { ProfilePostsTab, ProfileTabsBar, type ProfileTabItem } from "@/components/profile";
import type { Event as CampusEvent } from "@/types/events.types";
import { useAuth } from "@/contexts/AuthContext";
import { useAccountCapabilities } from "@/hooks/useAccountCapabilities";
import { useIsMobile } from "@/hooks/use-mobile";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  createPrivateConversationWithPartner,
  followPartner,
  getImpactPartner,
  getPartnerEvents,
  getPartnerPosts,
  getPartnerSpheres,
  unfollowPartner,
  updateMyPartnerProfile,
  uploadPartnerCover,
  uploadPartnerLogo,
} from "@/services/api";
import type { ImpactPartner, PartnerOrganizationType, PartnerSocialLink } from "@/types";

const ImageUploadModal = lazy(() =>
  import("@/components/modals/ImageUploadModal").then((m) => ({ default: m.ImageUploadModal }))
);

const ORG_TYPE_LABELS: Record<string, string> = {
  entreprise: "Entreprise",
  club: "Club universitaire",
  association: "Association",
  institution: "Institution / École",
};

type PartnerTab = "posts" | "about" | "events" | "spheres";

const PARTNER_TABS: ReadonlyArray<ProfileTabItem<PartnerTab>> = [
  { id: "posts", label: "Publications" },
  { id: "about", label: "À propos" },
  { id: "events", label: "Événements" },
  { id: "spheres", label: "Sphères" },
];

export function PartnerProfile() {
  const { slug, username } = useParams<{ slug?: string; username?: string }>();
  const targetSlug = slug || username || "";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const isMobile = useIsMobile();
  const { user, isAuthenticated, refreshUser } = useAuth();
  const capabilities = useAccountCapabilities();

  const [activeTab, setActiveTab] = useState<PartnerTab>("posts");
  const [followLoading, setFollowLoading] = useState(false);
  const [messageLoading, setMessageLoading] = useState(false);
  const [uploadModal, setUploadModal] = useState<"logo" | "cover" | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const [editForm, setEditForm] = useState({
    name: "",
    organizationType: "entreprise" as PartnerOrganizationType,
    sector: "",
    city: "",
    website: "",
    description: "",
    socialLinks: [] as PartnerSocialLink[],
  });

  const partnerQuery = useQuery({
    queryKey: ["impact-partner", targetSlug],
    queryFn: () => getImpactPartner(targetSlug),
    enabled: Boolean(targetSlug),
    retry: false,
  });

  const partner = partnerQuery.data;

  const isPartnerViewer = capabilities.kind === "partner";
  const canFollowPartners = capabilities.interactions.canFollowPartners;
  const isOwnPartner = Boolean(
    isPartnerViewer &&
      partner &&
      (user?.partnerId === partner.id ||
        user?.slug === partner.slug ||
        user?.username === partner.slug)
  );

  const postsQuery = useQuery({
    queryKey: ["posts", "partner", targetSlug],
    queryFn: () => getPartnerPosts(targetSlug),
    enabled: Boolean(targetSlug) && activeTab === "posts",
  });

  const eventsQuery = useQuery({
    queryKey: ["events", "partner", targetSlug],
    queryFn: () => getPartnerEvents(targetSlug),
    enabled: Boolean(targetSlug) && activeTab === "events",
  });

  const spheresQuery = useQuery({
    queryKey: ["spheres", "partner", targetSlug],
    queryFn: () => getPartnerSpheres(targetSlug),
    enabled: Boolean(targetSlug) && activeTab === "spheres",
  });

  useEffect(() => {
    if (partner && editOpen) {
      setEditForm({
        name: partner.name || "",
        organizationType: (partner.organizationType || "entreprise") as PartnerOrganizationType,
        sector: partner.sector || "",
        city: partner.city || "",
        website: partner.website || "",
        description: partner.description || "",
        socialLinks: Array.isArray(partner.socialLinks) ? [...partner.socialLinks] : [],
      });
    }
  }, [partner, editOpen]);

  const handleToggleFollow = async () => {
    if (!partner) return;
    if (!isAuthenticated) {
      navigate("/login");
      return;
    }
    if (followLoading) return;

    const prevFollowing = Boolean(partner.isFollowing);
    const nextFollowing = !prevFollowing;

    queryClient.setQueryData<ImpactPartner>(["impact-partner", targetSlug], (old) =>
      old
        ? {
            ...old,
            isFollowing: nextFollowing,
            followersCount: Math.max(0, old.followersCount + (nextFollowing ? 1 : -1)),
          }
        : old
    );

    setFollowLoading(true);
    try {
      const res = prevFollowing
        ? await unfollowPartner(partner.id)
        : await followPartner(partner.id);

      queryClient.setQueryData<ImpactPartner>(["impact-partner", targetSlug], (old) =>
        old
          ? {
              ...old,
              isFollowing: res.isFollowing ?? nextFollowing,
              followersCount:
                typeof res.followersCount === "number" ? res.followersCount : old.followersCount,
            }
          : old
      );

      toast({
        title: prevFollowing ? "Désabonnement" : "Abonnement réussi",
        description: prevFollowing
          ? `Vous ne suivez plus ${partner.name}.`
          : `Vous suivez désormais ${partner.name}.`,
      });
    } catch (err: unknown) {
      queryClient.invalidateQueries({ queryKey: ["impact-partner", targetSlug] });
      toast({
        variant: "destructive",
        title: "Erreur",
        description: err instanceof Error ? err.message : "Impossible de mettre à jour votre abonnement.",
      });
    } finally {
      setFollowLoading(false);
    }
  };

  const handleStartMessage = async () => {
    if (!partner) return;
    if (!isAuthenticated) {
      navigate("/login");
      return;
    }
    setMessageLoading(true);
    try {
      const conv = await createPrivateConversationWithPartner(partner.id);
      const convId = conv?.hash_id || (conv?.id ? String(conv.id) : null);
      if (convId) {
        navigate(`/messages/${convId}`);
      } else {
        navigate("/messages");
      }
    } catch (err: unknown) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: err instanceof Error ? err.message : "Impossible d'ouvrir la discussion.",
      });
    } finally {
      setMessageLoading(false);
    }
  };

  const handleUploadImage = async (file: File) => {
    if (!uploadModal) return;
    const updated =
      uploadModal === "logo" ? await uploadPartnerLogo(file) : await uploadPartnerCover(file);
    queryClient.setQueryData(["impact-partner", targetSlug], updated);
    await refreshUser();
    toast({
      title: uploadModal === "logo" ? "Logo mis à jour" : "Couverture mise à jour",
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editForm.name.trim()) {
      toast({ variant: "destructive", title: "Le nom de l'organisation est requis." });
      return;
    }
    setSavingEdit(true);
    try {
      const cleanedLinks = editForm.socialLinks
        .filter((l) => (l.label ?? "").trim() && (l.url ?? "").trim())
        .map((l) => ({ label: (l.label ?? "").trim(), url: l.url.trim() }));
      const updated = await updateMyPartnerProfile({
        name: editForm.name.trim(),
        organizationType: editForm.organizationType,
        sector: editForm.sector.trim(),
        city: editForm.city.trim(),
        website: editForm.website.trim(),
        description: editForm.description.trim(),
        socialLinks: cleanedLinks,
      });
      queryClient.setQueryData(["impact-partner", targetSlug], updated);
      await refreshUser();
      setEditOpen(false);
      toast({ title: "Page partenaire mise à jour !" });
      if (updated.slug && updated.slug !== targetSlug) {
        navigate(`/partners/${updated.slug}`, { replace: true });
      }
    } catch (err: unknown) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: err instanceof Error ? err.message : "Impossible d'enregistrer les modifications.",
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const cardClasses = cn(
    "transition-all duration-200",
    isMobile
      ? "rounded-none border-x-0 border-t-0 shadow-none bg-card"
      : "border border-border/40 rounded-2xl bg-card/40 overflow-hidden"
  );

  if (partnerQuery.isLoading) {
    return (
      <div className="min-h-screen w-full bg-gradient-to-br from-background to-accent/20">
        <div className="container max-w-4xl mx-auto py-0 px-0 sm:py-4 space-y-4">
          <Skeleton className="h-52 w-full rounded-none sm:rounded-2xl" />
          <Skeleton className="h-28 w-full rounded-none sm:rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-none sm:rounded-2xl" />
        </div>
      </div>
    );
  }

  if (partnerQuery.isError || !partner) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-background to-accent/20">
        <div className="container max-w-4xl mx-auto py-12 px-4">
          <Card className="p-8 text-center border-border rounded-2xl space-y-4">
            <Buildings size={42} weight="duotone" className="mx-auto text-muted-foreground" />
            <h1 className="text-xl font-bold text-foreground">Impact Partner introuvable</h1>
            <p className="text-sm text-muted-foreground">
              Cette page organisation n'existe pas ou n'est plus disponible.
            </p>
            <Button onClick={() => navigate("/partners")} className="rounded-xl gap-2">
              <ArrowLeft size={16} />
              Voir les Impact Partners
            </Button>
          </Card>
        </div>
      </div>
    );
  }

  const orgTypeLabel =
    ORG_TYPE_LABELS[(partner.organizationType || "").toLowerCase()] ||
    partner.organizationType ||
    "Organisation";

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-accent/20">
      <Helmet>
        <title>{partner.name} — Impact Partner | CampusSphere</title>
        <meta
          name="description"
          content={partner.description || `Découvrez ${partner.name} sur CampusSphere.`}
        />
      </Helmet>

      <div className="container max-w-4xl mx-auto py-0 px-0 sm:py-4 space-y-4">
        {/* Back navigation when visiting another partner from directory */}
        {!isOwnPartner && (
          <div className="flex items-center justify-between px-4 sm:px-0 pt-3 sm:pt-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate("/partners")}
              className="gap-1.5 text-muted-foreground hover:text-foreground -ml-2"
            >
              <ArrowLeft size={16} />
              Impact Partners
            </Button>
          </div>
        )}

        {/* Profile Header Card — aligned with classic ProfileHeader */}
        <div className={cardClasses}>
          {/* Photo de couverture */}
          <div className="relative rounded-t-null sm:rounded-t-lg h-48 bg-gradient-to-br from-primary/20 via-accent/20 to-primary/30 overflow-hidden">
            {partner.coverPhoto ? (
              <OptimizedImage
                src={partner.coverPhoto}
                alt={`Couverture ${partner.name}`}
                className="w-full h-full object-cover"
                containerClassName="w-full h-full absolute inset-0"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-primary/30 via-accent/30 to-primary/40 flex items-center justify-center">
                <div className="text-center text-white/80">
                  <Camera className="h-12 w-12 mx-auto mb-2 opacity-50" />
                  <p className="text-sm opacity-75">Photo de couverture</p>
                </div>
              </div>
            )}
            {isOwnPartner && (
              <Button
                size="sm"
                variant="secondary"
                className="absolute top-4 right-4 bg-white/90 hover:bg-white text-gray-700 shadow-lg"
                onClick={() => setUploadModal("cover")}
              >
                <Camera className="h-4 w-4 mr-2" />
                Changer la couverture
              </Button>
            )}
          </div>

          <div className="p-6 relative">
            <div className="flex flex-col md:flex-row md:items-start gap-6">
              {/* Avatar + actions — identical layout to classic ProfileHeader */}
              <div className="flex items-start justify-between md:flex-col md:items-start md:justify-start md:space-y-4 shrink-0">
                <div className="relative -mt-20 shrink-0">
                  <Avatar className="h-32 w-32 ring-4 ring-background bg-card">
                    <AvatarImage src={partner.logo || partner.avatar || undefined} alt={partner.name} />
                    <AvatarFallback className="bg-input text-muted-foreground font-bold text-2xl">
                      {partner.name.slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  {isOwnPartner && (
                    <Button
                      size="icon"
                      variant="secondary"
                      aria-label="Modifier le logo"
                      className="absolute bottom-0 right-0 h-8 w-8 rounded-full shadow-lg"
                      onClick={() => setUploadModal("logo")}
                    >
                      <Camera className="h-4 w-4" />
                    </Button>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-1 md:pt-0">
                  {isOwnPartner ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setEditOpen(true)}
                      >
                        <PencilSimple className="h-4 w-4 mr-2" />
                        Modifier
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => navigate("/events/create")}
                      >
                        <CalendarBlank className="h-4 w-4 mr-2" />
                        Événement
                      </Button>
                    </>
                  ) : (
                    <>
                      {canFollowPartners && (
                        <Button
                          size="sm"
                          variant={partner.isFollowing ? "outline" : "default"}
                          disabled={followLoading}
                          onClick={handleToggleFollow}
                          className={
                            !partner.isFollowing
                              ? "bg-primary/15 hover:bg-primary/25 text-primary border border-primary/30 font-medium shadow-none"
                              : ""
                          }
                        >
                          {partner.isFollowing ? (
                            <>
                              <Check className="h-4 w-4 mr-2" />
                              Suivi
                            </>
                          ) : (
                            <>
                              <Plus className="h-4 w-4 mr-2" />
                              Suivre
                            </>
                          )}
                        </Button>
                      )}

                      <Button
                        size="sm"
                        variant="outline"
                        disabled={messageLoading}
                        onClick={handleStartMessage}
                      >
                        {messageLoading ? (
                          <Spinner className="h-4 w-4 mr-2 animate-spin" />
                        ) : (
                          <ChatCircleText className="h-4 w-4 mr-2" />
                        )}
                        Message
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {/* Partner Info — right column on desktop, under avatar row on mobile */}
              <div className="flex-1 space-y-4">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-2xl font-bold">{partner.name}</h1>
                    {partner.isVerified && (
                      <BadgeCheck className="h-5 w-5 text-primary" weight="fill" />
                    )}
                  </div>
                  <p className="text-muted-foreground">@{partner.slug}</p>
                </div>

                {partner.description && (
                  <p className="text-foreground leading-relaxed">
                    {partner.description}
                  </p>
                )}

                {/* Compact organization details strip */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 p-2.5 sm:p-3 bg-muted/40 border border-border/40 rounded-xl text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground/90">
                    <Buildings size={15} weight="duotone" className="text-primary" />
                    {orgTypeLabel}
                  </span>
                  {partner.sector && (
                    <span className="inline-flex items-center gap-1.5">
                      <Tag size={15} weight="duotone" />
                      {partner.sector}
                    </span>
                  )}
                  {partner.city && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin size={15} weight="duotone" />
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
                      <Globe size={15} weight="duotone" />
                      Site web
                      <ArrowSquareOut size={13} />
                    </a>
                  )}
                </div>

                {/* Inline Stats — identical rhythm to classic ProfileHeader */}
                <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                  <div>
                    <span className="font-semibold">{partner.followersCount}</span>
                    <span className="text-muted-foreground ml-1">Abonnés</span>
                  </div>
                  <div>
                    <span className="font-semibold">{partner.postsCount ?? 0}</span>
                    <span className="text-muted-foreground ml-1">Publications</span>
                  </div>
                  <div>
                    <span className="font-semibold">{partner.eventsCount ?? 0}</span>
                    <span className="text-muted-foreground ml-1">Événements</span>
                  </div>
                  <div>
                    <span className="font-semibold">{partner.spheresCount ?? 0}</span>
                    <span className="text-muted-foreground ml-1">Sphères</span>
                  </div>
                </div>

                {/* Badges */}
                <div className="flex flex-wrap gap-2">
                  {partner.isVerified ? (
                    <Badge variant="secondary" className="gap-1">
                      <ShieldCheck size={13} weight="fill" className="text-primary" />
                      Impact Partner Certifié
                    </Badge>
                  ) : isOwnPartner ? (
                    <Badge variant="outline" className="text-amber-600 border-amber-500/40 bg-amber-500/10">
                      Certification en attente
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="gap-1">
                      <Buildings size={13} weight="duotone" />
                      Impact Partner
                    </Badge>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Shared Profile Tabs Bar — identical to classic Profile */}
        <ProfileTabsBar
          tabs={PARTNER_TABS}
          activeTab={activeTab}
          onTabChange={setActiveTab}
        >
          {activeTab === "posts" && (
            <ProfilePostsTab
              isOwnProfile={isOwnPartner}
              posts={postsQuery.data || []}
              isLoading={postsQuery.isLoading}
            />
          )}

          {activeTab === "about" && (
            <section className="mt-6">
              <div className="rounded-2xl border border-border/40 bg-card divide-y divide-border/30 overflow-hidden shadow-xs">
                {/* 1. Présentation */}
                <div className="p-5 sm:p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-foreground">Présentation</h3>
                    {isOwnPartner && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-muted/60 rounded-full"
                        onClick={() => setEditOpen(true)}
                        title="Modifier la page"
                      >
                        <PencilSimple className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                    {partner.description || "Aucune description renseignée pour le moment."}
                  </p>
                </div>

                {/* 2. Informations de l'organisation */}
                <div className="p-5 sm:p-6 space-y-4">
                  <h3 className="text-sm font-semibold text-foreground">Informations de l'organisation</h3>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <div className="text-xs text-muted-foreground">Type d'organisation</div>
                      <div className="text-sm font-medium text-foreground mt-0.5">{orgTypeLabel}</div>
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground">Secteur d'activité</div>
                      <div className="text-sm font-medium text-foreground mt-0.5">
                        {partner.sector || "Non renseigné"}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground">Ville / Campus</div>
                      <div className="text-sm font-medium text-foreground mt-0.5">
                        {partner.city || "Non renseigné"}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground">Site web officiel</div>
                      <div className="text-sm font-medium text-foreground mt-0.5">
                        {partner.website ? (
                          <a
                            href={partner.website.startsWith("http") ? partner.website : `https://${partner.website}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            {partner.website}
                            <ArrowSquareOut size={14} />
                          </a>
                        ) : (
                          "Non renseigné"
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Liens & réseaux officiels */}
                {partner.socialLinks && partner.socialLinks.length > 0 && (
                  <div className="p-5 sm:p-6 space-y-3">
                    <h3 className="text-sm font-semibold text-foreground">Liens & réseaux officiels</h3>
                    <div className="flex flex-wrap gap-2">
                      {partner.socialLinks.map((link, idx) => (
                        <a
                          key={`${link.label}-${idx}`}
                          href={link.url.startsWith("http") ? link.url : `https://${link.url}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border/60 bg-muted/40 hover:bg-muted text-sm text-foreground transition-colors"
                        >
                          <span>{link.label}</span>
                          <ArrowSquareOut size={13} className="text-muted-foreground" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {activeTab === "events" && (
            <section className="space-y-4 mt-6">
              {isOwnPartner && (
                <div className="flex justify-end px-4 sm:px-0">
                  <Button size="sm" onClick={() => navigate("/events/create")} className="rounded-xl gap-1.5">
                    <Plus size={15} weight="bold" />
                    Organiser un événement
                  </Button>
                </div>
              )}
              {eventsQuery.isLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-36 w-full rounded-2xl" />
                  <Skeleton className="h-36 w-full rounded-2xl" />
                </div>
              ) : (eventsQuery.data || []).length === 0 ? (
                <EmptyState
                  icon={CalendarBlank}
                  title="Aucun événement pour le moment"
                  description={
                    isOwnPartner
                      ? "Publiez vos ateliers, conférences ou journées campus pour toucher les étudiants."
                      : "Cette organisation n'a pas encore publié d'événement."
                  }
                />
              ) : (
                <div className="space-y-4">
                  {(eventsQuery.data || []).map((evt: CampusEvent) => (
                    <EventFeedCard key={evt.id} event={evt} />
                  ))}
                </div>
              )}
            </section>
          )}

          {activeTab === "spheres" && (
            <section className="space-y-4 mt-6">
              {isOwnPartner && (
                <div className="flex justify-end px-4 sm:px-0">
                  <Button size="sm" onClick={() => navigate("/spheres")} className="rounded-xl gap-1.5">
                    <Plus size={15} weight="bold" />
                    Gérer / Créer une Sphère
                  </Button>
                </div>
              )}
              {spheresQuery.isLoading ? (
                <div className="grid sm:grid-cols-2 gap-4">
                  <Skeleton className="h-32 w-full rounded-2xl" />
                  <Skeleton className="h-32 w-full rounded-2xl" />
                </div>
              ) : (spheresQuery.data || []).length === 0 ? (
                <EmptyState
                  icon={Stack}
                  title="Aucune Sphère officielle"
                  description={
                    isOwnPartner
                      ? "Créez une Sphère pour animer votre communauté étudiante sur CampusSphere."
                      : "Cette organisation n'anime pas encore de Sphère."
                  }
                />
              ) : (
                <div className="grid sm:grid-cols-2 gap-4 px-4 sm:px-0">
                  {(spheresQuery.data || []).map(
                    (sphere: {
                      id: string | number;
                      slug?: string;
                      name: string;
                      category?: string;
                      description?: string;
                      membersCount?: number;
                      members_count?: number;
                    }) => (
                    <Card
                      key={sphere.id}
                      onClick={() => navigate(`/spheres/${sphere.slug || sphere.id}`)}
                      className="p-5 border-border/40 rounded-2xl hover:border-primary/40 hover:shadow-sm transition-all cursor-pointer space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold text-base text-foreground line-clamp-1">
                          {sphere.name}
                        </h3>
                        {sphere.category && (
                          <Badge variant="secondary" className="text-[11px] shrink-0">
                            {sphere.category}
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground line-clamp-2">
                        {sphere.description || "Sphère communautaire CampusSphere."}
                      </p>
                      <div className="flex items-center gap-4 text-xs text-muted-foreground pt-1">
                        <span className="inline-flex items-center gap-1">
                          <UsersThree size={14} weight="duotone" className="text-primary" />
                          {sphere.membersCount ?? sphere.members_count ?? 0} membres
                        </span>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </section>
          )}
        </ProfileTabsBar>
      </div>

      {/* Upload Logo / Cover Modal */}
      {uploadModal && (
        <Suspense fallback={null}>
          <ImageUploadModal
            isOpen={Boolean(uploadModal)}
            onClose={() => setUploadModal(null)}
            onSave={handleUploadImage}
            title={uploadModal === "logo" ? "Mettre à jour le logo" : "Mettre à jour la couverture"}
            description={
              uploadModal === "logo"
                ? "Choisissez et recadrez le logo officiel de votre organisation."
                : "Choisissez une bannière de couverture pour votre page Impact Partner."
            }
            currentImage={(uploadModal === "logo" ? partner.logo : partner.coverPhoto) || undefined}
            shape={uploadModal === "logo" ? "round" : "rect"}
            aspectRatio={uploadModal === "logo" ? 1 : 16 / 5}
          />
        </Suspense>
      )}

      {/* Edit Partner Profile Modal */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Modifier la page Impact Partner</DialogTitle>
            <DialogDescription>
              Mettez à jour les informations publiques de votre organisation.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-partner-name">Nom de l'organisation *</Label>
              <Input
                id="edit-partner-name"
                value={editForm.name}
                onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))}
                required
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-partner-type">Type</Label>
                <Select
                  value={editForm.organizationType}
                  onValueChange={(val) =>
                    setEditForm((p) => ({ ...p, organizationType: val as PartnerOrganizationType }))
                  }
                >
                  <SelectTrigger id="edit-partner-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="entreprise">Entreprise</SelectItem>
                    <SelectItem value="club">Club universitaire</SelectItem>
                    <SelectItem value="association">Association</SelectItem>
                    <SelectItem value="institution">Institution / École</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Secteur d'activité</Label>
                <SectorCombobox
                  value={editForm.sector}
                  onValueChange={(val) => setEditForm((p) => ({ ...p, sector: val }))}
                  placeholder="Sélectionner ou saisir un secteur"
                  className="font-normal"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Ville</Label>
                <PartnerCityCombobox
                  value={editForm.city}
                  onValueChange={(val) => setEditForm((p) => ({ ...p, city: val }))}
                  placeholder="Sélectionner ou saisir une ville"
                  className="font-normal"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-partner-website">Site web</Label>
                <Input
                  id="edit-partner-website"
                  value={editForm.website}
                  onChange={(e) => setEditForm((p) => ({ ...p, website: e.target.value }))}
                  placeholder="https://..."
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-partner-desc">Description</Label>
              <Textarea
                id="edit-partner-desc"
                rows={4}
                value={editForm.description}
                onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Présentez votre organisation et vos opportunités..."
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Liens sociaux</Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setEditForm((p) => ({
                      ...p,
                      socialLinks: [...p.socialLinks, { label: "", url: "" }],
                    }))
                  }
                  className="h-7 text-xs gap-1"
                >
                  <Plus size={13} />
                  Ajouter un lien
                </Button>
              </div>
              {editForm.socialLinks.map((link, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input
                    placeholder="Ex. LinkedIn"
                    value={link.label}
                    onChange={(e) => {
                      const next = [...editForm.socialLinks];
                      next[idx] = { ...next[idx], label: e.target.value };
                      setEditForm((p) => ({ ...p, socialLinks: next }));
                    }}
                    className="w-1/3"
                  />
                  <Input
                    placeholder="https://..."
                    value={link.url}
                    onChange={(e) => {
                      const next = [...editForm.socialLinks];
                      next[idx] = { ...next[idx], url: e.target.value };
                      setEditForm((p) => ({ ...p, socialLinks: next }));
                    }}
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() =>
                      setEditForm((p) => ({
                        ...p,
                        socialLinks: p.socialLinks.filter((_, i) => i !== idx),
                      }))
                    }
                    className="text-destructive shrink-0"
                  >
                    <Trash size={15} />
                  </Button>
                </div>
              ))}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" disabled={savingEdit} className="gap-1.5">
                {savingEdit && <Spinner size={15} className="animate-spin" />}
                Enregistrer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default PartnerProfile;
