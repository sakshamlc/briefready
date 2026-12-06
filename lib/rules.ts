import { CATEGORY_KEYWORDS, scanVagueTerms } from "./fallback";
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

export function sentenceContainsHedgeWord(sentence: string): string | null {
  const { normalized } = normalizeWithIndexMap(sentence);
  const match = HEDGE_WORD_PATTERN.exec(normalized);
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
  for (const tension of tensions) {
    const matchA = verifyQuote(sourceText, tension.quote_a);
    const matchB = verifyQuote(sourceText, tension.quote_b);
    if (!matchA.verified || !matchB.verified) {
      continue;
    }
    kept.push({
      ...tension,
      quote_a: matchA.matchedText,
      quote_b: matchB.matchedText,
    });
  }
  return kept;
}

export function prioritizeAndCapQuestions(
  questions: ClientQuestion[]
): ClientQuestion[] {
  return [...questions]
    .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority])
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
  const client_questions = prioritizeAndCapQuestions(parsed.client_questions);

  return AnalysisSchema.parse({
    is_valid_request: true,
    items,
    decision_checklist,
    vague_terms,
    tensions,
    client_questions,
  });
}
