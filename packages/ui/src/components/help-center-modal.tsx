import * as React from "react";
import {
  ArrowSquareOut,
  Bug,
  CaretDown,
  ChatCircleText,
  Check,
  CheckCircle,
  Copy,
  Envelope,
  FacebookLogo,
  InstagramLogo,
  Lifebuoy,
  Lightbulb,
  LinkedinLogo,
  PaperPlaneTilt,
  Question,
  Sparkle,
  Spinner,
  Star,
  TiktokLogo,
  WhatsappLogo,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import { cn } from "../cn";
import { Badge } from "./badge";
import { Button } from "./button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./dialog";

export type HelpCenterBrand = "campus" | "sphera";
export type HelpCenterTab = "help" | "feedback" | "review";
export type FeedbackCategoryValue = "bug" | "idea" | "ux" | "support" | "other";

export interface HelpCenterReviewData {
  rating: number;
  comment: string;
  allow_public_testimonial: boolean;
  updated_at?: string;
}

export interface HelpCenterFeedbackPayload {
  app: HelpCenterBrand;
  category: FeedbackCategoryValue;
  subject: string;
  message: string;
  name?: string;
  email?: string;
  page_url: string;
  app_version: string;
  user_agent: string;
}

export interface HelpCenterReviewPayload {
  app: HelpCenterBrand;
  rating: number;
  comment: string;
  allow_public_testimonial: boolean;
}

export interface HelpCenterModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  brand: HelpCenterBrand;
  initialTab?: HelpCenterTab;
  language?: string;
  isAuthenticated?: boolean;
  user?: {
    name?: string | null;
    email?: string | null;
    username?: string | null;
  } | null;
  appVersion?: string;
  onSubmitFeedback: (payload: HelpCenterFeedbackPayload) => Promise<void>;
  onLoadMyReview?: (app: HelpCenterBrand) => Promise<HelpCenterReviewData | null>;
  onSubmitReview?: (payload: HelpCenterReviewPayload) => Promise<HelpCenterReviewData | void>;
  onRequireLogin?: () => void;
}

const SUPPORT_EMAIL = "contact@campussphere.app";
const SUPPORT_WHATSAPP_URL = "https://wa.me/237699404759";
const SUPPORT_WHATSAPP_DISPLAY = "+237 699 40 47 59";
const FAQ_URL = "https://campussphere.app/cs/faq";
const CONTACT_URL = "https://campussphere.app/cs/contact";

const SOCIAL_LINKS = [
  {
    name: "Chaîne WhatsApp",
    nameEn: "WhatsApp Channel",
    href: "https://whatsapp.com/channel/0029Vb9I6hzDp2QIHVJYpM44",
    icon: WhatsappLogo,
  },
  {
    name: "Instagram",
    nameEn: "Instagram",
    href: "https://www.instagram.com/campussphere",
    icon: InstagramLogo,
  },
  {
    name: "LinkedIn",
    nameEn: "LinkedIn",
    href: "https://www.linkedin.com/company/campussphere",
    icon: LinkedinLogo,
  },
  {
    name: "Facebook",
    nameEn: "Facebook",
    href: "https://web.facebook.com/campussphereofficial",
    icon: FacebookLogo,
  },
  {
    name: "TikTok",
    nameEn: "TikTok",
    href: "https://www.tiktok.com/@campussphere.app",
    icon: TiktokLogo,
  },
] as const;

interface QuickFaqItem {
  q: string;
  a: string;
}

