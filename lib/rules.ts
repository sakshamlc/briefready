import {
  CATEGORY_KEYWORDS,
  DELIVERABLE_PATTERN,
  QUESTION_TEMPLATES,
  scanVagueTerms,
} from "./fallback";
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
  ItemStatus,
  QuestionPriority,
  Tension,
  VagueTerm,
} from "./schema";
import {
  getContainingSentence,
  normalizeWithIndexMap,
  verifyQuote,
} from "./verify";

export const HEDGE_WORD_PATTERN = /\b(?:maybe|might|probably)\b/i;
export const EXTENDED_HEDGE_WORD_PATTERN =
  /\b(?:maybe|might|probably|perhaps|possibly|not\s+sure|around|approximately)\b/i;

const PRIORITY_ORDER: Record<QuestionPriority, number> = {
  High: 0,
  Medium: 1,
  Low: 2,
};

function mapItemCategoryToChecklistKey(
  category: ItemCategory
): ChecklistKey | null {
  switch (category) {
    case "pages":
    case "features":
    case "content":
    case "deadline":
    case "budget":
    case "hosting":
    case "definition_of_done":
      return category;
    case "responsibility":
      return "responsibilities";
    case "date":
      return "deadline";
    default:
      return null;
  }
}

export function sentenceContainsHedgeWord(
  sentence: string,
  pattern: RegExp = HEDGE_WORD_PATTERN
): string | null {
  const { normalized } = normalizeWithIndexMap(sentence);
  const match = pattern.exec(normalized);
  return match ? match[0] : null;
}

export function applyItemRules(
  sourceText: string,
  rawItems: AnalysisItem[]
): AnalysisItem[] {
  return rawItems.map((item) => {
    if (item.status === "Missing") {
      return {
        ...item,
        quote: "",
        quote_verified: false,
      };
    }

    const verification = verifyQuote(sourceText, item.quote);
    if (!verification.verified) {
      return {
        ...item,
        status: "Needs manual check",
        quote: "",
        quote_verified: false,
        reason: `${item.reason} (Quote not found verbatim in request; needs manual check.)`,
      };
    }

    let finalStatus: ItemStatus = item.status;
    let finalReason = item.reason;

    if (finalStatus === "Confirmed") {
      const sentence = getContainingSentence(
        sourceText,
        verification.start,
        verification.end
      );
      const hedgeWord = sentenceContainsHedgeWord(sentence);
      if (hedgeWord) {
        finalStatus = "Unclear";
        finalReason = `${item.reason} (Containing sentence uses hedge word "${hedgeWord}", so status cannot be Confirmed.)`;
      }
    }

    return {
      ...item,
      status: finalStatus,
      quote: verification.matchedText,
      quote_verified: true,
      reason: finalReason,
    };
  });
}

export function buildDecisionChecklist(
  sourceText: string,
  verifiedItems: AnalysisItem[]
): DecisionChecklist {
  const checklist = {} as DecisionChecklist;

  for (const key of CHECKLIST_KEYS) {
    const matchingVerified = verifiedItems.filter(
      (item) =>
        item.quote_verified &&
        mapItemCategoryToChecklistKey(item.category) === key &&
        (item.status === "Confirmed" || item.status === "Unclear")
    );

    if (matchingVerified.length > 0) {
      const hasUnclear = matchingVerified.some(
        (item) => item.status === "Unclear"
      );
      checklist[key] = hasUnclear ? "Unclear" : "Confirmed";
      continue;
    }

    const hasKeywordHit = CATEGORY_KEYWORDS[key].some((pattern) =>
      pattern.test(sourceText)
    );
    checklist[key] = hasKeywordHit ? "Unclear" : "Missing";
  }

  return checklist;
}

export function mergeVagueTerms(
  sourceText: string,
  aiVagueTerms: VagueTerm[]
): VagueTerm[] {
  const deterministic = scanVagueTerms(sourceText);
  const merged: VagueTerm[] = [...deterministic];
  const seen = new Set(deterministic.map((v) => v.term.toLowerCase()));

  for (const candidate of aiVagueTerms) {
    const key = candidate.term.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    const verified = verifyQuote(sourceText, candidate.quote || candidate.term);
    if (!verified.verified) continue;
    seen.add(key);
    merged.push({
      term: candidate.term.trim(),
      quote: verified.matchedText,
      why_vague: candidate.why_vague,
    });
  }

  return merged;
}

