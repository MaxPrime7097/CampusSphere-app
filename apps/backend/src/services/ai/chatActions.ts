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

const generateArtefactSchema = z.object({
  type: z.literal("generate_artefact"),
  toolType: z.enum(["flashcards", "quiz"]),
  topic: z.string().trim().min(1).max(120),
});

const createCourseSessionSchema = z.object({
  type: z.literal("create_course_session"),
  title: z.string().trim().min(1).max(120),
  tools: z
    .array(z.enum(["fiche", "quiz", "flashcards"]))
    .min(1)
    .max(3)
    .default(["fiche"]),
});

export const chatActionSchema = z.discriminatedUnion("type", [
  rememberNoteSchema,
  addSubjectExamSchema,
  rebalancePlanSchema,
  saveNoteSchema,
  generateArtefactSchema,
  createCourseSessionSchema,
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

/**
 * Safely extract and validate up to 2 `[ACTION]{...}[/ACTION]` blocks from an AI reply.
 * Malformed or unrecognized blocks are silently discarded so chat UX never breaks.
 */
export function parseChatActions(rawAnswer: string): ChatActionSpec[] {
  if (!rawAnswer || !rawAnswer.includes("[ACTION]")) return [];

  const matches = [...rawAnswer.matchAll(/\[ACTION\]([\s\S]*?)\[\/ACTION\]/gi)];
  const results: ChatActionSpec[] = [];

  for (const m of matches) {
    const body = (m[1] || "").trim();
    if (!body) continue;
    try {
      const parsed = parseJsonWithFallback(body);
      const validated = chatActionSchema.safeParse(parsed);
      if (validated.success) {
        results.push(validated.data);
        if (results.length >= 2) break;
      }
    } catch {
      // Ignore unparseable action block gracefully
    }
  }

  return results;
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
          envelopes.push({
            id,
            action,
            status: "executed",
            summary: `Matière « ${updated.name} » mise à jour${dateInfo}.`,
            linkUrl: "/plan",
            linkLabel: "Voir le planificateur",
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
          envelopes.push({
            id,
            action,
            status: "executed",
            summary: `Matière « ${createdSubj.name} » ajoutée au planificateur${dateInfo}.`,
            linkUrl: "/plan",
            linkLabel: "Voir le planificateur",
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
