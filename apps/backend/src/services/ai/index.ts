/**
 * Sphera generation — the layer between the routes and the model providers.
 *
 * Each function validates its input, builds a prompt, runs the fallback chain and
 * parses the result. Failures surface as typed API errors so routes never have to
 * guess whether a rejection is the student's problem (400) or ours (503).
 */

import { badRequest, serviceUnavailable } from "../../lib/errors.js";
import { parseJsonWithFallback, UnparseableModelOutputError } from "./json.js";
import { annalePrompt, qaPrompt, freeChatPrompt, suggestionsPrompt, toolPrompt, quizFromSelectionPrompt, flashcardFromSelectionPrompt, quizFromTopicPrompt, synthesizeTopicMaterialPrompt, type AnnaleMode, type AttachedDocumentExcerpt, type ChatMode, type ToolType } from "./prompts.js";
import { AllProvidersFailedError, callWithFallback, streamWithFallback, TOKENS_ANNALE, TOKENS_DEFAULT, TOKENS_FICHE, TOKENS_FLASHCARDS, TOKENS_QUIZ, type VisionImageInput } from "./providers.js";
export { isVisionConfigured, type VisionImageInput } from "./providers.js";
export type { AttachedDocumentExcerpt } from "./prompts.js";
export {
  getRelevantSpheraKnowledge,
  isSpheraSelfKnowledgeQuery,
} from "./spheraKnowledge.js";
import { getRelevantSpheraKnowledge } from "./spheraKnowledge.js";
export {
  isVoiceTranscriptionConfigured,
  transcribeAudioWithGroq,
} from "./voiceTranscription.js";
export {
  chatActionSchema,
  parseChatActions,
  processHybridChatActions,
  resolveOrCreateSubjectForAction,
  stripChatProtocolBlocks,
  undoActionPayloadSchema,
  undoLightweightChatAction,
  type ChatActionEnvelope,
  type ChatActionSpec,
  type ChatActionUndoPayload,
} from "./chatActions.js";
import {
  buildContextPrefix,
  buildLearningMemoryPrefix,
  buildLearningNotesPrefix,
  buildStyleInstructions,
  getUserAcademicContext,
  getUserLearningMemory,
  getUserPreferences,
} from "./userContext.js";
import { extractRelevantPassages, type QaEntry } from "./rag.js";
export { type QaEntry } from "./rag.js";
export {
  buildSearchQuery,
  isWebSearchConfigured,
  planWebSearch,
  searchWeb,
  type WebSource,
} from "./webSearch.js";
import type { WebSource } from "./webSearch.js";

/** Below this, a document has no usable content — usually a failed scan. */
export const MIN_SOURCE_CHARS = 50;

/** Above this, we reject to prevent budget explosion and context window overflow. */
export const MAX_SOURCE_CHARS = 500_000;

export const VALID_TOOL_TYPES: readonly ToolType[] = ["fiche", "quiz", "flashcards", "mindmap", "audio"];

export const isToolType = (value: string): value is ToolType =>
  (VALID_TOOL_TYPES as readonly string[]).includes(value);

/** Token budget per tool type. Fiche, quiz, and flashcards need generous room for structured content. */
const TOOL_TOKENS: Record<ToolType, number> = {
  fiche: TOKENS_FICHE,
  quiz: TOKENS_QUIZ,
  flashcards: TOKENS_FLASHCARDS,
  mindmap: 4000,
  audio: 4000,
};

/**
 * Map a generation failure onto the right status.
 *
 * Provider exhaustion and unparseable output are both 503: the student did nothing
 * wrong and retrying may work. Anything else propagates unchanged.
 *
 * Internal error details are logged server-side but never exposed to the client.
 */
function asApiError(error: unknown): Error {
  if (error instanceof AllProvidersFailedError) {
    console.error("[sphera-ai] All providers failed:", error.message);
    return serviceUnavailable("La génération IA a échoué. Réessaie dans quelques instants.");
  }
  if (error instanceof UnparseableModelOutputError) {
    console.error("[sphera-ai] Unparseable model output:", error.message);
    return serviceUnavailable("La réponse de l'IA était illisible. Réessaie.");
  }
  return error instanceof Error ? error : new Error(String(error));
}

function assertUsableSource(text: string, what = "Le texte extrait"): void {
  if (!text || text.length < MIN_SOURCE_CHARS) {
    throw badRequest(
      `${what} est trop court. Ce document ne contient pas de texte extractible. ` +
        "Essaie avec un document numérique contenant du vrai texte.",
    );
  }
  if (text.length > MAX_SOURCE_CHARS) {
    throw badRequest(
      `${what} est trop long (${Math.round(text.length / 1000)}k caractères). ` +
        `La limite est de ${Math.round(MAX_SOURCE_CHARS / 1000)}k caractères. ` +
        "Essaie avec un extrait plus court ou un chapitre spécifique.",
    );
  }
}

