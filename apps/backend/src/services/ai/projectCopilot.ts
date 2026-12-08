/**
 * Sphera Project Copilot AI service.
 *
 * Powers four structured workflows for Projet Spheres:
 * 1. Day-1 auto-framing (brief summary, expected format, retro-planned milestones, Kanban tasks)
 * 2. Deliverable audit against professor's rubric / brief
 * 3. Defense coach (speaking time allocation + jury Q&A simulation)
 * 4. Express meeting summary (raw notes -> 3-line decisions + action items)
 */

import { z } from "zod";
import { badRequest, serviceUnavailable } from "../../lib/errors.js";
import { parseJsonWithFallback, UnparseableModelOutputError } from "./json.js";
import { AllProvidersFailedError, callWithFallback } from "./providers.js";

const MAX_INPUT_CHARS = 120_000;

function clampSource(text: string): string {
  return text.trim().slice(0, MAX_INPUT_CHARS);
}

function asAiError(error: unknown): Error {
  if (error instanceof AllProvidersFailedError) {
    return serviceUnavailable("Le service IA Sphera est temporairement indisponible. Réessaie dans un instant.");
  }
  if (error instanceof UnparseableModelOutputError) {
    return serviceUnavailable("La réponse de Sphera était incomplète. Réessaie.");
  }
  return error instanceof Error ? error : new Error(String(error));
}

// ── Zod schemas for strict structured validation ────────────────────────────

export const KickoffPlanSchema = z.object({
  brief_summary: z.string().min(1),
  expected_format: z.string().default(""),
  evaluation_criteria: z.array(z.string()).default([]),
  suggested_roles: z.array(z.string()).default([]),
  milestones: z
    .array(
      z.object({
        title: z.string().min(1).max(160),
        description: z.string().default(""),
        days_before_deadline: z.number().int().min(2).max(180).default(7),
        due_date: z.string().nullable().optional(),
      }),
    )
    .min(1)
    .max(8),
  tasks: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        description: z.string().default(""),
        priority: z.enum(["low", "medium", "high"]).default("medium"),
        milestone_index: z.number().int().min(0).default(0),
        suggested_role: z.string().default(""),
      }),
    )
    .min(1)
    .max(20),
});

export type KickoffPlan = z.infer<typeof KickoffPlanSchema>;

export const DeliverableAuditSchema = z.object({
  conformity_score: z.number().min(0).max(100),
  executive_summary: z.string().min(1),
  strengths: z.array(z.string()).default([]),
  missing_or_weak_points: z
    .array(
      z.object({
        criterion: z.string().min(1),
        severity: z.enum(["high", "medium", "low"]).default("medium"),
        explanation: z.string().min(1),
        suggested_fix_task: z.string().min(1),
      }),
    )
    .default([]),
  coherence_and_form_notes: z.array(z.string()).default([]),
});

export type DeliverableAudit = z.infer<typeof DeliverableAuditSchema>;

export const DefenseCoachSchema = z.object({
  total_duration_minutes: z.number().int().min(3).max(120),
  opening_hook: z.string().default(""),
  speaking_plan: z
    .array(
      z.object({
        speaker: z.string().min(1),
        role: z.string().default(""),
        section: z.string().min(1),
        minutes: z.number().positive(),
        key_points: z.array(z.string()).default([]),
      }),
    )
    .default([]),
  jury_questions: z
    .array(
      z.object({
        category: z.enum(["technique", "methodologique", "critique"]).default("technique"),
        question: z.string().min(1),
        strong_answer_outline: z.string().min(1),
        trap_to_avoid: z.string().default(""),
      }),
    )
    .min(1)
    .max(15),
});

export type DefenseCoach = z.infer<typeof DefenseCoachSchema>;

export const MeetingSummarySchema = z.object({
  title: z.string().min(1).max(200),
  decisions: z.string().min(1),
  action_items: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        assignee_name: z.string().optional(),
      }),
    )
    .default([]),
});

export type MeetingSummary = z.infer<typeof MeetingSummarySchema>;

// ── Helper: compute concrete milestone dates from deadline ──────────────────

