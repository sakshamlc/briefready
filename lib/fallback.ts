import {
  buildTensionResolutionQuestion,
  detectPossibleTensions,
} from "./tensions";
import {
  Analysis,
  AnalysisItem,
  AnalysisSchema,
  CHECKLIST_KEYS,
  ChecklistKey,
  ClientQuestion,
  DecisionChecklist,
  ItemCategory,
  QuestionPriority,
  VagueTerm,
} from "./schema";

export interface VagueRule {
  pattern: RegExp;
  why: string;
}

export const VAGUE_WORD_RULES: VagueRule[] = [
  {
    pattern: /\bmodern\b/gi,
    why: "Subjective style term with no visual reference or example sites.",
  },
  {
    pattern: /\bsimple\b/gi,
    why: "Subjective complexity term; could mean static pages or minimal UX.",
  },
  {
    pattern: /\bnice\b/gi,
    why: "Subjective quality term that does not define visual or functional expectations.",
  },
  {
    pattern: /\bquickly\b/gi,
    why: "Relative speed wording without a calendar date or milestone.",
  },
  {
    pattern: /\basap\b/gi,
    why: "Urgent phrasing without a concrete target launch date.",
  },
  {
    pattern: /\bsoon\b/gi,
    why: "No specific delivery date or timeframe is given.",
  },
  {
    pattern: /\btight\b/gi,
    why: "Budget or timeline constraint without an actual figure or date.",
  },
  {
    pattern: /\bsomething\b/gi,
    why: "Unbounded placeholder phrasing rather than a concrete deliverable or feature.",
  },
  {
    pattern: /\bfast\b/gi,
    why: "Unclear whether this refers to turnaround time or page performance.",
  },
  {
    pattern: /\bbasic\b/gi,
    why: "Unclear which specific features are included or excluded.",
  },
  {
    pattern: /\bclean\b/gi,
    why: "Subjective design preference without layout examples.",
  },
  {
    pattern: /\bprofessional\b/gi,
    why: "Subjective aesthetic term with no brand or reference examples.",
  },
];

export const CATEGORY_KEYWORDS: Record<ChecklistKey, RegExp[]> = {
  pages: [
    /\b\d+\s*[- ]?\s*pages?\b/i,
    /\b(landing\s+page|contact\s+page|home\s+page|about\s+page|services\s+page)\b/i,
    /\b(home|services|about|contact|gallery|blog)\b/i,
  ],
  features: [
    /\b(menu|order(?:\s+cakes)?|signup\s+form|enquiry|inquiry|form|chat|bookings?|online\s+payments?|payments?|members?\s+area|login|cart|checkout|social\s+posts?|gallery|blog)\b/i,
  ],
  content: [
    /\b(text|photos?|images?|copy|content|videos?|branding|assets?)\b/i,
  ],
  responsibilities: [
    /\b(we\s+will\s+(?:provide|send|supply|handle)|client\s+will|you\s+will|our\s+team|responsibilit(?:y|ies))\b/i,
  ],
  deadline: [
    /\b(asap|quickly|soon|deadline|launch(?:\s+next\s+(?:week|month))?|next\s+week|next\s+month|before\s+the\s+festival)\b/i,
    /\b\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i,
    /\b(?:by|before)\s+(?:next\s+\w+|this\s+\w+|end\s+of\s+\w+|tomorrow|today|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|the\s+festival|\d{1,2}(?:[/-]\d{1,2}(?:[/-]\d{2,4})?)?)\b/i,
  ],
  budget: [
    /\b(budget(?:\s+is\s+\w+)?|rs\.?\s*\d[\d,]*|inr\s*\d[\d,]*|\$\s*\d[\d,]*|pricing|cost)\b/i,
  ],
  hosting: [
    /\b(hosting(?:\s+on\s+\w+)?|vercel|netlify|aws|cloudflare|domain|server|cpanel)\b/i,
  ],
  definition_of_done: [
    /\b(done\s+when\b[^.!?\n]*|finished\s+when\b[^.!?\n]*|definition\s+of\s+done|acceptance\s+criteria|sign[- ]?off)\b/i,
  ],
};

export const DELIVERABLE_PATTERN =
  /\b(?:website|web\s*site|site|web\s*app|mobile\s*app|app|application|landing\s+page|page|pages|blog|logo|social\s+posts?|portal|dashboard|platform|store|shop|e-?commerce|software|system)\b/i;

const REQUEST_INTENT_PATTERN =
  /\b(need|needs|want|build|make|create|develop|design|redesign|website|site|app|landing\s+page|logo|hosting|budget|deadline|launch|delivery|deliver|content|enquiry|payments?|signup|gallery|blog|menu|order|chat|bookings?|members?\s+area)\b/i;

const CHECKLIST_TO_ITEM_CATEGORY: Record<ChecklistKey, ItemCategory> = {
  pages: "pages",
  features: "features",
  content: "content",
  responsibilities: "responsibility",
  deadline: "deadline",
  budget: "budget",
  hosting: "hosting",
  definition_of_done: "definition_of_done",
};

export const QUESTION_TEMPLATES: Record<
  ChecklistKey,
  { priority: QuestionPriority; question: string }
