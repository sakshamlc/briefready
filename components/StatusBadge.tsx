import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  ShieldAlert,
} from "lucide-react";
import type { ItemStatus } from "@/lib/schema";

interface StatusBadgeProps {
  status: ItemStatus;
}

const STATUS_STYLES: Record<
  ItemStatus,
  {
    classes: string;
    Icon: typeof CheckCircle2;
  }
> = {
  Confirmed: {
    classes:
      "border-[var(--confirmed-border)] bg-[var(--confirmed-bg)] text-[var(--confirmed-text)]",
    Icon: CheckCircle2,
  },
  Unclear: {
    classes:
      "border-[var(--unclear-border)] bg-[var(--unclear-bg)] text-[var(--unclear-text)]",
    Icon: AlertTriangle,
  },
  Missing: {
    classes:
      "border-[var(--missing-border)] bg-[var(--missing-bg)] text-[var(--missing-text)]",
    Icon: HelpCircle,
  },
  "Needs manual check": {
    classes:
      "border-[var(--manual-border)] bg-[var(--manual-bg)] text-[var(--manual-text)]",
    Icon: ShieldAlert,
  },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const { classes, Icon } = STATUS_STYLES[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${classes}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}
