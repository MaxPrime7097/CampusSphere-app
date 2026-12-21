import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Download,
  BookmarkSimple,
  Spinner as Loader2,
  BookOpen,
  GraduationCap,
  FolderSimple as FolderGit2,
  BookBookmark,
  Notepad,
  Question as QuestionMark,
  Eye,
  Lightning as Zap,
  FolderPlus,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SpheraIcon } from "@/components/ui/sphera-icon";
import { formatFileSize, cn, getResourceUrl } from "@/lib/utils";
import { SpheraResourceLauncher } from "@/sphera/components/SpheraResourceLauncher";
import { isSpheraSupportedResource } from "@/sphera/lib/resourceSupport";
import { AddToFolderModal } from "@/components/modals/AddToFolderModal";
import { useAuth } from "@/contexts/AuthContext";
import { useAccountCapabilities } from "@/hooks/useAccountCapabilities";
import { useToast } from "@/hooks/use-toast";
import type { ResourceCardData, Resource } from "@/types";

interface ResourceTileProps {
  resource: ResourceCardData | Resource;
  isDownloading?: boolean;
  isSaved?: boolean;
  onDownload?: (e: React.MouseEvent) => void;
  onSave?: (e: React.MouseEvent) => void;
  onPreview?: (e: React.MouseEvent) => void;
  className?: string;
}

const TYPE_CONFIG: Record<string, { label: string; gradient: string; iconColor: string }> = {
  course_notes: {
    label: "Cours",
    gradient: "from-blue-500/10 via-blue-500/5 to-muted/40",
    iconColor: "text-blue-500",
  },
  td_tp: {
    label: "TD / TP",
    gradient: "from-orange-500/10 via-orange-500/5 to-muted/40",
    iconColor: "text-orange-500",
  },
  exams: {
    label: "Anciennes épreuves",
    gradient: "from-emerald-500/10 via-emerald-500/5 to-muted/40",
    iconColor: "text-emerald-500",
  },
  project: {
    label: "Projet",
    gradient: "from-violet-500/10 via-violet-500/5 to-muted/40",
    iconColor: "text-violet-500",
  },
  book: {
    label: "Livre",
    gradient: "from-amber-500/10 via-amber-500/5 to-muted/40",
    iconColor: "text-amber-500",
  },
  other: {
    label: "Autre",
    gradient: "from-muted/40 via-muted/20 to-muted/40",
    iconColor: "text-muted-foreground",
  },
};

function getTypeConfig(type?: string) {
  if (!type) return TYPE_CONFIG.other;
  return TYPE_CONFIG[type.toLowerCase()] || TYPE_CONFIG.other;
}

function getFileIcon(type?: string, className = "h-8 w-8") {
  switch ((type || "").toLowerCase()) {
    case "course_notes":
      return <BookOpen className={className} />;
    case "td_tp":
      return <Notepad className={className} />;
    case "exams":
      return <GraduationCap className={className} />;
    case "project":
      return <FolderGit2 className={className} />;
    case "book":
      return <BookBookmark className={className} />;
    default:
      return <QuestionMark className={className} />;
  }
}

