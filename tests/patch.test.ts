import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyApprovedPatches, processPatchProposals } from "@/lib/patch";
import {
  AnalysisItem,
  ClientQuestion,
  DecisionChecklist,
  EditableBrief,
  OPEN_FIELD_VALUE,
} from "@/lib/schema";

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

import { POST } from "@/app/api/patch/route";
import { GEMINI_TIMEOUT_MS } from "@/lib/gemini";

function makeBrief(overrides: Partial<EditableBrief> = {}): EditableBrief {
  return {
    deliverable: "Bakery website",
    pages: OPEN_FIELD_VALUE,
    features: OPEN_FIELD_VALUE,
    content: OPEN_FIELD_VALUE,
    responsibilities: OPEN_FIELD_VALUE,
    deadline: OPEN_FIELD_VALUE,
    budget: OPEN_FIELD_VALUE,
    hosting: OPEN_FIELD_VALUE,
    definition_of_done: OPEN_FIELD_VALUE,
    notes: "",
    ...overrides,
  };
}

function makeChecklist(
  overrides: Partial<DecisionChecklist> = {}
): DecisionChecklist {
  return {
    pages: "Missing",
    features: "Unclear",
    content: "Missing",
    responsibilities: "Missing",
    deadline: "Unclear",
    budget: "Missing",
    hosting: "Missing",
    definition_of_done: "Missing",
    ...overrides,
  };
}

