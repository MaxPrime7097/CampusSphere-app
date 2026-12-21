import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Notebook,
  ListChecks,
  Plus,
  Trash,
  CheckCircle,
  Circle,
  Kanban,
  Clock,
  Play,
  Pause,
  ArrowCounterClockwise,
  Sparkle,
  Spinner as Loader2,
  CalendarBlank,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  listSphereMeetingNotes,
  createSphereMeetingNote,
  deleteSphereMeetingNote,
  createTasksFromMeetingNote,
  listSphereChecklist,
  createSphereChecklistItem,
  updateSphereChecklistItem,
  deleteSphereChecklistItem,
  summarizeMeetingNotesAI,
} from "@/services/api";
import { SpheraIcon } from "@/components/ui/sphera-icon";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

interface ProjectHubExtrasProps {
  sphereId: string;
  members: Array<{ id: string; userId: string; name: string }>;
  onTasksCreated?: () => void;
}

interface MeetingActionItem {
  title: string;
  assignee_id?: number | null;
  assignee_name?: string;
  converted_task_id?: number | null;
}

interface MeetingNoteItem {
  id: number;
  title: string;
  decisions: string;
  action_items?: MeetingActionItem[];
  next_meeting_at?: string | null;
  author?: { name?: string };
  created_at: string;
}

interface ChecklistItem {
  id: number;
  section: "review" | "defense" | string;
  label: string;
  is_checked: boolean;
}

const getErrorMessage = (e: unknown, fallback: string) =>
  e instanceof Error && e.message ? e.message : fallback;

