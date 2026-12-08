import {
  Analysis,
  AnalysisSchema,
  ClientQuestion,
  EditableBrief,
  EditableBriefSchema,
  ClientQuestionSchema,
} from "./schema";
import { z } from "zod";

export const DRAFT_STORAGE_KEY = "briefready:draft:v1";

export interface SavedDraft {
  inputText: string;
  analysedText: string;
  analysis: Analysis | null;
  source: "ai" | "fallback" | null;
  fallbackReason: string | null;
  editableBrief: EditableBrief | null;
  editableQuestions: ClientQuestion[];
}

export const EMPTY_DRAFT_STATE: SavedDraft = {
  inputText: "",
  analysedText: "",
  analysis: null,
  source: null,
  fallbackReason: null,
  editableBrief: null,
  editableQuestions: [],
};

/**
 * Restores a draft from localStorage. Analysis results are only restored when
 * the saved request text is non-empty and matches the saved analysedText.
 */
export function restoreDraftFromStorage(raw: string | null): SavedDraft {
  if (!raw) {
    return { ...EMPTY_DRAFT_STATE };
  }

  try {
    const parsed = JSON.parse(raw) as Partial<SavedDraft>;
    const inputText =
      typeof parsed.inputText === "string" ? parsed.inputText : "";
    const trimmedInput = inputText.trim();
    const trimmedAnalysed =
      typeof parsed.analysedText === "string"
        ? parsed.analysedText.trim()
        : "";

    if (!trimmedInput || !trimmedAnalysed || trimmedInput !== trimmedAnalysed) {
      return {
        ...EMPTY_DRAFT_STATE,
        inputText,
      };
    }

    const parsedAnalysis = AnalysisSchema.safeParse(parsed.analysis);
    if (!parsedAnalysis.success) {
      return {
        ...EMPTY_DRAFT_STATE,
        inputText,
      };
    }

    const parsedBrief = EditableBriefSchema.safeParse(parsed.editableBrief);
    const parsedQuestions = z
      .array(ClientQuestionSchema)
      .safeParse(parsed.editableQuestions);

    return {
      inputText,
      analysedText: trimmedAnalysed,
      analysis: parsedAnalysis.data,
      source:
        parsed.source === "ai" || parsed.source === "fallback"
          ? parsed.source
          : null,
      fallbackReason:
        typeof parsed.fallbackReason === "string"
          ? parsed.fallbackReason
          : null,
      editableBrief: parsedBrief.success ? parsedBrief.data : null,
      editableQuestions: parsedQuestions.success ? parsedQuestions.data : [],
    };
  } catch {
    return { ...EMPTY_DRAFT_STATE };
  }
}

/**
 * Returns serialized JSON for localStorage, or null when the workspace is empty
 * so Clear all / empty state removes the key instead of storing blank drafts.
 */
export function serializeDraftForStorage(draft: SavedDraft): string | null {
  if (
    draft.inputText.trim().length === 0 &&
    draft.analysedText.trim().length === 0 &&
    draft.analysis === null
  ) {
    return null;
  }
  return JSON.stringify(draft);
}

/**
 * Guards the "not a project request" banner so it never renders on empty or
 * unanalysed inputs.
 */
export function shouldShowNonRequestMessage(params: {
  loading: boolean;
  analysis: Analysis | null;
  inputText: string;
  analysedText: string;
}): boolean {
  if (params.loading || !params.analysis) {
    return false;
  }
  if (params.analysis.is_valid_request) {
    return false;
  }
  return (
    params.inputText.trim().length > 0 && params.analysedText.trim().length > 0
  );
}
