import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowSquareOut,
  BookOpen,
  Cards,
  ChatCircleText,
  CheckCircle,
  ClockCounterClockwise,
  Exam,
  FileText,
  Graph,
  Headphones,
  Lightning,
  Lock,
  Sparkle,
  WarningCircle,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@cs/ui";
import { SpheraIcon } from "@/components/ui/sphera-icon";
import { useAuth } from "@/contexts/AuthContext";
import {
  getSpheraResourceContext,
  type SpheraExistingSessionSummary,
  type SpheraResourceContext,
} from "@/services/api/sphera.api";
import {
  buildSpheraOpenResourceUrl,
  buildSpheraSessionUrl,
  isExamResource,
  type SpheraStudyTool,
} from "../lib/resourceSupport";

export interface SpheraResourceLauncherProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  resourceId?: string | number;
  sphereFileId?: string | number;
  resourceTitle: string;
  resourceType?: string | null;
  fileType?: string | null;
}

const TOOL_OPTIONS: Array<{
  id: SpheraStudyTool;
  label: string;
  icon: PhosphorIcon;
}> = [
  { id: "fiche", label: "Fiche", icon: FileText },
  { id: "quiz", label: "Quiz", icon: CheckCircle },
  { id: "flashcards", label: "Flashcards", icon: Cards },
  { id: "mindmap", label: "Mindmap", icon: Graph },
  { id: "audio", label: "Audio", icon: Headphones },
];

const TOOL_BADGE_LABELS: Record<string, string> = {
  fiche: "Fiche",
  quiz: "Quiz",
  flashcards: "Flashcards",
  mindmap: "Mindmap",
  audio: "Audio",
  annale: "Annale",
};

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "short",
    });
  } catch {
    return "";
  }
}