export function filterVerifiedTensions(
  sourceText: string,
  tensions: Tension[]
): Tension[] {
  const kept: Tension[] = [];
  const seenPairs = new Set<string>();

  const tryAdd = (candidate: Tension) => {
    const matchA = verifyQuote(sourceText, candidate.quote_a);
    const matchB = verifyQuote(sourceText, candidate.quote_b);
    if (!matchA.verified || !matchB.verified) {
      return;
    }
    if (matchA.start === matchB.start && matchA.end === matchB.end) {
      return;
    }

    const pairKey = [
      matchA.matchedText.toLowerCase(),
      matchB.matchedText.toLowerCase(),
    ]
      .sort()
      .join("|||");
    if (seenPairs.has(pairKey)) {
      return;
    }

    seenPairs.add(pairKey);
    kept.push({
      severity: "possible_tension",
      quote_a: matchA.matchedText,
      quote_b: matchB.matchedText,
      explanation: candidate.explanation,
    });
  };

  for (const tension of tensions) {
    tryAdd(tension);
  }

  // Supplement with deterministic tension checks when not already covered by AI quotes.
  for (const heuristic of detectPossibleTensions(sourceText)) {
    const normA = heuristic.quote_a.toLowerCase();
    const normB = heuristic.quote_b.toLowerCase();
    const alreadyCovered = kept.some((existing) => {
      const exA = existing.quote_a.toLowerCase();
      const exB = existing.quote_b.toLowerCase();
      return (
        ((exA.includes(normA) || normA.includes(exA)) &&
          (exB.includes(normB) || normB.includes(exB))) ||
        ((exA.includes(normB) || normB.includes(exA)) &&
          (exB.includes(normA) || normA.includes(exB)))
      );
    });
    if (!alreadyCovered) {
      tryAdd(heuristic);
    }
  }

  return kept;
}

const GERUND_TO_INFINITIVE: Record<string, string> = {
  showing: "to show",
  ordering: "to order",
  adding: "to add",
  having: "to have",
  including: "to include",
  building: "to build",
  creating: "to create",
  displaying: "to display",
  letting: "to let",
};

