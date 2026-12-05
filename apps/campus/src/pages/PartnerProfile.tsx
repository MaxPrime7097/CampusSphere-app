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
  FileText,
  Globe,
  Info,
  MapPin,
  PencilSimple,
  Plus,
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
import { ProfilePostsTab } from "@/components/profile";
import type { Event as CampusEvent } from "@/types/events.types";
import { useAuth } from "@/contexts/AuthContext";
import { useAccountCapabilities } from "@/hooks/useAccountCapabilities";
import { useToast } from "@/hooks/use-toast";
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

type PartnerTab = "posts" | "events" | "spheres" | "about";

export function PartnerProfile() {
  const { slug, username } = useParams<{ slug?: string; username?: string }>();
  const targetSlug = slug || username || "";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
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

  if (partnerQuery.isLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-6 space-y-4">
        <Skeleton className="h-52 w-full rounded-2xl" />
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (partnerQuery.isError || !partner) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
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
    );
  }

  const orgTypeLabel =
    ORG_TYPE_LABELS[(partner.organizationType || "").toLowerCase()] ||
    partner.organizationType ||
    "Organisation";

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-4 py-5 space-y-5">
      <Helmet>
        <title>{partner.name} — Impact Partner | CampusSphere</title>
        <meta
          name="description"
          content={partner.description || `Découvrez ${partner.name} sur CampusSphere.`}
        />
      </Helmet>

      {/* Top back navigation */}
      <div className="flex items-center justify-between">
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

      {/* Main Profile Card */}
      <Card className="overflow-hidden border-border rounded-2xl shadow-sm bg-card">
        {/* Cover Image */}
        <div className="relative h-44 sm:h-60 w-full bg-gradient-to-br from-primary/25 via-amber-500/15 to-muted">
          {partner.coverPhoto && (
            <img
              src={partner.coverPhoto}
              alt={`Couverture ${partner.name}`}
              className="w-full h-full object-cover"
            />
          )}
          {isOwnPartner && (
            <button
              type="button"
              onClick={() => setUploadModal("cover")}
              className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/65 hover:bg-black/80 text-white text-xs font-medium backdrop-blur-sm transition-colors"
            >
              <Camera size={15} weight="duotone" />
              Changer la couverture
            </button>
          )}
        </div>

        <div className="px-5 sm:px-7 pb-6">
          {/* Avatar + Primary Action Row */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 sm:-mt-14 mb-4">
            <div className="relative w-fit">
              <Avatar className="h-24 w-24 sm:h-28 sm:w-28 border-4 border-card shadow-md bg-card">
                <AvatarImage src={partner.logo || partner.avatar || undefined} alt={partner.name} />
                <AvatarFallback className="bg-primary/10 text-primary font-bold text-2xl">
                  {partner.name.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              {isOwnPartner && (
                <button
                  type="button"
                  onClick={() => setUploadModal("logo")}
                  aria-label="Modifier le logo"
                  className="absolute bottom-1 right-1 h-8 w-8 rounded-full bg-primary text-primary-foreground shadow-md flex items-center justify-center hover:opacity-90 transition-opacity"
                >
                  <Camera size={15} weight="duotone" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isOwnPartner ? (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setEditOpen(true)}
                    className="rounded-xl gap-1.5"
                  >
                    <PencilSimple size={15} weight="duotone" />
                    Modifier la page
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => navigate("/events/create")}
                    className="rounded-xl gap-1.5"
                  >
                    <CalendarBlank size={15} weight="duotone" />
                    Créer un événement
                  </Button>
                </>
              ) : (
                <>
                  {canFollowPartners && (
                    <Button
                      size="sm"
                      variant={partner.isFollowing ? "secondary" : "default"}
                      disabled={followLoading}
                      onClick={handleToggleFollow}
                      className="rounded-xl gap-1.5 min-w-[110px]"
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
                    variant="outline"
                    disabled={messageLoading}
                    onClick={handleStartMessage}
                    className="rounded-xl gap-1.5"
                  >
                    {messageLoading ? (
                      <Spinner size={15} className="animate-spin" />
                    ) : (
                      <ChatCircleText size={15} weight="duotone" />
                    )}
                    Message
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* Title & Badges */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
                {partner.name}
              </h1>
              {partner.isVerified && (
                <Badge className="bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 gap-1">
                  <ShieldCheck size={14} weight="fill" />
                  Impact Partner Certifié
                </Badge>
              )}
              {isOwnPartner && !partner.isVerified && (
                <Badge variant="outline" className="text-amber-600 border-amber-500/40 bg-amber-500/10">
                  Certification en attente
                </Badge>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground/80">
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

            {partner.description && (
              <p className="text-sm sm:text-base text-muted-foreground pt-1 leading-relaxed">
                {partner.description}
              </p>
            )}
          </div>

          {/* Stats Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-border/70">
            <div className="rounded-xl bg-muted/40 px-3.5 py-2.5">
              <div className="text-lg font-bold text-foreground">{partner.followersCount}</div>
              <div className="text-xs text-muted-foreground">Abonnés</div>
            </div>
            <div className="rounded-xl bg-muted/40 px-3.5 py-2.5">
              <div className="text-lg font-bold text-foreground">{partner.postsCount ?? 0}</div>
              <div className="text-xs text-muted-foreground">Publications</div>
            </div>
            <div className="rounded-xl bg-muted/40 px-3.5 py-2.5">
              <div className="text-lg font-bold text-foreground">{partner.eventsCount ?? 0}</div>
              <div className="text-xs text-muted-foreground">Événements</div>
            </div>
            <div className="rounded-xl bg-muted/40 px-3.5 py-2.5">
              <div className="text-lg font-bold text-foreground">{partner.spheresCount ?? 0}</div>
              <div className="text-xs text-muted-foreground">Sphères</div>
            </div>
          </div>

          {/* Tabs Navigation */}
          <div className="flex items-center gap-1.5 mt-5 pt-4 border-t border-border/70 overflow-x-auto">
            {(
              [
                { id: "posts", label: "Publications", icon: FileText },
                { id: "events", label: "Événements", icon: CalendarBlank },
                { id: "spheres", label: "Sphères", icon: Stack },
                { id: "about", label: "À propos", icon: Info },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  }`}
                >
                  <Icon size={16} weight={active ? "fill" : "duotone"} />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Tab Content */}
      {activeTab === "posts" && (
        <ProfilePostsTab
          isOwnProfile={isOwnPartner}
          posts={postsQuery.data || []}
          isLoading={postsQuery.isLoading}
        />
      )}

      {activeTab === "events" && (
        <section className="space-y-4">
          {isOwnPartner && (
            <div className="flex justify-end">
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
        <section className="space-y-4">
          {isOwnPartner && (
            <div className="flex justify-end">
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
            <div className="grid sm:grid-cols-2 gap-4">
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
                  className="p-5 border-border rounded-2xl hover:border-primary/40 hover:shadow-sm transition-all cursor-pointer space-y-2.5"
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

      {activeTab === "about" && (
        <Card className="p-6 border-border rounded-2xl space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-foreground mb-2">Présentation</h2>
            <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
              {partner.description || "Aucune description renseignée pour le moment."}
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 pt-4 border-t border-border/60">
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                Type d'organisation
              </div>
              <div className="text-sm font-medium text-foreground mt-1">{orgTypeLabel}</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                Secteur d'activité
              </div>
              <div className="text-sm font-medium text-foreground mt-1">
                {partner.sector || "Non renseigné"}
              </div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                Ville / Campus
              </div>
              <div className="text-sm font-medium text-foreground mt-1">
                {partner.city || "Non renseigné"}
              </div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                Site web officiel
              </div>
              <div className="text-sm font-medium text-foreground mt-1">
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

          {partner.socialLinks && partner.socialLinks.length > 0 && (
            <div className="pt-4 border-t border-border/60 space-y-2.5">
              <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                Liens & réseaux officiels
              </div>
              <div className="flex flex-wrap gap-2">
                {partner.socialLinks.map((link, idx) => (
                  <a
                    key={`${link.label}-${idx}`}
                    href={link.url.startsWith("http") ? link.url : `https://${link.url}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-muted/40 hover:bg-muted text-sm text-foreground transition-colors"
                  >
                    <span>{link.label}</span>
                    <ArrowSquareOut size={13} className="text-muted-foreground" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}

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