export function SpheraResourceLauncher({
  open,
  onOpenChange,
  resourceId,
  sphereFileId,
  resourceTitle,
  resourceType,
  fileType,
}: SpheraResourceLauncherProps) {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  const [loading, setLoading] = useState(false);
  const [context, setContext] = useState<SpheraResourceContext | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [forceCourseMode, setForceCourseMode] = useState(false);

  useEffect(() => {
    if (!open) {
      setForceCourseMode(false);
      return;
    }
    if (!isAuthenticated) {
      setContext(null);
      setLoadError(null);
      setLoading(false);
      return;
    }
    if (resourceId === undefined && sphereFileId === undefined) return;

    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    getSpheraResourceContext({
      ...(resourceId !== undefined ? { resource_id: resourceId } : {}),
      ...(sphereFileId !== undefined ? { sphere_file_id: sphereFileId } : {}),
    })
      .then((data) => {
        if (!cancelled) setContext(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error && err.message
              ? err.message
              : "Impossible de vérifier le contexte Sphera pour ce document.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, isAuthenticated, resourceId, sphereFileId]);

  const effectiveTitle = context?.title || resourceTitle;
  const isExam =
    !forceCourseMode &&
    resourceId !== undefined &&
    (context ? context.is_exam : isExamResource({ type: resourceType }));
  const isSupported = context ? context.supported : true;
  const quotaRemaining = context?.quota?.remaining ?? null;
  const quotaLimit = context?.quota?.limit ?? 10;
  const hasQuota = quotaRemaining === null || quotaRemaining >= 1;
  const existingSessions: SpheraExistingSessionSummary[] = context?.existing_sessions ?? [];

  const launchUrl = (url: string) => {
    onOpenChange(false);
    navigate(url);
  };

  const openFreeWorkspace = () => {
    launchUrl(
      buildSpheraOpenResourceUrl({
        resourceId,
        sphereFileId,
        intent: isExam ? "annale_workspace" : "workspace",
        title: effectiveTitle,
      }),
    );
  };

  const openDirectTool = (tool: SpheraStudyTool) => {
    launchUrl(
      buildSpheraOpenResourceUrl({
        resourceId,
        sphereFileId,
        intent: "tool",
        tool,
        title: effectiveTitle,
      }),
    );
  };

  const openAnnaleCorrection = (mode: "complete" | "rapide") => {
    launchUrl(
      buildSpheraOpenResourceUrl({
        resourceId,
        intent: "annale_correct",
        mode,
        title: effectiveTitle,
      }),
    );
  };

  const openSpheraLive = () => {
    launchUrl(
      buildSpheraOpenResourceUrl({
        resourceId,
        intent: "live",
        title: effectiveTitle,
      }),
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg p-0 overflow-hidden gap-0">
        {/* Header */}
        <div className="px-5 pt-5 pb-4 border-b border-border/70 bg-gradient-to-br from-emerald-500/[0.07] via-transparent to-transparent">
          <DialogHeader className="text-left space-y-1.5">
            <div className="flex items-center justify-between gap-2 pr-6">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  <SpheraIcon className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <DialogTitle className="text-base font-semibold tracking-tight">
                  Étudier avec Sphera
                </DialogTitle>
              </div>
              {isAuthenticated && quotaRemaining !== null && (
                <Badge
                  variant="secondary"
                  className="text-[11px] font-medium tabular-nums shrink-0"
                >
                  {quotaRemaining}/{quotaLimit} gén.
                </Badge>
              )}
            </div>
            <DialogDescription asChild>
              <div className="flex items-center gap-2 pt-0.5 text-xs text-muted-foreground">
                <span className="truncate font-medium text-foreground/85" title={effectiveTitle}>
                  {effectiveTitle}
                </span>
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 shrink-0">
                  {isExam ? "Annale / Examen" : fileType ? fileType.toUpperCase() : "Document"}
                </Badge>
              </div>
            </DialogDescription>
          </DialogHeader>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-4 max-h-[72vh] overflow-y-auto">
          {/* Guest soft invite */}
          {!isAuthenticated ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Sparkle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" weight="duotone" />
                  Transforme ce document en espace de révision IA
                </div>
                <ul className="space-y-1.5 text-xs text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <ChatCircleText className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    Chat IA gratuit ancré sur ce document (0 génération)
                  </li>
                  <li className="flex items-center gap-2">
                    <FileText className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    Fiches par chapitres, quiz, flashcards, mindmaps &amp; audio
                  </li>
                  <li className="flex items-center gap-2">
                    <Exam className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    Correction structurée d&apos;annales &amp; quiz multijoueur Sphera Live
                  </li>
                </ul>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <Button
                  variant="primary"
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                  onClick={() => {
                    onOpenChange(false);
                    navigate("/login");
                  }}
                >
                  <Lock className="h-4 w-4 mr-1.5" />
                  Se connecter pour étudier
                </Button>
                <Button
                  variant="outline"
                  className="sm:w-auto"
                  onClick={() => {
                    onOpenChange(false);
                    navigate("/register");
                  }}
                >
                  Créer un compte
                </Button>
              </div>
            </div>
          ) : loading ? (
            <div className="space-y-3 py-2">
              <div className="h-16 rounded-xl bg-muted/60 animate-pulse" />
              <div className="h-24 rounded-xl bg-muted/40 animate-pulse" />
              <div className="h-10 rounded-xl bg-muted/30 animate-pulse" />
            </div>
          ) : !isSupported ? (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-start gap-3">
              <WarningCircle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" weight="duotone" />
              <div className="space-y-1 text-xs">
                <p className="font-semibold text-foreground">Format non pris en charge par Sphera</p>
                <p className="text-muted-foreground leading-relaxed">
                  {context?.unsupported_reason ||
                    "Sphera analyse actuellement les fichiers PDF, DOCX, TXT, Markdown et images (PNG, JPG, WEBP)."}
                </p>
              </div>
            </div>
          ) : (
            <>
              {loadError && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
                  {loadError} — tu peux quand même ouvrir le document dans Sphera ci-dessous.
                </div>
              )}

              {/* Existing sessions: Never start from zero */}
              {existingSessions.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <ClockCounterClockwise className="h-3.5 w-3.5" />
                    Déjà dans ton espace Sphera
                  </div>
                  <div className="space-y-1.5">
                    {existingSessions.slice(0, 2).map((session) => (
                      <button
                        key={`${session.kind}-${session.id}`}
                        type="button"
                        onClick={() => launchUrl(buildSpheraSessionUrl(session.kind, session.id))}
                        className="w-full text-left rounded-xl border border-emerald-500/35 bg-emerald-500/[0.08] hover:bg-emerald-500/[0.14] px-3.5 py-2.5 transition-colors flex items-center justify-between gap-3 group"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-foreground truncate">
                              {session.kind === "annale"
                                ? session.is_corrected
                                  ? `Reprendre l'annale (${session.mode === "rapide" ? "rapide" : "complète"})`
                                  : "Reprendre l'espace annale"
                                : "Reprendre ma session Sphera"}
                            </span>
                            <span className="text-[10px] text-muted-foreground shrink-0">
                              {formatShortDate(session.updated_at)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            {session.tool_types.length > 0 ? (
                              session.tool_types.map((t) => (
                                <span
                                  key={t}
                                  className="text-[10px] px-1.5 py-0.5 rounded-md bg-background/80 border border-border/60 text-muted-foreground"
                                >
                                  {TOOL_BADGE_LABELS[t] || t}
                                </span>
                              ))
                            ) : (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-background/80 border border-border/60 text-muted-foreground">
                                Espace Chat IA
                              </span>
                            )}
                            {session.artefacts_count > 0 && (
                              <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium ml-0.5">
                                +{session.artefacts_count} outil{session.artefacts_count > 1 ? "s" : ""}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                          <span>0 gén.</span>
                          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Primary action: 0-quota Free Workspace */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={openFreeWorkspace}
                  className="w-full text-left rounded-xl border border-emerald-500/40 bg-emerald-600 hover:bg-emerald-700 text-white p-3.5 transition-colors flex items-center justify-between gap-3 shadow-sm group"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-lg bg-white/15 flex items-center justify-center shrink-0 mt-0.5">
                      {isExam ? (
                        <Exam className="h-5 w-5 text-white" weight="duotone" />
                      ) : (
                        <BookOpen className="h-5 w-5 text-white" weight="duotone" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold">
                          {isExam
                            ? "Ouvrir le sujet + Chat IA"
                            : "Ouvrir l'espace d'étude + Chat IA"}
                        </span>
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-white/20 text-white">
                          Gratuit · 0 gén.
                        </span>
                      </div>
                      <p className="text-xs text-white/85 mt-0.5 leading-snug">
                        {isExam
                          ? "Pose tes questions sur l'épreuve gratuitement et lance le corrigé quand tu veux."
                          : "Discute gratuitement avec ce document et génère fiches, quiz ou flashcards à la carte."}
                      </p>
                    </div>
                  </div>
                  <ArrowSquareOut className="h-4 w-4 text-white/90 shrink-0 transition-transform group-hover:translate-x-0.5" />
                </button>
              </div>

              {/* Direct generation section (1 gen) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {isExam ? "Correction immédiate" : "Ou générer un outil directement"}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    1 génération / outil
                  </span>
                </div>

                {!hasQuota && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400">
                    Quota hebdomadaire atteint — l&apos;espace d&apos;étude et le Chat IA ci-dessus restent gratuits !
                  </p>
                )}

                {isExam ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={!hasQuota}
                        onClick={() => openAnnaleCorrection("complete")}
                        className="text-left rounded-xl border border-border hover:border-emerald-500/40 hover:bg-muted/40 disabled:opacity-50 disabled:pointer-events-none p-3 transition-colors space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground">
                            Correction complète
                          </span>
                          <span className="text-[10px] text-muted-foreground">1 gén.</span>
                        </div>
                        <p className="text-[11px] text-muted-foreground leading-snug">
                          Démarche détaillée, explications et pièges à éviter.
                        </p>
                      </button>
                      <button
                        type="button"
                        disabled={!hasQuota}
                        onClick={() => openAnnaleCorrection("rapide")}
                        className="text-left rounded-xl border border-border hover:border-emerald-500/40 hover:bg-muted/40 disabled:opacity-50 disabled:pointer-events-none p-3 transition-colors space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground">
                            Correction rapide
                          </span>
                          <span className="text-[10px] text-muted-foreground">1 gén.</span>
                        </div>
                        <p className="text-[11px] text-muted-foreground leading-snug">
                          Réponses clés directes pour réviser efficacement.
                        </p>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setForceCourseMode(true)}
                      className="text-[11px] text-muted-foreground hover:text-foreground underline underline-offset-2"
                    >
                      Ou étudier ce document comme un cours (Fiche, Quiz, Flashcards…)
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {TOOL_OPTIONS.map((tool) => {
                      const Icon = tool.icon;
                      return (
                        <button
                          key={tool.id}
                          type="button"
                          disabled={!hasQuota}
                          onClick={() => openDirectTool(tool.id)}
                          className="rounded-xl border border-border hover:border-emerald-500/45 hover:bg-emerald-500/[0.05] disabled:opacity-50 disabled:pointer-events-none px-3 py-2.5 transition-colors flex items-center gap-2 text-left group"
                        >
                          <Icon
                            className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                            weight="duotone"
                          />
                          <span className="text-xs font-medium text-foreground truncate">
                            {tool.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Secondary action: Sphera Live (Campus resources only) */}
              {resourceId !== undefined && (
                <div className="pt-1 border-t border-border/60">
                  <button
                    type="button"
                    disabled={!hasQuota}
                    onClick={openSpheraLive}
                    className="w-full rounded-xl border border-border/80 hover:border-emerald-500/40 hover:bg-muted/40 disabled:opacity-50 disabled:pointer-events-none px-3.5 py-2.5 transition-colors flex items-center justify-between gap-2 text-left"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Lightning
                        className="h-4 w-4 text-amber-500 shrink-0"
                        weight="duotone"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate">
                          Lancer un Sphera Live (Quiz multijoueur)
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          Défie tes camarades en direct sur ce document · 1 gén.
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
