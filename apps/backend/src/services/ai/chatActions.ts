/**
 * Sphera Hybrid Agentic Chat Actions
 *
 * Provider-agnostic structured [ACTION]{...}[/ACTION] protocol:
 * - Lightweight, zero-quota, reversible actions (`remember_note`, `add_subject_exam`)
 *   execute automatically at the end of the assistant turn with instant Undo support.
 * - Heavy / quota-consuming or artefact-creating actions (`save_note`, `generate_artefact`,
 *   `create_course_session`, `rebalance_plan`) surface as 1-click confirmation cards.
 */

import { z } from "zod";
import { type Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { encodeHashId } from "../../lib/hashids.js";
import { parseJsonWithFallback } from "./json.js";
import {
  invalidateLearningMemoryCache,
  invalidatePreferencesCache,
  sanitizeLearningNotes,
} from "./userContext.js";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const rememberNoteSchema = z.object({
  type: z.literal("remember_note"),
  note: z.string().trim().min(3).max(140),
});

const addSubjectExamSchema = z.object({
  type: z.literal("add_subject_exam"),
  name: z.string().trim().min(1).max(100),
  examDate: z
    .string()
    .trim()
    .regex(ISO_DATE_RE)
    .nullable()
    .optional(),
  weight: z.coerce.number().int().min(1).max(5).optional(),
});

const rebalancePlanSchema = z.object({
  type: z.literal("rebalance_plan"),
  dailyLoad: z.coerce.number().int().min(1).max(3).optional(),
  summary: z.string().trim().max(160).optional(),
});

const saveNoteSchema = z.object({
  type: z.literal("save_note"),
  title: z.string().trim().min(1).max(100),
  content: z.string().trim().max(16_000).optional(),
});

export const AGENTIC_STUDY_TOOLS = ["fiche", "quiz", "flashcards", "mindmap"] as const;
export type AgenticStudyTool = (typeof AGENTIC_STUDY_TOOLS)[number];
const AGENTIC_STUDY_TOOL_SET = new Set<string>(AGENTIC_STUDY_TOOLS);

function sanitizeAgenticTools(raw: unknown): AgenticStudyTool[] {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  const cleaned: AgenticStudyTool[] = [];
  for (const item of list) {
    const normalized = String(item ?? "").trim().toLowerCase();
    if (AGENTIC_STUDY_TOOL_SET.has(normalized) && !cleaned.includes(normalized as AgenticStudyTool)) {
      cleaned.push(normalized as AgenticStudyTool);
    }
  }
  return cleaned.length > 0 ? cleaned.slice(0, 4) : ["fiche"];
}

const generateArtefactSchema = z.object({
  type: z.literal("generate_artefact"),
  toolType: z.enum(["flashcards", "quiz"]),
  topic: z.string().trim().min(1).max(120),
  useAttachedCourse: z.boolean().optional(),
  subjectId: z.coerce.number().int().positive().optional(),
  subjectName: z.string().trim().min(1).max(100).optional(),
});

const createCourseSessionSchema = z.object({
  type: z.literal("create_course_session"),
  title: z.string().trim().min(1).max(120),
  tools: z.preprocess(sanitizeAgenticTools, z.array(z.enum(AGENTIC_STUDY_TOOLS)).min(1).max(4)),
  useAttachedCourse: z.boolean().optional(),
  subjectId: z.coerce.number().int().positive().optional(),
  subjectName: z.string().trim().min(1).max(100).optional(),
});

const crossAnnaleWithSubjectSchema = z.object({
  type: z.literal("cross_annale_with_subject"),
  annaleId: z.coerce.number().int().positive().optional(),
  annaleTitle: z.string().trim().max(120).optional(),
  subjectId: z.coerce.number().int().positive().optional(),
  subjectName: z.string().trim().max(100).optional(),
  mode: z.enum(["complete", "rapide"]).optional(),
});

export const chatActionSchema = z.discriminatedUnion("type", [
  rememberNoteSchema,
  addSubjectExamSchema,
  rebalancePlanSchema,
  saveNoteSchema,
  generateArtefactSchema,
  createCourseSessionSchema,
  crossAnnaleWithSubjectSchema,
]);

export type ChatActionSpec = z.infer<typeof chatActionSchema>;

export type ChatActionUndoPayload =
  | { type: "remember_note"; note: string }
  | {
      type: "add_subject_exam";
      subjectId: number;
      created: boolean;
      previousExamDate: string | null;
      previousWeight: number;
    };

export interface ChatActionEnvelope {
  id: string;
  action: ChatActionSpec;
  status: "pending" | "executed" | "undone" | "error";
  summary?: string;
  linkUrl?: string;
  linkLabel?: string;
  undoPayload?: ChatActionUndoPayload;
}

const SUBJECT_PALETTE = [
  "#22c55e",
  "#06b6d4",
  "#8b5cf6",
  "#f59e0b",
  "#f43f5e",
  "#3b82f6",
  "#ec4899",
  "#14b8a6",
];

const MAX_LIGHTWEIGHT_ACTIONS_PER_TURN = 5;
const MAX_HEAVY_ACTIONS_PER_TURN = 2;

/**
 * Safely extract and validate `[ACTION]{...}[/ACTION]` blocks from an AI reply:
 * - Up to 5 zero-quota lightweight actions (`remember_note`, `add_subject_exam`) per turn
 *   (e.g. adding multiple exam dates from a single prompt or voice clip).
 * - Up to 2 heavy confirmation-card actions per turn, with automatic merging when the model
 *   emits multiple study generation blocks (`generate_artefact` / `create_course_session`) in
 *   the same turn so the student gets one clean unified card instead of duplicate sessions.
 * Malformed or unrecognized blocks are silently discarded so chat UX never breaks.
 */
export function parseChatActions(rawAnswer: string): ChatActionSpec[] {
  if (!rawAnswer || !rawAnswer.includes("[ACTION]")) return [];

  const matches = [...rawAnswer.matchAll(/\[ACTION\]([\s\S]*?)\[\/ACTION\]/gi)];
  const lightweight: ChatActionSpec[] = [];
  const rawHeavy: ChatActionSpec[] = [];

  for (const m of matches) {
    const body = (m[1] || "").trim();
    if (!body) continue;
    try {
      const parsed = parseJsonWithFallback(body);
      const validated = chatActionSchema.safeParse(parsed);
      if (!validated.success) continue;

      const act = validated.data;
      if (act.type === "remember_note" || act.type === "add_subject_exam") {
        if (lightweight.length < MAX_LIGHTWEIGHT_ACTIONS_PER_TURN) {
          lightweight.push(act);
        }
      } else {
        rawHeavy.push(act);
      }
    } catch {
      // Ignore unparseable action block gracefully
    }
  }

  // Merge multiple study generation actions in the same turn into one unified create_course_session
  const studyGenActions = rawHeavy.filter(
    (a): a is Extract<ChatActionSpec, { type: "generate_artefact" | "create_course_session" }> =>
      a.type === "generate_artefact" || a.type === "create_course_session",
  );
  const otherHeavy = rawHeavy.filter(
    (a) => a.type !== "generate_artefact" && a.type !== "create_course_session",
  );

  let mergedStudyActions: ChatActionSpec[] = studyGenActions;
  if (studyGenActions.length >= 2) {
    const combinedTools: AgenticStudyTool[] = [];
    let primaryTitle = "";
    let useAttachedCourse: boolean | undefined;
    let subjectId: number | undefined;
    let subjectName: string | undefined;

    for (const act of studyGenActions) {
      if (!subjectId && act.subjectId) subjectId = act.subjectId;
      if (!subjectName && act.subjectName) subjectName = act.subjectName;
      if (act.type === "create_course_session") {
        if (!primaryTitle) primaryTitle = act.title;
        for (const t of act.tools) {
          if (!combinedTools.includes(t)) combinedTools.push(t);
        }
        if (act.useAttachedCourse === false) useAttachedCourse = false;
        else if (act.useAttachedCourse === true && useAttachedCourse === undefined) {
          useAttachedCourse = true;
        }
      } else {
        if (!primaryTitle) primaryTitle = act.topic;
        if (!combinedTools.includes(act.toolType)) combinedTools.push(act.toolType);
        if (act.useAttachedCourse === false) useAttachedCourse = false;
        else if (act.useAttachedCourse === true && useAttachedCourse === undefined) {
          useAttachedCourse = true;
        }
      }
    }

    mergedStudyActions = [
      {
        type: "create_course_session",
        title: primaryTitle || "Session de révision",
        tools: combinedTools.length > 0 ? combinedTools.slice(0, 4) : ["fiche"],
        ...(useAttachedCourse !== undefined ? { useAttachedCourse } : {}),
        ...(subjectId !== undefined ? { subjectId } : {}),
        ...(subjectName ? { subjectName } : {}),
      },
    ];
  }

  const heavy = [...otherHeavy, ...mergedStudyActions].slice(0, MAX_HEAVY_ACTIONS_PER_TURN);
  return [...lightweight, ...heavy];
}

/**
 * Strip `[ACTION]...[/ACTION]` and `[SUGGESTIONS]...[/SUGGESTIONS]` tags cleanly
 * so saved notes / generated source text never contain raw protocol markup.
 */
export function stripChatProtocolBlocks(rawAnswer: string): string {
  return (rawAnswer || "")
    .replace(/\[ACTION\][\s\S]*?(?:\[\/ACTION\]|$)/gi, "")
    .replace(/\[SUGGESTIONS\][\s\S]*?(?:\[\/SUGGESTIONS\]|$)/gi, "")
    .trim();
}

/**
 * Hybrid executor run right at the end of a chat turn:
 * - Auto-executes reversible, 0-quota lightweight actions (`remember_note`, `add_subject_exam`).
 * - Leaves heavier/quota actions as `pending` for 1-click confirmation in the UI.
 */
export async function processHybridChatActions(
  userId: number,
  actions: ChatActionSpec[],
): Promise<ChatActionEnvelope[]> {
  const envelopes: ChatActionEnvelope[] = [];

  for (let i = 0; i < actions.length; i++) {
    const action = actions[i];
    const id = `act-${Date.now()}-${i}`;

    if (action.type === "remember_note") {
      try {
        const existing = await prisma.spheraPreferences.findUnique({ where: { userId } });
        const currentNotes = sanitizeLearningNotes(existing?.learningNotes ?? []);
        const nextNotes = sanitizeLearningNotes([...currentNotes, action.note]);

        await prisma.spheraPreferences.upsert({
          where: { userId },
          create: {
            userId,
            memoryEnabled: true,
            learningNotes: nextNotes as unknown as Prisma.InputJsonValue,
          },
          update: {
            memoryEnabled: true,
            learningNotes: nextNotes as unknown as Prisma.InputJsonValue,
          },
        });
        invalidatePreferencesCache(userId);

        envelopes.push({
          id,
          action,
          status: "executed",
          summary: `Consigne enregistrée dans ta mémoire : « ${action.note} »`,
          undoPayload: { type: "remember_note", note: action.note },
        });
      } catch (err: any) {
        console.warn("[sphera-agent] remember_note failed:", err?.message || err);
        envelopes.push({
          id,
          action,
          status: "error",
          summary: "Impossible d'enregistrer cette consigne en mémoire.",
        });
      }
      continue;
    }

    if (action.type === "add_subject_exam") {
      try {
        const existingSubjects = await prisma.studySubject.findMany({
          where: { ownerId: userId },
        });
        const match = existingSubjects.find(
          (s) => s.name.trim().toLowerCase() === action.name.trim().toLowerCase(),
        );

        if (match) {
          const prevDate = match.examDate;
          const prevWeight = match.weight;
          const updated = await prisma.studySubject.update({
            where: { id: match.id },
            data: {
              ...(action.examDate !== undefined ? { examDate: action.examDate } : {}),
              ...(action.weight !== undefined ? { weight: action.weight } : {}),
            },
          });
          invalidateLearningMemoryCache(userId);
          const dateInfo = updated.examDate ? ` (examen le ${updated.examDate})` : "";
          const subjHash = encodeHashId(updated.id) || String(updated.id);
          envelopes.push({
            id,
            action,
            status: "executed",
            summary: `Matière « ${updated.name} » mise à jour${dateInfo}.`,
            linkUrl: `/subjects/${subjHash}`,
            linkLabel: "Ouvrir la matière",
            undoPayload: {
              type: "add_subject_exam",
              subjectId: updated.id,
              created: false,
              previousExamDate: prevDate,
              previousWeight: prevWeight,
            },
          });
        } else {
          const color = SUBJECT_PALETTE[existingSubjects.length % SUBJECT_PALETTE.length];
          const createdSubj = await prisma.studySubject.create({
            data: {
              ownerId: userId,
              name: action.name.trim(),
              examDate: action.examDate ?? null,
              weight: action.weight ?? 3,
              color,
            },
          });
          invalidateLearningMemoryCache(userId);
          const dateInfo = createdSubj.examDate ? ` — examen le ${createdSubj.examDate}` : "";
          const subjHash = encodeHashId(createdSubj.id) || String(createdSubj.id);
          envelopes.push({
            id,
            action,
            status: "executed",
            summary: `Matière « ${createdSubj.name} » ajoutée à ton espace${dateInfo}.`,
            linkUrl: `/subjects/${subjHash}`,
            linkLabel: "Ouvrir la matière",
            undoPayload: {
              type: "add_subject_exam",
              subjectId: createdSubj.id,
              created: true,
              previousExamDate: null,
              previousWeight: 3,
            },
          });
        }
      } catch (err: any) {
        console.warn("[sphera-agent] add_subject_exam failed:", err?.message || err);
        envelopes.push({
          id,
          action,
          status: "error",
          summary: "Impossible d'ajouter cette matière au planificateur.",
        });
      }
      continue;
    }

    // Heavy / artefact-creating / planning actions require explicit 1-click user confirmation
    envelopes.push({
      id,
      action,
      status: "pending",
    });
  }

  return envelopes;
}

export const undoActionPayloadSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("remember_note"),
    note: z.string().trim().min(1).max(160),
  }),
  z.object({
    type: z.literal("add_subject_exam"),
    subjectId: z.coerce.number().int().positive(),
    created: z.boolean(),
    previousExamDate: z.string().nullable(),
    previousWeight: z.coerce.number().int().min(1).max(5),
  }),
]);

