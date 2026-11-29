/**
 * AI provider routing & fallback chain — based on documentation/features/AI_ROUTING_FINAL.md.
 *
 * Task-based routing:
 * - Fiche / Quiz / Flashcards  → DeepSeek V3.2 (Bedrock) → Claude Haiku 4.5 (Bedrock) → Gemini → Groq
 * - Annales / Q&A              → Claude Haiku 4.5 (Bedrock) → DeepSeek V3.2 (Bedrock) → Gemini → Groq
 * - Suggestions                → Groq (gpt-oss-120b) → DeepSeek (Bedrock) → Claude (Bedrock) → Gemini
 */

import { BedrockRuntimeClient, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";
import { SignatureV4 } from "@smithy/signature-v4";
import { Sha256 } from "@smithy/core/checksum";
import { HttpRequest } from "@smithy/core/transport";
import { env } from "../../config/env.js";
import { prisma } from "../../lib/prisma.js";

/** Providers get their own timeout: a hung upstream must not hold a request open. */
const REQUEST_TIMEOUT_MS = 120_000;

// Bedrock Mantle pricing (configured in env.ts)
export const MANTLE_CLAUDE_INPUT_PRICE = env.ai.bedrockMantle.claudeInputPrice;
export const MANTLE_CLAUDE_OUTPUT_PRICE = env.ai.bedrockMantle.claudeOutputPrice;

export const MANTLE_DEEPSEEK_INPUT_PRICE = env.ai.bedrockMantle.deepseekInputPrice;
export const MANTLE_DEEPSEEK_OUTPUT_PRICE = env.ai.bedrockMantle.deepseekOutputPrice;

export const MANTLE_MINIMAX_INPUT_PRICE = env.ai.bedrockMantle.minimaxInputPrice;
export const MANTLE_MINIMAX_OUTPUT_PRICE = env.ai.bedrockMantle.minimaxOutputPrice;

// Legacy pricing constants kept for backwards compatibility
export const CLAUDE_INPUT_PRICE = MANTLE_CLAUDE_INPUT_PRICE;
export const CLAUDE_OUTPUT_PRICE = MANTLE_CLAUDE_OUTPUT_PRICE;
export const DEEPSEEK_INPUT_PRICE = MANTLE_DEEPSEEK_INPUT_PRICE;
export const DEEPSEEK_OUTPUT_PRICE = MANTLE_DEEPSEEK_OUTPUT_PRICE;

export interface CallMeta {
  toolType?: string;
  userId?: number;
}

export interface VisionImageInput {
  mimeType: string;
  base64: string;
  name?: string;
}

function buildOpenAiUserContent(
  prompt: string,
  images?: VisionImageInput[],
): string | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }> {
  if (!images || images.length === 0) return prompt;
  return [
    { type: "text", text: prompt },
    ...images.map((img) => ({
      type: "image_url" as const,
      image_url: { url: `data:${img.mimeType};base64,${img.base64}` },
    })),
  ];
}

function buildGeminiParts(
  prompt: string,
  images?: VisionImageInput[],
): Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> {
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
    { text: prompt },
  ];
  if (images && images.length > 0) {
    for (const img of images) {
      parts.push({ inlineData: { mimeType: img.mimeType, data: img.base64 } });
    }
  }
  return parts;
}

export interface ProviderAttempt {
  name: string;
  error: string;
}

const _bedrockClients = new Map<string, BedrockRuntimeClient>();

function getBedrockClient(region: string): BedrockRuntimeClient {
  let client = _bedrockClients.get(region);
  if (!client) {
    const { accessKeyId, secretAccessKey } = env.ai.bedrock;
    if (!accessKeyId || !secretAccessKey) {
      throw new Error("AWS_ACCESS_KEY_ID ou AWS_SECRET_ACCESS_KEY non configurés pour Bedrock");
    }
    client = new BedrockRuntimeClient({
      region,
      credentials: { accessKeyId, secretAccessKey },
    });
    _bedrockClients.set(region, client);
  }
  return client;
}

