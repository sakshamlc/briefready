import { GoogleGenAI, type Schema } from "@google/genai";
import { runFallbackAnalysis } from "./fallback";
import {
  ANALYSIS_RESPONSE_SCHEMA,
  ANALYSIS_SYSTEM_INSTRUCTION,
  buildAnalysisUserPrompt,
} from "./prompt";
import { applyDeterministicRules } from "./rules";
import type { AnalyseResponse } from "./schema";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_TIMEOUT_MS = 12_000;
export const GEMINI_RETRY_BACKOFF_MS = 1_500;
export const GEMINI_TOTAL_BUDGET_MS = 22_000;

export const SCHEMA_RETRY_REMINDER =
  "\n\nReminder: Your previous output did not match the required JSON schema. Return strictly valid JSON matching every required field, type, and enum value.";

export interface GeminiJsonCallOptions<T = unknown> {
  systemInstruction: string;
  userPrompt: string;
  responseSchema: Schema;
  timeoutMs?: number;
  totalBudgetMs?: number;
  retryBackoffMs?: number;
  validate?: (rawJson: unknown) => T;
}

class GeminiTimeoutError extends Error {
  constructor() {
    super("Gemini request timed out.");
    this.name = "GeminiTimeoutError";
  }
}

class GeminiMalformedResponseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiMalformedResponseError";
  }
}

class GeminiEmptyMockResponseError extends Error {
  constructor() {
    super("Gemini returned an empty response.");
    this.name = "GeminiEmptyMockResponseError";
  }
}

export function getGeminiConfig(): {
  apiKey: string | null;
  model: string;
} {
  const rawKey = process.env.GEMINI_API_KEY?.trim();
  const rawModel = process.env.GEMINI_MODEL?.trim();
  return {
    apiKey: rawKey ? rawKey : null,
    model: rawModel ? rawModel : DEFAULT_GEMINI_MODEL,
  };
}

function getErrorStatus(error: unknown): number | null {
  return typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof (error as { status: unknown }).status === "number"
    ? (error as { status: number }).status
    : null;
}

export function classifyGeminiFailure(error: unknown): string {
  if (error instanceof GeminiTimeoutError) {
    return "Gemini request timed out after 12 seconds.";
  }

  if (error instanceof GeminiMalformedResponseError) {
    return "Gemini returned invalid or incomplete JSON.";
  }

  if (error instanceof SyntaxError) {
    return "Gemini returned malformed JSON.";
  }

  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : String(error);
  const status = getErrorStatus(error);

  if (
    status === 504 ||
    /\b504\b|gateway timeout/i.test(message)
  ) {
    return "Gemini API gateway timeout (504).";
  }

  if (
    status === 503 ||
    /\b503\b|service unavailable/i.test(message)
  ) {
    return "Gemini API temporarily unavailable (503).";
  }

  if (name === "AbortError" || /abort|timed out|timeout/i.test(message)) {
    return "Gemini request timed out after 12 seconds.";
  }

  if (
    status === 429 ||
    /\b429\b|rate limit|resource_exhausted|quota/i.test(message)
  ) {
    return "Gemini API rate limit (429) reached.";
  }

  if (name === "ZodError") {
    return "Gemini JSON did not match the required schema.";
  }

  if (status !== null && status >= 500) {
    return `Gemini API server error (${status}).`;
  }

  return "Gemini API could not complete the request.";
}

