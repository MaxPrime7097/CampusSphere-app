import { useState } from "react";
import {
  Flag,
  Plus,
  CheckCircle,
  Circle,
  Clock,
  Trash,
  Warning,
  Spinner as Loader2,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  createSphereMilestone,
  updateSphereMilestone,
  deleteSphereMilestone,
} from "@/services/api";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export interface MilestoneItem {
  id: number;
  title: string;
  description?: string;
  due_date?: string | null;
  status: "todo" | "in_progress" | "done";
  total_tasks?: number;
  done_tasks?: number;
  progression?: number;
}

interface ProjectMilestonesCardProps {
  sphereId: string;
  milestones: MilestoneItem[];
  projectDeadline?: string | null;
  onChanged: () => void;
  onOpenKanban?: () => void;
}

const PRESET_MILESTONES = [
  "Recherche & bibliographie",
  "Plan détaillé validé",
  "Rédaction / Développement",
  "Relecture & mise en page (J-2)",
  "Slides & répétition soutenance",
];

export function ProjectMilestonesCard({
  sphereId,
  milestones,
  projectDeadline,
  onChanged,
  onOpenKanban,
}: ProjectMilestonesCardProps) {
  const { toast } = useToast();
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const deadlineMs = projectDeadline ? new Date(projectDeadline).getTime() : null;

  const isTooCloseToDeadline = (msDue?: string | null) => {
    if (!msDue || !deadlineMs) return false;
    const diffHours = (deadlineMs - new Date(msDue).getTime()) / (60 * 60 * 1000);
    return diffHours < 48;
  };

  const handleAdd = async () => {
    if (!title.trim() || submitting) return;
    setSubmitting(true);
    try {
      await createSphereMilestone(sphereId, {
        title: title.trim(),
        due_date: dueDate ? new Date(dueDate).toISOString() : null,
      });
      setTitle("");
      setDueDate("");
      setShowAdd(false);
      onChanged();
      toast({ title: "Jalon ajouté" });
    } catch (e: unknown) {
      toast({ title: "Erreur", description: (e instanceof Error ? e.message : "") || "Impossible d'ajouter le jalon.", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCycleStatus = async (m: MilestoneItem) => {
    setBusyId(m.id);
    const nextStatus: MilestoneItem["status"] =
      m.status === "todo" ? "in_progress" : m.status === "in_progress" ? "done" : "todo";
    try {
      await updateSphereMilestone(sphereId, m.id, { status: nextStatus });
      onChanged();
    } catch (e: unknown) {
      toast({ title: "Erreur", description: (e instanceof Error ? e.message : "") || "Mise à jour impossible.", variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (m: MilestoneItem) => {
    setBusyId(m.id);
    try {
      await deleteSphereMilestone(sphereId, m.id);
      onChanged();
      toast({ title: "Jalon supprimé" });
    } catch (e: unknown) {
      toast({ title: "Erreur", description: (e instanceof Error ? e.message : "") || "Suppression impossible.", variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  const fmt = (d?: string | null) =>
    d ? new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" }) : null;

  return (
    <div className="bg-card border rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Flag className="h-4 w-4 text-violet-500" weight="fill" />
          <h3 className="font-semibold text-sm">Jalons du projet (Milestones)</h3>
          {milestones.length > 0 && (
            <Badge variant="secondary" className="text-[10px]">
              {milestones.filter((m) => m.status === "done").length}/{milestones.length}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {onOpenKanban && (
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={onOpenKanban}>
              Kanban
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs gap-1"
            onClick={() => setShowAdd((v) => !v)}
          >
            <Plus className="h-3.5 w-3.5" /> Jalon
          </Button>
        </div>
      </div>

      {showAdd && (
        <div className="p-3 rounded-xl border bg-muted/20 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <Input
              placeholder="Ex : Rédaction partie 1..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="sm:col-span-2 h-8 text-xs"
            />
            <Input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="h-8 text-xs"
              title="Date limite interne (visez au moins 48h avant le rendu)"
            />
          </div>
          <div className="flex flex-wrap gap-1">
            {PRESET_MILESTONES.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setTitle(preset)}
                className="text-[10px] px-2 py-0.5 rounded-full border border-border/60 bg-background hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                + {preset}
              </button>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setShowAdd(false)}>
              Annuler
            </Button>
            <Button size="sm" className="h-7 text-xs gap-1" onClick={() => void handleAdd()} disabled={!title.trim() || submitting}>
              {submitting && <Loader2 className="h-3 w-3 animate-spin" />}
              Ajouter
            </Button>
          </div>
        </div>
      )}

      {milestones.length === 0 ? (
        <p className="text-xs text-muted-foreground text-center py-5">
          Découpe le projet en 4-5 grandes étapes avec des dates internes (au moins 48h avant le rendu officiel).
        </p>
      ) : (
        <div className="space-y-2">
          {milestones.map((m) => {
            const done = m.status === "done";
            const inProgress = m.status === "in_progress";
            const tight = !done && isTooCloseToDeadline(m.due_date);
            return (
              <div
                key={m.id}
                className={cn(
                  "p-3 rounded-xl border transition-colors flex flex-col gap-2",
                  done ? "bg-emerald-500/5 border-emerald-500/20" : "bg-background/60 border-border/60"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    disabled={busyId === m.id}
                    onClick={() => void handleCycleStatus(m)}
                    className="flex items-start gap-2 text-left min-w-0 flex-1 group"
                    title="Cliquer pour changer le statut (À faire -> En cours -> Terminé)"
                  >
                    {done ? (
                      <CheckCircle className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" weight="fill" />
                    ) : inProgress ? (
                      <Clock className="h-4 w-4 text-blue-500 mt-0.5 shrink-0" weight="fill" />
                    ) : (
                      <Circle className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0 group-hover:text-primary" />
                    )}
                    <div className="min-w-0">
                      <p className={cn("text-xs sm:text-sm font-medium truncate", done && "line-through text-muted-foreground")}>
                        {m.title}
                      </p>
                      {m.description && (
                        <p className="text-[11px] text-muted-foreground line-clamp-1">{m.description}</p>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {tight && (
                      <Badge variant="outline" className="text-[10px] border-amber-500/40 text-amber-600 bg-amber-500/10 gap-0.5">
                        <Warning className="h-3 w-3" /> &lt; 48h du rendu
                      </Badge>
                    )}
                    {m.due_date && (
                      <span className="text-[11px] text-muted-foreground font-medium">{fmt(m.due_date)}</span>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-muted-foreground hover:text-destructive"
                      disabled={busyId === m.id}
                      onClick={() => void handleDelete(m)}
                      title="Supprimer le jalon"
                    >
                      <Trash className="h-3 w-3" />
                    </Button>
                  </div>
                </div>

                {(m.total_tasks ?? 0) > 0 && (
                  <div className="flex items-center gap-2 pl-6">
                    <Progress value={m.progression ?? 0} className="h-1.5 flex-1" />
                    <span className="text-[10px] text-muted-foreground shrink-0">
                      {m.done_tasks ?? 0}/{m.total_tasks} tâches
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
