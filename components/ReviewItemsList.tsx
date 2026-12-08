import { MessageSquarePlus, Quote, ShieldAlert } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import {
  AnalysisItem,
  ITEM_STATUSES,
  ItemStatus,
} from "@/lib/schema";

interface ReviewItemsListProps {
  items: AnalysisItem[];
  onUpdateItem: (
    id: string,
    patch: Partial<Pick<AnalysisItem, "summary" | "status">>
  ) => void;
}

const STATUS_SORT_ORDER: Record<ItemStatus, number> = {
  "Needs manual check": 0,
  Unclear: 1,
  Confirmed: 2,
  Missing: 3,
};

export function ReviewItemsList({
  items,
  onUpdateItem,
}: ReviewItemsListProps) {
  if (items.length === 0) {
    return (
      <p className="mt-2 text-xs text-[var(--text-muted)]">
        No explicit scope items extracted. Check the 8-point checklist above.
      </p>
    );
  }

  const sortedItems = [...items].sort(
    (a, b) => STATUS_SORT_ORDER[a.status] - STATUS_SORT_ORDER[b.status]
  );

  return (
    <ul className="mt-2 space-y-2">
      {sortedItems.map((item) => (
        <li
          key={item.id}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <label
                htmlFor={`item-summary-${item.id}`}
                className="sr-only"
              >
                Item summary for {item.category}
              </label>
              <input
                id={`item-summary-${item.id}`}
                type="text"
                value={item.summary}
                onChange={(e) =>
                  onUpdateItem(item.id, { summary: e.target.value })
                }
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-sm font-medium text-[var(--text-primary)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <StatusBadge status={item.status} />
              <label htmlFor={`item-status-${item.id}`} className="sr-only">
                Status for {item.summary}
              </label>
              <select
                id={`item-status-${item.id}`}
                value={item.status}
                onChange={(e) =>
                  onUpdateItem(item.id, {
                    status: e.target.value as ItemStatus,
                  })
                }
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              >
                {ITEM_STATUSES.map((statusOption) => (
                  <option key={statusOption} value={statusOption}>
                    {statusOption}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-0.5 font-medium text-[var(--text-muted)]">
              {item.category}
            </span>
            {item.source === "client_reply" && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--confirmed-border)] bg-[var(--confirmed-bg)] px-2 py-0.5 font-medium text-[var(--confirmed-text)]">
                <MessageSquarePlus
                  className="h-3 w-3 shrink-0"
                  aria-hidden="true"
                />
                <span>from client reply</span>
              </span>
            )}
            {item.quote ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--unclear-border)] bg-[var(--unclear-bg)] px-2 py-0.5 text-[var(--unclear-text)]">
                <Quote className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>&ldquo;{item.quote}&rdquo;</span>
              </span>
            ) : item.status === "Needs manual check" ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--manual-border)] bg-[var(--manual-bg)] px-2 py-0.5 text-[var(--manual-text)]">
                <ShieldAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>No verbatim quote found — verify manually</span>
              </span>
            ) : null}
          </div>

          <p className="mt-2 text-xs text-[var(--text-muted)]">{item.reason}</p>
        </li>
      ))}
    </ul>
  );
}
