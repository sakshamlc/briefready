import { describe, expect, it } from "vitest";
import { runFallbackAnalysis } from "@/lib/fallback";
import { applyDeterministicRules } from "@/lib/rules";
import { detectPossibleTensions } from "@/lib/tensions";
import type { Analysis } from "@/lib/schema";

function makeBase(overrides: Partial<Analysis> = {}): Analysis {
  return {
    is_valid_request: true,
    items: [],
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
    ...overrides,
  };
}

describe("possible-tension detector (Phase 6 Part A)", () => {
  it("drops a tension when either quote is fake and normalizes kept tensions to possible_tension", () => {
    const source = "Keep it simple, maybe show our menu and let people order cakes.";
    const raw = makeBase({
      tensions: [
        {
          severity: "hard_contradiction",
          quote_a: "Keep it simple",
          quote_b: "let people order cakes",
          explanation: "Simple build vs ordering complexity.",
        },
        {
          severity: "possible_tension",
          quote_a: "Keep it simple",
          quote_b: "integrate Stripe checkout",
          explanation: "Fake second quote.",
        },
        {
          severity: "possible_tension",
          quote_a: "enterprise portal",
          quote_b: "let people order cakes",
          explanation: "Fake first quote.",
        },
      ],
    });

    const result = applyDeterministicRules(source, raw);

    expect(result.tensions).toHaveLength(1);
    expect(result.tensions[0]!.severity).toBe("possible_tension");
    expect(result.tensions[0]!.quote_a).toBe("Keep it simple");
    expect(result.tensions[0]!.quote_b).toBe("let people order cakes");
  });

  it("drops self-tensions where both quotes point to the same span", () => {
    const source = "Need a modern website for our bakery quickly.";
    const raw = makeBase({
      tensions: [
        {
          severity: "possible_tension",
          quote_a: "modern website",
          quote_b: "modern website",
          explanation: "Not two distinct statements.",
        },
      ],
    });

    const result = applyDeterministicRules(source, raw);
    expect(result.tensions).toHaveLength(0);
  });

  it("detects verified possible_tension pairs on Samples 8 and 9 and in fallback without Confirmed items", () => {
    const sample8 =
      "Keep it very simple but add chat, bookings, payments and a members area.";
    const t8 = detectPossibleTensions(sample8);
    expect(t8.length).toBeGreaterThanOrEqual(1);
    expect(t8[0]!.severity).toBe("possible_tension");
    expect(sample8.includes(t8[0]!.quote_a)).toBe(true);
    expect(sample8.includes(t8[0]!.quote_b)).toBe(true);

    const sample9 =
      "Needs to launch next week, but we will send the content next month.";
    const fallback9 = runFallbackAnalysis(sample9);
    expect(fallback9.tensions.length).toBeGreaterThanOrEqual(1);
    expect(fallback9.tensions[0]!.severity).toBe("possible_tension");
    expect(sample9.includes(fallback9.tensions[0]!.quote_a)).toBe(true);
    expect(sample9.includes(fallback9.tensions[0]!.quote_b)).toBe(true);
    expect(fallback9.items.every((i) => i.status !== "Confirmed")).toBe(true);
  });

  it("does not flag negated payments as a tension with simplicity", () => {
    const source = "Keep it simple. No online payments.";
    const tensions = detectPossibleTensions(source);
    expect(tensions).toHaveLength(0);
  });
});
