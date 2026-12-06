import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowClockwise as RefreshCw,
  ArrowUUpLeft as Reply,
  Bug,
  ChatCircleText,
  CheckCircle,
  Envelope as Mail,
  Lightbulb,
  MagnifyingGlass as Search,
  PushPin,
  Question,
  Quotes,
  Sparkle as Sparkles,
  Spinner as Loader2,
  Star,
  Trash as Trash2,
  Tray as Inbox,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  type AdminFeedbackSummary,
  type AppFeedbackItem,
  type AppReviewItem,
  deleteAdminFeedback,
  deleteAdminReview,
  deleteContactMessage,
  getAdminFeedbackSummary,
  getAdminFeedbacks,
  getAdminReviews,
  getContactMessages,
  markContactMessageAsRead,
  updateAdminFeedback,
  updateAdminReview,
} from "@/services/api";

interface ContactMessageItem {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  is_read: boolean;
  newsletter?: boolean;
  created_at: string;
}

function getErrorMessage(err: unknown, fallback = "Une erreur est survenue"): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

function extractList<T>(value: T[] | { data?: T[] } | null | undefined): T[] {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object" && Array.isArray(value.data)) return value.data;
  return [];
}

type MainTab = "feedbacks" | "reviews" | "contacts";
type ContactFilter = "all" | "unread" | "read";
type AppFilter = "all" | "campus" | "sphera";
type FeedbackStatusValue = "new" | "in_progress" | "resolved" | "archived";