function getRetryReason(
  error: unknown
): "transient_5xx" | "schema_mismatch" | null {
  if (error instanceof GeminiTimeoutError || error instanceof SyntaxError) {
    return null;
  }

  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : String(error);
  const status = getErrorStatus(error);

  if (
    status === 429 ||
    /\b429\b|rate limit|resource_exhausted|quota/i.test(message)
  ) {
    return null;
  }

  if (name === "ZodError") {
    return "schema_mismatch";
  }

  if (
    status === 503 ||
    status === 504 ||
    /\b(?:503|504)\b|service unavailable|gateway timeout/i.test(message)
  ) {
    return "transient_5xx";
  }

  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runSingleGeminiAttempt<T>(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  responseSchema: Schema;
  timeoutMs: number;
  validate?: (rawJson: unknown) => T;
}): Promise<T> {
  const controller = new AbortController();
  const ai = new GoogleGenAI({ apiKey: params.apiKey });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new GeminiTimeoutError());
    }, params.timeoutMs);
  });

  try {
    const response = await Promise.race([
      ai.models.generateContent({
        model: params.model,
        contents: params.userPrompt,
        config: {
          systemInstruction: params.systemInstruction,
          temperature: 0.1,
          responseMimeType: "application/json",
          responseSchema: params.responseSchema,
          abortSignal: controller.signal,
          httpOptions: {
            timeout: params.timeoutMs,
            retryOptions: { attempts: 1 },
          },
        },
      }),
      timeoutPromise,
    ]);

    if (!response) {
      throw new GeminiEmptyMockResponseError();
    }

    const rawText = response.text?.trim();
    if (!rawText) {
      throw new GeminiMalformedResponseError("Empty response text from Gemini.");
    }

    const parsedJson = JSON.parse(rawText) as unknown;
    return params.validate ? params.validate(parsedJson) : (parsedJson as T);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export async function generateStructuredJson<T = unknown>(
  options: GeminiJsonCallOptions<T>
): Promise<T> {
  const { apiKey, model } = getGeminiConfig();
  if (!apiKey) {
    throw new Error("MISSING_API_KEY");
  }

  const perAttemptCap = options.timeoutMs ?? GEMINI_TIMEOUT_MS;
  const totalBudgetMs =
    options.totalBudgetMs ?? Math.max(GEMINI_TOTAL_BUDGET_MS, perAttemptCap);
  const retryBackoffMs = options.retryBackoffMs ?? GEMINI_RETRY_BACKOFF_MS;
  const startedAt = Date.now();

  try {
    return await runSingleGeminiAttempt({
      apiKey,
      model,
      systemInstruction: options.systemInstruction,
      userPrompt: options.userPrompt,
      responseSchema: options.responseSchema,
      timeoutMs: Math.min(perAttemptCap, totalBudgetMs),
      validate: options.validate,
    });
  } catch (firstError) {
    const retryReason = getRetryReason(firstError);
    if (!retryReason) {
      throw firstError;
    }

    const elapsedBeforeBackoff = Date.now() - startedAt;
    const remainingForBackoffAndRetry = totalBudgetMs - elapsedBeforeBackoff;
    if (remainingForBackoffAndRetry <= retryBackoffMs + 500) {
      throw firstError;
    }

    await sleep(retryBackoffMs);

    const remainingAfterBackoff = totalBudgetMs - (Date.now() - startedAt);
    if (remainingAfterBackoff <= 500) {
      throw firstError;
    }

    const retryPrompt =
      retryReason === "schema_mismatch"
        ? `${options.userPrompt}${SCHEMA_RETRY_REMINDER}`
        : options.userPrompt;

    try {
      return await runSingleGeminiAttempt({
        apiKey,
        model,
        systemInstruction: options.systemInstruction,
        userPrompt: retryPrompt,
        responseSchema: options.responseSchema,
        timeoutMs: Math.min(perAttemptCap, remainingAfterBackoff),
        validate: options.validate,
      });
    } catch (retryError) {
      if (retryError instanceof GeminiEmptyMockResponseError) {
        throw firstError;
      }
      throw retryError;
    }
  }
}

export async function analyseWithGeminiOrFallback(
  text: string,
  timeoutMs = GEMINI_TIMEOUT_MS,
  retryBackoffMs = GEMINI_RETRY_BACKOFF_MS
): Promise<AnalyseResponse> {
  const { apiKey } = getGeminiConfig();
  if (!apiKey) {
    return {
      source: "fallback",
      result: runFallbackAnalysis(text),
      fallback_reason: "GEMINI_API_KEY is not configured on the server.",
    };
  }

  try {
    const verifiedResult = await generateStructuredJson({
      systemInstruction: ANALYSIS_SYSTEM_INSTRUCTION,
      userPrompt: buildAnalysisUserPrompt(text),
      responseSchema: ANALYSIS_RESPONSE_SCHEMA,
      timeoutMs,
      retryBackoffMs,
      validate: (rawJson) => applyDeterministicRules(text, rawJson),
    });

    return {
      source: "ai",
      result: verifiedResult,
    };
  } catch (error) {
    return {
      source: "fallback",
      result: runFallbackAnalysis(text),
      fallback_reason: classifyGeminiFailure(error),
    };
  }
}
