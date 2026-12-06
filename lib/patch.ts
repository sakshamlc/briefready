import {
  EXTENDED_HEDGE_WORD_PATTERN,
  sentenceContainsHedgeWord,
} from "./rules";
import {
  AnalysisItem,
  ClientQuestion,
  DecisionChecklist,
  EditableBrief,
  ItemCategory,
  OPEN_FIELD_VALUE,
  PATCH_FIELD_LABELS,
  PatchField,
  PatchResponse,
  RawPatchProposal,
  VerifiedPatchProposal,
} from "./schema";
import {
  getContainingSentence,
  normalizeWithIndexMap,
  verifyQuote,
} from "./verify";

export interface BriefSnapshot {
  brief: EditableBrief;
  checklist: DecisionChecklist;
  items: AnalysisItem[];
  questions: ClientQuestion[];
}

function mapPatchFieldToItemCategory(field: PatchField): ItemCategory {
  if (field === "responsibilities") return "responsibility";
  return field;
}

function questionMatchesPatchField(
  question: ClientQuestion,
  field: PatchField
): boolean {
  if (question.category === field) return true;
  if (field === "responsibilities" && question.category === "responsibility") {
    return true;
  }
  if (field === "deadline" && question.category === "date") {
    return true;
  }
  return false;
}

function isFieldConfirmed(
  field: PatchField,
  currentBrief: EditableBrief,
  checklist: DecisionChecklist
): boolean {
  if (field === "deliverable") {
    const val = currentBrief.deliverable.trim();
    return (
      val.length > 0 && val.toLowerCase() !== OPEN_FIELD_VALUE.toLowerCase()
    );
  }
  return checklist[field] === "Confirmed";
}

export function processPatchProposals(params: {
  replyText: string;
  currentBrief: EditableBrief;
  checklist: DecisionChecklist;
  rawProposals: RawPatchProposal[];
}): PatchResponse {
  const { replyText, currentBrief, checklist, rawProposals } = params;
  const proposals: VerifiedPatchProposal[] = [];
  const seenFields = new Set<PatchField>();
  let droppedUnverifiedCount = 0;

  for (let i = 0; i < rawProposals.length; i++) {
    const candidate = rawProposals[i]!;
    const verification = verifyQuote(
      replyText,
      candidate.supporting_quote_from_reply
    );

    if (!verification.verified) {
      droppedUnverifiedCount += 1;
      continue;
    }

    const cleanNewValue = candidate.new_value.trim();
    if (
      !cleanNewValue ||
      cleanNewValue.toLowerCase() === OPEN_FIELD_VALUE.toLowerCase()
    ) {
      continue;
    }

    if (seenFields.has(candidate.field)) {
      continue;
    }
    seenFields.add(candidate.field);

    const oldValue = currentBrief[candidate.field];
    const confirmed = isFieldConfirmed(candidate.field, currentBrief, checklist);
    const sameValue =
      normalizeWithIndexMap(oldValue).normalized ===
      normalizeWithIndexMap(cleanNewValue).normalized;

    const containingSentence = getContainingSentence(
      replyText,
      verification.start,
      verification.end
    );
    const hedgeWord = sentenceContainsHedgeWord(
      containingSentence,
      EXTENDED_HEDGE_WORD_PATTERN
    );
    const hedged = hedgeWord !== null;

    let displayNewValue = cleanNewValue;
    if (
      hedged &&
      hedgeWord &&
      !sentenceContainsHedgeWord(displayNewValue, EXTENDED_HEDGE_WORD_PATTERN)
    ) {
      displayNewValue = `${displayNewValue} (${hedgeWord})`;
    }

    const conflict = confirmed && !sameValue;
    const conflictReason = conflict
      ? `${PATCH_FIELD_LABELS[candidate.field]} is already Confirmed as "${oldValue}". Review manually instead of auto-applying.`
      : undefined;

    proposals.push({
      id: `patch-${candidate.field}-${i}`,
      field: candidate.field,
      label: PATCH_FIELD_LABELS[candidate.field],
      old_value: oldValue,
      new_value: displayNewValue,
      supporting_quote_from_reply: verification.matchedText,
      hedged,
      hedge_word: hedgeWord ?? undefined,
      conflict,
      conflict_reason: conflictReason,
    });
  }

  return {
    proposals,
    dropped_unverified_count: droppedUnverifiedCount,
  };
}

export function applyApprovedPatches(params: {
  currentBrief: EditableBrief;
  checklist: DecisionChecklist;
  items?: AnalysisItem[];
  questions?: ClientQuestion[];
  proposals: VerifiedPatchProposal[];
  approvedIds: string[];
}): {
  nextBrief: EditableBrief;
  nextChecklist: DecisionChecklist;
  nextItems: AnalysisItem[];
  nextQuestions: ClientQuestion[];
  snapshot: BriefSnapshot;
  appliedCount: number;
} {
  const {
    currentBrief,
    checklist,
    items = [],
    questions = [],
    proposals,
    approvedIds,
  } = params;
  const approvedSet = new Set(approvedIds);
  const snapshot: BriefSnapshot = {
    brief: { ...currentBrief },
    checklist: { ...checklist },
    items: items.map((item) => ({ ...item })),
    questions: questions.map((question) => ({ ...question })),
  };
  const nextBrief: EditableBrief = { ...currentBrief };
  const nextChecklist: DecisionChecklist = { ...checklist };
  const nextItems: AnalysisItem[] = items.map((item) => ({ ...item }));
  const appliedFields: PatchField[] = [];
  let appliedCount = 0;

  for (const proposal of proposals) {
    if (proposal.conflict || !approvedSet.has(proposal.id)) {
      continue;
    }
    const targetStatus = proposal.hedged ? "Unclear" : "Confirmed";
    nextBrief[proposal.field] = proposal.new_value;
    if (proposal.field !== "deliverable") {
      nextChecklist[proposal.field] = targetStatus;
    }
    nextItems.push({
      id: `reply-${proposal.id}-${items.length + appliedCount}`,
      category: mapPatchFieldToItemCategory(proposal.field),
      summary: proposal.new_value,
      status: targetStatus,
      quote: proposal.supporting_quote_from_reply,
      quote_verified: true,
      reason: proposal.hedged
        ? `Approved update from client reply (hedged with "${proposal.hedge_word ?? "uncertainty"}" — marked Unclear).`
        : "Approved update from client reply.",
      source: "client_reply",
    });
    appliedFields.push(proposal.field);
    appliedCount += 1;
  }

  const nextQuestions = questions.filter(
    (question) =>
      !appliedFields.some((field) => questionMatchesPatchField(question, field))
  );

  return {
    nextBrief,
    nextChecklist,
    nextItems,
    nextQuestions,
    snapshot,
    appliedCount,
  };
}
