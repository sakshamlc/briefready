import {
  Analysis,
  CHECKLIST_KEYS,
  CHECKLIST_LABELS,
  ClientQuestion,
  EditableBrief,
  OPEN_FIELD_VALUE,
} from "./schema";

export function buildInitialEditableBrief(analysis: Analysis): EditableBrief {
  const confirmedOrUnclearByCategory = (category: string): string => {
    const matching = analysis.items.filter(
      (item) =>
        (item.category === category ||
          (category === "responsibilities" && item.category === "responsibility") ||
          (category === "deadline" && item.category === "date")) &&
        item.status === "Confirmed"
    );
    if (matching.length === 0) {
      return OPEN_FIELD_VALUE;
    }
    return matching.map((item) => item.summary).join("; ");
  };

  const hasAnyDeliverable = analysis.items.some(
    (item) => item.category === "deliverable"
  );
  const deliverableMatches = analysis.items.filter(
    (item) => item.category === "deliverable" && item.status === "Confirmed"
  );
  const firstConfirmedPages = !hasAnyDeliverable
    ? analysis.items.find(
        (item) => item.category === "pages" && item.status === "Confirmed"
      )
    : undefined;

  return {
    deliverable:
      deliverableMatches.length > 0
        ? deliverableMatches.map((d) => d.summary).join("; ")
        : firstConfirmedPages?.summary ?? OPEN_FIELD_VALUE,
    pages: confirmedOrUnclearByCategory("pages"),
    features: confirmedOrUnclearByCategory("features"),
    content: confirmedOrUnclearByCategory("content"),
    responsibilities: confirmedOrUnclearByCategory("responsibilities"),
    deadline: confirmedOrUnclearByCategory("deadline"),
    budget: confirmedOrUnclearByCategory("budget"),
    hosting: confirmedOrUnclearByCategory("hosting"),
    definition_of_done: confirmedOrUnclearByCategory("definition_of_done"),
    notes: "",
  };
}

export function formatBriefAsText(
  brief: EditableBrief,
  analysis: Analysis
): string {
  const lines: string[] = [
    "# Project Brief (Draft)",
    "",
    `Deliverable: ${brief.deliverable.trim() || OPEN_FIELD_VALUE}`,
    "",
    "## 8-Point Decision Checklist & Scope",
  ];

  for (const key of CHECKLIST_KEYS) {
    const label = CHECKLIST_LABELS[key];
    const status = analysis.decision_checklist[key];
    const value = brief[key].trim() || OPEN_FIELD_VALUE;
    lines.push(`- ${label} [${status}]: ${value}`);
  }

  if (analysis.items.length > 0) {
    lines.push("", "## Extracted Items");
    for (const item of analysis.items) {
      const originLabel =
        item.source === "client_reply" ? "from client reply, " : "";
      const quoteSuffix = item.quote
        ? ` (${originLabel}Quote: "${item.quote}")`
        : "";
      lines.push(`- [${item.status}] ${item.summary}${quoteSuffix}`);
    }
  }

  if (analysis.tensions.length > 0) {
    lines.push("", "## Possible Tensions");
    for (const tension of analysis.tensions) {
      lines.push(
        `- [Possible tension] "${tension.quote_a}" vs. "${tension.quote_b}" — ${tension.explanation}`
      );
    }
  }

  if (brief.notes.trim()) {
    lines.push("", "## Additional Notes", brief.notes.trim());
  }

  return lines.join("\n");
}

export function formatQuestionsAsText(questions: ClientQuestion[]): string {
  if (questions.length === 0) {
    return "No open client questions.";
  }

  return questions
    .slice(0, 7)
    .map(
      (q, index) => `${index + 1}. [${q.priority}] (${q.category}) ${q.question}`
    )
    .join("\n");
}
