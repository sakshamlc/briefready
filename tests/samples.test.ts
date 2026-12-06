import { describe, expect, it } from "vitest";
import { buildInitialEditableBrief } from "@/lib/export";
import { runFallbackAnalysis } from "@/lib/fallback";
import { applyDeterministicRules } from "@/lib/rules";
import { CHECKLIST_KEYS } from "@/lib/schema";
import { TEST_SAMPLES } from "@/lib/samples";

describe("4-TEST-PLAN 10 samples (deterministic invariants & fallback)", () => {
  it("runs all 10 samples cleanly through fallback and deterministic rules without wrong Confirmed labels", () => {
    for (const sample of TEST_SAMPLES) {
      const fallback = runFallbackAnalysis(sample.text);
      const rechecked = applyDeterministicRules(sample.text, fallback);

      // Fallback never returns Confirmed anywhere
      for (const item of rechecked.items) {
        expect(item.status).not.toBe("Confirmed");
      }
      for (const key of CHECKLIST_KEYS) {
        expect(rechecked.decision_checklist[key]).not.toBe("Confirmed");
      }

      // Every non-Missing item has a verified quote in the sample text
      for (const item of rechecked.items) {
        if (item.status === "Unclear") {
          expect(item.quote_verified).toBe(true);
          expect(item.quote.length).toBeGreaterThan(0);
        }
      }

      // Every tension has two verified quotes labelled possible_tension
      for (const tension of rechecked.tensions) {
        expect(tension.severity).toBe("possible_tension");
        expect(tension.quote_a.length).toBeGreaterThan(0);
        expect(tension.quote_b.length).toBeGreaterThan(0);
      }

      // At most 7 questions, High-first
      expect(rechecked.client_questions.length).toBeLessThanOrEqual(7);
      const rank = { High: 0, Medium: 1, Low: 2 };
      for (let i = 1; i < rechecked.client_questions.length; i++) {
        expect(
          rank[rechecked.client_questions[i]!.priority]
        ).toBeGreaterThanOrEqual(
          rank[rechecked.client_questions[i - 1]!.priority]
        );
      }

      const brief = buildInitialEditableBrief(rechecked);
      expect(brief.deliverable).toBe("To be confirmed");
    }
  });

  it("verifies expected sample-specific behavior across Samples 1, 6, 8, 9, and 10", () => {
    const s1 = runFallbackAnalysis(TEST_SAMPLES[0]!.text);
    expect(s1.is_valid_request).toBe(true);
    expect(s1.tensions.length).toBeGreaterThanOrEqual(1);
    expect(
      s1.vague_terms.map((v) => v.term.toLowerCase())
    ).toEqual(expect.arrayContaining(["modern", "quickly", "simple", "asap"]));

    const s6 = runFallbackAnalysis(TEST_SAMPLES[5]!.text);
    expect(s6.is_valid_request).toBe(true);
    expect(s6.tensions).toHaveLength(0);
    expect(s6.client_questions[0]?.question).toBe(
      "What exactly do you want built?"
    );

    const s8 = runFallbackAnalysis(TEST_SAMPLES[7]!.text);
    expect(s8.is_valid_request).toBe(true);
    expect(s8.tensions.length).toBeGreaterThanOrEqual(1);
    expect(s8.client_questions[0]?.question).toBe(
      "What exactly do you want built?"
    );

    const s9 = runFallbackAnalysis(TEST_SAMPLES[8]!.text);
    expect(s9.is_valid_request).toBe(true);
    expect(s9.tensions.length).toBeGreaterThanOrEqual(1);

    const s10 = runFallbackAnalysis(TEST_SAMPLES[9]!.text);
    expect(s10.is_valid_request).toBe(false);
    expect(s10.items).toHaveLength(0);
    expect(s10.client_questions).toHaveLength(0);
  });
});