export function ProjectHubExtras({ sphereId, members, onTasksCreated }: ProjectHubExtrasProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // ── Meeting Notes state ──
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [noteTitle, setNoteTitle] = useState("");
  const [decisions, setDecisions] = useState("");
  const [actionsText, setActionsText] = useState("");
  const [nextMeeting, setNextMeeting] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [convertingNoteId, setConvertingNoteId] = useState<number | null>(null);

  // AI Express Summary helper
  const [showAiRaw, setShowAiRaw] = useState(false);
  const [rawNotes, setRawNotes] = useState("");
  const [summarizing, setSummarizing] = useState(false);

  // ── Checklist state ──
  const [newItemLabel, setNewItemLabel] = useState("");
  const [newItemSection, setNewItemSection] = useState<"review" | "defense">("review");
  const [addingItem, setAddingItem] = useState(false);

  // ── Rehearsal Timer state ──
  const [targetMinutes, setTargetMinutes] = useState(15);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const notesQuery = useQuery<MeetingNoteItem[]>({
    queryKey: ["sphere-meeting-notes", sphereId],
    queryFn: () => listSphereMeetingNotes(sphereId),
    enabled: Boolean(sphereId),
    staleTime: 30 * 1000,
  });

  const checklistQuery = useQuery<ChecklistItem[]>({
    queryKey: ["sphere-checklist", sphereId],
    queryFn: () => listSphereChecklist(sphereId),
    enabled: Boolean(sphereId),
    staleTime: 30 * 1000,
  });

  const notes = notesQuery.data ?? [];
  const checklist = checklistQuery.data ?? [];
  const reviewItems = checklist.filter((i) => i.section === "review");
  const defenseItems = checklist.filter((i) => i.section === "defense");
  const checkedCount = checklist.filter((i) => i.is_checked).length;
  const checklistPct = checklist.length > 0 ? Math.round((checkedCount / checklist.length) * 100) : 0;

  const handleSummarizeWithAI = async () => {
    if (rawNotes.trim().length < 20 || summarizing) return;
    setSummarizing(true);
    try {
      const summary = await summarizeMeetingNotesAI(sphereId, rawNotes.trim());
      setNoteTitle(summary?.title || "Point d'avancement");
      setDecisions(summary?.decisions || "");
      const lines = Array.isArray(summary?.action_items)
        ? (summary.action_items as MeetingActionItem[])
            .map((a) => (a.assignee_name ? `${a.title} (@${a.assignee_name})` : a.title))
            .join("\n")
        : "";
      setActionsText(lines);
      setShowAiRaw(false);
      setShowNoteForm(true);
      toast({ title: "Compte-rendu synthétisé par Sphera" });
    } catch (e: unknown) {
      toast({ title: "Erreur Sphera", description: getErrorMessage(e, "Synthèse impossible."), variant: "destructive" });
    } finally {
      setSummarizing(false);
    }
  };

  const handleCreateNote = async () => {
    if (!noteTitle.trim() || !decisions.trim() || savingNote) return;
    setSavingNote(true);
    try {
      const actionItems = actionsText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const matchedMember = members.find((m) =>
            line.toLowerCase().includes(m.name.split(" ")[0].toLowerCase())
          );
          return {
            title: line.slice(0, 200),
            assignee_id: matchedMember ? Number(matchedMember.userId) : null,
            assignee_name: matchedMember?.name,
          };
        });

      const created = await createSphereMeetingNote(sphereId, {
        title: noteTitle.trim(),
        decisions: decisions.trim(),
        action_items: actionItems,
        next_meeting_at: nextMeeting ? new Date(nextMeeting).toISOString() : null,
      });

      if (created && typeof created === "object") {
        queryClient.setQueryData<MeetingNoteItem[]>(
          ["sphere-meeting-notes", sphereId],
          (old = []) => [created as MeetingNoteItem, ...old]
        );
      }

      setNoteTitle("");
      setDecisions("");
      setActionsText("");
      setNextMeeting("");
      setShowNoteForm(false);
      void queryClient.invalidateQueries({ queryKey: ["sphere-meeting-notes", sphereId] });
      toast({ title: "Compte-rendu enregistré" });
    } catch (e: unknown) {
      toast({ title: "Erreur", description: getErrorMessage(e, "Impossible d'enregistrer."), variant: "destructive" });
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteNote = async (noteId: number) => {
    const prev = queryClient.getQueryData<MeetingNoteItem[]>(["sphere-meeting-notes", sphereId]);
    queryClient.setQueryData<MeetingNoteItem[]>(
      ["sphere-meeting-notes", sphereId],
      (old = []) => old.filter((n) => n.id !== noteId)
    );
    try {
      await deleteSphereMeetingNote(sphereId, noteId);
      toast({ title: "Compte-rendu supprimé" });
    } catch (e: unknown) {
      if (prev) queryClient.setQueryData(["sphere-meeting-notes", sphereId], prev);
      toast({ title: "Erreur", description: getErrorMessage(e, "Suppression impossible."), variant: "destructive" });
    }
  };

  const handleConvertActionsToTasks = async (noteId: number) => {
    setConvertingNoteId(noteId);
    try {
      const res = await createTasksFromMeetingNote(sphereId, noteId);
      queryClient.setQueryData<MeetingNoteItem[]>(
        ["sphere-meeting-notes", sphereId],
        (old = []) =>
          old.map((n) =>
            n.id === noteId
              ? {
                  ...n,
                  action_items: (n.action_items || []).map((a) => ({
                    ...a,
                    converted_task_id: a.converted_task_id || -1,
                  })),
                }
              : n
          )
      );
      void queryClient.invalidateQueries({ queryKey: ["sphere-meeting-notes", sphereId] });
      void queryClient.invalidateQueries({ queryKey: ["sphere-tasks", sphereId] });
      void queryClient.invalidateQueries({ queryKey: ["sphere-overview", sphereId] });
      onTasksCreated?.();
      toast({
        title: `${res?.created_count ?? 0} tâche(s) ajoutée(s) au Kanban`,
        description: "Les actions du compte-rendu sont prêtes sur le tableau.",
      });
    } catch (e: unknown) {
      toast({ title: "Erreur", description: getErrorMessage(e, "Conversion impossible."), variant: "destructive" });
    } finally {
      setConvertingNoteId(null);
    }
  };

  const handleToggleChecklist = async (item: ChecklistItem) => {
    const nextChecked = !item.is_checked;
    const prev = queryClient.getQueryData<ChecklistItem[]>(["sphere-checklist", sphereId]);
    // 0ms optimistic toggle so checking feels instant
    queryClient.setQueryData<ChecklistItem[]>(
      ["sphere-checklist", sphereId],
      (old = []) => old.map((i) => (i.id === item.id ? { ...i, is_checked: nextChecked } : i))
    );
    try {
      await updateSphereChecklistItem(sphereId, item.id, { is_checked: nextChecked });
      void queryClient.invalidateQueries({ queryKey: ["sphere-overview", sphereId] });
    } catch (e: unknown) {
      if (prev) queryClient.setQueryData(["sphere-checklist", sphereId], prev);
      toast({ title: "Erreur", description: getErrorMessage(e, "Mise à jour impossible."), variant: "destructive" });
    }
  };

  const handleDeleteChecklist = async (item: ChecklistItem) => {
    const prev = queryClient.getQueryData<ChecklistItem[]>(["sphere-checklist", sphereId]);
    queryClient.setQueryData<ChecklistItem[]>(
      ["sphere-checklist", sphereId],
      (old = []) => old.filter((i) => i.id !== item.id)
    );
    try {
      await deleteSphereChecklistItem(sphereId, item.id);
      void queryClient.invalidateQueries({ queryKey: ["sphere-overview", sphereId] });
    } catch (e: unknown) {
      if (prev) queryClient.setQueryData(["sphere-checklist", sphereId], prev);
      toast({ title: "Erreur", description: getErrorMessage(e, "Suppression impossible."), variant: "destructive" });
    }
  };

  const handleAddChecklist = async () => {
    const label = newItemLabel.trim();
    if (!label || addingItem) return;
    const section = newItemSection;
    const tempId = -Date.now();
    const prev = queryClient.getQueryData<ChecklistItem[]>(["sphere-checklist", sphereId]);

    setAddingItem(true);
    setNewItemLabel("");
    queryClient.setQueryData<ChecklistItem[]>(
      ["sphere-checklist", sphereId],
      (old = []) => [...old, { id: tempId, section, label, is_checked: false }]
    );

    try {
      const created = await createSphereChecklistItem(sphereId, { section, label });
      if (created && typeof created === "object") {
        queryClient.setQueryData<ChecklistItem[]>(
          ["sphere-checklist", sphereId],
          (old = []) => old.map((i) => (i.id === tempId ? (created as ChecklistItem) : i))
        );
      } else {
        void queryClient.invalidateQueries({ queryKey: ["sphere-checklist", sphereId] });
      }
      void queryClient.invalidateQueries({ queryKey: ["sphere-overview", sphereId] });
    } catch (e: unknown) {
      if (prev) queryClient.setQueryData(["sphere-checklist", sphereId], prev);
      setNewItemLabel(label);
      toast({ title: "Erreur", description: getErrorMessage(e, "Ajout impossible."), variant: "destructive" });
    } finally {
      setAddingItem(false);
    }
  };

  const totalTargetSec = targetMinutes * 60;
  const remainingSec = totalTargetSec - elapsedSec;
  const overTime = remainingSec < 0;
  const absSec = Math.abs(remainingSec);
  const mm = String(Math.floor(absSec / 60)).padStart(2, "0");
  const ss = String(absSec % 60).padStart(2, "0");

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-4">
      {/* ── COLONNE 1 : Mini Comptes-rendus (3 lignes) ── */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Notebook className="h-4 w-4 text-foreground" />
              <h3 className="font-bold text-sm">Mini comptes-rendus (3 lignes)</h3>
              <Badge variant="secondary" className="text-xs">{notes.length}</Badge>
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Notez vos décisions après chaque point et envoyez les actions au Kanban.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1 border-emerald-500/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 active:scale-[0.98] transition-all"
              onClick={() => setShowAiRaw((v) => !v)}
            >
              <SpheraIcon size="xs" />
              Synthèse Sphera
            </Button>
            <Button
              size="sm"
              className="h-7 text-xs gap-1 bg-secondary text-secondary-foreground hover:bg-muted border border-border/60 active:scale-[0.98] transition-all"
              onClick={() => setShowNoteForm((v) => !v)}
            >
              <Plus className="h-3.5 w-3.5" /> Nouveau point
            </Button>
          </div>
        </div>

        {showAiRaw && (
          <div className="border border-emerald-500/30 bg-emerald-500/[0.06] rounded-xl p-3.5 space-y-2.5">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <Sparkle className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" weight="fill" />
              Colle tes notes en vrac → Sphera en fait un compte-rendu de 3 lignes
            </Label>
            <Textarea
              value={rawNotes}
              onChange={(e) => setRawNotes(e.target.value)}
              placeholder="Ex: On a validé le plan en 3 parties, Alice fait la biblio pour jeudi, Thomas prépare les maquettes Figma..."
              rows={3}
              className="text-xs bg-background"
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setShowAiRaw(false)}>
                Annuler
              </Button>
              <Button
                size="sm"
                className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white gap-1 transition-all"
                disabled={rawNotes.trim().length < 20 || summarizing}
                onClick={() => void handleSummarizeWithAI()}
              >
                {summarizing && <Loader2 className="h-3 w-3 animate-spin" />}
                {summarizing ? "Synthèse..." : "Générer le compte-rendu"}
              </Button>
            </div>
          </div>
        )}

        {showNoteForm && (
          <div className="border rounded-xl bg-card p-4 space-y-3 shadow-xs">
            <div>
              <Label className="text-xs">Titre du point *</Label>
              <Input
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Ex: Point semaine 2 — Validation du plan"
                className="mt-1 h-8 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">Ce qu'on a décidé (3 lignes max) *</Label>
              <Textarea
                value={decisions}
                onChange={(e) => setDecisions(e.target.value)}
                placeholder="1. Plan validé en 3 parties&#10;2. Livrable rédigé sur Google Docs&#10;3. Relecture finale 48h avant rendu"
                rows={3}
                className="mt-1 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">Qui fait quoi (1 action par ligne — convertibles en Kanban)</Label>
              <Textarea
                value={actionsText}
                onChange={(e) => setActionsText(e.target.value)}
                placeholder="Rédiger l'introduction&#10;Préparer les 5 premières slides"
                rows={2}
                className="mt-1 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">Prochaine date de point (optionnel)</Label>
              <Input
                type="datetime-local"
                value={nextMeeting}
                onChange={(e) => setNextMeeting(e.target.value)}
                className="mt-1 h-8 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setShowNoteForm(false)}>
                Annuler
              </Button>
              <Button
                size="sm"
                className="h-7 text-xs gap-1"
                disabled={!noteTitle.trim() || !decisions.trim() || savingNote}
                onClick={() => void handleCreateNote()}
              >
                {savingNote && <Loader2 className="h-3 w-3 animate-spin" />}
                Enregistrer
              </Button>
            </div>
          </div>
        )}

        {notesQuery.isLoading ? (
          <div className="flex justify-center py-8 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : notes.length === 0 ? (
          <div className="border border-dashed rounded-xl p-5 text-center space-y-2.5">
            <p className="text-xs text-muted-foreground">
              Aucun compte-rendu encore. Après un appel ou un point, gardez une trace rapide de ce qui est décidé.
            </p>
            <div className="flex items-center justify-center gap-2">
              <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => setShowNoteForm(true)}>
                <Plus className="h-3.5 w-3.5" /> Rédiger un point
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1 border-emerald-500/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"
                onClick={() => setShowAiRaw(true)}
              >
                <SpheraIcon size="xs" /> Synthèse Sphera
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {notes.map((n) => {
              const items: MeetingActionItem[] = Array.isArray(n.action_items) ? n.action_items : [];
              const unconverted = items.filter((a) => !a.converted_task_id).length;
              return (
                <div key={n.id} className="border rounded-xl bg-card p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm">{n.title}</p>
                      <p className="text-[11px] text-muted-foreground">
                        Par {n.author?.name || "Membre"} · {new Date(n.created_at).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" })}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive active:scale-95 transition-all"
                      onClick={() => void handleDeleteNote(n.id)}
                    >
                      <Trash className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <p className="text-xs text-foreground/90 whitespace-pre-wrap bg-muted/30 rounded-lg p-2.5 leading-relaxed">
                    {n.decisions}
                  </p>

                  {items.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-muted-foreground">Actions ({items.length})</span>
                        {unconverted > 0 && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 text-[11px] gap-1 px-2 active:scale-[0.98] transition-all"
                            disabled={convertingNoteId === n.id}
                            onClick={() => void handleConvertActionsToTasks(n.id)}
                          >
                            {convertingNoteId === n.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Kanban className="h-3 w-3 text-muted-foreground" />
                            )}
                            Envoyer au Kanban ({unconverted})
                          </Button>
                        )}
                      </div>
                      <ul className="space-y-1">
                        {items.map((a, idx) => (
                          <li key={idx} className="text-xs flex items-center justify-between gap-2 text-muted-foreground">
                            <span className="truncate">• {a.title}</span>
                            {a.converted_task_id && (
                              <Badge variant="secondary" className="text-[10px] text-emerald-600 shrink-0">
                                Sur Kanban ✓
                              </Badge>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {n.next_meeting_at && (
                    <div className="flex items-center gap-1.5 text-[11px] text-primary pt-1 border-t border-border/40">
                      <CalendarBlank className="h-3.5 w-3.5" />
                      Prochain point :{" "}
                      {new Date(n.next_meeting_at).toLocaleDateString("fr-FR", {
                        weekday: "short",
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── COLONNE 2 : Checklist de fin de projet + Chrono Soutenance ── */}
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <ListChecks className="h-4 w-4 text-foreground" />
              <h3 className="font-bold text-sm">Checklist de rendu & Soutenance</h3>
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Cochez chaque vérification avant le rendu et chronométrez vos répétitions.
            </p>
          </div>
          <Badge variant="secondary" className="text-xs font-semibold shrink-0">
            {checkedCount}/{checklist.length} ({checklistPct}%)
          </Badge>
        </div>

        <Progress value={checklistPct} className="h-2" />

        {/* Rehearsal Timer */}
        <div className="border rounded-xl bg-card p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className={cn("h-9 w-9 rounded-lg flex items-center justify-center", overTime ? "bg-red-500/15 text-red-600" : "bg-muted text-foreground")}>
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground font-medium">Chrono répétition soutenance</p>
              <p className={cn("text-lg font-mono font-bold leading-none mt-0.5", overTime ? "text-red-600" : "text-foreground")}>
                {overTime ? "-" : ""}{mm}:{ss}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <select
              value={targetMinutes}
              onChange={(e) => {
                setTargetMinutes(Number(e.target.value));
                setElapsedSec(0);
                setTimerRunning(false);
              }}
              className="h-8 text-xs rounded-md border border-border bg-background px-2"
            >
              {[5, 10, 15, 20, 30].map((m) => (
                <option key={m} value={m}>{m} min</option>
              ))}
            </select>
            <Button
              size="sm"
              variant={timerRunning ? "outline" : "default"}
              className="h-8 px-2.5 text-xs gap-1"
              onClick={() => setTimerRunning((r) => !r)}
            >
              {timerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {timerRunning ? "Pause" : "Go"}
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              onClick={() => {
                setTimerRunning(false);
                setElapsedSec(0);
              }}
              title="Réinitialiser"
            >
              <ArrowCounterClockwise className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Checklist groups */}
        {[
          { key: "review", title: "1. Relecture & Cohérence du livrable", items: reviewItems },
          { key: "defense", title: "2. Préparation de la soutenance", items: defenseItems },
        ].map((group) => (
          <div key={group.key} className="border rounded-xl bg-card p-3.5 space-y-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{group.title}</p>
            <div className="space-y-1.5">
              {group.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 py-1 group"
                >
                  <button
                    type="button"
                    onClick={() => void handleToggleChecklist(item)}
                    className="flex items-start gap-2 text-left flex-1 min-w-0 rounded-md py-0.5 -mx-1 px-1 hover:bg-muted/50 active:scale-[0.99] transition-all"
                  >
                    {item.is_checked ? (
                      <CheckCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0 transition-transform scale-100" weight="fill" />
                    ) : (
                      <Circle className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                    )}
                    <span className={cn("text-xs leading-snug transition-colors", item.is_checked && "line-through text-muted-foreground")}>
                      {item.label}
                    </span>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive active:scale-95 transition-all shrink-0"
                    onClick={() => void handleDeleteChecklist(item)}
                  >
                    <Trash className="h-3 w-3" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        ))}

        {/* Add custom checklist item */}
        <div className="flex items-center gap-2">
          <select
            value={newItemSection}
            onChange={(e) => setNewItemSection(e.target.value as "review" | "defense")}
            className="h-8 text-xs rounded-md border border-border bg-background px-2"
          >
            <option value="review">Relecture</option>
            <option value="defense">Soutenance</option>
          </select>
          <Input
            value={newItemLabel}
            onChange={(e) => setNewItemLabel(e.target.value)}
            placeholder="Ajouter un point à vérifier..."
            className="h-8 text-xs flex-1"
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleAddChecklist();
            }}
          />
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs px-3"
            disabled={!newItemLabel.trim() || addingItem}
            onClick={() => void handleAddChecklist()}
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