async function postJson(url: string, init: RequestInit): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!response.ok) {
      const body = await response.text();
      throw new Error(`HTTP ${response.status}: ${body.slice(0, 300)}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

/** Record token consumption and estimated cost across all providers into AIUsageLog (non-blocking). */
function recordUsageLog(
  provider: string,
  model: string,
  meta: CallMeta | undefined,
  inputTokens: number,
  outputTokens: number,
  costUsd: number,
): void {
  prisma.aIUsageLog
    .create({
      data: {
        userId: meta?.userId ?? null,
        provider,
        model,
        toolType: meta?.toolType ?? "other",
        inputTokensEstimate: inputTokens,
        outputTokensEstimate: outputTokens,
        estimatedCostUSD: costUsd,
      },
    })
    .catch((logError: any) => {
      console.warn(`[sphera-ai] Failed to save AIUsageLog for ${provider}:`, logError?.message || logError);
    });
}

/**
 * Resolves a Claude model ID for AWS Bedrock.
 *
 * Modern Anthropic models (Claude 3.5 Haiku, Claude 3.5 Sonnet, etc.) cannot be
 * invoked on-demand using their raw foundation model ID; AWS Bedrock requires an
 * Inference Profile ID (e.g. `us.anthropic.claude-3-5-haiku-20241022-v1:0` or
 * `eu.anthropic.claude-3-5-haiku-20241022-v1:0`).
 */
export function resolveBedrockClaudeModelId(rawId: string, region: string): string {
  let modelId = (rawId || "").trim();

  // If unset, default to Haiku 4.5 inference profile
  if (!modelId) {
    const prefix = region.startsWith("eu-") ? "eu." : region.startsWith("ap-") ? "apac." : "us.";
    return `${prefix}anthropic.claude-haiku-4-5-20251001-v1:0`;
  }

  // Already an inference profile or full ARN
  if (
    modelId.startsWith("arn:aws:bedrock:") ||
    modelId.startsWith("us.") ||
    modelId.startsWith("eu.") ||
    modelId.startsWith("apac.") ||
    modelId.startsWith("cr.")
  ) {
    return modelId;
  }

  // Bedrock on-demand throughput requires an inference profile ID (e.g. us. or eu.)
  if (modelId.startsWith("anthropic.claude-")) {
    const prefix = region.startsWith("eu-") ? "eu." : region.startsWith("ap-") ? "apac." : "us.";
    return `${prefix}${modelId}`;
  }

  return modelId;
}

/**
 * Signs an HTTP request targeting the Amazon Bedrock Mantle endpoint using official
 * AWS/Smithy SDK primitives (`@smithy/signature-v4`, `@smithy/core/checksum`, `@smithy/core/transport`).
 */
export async function signMantleRequest(
  url: string,
  bodyString: string,
): Promise<{ headers: Record<string, string> }> {
  const mantleConfig = env.ai.bedrockMantle;
  const { accessKeyId, secretAccessKey } = env.ai.bedrock;

  if (mantleConfig.apiKey) {
    return {
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${mantleConfig.apiKey}`,
      },
    };
  }

  if (!accessKeyId || !secretAccessKey) {
    throw new Error("AWS_ACCESS_KEY_ID ou AWS_SECRET_ACCESS_KEY non configurés pour Bedrock Mantle");
  }

  const parsedUrl = new URL(url);
  const signer = new SignatureV4({
    credentials: { accessKeyId, secretAccessKey },
    region: mantleConfig.region,
    service: "bedrock-mantle",
    sha256: Sha256,
  });

  const request = new HttpRequest({
    method: "POST",
    protocol: parsedUrl.protocol,
    hostname: parsedUrl.hostname,
    port: parsedUrl.port ? Number(parsedUrl.port) : undefined,
    path: parsedUrl.pathname,
    headers: {
      "content-type": "application/json",
      host: parsedUrl.hostname,
    },
    body: bodyString,
  });

  const signed = await signer.sign(request);
  return { headers: signed.headers as Record<string, string> };
}

interface MantleChatCompletionResponse {
  choices?: Array<{
    message?: { content?: string; role?: string };
    text?: string;
    finish_reason?: string;
  }>;
  content?: Array<{ type: string; text?: string }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    input_tokens?: number;
    output_tokens?: number;
  };
}

/**
 * Generic caller for Amazon Bedrock Mantle OpenAI-compatible endpoints with official AWS SigV4 signing.
 */
export async function callMantleModel(
  providerName: string,
  modelId: string,
  prompt: string,
  maxTokens: number,
  inputPrice: number,
  outputPrice: number,
  meta?: CallMeta,
  images?: VisionImageInput[],
): Promise<string> {
  const endpoint = env.ai.bedrockMantle.endpoint.replace(/\/+$/, "");
  const url = `${endpoint}/chat/completions`;

  const payload = {
    model: modelId,
    messages: [{ role: "user", content: buildOpenAiUserContent(prompt, images) }],
    max_tokens: maxTokens,
    temperature: 0,
  };
  const bodyString = JSON.stringify(payload);

  const signed = await signMantleRequest(url, bodyString);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: signed.headers,
      body: bodyString,
      signal: controller.signal,
    });
  } catch (fetchError: any) {
    if (fetchError?.name === "AbortError") {
      throw new Error(`Timeout Mantle (${REQUEST_TIMEOUT_MS}ms dépassé pour ${modelId})`);
    }
    throw new Error(`Erreur réseau Mantle (${modelId}): ${fetchError?.message || String(fetchError)}`);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const errorText = await response.text();
    let detailMsg = errorText.slice(0, 300);
    try {
      const parsed = JSON.parse(errorText);
      detailMsg = parsed?.error?.message || parsed?.message || detailMsg;
    } catch {
      // plain text error
    }

    if (response.status === 401 || response.status === 403) {
      throw new Error(
        `IAM SigV4 / Accès refusé pour Bedrock Mantle (${modelId}): HTTP ${response.status} - ${detailMsg}. ` +
          "Vérifier la permission 'bedrock-mantle:CreateInference' sur vos identifiants IAM AWS.",
      );
    }
    if (response.status === 404) {
      throw new Error(`Modèle introuvable sur Bedrock Mantle (${modelId}): HTTP 404 - ${detailMsg}`);
    }
    if (response.status === 429) {
      throw new Error(`Rate limit / Throttling Bedrock Mantle (${modelId}): HTTP 429 - ${detailMsg}`);
    }
    throw new Error(`HTTP ${response.status} Bedrock Mantle (${modelId}): ${detailMsg}`);
  }

  const responseBody = (await response.json()) as MantleChatCompletionResponse;

  const choice = responseBody.choices?.[0];
  const text =
    choice?.message?.content ??
    choice?.text ??
    responseBody.content?.find((b) => b.type === "text")?.text;

  if (!text || !text.trim()) {
    if (choice?.finish_reason === "length") {
      throw new Error(
        `Réponse tronquée par le plafond de tokens (max_tokens=${maxTokens}) avant finalisation du contenu pour ${modelId}`,
      );
    }
    throw new Error(`Réponse vide reçue de Bedrock Mantle (${modelId})`);
  }

  const inputTokens =
    responseBody.usage?.prompt_tokens ??
    responseBody.usage?.input_tokens ??
    Math.ceil(prompt.length / 4);
  const outputTokens =
    responseBody.usage?.completion_tokens ??
    responseBody.usage?.output_tokens ??
    Math.ceil(text.length / 4);
  const cost = inputTokens * inputPrice + outputTokens * outputPrice;

  recordUsageLog(providerName, modelId, meta, inputTokens, outputTokens, cost);
  return text;
}