describe("reply patcher verification, conflict detection, approval & undo", () => {
  it("verifies quotes against reply (normalizing spaces/curly quotes) and drops unverified proposals", () => {
    const replyText =
      "We want \u201CHome, Menu, Contact\u201D pages.   Budget is Rs 30,000.";
    const result = processPatchProposals({
      replyText,
      currentBrief: makeBrief(),
      checklist: makeChecklist(),
      rawProposals: [
        {
          field: "pages",
          new_value: "Home, Menu, Contact",
          supporting_quote_from_reply: '"home, menu, contact" pages',
        },
        {
          field: "budget",
          new_value: "Rs 30,000",
          supporting_quote_from_reply: "Budget is Rs 30,000",
        },
        {
          field: "hosting",
          new_value: "Vercel",
          supporting_quote_from_reply: "We already have a Vercel account",
        },
      ],
    });

    expect(result.dropped_unverified_count).toBe(1);
    expect(result.proposals).toHaveLength(2);
    expect(result.proposals[0]!.field).toBe("pages");
    expect(result.proposals[0]!.old_value).toBe(OPEN_FIELD_VALUE);
    expect(result.proposals[0]!.new_value).toBe("Home, Menu, Contact");
    expect(result.proposals[1]!.field).toBe("budget");
  });

  it("applies only approved changes and supports clean undo back to snapshot", () => {
    const brief = makeBrief();
    const checklist = makeChecklist();
    const { proposals } = processPatchProposals({
      replyText: "Budget is Rs 30,000 and hosting on Vercel.",
      currentBrief: brief,
      checklist,
      rawProposals: [
        {
          field: "budget",
          new_value: "Rs 30,000",
          supporting_quote_from_reply: "Budget is Rs 30,000",
        },
        {
          field: "hosting",
          new_value: "Vercel",
          supporting_quote_from_reply: "hosting on Vercel",
        },
      ],
    });

    // Cancel / none approved -> brief unchanged
    const noApproval = applyApprovedPatches({
      currentBrief: brief,
      checklist,
      proposals,
      approvedIds: [],
    });
    expect(noApproval.appliedCount).toBe(0);
    expect(noApproval.nextBrief).toEqual(brief);
    expect(noApproval.nextChecklist).toEqual(checklist);

    // Approve only budget
    const budgetOnly = applyApprovedPatches({
      currentBrief: brief,
      checklist,
      proposals,
      approvedIds: [proposals[0]!.id],
    });
    expect(budgetOnly.appliedCount).toBe(1);
    expect(budgetOnly.nextBrief.budget).toBe("Rs 30,000");
    expect(budgetOnly.nextBrief.hosting).toBe(OPEN_FIELD_VALUE);
    expect(budgetOnly.nextChecklist.budget).toBe("Confirmed");
    expect(budgetOnly.nextChecklist.hosting).toBe("Missing");

    // Undo restores exact snapshot
    expect(budgetOnly.snapshot.brief).toEqual(brief);
    expect(budgetOnly.snapshot.checklist).toEqual(checklist);
  });

  it("flags conflicts with already-Confirmed fields and refuses to apply them", () => {
    const brief = makeBrief({ pages: "4 pages (Home, About, Menu, Contact)" });
    const checklist = makeChecklist({ pages: "Confirmed" });

    const { proposals } = processPatchProposals({
      replyText: "Actually make it 6 pages with a blog and FAQ.",
      currentBrief: brief,
      checklist,
      rawProposals: [
        {
          field: "pages",
          new_value: "6 pages with a blog and FAQ",
          supporting_quote_from_reply: "6 pages with a blog and FAQ",
        },
      ],
    });

    expect(proposals).toHaveLength(1);
    expect(proposals[0]!.conflict).toBe(true);
    expect(proposals[0]!.conflict_reason).toMatch(/Confirmed/i);

    // Even if passed in approvedIds, conflicted proposals are never applied
    const applied = applyApprovedPatches({
      currentBrief: brief,
      checklist,
      proposals,
      approvedIds: [proposals[0]!.id],
    });
    expect(applied.appliedCount).toBe(0);
    expect(applied.nextBrief.pages).toBe("4 pages (Home, About, Menu, Contact)");
  });

  it("adds approved reply items labelled 'client_reply', removes answered questions for patched fields, and restores everything on undo", () => {
    const initialItems: AnalysisItem[] = [
      {
        id: "orig-1",
        category: "deliverable",
        summary: "Bakery website",
        status: "Confirmed",
        quote: "website for our bakery",
        quote_verified: true,
        reason: "From original request.",
      },
    ];
    const initialQuestions: ClientQuestion[] = [
      {
        priority: "High",
        category: "budget",
        question: "What is your target budget?",
      },
      {
        priority: "Medium",
        category: "hosting",
        question: "Where should it be hosted?",
      },
      {
        priority: "Low",
        category: "responsibility",
        question: "Who handles updates?",
      },
    ];

    const brief = makeBrief();
    const checklist = makeChecklist();

    const { proposals } = processPatchProposals({
      replyText:
        "Budget is Rs 30,000. Our team will update content weekly. Hosting on Vercel.",
      currentBrief: brief,
      checklist,
      rawProposals: [
        {
          field: "budget",
          new_value: "Rs 30,000",
          supporting_quote_from_reply: "Budget is Rs 30,000",
        },
        {
          field: "responsibilities",
          new_value: "Client team handles weekly content updates",
          supporting_quote_from_reply: "Our team will update content weekly",
        },
        {
          field: "hosting",
          new_value: "Vercel",
          supporting_quote_from_reply: "Hosting on Vercel",
        },
      ],
    });

    // Approve budget and responsibilities, leave hosting unapproved
    const approvedIds = [proposals[0]!.id, proposals[1]!.id];
    const applied = applyApprovedPatches({
      currentBrief: brief,
      checklist,
      items: initialItems,
      questions: initialQuestions,
      proposals,
      approvedIds,
    });

    expect(applied.appliedCount).toBe(2);
    expect(applied.nextItems).toHaveLength(3);

    const replyItems = applied.nextItems.filter(
      (item) => item.source === "client_reply"
    );
    expect(replyItems).toHaveLength(2);
    expect(replyItems[0]!.status).toBe("Confirmed");
    expect(replyItems[0]!.summary).toBe("Rs 30,000");
    expect(replyItems[0]!.quote).toBe("Budget is Rs 30,000");
    expect(replyItems[0]!.quote_verified).toBe(true);
    expect(replyItems[1]!.category).toBe("responsibility");
    expect(replyItems[1]!.quote).toBe("Our team will update content weekly");

    // Questions for budget & responsibility are removed; hosting remains
    expect(applied.nextQuestions).toHaveLength(1);
    expect(applied.nextQuestions[0]!.category).toBe("hosting");

    // Undo snapshot restores original brief, checklist, items, and questions
    expect(applied.snapshot.brief).toEqual(brief);
    expect(applied.snapshot.checklist).toEqual(checklist);
    expect(applied.snapshot.items).toEqual(initialItems);
    expect(applied.snapshot.questions).toEqual(initialQuestions);
  });

  it("marks hedged replies (maybe, might, probably, perhaps, possibly, not sure, around, approximately) as Unclear while keeping the hedge visible, and marks clear replies as Confirmed", () => {
    const brief = makeBrief();
    const checklist = makeChecklist();

    const { proposals } = processPatchProposals({
      replyText:
        "Maybe we will have around 6 pages, not sure yet. Hosting on Vercel is final.",
      currentBrief: brief,
      checklist,
      rawProposals: [
        {
          field: "pages",
          new_value: "6 pages",
          supporting_quote_from_reply: "around 6 pages",
        },
        {
          field: "hosting",
          new_value: "Vercel",
          supporting_quote_from_reply: "Hosting on Vercel is final",
        },
      ],
    });

    expect(proposals).toHaveLength(2);
    const pagesProposal = proposals.find((p) => p.field === "pages")!;
    const hostingProposal = proposals.find((p) => p.field === "hosting")!;

    expect(pagesProposal.hedged).toBe(true);
    expect(pagesProposal.new_value.toLowerCase()).toMatch(
      /\b(?:maybe|around|not sure)\b/
    );

    expect(hostingProposal.hedged).toBe(false);

    const applied = applyApprovedPatches({
      currentBrief: brief,
      checklist,
      items: [],
      questions: [],
      proposals,
      approvedIds: [pagesProposal.id, hostingProposal.id],
    });

    expect(applied.nextBrief.pages).toBe(pagesProposal.new_value);
    expect(applied.nextChecklist.pages).toBe("Unclear");
    expect(applied.nextChecklist.hosting).toBe("Confirmed");

    const pagesItem = applied.nextItems.find((i) => i.category === "pages")!;
    const hostingItem = applied.nextItems.find((i) => i.category === "hosting")!;
    expect(pagesItem.status).toBe("Unclear");
    expect(hostingItem.status).toBe("Confirmed");

    // Undo restores checklist back to Missing
    expect(applied.snapshot.checklist.pages).toBe("Missing");
    expect(applied.snapshot.checklist.hosting).toBe("Missing");

    // Additional hedge markers (perhaps, possibly, approximately)
    const extraHedged = processPatchProposals({
      replyText:
        "Perhaps 3 weeks timeline. Budget is approximately Rs 40,000. Possibly Netlify.",
      currentBrief: makeBrief(),
      checklist: makeChecklist(),
      rawProposals: [
        {
          field: "deadline",
          new_value: "3 weeks",
          supporting_quote_from_reply: "3 weeks timeline",
        },
        {
          field: "budget",
          new_value: "approximately Rs 40,000",
          supporting_quote_from_reply: "approximately Rs 40,000",
        },
        {
          field: "hosting",
          new_value: "Netlify",
          supporting_quote_from_reply: "Possibly Netlify",
        },
      ],
    });
    expect(extraHedged.proposals.every((p) => p.hedged)).toBe(true);
  });
});