async function resolveContextPrefix(
  userId?: number,
  options?: { ignoreLanguageOverride?: boolean; includeLearningMemory?: boolean },
): Promise<string> {
  if (!userId) return "";
  try {
    const [context, prefs, learningMemory] = await Promise.all([
      getUserAcademicContext(userId),
      getUserPreferences(userId),
      options?.includeLearningMemory ? getUserLearningMemory(userId) : Promise.resolve(null),
    ]);
    const academicPrefix = buildContextPrefix(context);
    const effectivePrefs =
      prefs && options?.ignoreLanguageOverride
        ? { ...prefs, defaultLanguage: "auto" }
        : prefs;
    const stylePrefix = buildStyleInstructions(effectivePrefs);
    const memoryPrefix = options?.includeLearningMemory
      ? buildLearningMemoryPrefix(learningMemory)
      : buildLearningNotesPrefix(prefs);
    return academicPrefix + stylePrefix + memoryPrefix;
  } catch (err) {
    console.warn("[sphera-ai] Failed to load academic context or preferences:", err);
    return "";
  }
}

function validateToolOutput(toolType: ToolType, data: Record<string, unknown>): Record<string, unknown> {
  if (toolType === "quiz") {
    if (!Array.isArray(data.questions) || data.questions.length === 0) {
      throw new UnparseableModelOutputError("Le modèle n'a pas retourné de questions de quiz valides.");
    }
  } else if (toolType === "flashcards") {
    if (!Array.isArray(data.cartes) || data.cartes.length === 0) {
      throw new UnparseableModelOutputError("Le modèle n'a pas retourné de cartes mémoires valides.");
    }
  } else if (toolType === "fiche") {
    const validChapters = Array.isArray(data.chapitres)
      ? data.chapitres.filter(
          (c: unknown) =>
            c !== null &&
            typeof c === "object" &&
            typeof (c as Record<string, unknown>).titre === "string" &&
            String((c as Record<string, unknown>).titre).trim().length > 0 &&
            typeof (c as Record<string, unknown>).resume === "string" &&
            String((c as Record<string, unknown>).resume).trim().length > 0,
        )
      : [];
    if (validChapters.length === 0) {
      throw new UnparseableModelOutputError(
        "Le modèle n'a pas retourné de chapitres structurés valides pour la fiche.",
      );
    }
  } else if (toolType === "mindmap") {
    if (typeof data.noeud_central !== "string" || !Array.isArray(data.branches)) {
      throw new UnparseableModelOutputError("Le modèle n'a pas retourné de carte mentale valide (noeud_central ou branches manquants).");
    }
  } else if (toolType === "audio") {
    if (!Array.isArray(data.dialogue) || data.dialogue.length === 0) {
      throw new UnparseableModelOutputError("Le modèle n'a pas retourné de script de dialogue audio valide.");
    }
  }
  return data;
}

function validateAnnaleOutput(data: Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(data.sections) || data.sections.length === 0) {
    throw new UnparseableModelOutputError("Le modèle n'a pas retourné de sections valides pour l'annale.");
  }
  return data;
}

/** Generate one V1 tool (fiche, quiz or flashcards). */
export async function generateTool(
  text: string,
  toolType: ToolType,
  userId?: number,
): Promise<Record<string, unknown>> {
  assertUsableSource(text);
  // Ignore profile language override for document-grounded tools so the course's detected language mandate is never contradicted
  const prefix = await resolveContextPrefix(userId, { ignoreLanguageOverride: true });

  let countInstruction = "";
  if (userId) {
    try {
      const prefs = await getUserPreferences(userId);
      if (toolType === "quiz" && prefs?.quizQuestionCount) {
        countInstruction = `\n\n[USER QUANTITY OVERRIDE: Generate exactly ${prefs.quizQuestionCount} quiz questions in the 'questions' array, no more, no less.]\n\n`;
      } else if (toolType === "flashcards" && prefs?.flashcardCount) {
        countInstruction = `\n\n[USER QUANTITY OVERRIDE: Generate exactly ${prefs.flashcardCount} flashcards in the 'cartes' array, no more, no less.]\n\n`;
      }
    } catch {
      // Continue without quantity override on error
    }
  }

  const prompt = prefix + toolPrompt(toolType, text) + countInstruction;
  const maxTokens = TOOL_TOKENS[toolType] ?? TOKENS_DEFAULT;
  try {
    const raw = await callWithFallback(prompt, maxTokens, { toolType, userId });
    return validateToolOutput(toolType, parseJsonWithFallback(raw));
  } catch (error) {
    throw asApiError(error);
  }
}