/** Call DeepSeek V3.2 via Amazon Bedrock Mantle. */
export async function callMantleDeepSeek(prompt: string, maxTokens: number, meta?: CallMeta): Promise<string> {
  const modelId = env.ai.bedrockMantle.deepseekModelId;
  const { deepseekInputPrice, deepseekOutputPrice } = env.ai.bedrockMantle;
  return callMantleModel(
    "bedrock-mantle-deepseek",
    modelId,
    prompt,
    maxTokens,
    deepseekInputPrice,
    deepseekOutputPrice,
    meta,
  );
}

/** Call MiniMax M2.5 via Amazon Bedrock Mantle. */
export async function callMantleMiniMax(prompt: string, maxTokens: number, meta?: CallMeta): Promise<string> {
  const modelId = env.ai.bedrockMantle.minimaxModelId;
  const { minimaxInputPrice, minimaxOutputPrice } = env.ai.bedrockMantle;
  return callMantleModel(
    "bedrock-mantle-minimax",
    modelId,
    prompt,
    maxTokens,
    minimaxInputPrice,
    minimaxOutputPrice,
    meta,
  );
}

async function* readOpenAiSseStream(response: Response, signal?: AbortSignal): AsyncGenerator<string, void, void> {
  if (!response.body) return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  try {
    while (true) {
      if (signal?.aborted) break;
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const dataStr = trimmed.slice(5).trim();
        if (dataStr === "[DONE]") return;
        try {
          const parsed = JSON.parse(dataStr);
          const token = parsed.choices?.[0]?.delta?.content;
          if (token) {
            yield token;
          }
        } catch {
          // ignore incomplete JSON chunk
        }
      }
    }
    if (buffer.trim()) {
      const trimmed = buffer.trim();
      if (trimmed.startsWith("data:")) {
        const dataStr = trimmed.slice(5).trim();
        if (dataStr !== "[DONE]") {
          try {
            const parsed = JSON.parse(dataStr);
            const token = parsed.choices?.[0]?.delta?.content;
            if (token) yield token;
          } catch {}
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

async function* readGeminiSseStream(response: Response, signal?: AbortSignal): AsyncGenerator<string, void, void> {
  if (!response.body) return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  try {
    while (true) {
      if (signal?.aborted) break;
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const dataStr = trimmed.slice(5).trim();
        if (dataStr === "[DONE]") return;
        try {
          const parsed = JSON.parse(dataStr);
          const token = parsed.candidates?.[0]?.content?.parts?.[0]?.text;
          if (token) {
            yield token;
          }
        } catch {
          // ignore incomplete JSON chunk
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/** Stream from Amazon Bedrock Mantle OpenAI-compatible endpoints with AWS SigV4 signing. */
export async function* streamMantleModel(
  providerName: string,
  modelId: string,
  prompt: string,
  maxTokens: number,
  inputPrice: number,
  outputPrice: number,
  meta?: CallMeta,
  signal?: AbortSignal,
  images?: VisionImageInput[],
): AsyncGenerator<string, { fullText: string }, void> {
  const endpoint = env.ai.bedrockMantle.endpoint.replace(/\/+$/, "");
  const url = `${endpoint}/chat/completions`;

  const payload = {
    model: modelId,
    messages: [{ role: "user", content: buildOpenAiUserContent(prompt, images) }],
    max_tokens: maxTokens,
    temperature: 0,
    stream: true,
  };
  const bodyString = JSON.stringify(payload);
  const signed = await signMantleRequest(url, bodyString);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  if (signal) {
    signal.addEventListener("abort", () => controller.abort(), { once: true });
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: signed.headers,
      body: bodyString,
      signal: controller.signal,
    });
  } catch (fetchError: any) {
    if (signal?.aborted) return { fullText: "" };
    if (fetchError?.name === "AbortError") {
      throw new Error(`Timeout Mantle (${REQUEST_TIMEOUT_MS}ms dépassé pour ${modelId})`);
    }
    throw new Error(`Erreur réseau Mantle (${modelId}): ${fetchError?.message || String(fetchError)}`);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const errorText = await response.text();
    let detailMsg = errorText.slice(0, 300);
    try {
      const parsed = JSON.parse(errorText);
      detailMsg = parsed?.error?.message || parsed?.message || detailMsg;
    } catch {}
    throw new Error(`HTTP ${response.status} Bedrock Mantle (${modelId}): ${detailMsg}`);
  }

  let fullText = "";
  for await (const token of readOpenAiSseStream(response, signal)) {
    fullText += token;
    yield token;
  }

  const inputTokens = Math.ceil(prompt.length / 4);
  const outputTokens = Math.ceil(fullText.length / 4);
  const cost = inputTokens * inputPrice + outputTokens * outputPrice;
  recordUsageLog(providerName, modelId, meta, inputTokens, outputTokens, cost);

  return { fullText };
}

/** Stream Groq models (supports both text and vision via GROQ_VISION_MODEL_ID). */
export async function* streamGroq(
  prompt: string,
  maxTokens: number,
  meta?: CallMeta,
  signal?: AbortSignal,
  images?: VisionImageInput[],
): AsyncGenerator<string, { fullText: string }, void> {
  const apiKey = env.ai.groqApiKey;
  if (!apiKey) throw new Error("GROQ_API_KEY non configurée");

  const hasImages = Boolean(images && images.length > 0);
  const modelId = hasImages ? env.ai.groqVisionModelId : "openai/gpt-oss-120b";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  if (signal) {
    signal.addEventListener("abort", () => controller.abort(), { once: true });
  }

  let response: Response;
  try {
    response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: modelId,
        max_tokens: maxTokens,
        temperature: 0,
        stream: true,
        messages: [{ role: "user", content: buildOpenAiUserContent(prompt, images) }],
      }),
      signal: controller.signal,
    });
  } catch (err: any) {
    if (signal?.aborted) return { fullText: "" };
    throw err;
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`HTTP ${response.status} Groq (${modelId}): ${errorText.slice(0, 300)}`);
  }

  let fullText = "";
  for await (const token of readOpenAiSseStream(response, signal)) {
    fullText += token;
    yield token;
  }

  const inputTokens = Math.ceil(prompt.length / 4) + (hasImages ? (images?.length ?? 0) * 1200 : 0);
  const outputTokens = Math.ceil(fullText.length / 4);
  recordUsageLog(hasImages ? "groq-vision" : "groq", modelId, meta, inputTokens, outputTokens, 0);

  return { fullText };
}

/** Stream Gemini models (supports both text and vision). */
export async function* streamGemini(
  prompt: string,
  maxTokens: number,
  meta?: CallMeta,
  signal?: AbortSignal,
  images?: VisionImageInput[],
): AsyncGenerator<string, { fullText: string }, void> {
  const apiKey = env.ai.geminiApiKey;
  if (!apiKey) throw new Error("GEMINI_API_KEY non configurée");

  const modelId = "gemini-2.5-flash";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  if (signal) {
    signal.addEventListener("abort", () => controller.abort(), { once: true });
  }

  let response: Response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:streamGenerateContent?alt=sse`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ parts: buildGeminiParts(prompt, images) }],
          generationConfig: { maxOutputTokens: maxTokens, temperature: 0 },
        }),
        signal: controller.signal,
      },
    );
  } catch (err: any) {
    if (signal?.aborted) return { fullText: "" };
    throw err;
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`HTTP ${response.status} Gemini: ${errorText.slice(0, 300)}`);
  }

  let fullText = "";
  for await (const token of readGeminiSseStream(response, signal)) {
    fullText += token;
    yield token;
  }

  const inputTokens = Math.ceil(prompt.length / 4);
  const outputTokens = Math.ceil(fullText.length / 4);
  const cost = inputTokens * (0.075 / 1_000_000) + outputTokens * (0.30 / 1_000_000);
  recordUsageLog("gemini", modelId, meta, inputTokens, outputTokens, cost);

  return { fullText };
}

/**
 * Call Claude Haiku via Amazon Bedrock Mantle using the Anthropic Messages API surface
 * (`/anthropic/v1/messages`).
 */
export async function callMantleClaude(prompt: string, maxTokens: number, meta?: CallMeta): Promise<string> {
  const modelId = env.ai.bedrockMantle.claudeModelId;
  const { claudeInputPrice, claudeOutputPrice } = env.ai.bedrockMantle;
  const endpointBase = env.ai.bedrockMantle.endpoint.replace(/\/v1\/?$/, "");
  const url = `${endpointBase}/anthropic/v1/messages`;

  const payload = {
    model: modelId,
    max_tokens: maxTokens,
    messages: [{ role: "user", content: prompt }],
  };
  const bodyString = JSON.stringify(payload);

  const signed = await signMantleRequest(url, bodyString);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: signed.headers,
      body: bodyString,
      signal: controller.signal,
    });
  } catch (fetchError: any) {
    if (fetchError?.name === "AbortError") {
      throw new Error(`Timeout Mantle Claude (${REQUEST_TIMEOUT_MS}ms dépassé pour ${modelId})`);
    }
    throw new Error(`Erreur réseau Mantle Claude (${modelId}): ${fetchError?.message || String(fetchError)}`);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const errorText = await response.text();
    let detailMsg = errorText.slice(0, 300);
    try {
      const parsed = JSON.parse(errorText);
      detailMsg = parsed?.error?.message || parsed?.message || detailMsg;
    } catch {
      // plain text error
    }

    if (response.status === 401 || response.status === 403) {
      throw new Error(
        `IAM SigV4 / Accès refusé pour Claude sur Bedrock Mantle (${modelId}): HTTP ${response.status} - ${detailMsg}. ` +
          "Le modèle requiert une autorisation ou activation dans la console AWS Bedrock.",
      );
    }
    if (response.status === 404) {
      throw new Error(`Modèle Claude introuvable sur Bedrock Mantle (${modelId}): HTTP 404 - ${detailMsg}`);
    }
    if (response.status === 429) {
      throw new Error(`Rate limit / Throttling Claude sur Bedrock Mantle (${modelId}): HTTP 429 - ${detailMsg}`);
    }
    throw new Error(`HTTP ${response.status} Bedrock Mantle Claude (${modelId}): ${detailMsg}`);
  }

  const responseBody = (await response.json()) as {
    content?: Array<{ type: string; text?: string }>;
    usage?: { input_tokens?: number; output_tokens?: number };
  };

  const text = responseBody.content?.find((b) => b.type === "text")?.text;
  if (!text || !text.trim()) {
    throw new Error(`Réponse vide reçue de Bedrock Mantle Claude (${modelId})`);
  }

  const inputTokens = responseBody.usage?.input_tokens ?? Math.ceil(prompt.length / 4);
  const outputTokens = responseBody.usage?.output_tokens ?? Math.ceil(text.length / 4);
  const cost = inputTokens * claudeInputPrice + outputTokens * claudeOutputPrice;

  recordUsageLog("bedrock-mantle-claude", modelId, meta, inputTokens, outputTokens, cost);
  return text;
}

/** Call Claude via AWS Bedrock (Anthropic payload format). */
async function callBedrockClaude(prompt: string, maxTokens: number, meta?: CallMeta): Promise<string> {
  const region = env.ai.bedrock.region;
  const client = getBedrockClient(region);
  const rawModelId = env.ai.bedrock.claudeModelId;
  let modelId = resolveBedrockClaudeModelId(rawModelId, region);

  const payload = {
    anthropic_version: "bedrock-2023-05-31",
    max_tokens: maxTokens,
    temperature: 0,
    messages: [{ role: "user", content: prompt }],
  };

  const command = new InvokeModelCommand({
    modelId,
    contentType: "application/json",
    accept: "application/json",
    body: JSON.stringify(payload),
  });

  let response;
  try {
    response = await client.send(command, { abortSignal: AbortSignal.timeout(90_000) });
  } catch (err: any) {
    const errName = err?.name || "";
    const isAccessOrNotFound =
      errName === "ResourceNotFoundException" ||
      errName === "AccessDeniedException" ||
      err?.message?.includes("not authorized to perform: bedrock:InvokeModel") ||
      err?.message?.includes("Model not found");

    if (isAccessOrNotFound && !modelId.includes("claude-3-haiku")) {
      const fallbackModelId = region.startsWith("eu-")
        ? "eu.anthropic.claude-3-haiku-20240307-v1:0"
        : "us.anthropic.claude-3-haiku-20240307-v1:0";
      console.warn(`[sphera-ai] Claude ${modelId} inaccessible (${err?.message}). Trying fallback ${fallbackModelId}...`);
      const fallbackCmd = new InvokeModelCommand({
        modelId: fallbackModelId,
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify(payload),
      });
      response = await client.send(fallbackCmd, { abortSignal: AbortSignal.timeout(90_000) });
      modelId = fallbackModelId;
    } else {
      throw err;
    }
  }
  const responseBody = JSON.parse(new TextDecoder().decode(response.body)) as {
    content?: Array<{ type: string; text?: string }>;
    usage?: { input_tokens?: number; output_tokens?: number };
    stop_reason?: string;
  };

  if (responseBody.stop_reason === "max_tokens") {
    console.warn(
      `[sphera-ai] Claude response truncated (stop_reason=max_tokens, budget=${maxTokens}, tool=${meta?.toolType ?? "unknown"})`,
    );
  }

  const text = responseBody.content?.find((block) => block.type === "text")?.text;
  if (!text) throw new Error("Réponse Bedrock Claude vide");

  const inputTokens = responseBody.usage?.input_tokens ?? 0;
  const outputTokens = responseBody.usage?.output_tokens ?? 0;
  const cost = inputTokens * CLAUDE_INPUT_PRICE + outputTokens * CLAUDE_OUTPUT_PRICE;

  recordUsageLog("bedrock-claude", modelId, meta, inputTokens, outputTokens, cost);
  return text;
}

/** Call DeepSeek V3.2 via AWS Bedrock (OpenAI-compatible payload format). */
async function callBedrockDeepSeek(prompt: string, maxTokens: number, meta?: CallMeta): Promise<string> {
  const region = env.ai.bedrock.deepseekRegion;
  const client = getBedrockClient(region);
  const modelId = env.ai.bedrock.deepseekModelId;

  const payload = {
    messages: [{ role: "user", content: prompt }],
    max_tokens: maxTokens,
    temperature: 0,
  };

  const command = new InvokeModelCommand({
    modelId,
    contentType: "application/json",
    accept: "application/json",
    body: JSON.stringify(payload),
  });

  const response = await client.send(command, { abortSignal: AbortSignal.timeout(90_000) });
  const responseBody = JSON.parse(new TextDecoder().decode(response.body)) as {
    choices?: Array<{
      message?: { content?: string };
      text?: string;
      finish_reason?: string;
    }>;
    content?: Array<{ type: string; text?: string }>;
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
      input_tokens?: number;
      output_tokens?: number;
    };
  };

  // Defensive extraction supporting both OpenAI and Anthropic-style responses on Bedrock
  const text =
    responseBody.choices?.[0]?.message?.content ??
    responseBody.choices?.[0]?.text ??
    responseBody.content?.find((b) => b.type === "text")?.text;

  if (!text) throw new Error("Réponse Bedrock DeepSeek vide");

  const inputTokens =
    responseBody.usage?.prompt_tokens ??
    responseBody.usage?.input_tokens ??
    Math.ceil(prompt.length / 4);
  const outputTokens =
    responseBody.usage?.completion_tokens ??
    responseBody.usage?.output_tokens ??
    Math.ceil(text.length / 4);
  const cost = inputTokens * DEEPSEEK_INPUT_PRICE + outputTokens * DEEPSEEK_OUTPUT_PRICE;

  recordUsageLog("bedrock-deepseek", modelId, meta, inputTokens, outputTokens, cost);
  return text;
}

async function callGemini(
  prompt: string,
  maxTokens: number,
  meta?: CallMeta,
  images?: VisionImageInput[],
): Promise<string> {
  const apiKey = env.ai.geminiApiKey;
  if (!apiKey) throw new Error("GEMINI_API_KEY non configurée");

  const modelId = "gemini-2.5-flash";
  const data = (await postJson(
    `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ parts: buildGeminiParts(prompt, images) }],
        generationConfig: { maxOutputTokens: maxTokens, temperature: 0 },
      }),
    },
  )) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  };

  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("");
  if (!text) throw new Error("Réponse Gemini vide");

  const inputTokens = data.usageMetadata?.promptTokenCount ?? Math.ceil(prompt.length / 4);
  const outputTokens = data.usageMetadata?.candidatesTokenCount ?? Math.ceil(text.length / 4);
  const cost = inputTokens * (0.075 / 1_000_000) + outputTokens * (0.30 / 1_000_000);

  recordUsageLog("gemini", modelId, meta, inputTokens, outputTokens, cost);
  return text;
}