export function attachMilestoneDates(plan: KickoffPlan, deadlineIso?: string | null, now: Date = new Date()): KickoffPlan {
  if (!deadlineIso) return plan;
  const deadline = new Date(deadlineIso);
  if (Number.isNaN(deadline.getTime())) return plan;

  const dayMs = 24 * 60 * 60 * 1000;
  const latestSafeMs = deadline.getTime() - 2 * dayMs; // at least 48h before official deadline
  const totalSpanMs = Math.max(dayMs, latestSafeMs - now.getTime());
  const count = plan.milestones.length;

  const milestones = plan.milestones.map((m, idx) => {
    const requestedMs = deadline.getTime() - Math.max(2, m.days_before_deadline) * dayMs;
    const evenMs = now.getTime() + ((idx + 1) / count) * totalSpanMs;
    const clampedMs = Math.min(latestSafeMs, Math.max(now.getTime() + dayMs, requestedMs > now.getTime() ? requestedMs : evenMs));
    return {
      ...m,
      due_date: new Date(clampedMs).toISOString(),
    };
  });

  return { ...plan, milestones };
}

export function parseKickoffPlanJson(raw: string, deadlineIso?: string | null): KickoffPlan {
  const parsed = parseJsonWithFallback(raw);
  const validated = KickoffPlanSchema.parse(parsed);
  return attachMilestoneDates(validated, deadlineIso);
}

export function parseDeliverableAuditJson(raw: string): DeliverableAudit {
  const parsed = parseJsonWithFallback(raw);
  return DeliverableAuditSchema.parse(parsed);
}

export function parseDefenseCoachJson(raw: string): DefenseCoach {
  const parsed = parseJsonWithFallback(raw);
  return DefenseCoachSchema.parse(parsed);
}

export function parseMeetingSummaryJson(raw: string): MeetingSummary {
  const parsed = parseJsonWithFallback(raw);
  return MeetingSummarySchema.parse(parsed);
}

// ── AI Generation Functions ─────────────────────────────────────────────────

export async function generateProjectKickoff(input: {
  sourceText: string;
  sphereName: string;
  deadlineIso?: string | null;
  memberCount?: number;
  userId?: number;
}): Promise<KickoffPlan> {
  const text = clampSource(input.sourceText);
  if (text.length < 30) {
    throw badRequest("Le texte du sujet est trop court pour générer un cadrage (minimum 30 caractères).");
  }

  const prompt = `Tu es Sphera, copilote IA de gestion de projet universitaire.
Analyse le sujet/consigne ci-dessous pour le projet "${input.sphereName}" (équipe de ${input.memberCount || 3} étudiants${input.deadlineIso ? `, date de rendu officiel : ${input.deadlineIso}` : ""}).

Réponds STRICTEMENT en JSON valide (sans markdown ni texte autour) avec la structure exacte suivante :
{
  "brief_summary": "Synthèse claire et actionnable des consignes en 4-6 lignes",
  "expected_format": "Format attendu du livrable (ex: Rapport PDF 15 pages + Slides 10 min + Code GitHub)",
  "evaluation_criteria": ["Critère de notation 1", "Critère 2"],
  "suggested_roles": ["Coordinateur", "Recherche", "Rédaction", "Développement / Maquette", "Slides & Relecture"],
  "milestones": [
    { "title": "Nom de l'étape", "description": "Ce qui doit être prêt", "days_before_deadline": 14 }
  ],
  "tasks": [
    { "title": "Action concrète", "description": "Détail court", "priority": "high|medium|low", "milestone_index": 0, "suggested_role": "Rédaction" }
  ]
}

Règles :
- 4 à 6 jalons chronologiques (le dernier jalon doit avoir days_before_deadline >= 2 pour garder 48h de marge avant le rendu).
- 6 à 12 tâches concrètes, actionnables, réparties sur les jalons via milestone_index (0 à N-1).
- Langue : français.

SUJET / CONSIGNES :
${text}`;

  try {
    const raw = await callWithFallback(prompt, 3500, {
      toolType: "project_kickoff",
      userId: input.userId,
    });
    return parseKickoffPlanJson(raw, input.deadlineIso);
  } catch (error) {
    throw asAiError(error);
  }
}