export const ResourceTile = React.memo(
  ({
    resource,
    isDownloading = false,
    isSaved = false,
    onDownload,
    onSave,
    onPreview,
    className,
  }: ResourceTileProps) => {
    const navigate = useNavigate();
    const { t } = useTranslation("resources");
    const { user } = useAuth();
    const capabilities = useAccountCapabilities();
    const { toast } = useToast();
    const config = getTypeConfig(resource.type);
    const [studyOpen, setStudyOpen] = useState(false);
    const [folderModalOpen, setFolderModalOpen] = useState(false);
    const canUseSphera =
      Boolean(user) && capabilities.modules.spheraSso && isSpheraSupportedResource(resource);

    const rawExt = resource.fileUrl?.split("?")[0]?.split(".").pop()?.trim() || "";
    const ext = rawExt && rawExt.length <= 6 && !rawExt.includes("/") ? rawExt.toUpperCase() : "DOC";
    const size = (resource as any).fileSize || (resource as any).file_size;
    const typeLabel = t(`page.chips.${resource.type}` as any, { defaultValue: config.label });
    const downloadCount = Number(
      (resource as any).downloadCount ??
        (resource as any).download_count ??
        (resource as any).downloads_count ??
        (resource as any).stats?.downloads ??
        0
    );

    return (
      <>
        <div
          onClick={(e) => {
            if (onPreview) {
              onPreview(e);
            } else {
              navigate(getResourceUrl(resource));
            }
          }}
          className={cn("group flex flex-col h-full cursor-pointer transition-all", className)}
        >
          {/* ─── Spotify-Style Visual Tile (No outer card border) ─── */}
          <div
            className={cn(
              "relative aspect-[16/10] sm:aspect-[4/3] min-h-[148px] w-full rounded-2xl bg-gradient-to-br border border-border/30 overflow-hidden p-3 flex flex-col justify-between transition-all duration-300 group-hover:border-border/60 group-hover:shadow-xs",
              config.gradient
            )}
          >
            {/* Top Row: Type Pill & Bookmark */}
            <div className="flex items-center justify-between z-10">
              <span className="rounded-lg bg-background/85 backdrop-blur-md px-2 py-0.5 text-[10px] font-semibold text-foreground border border-border/40 shadow-2xs">
                {typeLabel}
              </span>

              <Button
                size="icon"
                variant="ghost"
                className={cn(
                  "h-7 w-7 rounded-full bg-background/70 backdrop-blur-md hover:bg-background text-muted-foreground border border-border/30",
                  isSaved && "text-foreground fill-foreground"
                )}
                onClick={(e) => {
                  e.stopPropagation();
                  onSave?.(e);
                }}
                title={t("card.save")}
              >
                <BookmarkSimple className="h-3.5 w-3.5" weight={isSaved ? "fill" : "regular"} />
              </Button>
            </div>

            {/* Center: File Type Icon Artwork */}
            <div className="flex items-center justify-center my-1 sm:my-auto transition-transform duration-300 group-hover:scale-110">
              <div className={cn("p-2 sm:p-2.5 rounded-2xl bg-background/60 backdrop-blur-xs border border-border/20 shadow-2xs", config.iconColor)}>
                {getFileIcon(resource.type, "h-7 w-7 sm:h-8 sm:w-8")}
              </div>
            </div>

            {/* Bottom Row: Format/Size & Secondary Actions */}
            <div className="flex items-center justify-between z-10 pt-1 gap-1">
              <span className="text-[10px] font-mono text-muted-foreground bg-background/70 backdrop-blur-md px-1.5 py-0.5 rounded border border-border/30 truncate max-w-[110px] sm:max-w-none">
                {ext} {size ? `· ${formatFileSize(size)}` : ""}
              </span>

              {/* Secondary Quick Actions (Always visible on touch, hover/focus reveal on desktop) */}
              <div
                className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity duration-200 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 rounded-full bg-background/80 backdrop-blur-md hover:bg-background border border-border/40 shadow-xs text-muted-foreground hover:text-foreground shrink-0"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!user) {
                      toast({
                        title: "Connexion requise",
                        description: "Connectez-vous pour ajouter cette ressource à vos dossiers.",
                      });
                      return;
                    }
                    setFolderModalOpen(true);
                  }}
                  title={t("folders.addToFolder", { defaultValue: "Ajouter à un dossier" })}
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                </Button>

                {canUseSphera && (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 rounded-full bg-background/80 backdrop-blur-md hover:bg-background border border-border/40 shadow-xs text-muted-foreground hover:text-emerald-600 dark:hover:text-emerald-400 shrink-0"
                    onClick={(e) => {
                      e.stopPropagation();
                      setStudyOpen(true);
                    }}
                    title={t("card.reviseAi")}
                  >
                    <SpheraIcon size="sm" />
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* ─── Spotify-Style Typography (Pure whitespace below, no card container) ─── */}
          <div className="pt-2.5 flex-1 flex flex-col min-w-0">
            <div className="space-y-1 min-w-0">
              <h3 className="font-medium text-sm text-foreground line-clamp-1 group-hover:underline">
                {resource.title}
              </h3>

              <p className="text-xs text-muted-foreground truncate">
                {(resource as any).subject && !["general", "général", "autre", "other"].includes(String((resource as any).subject).toLowerCase()) && (
                  <>
                    <span>{(resource as any).subject}</span>
                    <span> · </span>
                  </>
                )}
                <span>{(resource as any).authorName || (resource as any).author?.name || t("card.student")}</span>
              </p>

              <div className="flex items-center gap-2 text-[11px] text-muted-foreground pt-0.5">
                <span>
                  {downloadCount > 1
                    ? t("card.downloads_other", { count: downloadCount })
                    : t("card.downloads_one", { count: downloadCount })}
                </span>
                {resource.impactScore ? (
                  <>
                    <span>·</span>
                    <span className="text-primary font-medium inline-flex items-center gap-0.5">
                      <Zap className="h-3 w-3 text-primary" weight="fill" />
                      {resource.impactScore}
                    </span>
                  </>
                ) : null}
              </div>
            </div>

            {/* Always-visible 1-click Download Action */}
            {onDownload && (
              <div className="pt-2.5 mt-auto" onClick={(e) => e.stopPropagation()}>
                <Button
                  size="sm"
                  variant="secondary"
                  className="w-full h-8 text-xs gap-1.5 rounded-xl border border-border/50 bg-secondary/75 hover:bg-primary hover:text-primary-foreground hover:border-primary transition-colors font-medium"
                  onClick={onDownload}
                  disabled={isDownloading}
                >
                  {isDownloading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  <span>{isDownloading ? "..." : t("card.download")}</span>
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Modal Étudier avec Sphera */}
        {canUseSphera && (
          <SpheraResourceLauncher
            open={studyOpen}
            onOpenChange={setStudyOpen}
            resourceId={resource.id}
            resourceTitle={resource.title}
            resourceType={resource.type}
            fileType={ext !== "DOC" ? ext : undefined}
          />
        )}

        {/* Modal Ajouter à un dossier */}
        <AddToFolderModal
          isOpen={folderModalOpen}
          onClose={() => setFolderModalOpen(false)}
          resourceId={resource.id}
          resourceTitle={resource.title}
        />
      </>
    );
  }
);

ResourceTile.displayName = "ResourceTile";