async function callGroq(
  prompt: string,
  maxTokens: number,
  meta?: CallMeta,
  images?: VisionImageInput[],
): Promise<string> {
  const apiKey = env.ai.groqApiKey;
  if (!apiKey) throw new Error("GROQ_API_KEY non configurée");

  const hasImages = Boolean(images && images.length > 0);
  const modelId = hasImages ? env.ai.groqVisionModelId : "openai/gpt-oss-120b";
  const data = (await postJson("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: modelId,
      max_tokens: maxTokens,
      temperature: 0,
      messages: [{ role: "user", content: buildOpenAiUserContent(prompt, images) }],
    }),
  })) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };

  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error(`Réponse Groq (${modelId}) vide`);

  const inputTokens = data.usage?.prompt_tokens ?? Math.ceil(prompt.length / 4);
  const outputTokens = data.usage?.completion_tokens ?? Math.ceil(text.length / 4);

  recordUsageLog(hasImages ? "groq-vision" : "groq", modelId, meta, inputTokens, outputTokens, 0);
  return text;
}

interface Provider {
  name: string;
  call: (prompt: string, maxTokens: number, meta?: CallMeta) => Promise<string>;
}

export interface BedrockStats {
  spent: number;
  budget: number;
  percentUsed: number;
  isThresholdExceeded: boolean;
}

