import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  PushPin as Pin,
  Clock,
  FilePdf,
  PencilSimple,
  Check,
  X,
  FileText,
  Spinner as Loader2,
} from "@phosphor-icons/react";
import { SpheraIcon } from "@/components/ui/sphera-icon";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { updateSphere, getFullUrl } from "@/services/api";
import { useToast } from "@/hooks/use-toast";

interface ProjectBriefCardProps {
  sphereId: string;
  projectDeadline?: string | null;
  projectBrief?: string;
  expectedFormat?: string;
  pinnedRubricFile?: { id: number; title: string; file_url: string; file_type?: string } | null;
  canEdit: boolean;
  onUpdated: () => void;
  onOpenSpheraKickoff?: () => void;
}

export function ProjectBriefCard({
  sphereId,
  projectDeadline,
  projectBrief = "",
  expectedFormat = "",
  pinnedRubricFile,
  canEdit,
  onUpdated,
  onOpenSpheraKickoff,
}: ProjectBriefCardProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [draftDeadline, setDraftDeadline] = useState(
    projectDeadline ? new Date(projectDeadline).toISOString().slice(0, 10) : ""
  );
  const [draftFormat, setDraftFormat] = useState(expectedFormat);
  const [draftBrief, setDraftBrief] = useState(projectBrief);

  const startEdit = () => {
    setDraftDeadline(projectDeadline ? new Date(projectDeadline).toISOString().slice(0, 10) : "");
    setDraftFormat(expectedFormat || "");
    setDraftBrief(projectBrief || "");
    setEditing(true);
  };

  const handleSave = async () => {
    setSaving(true);
    const nextDeadline = draftDeadline ? new Date(draftDeadline).toISOString() : null;
    const nextFormat = draftFormat.trim();
    const nextBrief = draftBrief.trim();
    const prevOverview = queryClient.getQueryData<Record<string, unknown>>(["sphere-overview", sphereId]);

    // 0ms optimistic update in overview cache
    queryClient.setQueryData<Record<string, unknown> | undefined>(
      ["sphere-overview", sphereId],
      (old) =>
        old
          ? {
              ...old,
              project_deadline: nextDeadline,
              expected_format: nextFormat,
              project_brief: nextBrief,
            }
          : old
    );
    setEditing(false);

    try {
      await updateSphere(sphereId, {
        project_deadline: nextDeadline,
        expected_format: nextFormat,
        project_brief: nextBrief,
      });
      onUpdated();
      toast({ title: "Cadrage mis à jour", description: "Les consignes restent épinglées pour toute l'équipe." });
    } catch (e: unknown) {
      if (prevOverview) queryClient.setQueryData(["sphere-overview", sphereId], prevOverview);
      setEditing(true);
      toast({
        title: "Erreur",
        description: (e instanceof Error ? e.message : "") || "Impossible de mettre à jour le cadrage.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const daysLeft = projectDeadline
    ? Math.ceil((new Date(projectDeadline).getTime() - Date.now()) / (24 * 60 * 60 * 1000))
    : null;

  const countdownBadge =
    daysLeft === null
      ? null
      : daysLeft < 0
      ? { label: `Échéance dépassée (${Math.abs(daysLeft)}j)`, cls: "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30" }
      : daysLeft <= 2
      ? { label: daysLeft === 0 ? "Rendu aujourd'hui !" : `J-${daysLeft} · Dernière ligne droite`, cls: "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30" }
      : daysLeft <= 7
      ? { label: `J-${daysLeft} avant rendu`, cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30" }
      : { label: `J-${daysLeft} avant rendu`, cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" };

  const isEmpty = !projectBrief && !expectedFormat && !projectDeadline && !pinnedRubricFile;

  return (
    <div className="bg-card border border-border rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="h-7 w-7 rounded-lg bg-muted flex items-center justify-center text-foreground">
            <Pin className="h-4 w-4" weight="fill" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground">Cadrage & Consignes épinglées</h3>
            <p className="text-[11px] text-muted-foreground">Sujet, format et date limite — toujours accessibles en 1 clic</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {countdownBadge && (
            <Badge variant="outline" className={`text-xs gap-1 font-semibold ${countdownBadge.cls}`}>
              <Clock className="h-3.5 w-3.5" />
              {countdownBadge.label}
            </Badge>
          )}
          {!editing && canEdit && (
            <Button variant="ghost" size="sm" className="h-7 text-xs gap-1" onClick={startEdit}>
              <PencilSimple className="h-3.5 w-3.5" />
              Modifier
            </Button>
          )}
        </div>
      </div>

      {editing ? (
        <div className="space-y-3 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="brief-deadline" className="text-xs">Date limite officielle</Label>
              <Input
                id="brief-deadline"
                type="date"
                value={draftDeadline}
                onChange={(e) => setDraftDeadline(e.target.value)}
                className="mt-1 h-8 text-xs"
              />
            </div>
            <div>
              <Label htmlFor="brief-format" className="text-xs">Format attendu</Label>
              <Input
                id="brief-format"
                value={draftFormat}
                onChange={(e) => setDraftFormat(e.target.value)}
                placeholder="Ex : Rapport PDF 15 pages + Slides 10 min"
                className="mt-1 h-8 text-xs"
              />
            </div>
          </div>
          <div>
            <Label htmlFor="brief-text" className="text-xs">Sujet, consignes et grille d'évaluation</Label>
            <Textarea
              id="brief-text"
              value={draftBrief}
              onChange={(e) => setDraftBrief(e.target.value)}
              placeholder="Collez les consignes clés du professeur, les critères de notation et contraintes..."
              rows={4}
              className="mt-1 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" className="h-8 text-xs gap-1" onClick={() => setEditing(false)} disabled={saving}>
              <X className="h-3.5 w-3.5" /> Annuler
            </Button>
            <Button size="sm" className="h-8 text-xs gap-1" onClick={() => void handleSave()} disabled={saving}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              Enregistrer
            </Button>
          </div>
        </div>
      ) : isEmpty ? (
        <div className="rounded-xl border border-dashed border-border/70 bg-muted/20 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-foreground">Aucun cadrage défini pour le moment</p>
            <p className="text-xs text-muted-foreground">
              Ajoute la date de rendu, le format attendu et le sujet — ou laisse Sphera tout extraire depuis le PDF du prof.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {canEdit && (
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={startEdit}>
                Renseigner
              </Button>
            )}
            {onOpenSpheraKickoff && (
              <Button
                size="sm"
                className="h-8 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white transition-all"
                onClick={onOpenSpheraKickoff}
              >
                <SpheraIcon size="xs" />
                Auto-cadrer avec Sphera
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {projectDeadline && (
              <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-muted/60 border border-border/50">
                <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-muted-foreground">Rendu :</span>
                <strong className="text-foreground">
                  {new Date(projectDeadline).toLocaleDateString("fr-FR", {
                    weekday: "short",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </strong>
              </span>
            )}
            {expectedFormat && (
              <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-muted/60 border border-border/50">
                <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-muted-foreground">Format :</span>
                <strong className="text-foreground">{expectedFormat}</strong>
              </span>
            )}
            {pinnedRubricFile && (
              <a
                href={getFullUrl(pinnedRubricFile.file_url)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-red-500/10 border border-red-500/25 text-red-700 dark:text-red-400 hover:bg-red-500/15 transition-colors font-medium"
              >
                <FilePdf className="h-3.5 w-3.5" weight="fill" />
                Grille / Sujet : {pinnedRubricFile.title}
              </a>
            )}
          </div>
          {projectBrief && (
            <p className="text-xs sm:text-sm text-foreground/90 whitespace-pre-wrap leading-relaxed bg-muted/25 rounded-xl p-3 border border-border/40">
              {projectBrief}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