describe("POST /api/patch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("GEMINI_API_KEY", "test-fake-key");
    vi.stubEnv("GEMINI_MODEL", "gemini-3.5-flash-lite");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  function makePatchReq(body: unknown): Request {
    return new Request("http://localhost:3000/api/patch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("returns 400 on invalid payload or too-short reply", async () => {
    const res = await POST(
      makePatchReq({
        replyText: "ok",
        currentBrief: makeBrief(),
        checklist: makeChecklist(),
      })
    );
    expect(res.status).toBe(400);
  });

  it("verifies AI proposals against the reply and drops fake quotes", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: JSON.stringify({
        proposals: [
          {
            field: "budget",
            new_value: "Rs 30,000",
            supporting_quote_from_reply: "Budget is Rs 30,000",
          },
          {
            field: "deadline",
            new_value: "15 February",
            supporting_quote_from_reply: "Launch on 15 February",
          },
        ],
      }),
    });

    const res = await POST(
      makePatchReq({
        replyText: "Budget is Rs 30,000. We will share photos soon.",
        currentBrief: makeBrief(),
        checklist: makeChecklist(),
      })
    );
    expect(res.status).toBe(200);
    const payload = await res.json();
    expect(payload.dropped_unverified_count).toBe(1);
    expect(payload.proposals).toHaveLength(1);
    expect(payload.proposals[0].field).toBe("budget");
  });

  it("handles missing API key, 429, 503, malformed JSON, and timeout cleanly without crashing", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const noKeyRes = await POST(
      makePatchReq({
        replyText: "Budget is Rs 30,000.",
        currentBrief: makeBrief(),
        checklist: makeChecklist(),
      })
    );
    expect(noKeyRes.status).toBe(503);
    expect((await noKeyRes.json()).error).toMatch(/not changed/i);

    vi.stubEnv("GEMINI_API_KEY", "test-fake-key");

    mockGenerateContent.mockRejectedValueOnce(
      Object.assign(new Error("429 Too Many Requests"), { status: 429 })
    );
    const rateRes = await POST(
      makePatchReq({
        replyText: "Budget is Rs 30,000.",
        currentBrief: makeBrief(),
        checklist: makeChecklist(),
      })
    );
    expect(rateRes.status).toBe(429);
    expect((await rateRes.json()).error).toMatch(/not changed/i);

    mockGenerateContent.mockResolvedValueOnce({ text: "{bad-json" });
    const badJsonRes = await POST(
      makePatchReq({
        replyText: "Budget is Rs 30,000.",
        currentBrief: makeBrief(),
        checklist: makeChecklist(),
      })
    );
    expect(badJsonRes.status).toBe(503);
    expect((await badJsonRes.json()).error).toMatch(/not changed/i);

    vi.useFakeTimers();
    mockGenerateContent.mockImplementationOnce(() => new Promise(() => {}));
    const pendingTimeout = POST(
      makePatchReq({
        replyText: "Budget is Rs 30,000.",
        currentBrief: makeBrief(),
        checklist: makeChecklist(),
      })
    );
    await vi.advanceTimersByTimeAsync(GEMINI_TIMEOUT_MS);
    const timeoutRes = await pendingTimeout;
    expect(timeoutRes.status).toBe(503);
    expect((await timeoutRes.json()).error).toMatch(/12 seconds|timed out/i);
  });
});
