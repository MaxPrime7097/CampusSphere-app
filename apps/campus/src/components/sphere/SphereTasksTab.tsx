import { Suspense, lazy, useState, useMemo } from "react";
import { Plus, Shield, WarningCircle as AlertCircle, Spinner as Loader2, CheckCircle, HandPalm, Flag, User } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { KanbanBoard, type KanbanTask, type KanbanStatus } from "@/components/kanban/KanbanBoard";
import ModalLoadingFallback from "@/components/shared/ModalLoadingFallback";
import { openVerificationModal } from "@/lib/events";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const CreateTaskModal = lazy(() =>
  import("@/components/modals/CreateTaskModal").then((module) => ({
    default: module.CreateTaskModal,
  }))
);

interface SphereTasksTabProps {
  sphereId: string;
  hasKanban: boolean;
  taskState: "ready" | "forbidden" | "server_error";
  tasks: KanbanTask[];
  milestones?: Array<{ id: number; title: string }>;
  currentUserId?: string | null;
  onTasksChange: (tasks: KanbanTask[]) => void;
  onDeleteTask: (taskId: string) => void;
  canModerate: boolean;
  isVerifiedUser: boolean;
  members: any[];
  onTaskCreated: () => void;
}

export function SphereTasksTab({
  sphereId,
  hasKanban,
  taskState,
  tasks,
  milestones = [],
  currentUserId,
  onTasksChange,
  onDeleteTask,
  canModerate,
  isVerifiedUser,
  members,
  onTaskCreated,
}: SphereTasksTabProps) {
  const { toast } = useToast();
  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false);
  const [createTaskColumn, setCreateTaskColumn] = useState<KanbanStatus>("todo");
  const [isSyncing, setIsSyncing] = useState(false);
  const [recentTaskSuccess, setRecentTaskSuccess] = useState<string | null>(null);
  const [quickFilter, setQuickFilter] = useState<"all" | "blocked" | "mine">("all");
  const [milestoneFilter, setMilestoneFilter] = useState<string>("all");

  const blockedCount = useMemo(
    () => tasks.filter((t) => Boolean(t.is_blocked) && !t.is_completed && t.kanban_status !== "done").length,
    [tasks]
  );

  const visibleTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (quickFilter === "blocked" && !(t.is_blocked && !t.is_completed && t.kanban_status !== "done")) {
        return false;
      }
      if (quickFilter === "mine") {
        const assigneeId = t.assigned_to_info?.id ? String(t.assigned_to_info.id) : null;
        if (!currentUserId || assigneeId !== String(currentUserId)) return false;
      }
      if (milestoneFilter !== "all" && String(t.milestone_id ?? "") !== milestoneFilter) {
        return false;
      }
      return true;
    });
  }, [tasks, quickFilter, milestoneFilter, currentUserId]);

  const handleTaskCreatedInternal = async (createdTask?: any) => {
    setIsSyncing(true);
    const title = createdTask?.title || "Nouvelle tâche";
    setRecentTaskSuccess(title);
    try {
      await onTaskCreated();
    } finally {
      setTimeout(() => setIsSyncing(false), 800);
      setTimeout(() => setRecentTaskSuccess(null), 4500);
    }
  };

  const handleOpenCreateTask = (col: KanbanStatus = "todo") => {
    if (!isVerifiedUser) {
      toast({
        title: "Compte non certifié",
        description: "Votre période d'accès découverte de 24h a expiré. Certifiez votre compte pour créer des tâches.",
        variant: "destructive",
        action: (
          <Button variant="outline" size="sm" onClick={() => openVerificationModal()}>
            Vérifier
          </Button>
        ),
      });
      return;
    }
    setCreateTaskColumn(col);
    setIsCreateTaskOpen(true);
  };

  if (!hasKanban) {
    return (
      <div className="text-center py-12 text-muted-foreground text-sm">
        Le Kanban n'est pas disponible pour ce type de sphère.
      </div>
    );
  }

  return (
    <div className="mt-4">
      <div className="flex justify-between items-start sm:items-center gap-2 bg-card p-3 md:p-4 rounded-lg border mb-4">
        <div>
          <h3 className="font-bold flex items-center gap-2">
            <span>Tableau Kanban</span>
            <span className="text-xs font-normal text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
              {tasks.length}
            </span>
            {isSyncing && <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />}
          </h3>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Déplacez les cartes au fil de l'avancement ou cliquez sur la main pour signaler un blocage.
          </p>
        </div>
        <Button
          size="sm"
          className="bg-secondary text-secondary-foreground hover:bg-muted border border-border/60"
          onClick={() => handleOpenCreateTask("todo")}
        >
          <Plus className="mr-1 h-4 w-4" /> Tâche
        </Button>
        {isCreateTaskOpen && (
          <Suspense fallback={<ModalLoadingFallback />}>
            <CreateTaskModal
              open={isCreateTaskOpen}
              onOpenChange={setIsCreateTaskOpen}
              onTaskCreated={handleTaskCreatedInternal}
              sphereId={sphereId}
              sphereMembers={members}
              milestones={milestones}
              initialStatus={createTaskColumn}
            />
          </Suspense>
        )}
      </div>

      {isSyncing && (
        <div className="mb-4 p-3 border border-primary/40 bg-primary/5 rounded-xl flex items-center gap-3 text-xs sm:text-sm text-primary font-medium animate-pulse">
          <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />
          <span>Création & enregistrement de la tâche... Synchronisation du Kanban.</span>
        </div>
      )}

      {!isSyncing && recentTaskSuccess && (
        <div className="mb-4 p-3 border border-emerald-500/40 bg-emerald-500/10 rounded-xl flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-400 font-medium">
          <span className="flex items-center gap-2">
            <CheckCircle className="h-4 w-4 shrink-0" />
            Tâche &quot;{recentTaskSuccess}&quot; ajoutée avec succès au tableau !
          </span>
          <button
            type="button"
            onClick={() => setRecentTaskSuccess(null)}
            className="text-muted-foreground hover:text-foreground text-xs p-1"
          >
            ✕
          </button>
        </div>
      )}

      {taskState === "forbidden" && (
        <EmptyState
          icon={Shield}
          title="Accès restreint"
          description="Vous devez être membre actif pour voir les tâches de cette sphère."
        />
      )}

      {taskState === "server_error" && (
        <EmptyState
          icon={AlertCircle}
          title="Erreur"
          description="Impossible de charger les tâches."
        />
      )}

      {taskState === "ready" && (
        <div className="space-y-3">
          {/* Quick filter bar */}
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={quickFilter === "all" ? "default" : "outline"}
              className="h-7 text-xs rounded-full px-3"
              onClick={() => setQuickFilter("all")}
            >
              Toutes ({tasks.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={quickFilter === "blocked" ? "destructive" : "outline"}
              className={cn(
                "h-7 text-xs rounded-full px-3 gap-1",
                blockedCount > 0 && quickFilter !== "blocked" && "border-red-500/40 text-red-600"
              )}
              onClick={() => setQuickFilter("blocked")}
            >
              <HandPalm className="h-3.5 w-3.5" />
              Bloquées ({blockedCount})
            </Button>
            {currentUserId && (
              <Button
                type="button"
                size="sm"
                variant={quickFilter === "mine" ? "default" : "outline"}
                className="h-7 text-xs rounded-full px-3 gap-1"
                onClick={() => setQuickFilter("mine")}
              >
                <User className="h-3.5 w-3.5" />
                Mes tâches
              </Button>
            )}
            {milestones.length > 0 && (
              <div className="flex items-center gap-1 ml-auto">
                <Flag className="h-3.5 w-3.5 text-muted-foreground" />
                <select
                  value={milestoneFilter}
                  onChange={(e) => setMilestoneFilter(e.target.value)}
                  className="h-7 text-xs rounded-full border border-border bg-background px-2.5 text-foreground"
                >
                  <option value="all">Tous les jalons</option>
                  {milestones.map((ms) => (
                    <option key={ms.id} value={String(ms.id)}>
                      {ms.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="-mx-4 md:mx-0 overflow-x-auto">
            <div className="px-4 md:px-0 min-w-0">
              <KanbanBoard
                tasks={visibleTasks}
                onTasksChange={onTasksChange}
                onCreateTask={(col) => handleOpenCreateTask(col)}
                onDeleteTask={onDeleteTask}
                canModerate={canModerate}
                members={members}
                currentUserId={currentUserId}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
