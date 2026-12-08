import { AlertTriangle, GitCompareArrows } from "lucide-react";
import type { Tension } from "@/lib/schema";

interface TensionsPanelProps {
  tensions: Tension[];
}

export function TensionsPanel({ tensions }: TensionsPanelProps) {
  if (tensions.length === 0) {
    return null;
  }

  return (
    <div id="section-tensions" className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <GitCompareArrows
            className="h-4 w-4 text-[var(--tension-text)]"
            aria-hidden="true"
          />
          <span>Possible Tensions ({tensions.length})</span>
        </h3>
        <span className="text-xs text-[var(--text-muted)]">
          Needs clarification, not auto-rejected
        </span>
      </div>

      <ul className="space-y-2">
        {tensions.map((tension, idx) => (
          <li
            key={`${tension.quote_a}-${tension.quote_b}-${idx}`}
            className="rounded-lg border border-[var(--tension-border)] bg-[var(--tension-bg)] p-4 text-sm shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--tension-border)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--tension-text)]">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Possible tension</span>
              </span>
            </div>

            <div className="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
              <div className="rounded-md border border-[var(--tension-border)] bg-[var(--bg-surface)] px-3 py-2 text-[var(--text-primary)]">
                <span className="block font-medium text-[var(--text-muted)]">
                  Quote A
                </span>
                <span>&ldquo;{tension.quote_a}&rdquo;</span>
              </div>
              <div className="rounded-md border border-[var(--tension-border)] bg-[var(--bg-surface)] px-3 py-2 text-[var(--text-primary)]">
                <span className="block font-medium text-[var(--text-muted)]">
                  Quote B
                </span>
                <span>&ldquo;{tension.quote_b}&rdquo;</span>
              </div>
            </div>

            <p className="mt-2 text-xs font-medium text-[var(--tension-text)]">
              {tension.explanation}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
