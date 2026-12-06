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
    <div id="section-tensions">
      <div className="flex items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <GitCompareArrows
            className="h-4 w-4 text-amber-700"
            aria-hidden="true"
          />
          <span>Possible Tensions ({tensions.length})</span>
        </h3>
        <span className="text-xs text-slate-500">
          Needs clarification, not auto-rejected
        </span>
      </div>

      <ul className="mt-2 space-y-2.5">
        {tensions.map((tension, idx) => (
          <li
            key={`${tension.quote_a}-${tension.quote_b}-${idx}`}
            className="rounded-md border border-amber-300 bg-amber-50/70 p-3 text-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400 bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-950">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Possible tension</span>
              </span>
            </div>

            <div className="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
              <div className="rounded border border-amber-200 bg-white px-2.5 py-1.5 text-slate-800">
                <span className="block font-medium text-slate-500">
                  Quote A
                </span>
                <span>&ldquo;{tension.quote_a}&rdquo;</span>
              </div>
              <div className="rounded border border-amber-200 bg-white px-2.5 py-1.5 text-slate-800">
                <span className="block font-medium text-slate-500">
                  Quote B
                </span>
                <span>&ldquo;{tension.quote_b}&rdquo;</span>
              </div>
            </div>

            <p className="mt-2 text-xs text-amber-950">
              {tension.explanation}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
