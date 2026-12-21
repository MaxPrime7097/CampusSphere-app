import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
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
  const queryClient = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const patchMilestoneCaches = (updater: (list: MilestoneItem[]) => MilestoneItem[]) => {
    queryClient.setQueryData<Record<string, unknown> | undefined>(
      ["sphere-overview", sphereId],
      (old) =>
        old
          ? {
              ...old,
              milestones: updater(Array.isArray(old.milestones) ? (old.milestones as MilestoneItem[]) : []),
            }
          : old
    );
    queryClient.setQueryData<MilestoneItem[] | undefined>(
      ["sphere-milestones", sphereId],
      (old) => (old ? updater(old) : old)
    );
  };

  const deadlineMs = projectDeadline ? new Date(projectDeadline).getTime() : null;

  const isTooCloseToDeadline = (msDue?: string | null) => {
    if (!msDue || !deadlineMs) return false;
    const diffHours = (deadlineMs - new Date(msDue).getTime()) / (60 * 60 * 1000);
    return diffHours < 48;
  };

  const handleAdd = async () => {
    const trimmed = title.trim();
    if (!trimmed || submitting) return;
    const dueIso = dueDate ? new Date(dueDate).toISOString() : null;
    const tempId = -Date.now();
    const prevOverview = queryClient.getQueryData<Record<string, unknown>>(["sphere-overview", sphereId]);
    const prevMilestones = queryClient.getQueryData<MilestoneItem[]>(["sphere-milestones", sphereId]);

    setSubmitting(true);
    setTitle("");
    setDueDate("");
    setShowAdd(false);

    // 0ms optimistic append
    patchMilestoneCaches((list) => [
      ...list,
      { id: tempId, title: trimmed, due_date: dueIso, status: "todo", total_tasks: 0, done_tasks: 0, progression: 0 },
    ]);

    try {
      const created = await createSphereMilestone(sphereId, {
        title: trimmed,
        due_date: dueIso,
      });
      if (created && typeof created === "object") {
        patchMilestoneCaches((list) =>
          list.map((m) => (m.id === tempId ? (created as MilestoneItem) : m))
        );
      }
      onChanged();
      toast({ title: "Jalon ajouté" });
    } catch (e: unknown) {
      if (prevOverview) queryClient.setQueryData(["sphere-overview", sphereId], prevOverview);
      if (prevMilestones) queryClient.setQueryData(["sphere-milestones", sphereId], prevMilestones);
      setTitle(trimmed);
      setShowAdd(true);
      toast({ title: "Erreur", description: (e instanceof Error ? e.message : "") || "Impossible d'ajouter le jalon.", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCycleStatus = async (m: MilestoneItem) => {
    const nextStatus: MilestoneItem["status"] =
      m.status === "todo" ? "in_progress" : m.status === "in_progress" ? "done" : "todo";
    const prevOverview = queryClient.getQueryData<Record<string, unknown>>(["sphere-overview", sphereId]);
    const prevMilestones = queryClient.getQueryData<MilestoneItem[]>(["sphere-milestones", sphereId]);

    // 0ms optimistic status cycle
    patchMilestoneCaches((list) =>
      list.map((item) => (item.id === m.id ? { ...item, status: nextStatus } : item))
    );

    try {
      await updateSphereMilestone(sphereId, m.id, { status: nextStatus });
    } catch (e: unknown) {
      if (prevOverview) queryClient.setQueryData(["sphere-overview", sphereId], prevOverview);
      if (prevMilestones) queryClient.setQueryData(["sphere-milestones", sphereId], prevMilestones);
      toast({ title: "Erreur", description: (e instanceof Error ? e.message : "") || "Mise à jour impossible.", variant: "destructive" });
    }
  };

  const handleDelete = async (m: MilestoneItem) => {
    const prevOverview = queryClient.getQueryData<Record<string, unknown>>(["sphere-overview", sphereId]);
    const prevMilestones = queryClient.getQueryData<MilestoneItem[]>(["sphere-milestones", sphereId]);

    // 0ms optimistic delete
    patchMilestoneCaches((list) => list.filter((item) => item.id !== m.id));

    try {
      await deleteSphereMilestone(sphereId, m.id);
      toast({ title: "Jalon supprimé" });
    } catch (e: unknown) {
      if (prevOverview) queryClient.setQueryData(["sphere-overview", sphereId], prevOverview);
      if (prevMilestones) queryClient.setQueryData(["sphere-milestones", sphereId], prevMilestones);
      toast({ title: "Erreur", description: (e instanceof Error ? e.message : "") || "Suppression impossible.", variant: "destructive" });
    }
  };

  const fmt = (d?: string | null) =>
    d ? new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" }) : null;

  return (
    <div className="bg-card border rounded-xl p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Flag className="h-4 w-4 text-foreground" weight="fill" />
            <h3 className="font-semibold text-sm">Jalons du projet</h3>
            {milestones.length > 0 && (
              <Badge variant="secondary" className="text-[10px]">
                {milestones.filter((m) => m.status === "done").length}/{milestones.length}
              </Badge>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Cliquez sur une étape pour faire avancer son statut (À faire → En cours → Terminé).
          </p>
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
        <div className="text-center py-4 space-y-2 border border-dashed rounded-xl">
          <p className="text-xs text-muted-foreground px-3">
            Découpez le projet en 4-5 étapes clés avec des dates internes (au moins 48h avant le rendu).
          </p>
          <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => setShowAdd(true)}>
            <Plus className="h-3.5 w-3.5" /> Ajouter un premier jalon
          </Button>
        </div>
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
                    onClick={() => void handleCycleStatus(m)}
                    className="flex items-start gap-2 text-left min-w-0 flex-1 group active:scale-[0.99] transition-transform"
                    title="Cliquer pour changer le statut (À faire -> En cours -> Terminé)"
                  >
                    {done ? (
                      <CheckCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" weight="fill" />
                    ) : inProgress ? (
                      <Clock className="h-4 w-4 text-primary mt-0.5 shrink-0" weight="fill" />
                    ) : (
                      <Circle className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0 group-hover:text-foreground" />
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
                      className="h-6 w-6 text-muted-foreground hover:text-destructive active:scale-95 transition-all"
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