export async function auditProjectDeliverable(input: {
  deliverableText: string;
  rubricText?: string;
  briefText?: string;
  sphereName: string;
  userId?: number;
}): Promise<DeliverableAudit> {
  const deliverable = clampSource(input.deliverableText);
  if (deliverable.length < 50) {
    throw badRequest("Le livrable ne contient pas assez de texte extractible pour être audité.");
  }

  const rubric = input.rubricText ? clampSource(input.rubricText).slice(0, 25_000) : "";
  const brief = input.briefText ? input.briefText.slice(0, 6_000) : "";

  const prompt = `Tu es Sphera, évaluateur académique exigeant et bienveillant.
Audite le livrable étudiant du projet "${input.sphereName}" par rapport aux consignes et à la grille d'évaluation.

Réponds STRICTEMENT en JSON valide (sans markdown ni texte autour) :
{
  "conformity_score": 78,
  "executive_summary": "Diagnostic global clair en 3-4 phrases",
  "strengths": ["Point fort concret 1", "Point fort 2"],
  "missing_or_weak_points": [
    {
      "criterion": "Critère ou partie concernée",
      "severity": "high|medium|low",
      "explanation": "Pourquoi cela risque de faire perdre des points",
      "suggested_fix_task": "Titre d'une tâche Kanban concrète pour corriger ça"
    }
  ],
  "coherence_and_form_notes": ["Remarque style / structure / bibliographie / mise en page"]
}

CONSIGNES DU PROJET :
${brief || "Non fournies"}

GRILLE D'ÉVALUATION :
${rubric || "Non fournie (évalue selon les standards universitaires rigoureux)"}

LIVRABLE À AUDITER :
${deliverable}`;

  try {
    const raw = await callWithFallback(prompt, 3200, {
      toolType: "project_audit",
      userId: input.userId,
    });
    return parseDeliverableAuditJson(raw);
  } catch (error) {
    throw asAiError(error);
  }
}

export async function generateDefenseCoach(input: {
  deliverableText: string;
  sphereName: string;
  durationMinutes: number;
  members: Array<{ name: string; projectRole?: string }>;
  userId?: number;
}): Promise<DefenseCoach> {
  const deliverable = clampSource(input.deliverableText);
  if (deliverable.length < 50) {
    throw badRequest("Le document ne contient pas assez de texte pour préparer la soutenance.");
  }

  const membersDesc =
    input.members.length > 0
      ? input.members.map((m) => `- ${m.name}${m.projectRole ? ` (${m.projectRole})` : ""}`).join("\n")
      : "- Étudiant 1\n- Étudiant 2";

  const prompt = `Tu es Sphera, coach de soutenance universitaire.
Prépare la soutenance du projet "${input.sphereName}" pour une durée totale de ${input.durationMinutes} minutes avec les membres suivants :
${membersDesc}

Réponds STRICTEMENT en JSON valide (sans markdown ni texte autour) :
{
  "total_duration_minutes": ${input.durationMinutes},
  "opening_hook": "Phrase d'accroche percutante pour démarrer la soutenance",
  "speaking_plan": [
    {
      "speaker": "Nom du membre",
      "role": "Rôle",
      "section": "Introduction & Problématique",
      "minutes": 3,
      "key_points": ["Point clé 1", "Point clé 2"]
    }
  ],
  "jury_questions": [
    {
      "category": "technique|methodologique|critique",
      "question": "Question réaliste et pointue que poserait le jury",
      "strong_answer_outline": "Structure d'une réponse convaincante et argumentée",
      "trap_to_avoid": "Erreur classique à éviter"
    }
  ]
}

Règles :
- La somme des minutes de speaking_plan doit correspondre à environ ${input.durationMinutes} minutes.
- Génère 8 à 10 questions variées (techniques, méthodologiques et critiques/pièges) directement ancrées dans le contenu du livrable.
- Langue : français.

CONTENU DU LIVRABLE :
${deliverable}`;

  try {
    const raw = await callWithFallback(prompt, 3500, {
      toolType: "project_defense",
      userId: input.userId,
    });
    return parseDefenseCoachJson(raw);
  } catch (error) {
    throw asAiError(error);
  }
}

export async function summarizeNotesToMeetingReport(input: {
  rawNotes: string;
  sphereName: string;
  userId?: number;
}): Promise<MeetingSummary> {
  const text = input.rawNotes.trim().slice(0, 20_000);
  if (text.length < 20) {
    throw badRequest("Saisis au moins quelques lignes de notes pour générer un compte-rendu.");
  }

  const prompt = `Tu es Sphera. Transforme ces notes en vrac de réunion du projet "${input.sphereName}" en un mini compte-rendu ultra clair de 3 à 5 lignes maximum.

Réponds STRICTEMENT en JSON valide :
{
  "title": "Titre court du point (ex: Point d'avancement — Validation du plan)",
  "decisions": "Les décisions clés prises en 3 lignes synthétiques",
  "action_items": [
    { "title": "Action concrète à faire", "assignee_name": "Prénom si mentionné" }
  ]
}

NOTES BRUTES :
${text}`;

  try {
    const raw = await callWithFallback(prompt, 1400, {
      toolType: "project_meeting_summary",
      userId: input.userId,
    });
    return parseMeetingSummaryJson(raw);
  } catch (error) {
    throw asAiError(error);
  }
}