function normalizeSubjectLabel(raw: string): string {
  return (raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Resolve a target StudySubject for an agentic chat action:
 * 1. Explicit `subjectId` owned by the user
 * 2. Explicit `subjectName` matched against existing active subjects (accent/case-insensitive),
 *    or automatically created when `createIfMissing` is true
 * 3. Fallback `fallbackSubjectId` (e.g. from persistent subject chat thread or `@Matière` context)
 */
export async function resolveOrCreateSubjectForAction(
  userId: number,
  options: {
    explicitSubjectId?: number | null;
    explicitSubjectName?: string | null;
    fallbackSubjectId?: number | null;
    createIfMissing?: boolean;
  },
): Promise<{ id: number; name: string; created: boolean } | null> {
  if (options.explicitSubjectId) {
    const owned = await prisma.studySubject.findFirst({
      where: { id: options.explicitSubjectId, ownerId: userId },
      select: { id: true, name: true },
    });
    if (owned) return { id: owned.id, name: owned.name, created: false };
  }

  const trimmedName = (options.explicitSubjectName || "").trim();
  if (trimmedName) {
    const targetNorm = normalizeSubjectLabel(trimmedName);
    const existing = await prisma.studySubject.findMany({
      where: { ownerId: userId, status: { not: "archive" } },
      select: { id: true, name: true },
      orderBy: { updatedAt: "desc" },
    });

    const exact = existing.find((s) => normalizeSubjectLabel(s.name) === targetNorm);
    if (exact) return { id: exact.id, name: exact.name, created: false };

    const fuzzy = existing.find((s) => {
      const n = normalizeSubjectLabel(s.name);
      return n.length >= 3 && targetNorm.length >= 3 && (n.includes(targetNorm) || targetNorm.includes(n));
    });
    if (fuzzy) return { id: fuzzy.id, name: fuzzy.name, created: false };

    if (options.createIfMissing) {
      const color = SUBJECT_PALETTE[existing.length % SUBJECT_PALETTE.length];
      const created = await prisma.studySubject.create({
        data: {
          ownerId: userId,
          name: trimmedName.slice(0, 100),
          examDate: null,
          weight: 3,
          color,
        },
        select: { id: true, name: true },
      });
      invalidateLearningMemoryCache(userId);
      return { id: created.id, name: created.name, created: true };
    }
  }

  if (options.fallbackSubjectId) {
    const fallback = await prisma.studySubject.findFirst({
      where: { id: options.fallbackSubjectId, ownerId: userId },
      select: { id: true, name: true },
    });
    if (fallback) return { id: fallback.id, name: fallback.name, created: false };
  }

  return null;
}

/** Reverse an auto-executed lightweight action cleanly. */
export async function undoLightweightChatAction(
  userId: number,
  payload: ChatActionUndoPayload,
): Promise<{ message: string }> {
  if (payload.type === "remember_note") {
    const existing = await prisma.spheraPreferences.findUnique({ where: { userId } });
    if (existing) {
      const currentNotes = sanitizeLearningNotes(existing.learningNotes);
      const targetLower = payload.note.trim().toLowerCase();
      const filtered = currentNotes.filter((n) => n.trim().toLowerCase() !== targetLower);
      await prisma.spheraPreferences.update({
        where: { userId },
        data: { learningNotes: filtered as unknown as Prisma.InputJsonValue },
      });
      invalidatePreferencesCache(userId);
    }
    return { message: "Consigne retirée de ta mémoire." };
  }

  const subject = await prisma.studySubject.findFirst({
    where: { id: payload.subjectId, ownerId: userId },
  });
  if (!subject) {
    return { message: "Matière déjà supprimée." };
  }

  if (payload.created) {
    await prisma.studySubject.delete({ where: { id: subject.id } });
    invalidateLearningMemoryCache(userId);
    return { message: `Matière « ${subject.name} » retirée du planificateur.` };
  }

  await prisma.studySubject.update({
    where: { id: subject.id },
    data: {
      examDate: payload.previousExamDate,
      weight: payload.previousWeight,
    },
  });
  invalidateLearningMemoryCache(userId);
  return { message: `Matière « ${subject.name} » restaurée.` };
}
