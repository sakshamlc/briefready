import { describe, expect, it } from "vitest";
import type { AnalysisItem, VagueTerm } from "@/lib/schema";
import {
  buildHighlightSpans,
  getContainingSentence,
  normalizeWithIndexMap,
  verifyQuote,
} from "@/lib/verify";

describe("normalizeWithIndexMap & verifyQuote", () => {
  it("verifies quotes despite curly quotes, extra spaces, newlines, and different casing", () => {
    const source =
      "  Hi,   we need \u201Ca MODERN\n   website\u201D for  our \u2018bakery\u2019!  ";
    const quote = 'We need "a modern website" for our \'bakery\'!';

    const result = verifyQuote(source, quote);
    expect(result.verified).toBe(true);
    if (result.verified) {
      expect(source.slice(result.start, result.end)).toBe(result.matchedText);
      expect(result.matchedText).toBe(
        "we need \u201Ca MODERN\n   website\u201D for  our \u2018bakery\u2019!"
      );
    }
  });

  it("keeps indexMap length aligned with normalized text", () => {
    const source = "  Hello\t\tworld\n\nnext   line  ";
    const { normalized, indexMap } = normalizeWithIndexMap(source);

    expect(normalized).toBe("hello world next line");
    expect(indexMap.length).toBe(normalized.length);
  });

  it("rejects empty, whitespace-only, or fabricated quotes", () => {
    const source = "Need a 4 page website by 20 January.";
    expect(verifyQuote(source, "").verified).toBe(false);
    expect(verifyQuote(source, "   \n\t ").verified).toBe(false);
    expect(verifyQuote(source, "online payment gateway").verified).toBe(false);
  });
});

describe("getContainingSentence", () => {
  it("extracts the exact sentence containing a verified quote without splitting decimals", () => {
    const source =
      "Version 2.5 launch is ready. Keep it simple, maybe show our menu and let people order cakes. Budget is Rs 25,000.";
    const match = verifyQuote(source, "let people order cakes");
    expect(match.verified).toBe(true);
    if (match.verified) {
      const sentence = getContainingSentence(source, match.start, match.end);
      expect(sentence).toContain("maybe show our menu");
      expect(sentence).toContain("let people order cakes");
      expect(sentence).not.toContain("Budget is Rs 25,000");
    }
  });
});

describe("buildHighlightSpans", () => {
  it("reconstructs the exact original text losslessly with non-overlapping quote and vague spans", () => {
    const source =
      "Hi, we need a modern website for our bakery quickly. Keep it simple, maybe show our menu.";
    const items: AnalysisItem[] = [
      {
        id: "item-1",
        category: "deliverable",
        summary: "Bakery website",
        status: "Confirmed",
        quote: "website for our bakery",
        quote_verified: true,
        reason: "Explicitly stated.",
      },
      {
        id: "item-2",
        category: "features",
        summary: "Show menu",
        status: "Unclear",
        quote: "maybe show our menu",
        quote_verified: true,
        reason: "Hedged with maybe.",
      },
    ];
    const vagueTerms: VagueTerm[] = [
      {
        term: "modern",
        quote: "modern",
        why_vague: "Subjective.",
      },
      {
        term: "simple",
        quote: "simple",
        why_vague: "Subjective.",
      },
    ];

    const spans = buildHighlightSpans(source, items, vagueTerms);
    expect(spans.map((s) => s.text).join("")).toBe(source);
    expect(
      spans.some((s) => s.kind === "quote" && s.text === "website for our bakery")
    ).toBe(true);
    expect(
      spans.some((s) => s.kind === "vague" && s.text === "modern")
    ).toBe(true);
  });
});