> = {
  features: {
    priority: "High",
    question:
      "Which exact features are required for v1, and which ones should be excluded?",
  },
  pages: {
    priority: "High",
    question:
      "Which exact pages, screens, or deliverables are needed, and how many total?",
  },
  deadline: {
    priority: "High",
    question:
      "What is the exact target launch date or milestone, and are there any interim review dates?",
  },
  budget: {
    priority: "High",
    question:
      "What is your target budget range for this project?",
  },
  definition_of_done: {
    priority: "High",
    question:
      "What specific test or outcome must be working for you to consider the project finished?",
  },
  content: {
    priority: "Medium",
    question:
      "Who will supply the final text, images, or other content assets, and when will they be ready?",
  },
  responsibilities: {
    priority: "Low",
    question:
      "Which tasks will your team handle versus what you expect us to handle?",
  },
  hosting: {
    priority: "Medium",
    question:
      "Where should the project be hosted, and who owns the domain and hosting account?",
  },
};

const PRIORITY_RANK: Record<QuestionPriority, number> = {
  High: 0,
  Medium: 1,
  Low: 2,
};

function findFirstMatch(text: string, patterns: RegExp[]): string | null {
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match && match[0]) {
      return match[0];
    }
  }
  return null;
}

export function scanVagueTerms(text: string): VagueTerm[] {
  const found: VagueTerm[] = [];
  const seenTerms = new Set<string>();

  for (const rule of VAGUE_WORD_RULES) {
    const regex = new RegExp(rule.pattern.source, rule.pattern.flags);
    let match = regex.exec(text);
    while (match !== null) {
      const exactQuote = match[0];
      const normalizedKey = exactQuote.toLowerCase();
      if (!seenTerms.has(normalizedKey)) {
        seenTerms.add(normalizedKey);
        found.push({
          term: exactQuote,
          quote: exactQuote,
          why_vague: rule.why,
        });
      }
      match = regex.exec(text);
    }
  }

  return found;
}

export function runFallbackAnalysis(rawText: string): Analysis {
  const text = rawText.trim();
  const emptyChecklist: DecisionChecklist = {
    pages: "Missing",
    features: "Missing",
    content: "Missing",
    responsibilities: "Missing",
    deadline: "Missing",
    budget: "Missing",
    hosting: "Missing",
    definition_of_done: "Missing",
  };

  if (!REQUEST_INTENT_PATTERN.test(text)) {
    return AnalysisSchema.parse({
      is_valid_request: false,
      items: [],
      decision_checklist: emptyChecklist,
      vague_terms: [],
      tensions: [],
      client_questions: [],
    });
  }

  const items: AnalysisItem[] = [];
  const checklist: DecisionChecklist = { ...emptyChecklist };

  const deliverableQuote = findFirstMatch(text, [
    /\b(?:website|site|web\s+app|mobile\s+app|app|landing\s+page|logo|social\s+posts?|portal|dashboard|platform|store|shop)\b/i,
  ]);
  if (deliverableQuote) {
    items.push({
      id: "fallback-deliverable",
      category: "deliverable",
      summary: `Requested deliverable (${deliverableQuote}) — confirm exact scope`,
      status: "Unclear",
      quote: deliverableQuote,
      quote_verified: true,
      reason:
        "Rule-based fallback detected a deliverable keyword; human confirmation is required.",
    });
  }

  for (const key of CHECKLIST_KEYS) {
    const matchedQuote = findFirstMatch(text, CATEGORY_KEYWORDS[key]);
    if (matchedQuote) {
      checklist[key] = "Unclear";
      items.push({
        id: `fallback-${key}`,
        category: CHECKLIST_TO_ITEM_CATEGORY[key],
        summary: `Mentioned "${matchedQuote}" — details need confirmation`,
        status: "Unclear",
        quote: matchedQuote,
        quote_verified: true,
        reason:
          "Rule-based fallback cannot confirm intent or negations automatically.",
      });
    } else {
      checklist[key] = "Missing";
    }
  }

  const vagueTerms = scanVagueTerms(text);

  const tensions = detectPossibleTensions(text);
  const openQuestions: ClientQuestion[] = [];

  if (!DELIVERABLE_PATTERN.test(text)) {
    openQuestions.push({
      priority: "High",
      category: "deliverable",
      question: "What exactly do you want built?",
    });
  }

  const tensionQuestionsByCategory = new Map<string, ClientQuestion>();
  for (const tension of tensions) {
    const tq = buildTensionResolutionQuestion(tension);
    if (!tensionQuestionsByCategory.has(tq.category)) {
      tensionQuestionsByCategory.set(tq.category, tq);
    }
  }

  for (const key of CHECKLIST_KEYS) {
    if (checklist[key] !== "Confirmed") {
      openQuestions.push(
        tensionQuestionsByCategory.get(key) ?? {
          priority: QUESTION_TEMPLATES[key].priority,
          category: key,
          question: QUESTION_TEMPLATES[key].question,
        }
      );
    }
  }

  if (vagueTerms.length > 0 && openQuestions.length < 7) {
    openQuestions.push({
      priority: "Medium",
      category: "constraint",
      question: `Can you share 1-2 reference examples or clarify what "${vagueTerms
        .slice(0, 3)
        .map((v) => v.term)
        .join('", "')}" means for you?`,
    });
  }

  const sortedQuestions = [...openQuestions]
    .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority])
    .slice(0, 7);

  return AnalysisSchema.parse({
    is_valid_request: true,
    items,
    decision_checklist: checklist,
    vague_terms: vagueTerms,
    tensions,
    client_questions: sortedQuestions,
  });
}
