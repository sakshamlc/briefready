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

export interface GeminiJsonCallOptions {
  systemInstruction: string;
  userPrompt: string;
  responseSchema: Schema;
  timeoutMs?: number;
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
  const status =
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof (error as { status: unknown }).status === "number"
      ? (error as { status: number }).status
      : null;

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

export async function generateStructuredJson(
  options: GeminiJsonCallOptions
): Promise<unknown> {
  const { apiKey, model } = getGeminiConfig();
  if (!apiKey) {
    throw new Error("MISSING_API_KEY");
  }

  const timeoutMs = options.timeoutMs ?? GEMINI_TIMEOUT_MS;
  const controller = new AbortController();
  const ai = new GoogleGenAI({ apiKey });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new GeminiTimeoutError());
    }, timeoutMs);
  });

  try {
    const response = await Promise.race([
      ai.models.generateContent({
        model,
        contents: options.userPrompt,
        config: {
          systemInstruction: options.systemInstruction,
          temperature: 0.1,
          responseMimeType: "application/json",
          responseSchema: options.responseSchema,
          abortSignal: controller.signal,
          httpOptions: {
            timeout: timeoutMs,
            retryOptions: { attempts: 1 },
          },
        },
      }),
      timeoutPromise,
    ]);

    const rawText = response.text?.trim();
    if (!rawText) {
      throw new GeminiMalformedResponseError("Empty response text from Gemini.");
    }

    return JSON.parse(rawText) as unknown;
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export async function analyseWithGeminiOrFallback(
  text: string,
  timeoutMs = GEMINI_TIMEOUT_MS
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
    const rawJson = await generateStructuredJson({
      systemInstruction: ANALYSIS_SYSTEM_INSTRUCTION,
      userPrompt: buildAnalysisUserPrompt(text),
      responseSchema: ANALYSIS_RESPONSE_SCHEMA,
      timeoutMs,
    });

    const verifiedResult = applyDeterministicRules(text, rawJson);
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
