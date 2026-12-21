import { useState, useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Sparkle,
  Flag,
  CheckCircle,
  Warning,
  Presentation,
  Kanban,
  Spinner as Loader2,
  ClipboardText,
  Clock,
  Eye,
  Plus,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { SpheraIcon } from "@/components/ui/sphera-icon";
import {
  listSphereCopilotArtifacts,
  listSphereTasks,
  generateSphereKickoffPlan,
  applySphereKickoffPlan,
  auditSphereDeliverable,
  generateSphereDefenseCoach,
  createTask,
} from "@/services/api";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

interface SphereFileOption {
  id: number;
  title: string;
  file_type?: string;
}

interface SphereMemberOption {
  id: string;
  userId?: string;
  name: string;
  projectRole?: string;
}

interface ProjectCopilotWorkspaceProps {
  sphereId: string;
  files: SphereFileOption[];
  members?: SphereMemberOption[];
  initialBrief?: string;
  initialDeadline?: string | null;
  initialAuditFileId?: number | null;
  onAuditFileConsumed?: () => void;
  onTabChange?: (tab: string) => void;
}

type CopilotMode = "kickoff" | "audit" | "defense";

interface KickoffMilestone {
  title: string;
  description?: string;
  days_before_deadline?: number;
  due_date?: string | null;
}

interface KickoffTask {
  title: string;
  description?: string;
  priority: string;
  milestone_index?: number;
  suggested_role?: string;
}

interface KickoffPlanPayload {
  brief_summary: string;
  expected_format?: string;
  evaluation_criteria?: string[];
  suggested_roles?: string[];
  milestones?: KickoffMilestone[];
  tasks?: KickoffTask[];
  _applied_at?: string;
  _applied_by_name?: string;
}

interface AuditWeakPoint {
  criterion: string;
  severity: string;
  explanation: string;
  suggested_fix_task: string;
}

interface AuditPayload {
  conformity_score: number;
  executive_summary: string;
  strengths?: string[];
  missing_or_weak_points?: AuditWeakPoint[];
  coherence_and_form_notes?: string[];
}

interface SpeakingSlot {
  speaker: string;
  role?: string;
  section: string;
  minutes: number;
  key_points?: string[];
}

interface JuryQuestion {
  category: string;
  question: string;
  strong_answer_outline: string;
  trap_to_avoid?: string;
}

interface DefenseCoachPayload {
  total_duration_minutes: number;
  opening_hook?: string;
  speaking_plan?: SpeakingSlot[];
  jury_questions?: JuryQuestion[];
}

interface CopilotArtifact {
  id: number;
  type: "auto_plan" | "audit" | "defense_coach" | string;
  payload: unknown;
}

const getErrorMessage = (e: unknown, fallback: string) =>
  e instanceof Error && e.message ? e.message : fallback;

export function ProjectCopilotWorkspace({
  sphereId,
  files,
  members = [],
  initialBrief = "",
  initialDeadline = null,
  initialAuditFileId = null,
  onAuditFileConsumed,
  onTabChange,
}: ProjectCopilotWorkspaceProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<CopilotMode>("kickoff");

  // Kickoff state (pre-filled from sphere's existing framing to avoid double entry)
  const [kickoffFileId, setKickoffFileId] = useState<string>("");
  const [kickoffBrief, setKickoffBrief] = useState(initialBrief);
  const [kickoffDeadline, setKickoffDeadline] = useState(
    initialDeadline ? new Date(initialDeadline).toISOString().slice(0, 10) : ""
  );
  const [generatingKickoff, setGeneratingKickoff] = useState(false);
  const [applyingKickoff, setApplyingKickoff] = useState(false);
  const [kickoffArtifactId, setKickoffArtifactId] = useState<number | null>(null);
  const [kickoffAppliedAt, setKickoffAppliedAt] = useState<string | null>(null);
  const [kickoffPlan, setKickoffPlan] = useState<KickoffPlanPayload | null>(null);
  const [taskAssignments, setTaskAssignments] = useState<Record<string, string>>({});

  // Audit state
  const [auditDeliverableId, setAuditDeliverableId] = useState<string>("");
  const [auditRubricId, setAuditRubricId] = useState<string>("");
  const [generatingAudit, setGeneratingAudit] = useState(false);
  const [auditResult, setAuditResult] = useState<AuditPayload | null>(null);
  const [createdFixIdx, setCreatedFixIdx] = useState<Set<number>>(new Set());
  const [creatingFixIdx, setCreatingFixIdx] = useState<Set<number>>(new Set());

  // Defense state
  const [defenseFileId, setDefenseFileId] = useState<string>("");
  const [defenseDuration, setDefenseDuration] = useState<number>(15);
  const [generatingDefense, setGeneratingDefense] = useState(false);
  const [defenseResult, setDefenseResult] = useState<DefenseCoachPayload | null>(null);
  const [revealedQuestions, setRevealedQuestions] = useState<Set<number>>(new Set());

  const artifactsQuery = useQuery<CopilotArtifact[]>({
    queryKey: ["sphere-copilot-artifacts", sphereId],
    queryFn: () => listSphereCopilotArtifacts(sphereId),
    enabled: Boolean(sphereId),
    staleTime: 60 * 1000,
  });

  const existingTasksQuery = useQuery<Array<{ title?: string }>>({
    queryKey: ["sphere-tasks", sphereId],
    queryFn: () => listSphereTasks(sphereId),
    enabled: Boolean(sphereId),
    staleTime: 60 * 1000,
  });

  const existingTaskTitleKeys = useMemo(() => {
    const set = new Set<string>();
    for (const t of existingTasksQuery.data ?? []) {
      if (t?.title) set.add(t.title.trim().toLowerCase().replace(/\s+/g, " "));
    }
    return set;
  }, [existingTasksQuery.data]);

  // Pre-fill latest persisted artifacts so the whole team sees previous runs
  useEffect(() => {
    const artifacts = artifactsQuery.data ?? [];
    if (!kickoffPlan) {
      const latestKickoff = artifacts.find((a) => a.type === "auto_plan");
      if (latestKickoff?.payload) {
        const parsed = latestKickoff.payload as KickoffPlanPayload;
        setKickoffPlan(parsed);
        setKickoffArtifactId(latestKickoff.id);
        setKickoffAppliedAt(parsed._applied_at ?? null);
      }
    }
    if (!auditResult) {
      const latestAudit = artifacts.find((a) => a.type === "audit");
      if (latestAudit?.payload) setAuditResult(latestAudit.payload as AuditPayload);
    }
    if (!defenseResult) {
      const latestDefense = artifacts.find((a) => a.type === "defense_coach");
      if (latestDefense?.payload) setDefenseResult(latestDefense.payload as DefenseCoachPayload);
    }
  }, [artifactsQuery.data, kickoffPlan, auditResult, defenseResult]);

  // Sync sphere brief/deadline if loaded asynchronously after mount
  useEffect(() => {
    if (initialBrief && !kickoffBrief) setKickoffBrief(initialBrief);
  }, [initialBrief, kickoffBrief]);

  useEffect(() => {
    if (initialDeadline && !kickoffDeadline) {
      setKickoffDeadline(new Date(initialDeadline).toISOString().slice(0, 10));
    }
  }, [initialDeadline, kickoffDeadline]);

  // Auto-suggest member assignments for kickoff tasks based on members' projectRole
  useEffect(() => {
    if (!kickoffPlan?.tasks?.length || members.length === 0) return;
    setTaskAssignments((prev) => {
      if (Object.keys(prev).length > 0) return prev;
      const next: Record<string, string> = {};
      kickoffPlan.tasks?.forEach((t, idx) => {
        const suggested = (t.suggested_role || "").trim().toLowerCase();
        if (!suggested) return;
        const matched = members.find((m) => {
          const role = (m.projectRole || "").trim().toLowerCase();
          return role && (role.includes(suggested) || suggested.includes(role));
        });
        if (matched) {
          next[String(idx)] = String(matched.userId || matched.id);
        }
      });
      return next;
    });
  }, [kickoffPlan, members]);

  // Jump straight to Audit mode when triggered from a deliverable card in Files tab
  useEffect(() => {
    if (initialAuditFileId) {
      setMode("audit");
      setAuditDeliverableId(String(initialAuditFileId));
      onAuditFileConsumed?.();
    }
  }, [initialAuditFileId, onAuditFileConsumed]);

  // Default file selects when files arrive
  useEffect(() => {
    if (files.length > 0) {
      if (!kickoffFileId) setKickoffFileId(String(files[0].id));
      if (!auditDeliverableId) setAuditDeliverableId(String(files[0].id));
      if (!defenseFileId) setDefenseFileId(String(files[0].id));
    }
  }, [files, kickoffFileId, auditDeliverableId, defenseFileId]);

  const handleGenerateKickoff = async () => {
    if (!kickoffFileId && kickoffBrief.trim().length < 30) {
      toast({
        title: "Source requise",
        description: "Sélectionne le fichier du sujet ou colle au moins 30 caractères de consignes.",
        variant: "destructive",
      });
      return;
    }
    setGeneratingKickoff(true);
    try {
      const res = await generateSphereKickoffPlan(sphereId, {
        sphere_file_id: kickoffFileId ? Number(kickoffFileId) : undefined,
        brief_text: kickoffBrief.trim() || undefined,
        deadline: kickoffDeadline ? new Date(kickoffDeadline).toISOString() : null,
      });
      setKickoffPlan(res?.plan ?? res);
      setKickoffArtifactId(typeof res?.artifact_id === "number" ? res.artifact_id : null);
      setKickoffAppliedAt(null);
      setTaskAssignments({});
      void queryClient.invalidateQueries({ queryKey: ["sphere-copilot-artifacts", sphereId] });
      toast({ title: "Plan projet généré par Sphera !", description: "Vérifie-le puis clique sur Appliquer à la sphère." });
    } catch (e: unknown) {
      toast({ title: "Erreur Sphera", description: getErrorMessage(e, "Génération impossible."), variant: "destructive" });
    } finally {
      setGeneratingKickoff(false);
    }
  };

  const handleApplyKickoff = async () => {
    if (!kickoffPlan || applyingKickoff || kickoffAppliedAt) return;
    setApplyingKickoff(true);
    try {
      const normalizedAssignments: Record<string, number | null> = {};
      for (const [idxKey, uid] of Object.entries(taskAssignments)) {
        const parsedUid = Number(uid);
        normalizedAssignments[idxKey] = uid && Number.isInteger(parsedUid) && parsedUid > 0 ? parsedUid : null;
      }
      const res = await applySphereKickoffPlan(sphereId, {
        artifact_id: kickoffArtifactId,
        plan: kickoffPlan,
        deadline: kickoffDeadline ? new Date(kickoffDeadline).toISOString() : null,
        rubric_file_id: kickoffFileId ? Number(kickoffFileId) : null,
        task_assignments: normalizedAssignments,
      });
      setKickoffAppliedAt(res?.applied_at ?? new Date().toISOString());
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["sphere", sphereId] }),
        queryClient.invalidateQueries({ queryKey: ["sphere-overview", sphereId] }),
        queryClient.invalidateQueries({ queryKey: ["sphere-milestones", sphereId] }),
        queryClient.invalidateQueries({ queryKey: ["sphere-tasks", sphereId] }),
        queryClient.invalidateQueries({ queryKey: ["sphere-copilot-artifacts", sphereId] }),
      ]);
      const skippedTotal = (res?.milestones_skipped ?? 0) + (res?.tasks_skipped ?? 0);
      toast({
        title: "Cadrage appliqué à la sphère !",
        description:
          skippedTotal > 0
            ? `${res?.milestones_created ?? 0} jalon(s) et ${res?.tasks_created ?? 0} tâche(s) ajoutés (${skippedTotal} doublon(s) ignoré(s)).`
            : `${res?.milestones_created ?? 0} jalon(s) et ${res?.tasks_created ?? 0} tâche(s) créés.`,
      });
      onTabChange?.("overview");
    } catch (e: unknown) {
      const msg = getErrorMessage(e, "Application impossible.");
      if (msg.toLowerCase().includes("déjà été appliqué")) {
        setKickoffAppliedAt(new Date().toISOString());
        void queryClient.invalidateQueries({ queryKey: ["sphere-copilot-artifacts", sphereId] });
      }
      toast({ title: "Info", description: msg, variant: msg.toLowerCase().includes("déjà été appliqué") ? "default" : "destructive" });
    } finally {
      setApplyingKickoff(false);
    }
  };

  const handleRunAudit = async () => {
    if (!auditDeliverableId) {
      toast({ title: "Fichier requis", description: "Dépose d'abord ton rapport/slides dans Fichiers.", variant: "destructive" });
      return;
    }
    setGeneratingAudit(true);
    setCreatedFixIdx(new Set());
    try {
      const res = await auditSphereDeliverable(sphereId, {
        deliverable_file_id: Number(auditDeliverableId),
        rubric_file_id: auditRubricId ? Number(auditRubricId) : null,
      });
      setAuditResult(res?.audit ?? res);
      void queryClient.invalidateQueries({ queryKey: ["sphere-copilot-artifacts", sphereId] });
      toast({ title: "Audit terminé !", description: "Le diagnostic est partagé avec toute l'équipe." });
    } catch (e: unknown) {
      toast({ title: "Erreur Audit", description: getErrorMessage(e, "Impossible d'auditer ce document."), variant: "destructive" });
    } finally {
      setGeneratingAudit(false);
    }
  };

  const handleCreateFixTask = async (idx: number, title: string, explanation: string, severity: string) => {
    if (createdFixIdx.has(idx) || creatingFixIdx.has(idx)) return;
    // Instant optimistic visual feedback
    setCreatedFixIdx((prev) => new Set(prev).add(idx));
    setCreatingFixIdx((prev) => new Set(prev).add(idx));
    try {
      await createTask({
        title: title.slice(0, 200),
        description: `Correction recommandée par l'audit Sphera :\n${explanation}`,
        sphere_id: Number(sphereId),
        priority: severity === "high" ? "high" : severity === "low" ? "low" : "medium",
        kanban_status: "todo",
      });
      void queryClient.invalidateQueries({ queryKey: ["sphere-tasks", sphereId] });
      void queryClient.invalidateQueries({ queryKey: ["sphere-overview", sphereId] });
      toast({ title: "Tâche corrective ajoutée au Kanban" });
    } catch (e: unknown) {
      setCreatedFixIdx((prev) => {
        const next = new Set(prev);
        next.delete(idx);
        return next;
      });
      toast({ title: "Erreur", description: getErrorMessage(e, "Impossible de créer la tâche."), variant: "destructive" });
    } finally {
      setCreatingFixIdx((prev) => {
        const next = new Set(prev);
        next.delete(idx);
        return next;
      });
    }
  };

  const handleRunDefenseCoach = async () => {
    if (!defenseFileId) {
      toast({ title: "Fichier requis", description: "Sélectionne le rapport ou les slides à présenter.", variant: "destructive" });
      return;
    }
    setGeneratingDefense(true);
    setRevealedQuestions(new Set());
    try {
      const res = await generateSphereDefenseCoach(sphereId, {
        deliverable_file_id: Number(defenseFileId),
        duration_minutes: defenseDuration,
      });
      setDefenseResult(res?.coach ?? res);
      void queryClient.invalidateQueries({ queryKey: ["sphere-copilot-artifacts", sphereId] });
      toast({ title: "Coach Soutenance prêt !" });
    } catch (e: unknown) {
      toast({ title: "Erreur", description: getErrorMessage(e, "Préparation impossible."), variant: "destructive" });
    } finally {
      setGeneratingDefense(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Copilote — Vert Malachite Sphera */}
      <div className="bg-emerald-500/[0.06] border border-emerald-500/25 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center shrink-0 text-emerald-600 dark:text-emerald-400">
            <SpheraIcon size="lg" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-base">Sphera · Copilote de Projet</h3>
              <Badge variant="outline" className="text-[10px] border-emerald-500/30 text-emerald-700 dark:text-emerald-400 bg-emerald-500/10">
                Partagé avec l'équipe
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
              Choisissez une étape ci-dessous : cadrer votre projet dès le début, vérifier votre livrable avant rendu ou préparer l'oral.
            </p>
          </div>
        </div>

        {/* 3 Modes Switcher — cohérence malachite */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {[
            {
              id: "kickoff" as CopilotMode,
              icon: Flag,
              title: "1. Auto-cadrage",
              desc: "Sujet → Brief, jalons & tâches",
            },
            {
              id: "audit" as CopilotMode,
              icon: ClipboardText,
              title: "2. Audit livrable",
              desc: "Score, manques & corrections",
            },
            {
              id: "defense" as CopilotMode,
              icon: Presentation,
              title: "3. Coach Soutenance",
              desc: "Temps de parole & questions jury",
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={cn(
                  "text-left rounded-xl p-3 border transition-all active:scale-[0.99]",
                  active
                    ? "bg-background border-emerald-600 dark:border-emerald-500 shadow-xs ring-1 ring-emerald-500/30"
                    : "bg-card/80 border-border/70 hover:border-emerald-500/40"
                )}
              >
                <div className="flex items-center gap-2">
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      active ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"
                    )}
                    weight={active ? "fill" : "regular"}
                  />
                  <span className="text-xs font-bold">{tab.title}</span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">{tab.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── MODE 1: AUTO-CADRAGE JOUR 1 ── */}
      {mode === "kickoff" && (
        <div className="border rounded-2xl bg-card p-4 sm:p-5 space-y-4">
          <p className="text-xs text-muted-foreground">
            Sélectionnez le sujet du professeur (ou collez les consignes) pour générer un plan prêt à appliquer en 1 clic.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Fichier du sujet / consigne (PDF, DOCX, MD)</Label>
              <select
                value={kickoffFileId}
                onChange={(e) => setKickoffFileId(e.target.value)}
                className="mt-1 w-full h-9 text-xs rounded-md border border-border bg-background px-2.5"
              >
                <option value="">Aucun fichier (utiliser le texte ci-dessous)</option>
                {files.map((f) => (
                  <option key={f.id} value={String(f.id)}>{f.title}</option>
                ))}
              </select>
            </div>
            <div>
              <Label className="text-xs">Date de rendu officiel (pour rétro-plannifier)</Label>
              <Input
                type="date"
                value={kickoffDeadline}
                onChange={(e) => setKickoffDeadline(e.target.value)}
                className="mt-1 h-9 text-xs"
              />
            </div>
          </div>

          <div>
            <Label className="text-xs">Ou collez directement les consignes du professeur</Label>
            <Textarea
              value={kickoffBrief}
              onChange={(e) => setKickoffBrief(e.target.value)}
              placeholder="Collez le sujet, la grille d'évaluation, le nombre de pages attendu..."
              rows={3}
              className="mt-1 text-xs"
            />
          </div>

          <Button
            onClick={() => void handleGenerateKickoff()}
            disabled={generatingKickoff}
            className="bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white gap-2 text-xs transition-all"
          >
            {generatingKickoff ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkle className="h-4 w-4" weight="fill" />}
            {generatingKickoff ? "Analyse du sujet par Sphera..." : "Générer le cadrage, les jalons et les tâches"}
          </Button>

          {kickoffPlan && (
            <div className="mt-4 pt-4 border-t space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-bold text-sm">Plan proposé par Sphera</h4>
                  <p className="text-xs text-muted-foreground">
                    {kickoffPlan.milestones?.length ?? 0} jalons · {kickoffPlan.tasks?.length ?? 0} tâches Kanban prêtes à créer
                  </p>
                </div>
                {kickoffAppliedAt ? (
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="h-8 px-3 gap-1.5 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
                      <CheckCircle className="h-3.5 w-3.5" weight="fill" />
                      Plan déjà appliqué
                    </Badge>
                    {onTabChange && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onTabChange("overview")}
                        className="h-8 text-xs"
                      >
                        Voir le cadrage →
                      </Button>
                    )}
                  </div>
                ) : (
                  <Button
                    size="sm"
                    onClick={() => void handleApplyKickoff()}
                    disabled={applyingKickoff}
                    className="bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white gap-1.5 text-xs transition-all"
                  >
                    {applyingKickoff ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle className="h-3.5 w-3.5" weight="fill" />}
                    {applyingKickoff ? "Application..." : "Appliquer à la sphère en 1 clic"}
                  </Button>
                )}
              </div>

              <div className="rounded-xl bg-muted/30 p-3.5 space-y-2 border">
                <p className="text-xs font-semibold text-foreground">Synthèse des consignes</p>
                <p className="text-xs text-foreground/90 whitespace-pre-wrap leading-relaxed">{kickoffPlan.brief_summary}</p>
                {kickoffPlan.expected_format && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                    Format attendu : {kickoffPlan.expected_format}
                  </p>
                )}
              </div>

              {Array.isArray(kickoffPlan.milestones) && kickoffPlan.milestones.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Jalons proposés</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {kickoffPlan.milestones.map((m, i) => (
                      <div key={i} className="border rounded-lg p-2.5 bg-background text-xs space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold">{i + 1}. {m.title}</span>
                          {m.due_date ? (
                            <Badge variant="outline" className="text-[10px]">
                              {new Date(m.due_date).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" })}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px]">J-{m.days_before_deadline}</Badge>
                          )}
                        </div>
                        {m.description && <p className="text-[11px] text-muted-foreground">{m.description}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {Array.isArray(kickoffPlan.tasks) && kickoffPlan.tasks.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Tâches Kanban proposées</p>
                    {!kickoffAppliedAt && members.length > 0 && (
                      <span className="text-[11px] text-muted-foreground">Assignation optionnelle avant application</span>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    {kickoffPlan.tasks.map((t, i) => (
                      <div key={i} className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 border rounded-lg px-3 py-2 text-xs bg-background">
                        <div className="min-w-0 flex-1">
                          <p className="font-medium truncate">{t.title}</p>
                          {t.suggested_role && <span className="text-[10px] text-muted-foreground">Rôle conseillé : {t.suggested_role}</span>}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {!kickoffAppliedAt && members.length > 0 && (
                            <select
                              value={taskAssignments[String(i)] || ""}
                              onChange={(e) =>
                                setTaskAssignments((prev) => ({ ...prev, [String(i)]: e.target.value }))
                              }
                              className="h-7 text-[11px] rounded-md border border-border bg-card px-2 max-w-[140px]"
                              title="Assigner à un membre"
                            >
                              <option value="">Non assigné</option>
                              {members.map((m) => (
                                <option key={m.id} value={String(m.userId || m.id)}>
                                  {m.name}{m.projectRole ? ` (${m.projectRole})` : ""}
                                </option>
                              ))}
                            </select>
                          )}
                          <Badge variant="secondary" className="text-[10px] capitalize shrink-0">{t.priority}</Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── MODE 2: AUDIT LIVRABLE VS GRILLE ── */}
      {mode === "audit" && (
        <div className="border rounded-2xl bg-card p-4 sm:p-5 space-y-4">
          <p className="text-xs text-muted-foreground">
            Comparez votre brouillon de rapport ou vos slides avec les consignes du prof pour repérer les oublis avant le rendu.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Livrable à auditer (Rapport / Slides) *</Label>
              <select
                value={auditDeliverableId}
                onChange={(e) => setAuditDeliverableId(e.target.value)}
                className="mt-1 w-full h-9 text-xs rounded-md border border-border bg-background px-2.5"
              >
                <option value="">Sélectionner un fichier...</option>
                {files.map((f) => (
                  <option key={f.id} value={String(f.id)}>{f.title}</option>
                ))}
              </select>
            </div>
            <div>
              <Label className="text-xs">Grille / Sujet du prof (optionnel)</Label>
              <select
                value={auditRubricId}
                onChange={(e) => setAuditRubricId(e.target.value)}
                className="mt-1 w-full h-9 text-xs rounded-md border border-border bg-background px-2.5"
              >
                <option value="">Utiliser le cadrage / grille épinglée</option>
                {files.map((f) => (
                  <option key={f.id} value={String(f.id)}>{f.title}</option>
                ))}
              </select>
            </div>
          </div>

          <Button
            onClick={() => void handleRunAudit()}
            disabled={generatingAudit || !auditDeliverableId}
            className="bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white gap-2 text-xs transition-all"
          >
            {generatingAudit ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardText className="h-4 w-4" weight="fill" />}
            {generatingAudit ? "Audit du livrable en cours..." : "Auditer le livrable face aux consignes"}
          </Button>

          {auditResult && (
            <div className="mt-4 pt-4 border-t space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/30 p-4 border">
                <div className="space-y-1 max-w-xl">
                  <h4 className="font-bold text-sm">Diagnostic de conformité</h4>
                  <p className="text-xs text-muted-foreground leading-relaxed">{auditResult.executive_summary}</p>
                </div>
                <div className="text-center px-4 py-2 rounded-xl bg-background border shrink-0">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Score estimé</p>
                  <p className={cn("text-2xl font-bold", auditResult.conformity_score >= 75 ? "text-emerald-600" : auditResult.conformity_score >= 50 ? "text-amber-600" : "text-red-600")}>
                    {auditResult.conformity_score}/100
                  </p>
                </div>
              </div>

              {Array.isArray(auditResult.strengths) && auditResult.strengths.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-emerald-600">Points forts</p>
                  <ul className="space-y-1 text-xs text-muted-foreground">
                    {auditResult.strengths.map((s: string, i: number) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <CheckCircle className="h-3.5 w-3.5 text-emerald-500 mt-0.5 shrink-0" weight="fill" />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {Array.isArray(auditResult.missing_or_weak_points) && auditResult.missing_or_weak_points.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-red-600">Points à corriger avant le rendu</p>
                  {auditResult.missing_or_weak_points.map((pt, idx) => (
                    <div key={idx} className="border rounded-xl p-3 bg-background space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Warning className="h-4 w-4 text-amber-500 shrink-0" weight="fill" />
                          <span className="text-xs font-semibold">{pt.criterion}</span>
                        </div>
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] uppercase",
                            pt.severity === "high" ? "border-red-500/40 text-red-600 bg-red-500/10" : "border-amber-500/40 text-amber-700 bg-amber-500/10"
                          )}
                        >
                          {pt.severity}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">{pt.explanation}</p>
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/40">
                        <span className="text-[11px] text-foreground/80 font-medium truncate">
                          Action : {pt.suggested_fix_task}
                        </span>
                        {(() => {
                          const alreadyInKanban =
                            createdFixIdx.has(idx) ||
                            existingTaskTitleKeys.has(pt.suggested_fix_task.slice(0, 200).trim().toLowerCase().replace(/\s+/g, " "));
                          return (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px] gap-1 shrink-0 active:scale-[0.98] transition-all"
                              disabled={alreadyInKanban}
                              onClick={() => void handleCreateFixTask(idx, pt.suggested_fix_task, pt.explanation, pt.severity)}
                            >
                              {creatingFixIdx.has(idx) ? (
                                <>
                                  <Loader2 className="h-3 w-3 animate-spin text-emerald-600" /> Ajout...
                                </>
                              ) : alreadyInKanban ? (
                                <>
                                  <CheckCircle className="h-3 w-3 text-emerald-600" weight="fill" /> Ajoutée
                                </>
                              ) : (
                                <>
                                  <Plus className="h-3 w-3" /> <Kanban className="h-3 w-3" /> Kanban
                                </>
                              )}
                            </Button>
                          );
                        })()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── MODE 3: COACH SOUTENANCE ── */}
      {mode === "defense" && (
        <div className="border rounded-2xl bg-card p-4 sm:p-5 space-y-4">
          <p className="text-xs text-muted-foreground">
            Obtenez une répartition du temps de parole par membre et anticipez les questions pièges du jury à partir de votre support.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <Label className="text-xs">Document support (Rapport ou Slides) *</Label>
              <select
                value={defenseFileId}
                onChange={(e) => setDefenseFileId(e.target.value)}
                className="mt-1 w-full h-9 text-xs rounded-md border border-border bg-background px-2.5"
              >
                <option value="">Sélectionner un fichier...</option>
                {files.map((f) => (
                  <option key={f.id} value={String(f.id)}>{f.title}</option>
                ))}
              </select>
            </div>
            <div>
              <Label className="text-xs">Durée de soutenance (min)</Label>
              <Input
                type="number"
                min={5}
                max={90}
                value={defenseDuration}
                onChange={(e) => setDefenseDuration(Math.max(5, Math.min(90, Number(e.target.value) || 15)))}
                className="mt-1 h-9 text-xs"
              />
            </div>
          </div>

          <Button
            onClick={() => void handleRunDefenseCoach()}
            disabled={generatingDefense || !defenseFileId}
            className="bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white gap-2 text-xs transition-all"
          >
            {generatingDefense ? <Loader2 className="h-4 w-4 animate-spin" /> : <Presentation className="h-4 w-4" weight="fill" />}
            {generatingDefense ? "Préparation de la soutenance..." : "Générer la répartition orale & questions du jury"}
          </Button>

          {defenseResult && (
            <div className="mt-4 pt-4 border-t space-y-5">
              {defenseResult.opening_hook && (
                <div className="rounded-xl bg-emerald-500/[0.07] border border-emerald-500/25 p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Phrase d'accroche suggérée
                  </p>
                  <p className="text-xs sm:text-sm italic text-foreground mt-1">« {defenseResult.opening_hook} »</p>
                </div>
              )}

              {Array.isArray(defenseResult.speaking_plan) && defenseResult.speaking_plan.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    Répartition du temps de parole ({defenseResult.total_duration_minutes} min)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {defenseResult.speaking_plan.map((slot, i) => (
                      <div key={i} className="border rounded-xl p-3 bg-background space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold">{slot.speaker}</span>
                          <Badge variant="secondary" className="text-[10px]">{slot.minutes} min</Badge>
                        </div>
                        <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">{slot.section}</p>
                        {Array.isArray(slot.key_points) && (
                          <ul className="text-[11px] text-muted-foreground space-y-0.5">
                            {slot.key_points.map((kp: string, k: number) => (
                              <li key={k}>• {kp}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {Array.isArray(defenseResult.jury_questions) && defenseResult.jury_questions.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Simulation Questions du Jury ({defenseResult.jury_questions.length})
                  </p>
                  {defenseResult.jury_questions.map((q, idx) => {
                    const revealed = revealedQuestions.has(idx);
                    return (
                      <div key={idx} className="border rounded-xl p-3.5 bg-background space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs sm:text-sm font-semibold text-foreground">{q.question}</p>
                          <Badge variant="outline" className="text-[10px] capitalize shrink-0">{q.category}</Badge>
                        </div>

                        {revealed ? (
                          <div className="space-y-1.5 pt-1 border-t border-border/40 text-xs">
                            <p className="text-emerald-700 dark:text-emerald-400">
                              <strong>Piste de réponse :</strong> {q.strong_answer_outline}
                            </p>
                            {q.trap_to_avoid && (
                              <p className="text-amber-700 dark:text-amber-400">
                                <strong>Piège à éviter :</strong> {q.trap_to_avoid}
                              </p>
                            )}
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 text-xs gap-1 px-2 text-primary"
                            onClick={() => setRevealedQuestions((prev) => new Set(prev).add(idx))}
                          >
                            <Eye className="h-3.5 w-3.5" /> Voir les pistes de réponse
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