/** In-memory cache for Bedrock usage stats (60s TTL) to prevent repeated DB aggregation queries. */
let _cachedBedrockStats: { stats: BedrockStats; expiresAt: number } | null = null;
const STATS_CACHE_TTL_MS = 60_000;

export const BEDROCK_PROVIDERS_FOR_BUDGET = [
  "bedrock",
  "bedrock-claude",
  "bedrock-deepseek",
  "bedrock-mantle-deepseek",
  "bedrock-mantle-minimax",
  "bedrock-mantle-claude",
  "bedrock-mantle-vision",
] as const;

/** Check if Bedrock/Mantle budget limit has been reached across all Bedrock models, with 60s in-memory caching. */
export async function getBedrockUsageStats(forceRefresh = false): Promise<BedrockStats> {
  const now = Date.now();
  if (!forceRefresh && _cachedBedrockStats && now < _cachedBedrockStats.expiresAt) {
    return _cachedBedrockStats.stats;
  }

  const budget = env.ai.bedrock.budgetUsd;
  const thresholdPercent = env.ai.bedrock.safetyThresholdPercent;

  try {
    const result = await prisma.aIUsageLog.aggregate({
      where: {
        provider: {
          in: [...BEDROCK_PROVIDERS_FOR_BUDGET],
        },
      },
      _sum: { estimatedCostUSD: true },
    });

    const spent = result._sum.estimatedCostUSD ?? 0;
    const percentUsed = budget > 0 ? (spent / budget) * 100 : 0;
    const isThresholdExceeded = percentUsed >= thresholdPercent;

    const stats: BedrockStats = { spent, budget, percentUsed, isThresholdExceeded };
    _cachedBedrockStats = { stats, expiresAt: now + STATS_CACHE_TTL_MS };
    return stats;
  } catch (err) {
    console.warn("[sphera-ai] getBedrockUsageStats query failed, assuming nominal budget:", err);
    return { spent: 0, budget, percentUsed: 0, isThresholdExceeded: false };
  }
}

