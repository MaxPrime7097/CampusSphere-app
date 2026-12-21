/**
 * Voice Dictation (Speech-to-Text) service powered by Groq Whisper (`whisper-large-v3-turbo`).
 *
 * Uses Node 22 native fetch + FormData + Blob (zero extra npm dependencies).
 * Free tier: 20 RPM / 2,000 RPD / 8h audio per day on existing GROQ_API_KEY.
 */

import { env } from "../../config/env.js";
import { badRequest, serviceUnavailable } from "../../lib/errors.js";

const GROQ_TRANSCRIPTION_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
const GROQ_WHISPER_MODEL = "whisper-large-v3-turbo";
const TRANSCRIPTION_TIMEOUT_MS = 25_000;

export function isVoiceTranscriptionConfigured(): boolean {
  return Boolean(env.ai.groqApiKey && env.ai.groqApiKey.trim().length > 0);
}

/** Normalize browser MediaRecorder MIME types into clean extensions Groq Whisper accepts. */
export function resolveAudioExtension(mimeType: string, originalName?: string): {
  cleanMime: string;
  filename: string;
} {
  const base = (mimeType || "").split(";")[0].trim().toLowerCase();
  if (base === "audio/mp4" || base === "audio/m4a" || base === "audio/x-m4a") {
    return { cleanMime: "audio/mp4", filename: "dictation.m4a" };
  }
  if (base === "audio/ogg") {
    return { cleanMime: "audio/ogg", filename: "dictation.ogg" };
  }
  if (base === "audio/mpeg" || base === "audio/mp3") {
    return { cleanMime: "audio/mpeg", filename: "dictation.mp3" };
  }
  if (base === "audio/wav" || base === "audio/x-wav") {
    return { cleanMime: "audio/wav", filename: "dictation.wav" };
  }
  if (base === "audio/flac") {
    return { cleanMime: "audio/flac", filename: "dictation.flac" };
  }
  // Default: webm (Chrome, Edge, Firefox MediaRecorder)
  const fallbackName =
    originalName && /\.(webm|m4a|mp4|ogg|mp3|wav|flac)$/i.test(originalName)
      ? originalName
      : "dictation.webm";
  return { cleanMime: "audio/webm", filename: fallbackName };
}

export async function transcribeAudioWithGroq(
  buffer: Buffer,
  options: {
    mimeType: string;
    originalName?: string;
    language?: string;
  },
): Promise<{ text: string; provider: "groq-whisper"; model: string }> {
  const apiKey = env.ai.groqApiKey?.trim();
  if (!apiKey) {
    throw serviceUnavailable("La transcription vocale serveur n'est pas configurée.");
  }

  if (!buffer || buffer.byteLength < 400) {
    throw badRequest("Enregistrement audio trop court ou vide.");
  }

  const { cleanMime, filename } = resolveAudioExtension(options.mimeType, options.originalName);

  const formData = new FormData();
  const audioBytes = new Uint8Array(buffer);
  formData.append("file", new Blob([audioBytes], { type: cleanMime }), filename);
  formData.append("model", GROQ_WHISPER_MODEL);
  formData.append("response_format", "json");
  formData.append("temperature", "0");
  // Subtle vocabulary bias for Sphera / French academic terminology without locking out English
  formData.append(
    "prompt",
    "Sphera, CampusSphere, flashcards, quiz, annales, fiche de révision, planificateur.",
  );
  if (options.language && /^[a-z]{2}$/i.test(options.language.trim())) {
    formData.append("language", options.language.trim().toLowerCase());
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TRANSCRIPTION_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(GROQ_TRANSCRIPTION_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: formData,
      signal: controller.signal,
    });
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw serviceUnavailable("La transcription vocale a pris trop de temps. Réessaie.");
    }
    console.warn("[sphera-voice] Groq Whisper network error:", err?.message || err);
    throw serviceUnavailable("Impossible de joindre le service de transcription vocale.");
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    console.warn(`[sphera-voice] Groq Whisper HTTP ${response.status}: ${errText.slice(0, 220)}`);
    throw serviceUnavailable("Le service de transcription vocale est momentanément indisponible.");
  }

  const payload = (await response.json()) as { text?: unknown };
  const text = typeof payload.text === "string" ? payload.text.trim() : "";

  return {
    text,
    provider: "groq-whisper",
    model: GROQ_WHISPER_MODEL,
  };
}