function getQuickFaqs(brand: HelpCenterBrand, isEn: boolean): QuickFaqItem[] {
  if (brand === "sphera") {
    return isEn
      ? [
          {
            q: "How do weekly AI generations work?",
            a: "During the open beta, you get 10 free weekly generations (study sheets, exam corrections, quizzes, flashcards, audio, mindmaps) plus unlimited AI tutor chat.",
          },
          {
            q: "Which course file formats are supported?",
            a: "You can upload PDF, DOCX, PPTX, TXT, Markdown or clear photos of handwritten/printed notes.",
          },
          {
            q: "How do I host or join a Sphera Live quiz?",
            a: "Open Sphera Live from the sidebar, create a room from any study session and share the room code so classmates can join in real time.",
          },
        ]
      : [
          {
            q: "Comment fonctionnent les générations IA hebdomadaires ?",
            a: "Pendant la bêta ouverte, tu bénéficies de 10 générations gratuites par semaine (fiches, corrigés d'annales, quiz, flashcards, audio, schémas) et d'un tuteur IA illimité.",
          },
          {
            q: "Quels formats de fichiers puis-je importer ?",
            a: "Tu peux importer des fichiers PDF, DOCX, PPTX, TXT, Markdown ou des photos nettes de tes polycopiés et notes de cours.",
          },
          {
            q: "Comment lancer ou rejoindre un quiz Sphera Live ?",
            a: "Ouvre Sphera Live dans la barre latérale, crée une salle depuis une session de cours et partage le code à tes camarades pour jouer en direct.",
          },
        ];
  }

  return isEn
    ? [
        {
          q: "How do I verify my student card?",
          a: "Go to your Profile or Settings and submit a clear photo of your student card. Manual verification is usually completed within 24 hours.",
        },
        {
          q: "How is the Impact Score calculated?",
          a: "You earn +5 points for each shared resource and +1 to +5 points whenever other students rate your posts or resources as helpful.",
        },
        {
          q: "How can I organize and download courses?",
          a: "Save any resource into your personal folders and download single files or an entire folder as a ZIP archive.",
        },
      ]
    : [
        {
          q: "Comment certifier ma carte d'étudiant ?",
          a: "Depuis ton profil ou la bannière d'accueil, envoie une photo lisible de ta carte étudiante. La validation manuelle prend généralement moins de 24h.",
        },
        {
          q: "Comment fonctionne l'Impact Score ?",
          a: "Tu gagnes +5 points pour chaque ressource partagée et +1 à +5 points lorsque d'autres étudiants notent tes publications ou ressources utiles.",
        },
        {
          q: "Comment organiser et télécharger des cours ?",
          a: "Ajoute n'importe quelle ressource à tes dossiers personnels puis télécharge un fichier seul ou tout un dossier complet en ZIP.",
        },
      ];
}

const CATEGORY_OPTIONS: Array<{
  value: FeedbackCategoryValue;
  labelFr: string;
  labelEn: string;
  icon: PhosphorIcon;
}> = [
  { value: "bug", labelFr: "Bug", labelEn: "Bug", icon: Bug },
  { value: "idea", labelFr: "Idée", labelEn: "Idea", icon: Lightbulb },
  { value: "ux", labelFr: "Expérience UX", labelEn: "UX / Design", icon: Sparkle },
  { value: "support", labelFr: "Question", labelEn: "Question", icon: Question },
  { value: "other", labelFr: "Autre", labelEn: "Other", icon: ChatCircleText },
];

const RATING_LABELS_FR: Record<number, string> = {
  1: "À améliorer",
  2: "Passable",
  3: "Bien",
  4: "Très bien",
  5: "Excellent !",
};

const RATING_LABELS_EN: Record<number, string> = {
  1: "Needs work",
  2: "Fair",
  3: "Good",
  4: "Great",
  5: "Excellent!",
};