/** Token budgets per tool type. Fiche, quiz, and flashcards need room for rich structured output. */
export const TOKENS_DEFAULT = 3000;
export const TOKENS_FICHE = 7000;
export const TOKENS_QUIZ = 6000;
export const TOKENS_FLASHCARDS = 4096;
export const TOKENS_ANNALE = 8000;

export class AllProvidersFailedError extends Error {
  readonly attempts: ProviderAttempt[];
  constructor(attempts: ProviderAttempt[]) {
    const detail = attempts.map((a) => `${a.name}: ${a.error}`).join(" | ");
    super(`Tous les providers IA ont échoué. ${detail}`);
    this.name = "AllProvidersFailedError";
    this.attempts = attempts;
  }
}

/**
 * Builds the provider chain tailored to the specific tool task with Amazon Bedrock Mantle:
 * - fiche / quiz / flashcards / mindmap / audio :
 *     DeepSeek (Mantle) / MiniMax (Mantle) → the other Mantle model → Claude (Mantle) → Gemini → Groq
 * - annale / qa :
 *     Claude (Mantle) → DeepSeek (Mantle) → MiniMax (Mantle) → Gemini → Groq
 * - suggestions :
 *     Groq → DeepSeek (Mantle) / MiniMax (Mantle) → Claude (Mantle) → Gemini
 */
export function buildProviderChain(toolType: string | undefined, isBudgetExceeded: boolean): Provider[] {
  const chain: Provider[] = [];

  const mantleDeepSeek: Provider = {
    name: "bedrock-mantle-deepseek",
    call: (p, t, m) => callMantleDeepSeek(p, t, m),
  };
  const mantleMiniMax: Provider = {
    name: "bedrock-mantle-minimax",
    call: (p, t, m) => callMantleMiniMax(p, t, m),
  };
  const mantleClaude: Provider = {
    name: "bedrock-mantle-claude",
    call: (p, t, m) => callMantleClaude(p, t, m),
  };
  const gemini: Provider = {
    name: "gemini-2.5-flash",
    call: (p, t, m) => callGemini(p, t, m),
  };
  const groq: Provider = {
    name: "groq",
    call: (p, t, m) => callGroq(p, t, m),
  };

  const hasMantleConfig = Boolean(
    (env.ai.bedrock.accessKeyId && env.ai.bedrock.secretAccessKey) || env.ai.bedrockMantle.apiKey,
  );
  const allowMantle = hasMantleConfig && !isBudgetExceeded;

  // Ordering structured models: DeepSeek vs MiniMax based on config
  const isMiniMaxPrimary = env.ai.bedrockMantle.primaryStructured === "minimax";
  const primaryStructured = isMiniMaxPrimary ? mantleMiniMax : mantleDeepSeek;
  const secondaryStructured = isMiniMaxPrimary ? mantleDeepSeek : mantleMiniMax;

  if (toolType === "suggestions") {
    // Suggestions are short questions: Groq first (fast and free)
    if (env.ai.groqApiKey) chain.push(groq);
    if (allowMantle) chain.push(primaryStructured, secondaryStructured, mantleClaude);
    if (env.ai.geminiApiKey) chain.push(gemini);
  } else if (toolType === "qa") {
    // Q&A / Chat: Claude removed temporarily as requested. Direct to MiniMax with fallback to DeepSeek
    if (allowMantle) chain.push(mantleMiniMax, mantleDeepSeek);
    if (env.ai.geminiApiKey) chain.push(gemini);
    if (env.ai.groqApiKey) chain.push(groq);
  } else if (toolType === "annale") {
    // Fast & structured JSON correction with reasoning: primaryStructured (MiniMax / DeepSeek) first, then secondary, then mantleClaude as fallback
    if (allowMantle) chain.push(primaryStructured, secondaryStructured, mantleClaude);
    if (env.ai.geminiApiKey) chain.push(gemini);
    if (env.ai.groqApiKey) chain.push(groq);
  } else {
    // fiche, quiz, flashcards, mindmap, audio and default:
    // primary structured (DeepSeek or MiniMax) -> secondary -> Claude -> Gemini -> Groq
    if (allowMantle) chain.push(primaryStructured, secondaryStructured, mantleClaude);
    if (env.ai.geminiApiKey) chain.push(gemini);
    if (env.ai.groqApiKey) chain.push(groq);
  }

  return chain;
}

