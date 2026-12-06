import { describe, expect, it } from "vitest";
import { ANALYSIS_SYSTEM_INSTRUCTION } from "@/lib/prompt";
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

  it("caps each Missing/Unclear checklist category to at most 1 question and fills open decisions up to 7", () => {
    const source =
      "Hi, we need a modern website for our bakery quickly. Keep it simple, maybe show our menu and let people order cakes. Need it ASAP before the festival.";
    const raw = makeBaseAnalysis({
      items: [
        {
          id: "item-1",
          category: "deliverable",
          summary: "Bakery website",
          status: "Confirmed",
          quote: "website for our bakery",
          quote_verified: true,
          reason: "Stated.",
        },
        {
          id: "item-2",
          category: "features",
          summary: "Show menu",
          status: "Confirmed",
          quote: "maybe show our menu",
          quote_verified: true,
          reason: "Hedged.",
        },
      ],
      client_questions: [
        {
          priority: "High",
          category: "features",
          question: "Do you want to show your menu?",
        },
        {
          priority: "High",
          category: "features",
          question: "Should cake orders support online payment or enquiry?",
        },
        {
          priority: "Medium",
          category: "features",
          question: "Do you need user accounts?",
        },
        {
          priority: "High",
          category: "deadline",
          question: "Which festival and what exact launch date?",
        },
        {
          priority: "Low",
          category: "deadline",
          question: "Is there a soft launch date?",
        },
      ],
    });

    const result = applyDeterministicRules(source, raw);

    expect(result.client_questions).toHaveLength(7);

    const categoryCounts = new Map<string, number>();
    for (const q of result.client_questions) {
      categoryCounts.set(q.category, (categoryCounts.get(q.category) ?? 0) + 1);
    }
    for (const count of categoryCounts.values()) {
      expect(count).toBe(1);
    }

    expect(categoryCounts.has("definition_of_done")).toBe(true);
    expect(categoryCounts.has("budget")).toBe(true);
    expect(categoryCounts.has("pages")).toBe(true);
  });

  it("always includes definition_of_done when Missing and ranks budget at least Medium", () => {
    const source = "Need a website for my gym. Something nice, soon.";
    const raw = makeBaseAnalysis({
      client_questions: [
        { priority: "Low", category: "budget", question: "What is your budget?" },
        { priority: "High", category: "pages", question: "Which pages?" },
        { priority: "High", category: "features", question: "Which features?" },
        { priority: "High", category: "deadline", question: "Exact date?" },
        { priority: "Medium", category: "content", question: "Who sends copy?" },
        {
          priority: "Low",
          category: "hosting",
          question: "Where to host?",
        },
        {
          priority: "High",
          category: "deliverable",
          question: "Web or mobile app?",
        },
      ],
    });

    const result = applyDeterministicRules(source, raw);

    expect(result.client_questions).toHaveLength(7);
    expect(
      result.client_questions.some((q) => q.category === "definition_of_done")
    ).toBe(true);

    const budgetQuestion = result.client_questions.find(
      (q) => q.category === "budget"
    );
    expect(budgetQuestion).toBeDefined();
    expect(budgetQuestion!.priority).toBe("Medium");

    const rank = { High: 0, Medium: 1, Low: 2 };
    for (let i = 1; i < result.client_questions.length; i++) {
      expect(
        rank[result.client_questions[i]!.priority]
      ).toBeGreaterThanOrEqual(
        rank[result.client_questions[i - 1]!.priority]
      );
    }
  });

  it("rewrites assumptive 'Besides X, ...' questions on hedged items to 'Do you want X...'", () => {
    const source =
      "Need a bakery website. Keep it simple, maybe show our menu.";
    const raw = makeBaseAnalysis({
      items: [
        {
          id: "item-menu",
          category: "features",
          summary: "Show menu",
          status: "Confirmed",
          quote: "maybe show our menu",
          quote_verified: true,
          reason: "Hedged.",
        },
      ],
      client_questions: [
        {
          priority: "High",
          category: "pages",
          question: "Besides showing our menu, what other pages do you need?",
        },
      ],
    });

    const result = applyDeterministicRules(source, raw);
    const pagesQuestion = result.client_questions.find(
      (q) => q.category === "pages"
    )!;

    expect(pagesQuestion.question).not.toMatch(/^Besides\b/i);
    expect(pagesQuestion.question).toMatch(/^Do you want to show your menu/i);
    expect(pagesQuestion.question).not.toMatch(/\bour menu\b/i);
  });

  it("prepends 'What exactly do you want built?' (High) when no deliverable is identified and ranks missing deadline/pages at least Medium", () => {
    const source = "No online payments. Customers should only send an enquiry.";
    const raw = makeBaseAnalysis({
      items: [
        {
          id: "item-no-pay",
          category: "constraint",
          summary: "No online payments",
          status: "Confirmed",
          quote: "No online payments",
          quote_verified: true,
          reason: "Explicitly excluded.",
        },
        {
          id: "item-only-enquiry",
          category: "features",
          summary: "Customers only send an enquiry",
          status: "Confirmed",
          quote: "Customers should only send an enquiry",
          quote_verified: true,
          reason: "Explicitly restricted.",
        },
      ],
      client_questions: [
        {
          priority: "Low",
          category: "deadline",
          question: "When do you need this live?",
        },
        {
          priority: "Low",
          category: "pages",
          question: "Which Pages or screens are needed?",
        },
      ],
    });

    const result = applyDeterministicRules(source, raw);

    expect(result.client_questions[0]).toEqual({
      priority: "High",
      category: "deliverable",
      question: "What exactly do you want built?",
    });

    const deadlineQ = result.client_questions.find(
      (q) => q.category === "deadline"
    );
    const pagesQ = result.client_questions.find((q) => q.category === "pages");
    expect(deadlineQ?.priority).toBe("Medium");
    expect(pagesQ?.priority).toBe("Medium");

    // Restrictive item summaries remain intact
    expect(result.items[0]!.summary).toBe("No online payments");
    expect(result.items[1]!.summary).toBe("Customers only send an enquiry");
  });

  it("prompts AI to use neutral wording and preserve restrictive words like only, no, and not", () => {
    expect(ANALYSIS_SYSTEM_INSTRUCTION).toContain('"only"');
    expect(ANALYSIS_SYSTEM_INSTRUCTION).toContain('"no"');
    expect(ANALYSIS_SYSTEM_INSTRUCTION).toContain('"not"');
    expect(ANALYSIS_SYSTEM_INSTRUCTION).toContain('"Pages"');
    expect(ANALYSIS_SYSTEM_INSTRUCTION).toContain('"Content"');
    expect(ANALYSIS_SYSTEM_INSTRUCTION).toContain(
      "What exactly do you want built?"
    );
  });

  it("covers Missing checklist categories without unrelated sample examples and ranks hosting above team-split", () => {
    const source = "We do not need a blog. Just a gallery and a contact page.";
    const raw = makeBaseAnalysis({
      items: [
        {
          id: "item-pages",
          category: "pages",
          summary: "Gallery and contact page",
          status: "Confirmed",
          quote: "gallery and a contact page",
          quote_verified: true,
          reason: "Explicitly listed.",
        },
        {
          id: "item-no-blog",
          category: "features",
          summary: "Do not include a blog",
          status: "Confirmed",
          quote: "We do not need a blog",
          quote_verified: true,
          reason: "Explicitly excluded.",
        },
      ],
      client_questions: [
        {
          priority: "Medium",
          category: "responsibilities",
          question: "Which tasks will your team handle versus ours?",
        },
        {
          priority: "Medium",
          category: "hosting",
          question: "Where should the site be hosted?",
        },
      ],
    });

    const result = applyDeterministicRules(source, raw);

    // Pages & features are Confirmed; the 6 Missing categories should all receive a question (<= 7).
    const categories = result.client_questions.map((q) => q.category);
    expect(categories).toContain("deadline");
    expect(categories).toContain("budget");
    expect(categories).toContain("definition_of_done");
    expect(categories).toContain("content");
    expect(categories).toContain("hosting");
    expect(categories).toContain("responsibilities");

    // Hosting ranks above vague team-split (responsibilities)
    expect(categories.indexOf("hosting")).toBeLessThan(
      categories.indexOf("responsibilities")
    );

    // No unrelated example phrases from earlier samples
    for (const q of result.client_questions) {
      expect(q.question.toLowerCase()).not.toContain("enquiry form");
      expect(q.question.toLowerCase()).not.toContain("online payments");
      expect(q.question.toLowerCase()).not.toContain("cake");
      expect(q.question.toLowerCase()).not.toContain("menu");
    }
  });

  it("includes a High-priority tension-resolving question and uses client perspective ('your', not 'our') within 7 questions", () => {
    const source =
      "Hi, we need a bakery website. Keep it simple, maybe show our menu and let people order cakes.";
    const raw = makeBaseAnalysis({
      items: [
        {
          id: "i1",
          category: "deliverable",
          summary: "Bakery website",
          status: "Confirmed",
          quote: "bakery website",
          quote_verified: true,
          reason: "Stated.",
        },
        {
          id: "i2",
          category: "features",
          summary: "Show menu",
          status: "Unclear",
          quote: "maybe show our menu",
          quote_verified: true,
          reason: "Hedged.",
        },
      ],
      tensions: [
        {
          severity: "possible_tension",
          quote_a: "Keep it simple",
          quote_b: "let people order cakes",
          explanation: "Simple build vs ordering complexity.",
        },
      ],
      client_questions: [
        {
          priority: "Medium",
          category: "pages",
          question: "Should our menu be its own page?",
        },
      ],
    });

    const result = applyDeterministicRules(source, raw);

    expect(result.client_questions.length).toBeLessThanOrEqual(7);

    const tensionQuestion = result.client_questions.find(
      (q) =>
        q.priority === "High" &&
        /enquiry form|online payments/i.test(q.question)
    );
    expect(tensionQuestion).toBeDefined();

    const pagesQuestion = result.client_questions.find(
      (q) => q.category === "pages"
    );
    expect(pagesQuestion?.question).toContain("your menu");
    expect(pagesQuestion?.question).not.toMatch(/\bour menu\b/i);
  });

  it("asks 'What exactly do you want built?' when no deliverable type is stated and adds High-priority resolving questions for every tension within cap 7", () => {
    const source =
      "Keep it very simple but add chat, bookings, payments and a members area. Needs to launch next week, but we will send the content next month.";
    const raw = makeBaseAnalysis({
      items: [
        {
          id: "i1",
          category: "deliverable",
          summary: "Web application",
          status: "Unclear",
          quote: "Keep it very simple",
          quote_verified: true,
          reason: "AI guessed product type even though none was stated.",
        },
      ],
      client_questions: [
        {
          priority: "Medium",
          category: "features",
          question: "Which features do you need?",
        },
      ],
    });

    const result = applyDeterministicRules(source, raw);

    expect(result.tensions.length).toBeGreaterThanOrEqual(2);
    expect(result.client_questions.length).toBeLessThanOrEqual(7);

    // No deliverable type stated -> asks "What exactly do you want built?" first
    expect(result.client_questions[0]).toEqual({
      priority: "High",
      category: "deliverable",
      question: "What exactly do you want built?",
    });

    // Both tensions receive High-priority resolving questions (client perspective)
    expect(
      result.client_questions.some(
        (q) =>
          q.priority === "High" &&
          /essential for version 1/i.test(q.question) &&
          !/ordering/i.test(q.question)
      )
    ).toBe(true);

    expect(
      result.client_questions.some(
        (q) =>
          q.priority === "High" &&
          /your content arrives later/i.test(q.question) &&
          /placeholder content/i.test(q.question)
      )
    ).toBe(true);
  });

  it("guides the prompt to accept launch/deadline/delivery/content messages as valid requests while rejecting greetings", () => {
    expect(ANALYSIS_SYSTEM_INSTRUCTION).toMatch(/launch/i);
    expect(ANALYSIS_SYSTEM_INSTRUCTION).toMatch(/deadline/i);
    expect(ANALYSIS_SYSTEM_INSTRUCTION).toMatch(/delivery/i);
    expect(ANALYSIS_SYSTEM_INSTRUCTION).toMatch(/content/i);
    expect(ANALYSIS_SYSTEM_INSTRUCTION).toMatch(/Happy birthday/i);

    const sample9 =
      "Needs to launch next week, but we will send the content next month.";
    const sample9Result = applyDeterministicRules(
      sample9,
      makeBaseAnalysis({ is_valid_request: true })
    );
    expect(sample9Result.is_valid_request).toBe(true);
    expect(sample9Result.tensions.length).toBeGreaterThanOrEqual(1);
    expect(sample9Result.client_questions[0]?.question).toBe(
      "What exactly do you want built?"
    );

    const greetingResult = applyDeterministicRules(
      "Happy birthday! Hope you are doing well.",
      makeBaseAnalysis({ is_valid_request: false })
    );
    expect(greetingResult.is_valid_request).toBe(false);
    expect(greetingResult.tensions).toHaveLength(0);
    expect(greetingResult.client_questions).toHaveLength(0);
  });
});