/** Answer a question grounded in the course text (RAG), or general academic tutor chat if sourceText is empty. */
export async function generateQaAnswer(
  sourceText: string,
  question: string,
  userId?: number,
  history?: QaEntry[],
  options?: {
    inlineMode?: boolean;
    chatMode?: ChatMode;
    allowGeneralKnowledge?: boolean;
    webSources?: WebSource[];
    images?: VisionImageInput[];
    attachedDocuments?: AttachedDocumentExcerpt[];
  },
): Promise<string> {
  const prefix = await resolveContextPrefix(userId, {
    ignoreLanguageOverride: Boolean(options?.inlineMode),
    includeLearningMemory: !options?.inlineMode,
  });
  const hasImages = Boolean(options?.images && options.images.length > 0);

  const productKnowledge = options?.inlineMode ? "" : getRelevantSpheraKnowledge(question);

  // If no source text is provided (Free / General Academic Chat mode)
  if (!sourceText || sourceText.trim().length < MIN_SOURCE_CHARS) {
    const prompt =
      prefix +
      freeChatPrompt(question, history, {
        chatMode: options?.chatMode,
        webSources: options?.webSources,
        hasImages,
        attachedDocuments: options?.attachedDocuments,
        productKnowledge,
      });
    try {
      return (
        await callWithFallback(prompt, TOKENS_DEFAULT, { toolType: "qa", userId }, options?.images)
      ).trim();
    } catch (error) {
      throw asApiError(error);
    }
  }

  // Course-grounded RAG mode
  const { text: processedText, isFiltered } = extractRelevantPassages(sourceText, question, history);
  const prompt =
    prefix +
    qaPrompt(processedText, question, history, isFiltered, {
      noSuggestions: Boolean(options?.inlineMode),
      preferSourceLanguage: Boolean(options?.inlineMode),
      chatMode: options?.chatMode,
      allowGeneralKnowledge: Boolean(options?.allowGeneralKnowledge),
      webSources: options?.webSources,
      hasImages,
      attachedDocuments: options?.attachedDocuments,
      productKnowledge,
    });
  try {
    return (
      await callWithFallback(prompt, TOKENS_DEFAULT, { toolType: "qa", userId }, options?.images)
    ).trim();
  } catch (error) {
    throw asApiError(error);
  }
}

/**
 * Stream an answer grounded in the course text (RAG), or general academic tutor chat if sourceText is empty.
 * Yields tokens in real-time as they are produced by the AI model.
 */
export async function* streamQaAnswer(
  sourceText: string,
  question: string,
  userId?: number,
  history?: QaEntry[],
  signal?: AbortSignal,
  options?: {
    inlineMode?: boolean;
    chatMode?: ChatMode;
    allowGeneralKnowledge?: boolean;
    webSources?: WebSource[];
    images?: VisionImageInput[];
    attachedDocuments?: AttachedDocumentExcerpt[];
  },
): AsyncGenerator<string, { fullText: string }, void> {
  const prefix = await resolveContextPrefix(userId, {
    ignoreLanguageOverride: Boolean(options?.inlineMode),
    includeLearningMemory: !options?.inlineMode,
  });
  const hasImages = Boolean(options?.images && options.images.length > 0);

  const productKnowledge = options?.inlineMode ? "" : getRelevantSpheraKnowledge(question);

  // If no source text is provided (Free / General Academic Chat mode)
  if (!sourceText || sourceText.trim().length < MIN_SOURCE_CHARS) {
    const prompt =
      prefix +
      freeChatPrompt(question, history, {
        chatMode: options?.chatMode,
        webSources: options?.webSources,
        hasImages,
        attachedDocuments: options?.attachedDocuments,
        productKnowledge,
      });
    try {
      return yield* streamWithFallback(
        prompt,
        TOKENS_DEFAULT,
        { toolType: "qa", userId },
        signal,
        options?.images,
      );
    } catch (error) {
      throw asApiError(error);
    }
  }

  // Course-grounded RAG mode
  const { text: processedText, isFiltered } = extractRelevantPassages(sourceText, question, history);
  const prompt =
    prefix +
    qaPrompt(processedText, question, history, isFiltered, {
      noSuggestions: Boolean(options?.inlineMode),
      preferSourceLanguage: Boolean(options?.inlineMode),
      chatMode: options?.chatMode,
      allowGeneralKnowledge: Boolean(options?.allowGeneralKnowledge),
      webSources: options?.webSources,
      hasImages,
      attachedDocuments: options?.attachedDocuments,
      productKnowledge,
    });
  try {
    return yield* streamWithFallback(
      prompt,
      TOKENS_DEFAULT,
      { toolType: "qa", userId },
      signal,
      options?.images,
    );
  } catch (error) {
    throw asApiError(error);
  }
}