/**
 * Vision provider chain (when images are attached):
 *   1. Bedrock Mantle Vision (BEDROCK_MANTLE_VISION_MODEL_ID, e.g. google.gemma-3-27b-it)
 *   2. Groq Vision (GROQ_VISION_MODEL_ID, e.g. meta-llama/llama-4-scout-17b-16e-instruct)
 *   3. Gemini 2.5 Flash (last-resort fallback)
 */
export function buildVisionProviderChain(
  isBudgetExceeded: boolean,
  images: VisionImageInput[],
): Provider[] {
  const chain: Provider[] = [];
  const hasMantleConfig = Boolean(
    (env.ai.bedrock.accessKeyId && env.ai.bedrock.secretAccessKey) || env.ai.bedrockMantle.apiKey,
  );
  const allowMantle = hasMantleConfig && !isBudgetExceeded && Boolean(env.ai.bedrockMantle.visionModelId);

  if (allowMantle) {
    chain.push({
      name: "bedrock-mantle-vision",
      call: (p, t, m) =>
        callMantleModel(
          "bedrock-mantle-vision",
          env.ai.bedrockMantle.visionModelId,
          p,
          t,
          env.ai.bedrockMantle.visionInputPrice,
          env.ai.bedrockMantle.visionOutputPrice,
          m,
          images,
        ),
    });
  }
  if (env.ai.groqApiKey && env.ai.groqVisionModelId) {
    chain.push({
      name: "groq-vision",
      call: (p, t, m) => callGroq(p, t, m, images),
    });
  }
  if (env.ai.geminiApiKey) {
    chain.push({
      name: "gemini-2.5-flash",
      call: (p, t, m) => callGemini(p, t, m, images),
    });
  }
  return chain;
}

