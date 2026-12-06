import { AlertTriangle, Highlighter, Sparkles } from "lucide-react";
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
    <div className="mt-2 space-y-3 border-t border-slate-200 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <Highlighter className="h-4 w-4 text-slate-600" aria-hidden="true" />
          <span>Highlighted Request</span>
        </h3>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-3 w-3 rounded-xs border border-sky-400 bg-sky-100"
              aria-hidden="true"
            />
            <span>Verified quote</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-3 w-3 rounded-xs border border-amber-400 bg-amber-100"
              aria-hidden="true"
            />
            <span>Vague word</span>
          </span>
        </div>
      </div>

      {isStale && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-md border border-slate-300 bg-slate-100 px-3 py-2 text-xs text-slate-800"
        >
          <AlertTriangle
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700"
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
        className="whitespace-pre-wrap rounded-md border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-900"
      >
        {spans.map((span) => {
          if (span.kind === "vague") {
            return (
              <mark
                key={`${span.start}-${span.end}`}
                title="Flagged vague term"
                className="rounded-xs border-b-2 border-amber-500 bg-amber-100 px-0.5 text-amber-950"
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
                    ? "rounded-xs border-b-2 border-emerald-500 bg-emerald-100/80 px-0.5 text-emerald-950"
                    : "rounded-xs border-b-2 border-sky-500 bg-sky-100/90 px-0.5 text-sky-950"
                }
              >
                {span.text}
              </mark>
            );
          }

          return <span key={`${span.start}-${span.end}`}>{span.text}</span>;
        })}
      </div>

      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          Only exact quotes verified against your pasted text are highlighted.
        </span>
      </p>
    </div>
  );
}