/**
 * Synthesize a structured university-grade course document from a topic title when
 * the student asks Sphera Chat to create a course / quiz / flashcards from scratch (Option A).
 */
export async function synthesizeTopicCourseMaterial(
  topic: string,
  userId?: number,
  extraContext?: string,
): Promise<string> {
  const cleanTopic = (topic || "").trim();
  if (cleanTopic.length < 2) {
    throw badRequest("Précise un sujet avant de générer ce contenu.");
  }
  const prefix = await resolveContextPrefix(userId, { includeLearningMemory: true });
  const prompt = prefix + synthesizeTopicMaterialPrompt(cleanTopic, extraContext);
  try {
    const raw = (await callWithFallback(prompt, TOKENS_FICHE, { toolType: "fiche", userId })).trim();
    if (raw.length < MIN_SOURCE_CHARS) {
      throw serviceUnavailable("Impossible de rédiger le support de cours sur ce sujet.");
    }
    return raw;
  } catch (error) {
    throw asApiError(error);
  }
}

/** Correct an exam paper, optionally cross-referenced against a course. */
export async function generateAnnale(
  annaleText: string,
  mode: AnnaleMode,
  coursText?: string | null,
  userId?: number,
): Promise<Record<string, unknown>> {
  assertUsableSource(annaleText, "Le texte de l'annale");
  const prefix = await resolveContextPrefix(userId);
  const prompt = prefix + annalePrompt(annaleText, mode, coursText);
  try {
    const raw = await callWithFallback(prompt, TOKENS_ANNALE, { toolType: "annale", userId });
    const validated = validateAnnaleOutput(parseJsonWithFallback(raw));
    return { ...validated, mode };
  } catch (error) {
    throw asApiError(error);
  }
}

/**
 * Four exam-prep questions about a course.
 *
 * Returns [] rather than throwing on any failure: suggestions are a convenience,
 * and a provider outage should not turn a working session page into an error page.
 */
export async function generateSuggestions(text: string, userId?: number): Promise<string[]> {
  if (!text || text.trim().length < MIN_SOURCE_CHARS) return [];
  const prefix = await resolveContextPrefix(userId);
  const prompt = prefix + suggestionsPrompt(text.slice(0, 8000));
  try {
    const data = parseJsonWithFallback(
      await callWithFallback(prompt, TOKENS_DEFAULT, { toolType: "suggestions", userId }),
    );
    const suggestions = data.suggestions;
    if (!Array.isArray(suggestions)) return [];
    return suggestions.filter((s): s is string => typeof s === "string").slice(0, 4);
  } catch (error) {
    console.warn("[sphera] suggestion generation failed:", error);
    return [];
  }
}

/**
 * Generate 1 targeted item (quiz or flashcard) based strictly on a user selection.
 */
export async function generateFromSelection(
  selectedText: string,
  toolType: "quiz" | "flashcards",
  userId?: number,
): Promise<Record<string, unknown>> {
  assertUsableSource(selectedText, "Le passage sélectionné");
  const prefix = await resolveContextPrefix(userId);
  const prompt = prefix + (toolType === "quiz" ? quizFromSelectionPrompt(selectedText) : flashcardFromSelectionPrompt(selectedText));
  const maxTokens = 2000;
  try {
    const raw = await callWithFallback(prompt, maxTokens, { toolType, userId });
    return validateToolOutput(toolType, parseJsonWithFallback(raw));
  } catch (error) {
    throw asApiError(error);
  }
}

/**
 * Generate a Sphera Live quiz directly from a short topic prompt (zero PDF needed).
 */
export async function generateQuizFromPrompt(
  topicPrompt: string,
  options?: { difficulty?: "lycee" | "licence" | "master"; questionCount?: number },
  userId?: number,
): Promise<Record<string, unknown>> {
  const clean = (topicPrompt || "").trim();
  if (clean.length < 3) {
    throw badRequest("Décris un thème ou un chapitre d'au moins 3 caractères.");
  }
  const prefix = await resolveContextPrefix(userId, { ignoreLanguageOverride: true });
  const prompt = prefix + quizFromTopicPrompt(clean, options);
  try {
    const raw = await callWithFallback(prompt, TOKENS_QUIZ, { toolType: "quiz", userId });
    return validateToolOutput("quiz", parseJsonWithFallback(raw));
  } catch (error) {
    throw asApiError(error);
  }
}

export type { AnnaleMode, ToolType };
