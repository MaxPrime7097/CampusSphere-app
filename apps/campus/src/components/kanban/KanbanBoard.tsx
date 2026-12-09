import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { moveTask, toggleTaskBlock, updateTask } from "@/services/api";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Calendar, Warning as AlertTriangle, DotsSixVertical as GripVertical, Plus, CaretDown as ChevronDown, CaretRight as ChevronRight, X, HandPalm, Flag, UserPlus, UserMinus, Check } from "@phosphor-icons/react";
import { useToast } from "@/hooks/use-toast";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

export type KanbanStatus = "todo" | "in_progress" | "review" | "done";

export interface KanbanTask {
  id: string;
  title: string;
  kanban_status: KanbanStatus;
  priority: "low" | "medium" | "high";
  due_date?: string | null;
  is_completed: boolean;
  isCompleted?: boolean;
  impact_points?: number;
  impactPoints?: number;
  assigned_to_info?: any;
  assignedTo?: string;
  assignedToAvatar?: string | null;
  is_overdue?: boolean;
  isOverdue?: boolean;
  is_blocked?: boolean;
  blocked_reason?: string;
  milestone_id?: number | null;
  milestone_title?: string | null;
}

export interface KanbanMemberOption {
  id: string;
  userId?: string;
  name: string;
  username?: string;
  avatar?: string | null;
  projectRole?: string;
}

interface KanbanBoardProps {
  tasks: KanbanTask[];
  onTasksChange: (tasks: KanbanTask[]) => void;
  onCreateTask?: (col: KanbanStatus) => void;
  onDeleteTask?: (taskId: string) => void;
  canModerate?: boolean;
  members?: KanbanMemberOption[];
  currentUserId?: string | null;
}

const COLS: { id: KanbanStatus; label: string; color: string; bg: string; border: string }[] = [
  { id: "todo",        label: "À faire",  color: "text-slate-600",  bg: "bg-slate-50 dark:bg-slate-900/40",  border: "border-slate-200 dark:border-slate-700" },
  { id: "in_progress", label: "En cours", color: "text-blue-600",   bg: "bg-blue-50 dark:bg-blue-900/20",    border: "border-blue-200 dark:border-blue-800"   },
  { id: "review",      label: "Révision", color: "text-amber-600",  bg: "bg-amber-50 dark:bg-amber-900/20",  border: "border-amber-200 dark:border-amber-800" },
  { id: "done",        label: "Terminé",  color: "text-green-600",  bg: "bg-green-50 dark:bg-green-900/20",  border: "border-green-200 dark:border-green-800" },
];

