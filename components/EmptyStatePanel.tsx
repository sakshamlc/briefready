import {
  CheckSquare,
  ClipboardCopy,
  FileEdit,
  FileText,
  Lock,
  Sparkles,
} from "lucide-react";
import { DEFAULT_SAMPLE_TEXT, TEST_SAMPLES } from "@/lib/samples";

interface EmptyStatePanelProps {
  onSelectSample: (text: string) => void;
  disabled?: boolean;
}

const ONBOARDING_STEPS = [
  { step: "1", label: "Paste", Icon: FileText },
  { step: "2", label: "Review", Icon: CheckSquare },
  { step: "3", label: "Edit", Icon: FileEdit },
  { step: "4", label: "Copy", Icon: ClipboardCopy },
] as const;

const EXAMPLE_CHIPS = [
  { label: "Gym app (vague)", text: TEST_SAMPLES[1]!.text },
  { label: "4-page site (detailed)", text: TEST_SAMPLES[3]!.text },
  { label: "Simple + many features", text: TEST_SAMPLES[7]!.text },
];

export function EmptyStatePanel({
  onSelectSample,
  disabled = false,
}: EmptyStatePanelProps) {
  return (
    <div className="flex flex-col gap-6 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-page)] p-6">
      <div className="space-y-2">
        <h3 className="text-base font-semibold text-[var(--text-primary)]">
          Start with a client message
        </h3>
        <p className="text-sm text-[var(--text-muted)]">
          Paste a client message to get a verified brief, a checklist and
          questions to send back.
        </p>
      </div>

      <ol
        aria-label="How BriefReady works in 4 steps"
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {ONBOARDING_STEPS.map(({ step, label, Icon }) => (
          <li
            key={step}
            className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] shadow-xs"
          >
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[11px] font-semibold text-white">
              {step}
            </span>
            <Icon
              className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <span>{label}</span>
          </li>
        ))}
      </ol>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onSelectSample(DEFAULT_SAMPLE_TEXT)}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Try a sample</span>
          </button>
          <span className="text-xs text-[var(--text-muted)]">
            or load another example into the box:
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {EXAMPLE_CHIPS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              disabled={disabled}
              onClick={() => onSelectSample(chip.text)}
              className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-page)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50"
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      <p className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Nothing is stored on a server. Drafts stay in your browser.</span>
      </p>
    </div>
  );
}