const CATEGORY_META: Record<string, { label: string; className: string; icon: PhosphorIcon }> = {
  bug: { label: "Bug", className: "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20", icon: Bug },
  idea: { label: "Idée", className: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20", icon: Lightbulb },
  ux: { label: "UX", className: "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/20", icon: Sparkles },
  support: { label: "Question", className: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20", icon: Question },
  other: { label: "Autre", className: "bg-muted text-muted-foreground border-border", icon: ChatCircleText },
};

const STATUS_META: Record<FeedbackStatusValue, { label: string; className: string }> = {
  new: { label: "Nouveau", className: "bg-primary/15 text-primary border-primary/30" },
  in_progress: { label: "En cours", className: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30" },
  resolved: { label: "Résolu", className: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30" },
  archived: { label: "Archivé", className: "bg-muted text-muted-foreground border-border" },
};

export function AdminContactMessagesPage() {
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<MainTab>("feedbacks");
  const [loading, setLoading] = useState(true);

  // Data sets
  const [summary, setSummary] = useState<AdminFeedbackSummary | null>(null);
  const [feedbacks, setFeedbacks] = useState<AppFeedbackItem[]>([]);
  const [reviews, setReviews] = useState<AppReviewItem[]>([]);
  const [messages, setMessages] = useState<ContactMessageItem[]>([]);

  // Shared search + per-tab filters
  const [search, setSearch] = useState("");
  const [appFilter, setAppFilter] = useState<AppFilter>("all");
  const [feedbackCategoryFilter, setFeedbackCategoryFilter] = useState<string>("all");
  const [feedbackStatusFilter, setFeedbackStatusFilter] = useState<string>("all");
  const [reviewRatingFilter, setReviewRatingFilter] = useState<string>("all");
  const [testimonialOnly, setTestimonialOnly] = useState(false);
  const [contactFilter, setContactFilter] = useState<ContactFilter>("all");

  // Detail dialogs
  const [selectedFeedback, setSelectedFeedback] = useState<AppFeedbackItem | null>(null);
  const [draftStatus, setDraftStatus] = useState<FeedbackStatusValue>("new");
  const [draftAdminNote, setDraftAdminNote] = useState("");
  const [savingFeedback, setSavingFeedback] = useState(false);

  const [selectedMessage, setSelectedMessage] = useState<ContactMessageItem | null>(null);
  const [isContactDialogOpen, setIsContactDialogOpen] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [summaryRes, fbRes, revRes, contactRes] = await Promise.allSettled([
        getAdminFeedbackSummary(),
        getAdminFeedbacks({ page_size: 100 }),
        getAdminReviews({ page_size: 100 }),
        getContactMessages(),
      ]);

      if (summaryRes.status === "fulfilled") setSummary(summaryRes.value);
      if (fbRes.status === "fulfilled") {
        setFeedbacks(extractList<AppFeedbackItem>(fbRes.value));
      }
      if (revRes.status === "fulfilled") {
        setReviews(extractList<AppReviewItem>(revRes.value));
      }
      if (contactRes.status === "fulfilled") {
        setMessages(extractList<ContactMessageItem>(contactRes.value as ContactMessageItem[] | { data?: ContactMessageItem[] }));
      }
    } catch (e: unknown) {
      toast({
        title: "Erreur",
        description: getErrorMessage(e, "Impossible de charger les données support & feedbacks"),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // ── Feedback actions ──────────────────────────────────────────────────────

  const openFeedbackDetail = (item: AppFeedbackItem) => {
    setSelectedFeedback(item);
    setDraftStatus((item.status || "new") as FeedbackStatusValue);
    setDraftAdminNote(item.admin_note || "");
  };

  const handleSaveFeedback = async () => {
    if (!selectedFeedback || savingFeedback) return;
    setSavingFeedback(true);
    try {
      const updated = await updateAdminFeedback(selectedFeedback.id, {
        status: draftStatus,
        admin_note: draftAdminNote,
      });
      if (updated) {
        setFeedbacks((prev) => prev.map((f) => (f.id === selectedFeedback.id ? updated : f)));
        setSelectedFeedback(updated);
      }
      toast({ title: "Feedback mis à jour" });
      void getAdminFeedbackSummary().then(setSummary).catch(() => {});
    } catch (e: unknown) {
      toast({ title: "Erreur", description: getErrorMessage(e), variant: "destructive" });
    } finally {
      setSavingFeedback(false);
    }
  };

  const handleDeleteFeedback = async (id: number) => {
    if (!confirm("Voulez-vous vraiment supprimer ce feedback ?")) return;
    try {
      await deleteAdminFeedback(id);
      setFeedbacks((prev) => prev.filter((f) => f.id !== id));
      if (selectedFeedback?.id === id) setSelectedFeedback(null);
      toast({ title: "Feedback supprimé" });
      void getAdminFeedbackSummary().then(setSummary).catch(() => {});
    } catch (e: unknown) {
      toast({ title: "Erreur", description: getErrorMessage(e), variant: "destructive" });
    }
  };

  // ── Review actions ────────────────────────────────────────────────────────

  const handleToggleFeaturedReview = async (review: AppReviewItem) => {
    try {
      const updated = await updateAdminReview(review.id, {
        is_featured: !review.is_featured,
        is_read: true,
      });
      if (updated) {
        setReviews((prev) => prev.map((r) => (r.id === review.id ? updated : r)));
        toast({ title: updated.is_featured ? "Témoignage épinglé" : "Témoignage désépinglé" });
      }
      void getAdminFeedbackSummary().then(setSummary).catch(() => {});
    } catch (e: unknown) {
      toast({ title: "Erreur", description: getErrorMessage(e), variant: "destructive" });
    }
  };

  const handleMarkReviewRead = async (review: AppReviewItem) => {
    if (review.is_read) return;
    try {
      const updated = await updateAdminReview(review.id, { is_read: true });
      if (updated) {
        setReviews((prev) => prev.map((r) => (r.id === review.id ? updated : r)));
      }
      void getAdminFeedbackSummary().then(setSummary).catch(() => {});
    } catch (e: unknown) {
      toast({ title: "Erreur", description: getErrorMessage(e), variant: "destructive" });
    }
  };

  const handleDeleteReview = async (id: number) => {
    if (!confirm("Voulez-vous vraiment supprimer cet avis ?")) return;
    try {
      await deleteAdminReview(id);
      setReviews((prev) => prev.filter((r) => r.id !== id));
      toast({ title: "Avis supprimé" });
      void getAdminFeedbackSummary().then(setSummary).catch(() => {});
    } catch (e: unknown) {
      toast({ title: "Erreur", description: getErrorMessage(e), variant: "destructive" });
    }
  };

  // ── Contact message actions ───────────────────────────────────────────────

  const handleReadContact = async (id: number) => {
    try {
      await markContactMessageAsRead(id);
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, is_read: true } : m)));
    } catch (e: unknown) {
      toast({ title: "Erreur", description: getErrorMessage(e), variant: "destructive" });
    }
  };

  const handleDeleteContact = async (id: number) => {
    if (!confirm("Voulez-vous vraiment supprimer ce message ?")) return;
    try {
      await deleteContactMessage(id);
      setMessages((prev) => prev.filter((m) => m.id !== id));
      toast({ title: "Message supprimé" });
      if (selectedMessage?.id === id) setIsContactDialogOpen(false);
    } catch (e: unknown) {
      toast({ title: "Erreur", description: getErrorMessage(e), variant: "destructive" });
    }
  };

  const openContactMessage = (msg: ContactMessageItem) => {
    setSelectedMessage(msg);
    setIsContactDialogOpen(true);
    if (!msg.is_read) {
      void handleReadContact(msg.id);
    }
  };

  // ── Filtered lists ────────────────────────────────────────────────────────

  const filteredFeedbacks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return feedbacks.filter((f) => {
      if (appFilter !== "all" && f.app !== appFilter) return false;
      if (feedbackCategoryFilter !== "all" && f.category !== feedbackCategoryFilter) return false;
      if (feedbackStatusFilter !== "all" && f.status !== feedbackStatusFilter) return false;
      if (!q) return true;
      return [f.name, f.email, f.subject, f.message, f.page_url]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [feedbacks, appFilter, feedbackCategoryFilter, feedbackStatusFilter, search]);

  const filteredReviews = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reviews.filter((r) => {
      if (appFilter !== "all" && r.app !== appFilter) return false;
      if (reviewRatingFilter !== "all" && String(r.rating) !== reviewRatingFilter) return false;
      if (testimonialOnly && !(r.allow_public_testimonial && r.comment?.trim())) return false;
      if (!q) return true;
      return [r.comment, r.user?.name, r.user?.username, r.user?.email, r.user?.university]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [reviews, appFilter, reviewRatingFilter, testimonialOnly, search]);

  const filteredMessages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return messages.filter((m) => {
      const matchSearch =
        !q || [m.name, m.email, m.subject, m.message].join(" ").toLowerCase().includes(q);
      if (!matchSearch) return false;
      if (contactFilter === "unread") return !m.is_read;
      if (contactFilter === "read") return m.is_read;
      return true;
    });
  }, [messages, search, contactFilter]);

  const unreadContactCount = messages.filter((m) => !m.is_read).length;
  const newFeedbackCount = feedbacks.filter((f) => f.status === "new").length;
  const unreadReviewCount = reviews.filter((r) => !r.is_read).length;

  const totalReviewsForBars = Math.max(1, Number(summary?.total_reviews || reviews.length || 0));
  const ratingDist: Record<number, number> = summary?.rating_distribution || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  return (
    <div className="space-y-5">
      {/* ─── KPI Summary Row ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* KPI 1: Average Rating + Star Distribution */}
        <Card className="shadow-sm">
          <CardContent className="p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Note moyenne
                </p>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span className="text-2xl font-bold text-foreground">
                    {summary?.average_rating ? Number(summary.average_rating).toFixed(1) : "—"}
                  </span>
                  <span className="text-xs text-muted-foreground">/ 5</span>
                  <Star className="h-4 w-4 text-amber-400 ml-0.5" weight="fill" />
                </div>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Campus {summary?.campus_average_rating ? `${Number(summary.campus_average_rating).toFixed(1)}★` : "—"} ({summary?.campus_review_count ?? 0}) · Sphera {summary?.sphera_average_rating ? `${Number(summary.sphera_average_rating).toFixed(1)}★` : "—"} ({summary?.sphera_review_count ?? 0})
                </p>
              </div>
              <div className="space-y-0.5 w-20 shrink-0">
                {[5, 4, 3, 2, 1].map((star) => {
                  const count = Number(ratingDist[star] || 0);
                  const pct = Math.round((count / totalReviewsForBars) * 100);
                  return (
                    <div key={star} className="flex items-center gap-1 text-[9px] text-muted-foreground">
                      <span className="w-2.5 text-right">{star}</span>
                      <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                        <div className="h-full bg-amber-400 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* KPI 2: Feedbacks & Bugs */}
        <Card className="shadow-sm">
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Feedbacks & Bugs
              </p>
              <p className="text-2xl font-bold text-foreground mt-1">
                {summary?.total_feedbacks ?? feedbacks.length}
              </p>
              <p className="text-[11px] text-primary font-medium mt-0.5">
                {summary?.new_feedbacks ?? newFeedbackCount} nouveau(x) à traiter
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <ChatCircleText className="h-5 w-5" weight="duotone" />
            </div>
          </CardContent>
        </Card>

        {/* KPI 3: Public Testimonials */}
        <Card className="shadow-sm">
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Témoignages publiables
              </p>
              <p className="text-2xl font-bold text-foreground mt-1">
                {summary?.public_testimonials ?? 0}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {summary?.featured_reviews ?? 0} épinglé(s) · {summary?.unread_reviews ?? unreadReviewCount} non lu(s)
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
              <Quotes className="h-5 w-5" weight="duotone" />
            </div>
          </CardContent>
        </Card>

        {/* KPI 4: Public Contacts */}
        <Card className="shadow-sm">
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Contacts publics
              </p>
              <p className="text-2xl font-bold text-foreground mt-1">{messages.length}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {unreadContactCount} non lu(s)
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-muted text-muted-foreground flex items-center justify-center shrink-0">
              <Mail className="h-5 w-5" weight="duotone" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ─── Main Unified Card ─── */}
      <Card className="shadow-sm">
        <CardHeader className="pb-3 space-y-3">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2 font-automata">
                <Mail className="h-4 w-4 text-primary" />
                Centre Support, Feedbacks & Avis
              </CardTitle>
              <CardDescription className="text-xs">
                Retours in-app CampusSphere & Sphera, notations utilisateurs et messages du formulaire public
              </CardDescription>
            </div>

            <Button
              size="sm"
              variant="outline"
              onClick={loadAll}
              disabled={loading}
              className="h-8 gap-1.5 text-xs rounded-xl self-start md:self-auto"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Actualiser
            </Button>
          </div>

          {/* Main 3 Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-muted/60 p-1">
            {[
              {
                key: "feedbacks" as const,
                label: "Feedbacks & Bugs",
                badge: newFeedbackCount,
              },
              {
                key: "reviews" as const,
                label: "Notes & Témoignages",
                badge: unreadReviewCount,
              },
              {
                key: "contacts" as const,
                label: "Contacts publics",
                badge: unreadContactCount,
              },
            ].map((tab) => (
              <Button
                key={tab.key}
                size="sm"
                variant={activeTab === tab.key ? "primary" : "ghost"}
                onClick={() => setActiveTab(tab.key)}
                className="h-8 px-3 text-xs rounded-lg font-semibold gap-1.5"
              >
                <span>{tab.label}</span>
                {tab.badge > 0 && (
                  <span
                    className={`px-1.5 py-0 rounded-full text-[10px] font-bold ${
                      activeTab === tab.key
                        ? "bg-white/20 text-primary-foreground"
                        : "bg-primary/15 text-primary"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </Button>
            ))}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Shared Search + Contextual Filters */}
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Rechercher par nom, email, texte..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-9 text-xs rounded-xl"
              />
            </div>

            {activeTab === "feedbacks" && (
              <div className="flex flex-wrap items-center gap-1.5">
                {(["all", "campus", "sphera"] as const).map((a) => (
                  <Button
                    key={a}
                    size="sm"
                    variant={appFilter === a ? "primary" : "outline"}
                    className="h-7 px-2.5 text-xs rounded-lg"
                    onClick={() => setAppFilter(a)}
                  >
                    {a === "all" ? "Toutes apps" : a === "campus" ? "Campus" : "Sphera"}
                  </Button>
                ))}
                <select
                  value={feedbackCategoryFilter}
                  onChange={(e) => setFeedbackCategoryFilter(e.target.value)}
                  className="h-7 px-2 rounded-lg border border-border bg-background text-xs text-foreground"
                >
                  <option value="all">Toutes catégories</option>
                  <option value="bug">Bug</option>
                  <option value="idea">Idée</option>
                  <option value="ux">UX</option>
                  <option value="support">Question</option>
                  <option value="other">Autre</option>
                </select>
                <select
                  value={feedbackStatusFilter}
                  onChange={(e) => setFeedbackStatusFilter(e.target.value)}
                  className="h-7 px-2 rounded-lg border border-border bg-background text-xs text-foreground"
                >
                  <option value="all">Tous statuts</option>
                  <option value="new">Nouveau</option>
                  <option value="in_progress">En cours</option>
                  <option value="resolved">Résolu</option>
                  <option value="archived">Archivé</option>
                </select>
              </div>
            )}

            {activeTab === "reviews" && (
              <div className="flex flex-wrap items-center gap-1.5">
                {(["all", "campus", "sphera"] as const).map((a) => (
                  <Button
                    key={a}
                    size="sm"
                    variant={appFilter === a ? "primary" : "outline"}
                    className="h-7 px-2.5 text-xs rounded-lg"
                    onClick={() => setAppFilter(a)}
                  >
                    {a === "all" ? "Toutes apps" : a === "campus" ? "Campus" : "Sphera"}
                  </Button>
                ))}
                <select
                  value={reviewRatingFilter}
                  onChange={(e) => setReviewRatingFilter(e.target.value)}
                  className="h-7 px-2 rounded-lg border border-border bg-background text-xs text-foreground"
                >
                  <option value="all">Toutes notes</option>
                  <option value="5">5 ★</option>
                  <option value="4">4 ★</option>
                  <option value="3">3 ★</option>
                  <option value="2">2 ★</option>
                  <option value="1">1 ★</option>
                </select>
                <Button
                  size="sm"
                  variant={testimonialOnly ? "primary" : "outline"}
                  className="h-7 px-2.5 text-xs rounded-lg gap-1"
                  onClick={() => setTestimonialOnly((v) => !v)}
                >
                  <Quotes className="h-3.5 w-3.5" />
                  Témoignages autorisés
                </Button>
              </div>
            )}

            {activeTab === "contacts" && (
              <div className="flex items-center gap-1.5 rounded-xl bg-muted/60 p-1">
                {[
                  { key: "all", label: "Tous" },
                  { key: "unread", label: `Non lus (${unreadContactCount})` },
                  { key: "read", label: "Lus" },
                ].map((tab) => (
                  <Button
                    key={tab.key}
                    size="sm"
                    variant={contactFilter === tab.key ? "primary" : "ghost"}
                    className="h-7 px-2.5 text-xs rounded-lg font-medium"
                    onClick={() => setContactFilter(tab.key as ContactFilter)}
                  >
                    {tab.label}
                  </Button>
                ))}
              </div>
            )}
          </div>

          {/* ─── TAB CONTENT ─── */}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 gap-2 text-muted-foreground">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
              <p className="text-xs font-medium">Chargement...</p>
            </div>
          ) : activeTab === "feedbacks" ? (
            filteredFeedbacks.length === 0 ? (
              <div className="py-16 text-center border border-dashed rounded-2xl">
                <Inbox className="h-10 w-10 text-muted-foreground/40 mx-auto mb-2" />
                <p className="text-sm font-bold text-foreground font-automata">Aucun feedback</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Aucun retour utilisateur pour les filtres sélectionnés
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredFeedbacks.map((item) => {
                  const cat = CATEGORY_META[item.category] || CATEGORY_META.other;
                  const st = STATUS_META[(item.status || "new") as FeedbackStatusValue] || STATUS_META.new;
                  const CatIcon = cat.icon;
                  return (
                    <div
                      key={item.id}
                      onClick={() => openFeedbackDetail(item)}
                      className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                        item.status === "new"
                          ? "border-primary/40 bg-primary/[0.03] shadow-sm"
                          : "border-border bg-card hover:border-primary/30 hover:bg-muted/20"
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className={`p-2 rounded-xl border shrink-0 mt-0.5 ${cat.className}`}>
                          <CatIcon className="h-4 w-4" weight="duotone" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-foreground truncate">
                              {item.name || item.user?.name || "Anonyme"}
                            </span>
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                              {item.app === "sphera" ? "Sphera" : "Campus"}
                            </Badge>
                            <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${cat.className}`}>
                              {cat.label}
                            </Badge>
                            <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${st.className}`}>
                              {st.label}
                            </Badge>
                          </div>
                          {item.subject && (
                            <p className="text-xs font-semibold text-foreground/90 truncate">
                              {item.subject}
                            </p>
                          )}
                          <p className="text-[11px] text-muted-foreground line-clamp-2">
                            {item.message}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 text-muted-foreground">
                        <span className="text-[11px] hidden sm:inline">
                          {item.created_at
                            ? new Date(item.created_at).toLocaleDateString("fr-FR", {
                                day: "2-digit",
                                month: "short",
                              })
                            : ""}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 w-7 p-0 text-destructive hover:bg-destructive/10 rounded-lg"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteFeedback(item.id);
                          }}
                          title="Supprimer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : activeTab === "reviews" ? (
            filteredReviews.length === 0 ? (
              <div className="py-16 text-center border border-dashed rounded-2xl">
                <Star className="h-10 w-10 text-muted-foreground/40 mx-auto mb-2" />
                <p className="text-sm font-bold text-foreground font-automata">Aucun avis</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Aucune notation reçue pour les filtres sélectionnés
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredReviews.map((review) => (
                  <div
                    key={review.id}
                    onClick={() => void handleMarkReviewRead(review)}
                    className={`p-4 rounded-xl border transition-all space-y-2.5 ${
                      !review.is_read
                        ? "border-primary/40 bg-primary/[0.03]"
                        : "border-border bg-card"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar className="h-9 w-9 border border-border shrink-0">
                          <AvatarImage src={review.user?.avatar || undefined} />
                          <AvatarFallback className="text-xs font-bold">
                            {(review.user?.name || review.user?.username || "U")[0].toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-foreground truncate">
                              {review.user?.name || review.user?.username || "Utilisateur"}
                            </span>
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                              {review.app === "sphera" ? "Sphera" : "Campus"}
                            </Badge>
                            {review.allow_public_testimonial && (
                              <Badge
                                variant="outline"
                                className="text-[10px] px-1.5 py-0 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                              >
                                Témoignage autorisé
                              </Badge>
                            )}
                            {review.is_featured && (
                              <Badge
                                variant="outline"
                                className="text-[10px] px-1.5 py-0 bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30"
                              >
                                Épinglé
                              </Badge>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {[review.user?.university, review.user?.faculty].filter(Boolean).join(" · ") ||
                              review.user?.email}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="flex items-center gap-0.5 mr-1">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`h-3.5 w-3.5 ${
                                n <= review.rating ? "text-amber-400" : "text-muted-foreground/25"
                              }`}
                              weight={n <= review.rating ? "fill" : "regular"}
                            />
                          ))}
                        </div>
                        <Button
                          size="sm"
                          variant={review.is_featured ? "primary" : "ghost"}
                          className="h-7 px-2 text-[11px] rounded-lg gap-1"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleToggleFeaturedReview(review);
                          }}
                          title={review.is_featured ? "Retirer des épinglés" : "Épingler ce témoignage"}
                        >
                          <PushPin className="h-3.5 w-3.5" weight={review.is_featured ? "fill" : "regular"} />
                          <span className="hidden sm:inline">
                            {review.is_featured ? "Épinglé" : "Épingler"}
                          </span>
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 w-7 p-0 text-destructive hover:bg-destructive/10 rounded-lg"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteReview(review.id);
                          }}
                          title="Supprimer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    {review.comment ? (
                      <p className="text-xs text-foreground/90 leading-relaxed whitespace-pre-wrap pl-11">
                        « {review.comment} »
                      </p>
                    ) : (
                      <p className="text-[11px] text-muted-foreground italic pl-11">
                        Note sans commentaire
                      </p>
                    )}

                    <div className="flex items-center justify-between text-[10px] text-muted-foreground pl-11">
                      <span>
                        {review.updated_at
                          ? new Date(review.updated_at).toLocaleString("fr-FR")
                          : ""}
                      </span>
                      {!review.is_read && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleMarkReviewRead(review);
                          }}
                          className="text-primary hover:underline font-medium"
                        >
                          Marquer comme lu
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : filteredMessages.length === 0 ? (
            <div className="py-16 text-center border border-dashed rounded-2xl">
              <Inbox className="h-10 w-10 text-muted-foreground/40 mx-auto mb-2" />
              <p className="text-sm font-bold text-foreground font-automata">Aucun message</p>
              <p className="text-xs text-muted-foreground mt-1">
                Votre boîte de réception est vide pour les filtres sélectionnés
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredMessages.map((msg) => (
                <div
                  key={msg.id}
                  onClick={() => openContactMessage(msg)}
                  className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                    !msg.is_read
                      ? "border-primary/40 bg-primary/[0.03] shadow-sm font-medium"
                      : "border-border bg-card hover:border-primary/30 hover:bg-muted/20"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          !msg.is_read ? "bg-primary" : "bg-transparent"
                        }`}
                      />
                      <div className="p-2 rounded-xl bg-muted text-muted-foreground">
                        <Mail className="h-4 w-4" />
                      </div>
                    </div>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-foreground truncate">{msg.name}</span>
                        <span className="text-[11px] text-muted-foreground truncate">
                          &lt;{msg.email}&gt;
                        </span>
                        {msg.newsletter && (
                          <Badge
                            variant="outline"
                            className="text-[9px] px-1 py-0 border-primary/30 text-primary"
                          >
                            Newsletter
                          </Badge>
                        )}
                      </div>

                      <p className="text-xs font-semibold text-foreground/90 truncate">{msg.subject}</p>
                      <p className="text-[11px] text-muted-foreground truncate">{msg.message}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 flex-shrink-0 text-muted-foreground">
                    <span className="text-[11px]">
                      {msg.created_at
                        ? new Date(msg.created_at).toLocaleDateString("fr-FR", {
                            day: "2-digit",
                            month: "short",
                          })
                        : ""}
                    </span>

                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 p-0 text-destructive hover:bg-destructive/10 rounded-lg"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDeleteContact(msg.id);
                      }}
                      title="Supprimer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ─── Modale Détail Feedback / Bug ─── */}
      <Dialog open={Boolean(selectedFeedback)} onOpenChange={(o) => !o && setSelectedFeedback(null)}>
        <DialogContent className="sm:max-w-[600px] p-6 rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2 font-automata">
              <ChatCircleText className="h-4 w-4 text-primary" />
              Détail du Feedback
            </DialogTitle>
            <DialogDescription className="text-xs">
              Retour reçu depuis le Centre d'Aide ({selectedFeedback?.app === "sphera" ? "Sphera" : "CampusSphere"})
            </DialogDescription>
          </DialogHeader>

          {selectedFeedback && (
            <div className="space-y-4 pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-muted/40 border text-xs">
                <div>
                  <span className="text-muted-foreground">Expéditeur :</span>
                  <p className="font-bold text-foreground mt-0.5">
                    {selectedFeedback.name || selectedFeedback.user?.name || "Anonyme"}
                  </p>
                  {selectedFeedback.email && (
                    <a
                      href={`mailto:${selectedFeedback.email}`}
                      className="text-primary hover:underline text-[11px] truncate block"
                    >
                      {selectedFeedback.email}
                    </a>
                  )}
                </div>
                <div>
                  <span className="text-muted-foreground">Reçu le :</span>
                  <p className="font-medium text-foreground mt-0.5">
                    {new Date(selectedFeedback.created_at).toLocaleString("fr-FR")}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    App : {selectedFeedback.app === "sphera" ? "Sphera" : "CampusSphere"}{" "}
                    {selectedFeedback.app_version ? `v${selectedFeedback.app_version}` : ""}
                  </p>
                </div>
              </div>

              {selectedFeedback.subject && (
                <div className="space-y-1">
                  <span className="text-xs font-semibold text-foreground">Sujet :</span>
                  <p className="font-bold text-sm text-foreground">{selectedFeedback.subject}</p>
                </div>
              )}

              <div className="space-y-1">
                <span className="text-xs font-semibold text-foreground">Message :</span>
                <div className="p-3.5 rounded-xl border bg-card text-xs leading-relaxed whitespace-pre-wrap max-h-[200px] overflow-y-auto">
                  {selectedFeedback.message}
                </div>
              </div>

              {(selectedFeedback.page_url || selectedFeedback.user_agent) && (
                <div className="p-3 rounded-xl border border-dashed bg-muted/20 text-[11px] text-muted-foreground space-y-1">
                  {selectedFeedback.page_url && (
                    <p className="truncate">
                      <strong className="text-foreground">Page :</strong> {selectedFeedback.page_url}
                    </p>
                  )}
                  {selectedFeedback.user_agent && (
                    <p className="line-clamp-2">
                      <strong className="text-foreground">Appareil :</strong> {selectedFeedback.user_agent}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground block">Statut</label>
                  <select
                    value={draftStatus}
                    onChange={(e) => setDraftStatus(e.target.value as FeedbackStatusValue)}
                    className="w-full h-9 px-3 rounded-xl border border-border bg-background text-xs text-foreground"
                  >
                    <option value="new">Nouveau</option>
                    <option value="in_progress">En cours</option>
                    <option value="resolved">Résolu</option>
                    <option value="archived">Archivé</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground block">
                    Note interne admin
                  </label>
                  <Textarea
                    rows={2}
                    value={draftAdminNote}
                    onChange={(e) => setDraftAdminNote(e.target.value)}
                    placeholder="Suivi interne..."
                    className="text-xs rounded-xl"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={handleSaveFeedback}
                  disabled={savingFeedback}
                  className="rounded-xl text-xs h-9 gap-1.5"
                >
                  <CheckCircle className="h-3.5 w-3.5" />
                  {savingFeedback ? "Enregistrement..." : "Enregistrer"}
                </Button>
                {selectedFeedback.email && (
                  <Button asChild size="sm" variant="outline" className="rounded-xl text-xs h-9 gap-1.5">
                    <a
                      href={`mailto:${selectedFeedback.email}?subject=${encodeURIComponent(
                        `Re: ${selectedFeedback.subject || "Votre retour CampusSphere"}`,
                      )}`}
                    >
                      <Reply className="h-3.5 w-3.5" />
                      Répondre par email
                    </a>
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="destructive"
                  className="rounded-xl text-xs h-9 gap-1.5 ml-auto"
                  onClick={() => handleDeleteFeedback(selectedFeedback.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Supprimer
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ─── Modale Lecture Contact Public ─── */}
      <Dialog open={isContactDialogOpen} onOpenChange={setIsContactDialogOpen}>
        <DialogContent className="sm:max-w-[600px] p-6 rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2 font-automata">
              <Mail className="h-4 w-4 text-primary" />
              Message de Contact
            </DialogTitle>
            <DialogDescription className="text-xs">
              Détails de la demande reçue depuis le formulaire public
            </DialogDescription>
          </DialogHeader>

          {selectedMessage && (
            <div className="space-y-4 pt-2">
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-muted/40 border text-xs">
                <div>
                  <span className="text-muted-foreground">Expéditeur :</span>
                  <p className="font-bold text-foreground mt-0.5">{selectedMessage.name}</p>
                  <a
                    href={`mailto:${selectedMessage.email}`}
                    className="text-primary hover:underline text-[11px] truncate block"
                  >
                    {selectedMessage.email}
                  </a>
                </div>
                <div>
                  <span className="text-muted-foreground">Reçu le :</span>
                  <p className="font-medium text-foreground mt-0.5">
                    {new Date(selectedMessage.created_at).toLocaleString("fr-FR")}
                  </p>
                  {selectedMessage.newsletter && (
                    <Badge variant="secondary" className="mt-1 text-[10px]">
                      Abonné Newsletter
                    </Badge>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-foreground">Objet :</span>
                <p className="font-bold text-sm text-foreground">{selectedMessage.subject}</p>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-foreground">Contenu du message :</span>
                <div className="p-4 rounded-xl border bg-card text-xs leading-relaxed whitespace-pre-wrap min-h-[120px] max-h-[250px] overflow-y-auto">
                  {selectedMessage.message}
                </div>
              </div>

              <div className="flex gap-2 pt-2 border-t">
                <Button asChild variant="primary" className="flex-1 rounded-xl text-xs h-9 gap-1.5">
                  <a
                    href={`mailto:${selectedMessage.email}?subject=${encodeURIComponent(
                      `Re: ${selectedMessage.subject}`,
                    )}`}
                  >
                    <Reply className="h-3.5 w-3.5" />
                    Répondre par email
                  </a>
                </Button>
                <Button
                  variant="destructive"
                  className="rounded-xl text-xs h-9 gap-1.5"
                  onClick={() => handleDeleteContact(selectedMessage.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Supprimer
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