const PRIORITY: Record<string, { label: string; cls: string }> = {
  high:   { label: "Haute",   cls: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400" },
  medium: { label: "Moyenne", cls: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" },
  low:    { label: "Basse",   cls: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400" },
};

function TaskCard({ task, col, draggingId, loading, onDragStart, onDragEnd, onMove, onDelete, onToggleBlock, onAssign, members = [], currentUserId, canModerate }: {
  task: KanbanTask; col: typeof COLS[0];
  draggingId: string | null; loading: Record<string, boolean>;
  onDragStart: () => void; onDragEnd: () => void;
  onMove?: (taskId: string, target: KanbanStatus) => void;
  onDelete?: (taskId: string) => void;
  onToggleBlock?: (task: KanbanTask) => void;
  onAssign?: (task: KanbanTask, member: KanbanMemberOption | null) => void;
  members?: KanbanMemberOption[];
  currentUserId?: string | null;
  canModerate?: boolean;
}) {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const overdue = (task.is_overdue || task.isOverdue) && col.id !== "done";
  const blocked = Boolean(task.is_blocked) && col.id !== "done";
  const assignedUserId = task.assigned_to_info?.id ? String(task.assigned_to_info.id) : null;
  const rawName = task.assigned_to_info?.name || task.assigned_to_info?.full_name || task.assignedTo || null;
  const name = rawName && rawName !== "Non assigné" ? rawName : null;
  const avatar = task.assigned_to_info?.avatar || task.assignedToAvatar || null;
  const pri = PRIORITY[task.priority] || PRIORITY.medium;
  const fmt = (d?: string | null) => d ? new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" }) : null;
  const currentMemberOption = currentUserId
    ? members.find((m) => String(m.userId || m.id) === String(currentUserId))
    : undefined;
  const canSelfClaim = Boolean(currentMemberOption && !assignedUserId);
  const canSelfRelease = Boolean(currentUserId && assignedUserId === String(currentUserId));
  const canOpenAssignMenu = Boolean(onAssign && members.length > 0 && (canModerate || canSelfClaim || canSelfRelease));

  const colIdx = COLS.findIndex(c => c.id === col.id);
  const nextCol = COLS[colIdx + 1]?.id;
  const prevCol = COLS[colIdx - 1]?.id;

  return (
    <div
      draggable={!isMobile}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={cn(
        "bg-card rounded-lg border p-2.5 shadow-sm hover:shadow-md transition-all group",
        !isMobile && "cursor-grab active:cursor-grabbing",
        draggingId === task.id && "opacity-40 scale-95",
        loading[task.id] && "opacity-60 pointer-events-none",
        blocked
          ? "border-red-500/70 bg-red-500/5 ring-1 ring-red-500/20"
          : overdue && "border-red-300 dark:border-red-800"
      )}
    >
      <div className="flex items-start justify-between gap-1.5 mb-1.5">
        <div className="flex items-start gap-1.5 min-w-0 flex-1">
          {!isMobile && <GripVertical className="h-3.5 w-3.5 text-muted-foreground/30 mt-0.5 flex-shrink-0 group-hover:text-muted-foreground/60" />}
          <p className={cn("text-sm font-medium leading-snug flex-1 break-words", col.id === "done" && "line-through text-muted-foreground")}>
            {task.title}
          </p>
        </div>

        <div className="flex items-center gap-0.5 flex-shrink-0">
          {col.id !== "done" && onToggleBlock && (
            <Button
              variant="ghost"
              size="icon"
              title={blocked ? "Lever le blocage" : "Signaler un blocage (besoin d'aide)"}
              className={cn(
                "h-6 w-6 p-0 flex-shrink-0",
                blocked
                  ? "text-red-600 bg-red-500/15 hover:bg-red-500/25"
                  : !isMobile
                  ? "text-muted-foreground hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity"
                  : "text-muted-foreground opacity-60 hover:opacity-100"
              )}
              onClick={(e) => {
                e.stopPropagation();
                onToggleBlock(task);
              }}
            >
              <HandPalm className="h-3.5 w-3.5" weight={blocked ? "fill" : "regular"} />
            </Button>
          )}
          {onDelete && (
            <Button
              variant="ghost"
              size="icon"
              title="Supprimer la tâche"
              className={cn(
                "h-6 w-6 p-0 text-muted-foreground hover:text-destructive flex-shrink-0",
                !isMobile ? "opacity-0 group-hover:opacity-100 transition-opacity" : "opacity-40 hover:opacity-100"
              )}
              onClick={(e) => {
                e.stopPropagation();
                if (window.confirm("Supprimer cette tâche ?")) {
                  onDelete(task.id);
                }
              }}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {blocked && (
        <div className="mb-2 rounded-md bg-red-500/10 border border-red-500/25 px-2 py-1 text-[10px] text-red-700 dark:text-red-300 flex items-start gap-1">
          <HandPalm className="h-3 w-3 shrink-0 mt-0.5" weight="fill" />
          <span className="leading-snug">
            <strong>Bloqué</strong>{task.blocked_reason ? ` : ${task.blocked_reason}` : " · Besoin d'aide"}
          </span>
        </div>
      )}

      <div className="flex flex-wrap gap-1 mb-2">
        <span className={cn("text-[10px] font-medium px-1.5 py-0.5 rounded-full", pri.cls)}>{pri.label}</span>
        {task.milestone_title && (
          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-muted text-foreground/80 border border-border/60 flex items-center gap-0.5 max-w-[140px] truncate">
            <Flag className="h-2.5 w-2.5 shrink-0 text-muted-foreground" />
            <span className="truncate">{task.milestone_title}</span>
          </span>
        )}
        {overdue && (
          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 flex items-center gap-0.5">
            <AlertTriangle className="h-2.5 w-2.5" />En retard
          </span>
        )}
      </div>
      <div className="flex items-center justify-between gap-1">
        {canOpenAssignMenu ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-1.5 min-w-0 rounded-full px-1.5 py-0.5 -ml-1 hover:bg-muted transition-colors text-left active:scale-[0.98]"
                title={name ? `Assigné à ${name} — cliquer pour changer` : "Assigner cette tâche"}
              >
                {name ? (
                  <>
                    <Avatar className="h-5 w-5 flex-shrink-0">
                      <AvatarImage src={avatar ?? undefined} />
                      <AvatarFallback className="text-[9px]">{name.slice(0, 1).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <span className="text-[10px] text-foreground/80 font-medium truncate max-w-[95px]">{name}</span>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground font-medium border border-dashed border-border rounded-full px-2 py-0.5">
                    <UserPlus className="h-3 w-3" />
                    Assigner
                  </span>
                )}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-52 p-1" onClick={(e) => e.stopPropagation()}>
              {currentMemberOption && assignedUserId !== String(currentUserId) && (
                <>
                  <DropdownMenuItem
                    onClick={() => onAssign?.(task, currentMemberOption)}
                    className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 gap-2 cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Je prends cette tâche
                  </DropdownMenuItem>
                  {canModerate && <DropdownMenuSeparator />}
                </>
              )}
              {canModerate &&
                members.map((m) => {
                  const mUid = String(m.userId || m.id);
                  const isAssigned = assignedUserId === mUid;
                  return (
                    <DropdownMenuItem
                      key={m.id}
                      onClick={() => onAssign?.(task, m)}
                      className="text-xs gap-2 cursor-pointer justify-between"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar className="h-5 w-5 shrink-0">
                          <AvatarImage src={m.avatar ?? undefined} />
                          <AvatarFallback className="text-[9px]">{m.name.slice(0, 1).toUpperCase()}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate font-medium leading-tight">{m.name}</p>
                          {m.projectRole && (
                            <p className="text-[10px] text-muted-foreground truncate">{m.projectRole}</p>
                          )}
                        </div>
                      </div>
                      {isAssigned && <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />}
                    </DropdownMenuItem>
                  );
                })}
              {assignedUserId && (canModerate || canSelfRelease) && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => onAssign?.(task, null)}
                    className="text-xs text-muted-foreground gap-2 cursor-pointer"
                  >
                    <UserMinus className="h-3.5 w-3.5" />
                    Retirer l'assignation
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : name ? (
          <div
            className="flex items-center gap-1 min-w-0 cursor-pointer hover:opacity-80 transition-opacity"
            onClick={(e) => {
              e.stopPropagation();
              const username = task.assigned_to_info?.username;
              if (username) navigate(`/profile/${username}`);
            }}
          >
            <Avatar className="h-5 w-5 flex-shrink-0">
              <AvatarImage src={avatar ?? undefined} />
              <AvatarFallback className="text-[9px]">{name.slice(0, 1).toUpperCase()}</AvatarFallback>
            </Avatar>
            <span className="text-[10px] text-muted-foreground truncate max-w-[80px]">{name}</span>
          </div>
        ) : (
          <span className="text-[10px] text-muted-foreground/70">Non assigné</span>
        )}

        <div className="flex items-center gap-1.5 flex-shrink-0 ml-auto">
          {task.due_date && (
            <span className={cn("text-[10px] flex items-center gap-0.5", overdue ? "text-red-500" : "text-muted-foreground")}>
              <Calendar className="h-2.5 w-2.5" />{fmt(task.due_date)}
            </span>
          )}
        </div>
      </div>

      {/* Barre de déplacement mobile ergonomique */}
      {isMobile && onMove && (
        <div className="mt-2 pt-2 border-t border-border/40 flex items-center justify-between gap-1.5 text-[11px]">
          {prevCol ? (
            <Button
              variant="outline"
              size="sm"
              className="h-6 px-2 text-[10px] text-muted-foreground hover:text-foreground gap-1 bg-background/50"
              onClick={(e) => {
                e.stopPropagation();
                onMove(task.id, prevCol);
              }}
            >
              <ChevronRight className="h-3 w-3 rotate-180" />
              <span>{COLS.find((c) => c.id === prevCol)?.label}</span>
            </Button>
          ) : (
            <div />
          )}

          {nextCol ? (
            <Button
              variant="outline"
              size="sm"
              className="h-6 px-2 text-[10px] text-muted-foreground hover:text-foreground gap-1 bg-background/50 font-medium"
              onClick={(e) => {
                e.stopPropagation();
                onMove(task.id, nextCol);
              }}
            >
              <span>{COLS.find((c) => c.id === nextCol)?.label}</span>
              <ChevronRight className="h-3 w-3" />
            </Button>
          ) : col.id === "done" ? (
            <span className="text-[10px] text-green-600 dark:text-green-400 font-medium flex items-center gap-0.5 ml-auto">
              ✓ Terminée
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
}

export function KanbanBoard({ tasks, onTasksChange, onCreateTask, onDeleteTask, canModerate, members = [], currentUserId }: KanbanBoardProps) {
  const { toast } = useToast();
  const isMobile = useIsMobile();
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<KanbanStatus | null>(null);
  const [loading, setLoading] = useState<Record<string, boolean>>({});
  const [collapsed, setCollapsed] = useState<Record<KanbanStatus, boolean>>({ todo: false, in_progress: false, review: false, done: true });
  const dragRef = useRef<KanbanTask | null>(null);

  const colTasks = (id: KanbanStatus) => tasks.filter((t) => (t.kanban_status || "todo") === id);

  const handleMoveTask = async (taskId: string, target: KanbanStatus) => {
    const task = tasks.find(t => t.id === taskId);
    setDraggingId(null);
    setDragOverCol(null);
    dragRef.current = null;
    if (!task || task.kanban_status === target) return;

    onTasksChange(tasks.map((t) =>
      t.id === task.id ? { ...t, kanban_status: target, is_completed: target === "done", isCompleted: target === "done" } : t
    ));
    setLoading((p) => ({ ...p, [task.id]: true }));
    try {
      await moveTask(task.id, target);
    } catch (e: any) {
      onTasksChange(tasks);
      toast({ title: "Erreur", description: e?.message || "Impossible de déplacer la tâche", variant: "destructive" });
    } finally {
      setLoading((p) => ({ ...p, [task.id]: false }));
    }
  };

  const handleAssignTask = async (task: KanbanTask, member: KanbanMemberOption | null) => {
    const nextUserId = member ? Number(member.userId || member.id) : null;
    const prevTasks = tasks;

    // 0ms optimistic assignee update
    onTasksChange(
      tasks.map((t) =>
        t.id === task.id
          ? {
              ...t,
              assigned_to_info: member
                ? {
                    id: nextUserId,
                    name: member.name,
                    username: member.username,
                    avatar: member.avatar ?? null,
                  }
                : null,
              assignedTo: member ? member.name : "Non assigné",
              assignedToAvatar: member?.avatar ?? null,
            }
          : t
      )
    );

    try {
      await updateTask(task.id, { assigned_to: nextUserId });
      toast({
        title: member ? `Assigné à ${member.name}` : "Assignation retirée",
      });
    } catch (e: unknown) {
      onTasksChange(prevTasks);
      toast({
        title: "Erreur",
        description: (e instanceof Error ? e.message : "") || "Impossible de modifier l'assignation.",
        variant: "destructive",
      });
    }
  };

  const handleToggleBlock = async (task: KanbanTask) => {
    const nextBlocked = !task.is_blocked;
    let reason = "";
    if (nextBlocked) {
      const entered = window.prompt("Pourquoi es-tu bloqué(e) sur cette tâche ? (optionnel)", task.blocked_reason || "");
      if (entered === null) return;
      reason = entered.trim();
    }

    const prevTasks = tasks;
    onTasksChange(
      tasks.map((t) =>
        t.id === task.id ? { ...t, is_blocked: nextBlocked, blocked_reason: reason } : t
      )
    );
    setLoading((p) => ({ ...p, [task.id]: true }));
    try {
      await toggleTaskBlock(task.id, { is_blocked: nextBlocked, blocked_reason: reason });
      toast({
        title: nextBlocked ? "Blocage signalé à l'équipe" : "Blocage levé",
        description: nextBlocked
          ? "L'équipe a été alertée pour venir t'aider."
          : `La tâche "${task.title}" n'est plus bloquée.`,
      });
    } catch (e: any) {
      onTasksChange(prevTasks);
      toast({ title: "Erreur", description: e?.message || "Action impossible", variant: "destructive" });
    } finally {
      setLoading((p) => ({ ...p, [task.id]: false }));
    }
  };

  const handleAssignTask = async (task: KanbanTask, member: KanbanMemberOption | null) => {
    const nextUserId = member ? Number(member.userId || member.id) : null;
    const prevTasks = tasks;

    // 0ms optimistic assignee update
    onTasksChange(
      tasks.map((t) =>
        t.id === task.id
          ? {
              ...t,
              assigned_to_info: member
                ? {
                    id: nextUserId,
                    name: member.name,
                    username: member.username,
                    avatar: member.avatar ?? null,
                  }
                : null,
              assignedTo: member ? member.name : "Non assigné",
              assignedToAvatar: member?.avatar ?? null,
            }
          : t
      )
    );

    try {
      await updateTask(task.id, { assigned_to: nextUserId });
      toast({
        title: member ? `Assigné à ${member.name}` : "Assignation retirée",
      });
    } catch (e: unknown) {
      onTasksChange(prevTasks);
      toast({
        title: "Erreur",
        description: (e instanceof Error ? e.message : "") || "Impossible de modifier l'assignation.",
        variant: "destructive",
      });
    }
  };

  // ── MOBILE : grille 1 colonne avec accordéons ──
  if (isMobile) {
    return (
      <div className="space-y-2">
        {COLS.map((col) => {
          const items = colTasks(col.id);
          const isCollapsed = collapsed[col.id];
          return (
            <div key={col.id} className={cn("rounded-xl border overflow-hidden", col.bg, col.border)}>
              {/* Header cliquable */}
              <button
                className={cn("w-full flex items-center justify-between px-3 py-2.5 border-b", col.border)}
                onClick={() => setCollapsed((p) => ({ ...p, [col.id]: !p[col.id] }))}
              >
                <div className="flex items-center gap-2">
                  <span className={cn("font-semibold text-sm", col.color)}>{col.label}</span>
                  <span className={cn("text-xs px-1.5 py-0.5 rounded-full border font-medium", col.color, col.border)}>{items.length}</span>
                </div>
                <div className="flex items-center gap-2">
                  {onCreateTask && canModerate && (
                    <Button variant="ghost" size="sm" className="h-6 w-6 p-0 opacity-60"
                      onClick={(e) => { e.stopPropagation(); onCreateTask(col.id); }}>
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  {isCollapsed ? <ChevronRight className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                </div>
              </button>

              {/* Tâches */}
              {!isCollapsed && (
                <div className="p-2 space-y-2">
                  {items.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-3">Vide</p>
                  ) : items.map((task) => (
                    <TaskCard
                      key={task.id} task={task} col={col}
                      draggingId={draggingId} loading={loading}
                      onDragStart={() => { setDraggingId(task.id); dragRef.current = task; }}
                      onDragEnd={() => { setDraggingId(null); setDragOverCol(null); }}
                      onMove={handleMoveTask}
                      onDelete={onDeleteTask}
                      onToggleBlock={handleToggleBlock}
                      onAssign={handleAssignTask}
                      members={members}
                      currentUserId={currentUserId}
                      canModerate={canModerate}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  // ── DESKTOP : scroll horizontal ──
  return (
    <div className="flex gap-3 pb-4" style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
      {COLS.map((col) => {
        const items = colTasks(col.id);
        const over = dragOverCol === col.id;
        return (
          <div
            key={col.id}
            className={cn("flex flex-col rounded-xl border flex-shrink-0 w-72 transition-all", col.bg, col.border, over && "ring-2 ring-primary/40 scale-[1.01]")}
            onDragOver={(e) => { e.preventDefault(); setDragOverCol(col.id); }}
            onDragLeave={() => setDragOverCol(null)}
            onDrop={() => dragRef.current && handleMoveTask(dragRef.current.id, col.id)}
          >
            <div className={cn("flex items-center justify-between px-3 py-2 border-b", col.border)}>
              <div className="flex items-center gap-2">
                <span className={cn("font-semibold text-sm", col.color)}>{col.label}</span>
                <span className={cn("text-xs px-1.5 py-0.5 rounded-full border font-medium", col.color, col.border)}>{items.length}</span>
              </div>
              {onCreateTask && canModerate && (
                <Button variant="ghost" size="sm" className="h-6 w-6 p-0 opacity-50 hover:opacity-100" onClick={() => onCreateTask(col.id)}>
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
            <div className="flex-1 p-2 space-y-2 overflow-y-auto min-h-[200px]">
              {items.length === 0 && (
                <div className={cn("rounded-lg border-2 border-dashed p-4 text-center text-xs text-muted-foreground", col.border, over && "border-primary/50 bg-primary/5")}>
                  {over ? "Déposer ici" : "Vide"}
                </div>
              )}
              {items.map((task) => (
                <TaskCard
                  key={task.id} task={task} col={col}
                  draggingId={draggingId} loading={loading}
                  onDragStart={() => { setDraggingId(task.id); dragRef.current = task; }}
                  onDragEnd={() => { setDraggingId(null); setDragOverCol(null); }}
                  onMove={handleMoveTask}
                  onDelete={onDeleteTask}
                  onToggleBlock={handleToggleBlock}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
