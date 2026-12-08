import { describe, expect, it } from "vitest";
import {
  EMPTY_DRAFT_STATE,
  restoreDraftFromStorage,
  serializeDraftForStorage,
  shouldShowNonRequestMessage,
} from "@/lib/draft";
import { buildInitialEditableBrief } from "@/lib/export";
import { runFallbackAnalysis } from "@/lib/fallback";

describe("Step 1: empty-state and draft restoration guards", () => {
  it("fresh load with no saved analysis starts empty and never shows non-request error", () => {
    const restored = restoreDraftFromStorage(null);
    expect(restored).toEqual(EMPTY_DRAFT_STATE);
    expect(
      shouldShowNonRequestMessage({
        loading: false,
        analysis: restored.analysis,
        inputText: restored.inputText,
        analysedText: restored.analysedText,
      })
    ).toBe(false);
  });

  it("Clear all removes draft storage and refreshing yields empty state", () => {
    const serialized = serializeDraftForStorage(EMPTY_DRAFT_STATE);
    expect(serialized).toBeNull();

    const afterRefresh = restoreDraftFromStorage(serialized);
    expect(afterRefresh).toEqual(EMPTY_DRAFT_STATE);
    expect(
      shouldShowNonRequestMessage({
        loading: false,
        analysis: afterRefresh.analysis,
        inputText: afterRefresh.inputText,
        analysedText: afterRefresh.analysedText,
      })
    ).toBe(false);
  });

  it("ignores stale saved non-request analysis when saved input text is empty or mismatched", () => {
    const nonRequestAnalysis = runFallbackAnalysis(
      "Happy birthday! Hope you are doing well."
    );
    expect(nonRequestAnalysis.is_valid_request).toBe(false);

    const staleEmpty = JSON.stringify({
      inputText: "",
      analysedText: "Happy birthday! Hope you are doing well.",
      analysis: nonRequestAnalysis,
      source: "fallback",
      fallbackReason: null,
      editableBrief: null,
      editableQuestions: [],
    });

    const restoredEmpty = restoreDraftFromStorage(staleEmpty);
    expect(restoredEmpty.analysis).toBeNull();
    expect(
      shouldShowNonRequestMessage({
        loading: false,
        analysis: restoredEmpty.analysis,
        inputText: restoredEmpty.inputText,
        analysedText: restoredEmpty.analysedText,
      })
    ).toBe(false);

    const staleMismatch = JSON.stringify({
      inputText: "Need a new bakery site",
      analysedText: "Happy birthday! Hope you are doing well.",
      analysis: nonRequestAnalysis,
      source: "fallback",
      fallbackReason: null,
      editableBrief: null,
      editableQuestions: [],
    });

    const restoredMismatch = restoreDraftFromStorage(staleMismatch);
    expect(restoredMismatch.inputText).toBe("Need a new bakery site");
    expect(restoredMismatch.analysis).toBeNull();
    expect(
      shouldShowNonRequestMessage({
        loading: false,
        analysis: restoredMismatch.analysis,
        inputText: restoredMismatch.inputText,
        analysedText: restoredMismatch.analysedText,
      })
    ).toBe(false);
  });

  it("shows non-request message only when a non-empty request was analysed with is_valid_request false", () => {
    const nonRequestText = "Happy birthday! Hope you are doing well.";
    const nonRequestAnalysis = runFallbackAnalysis(nonRequestText);

    const saved = serializeDraftForStorage({
      inputText: nonRequestText,
      analysedText: nonRequestText,
      analysis: nonRequestAnalysis,
      source: "fallback",
      fallbackReason: "Test",
      editableBrief: buildInitialEditableBrief(nonRequestAnalysis),
      editableQuestions: [],
    });

    const restored = restoreDraftFromStorage(saved);
    expect(restored.analysis?.is_valid_request).toBe(false);
    expect(
      shouldShowNonRequestMessage({
        loading: false,
        analysis: restored.analysis,
        inputText: restored.inputText,
        analysedText: restored.analysedText,
      })
    ).toBe(true);
  });

  it("restores valid request analysis only when inputText matches analysedText", () => {
    const validText = "Build a 4 page site: Home, Services, About, Contact.";
    const validAnalysis = runFallbackAnalysis(validText);
    const brief = buildInitialEditableBrief(validAnalysis);

    const saved = serializeDraftForStorage({
      inputText: validText,
      analysedText: validText,
      analysis: validAnalysis,
      source: "fallback",
      fallbackReason: null,
      editableBrief: brief,
      editableQuestions: validAnalysis.client_questions,
    });

    const restored = restoreDraftFromStorage(saved);
    expect(restored.analysis?.is_valid_request).toBe(true);
    expect(restored.editableBrief).toEqual(brief);
    expect(
      shouldShowNonRequestMessage({
        loading: false,
        analysis: restored.analysis,
        inputText: restored.inputText,
        analysedText: restored.analysedText,
      })
    ).toBe(false);
  });
});