function lowercaseLeadingWord(text: string): string {
  if (!text) return text;
  if (/^[A-Z]{2,}\b/.test(text)) return text;
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function normalizeQuestionSubject(subject: string): string {
  const words = subject.trim().split(/\s+/);
  const first = words[0]?.toLowerCase() ?? "";
  if (first in GERUND_TO_INFINITIVE) {
    return [GERUND_TO_INFINITIVE[first], ...words.slice(1)].join(" ");
  }
  return subject.trim();
}

function normalizeQuestionCategory(
  category: ClientQuestion["category"]
): ClientQuestion["category"] {
  if (category === "responsibility") return "responsibilities";
  if (category === "date") return "deadline";
  return category;
}

function isChecklistKey(
  category: ClientQuestion["category"]
): category is ChecklistKey {
  return (CHECKLIST_KEYS as readonly string[]).includes(category);
}

export function normalizeClientPerspective(question: string): string {
  return question.replace(/\bOur\b/g, "Your").replace(/\bour\b/g, "your");
}

export function sanitizeAssumptiveQuestion(
  question: string,
  hasUnclearScope: boolean
): string {
  const trimmed = question.trim();
  if (!hasUnclearScope) return normalizeClientPerspective(trimmed);

  const match =
    /^(?:besides|apart\s+from|aside\s+from|in\s+addition\s+to|other\s+than)\s+([^,?]+?)(?:\s*,|\s+and)\s*(.+)$/i.exec(
      trimmed
    );
  if (!match) {
    return normalizeClientPerspective(trimmed);
  }

  const subject = normalizeQuestionSubject(match[1] ?? "");
  const rest = lowercaseLeadingWord((match[2] ?? "").trim());
  if (!subject) return normalizeClientPerspective(trimmed);
  if (!rest) return normalizeClientPerspective(`Do you want ${subject}?`);

  const withPunctuation = /[?!.]$/.test(rest) ? rest : `${rest}?`;
  return normalizeClientPerspective(
    `Do you want ${subject}, and ${withPunctuation}`
  );
}

function questionAddressesTension(
  question: ClientQuestion,
  tension: Tension
): boolean {
  const qLower = question.question.toLowerCase();
  const combined = `${tension.quote_a} ${tension.quote_b}`.toLowerCase();

  if (/\b(?:order|orders|ordering)\b/.test(combined)) {
    return (
      /\benquiry|inquiry\b/i.test(qLower) && /\bpayment/i.test(qLower)
    );
  }

  if (
    /\b(?:keep\s+it\s+(?:very\s+)?simple|simple|basic|minimal)\b/.test(
      combined
    ) &&
    /\b(?:chat|bookings?|payments?|members?\s+area|e-?commerce|checkout)\b/.test(
      combined
    )
  ) {
    return /\b(?:essential|version\s*1|v1|prioritise|prioritize)\b/i.test(
      qLower
    );
  }

  if (
    /\b(?:launch|week|tomorrow|asap|quickly|deadline)\b/.test(combined) &&
    /\b(?:content|photos|month|later)\b/.test(combined)
  ) {
    return /\b(?:placeholder|move|delay)\b/i.test(qLower) && /\bcontent\b/i.test(qLower);
  }

  const quoteWords = combined
    .split(/\W+/)
    .filter((w) => w.length >= 4);
  const matchedWords = quoteWords.filter((word) => qLower.includes(word));
  return matchedWords.length >= 2;
}

function compareQuestions(
  a: ClientQuestion,
  b: ClientQuestion,
  keepDeliverableFirst: boolean
): number {
  if (keepDeliverableFirst) {
    if (a.category === "deliverable" && b.category !== "deliverable") return -1;
    if (b.category === "deliverable" && a.category !== "deliverable") return 1;
  }
  const priorityDiff = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
  if (priorityDiff !== 0) return priorityDiff;

  // At equal priority, rank hosting above vague team-split (responsibilities) questions.
  if (a.category === "hosting" && b.category === "responsibilities") return -1;
  if (a.category === "responsibilities" && b.category === "hosting") return 1;

  return 0;
}

export function prioritizeAndCapQuestions(
  questions: ClientQuestion[],
  checklist?: DecisionChecklist,
  items: AnalysisItem[] = [],
  sourceText = "",
  tensions: Tension[] = []
): ClientQuestion[] {
  const hasUnclearScope =
    items.some((item) => item.status === "Unclear") ||
    (checklist
      ? CHECKLIST_KEYS.some((key) => checklist[key] === "Unclear")
      : false);

  const normalized = questions.map((q) => {
    const category = normalizeQuestionCategory(q.category);
    const shouldPromoteToMedium =
      q.priority === "Low" &&
      (category === "budget" ||
        (category === "deadline" && checklist?.deadline === "Missing") ||
        (category === "pages" && checklist?.pages === "Missing"));
    const priority: QuestionPriority = shouldPromoteToMedium
      ? "Medium"
      : q.priority;
    return {
      priority,
      category,
      question: sanitizeAssumptiveQuestion(q.question, hasUnclearScope),
    };
  });

  const sortedCandidates = [...normalized].sort(
    (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
  );

  const seenCategories = new Set<string>();
  const deduped: ClientQuestion[] = [];

  for (const q of sortedCandidates) {
    if (isChecklistKey(q.category)) {
      if (checklist && checklist[q.category] === "Confirmed") {
        continue;
      }
      if (seenCategories.has(q.category)) {
        continue;
      }
      seenCategories.add(q.category);
      deduped.push(q);
    } else {
      if (seenCategories.has(q.category)) {
        continue;
      }
      seenCategories.add(q.category);
      deduped.push(q);
    }
  }

  const hasDeliverableIdentified =
    sourceText.length > 0
      ? DELIVERABLE_PATTERN.test(sourceText)
      : items.some(
          (item) =>
            (item.category === "deliverable" &&
              (item.status === "Confirmed" || item.status === "Unclear")) ||
            (item.category === "pages" && item.status === "Confirmed")
        );

  if (!hasDeliverableIdentified && checklist && !seenCategories.has("deliverable")) {
    deduped.unshift({
      priority: "High",
      category: "deliverable",
      question: "What exactly do you want built?",
    });
    seenCategories.add("deliverable");
  }

  if (tensions.length > 0) {
    const resolvedIndices = new Set<number>();
    for (const tension of tensions) {
      const rawResolved = buildTensionResolutionQuestion(tension);
      const resolvedQ: ClientQuestion = {
        ...rawResolved,
        question: normalizeClientPerspective(rawResolved.question),
      };

      const alreadyIdx = deduped.findIndex(
        (existing) =>
          existing.priority === "High" &&
          questionAddressesTension(existing, tension)
      );
      if (alreadyIdx !== -1) {
        resolvedIndices.add(alreadyIdx);
        continue;
      }

      const existingIdx = deduped.findIndex(
        (existing, idx) =>
          existing.category === resolvedQ.category && !resolvedIndices.has(idx)
      );
      if (existingIdx !== -1) {
        deduped[existingIdx] = resolvedQ;
        resolvedIndices.add(existingIdx);
      } else {
        deduped.unshift(resolvedQ);
        // Shift indices after unshift
        const shifted = new Set<number>([0]);
        for (const i of resolvedIndices) shifted.add(i + 1);
        resolvedIndices.clear();
        for (const i of shifted) resolvedIndices.add(i);
        seenCategories.add(resolvedQ.category);
      }
    }
  }

  if (checklist) {
    const openTemplateQuestions: ClientQuestion[] = CHECKLIST_KEYS.filter(
      (key) =>
        (checklist[key] === "Missing" || checklist[key] === "Unclear") &&
        !seenCategories.has(key)
    )
      .map((key) => ({
        priority: QUESTION_TEMPLATES[key].priority,
        category: key,
        question: QUESTION_TEMPLATES[key].question,
      }))
      .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);

    for (const templateQ of openTemplateQuestions) {
      if (
        deduped.length < 7 ||
        (templateQ.category === "definition_of_done" &&
          checklist.definition_of_done === "Missing")
      ) {
        deduped.push(templateQ);
        seenCategories.add(templateQ.category);
      }
    }
  }

  const keepDeliverableFirst = !hasDeliverableIdentified;

  // Ensure definition_of_done is not dropped by the 7-question cap when Missing.
  if (
    checklist?.definition_of_done === "Missing" &&
    deduped.length > 7
  ) {
    const sortedBeforeCap = [...deduped].sort((a, b) =>
      compareQuestions(a, b, keepDeliverableFirst)
    );
    const dodIndex = sortedBeforeCap.findIndex(
      (q) => q.category === "definition_of_done"
    );
    if (dodIndex >= 7) {
      const [dodQuestion] = sortedBeforeCap.splice(dodIndex, 1);
      if (dodQuestion) {
        sortedBeforeCap.splice(6, 1, dodQuestion);
      }
    }
    return sortedBeforeCap
      .slice(0, 7)
      .sort((a, b) => compareQuestions(a, b, keepDeliverableFirst));
  }

  return [...deduped]
    .sort((a, b) => compareQuestions(a, b, keepDeliverableFirst))
    .slice(0, 7);
}

/**
 * Applies all deterministic rules in order:
 * 1. Validate with Zod
 * 2. Handle non-requests cleanly
 * 3. Verify item quotes (unfound -> strip quote + Needs manual check)
 * 4. Apply sentence-level hedge rule (maybe/might/probably -> Unclear; failed quotes stay Needs manual check)
 * 5. Compute 8-point decision checklist from verified items + keyword hits
 * 6. Merge deterministic vague-word scan with verified AI vague terms
 * 7. Keep tensions only when both quotes verify
 * 8. Sort questions High-first and cap at 7
 */
export function applyDeterministicRules(
  sourceText: string,
  rawAnalysis: unknown
): Analysis {
  const parsed = AnalysisSchema.parse(rawAnalysis);

  if (!parsed.is_valid_request) {
    return AnalysisSchema.parse({
      is_valid_request: false,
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
    });
  }

  const items = applyItemRules(sourceText, parsed.items);
  const decision_checklist = buildDecisionChecklist(sourceText, items);
  const vague_terms = mergeVagueTerms(sourceText, parsed.vague_terms);
  const tensions = filterVerifiedTensions(sourceText, parsed.tensions);
  const client_questions = prioritizeAndCapQuestions(
    parsed.client_questions,
    decision_checklist,
    items,
    sourceText,
    tensions
  );

  return AnalysisSchema.parse({
    is_valid_request: true,
    items,
    decision_checklist,
    vague_terms,
    tensions,
    client_questions,
  });
}