export function HelpCenterModal({
  open,
  onOpenChange,
  brand,
  initialTab = "help",
  language = "fr",
  isAuthenticated = false,
  user = null,
  appVersion = "",
  onSubmitFeedback,
  onLoadMyReview,
  onSubmitReview,
  onRequireLogin,
}: HelpCenterModalProps) {
  const isEn = language.toLowerCase().startsWith("en");
  const brandLabel = brand === "sphera" ? "Sphera IA" : "CampusSphere";

  const [activeTab, setActiveTab] = React.useState<HelpCenterTab>(initialTab);
  const [openFaqIdx, setOpenFaqIdx] = React.useState<number | null>(0);
  const [copiedEmail, setCopiedEmail] = React.useState(false);

  // Feedback form state
  const [category, setCategory] = React.useState<FeedbackCategoryValue>("idea");
  const [subject, setSubject] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [guestName, setGuestName] = React.useState("");
  const [guestEmail, setGuestEmail] = React.useState("");
  const [feedbackSubmitting, setFeedbackSubmitting] = React.useState(false);
  const [feedbackError, setFeedbackError] = React.useState<string | null>(null);
  const [feedbackSent, setFeedbackSent] = React.useState(false);

  // Review / Rating state
  const [rating, setRating] = React.useState<number>(0);
  const [hoverRating, setHoverRating] = React.useState<number>(0);
  const [comment, setComment] = React.useState("");
  const [allowPublic, setAllowPublic] = React.useState(false);
  const [reviewLoaded, setReviewLoaded] = React.useState(false);
  const [reviewLoading, setReviewLoading] = React.useState(false);
  const [hasExistingReview, setHasExistingReview] = React.useState(false);
  const [reviewSubmitting, setReviewSubmitting] = React.useState(false);
  const [reviewError, setReviewError] = React.useState<string | null>(null);
  const [reviewSaved, setReviewSaved] = React.useState(false);

  // Sync tab when modal opens
  React.useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setFeedbackError(null);
      setReviewError(null);
      setReviewSaved(false);
    }
  }, [open, initialTab]);

  // Load existing user review when opening the review tab
  React.useEffect(() => {
    if (!open || activeTab !== "review" || !isAuthenticated || !onLoadMyReview || reviewLoaded) {
      return;
    }
    let cancelled = false;
    setReviewLoading(true);
    onLoadMyReview(brand)
      .then((existing) => {
        if (cancelled) return;
        if (existing && existing.rating >= 1) {
          setRating(existing.rating);
          setComment(existing.comment || "");
          setAllowPublic(Boolean(existing.allow_public_testimonial));
          setHasExistingReview(true);
        }
        setReviewLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setReviewLoaded(true);
      })
      .finally(() => {
        if (!cancelled) setReviewLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, activeTab, isAuthenticated, onLoadMyReview, brand, reviewLoaded]);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      window.location.href = `mailto:${SUPPORT_EMAIL}`;
    }
  };

  const handleQuickBugShortcut = () => {
    setCategory("bug");
    setFeedbackSent(false);
    setFeedbackError(null);
    setActiveTab("feedback");
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedMessage = message.trim();
    if (trimmedMessage.length < 3) {
      setFeedbackError(
        isEn
          ? "Please enter at least 3 characters to describe your feedback."
          : "Merci de saisir au moins 3 caractères pour décrire votre retour.",
      );
      return;
    }

    setFeedbackSubmitting(true);
    setFeedbackError(null);
    try {
      await onSubmitFeedback({
        app: brand,
        category,
        subject: subject.trim(),
        message: trimmedMessage,
        name: isAuthenticated ? (user?.name || user?.username || "") : guestName.trim(),
        email: isAuthenticated ? (user?.email || "") : guestEmail.trim(),
        page_url: typeof window !== "undefined" ? window.location.href : "",
        app_version: appVersion,
        user_agent: typeof navigator !== "undefined" ? navigator.userAgent : "",
      });
      setFeedbackSent(true);
      setSubject("");
      setMessage("");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      setFeedbackError(
        msg ||
          (isEn
            ? "Unable to send your feedback right now. Please try again."
            : "Impossible d'envoyer votre retour pour le moment. Réessayez."),
      );
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSubmitReview) return;
    if (rating < 1 || rating > 5) {
      setReviewError(
        isEn ? "Please select a rating between 1 and 5 stars." : "Choisissez une note entre 1 et 5 étoiles.",
      );
      return;
    }

    setReviewSubmitting(true);
    setReviewError(null);
    try {
      await onSubmitReview({
        app: brand,
        rating,
        comment: comment.trim(),
        allow_public_testimonial: allowPublic,
      });
      setHasExistingReview(true);
      setReviewSaved(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      setReviewError(
        msg ||
          (isEn
            ? "Unable to save your rating right now. Please try again."
            : "Impossible d'enregistrer votre note pour le moment. Réessayez."),
      );
    } finally {
      setReviewSubmitting(false);
    }
  };

  const faqs = React.useMemo(() => getQuickFaqs(brand, isEn), [brand, isEn]);
  const displayRating = hoverRating || rating;
  const ratingLabels = isEn ? RATING_LABELS_EN : RATING_LABELS_FR;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[540px] p-0 gap-0 overflow-hidden flex flex-col max-h-[88dvh]">
        {/* Fixed Header & Tabs */}
        <div className="px-5 pt-4 sm:pt-5 pb-3 border-b border-border/70 bg-background shrink-0 space-y-3.5">
          <DialogHeader className="text-left space-y-1 pr-6">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0 border border-primary/20">
                <Lifebuoy className="h-5 w-5" weight="duotone" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <DialogTitle className="text-base font-bold leading-tight text-foreground">
                    {isEn ? "Help, Feedback & Rating" : "Aide, Feedback & Avis"}
                  </DialogTitle>
                  <Badge variant="outline" size="sm" className="border-primary/30 text-primary bg-primary/10">
                    {brandLabel}
                  </Badge>
                </div>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  {isEn
                    ? "Get support, report a bug, or share your experience with us."
                    : "Support direct, signalement de bug ou avis sur l'application."}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* 3-Tab Segmented Switcher */}
          <div
            role="tablist"
            aria-label={isEn ? "Help Center sections" : "Sections du centre d'aide"}
            className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-muted/60 border border-border/50"
          >
            {(
              [
                {
                  key: "help" as const,
                  label: isEn ? "Support" : "Aide",
                  icon: Lifebuoy,
                },
                {
                  key: "feedback" as const,
                  label: isEn ? "Feedback" : "Feedback",
                  icon: ChatCircleText,
                },
                {
                  key: "review" as const,
                  label: isEn ? "Rate app" : "Noter",
                  icon: Star,
                },
              ] as const
            ).map(({ key, label, icon: Icon }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(key)}
                  className={cn(
                    "flex items-center justify-center gap-1.5 h-8.5 py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                    active
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground hover:bg-background/50",
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" weight={active ? "fill" : "regular"} />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* ─── TAB 1: HELP & SUPPORT ─── */}
          {activeTab === "help" && (
            <div className="space-y-4">
              {/* Direct Customer Support Channels */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {isEn ? "Direct support" : "Service client direct"}
                </p>

                {/* WhatsApp Direct */}
                <a
                  href={SUPPORT_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/15 transition-colors group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-lg bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <WhatsappLogo className="h-5 w-5" weight="fill" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-foreground">
                          {isEn ? "WhatsApp Support" : "Support WhatsApp direct"}
                        </span>
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                          {isEn ? "Fast reply" : "Réponse rapide"}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {SUPPORT_WHATSAPP_DISPLAY}
                      </p>
                    </div>
                  </div>
                  <ArrowSquareOut className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </a>

                {/* Email Support */}
                <div className="flex items-center justify-between gap-2.5 p-3 rounded-xl border border-border bg-card">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Envelope className="h-4 w-4" weight="duotone" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground">
                        {isEn ? "Email Support" : "Email du support"}
                      </p>
                      <a
                        href={`mailto:${SUPPORT_EMAIL}`}
                        className="text-xs text-primary hover:underline truncate block"
                      >
                        {SUPPORT_EMAIL}
                      </a>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={handleCopyEmail}
                    className="shrink-0 gap-1 rounded-lg"
                  >
                    {copiedEmail ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" weight="bold" />
                        <span>{isEn ? "Copied" : "Copié"}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>{isEn ? "Copy" : "Copier"}</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleQuickBugShortcut}
                  className="flex items-center justify-between sm:justify-center gap-2 p-2.5 rounded-xl border border-border bg-muted/40 hover:bg-muted/80 text-xs font-semibold text-foreground transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Bug className="h-4 w-4 text-primary shrink-0" weight="duotone" />
                    <span>{isEn ? "Report a bug" : "Signaler un bug"}</span>
                  </span>
                </button>

                <a
                  href={FAQ_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between sm:justify-center gap-1.5 p-2.5 rounded-xl border border-border bg-muted/40 hover:bg-muted/80 text-xs font-semibold text-foreground transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    <Question className="h-4 w-4 text-primary shrink-0" weight="duotone" />
                    <span>{isEn ? "Full FAQ" : "FAQ complète"}</span>
                  </span>
                  <ArrowSquareOut className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                </a>

                <a
                  href={CONTACT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between sm:justify-center gap-1.5 p-2.5 rounded-xl border border-border bg-muted/40 hover:bg-muted/80 text-xs font-semibold text-foreground transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    <Envelope className="h-4 w-4 text-primary shrink-0" weight="duotone" />
                    <span>{isEn ? "Contact page" : "Page Contact"}</span>
                  </span>
                  <ArrowSquareOut className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                </a>
              </div>

              {/* Express FAQ Accordion */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {isEn ? "Quick answers" : "Réponses rapides"}
                </p>
                <div className="rounded-xl border border-border divide-y divide-border/70 bg-card overflow-hidden">
                  {faqs.map((item, idx) => {
                    const isOpen = openFaqIdx === idx;
                    return (
                      <div key={item.q}>
                        <button
                          type="button"
                          onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                          aria-expanded={isOpen}
                          className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-foreground hover:bg-muted/40 transition-colors cursor-pointer"
                        >
                          <span>{item.q}</span>
                          <CaretDown
                            className={cn(
                              "h-3.5 w-3.5 text-muted-foreground shrink-0 transition-transform duration-150",
                              isOpen && "rotate-180 text-primary",
                            )}
                          />
                        </button>
                        {isOpen && (
                          <p className="px-3.5 pb-3 text-xs text-muted-foreground leading-relaxed">
                            {item.a}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Community & Socials */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {isEn ? "Community & Socials" : "Communauté & Réseaux"}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {SOCIAL_LINKS.map(({ name, nameEn, href, icon: Icon }) => (
                    <a
                      key={name}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-muted/60 text-xs font-medium text-foreground transition-colors"
                    >
                      <Icon className="h-3.5 w-3.5 text-primary shrink-0" weight="duotone" />
                      <span>{isEn ? nameEn : name}</span>
                      <ArrowSquareOut className="h-3 w-3 text-muted-foreground/70" />
                    </a>
                  ))}
                </div>
              </div>

              {/* Subtle Footer */}
              <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-2 border-t border-border/60">
                <span>
                  {isEn ? "Typical reply time: 24–48h" : "Délai de réponse habituel : 24–48h"}
                </span>
                {appVersion && <span className="font-mono opacity-80">v{appVersion}</span>}
              </div>
            </div>
          )}

          {/* ─── TAB 2: FEEDBACK & BUGS ─── */}
          {activeTab === "feedback" && (
            <div>
              {feedbackSent ? (
                <div className="py-8 text-center space-y-3">
                  <div className="h-12 w-12 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto">
                    <CheckCircle className="h-7 w-7" weight="duotone" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-foreground">
                      {isEn ? "Thank you for your feedback!" : "Merci pour votre retour !"}
                    </h3>
                    <p className="text-xs text-muted-foreground max-w-xs mx-auto leading-relaxed">
                      {isEn
                        ? "Our team has received your message and will review it shortly."
                        : "Notre équipe a bien reçu votre message et l'examinera très vite."}
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setFeedbackSent(false)}
                    >
                      {isEn ? "Send another feedback" : "Envoyer un autre retour"}
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => setActiveTab("review")}
                    >
                      {isEn ? "Rate the app" : "Noter l'application"}
                    </Button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleFeedbackSubmit} className="space-y-4">
                  {/* Category Chips */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground block">
                      {isEn ? "What is this about?" : "Type de retour"}
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {CATEGORY_OPTIONS.map((opt) => {
                        const Icon = opt.icon;
                        const active = category === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setCategory(opt.value)}
                            className={cn(
                              "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer",
                              active
                                ? "bg-primary/15 border-primary text-primary font-semibold"
                                : "bg-card border-border text-muted-foreground hover:text-foreground hover:bg-muted/50",
                            )}
                          >
                            <Icon className="h-3.5 w-3.5" weight={active ? "fill" : "regular"} />
                            <span>{isEn ? opt.labelEn : opt.labelFr}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Guest identity fields if not signed in */}
                  {!isAuthenticated && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label
                          htmlFor="help-guest-name"
                          className="text-xs font-semibold text-foreground block"
                        >
                          {isEn ? "Name (optional)" : "Nom (optionnel)"}
                        </label>
                        <input
                          id="help-guest-name"
                          type="text"
                          value={guestName}
                          onChange={(e) => setGuestName(e.target.value)}
                          placeholder={isEn ? "Your name" : "Votre nom"}
                          className="w-full h-9 px-3 rounded-xl border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="help-guest-email"
                          className="text-xs font-semibold text-foreground block"
                        >
                          {isEn ? "Email (optional)" : "Email (optionnel)"}
                        </label>
                        <input
                          id="help-guest-email"
                          type="email"
                          value={guestEmail}
                          onChange={(e) => setGuestEmail(e.target.value)}
                          placeholder="nom@universite.edu"
                          className="w-full h-9 px-3 rounded-xl border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                        />
                      </div>
                    </div>
                  )}

                  {/* Subject */}
                  <div className="space-y-1">
                    <label
                      htmlFor="help-feedback-subject"
                      className="text-xs font-semibold text-foreground block"
                    >
                      {isEn ? "Subject (optional)" : "Sujet (optionnel)"}
                    </label>
                    <input
                      id="help-feedback-subject"
                      type="text"
                      maxLength={200}
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder={
                        category === "bug"
                          ? isEn
                            ? "e.g. Error when downloading a PDF"
                            : "Ex : Erreur lors du téléchargement d'un PDF"
                          : isEn
                            ? "Short summary"
                            : "Résumé rapide"
                      }
                      className="w-full h-9 px-3 rounded-xl border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                  </div>

                  {/* Message */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="help-feedback-message"
                        className="text-xs font-semibold text-foreground"
                      >
                        {isEn ? "Your message" : "Votre message"} *
                      </label>
                      <span className="text-[10px] text-muted-foreground">
                        {message.length}/4000
                      </span>
                    </div>
                    <textarea
                      id="help-feedback-message"
                      rows={4}
                      maxLength={4000}
                      required
                      value={message}
                      onChange={(e) => {
                        setMessage(e.target.value);
                        if (feedbackError) setFeedbackError(null);
                      }}
                      placeholder={
                        category === "bug"
                          ? isEn
                            ? "Describe what happened and what you expected..."
                            : "Expliquez ce qui s'est passé et sur quel écran..."
                          : isEn
                            ? "Share your idea, suggestion or question..."
                            : "Partagez votre idée, suggestion ou question..."
                      }
                      className="w-full p-3 rounded-xl border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground resize-y focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                  </div>

                  <p className="text-[11px] text-muted-foreground leading-snug">
                    {isEn
                      ? `App (${brandLabel}), current page${appVersion ? ` and version (v${appVersion})` : ""} are attached automatically to help us resolve your request faster.`
                      : `L'application (${brandLabel}), la page actuelle${appVersion ? ` et la version (v${appVersion})` : ""} sont jointes automatiquement pour nous aider à traiter votre retour plus vite.`}
                  </p>

                  {feedbackError && (
                    <div
                      role="alert"
                      className="p-2.5 rounded-xl border border-destructive/30 bg-destructive/10 text-xs text-destructive"
                    >
                      {feedbackError}
                    </div>
                  )}

                  <Button
                    type="submit"
                    variant="primary"
                    disabled={feedbackSubmitting}
                    className="w-full h-10 rounded-xl text-xs font-semibold"
                  >
                    {feedbackSubmitting ? (
                      <>
                        <Spinner className="h-4 w-4 animate-spin" />
                        <span>{isEn ? "Sending..." : "Envoi en cours..."}</span>
                      </>
                    ) : (
                      <>
                        <PaperPlaneTilt className="h-4 w-4" weight="duotone" />
                        <span>{isEn ? "Send feedback" : "Envoyer mon retour"}</span>
                      </>
                    )}
                  </Button>
                </form>
              )}
            </div>
          )}

          {/* ─── TAB 3: RATE & TESTIMONIAL ─── */}
          {activeTab === "review" && (
            <div>
              {!isAuthenticated ? (
                <div className="py-8 text-center space-y-3">
                  <div className="h-12 w-12 rounded-2xl bg-primary/15 text-primary flex items-center justify-center mx-auto">
                    <Star className="h-6 w-6" weight="duotone" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-foreground">
                      {isEn ? "Sign in to rate the app" : "Connectez-vous pour noter l'application"}
                    </h3>
                    <p className="text-xs text-muted-foreground max-w-xs mx-auto leading-relaxed">
                      {isEn
                        ? "Ratings and testimonials are linked to your student account so we can keep feedback authentic."
                        : "Les notes et témoignages sont liés à votre compte pour garantir des avis authentiques."}
                    </p>
                  </div>
                  {onRequireLogin && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        onOpenChange(false);
                        onRequireLogin();
                      }}
                    >
                      {isEn ? "Sign in" : "Se connecter"}
                    </Button>
                  )}
                </div>
              ) : reviewLoading ? (
                <div className="py-10 flex flex-col items-center justify-center gap-2 text-muted-foreground">
                  <Spinner className="h-6 w-6 animate-spin text-primary" />
                  <span className="text-xs">
                    {isEn ? "Loading your review..." : "Chargement de votre avis..."}
                  </span>
                </div>
              ) : reviewSaved ? (
                <div className="py-8 text-center space-y-3">
                  <div className="h-12 w-12 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto">
                    <CheckCircle className="h-7 w-7" weight="duotone" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-foreground">
                      {isEn ? "Thank you for rating us!" : "Merci pour votre note !"}
                    </h3>
                    <div className="flex items-center justify-center gap-1 py-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={cn(
                            "h-5 w-5",
                            n <= rating ? "text-amber-400" : "text-muted-foreground/30",
                          )}
                          weight={n <= rating ? "fill" : "regular"}
                        />
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground max-w-xs mx-auto leading-relaxed">
                      {isEn
                        ? `Your review for ${brandLabel} has been saved. You can update it anytime.`
                        : `Votre avis sur ${brandLabel} est bien enregistré. Vous pouvez le modifier à tout moment.`}
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setReviewSaved(false)}
                    >
                      {isEn ? "Edit my review" : "Modifier mon avis"}
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => onOpenChange(false)}
                    >
                      {isEn ? "Done" : "Fermer"}
                    </Button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleReviewSubmit} className="space-y-4">
                  <div className="p-4 rounded-2xl border border-border bg-card text-center space-y-2.5">
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold text-foreground">
                        {isEn
                          ? `How would you rate ${brandLabel}?`
                          : `Quelle note donnez-vous à ${brandLabel} ?`}
                      </p>
                      {hasExistingReview && (
                        <p className="text-[11px] text-primary font-medium">
                          {isEn
                            ? "Your previous review is loaded — you can update it below."
                            : "Votre avis précédent est chargé — vous pouvez le mettre à jour."}
                        </p>
                      )}
                    </div>

                    {/* Interactive 1-5 Stars */}
                    <div
                      className="flex items-center justify-center gap-2 py-1"
                      role="radiogroup"
                      aria-label={isEn ? "App rating from 1 to 5 stars" : "Note de 1 à 5 étoiles"}
                      onMouseLeave={() => setHoverRating(0)}
                    >
                      {[1, 2, 3, 4, 5].map((starValue) => {
                        const filled = starValue <= displayRating;
                        return (
                          <button
                            key={starValue}
                            type="button"
                            role="radio"
                            aria-checked={rating === starValue}
                            aria-label={`${starValue}/5`}
                            onMouseEnter={() => setHoverRating(starValue)}
                            onClick={() => {
                              setRating(starValue);
                              if (reviewError) setReviewError(null);
                            }}
                            className="p-1 rounded-lg transition-transform hover:scale-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                          >
                            <Star
                              className={cn(
                                "h-8 w-8 transition-colors",
                                filled ? "text-amber-400" : "text-muted-foreground/35",
                              )}
                              weight={filled ? "fill" : "regular"}
                            />
                          </button>
                        );
                      })}
                    </div>

                    <p className="text-xs font-semibold text-foreground min-h-[18px]">
                      {displayRating > 0
                        ? `${displayRating}/5 — ${ratingLabels[displayRating]}`
                        : isEn
                          ? "Tap a star to rate"
                          : "Touchez une étoile pour noter"}
                    </p>
                  </div>

                  {/* Optional comment / testimonial */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="help-review-comment"
                        className="text-xs font-semibold text-foreground"
                      >
                        {isEn ? "Your testimonial or comment (optional)" : "Votre avis ou témoignage (optionnel)"}
                      </label>
                      <span className="text-[10px] text-muted-foreground">
                        {comment.length}/2000
                      </span>
                    </div>
                    <textarea
                      id="help-review-comment"
                      rows={3}
                      maxLength={2000}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder={
                        isEn
                          ? "What helps you most? What could we improve?"
                          : "Qu'est-ce qui vous aide le plus ? Qu'est-ce qu'on pourrait améliorer ?"
                      }
                      className="w-full p-3 rounded-xl border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground resize-y focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                  </div>

                  {/* Explicit opt-in public testimonial consent (never pre-checked) */}
                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-border/70 bg-muted/30 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={allowPublic}
                      onChange={(e) => setAllowPublic(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-border accent-primary cursor-pointer shrink-0"
                    />
                    <span className="text-xs text-muted-foreground leading-snug">
                      {isEn
                        ? "I allow CampusSphere to feature my testimonial (first name and university) publicly on the website."
                        : "J'autorise CampusSphere à publier mon témoignage (prénom et université) sur le site."}
                    </span>
                  </label>

                  {reviewError && (
                    <div
                      role="alert"
                      className="p-2.5 rounded-xl border border-destructive/30 bg-destructive/10 text-xs text-destructive"
                    >
                      {reviewError}
                    </div>
                  )}

                  <Button
                    type="submit"
                    variant="primary"
                    disabled={reviewSubmitting || rating < 1}
                    className="w-full h-10 rounded-xl text-xs font-semibold"
                  >
                    {reviewSubmitting ? (
                      <>
                        <Spinner className="h-4 w-4 animate-spin" />
                        <span>{isEn ? "Saving..." : "Enregistrement..."}</span>
                      </>
                    ) : (
                      <>
                        <Star className="h-4 w-4" weight="fill" />
                        <span>
                          {hasExistingReview
                            ? isEn
                              ? "Update my rating"
                              : "Mettre à jour ma note"
                            : isEn
                              ? "Submit my rating"
                              : "Envoyer ma note"}
                        </span>
                      </>
                    )}
                  </Button>
                </form>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
