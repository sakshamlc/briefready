import { describe, expect, it } from "vitest";
import {
  buildInitialEditableBrief,
  formatBriefAsText,
  formatQuestionsAsText,
} from "@/lib/export";
import { runFallbackAnalysis } from "@/lib/fallback";
import {
  AnalyseRequestSchema,
  AnalysisSchema,
  CHECKLIST_KEYS,
  OPEN_FIELD_VALUE,
} from "@/lib/schema";
import { TEST_SAMPLES } from "@/lib/samples";

describe("AnalyseRequestSchema", () => {
  it("rejects inputs shorter than 20 trimmed characters or longer than 10,000", () => {
    expect(AnalyseRequestSchema.safeParse({ text: "Too short" }).success).toBe(
      false
    );
    expect(
      AnalyseRequestSchema.safeParse({ text: "   short with spaces   " })
        .success
    ).toBe(false);
    expect(
      AnalyseRequestSchema.safeParse({ text: "a".repeat(10001) }).success
    ).toBe(false);
    expect(
      AnalyseRequestSchema.safeParse({
        text: "Need a simple 3 page website soon.",
      }).success
    ).toBe(true);
  });
});

describe("runFallbackAnalysis", () => {
  it("never returns Confirmed in items or decision_checklist across all 10 samples", () => {
    for (const sample of TEST_SAMPLES) {
      const result = runFallbackAnalysis(sample.text);
      expect(() => AnalysisSchema.parse(result)).not.toThrow();

      for (const item of result.items) {
        expect(item.status).not.toBe("Confirmed");
        if (item.status === "Unclear") {
          expect(item.quote.length).toBeGreaterThan(0);
          expect(sample.text.includes(item.quote)).toBe(true);
        }
      }

      for (const key of CHECKLIST_KEYS) {
        expect(result.decision_checklist[key]).not.toBe("Confirmed");
      }
    }
  });

  it("flags Sample 10 as non-request (is_valid_request: false)", () => {
    const nonRequest = TEST_SAMPLES.find((s) => s.id === "sample-10")!;
    const result = runFallbackAnalysis(nonRequest.text);

    expect(result.is_valid_request).toBe(false);
    expect(result.items).toHaveLength(0);
    expect(result.client_questions).toHaveLength(0);
    for (const key of CHECKLIST_KEYS) {
      expect(result.decision_checklist[key]).toBe("Missing");
    }
  });

  it("detects vague words, open checklist decisions, and caps questions at 7 High-first on bakery sample", () => {
    const bakery = TEST_SAMPLES[0]!;
    const result = runFallbackAnalysis(bakery.text);

    expect(result.is_valid_request).toBe(true);
    const vagueWords = result.vague_terms.map((v) => v.term.toLowerCase());
    expect(vagueWords).toContain("modern");
    expect(vagueWords).toContain("quickly");
    expect(vagueWords).toContain("simple");
    expect(vagueWords).toContain("asap");

    expect(result.decision_checklist.features).toBe("Unclear");
    expect(result.decision_checklist.deadline).toBe("Unclear");
    expect(result.decision_checklist.budget).toBe("Missing");
    expect(result.decision_checklist.hosting).toBe("Missing");
    expect(result.decision_checklist.definition_of_done).toBe("Missing");

    expect(result.client_questions.length).toBeLessThanOrEqual(7);
    const rank = { High: 0, Medium: 1, Low: 2 };
    for (let i = 1; i < result.client_questions.length; i++) {
      expect(
        rank[result.client_questions[i]!.priority]
      ).toBeGreaterThanOrEqual(
        rank[result.client_questions[i - 1]!.priority]
      );
    }
  });

  it("sets open brief fields to 'To be confirmed' and exports user edits", () => {
    const bakery = TEST_SAMPLES[0]!;
    const result = runFallbackAnalysis(bakery.text);
    const brief = buildInitialEditableBrief(result);

    expect(brief.deliverable).toBe(OPEN_FIELD_VALUE);
    expect(brief.budget).toBe(OPEN_FIELD_VALUE);

    const editedBrief = {
      ...brief,
      budget: "Rs 30,000",
      deliverable: "Bakery website",
    };
    const exportedBrief = formatBriefAsText(editedBrief, result);
    expect(exportedBrief).toContain("Deliverable: Bakery website");
    expect(exportedBrief).toContain("Budget [Missing]: Rs 30,000");

    const editedQuestions = [
      {
        priority: "High" as const,
        category: "budget" as const,
        question: "Confirmed budget cap in INR?",
      },
    ];
    const exportedQuestions = formatQuestionsAsText(editedQuestions);
    expect(exportedQuestions).toContain("Confirmed budget cap in INR?");
  });
});
