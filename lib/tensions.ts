import type { ClientQuestion, Tension } from "./schema";
import { verifyQuote } from "./verify";

interface TensionPairRule {
  sideAPattern: RegExp;
  sideBPattern: RegExp;
  negationPrefixPattern?: RegExp;
  explanation: string;
}

const TENSION_PAIR_RULES: TensionPairRule[] = [
  {
    sideAPattern:
      /\bkeep\s+it\s+(?:very\s+)?simple\b|\b(?:simple|basic|minimal)\s+(?:site|website|app|build)\b/i,
    sideBPattern:
      /\b(?:let\s+people\s+order(?:\s+cakes)?|chat,\s*bookings,\s*payments\s+and\s+a\s+members\s+area|online\s+payments?|payments?|bookings?|members?\s+area|live\s+chat|e-?commerce|checkout)\b/i,
    negationPrefixPattern: /\b(?:no|not|without|don't|do\s+not)\s+(?:need\s+)?(?:online\s+)?$/i,
    explanation:
      "Keeping the build simple may conflict with interactive features unless handled with a lightweight option (such as an enquiry form or external link).",
  },
  {
    sideAPattern:
      /\b(?:needs?\s+to\s+launch\s+next\s+week|launch\s+(?:this|next)\s+week|launch\s+tomorrow|asap|need\s+it\s+quickly)\b/i,
    sideBPattern:
      /\b(?:send\s+(?:the\s+)?content\s+next\s+month|content\s+(?:later|next\s+month)|photos\s+next\s+month)\b/i,
    explanation:
      "The target launch timing may conflict with later content delivery unless launch uses placeholder content or the launch date moves.",
  },
  {
    sideAPattern:
      /\b(?:budget\s+is\s+tight|tight\s+budget|low\s+budget|small\s+budget)\b/i,
    sideBPattern:
      /\b(?:online\s+payments?|payments?|bookings?|members?\s+area|live\s+chat|e-?commerce|mobile\s+app|custom\s+app)\b/i,
    negationPrefixPattern: /\b(?:no|not|without|don't|do\s+not)\s+(?:need\s+)?(?:online\s+)?$/i,
    explanation:
      "A tight budget may not cover custom interactive features unless scope is phased or simplified for v1.",
  },
];

function findVerifiedMatch(
  sourceText: string,
  pattern: RegExp,
  negationPrefixPattern?: RegExp
): string | null {
  const flags = pattern.flags.includes("g")
    ? pattern.flags
    : `${pattern.flags}g`;
  const globalRegex = new RegExp(pattern.source, flags);
  let match = globalRegex.exec(sourceText);

  while (match !== null) {
    const matchedText = match[0];
    const start = match.index;
    const prefix = sourceText.slice(Math.max(0, start - 32), start);

    if (!negationPrefixPattern || !negationPrefixPattern.test(prefix)) {
      const verified = verifyQuote(sourceText, matchedText);
      if (verified.verified) {
        return verified.matchedText;
      }
    }
    match = globalRegex.exec(sourceText);
  }

  return null;
}

/**
 * Deterministically detects common scope/timeline/budget tensions using pairs of
 * verbatim-verified quotes from `sourceText`, always labelled `possible_tension`.
 */
export function detectPossibleTensions(sourceText: string): Tension[] {
  const detected: Tension[] = [];

  for (const rule of TENSION_PAIR_RULES) {
    const quoteA = findVerifiedMatch(sourceText, rule.sideAPattern);
    if (!quoteA) continue;

    const quoteB = findVerifiedMatch(
      sourceText,
      rule.sideBPattern,
      rule.negationPrefixPattern
    );
    if (!quoteB) continue;

    if (quoteA.toLowerCase() === quoteB.toLowerCase()) continue;

    detected.push({
      severity: "possible_tension",
      quote_a: quoteA,
      quote_b: quoteB,
      explanation: rule.explanation,
    });
  }

  return detected;
}

export function buildTensionResolutionQuestion(
  tension: Tension
): ClientQuestion {
  const combined = `${tension.quote_a} ${tension.quote_b}`.toLowerCase();

  if (/\b(?:order|orders|ordering)\b/.test(combined)) {
    return {
      priority: "High",
      category: "features",
      question:
        "To balance keeping things simple with ordering, do you only need an enquiry form or full online payments?",
    };
  }

  if (
    /\b(?:keep\s+it\s+(?:very\s+)?simple|simple|basic|minimal)\b/.test(
      combined
    ) &&
    /\b(?:chat|bookings?|payments?|members?\s+area|e-?commerce|checkout|features?)\b/.test(
      combined
    )
  ) {
    return {
      priority: "High",
      category: "features",
      question:
        "Since you want to keep things simple, which of these features are essential for version 1?",
    };
  }

  if (
    /\b(?:launch|week|tomorrow|asap|quickly|deadline)\b/.test(combined) &&
    /\b(?:content|photos|month|later)\b/.test(combined)
  ) {
    return {
      priority: "High",
      category: "deadline",
      question:
        "If your content arrives later, should we move the launch date or launch with placeholder content first?",
    };
  }

  if (/\bbudget\b/.test(combined)) {
    return {
      priority: "High",
      category: "budget",
      question:
        "Given your budget constraint, which features are essential for version 1 and which can wait?",
    };
  }

  return {
    priority: "High",
    category: "features",
    question: `How would you like to resolve "${tension.quote_a}" alongside "${tension.quote_b}" for version 1?`,
  };
}
