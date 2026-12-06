import type { AnalysisItem, VagueTerm } from "./schema";

export interface NormalizedTextMap {
  normalized: string;
  /** Maps each index in `normalized` to its original character index in `source`. */
  indexMap: number[];
}

export interface QuoteVerificationMatch {
  verified: true;
  start: number;
  end: number;
  matchedText: string;
}

export interface QuoteVerificationFailure {
  verified: false;
}

export type QuoteVerificationResult =
  | QuoteVerificationMatch
  | QuoteVerificationFailure;

export interface HighlightSpan {
  start: number;
  end: number;
  text: string;
  kind: "plain" | "quote" | "vague";
  status?: AnalysisItem["status"];
}

function normalizeChar(ch: string): string {
  switch (ch) {
    case "\u2018":
    case "\u2019":
    case "\u201A":
    case "\u201B":
      return "'";
    case "\u201C":
    case "\u201D":
    case "\u201E":
    case "\u201F":
      return '"';
    default:
      return ch.toLowerCase();
  }
}

/**
 * Normalizes text by lowercasing, straightening curly quotes/apostrophes,
 * collapsing repeated whitespace/newlines to single spaces, and trimming ends,
 * while recording an exact index map back into `source`.
 */
export function normalizeWithIndexMap(source: string): NormalizedTextMap {
  const chars: string[] = [];
  const indexMap: number[] = [];
  let pendingSpaceIndex: number | null = null;
  let seenNonWhitespace = false;

  for (let i = 0; i < source.length; i++) {
    const ch = source[i]!;
    if (/\s/.test(ch)) {
      if (seenNonWhitespace && pendingSpaceIndex === null) {
        pendingSpaceIndex = i;
      }
      continue;
    }

    if (pendingSpaceIndex !== null) {
      chars.push(" ");
      indexMap.push(pendingSpaceIndex);
      pendingSpaceIndex = null;
    }

    seenNonWhitespace = true;
    const mapped = normalizeChar(ch);
    for (let j = 0; j < mapped.length; j++) {
      chars.push(mapped[j]!);
      indexMap.push(i);
    }
  }

  return {
    normalized: chars.join(""),
    indexMap,
  };
}

export function verifyQuote(
  source: string,
  quote: string
): QuoteVerificationResult {
  const { normalized: normQuote } = normalizeWithIndexMap(quote);
  if (!normQuote) {
    return { verified: false };
  }

  const { normalized: normSource, indexMap } = normalizeWithIndexMap(source);
  const normStart = normSource.indexOf(normQuote);
  if (normStart === -1) {
    return { verified: false };
  }

  const normEnd = normStart + normQuote.length;
  const origStart = indexMap[normStart];
  const origLast = indexMap[normEnd - 1];
  if (origStart === undefined || origLast === undefined) {
    return { verified: false };
  }

  const origEnd = origLast + 1;
  return {
    verified: true,
    start: origStart,
    end: origEnd,
    matchedText: source.slice(origStart, origEnd),
  };
}

interface SentenceSpan {
  start: number;
  end: number;
  text: string;
}

export function splitIntoSentenceSpans(source: string): SentenceSpan[] {
  const spans: SentenceSpan[] = [];
  let sentenceStart = 0;

  for (let i = 0; i < source.length; i++) {
    const ch = source[i]!;
    const next = source[i + 1];
    const isLineBreak = ch === "\n";
    const isTerminalPunct =
      ch === "!" ||
      ch === "?" ||
      (ch === "." && (next === undefined || /\s/.test(next)));

    if (isLineBreak || isTerminalPunct) {
      const end = i + 1;
      if (end > sentenceStart) {
        spans.push({
          start: sentenceStart,
          end,
          text: source.slice(sentenceStart, end),
        });
      }
      sentenceStart = end;
    }
  }

  if (sentenceStart < source.length) {
    spans.push({
      start: sentenceStart,
      end: source.length,
      text: source.slice(sentenceStart),
    });
  }

  return spans;
}

/**
 * Returns the full sentence(s) in `source` overlapping `[start, end)`.
 */
export function getContainingSentence(
  source: string,
  start: number,
  end: number
): string {
  const sentences = splitIntoSentenceSpans(source);
  const overlapping = sentences.filter(
    (sentence) => sentence.end > start && sentence.start < end
  );
  if (overlapping.length === 0) {
    return source.slice(start, end);
  }
  return overlapping.map((s) => s.text).join(" ");
}

/**
 * Builds non-overlapping, lossless spans covering `0..source.length` for safe React rendering.
 */
export function buildHighlightSpans(
  source: string,
  items: AnalysisItem[],
  vagueTerms: VagueTerm[]
): HighlightSpan[] {
  if (!source) return [];

  interface RawRange {
    start: number;
    end: number;
    kind: "quote" | "vague";
    status?: AnalysisItem["status"];
  }

  const ranges: RawRange[] = [];

  for (const item of items) {
    if (!item.quote_verified || !item.quote) continue;
    const match = verifyQuote(source, item.quote);
    if (match.verified) {
      ranges.push({
        start: match.start,
        end: match.end,
        kind: "quote",
        status: item.status,
      });
    }
  }

  for (const vague of vagueTerms) {
    const target = vague.quote || vague.term;
    if (!target) continue;
    const match = verifyQuote(source, target);
    if (match.verified) {
      ranges.push({
        start: match.start,
        end: match.end,
        kind: "vague",
      });
    }
  }

  if (ranges.length === 0) {
    return [{ start: 0, end: source.length, text: source, kind: "plain" }];
  }

  const boundaries = new Set<number>([0, source.length]);
  for (const r of ranges) {
    boundaries.add(r.start);
    boundaries.add(r.end);
  }

  const sortedPoints = Array.from(boundaries).sort((a, b) => a - b);
  const spans: HighlightSpan[] = [];

  for (let i = 0; i < sortedPoints.length - 1; i++) {
    const start = sortedPoints[i]!;
    const end = sortedPoints[i + 1]!;
    if (start >= end) continue;

    const coveringVague = ranges.find(
      (r) => r.kind === "vague" && r.start <= start && r.end >= end
    );
    const coveringQuote = ranges.find(
      (r) => r.kind === "quote" && r.start <= start && r.end >= end
    );

    const active = coveringVague ?? coveringQuote;
    const kind: HighlightSpan["kind"] = active ? active.kind : "plain";
    const status = active?.kind === "quote" ? active.status : undefined;

    const prev = spans[spans.length - 1];
    if (prev && prev.kind === kind && prev.status === status) {
      prev.end = end;
      prev.text = source.slice(prev.start, end);
    } else {
      spans.push({
        start,
        end,
        text: source.slice(start, end),
        kind,
        status,
      });
    }
  }

  return spans;
}
