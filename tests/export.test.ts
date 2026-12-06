import { describe, expect, it } from "vitest";
import {
  buildInitialEditableBrief,
  formatBriefAsText,
  formatQuestionsAsText,
} from "@/lib/export";
import type { Analysis } from "@/lib/schema";

describe("export formatting with user edits", () => {
  it("includes edited checklist statuses, item summaries, brief fields, notes, and question edits", () => {
    const analysis: Analysis = {
      is_valid_request: true,
      items: [
        {
          id: "item-1",
          category: "deliverable",
          summary: "Bakery website",
          status: "Confirmed",
          quote: "website for our bakery",
          quote_verified: true,
          reason: "Stated clearly.",
        },
      ],
      decision_checklist: {
        pages: "Confirmed",
        features: "Unclear",
        content: "Missing",
        responsibilities: "Missing",
        deadline: "Missing",
        budget: "Missing",
        hosting: "Missing",
        definition_of_done: "Missing",
      },
      vague_terms: [],
      tensions: [],
      client_questions: [
        {
          priority: "High",
          category: "budget",
          question: "What is your budget?",
        },
      ],
    };

    const brief = buildInitialEditableBrief(analysis);
    const editedBrief = {
      ...brief,
      pages: "Home, Menu, Order, Contact",
      notes: "Client prefers WhatsApp updates.",
    };
    const editedAnalysis: Analysis = {
      ...analysis,
      items: [{ ...analysis.items[0]!, summary: "Bakery website (edited)" }],
    };

    const briefText = formatBriefAsText(editedBrief, editedAnalysis);
    expect(briefText).toContain("Deliverable: Bakery website");
    expect(briefText).toContain(
      "Pages / Screens [Confirmed]: Home, Menu, Order, Contact"
    );
    expect(briefText).toContain("[Confirmed] Bakery website (edited)");
    expect(briefText).toContain("Client prefers WhatsApp updates.");

    const questionsText = formatQuestionsAsText([
      {
        priority: "Medium",
        category: "budget",
        question: "Edited budget question?",
      },
    ]);
    expect(questionsText).toBe("1. [Medium] (budget) Edited budget question?");
  });

  it("fills Deliverable from the first Confirmed pages item when no deliverable item exists", () => {
    const analysis: Analysis = {
      is_valid_request: true,
      items: [
        {
          id: "pages-1",
          category: "pages",
          summary: "4-page website (Home, Services, About, Contact)",
          status: "Confirmed",
          quote: "4 page site: Home, Services, About, Contact",
          quote_verified: true,
          reason: "Explicitly listed.",
        },
        {
          id: "pages-2",
          category: "pages",
          summary: "Landing page",
          status: "Confirmed",
          quote: "Landing page",
          quote_verified: true,
          reason: "Explicitly listed.",
        },
      ],
      decision_checklist: {
        pages: "Confirmed",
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
    };

    const brief = buildInitialEditableBrief(analysis);
    expect(brief.deliverable).toBe(
      "4-page website (Home, Services, About, Contact)"
    );
  });
});
