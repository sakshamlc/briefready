import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHECKLIST_KEYS } from "@/lib/schema";

const mockGenerateContent = vi.fn();

vi.mock("@google/genai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@google/genai")>();
  return {
    ...actual,
    GoogleGenAI: vi.fn().mockImplementation(function MockGoogleGenAI() {
      return {
        models: {
          generateContent: mockGenerateContent,
        },
      };
    }),
  };
});

import { POST } from "@/app/api/analyse/route";
import {
  analyseWithGeminiOrFallback,
  GEMINI_RETRY_BACKOFF_MS,
  GEMINI_TIMEOUT_MS,
  SCHEMA_RETRY_REMINDER,
} from "@/lib/gemini";

function makeJsonRequest(body: unknown): Request {
  return new Request("http://localhost:3000/api/analyse", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function assertNoConfirmed(result: {
  items: Array<{ status: string }>;
  decision_checklist: Record<string, string>;
}) {
  for (const item of result.items) {
    expect(item.status).not.toBe("Confirmed");
  }
  for (const key of CHECKLIST_KEYS) {
    expect(result.decision_checklist[key]).not.toBe("Confirmed");
  }
}

describe("POST /api/analyse", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("GEMINI_API_KEY", "test-fake-key");
    vi.stubEnv("GEMINI_MODEL", "gemini-3.5-flash-lite");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("returns 400 on invalid JSON, too-short text, or too-long text", async () => {
    const badJsonReq = new Request("http://localhost:3000/api/analyse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad",
    });
    expect((await POST(badJsonReq)).status).toBe(400);

    const shortRes = await POST(makeJsonRequest({ text: "Too short" }));
    expect(shortRes.status).toBe(400);

    const longRes = await POST(makeJsonRequest({ text: "x".repeat(10001) }));
    expect(longRes.status).toBe(400);
  });

  it("calls Gemini with structured JSON output + GEMINI_MODEL and enforces deterministic rules", async () => {
    const requestText =
      "Hi, we need a website for our bakery. Maybe show our menu and let people order cakes.";

    mockGenerateContent.mockResolvedValueOnce({
      text: JSON.stringify({
        is_valid_request: true,
        items: [
          {
            id: "i1",
            category: "deliverable",
            summary: "Bakery website",
            status: "Confirmed",
            quote: "website for our bakery",
            quote_verified: true,
            reason: "Stated clearly.",
          },
          {
            id: "i2",
            category: "features",
            summary: "Show menu",
            status: "Confirmed",
            quote: "Maybe show our menu",
            quote_verified: true,
            reason: "Model marked Confirmed.",
          },
          {
            id: "i3",
            category: "features",
            summary: "Cake ordering",
            status: "Confirmed",
            quote: "let people order cakes",
            quote_verified: true,
            reason: "Model marked Confirmed.",
          },
          {
            id: "i4",
            category: "budget",
            summary: "Rs 50,000",
            status: "Confirmed",
            quote: "budget is Rs 50,000",
            quote_verified: true,
            reason: "Hallucinated by model.",
          },
        ],
        decision_checklist: {
          pages: "Missing",
          features: "Confirmed",
          content: "Missing",
          responsibilities: "Missing",
          deadline: "Missing",
          budget: "Confirmed",
          hosting: "Missing",
          definition_of_done: "Missing",
        },
        vague_terms: [],
        tensions: [],
        client_questions: [
          {
            priority: "Low",
            category: "hosting",
            question: "Where to host?",
          },
          {
            priority: "High",
            category: "budget",
            question: "What is your budget?",
          },
        ],
      }),
    });

    const response = await POST(makeJsonRequest({ text: requestText }));
    expect(response.status).toBe(200);

    const payload = await response.json();
    expect(payload.source).toBe("ai");
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);

    const callArg = mockGenerateContent.mock.calls[0]![0];
    expect(callArg.model).toBe("gemini-3.5-flash-lite");
    expect(callArg.contents).toContain("<client_request>");
    expect(callArg.config.responseMimeType).toBe("application/json");
    expect(callArg.config.responseSchema).toBeDefined();

    // Deterministic rules applied after Zod:
    expect(payload.result.items[0].status).toBe("Confirmed");
    expect(payload.result.items[1].status).toBe("Unclear");
    expect(payload.result.items[2].status).toBe("Unclear");
    expect(payload.result.items[3].status).toBe("Needs manual check");
    expect(payload.result.items[3].quote).toBe("");
    expect(payload.result.decision_checklist.features).toBe("Unclear");
    expect(payload.result.decision_checklist.budget).toBe("Missing");
    expect(payload.result.client_questions[0].priority).toBe("High");
  });

  it("falls back when GEMINI_API_KEY is missing without calling Gemini", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");

    const res = await POST(
      makeJsonRequest({
        text: "Need a modern website for our bakery quickly.",
      })
    );
    expect(res.status).toBe(200);
    const payload = await res.json();

    expect(mockGenerateContent).not.toHaveBeenCalled();
    expect(payload.source).toBe("fallback");
    expect(payload.fallback_reason).toMatch(/GEMINI_API_KEY/i);
    assertNoConfirmed(payload.result);
  });

  it("falls back on 12s timeout and aborts the request", async () => {
    vi.useFakeTimers();

    let capturedSignal: AbortSignal | undefined;
    mockGenerateContent.mockImplementationOnce(
      (args: { config?: { abortSignal?: AbortSignal } }) => {
        capturedSignal = args.config?.abortSignal;
        return new Promise(() => {
          // Never resolves to simulate hang
        });
      }
    );

    const pending = analyseWithGeminiOrFallback(
      "Build a 4 page website for my gym with a contact form.",
      GEMINI_TIMEOUT_MS
    );

    await vi.advanceTimersByTimeAsync(GEMINI_TIMEOUT_MS);
    const payload = await pending;

    expect(capturedSignal?.aborted).toBe(true);
    expect(payload.source).toBe("fallback");
    expect(payload.fallback_reason).toMatch(/12 seconds|timed out/i);
    assertNoConfirmed(payload.result);
  });

  it("falls back on HTTP 429 rate limit", async () => {
    mockGenerateContent.mockRejectedValueOnce(
      Object.assign(new Error("429 Too Many Requests"), { status: 429 })
    );

    const res = await POST(
      makeJsonRequest({
        text: "Need an app for my gym, something nice, soon.",
      })
    );
    const payload = await res.json();

    expect(res.status).toBe(200);
    expect(payload.source).toBe("fallback");
    expect(payload.fallback_reason).toMatch(/429|rate limit/i);
    assertNoConfirmed(payload.result);
  });

  it("falls back on server error (5xx)", async () => {
    mockGenerateContent.mockRejectedValueOnce(
      Object.assign(new Error("Service Unavailable"), { status: 503 })
    );

    const res = await POST(
      makeJsonRequest({
        text: "Need a landing page with a signup form hosted on Vercel.",
      })
    );
    const payload = await res.json();

    expect(res.status).toBe(200);
    expect(payload.source).toBe("fallback");
    expect(payload.fallback_reason).toMatch(/503|server error/i);
    assertNoConfirmed(payload.result);
  });

  it("falls back on malformed JSON or empty response from Gemini", async () => {
    mockGenerateContent.mockResolvedValueOnce({ text: "{invalid-json" });

    const badJsonRes = await POST(
      makeJsonRequest({
        text: "We want a logo and maybe some social posts, budget is tight.",
      })
    );
    const badJsonPayload = await badJsonRes.json();
    expect(badJsonPayload.source).toBe("fallback");
    expect(badJsonPayload.fallback_reason).toMatch(/JSON/i);
    assertNoConfirmed(badJsonPayload.result);

    mockGenerateContent.mockResolvedValueOnce({ text: "" });
    const emptyRes = await POST(
      makeJsonRequest({
        text: "We want a logo and maybe some social posts, budget is tight.",
      })
    );
    const emptyPayload = await emptyRes.json();
    expect(emptyPayload.source).toBe("fallback");
    expect(emptyPayload.fallback_reason).toMatch(/JSON/i);
    assertNoConfirmed(emptyPayload.result);
  });

  it("falls back when Gemini JSON fails Zod schema validation", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: JSON.stringify({ is_valid_request: true, items: "wrong-type" }),
    });

    const res = await POST(
      makeJsonRequest({
        text: "Build a 4 page site: Home, Services, About, Contact.",
      })
    );
    const payload = await res.json();

    expect(res.status).toBe(200);
    expect(payload.source).toBe("fallback");
    expect(payload.fallback_reason).toMatch(/schema/i);
    assertNoConfirmed(payload.result);
  });

  it("retries once on 503 and succeeds on the second attempt", async () => {
    vi.useFakeTimers();

    mockGenerateContent
      .mockRejectedValueOnce(
        Object.assign(new Error("503 Service Unavailable"), { status: 503 })
      )
      .mockResolvedValueOnce({
        text: JSON.stringify({
          is_valid_request: true,
          items: [
            {
              id: "i1",
              category: "deliverable",
              summary: "Bakery website",
              status: "Confirmed",
              quote: "website for our bakery",
              quote_verified: true,
              reason: "Stated clearly.",
            },
          ],
          decision_checklist: {
            pages: "Missing",
            features: "Missing",
            content: "Missing",
            responsibilities: "Missing",
            deadline: "Missing",
            budget: "Missing",
            hosting: "Missing",
            definition_of_done: "Missing",
          },
          vague_terms: [],
          tensions: [],
          client_questions: [],
        }),
      });

    const pending = analyseWithGeminiOrFallback(
      "Hi, we need a website for our bakery.",
      GEMINI_TIMEOUT_MS,
      GEMINI_RETRY_BACKOFF_MS
    );

    await vi.advanceTimersByTimeAsync(GEMINI_RETRY_BACKOFF_MS);
    const payload = await pending;

    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    expect(payload.source).toBe("ai");
    expect(payload.result.items[0]?.status).toBe("Confirmed");
  });

  it("retries once on 504 and falls back cleanly if 504 repeats", async () => {
    vi.useFakeTimers();

    mockGenerateContent
      .mockRejectedValueOnce(
        Object.assign(new Error("504 Gateway Timeout"), { status: 504 })
      )
      .mockRejectedValueOnce(
        Object.assign(new Error("504 Gateway Timeout"), { status: 504 })
      );

    const pending = analyseWithGeminiOrFallback(
      "Need a landing page with a signup form hosted on Vercel.",
      GEMINI_TIMEOUT_MS,
      GEMINI_RETRY_BACKOFF_MS
    );

    await vi.advanceTimersByTimeAsync(GEMINI_RETRY_BACKOFF_MS);
    const payload = await pending;

    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    expect(payload.source).toBe("fallback");
    expect(payload.fallback_reason).toMatch(/504/i);
    assertNoConfirmed(payload.result);
  });

  it("retries once on schema mismatch with a strict JSON reminder and succeeds", async () => {
    vi.useFakeTimers();

    mockGenerateContent
      .mockResolvedValueOnce({
        text: JSON.stringify({ is_valid_request: true, items: "wrong-type" }),
      })
      .mockResolvedValueOnce({
        text: JSON.stringify({
          is_valid_request: true,
          items: [
            {
              id: "i1",
              category: "deliverable",
              summary: "Gym app",
              status: "Confirmed",
              quote: "app for my gym",
              quote_verified: true,
              reason: "Stated clearly.",
            },
          ],
          decision_checklist: {
            pages: "Missing",
            features: "Missing",
            content: "Missing",
            responsibilities: "Missing",
            deadline: "Missing",
            budget: "Missing",
            hosting: "Missing",
            definition_of_done: "Missing",
          },
          vague_terms: [],
          tensions: [],
          client_questions: [],
        }),
      });

    const pending = analyseWithGeminiOrFallback(
      "Can you make an app for my gym?",
      GEMINI_TIMEOUT_MS,
      GEMINI_RETRY_BACKOFF_MS
    );

    await vi.advanceTimersByTimeAsync(GEMINI_RETRY_BACKOFF_MS);
    const payload = await pending;

    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    expect(mockGenerateContent.mock.calls[1]![0].contents).toContain(
      SCHEMA_RETRY_REMINDER.trim()
    );
    expect(payload.source).toBe("ai");
    expect(payload.result.items[0]?.summary).toBe("Gym app");
  });
});