/** Try each provider in order; return the first raw completion that succeeds. */
export async function callWithFallback(
  prompt: string,
  maxTokens = TOKENS_DEFAULT,
  meta?: CallMeta,
  images?: VisionImageInput[],
): Promise<string> {
  const attempts: ProviderAttempt[] = [];

  let isBudgetExceeded = false;
  const hasMantleConfig = Boolean(
    (env.ai.bedrock.accessKeyId && env.ai.bedrock.secretAccessKey) || env.ai.bedrockMantle.apiKey,
  );
  if (hasMantleConfig) {
    try {
      const stats = await getBedrockUsageStats();
      if (stats.isThresholdExceeded) {
        console.warn(
          `[sphera-ai] Seuil de sécurité Bedrock/Mantle atteint (${stats.percentUsed.toFixed(1)}% / ${stats.spent.toFixed(2)}$). Bascule sur providers alternatifs.`,
        );
        isBudgetExceeded = true;
      }
    } catch (err) {
      console.warn("[sphera-ai] Impossible de vérifier les stats Bedrock, tentative normale:", err);
    }
  }

  const hasImages = Boolean(images && images.length > 0);
  const providers = hasImages
    ? buildVisionProviderChain(isBudgetExceeded, images!)
    : buildProviderChain(meta?.toolType, isBudgetExceeded);

  for (const provider of providers) {
    try {
      console.log(`[sphera-ai] trying ${provider.name} for ${meta?.toolType ?? "unknown"}`);
      const result = await provider.call(prompt, maxTokens, meta);
      console.log(`[sphera-ai] ${provider.name} succeeded for ${meta?.toolType ?? "unknown"}`);
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[sphera-ai] ${provider.name} failed: ${message}`);
      attempts.push({ name: provider.name, error: message });
    }
  }

  throw new AllProvidersFailedError(attempts);
}

interface StreamProvider {
  name: string;
  stream: (
    prompt: string,
    maxTokens: number,
    meta?: CallMeta,
    signal?: AbortSignal,
  ) => AsyncGenerator<string, { fullText: string }, void>;
}

export function buildStreamProviderChain(toolType: string | undefined, isBudgetExceeded: boolean): StreamProvider[] {
  const chain: StreamProvider[] = [];

  const mantleDeepSeek: StreamProvider = {
    name: "bedrock-mantle-deepseek",
    stream: (p, t, m, s) => {
      const { deepseekModelId, deepseekInputPrice, deepseekOutputPrice } = env.ai.bedrockMantle;
      return streamMantleModel("bedrock-mantle-deepseek", deepseekModelId, p, t, deepseekInputPrice, deepseekOutputPrice, m, s);
    },
  };
  const mantleMiniMax: StreamProvider = {
    name: "bedrock-mantle-minimax",
    stream: (p, t, m, s) => {
      const { minimaxModelId, minimaxInputPrice, minimaxOutputPrice } = env.ai.bedrockMantle;
      return streamMantleModel("bedrock-mantle-minimax", minimaxModelId, p, t, minimaxInputPrice, minimaxOutputPrice, m, s);
    },
  };
  const gemini: StreamProvider = {
    name: "gemini-2.5-flash",
    stream: (p, t, m, s) => streamGemini(p, t, m, s),
  };
  const groq: StreamProvider = {
    name: "groq",
    stream: (p, t, m, s) => streamGroq(p, t, m, s),
  };

  const hasMantleConfig = Boolean(
    (env.ai.bedrock.accessKeyId && env.ai.bedrock.secretAccessKey) || env.ai.bedrockMantle.apiKey,
  );
  const allowMantle = hasMantleConfig && !isBudgetExceeded;

  const isMiniMaxPrimary = env.ai.bedrockMantle.primaryStructured === "minimax";
  const primaryStructured = isMiniMaxPrimary ? mantleMiniMax : mantleDeepSeek;
  const secondaryStructured = isMiniMaxPrimary ? mantleDeepSeek : mantleMiniMax;

  if (toolType === "qa") {
    // Q&A priority: MiniMax -> DeepSeek -> Gemini -> Groq
    if (allowMantle) chain.push(primaryStructured, secondaryStructured);
    if (env.ai.geminiApiKey) chain.push(gemini);
    if (env.ai.groqApiKey) chain.push(groq);
  } else {
    if (allowMantle) chain.push(primaryStructured, secondaryStructured);
    if (env.ai.geminiApiKey) chain.push(gemini);
    if (env.ai.groqApiKey) chain.push(groq);
  }

  return chain;
}

/**
 * Vision streaming provider chain:
 *   1. Bedrock Mantle Vision (BEDROCK_MANTLE_VISION_MODEL_ID, e.g. google.gemma-3-27b-it)
 *   2. Groq Vision (GROQ_VISION_MODEL_ID, e.g. meta-llama/llama-4-scout-17b-16e-instruct)
 *   3. Gemini 2.5 Flash (last-resort fallback)
 */
export function buildVisionStreamProviderChain(
  isBudgetExceeded: boolean,
  images: VisionImageInput[],
): StreamProvider[] {
  const chain: StreamProvider[] = [];
  const hasMantleConfig = Boolean(
    (env.ai.bedrock.accessKeyId && env.ai.bedrock.secretAccessKey) || env.ai.bedrockMantle.apiKey,
  );
  const allowMantle = hasMantleConfig && !isBudgetExceeded && Boolean(env.ai.bedrockMantle.visionModelId);

  if (allowMantle) {
    chain.push({
      name: "bedrock-mantle-vision",
      stream: (p, t, m, s) =>
        streamMantleModel(
          "bedrock-mantle-vision",
          env.ai.bedrockMantle.visionModelId,
          p,
          t,
          env.ai.bedrockMantle.visionInputPrice,
          env.ai.bedrockMantle.visionOutputPrice,
          m,
          s,
          images,
        ),
    });
  }
  if (env.ai.groqApiKey && env.ai.groqVisionModelId) {
    chain.push({
      name: "groq-vision",
      stream: (p, t, m, s) => streamGroq(p, t, m, s, images),
    });
  }
  if (env.ai.geminiApiKey) {
    chain.push({
      name: "gemini-2.5-flash",
      stream: (p, t, m, s) => streamGemini(p, t, m, s, images),
    });
  }
  return chain;
}

/** Try each streaming provider in order; streams chunks as they arrive. */
export async function* streamWithFallback(
  prompt: string,
  maxTokens = TOKENS_DEFAULT,
  meta?: CallMeta,
  signal?: AbortSignal,
  images?: VisionImageInput[],
): AsyncGenerator<string, { fullText: string }, void> {
  const attempts: ProviderAttempt[] = [];

  let isBudgetExceeded = false;
  const hasMantleConfig = Boolean(
    (env.ai.bedrock.accessKeyId && env.ai.bedrock.secretAccessKey) || env.ai.bedrockMantle.apiKey,
  );
  if (hasMantleConfig) {
    try {
      const stats = await getBedrockUsageStats();
      if (stats.isThresholdExceeded) {
        console.warn(
          `[sphera-ai] Seuil de sécurité Bedrock/Mantle atteint (${stats.percentUsed.toFixed(1)}%). Bascule providers alternatifs pour stream.`,
        );
        isBudgetExceeded = true;
      }
    } catch {}
  }

  const hasImages = Boolean(images && images.length > 0);
  const providers = hasImages
    ? buildVisionStreamProviderChain(isBudgetExceeded, images!)
    : buildStreamProviderChain(meta?.toolType, isBudgetExceeded);

  for (const provider of providers) {
    let hasEmitted = false;
    let accumulated = "";
    try {
      console.log(`[sphera-ai] trying stream with ${provider.name} for ${meta?.toolType ?? "unknown"}`);
      const generator = provider.stream(prompt, maxTokens, meta, signal);
      for await (const chunk of generator) {
        hasEmitted = true;
        accumulated += chunk;
        yield chunk;
      }
      console.log(`[sphera-ai] ${provider.name} stream succeeded (${accumulated.length} chars)`);
      return { fullText: accumulated };
    } catch (err: any) {
      if (signal?.aborted) {
        return { fullText: accumulated };
      }
      if (hasEmitted) {
        throw err;
      }
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`[sphera-ai] ${provider.name} stream failed before emitting: ${message}`);
      attempts.push({ name: provider.name, error: message });
    }
  }

  throw new AllProvidersFailedError(attempts);
}

/** True when at least one provider has credentials configured. */
export const anyProviderConfigured = (): boolean =>
  Boolean(
    (env.ai.bedrock.accessKeyId && env.ai.bedrock.secretAccessKey) ||
      env.ai.bedrockMantle.apiKey ||
      env.ai.geminiApiKey ||
      env.ai.groqApiKey,
  );

/** True when at least one vision-capable provider (Mantle Vision, Groq Vision, or Gemini) is configured. */
export const isVisionConfigured = (): boolean =>
  Boolean(
    (((env.ai.bedrock.accessKeyId && env.ai.bedrock.secretAccessKey) || env.ai.bedrockMantle.apiKey) &&
      env.ai.bedrockMantle.visionModelId) ||
      (env.ai.groqApiKey && env.ai.groqVisionModelId) ||
      env.ai.geminiApiKey,
  );

// Retain legacy Runtime references for fallback / transition
export { callBedrockClaude, callBedrockDeepSeek };
export { callBedrockClaude as callBedrockClaudeRuntime, callBedrockDeepSeek as callBedrockDeepSeekRuntime };
