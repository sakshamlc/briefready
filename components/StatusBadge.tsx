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
    classes: "border-emerald-300 bg-emerald-50 text-emerald-900",
    Icon: CheckCircle2,
  },
  Unclear: {
    classes: "border-amber-300 bg-amber-50 text-amber-900",
    Icon: AlertTriangle,
  },
  Missing: {
    classes: "border-slate-300 bg-slate-100 text-slate-800",
    Icon: HelpCircle,
  },
  "Needs manual check": {
    classes: "border-rose-300 bg-rose-50 text-rose-900",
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
