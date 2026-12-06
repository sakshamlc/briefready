import { describe, expect, it } from "vitest";
import { applyDeterministicRules } from "@/lib/rules";
import { Analysis, CHECKLIST_KEYS } from "@/lib/schema";

function makeBaseAnalysis(overrides: Partial<Analysis> = {}): Analysis {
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

describe("applyDeterministicRules", () => {
  it("strips fabricated quotes and forces status to 'Needs manual check'", () => {
    const source = "Need a 4 page website for our bakery.";
    const raw = makeBaseAnalysis({
      items: [
        {
          id: "item-1",
          category: "budget",
          summary: "Budget is Rs 50,000",
          status: "Confirmed",
          quote: "Budget is Rs 50,000",
          quote_verified: true,
          reason: "AI hallucinated this quote.",
        },
        {
          id: "item-2",
          category: "hosting",
          summary: "Host on AWS",
          status: "Unclear",
          quote: "host on AWS",
          quote_verified: true,
          reason: "AI hallucinated hosting.",
        },
      ],
    });

    const result = applyDeterministicRules(source, raw);
    expect(result.items[0]!.status).toBe("Needs manual check");
    expect(result.items[0]!.quote).toBe("");
    expect(result.items[0]!.quote_verified).toBe(false);

    expect(result.items[1]!.status).toBe("Needs manual check");
    expect(result.items[1]!.quote).toBe("");
    expect(result.items[1]!.quote_verified).toBe(false);
    expect(result.decision_checklist.budget).toBe("Missing");
    expect(result.decision_checklist.hosting).toBe("Missing");
  });

  it("forces both menu and ordering items in 'maybe show our menu and let people order cakes' to not be Confirmed", () => {
    const source =
      "Hi, we need a bakery website. Keep it simple, maybe show our menu and let people order cakes.";
    const raw = makeBaseAnalysis({
      items: [
        {
          id: "item-deliverable",
          category: "deliverable",
          summary: "Bakery website",
          status: "Confirmed",
          quote: "bakery website",
          quote_verified: true,
          reason: "Explicitly requested.",
        },
        {
          id: "item-menu",
          category: "features",
          summary: "Show bakery menu",
          status: "Confirmed",
          quote: "maybe show our menu",
          quote_verified: true,
          reason: "AI marked Confirmed.",
        },
        {
          id: "item-order",
          category: "features",
          summary: "Cake ordering feature",
          status: "Confirmed",
          quote: "let people order cakes",
          quote_verified: true,
          reason: "AI falsely marked Confirmed.",
        },
      ],
    });

    const result = applyDeterministicRules(source, raw);

    const deliverable = result.items.find((i) => i.id === "item-deliverable")!;
    const menuItem = result.items.find((i) => i.id === "item-menu")!;
    const orderItem = result.items.find((i) => i.id === "item-order")!;

    expect(deliverable.status).toBe("Confirmed");
    expect(menuItem.status).not.toBe("Confirmed");
    expect(menuItem.status).toBe("Unclear");
    expect(orderItem.status).not.toBe("Confirmed");
    expect(orderItem.status).toBe("Unclear");
    expect(result.decision_checklist.features).toBe("Unclear");
  });

  it("keeps failed quotes as 'Needs manual check' even when sentence has hedge words, and matches whole-word hedge terms only", () => {
    const source =
      "Maybe add a blog. Almighty bakery needs an improbably fast page with a contact form.";
    const raw = makeBaseAnalysis({
      items: [
        {
          id: "failed-in-hedged-sentence",
          category: "features",
          summary: "Blog comments",
          status: "Confirmed",
          quote: "blog comments",
          quote_verified: true,
          reason: "Not in source.",
        },
        {
          id: "whole-word-non-match",
          category: "pages",
          summary: "Contact form page",
          status: "Confirmed",
          quote: "contact form",
          quote_verified: true,
          reason: "Explicitly requested.",
        },
      ],
    });

    const result = applyDeterministicRules(source, raw);
    expect(result.items[0]!.status).toBe("Needs manual check");
    expect(result.items[0]!.quote).toBe("");
    expect(result.items[1]!.status).toBe("Confirmed");
  });

  it("checks all 8 decisions: website + deadline only flags all other decisions as Missing", () => {
    const source = "Need a website. Deadline 20 January.";
    const raw = makeBaseAnalysis({
      items: [
        {
          id: "item-1",
          category: "deliverable",
          summary: "Website",
          status: "Confirmed",
          quote: "website",
          quote_verified: true,
          reason: "Stated.",
        },
        {
          id: "item-2",
          category: "deadline",
          summary: "20 January",
          status: "Confirmed",
          quote: "Deadline 20 January",
          quote_verified: true,
          reason: "Explicit date.",
        },
      ],
      // Even if AI wrongly claims everything is Confirmed, TypeScript code overrides it.
      decision_checklist: {
        pages: "Confirmed",
        features: "Confirmed",
        content: "Confirmed",
        responsibilities: "Confirmed",
        deadline: "Confirmed",
        budget: "Confirmed",
        hosting: "Confirmed",
        definition_of_done: "Confirmed",
      },
    });

    const result = applyDeterministicRules(source, raw);
    expect(result.decision_checklist.deadline).toBe("Confirmed");
    expect(result.decision_checklist.pages).toBe("Missing");
    expect(result.decision_checklist.features).toBe("Missing");
    expect(result.decision_checklist.content).toBe("Missing");
    expect(result.decision_checklist.responsibilities).toBe("Missing");
    expect(result.decision_checklist.budget).toBe("Missing");
    expect(result.decision_checklist.hosting).toBe("Missing");
    expect(result.decision_checklist.definition_of_done).toBe("Missing");
  });

  it("drops tensions when either quote fails verbatim verification", () => {
    const source = "Keep it simple, and let people order cakes.";
    const raw = makeBaseAnalysis({
      tensions: [
        {
          severity: "possible_tension",
          quote_a: "Keep it simple",
          quote_b: "let people order cakes",
          explanation: "Simple site vs ordering complexity.",
        },
        {
          severity: "possible_tension",
          quote_a: "Keep it simple",
          quote_b: "build a full mobile app",
          explanation: "Fake second quote.",
        },
      ],
    });

    const result = applyDeterministicRules(source, raw);
    expect(result.tensions).toHaveLength(1);
    expect(result.tensions[0]!.quote_a).toBe("Keep it simple");
    expect(result.tensions[0]!.quote_b).toBe("let people order cakes");
  });

  it("sorts client_questions High-first and caps at 7, and clears non-requests", () => {
    const source = "Need a website quickly.";
    const raw = makeBaseAnalysis({
      client_questions: [
        { priority: "Low", category: "hosting", question: "Q1" },
        { priority: "High", category: "pages", question: "Q2" },
        { priority: "Medium", category: "content", question: "Q3" },
        { priority: "High", category: "features", question: "Q4" },
        { priority: "Low", category: "hosting", question: "Q5" },
        { priority: "High", category: "budget", question: "Q6" },
        { priority: "Medium", category: "responsibilities", question: "Q7" },
        { priority: "High", category: "deadline", question: "Q8" },
        { priority: "High", category: "definition_of_done", question: "Q9" },
      ],
    });

    const result = applyDeterministicRules(source, raw);
    expect(result.client_questions).toHaveLength(7);
    expect(result.client_questions.slice(0, 5).map((q) => q.priority)).toEqual([
      "High",
      "High",
      "High",
      "High",
      "High",
    ]);
    expect(result.client_questions.slice(5).map((q) => q.priority)).toEqual([
      "Medium",
      "Medium",
    ]);

    const nonRequest = applyDeterministicRules(
      "Happy birthday! Hope you are doing well.",
      makeBaseAnalysis({
        is_valid_request: false,
        items: [
          {
            id: "x",
            category: "deliverable",
            summary: "Should be cleared",
            status: "Confirmed",
            quote: "Happy birthday",
            quote_verified: true,
            reason: "Noise",
          },
        ],
      })
    );
    expect(nonRequest.is_valid_request).toBe(false);
    expect(nonRequest.items).toHaveLength(0);
    for (const key of CHECKLIST_KEYS) {
      expect(nonRequest.decision_checklist[key]).toBe("Missing");
    }
  });
});
