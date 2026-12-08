import {
  AlertTriangle,
  CheckCircle2,
  Highlighter,
  Sparkles,
} from "lucide-react";
import type { AnalysisItem, VagueTerm } from "@/lib/schema";
import { buildHighlightSpans } from "@/lib/verify";

interface HighlightedSourcePaneProps {
  analysedText: string;
  items: AnalysisItem[];
  vagueTerms: VagueTerm[];
  isStale: boolean;
}

export function HighlightedSourcePane({
  analysedText,
  items,
  vagueTerms,
  isStale,
}: HighlightedSourcePaneProps) {
  const requestItems = items.filter((item) => item.source !== "client_reply");
  const spans = buildHighlightSpans(analysedText, requestItems, vagueTerms);

  return (
    <div className="mt-2 space-y-4 border-t border-[var(--border-subtle)] pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <Highlighter
            className="h-4 w-4 text-[var(--accent)]"
            aria-hidden="true"
          />
          <span>Highlighted Request</span>
        </h3>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2
              className="h-3.5 w-3.5 text-[var(--confirmed-text)]"
              aria-hidden="true"
            />
            <span className="rounded-xs border border-[var(--confirmed-border)] bg-[var(--confirmed-bg)] px-1.5 py-0.5 font-medium text-[var(--confirmed-text)]">
              Confirmed quote
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle
              className="h-3.5 w-3.5 text-[var(--unclear-text)]"
              aria-hidden="true"
            />
            <span className="rounded-xs border border-[var(--unclear-border)] bg-[var(--unclear-bg)] px-1.5 py-0.5 font-medium text-[var(--unclear-text)]">
              Unclear quote
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Sparkles
              className="h-3.5 w-3.5 text-[var(--vague-text)]"
              aria-hidden="true"
            />
            <span className="rounded-xs bg-[var(--vague-bg)] px-1.5 py-0.5 font-medium text-[var(--vague-text)]">
              Vague word
            </span>
          </span>
        </div>
      </div>

      {isStale && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-[var(--manual-border)] bg-[var(--manual-bg)] px-3 py-2 text-xs text-[var(--manual-text)]"
        >
          <AlertTriangle
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
            aria-hidden="true"
          />
          <span>
            You edited the request text above. Click{" "}
            <strong>Analyse Request</strong> to refresh highlights and review.
          </span>
        </div>
      )}

      <div
        aria-label="Original request with verified quotes and vague terms highlighted"
        className="whitespace-pre-wrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 text-sm leading-relaxed text-[var(--text-primary)]"
      >
        {spans.map((span) => {
          if (span.kind === "vague") {
            return (
              <mark
                key={`${span.start}-${span.end}`}
                title="Flagged vague term"
                className="rounded-xs border-b-2 border-[var(--vague-text)] bg-[var(--vague-bg)] px-0.5 text-[var(--vague-text)]"
              >
                {span.text}
              </mark>
            );
          }

          if (span.kind === "quote") {
            const isConfirmed = span.status === "Confirmed";
            return (
              <mark
                key={`${span.start}-${span.end}`}
                title={
                  isConfirmed
                    ? "Verified quote (Confirmed)"
                    : "Verified quote (Unclear)"
                }
                className={
                  isConfirmed
                    ? "rounded-xs border-b-2 border-[var(--confirmed-border)] bg-[var(--confirmed-bg)] px-0.5 text-[var(--confirmed-text)]"
                    : "rounded-xs border-b-2 border-[var(--unclear-border)] bg-[var(--unclear-bg)] px-0.5 text-[var(--unclear-text)]"
                }
              >
                {span.text}
              </mark>
            );
          }

          return <span key={`${span.start}-${span.end}`}>{span.text}</span>;
        })}
      </div>

      <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
        <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          Only exact quotes verified against your pasted text are highlighted.
        </span>
      </p>
    </div>
  );
}
