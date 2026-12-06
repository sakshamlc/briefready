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
      <p className="mt-2 text-xs text-slate-600">
        No explicit scope items extracted. Check the 8-point checklist above.
      </p>
    );
  }

  const sortedItems = [...items].sort(
    (a, b) => STATUS_SORT_ORDER[a.status] - STATUS_SORT_ORDER[b.status]
  );

  return (
    <ul className="mt-2 space-y-2.5">
      {sortedItems.map((item) => (
        <li
          key={item.id}
          className="rounded-md border border-slate-200 bg-white p-3 shadow-xs"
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
                className="w-full rounded border border-slate-200 bg-slate-50/60 px-2 py-1 text-sm font-medium text-slate-900 focus:border-slate-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-500"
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
                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500"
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
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
              {item.category}
            </span>
            {item.source === "client_reply" && (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 font-medium text-emerald-900">
                <MessageSquarePlus
                  className="h-3 w-3 shrink-0"
                  aria-hidden="true"
                />
                <span>from client reply</span>
              </span>
            )}
            {item.quote ? (
              <span className="inline-flex items-center gap-1 rounded bg-sky-50 px-2 py-0.5 text-sky-900">
                <Quote className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>&ldquo;{item.quote}&rdquo;</span>
              </span>
            ) : item.status === "Needs manual check" ? (
              <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-2 py-0.5 text-rose-900">
                <ShieldAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>No verbatim quote found — verify manually</span>
              </span>
            ) : null}
          </div>

          <p className="mt-1.5 text-xs text-slate-600">{item.reason}</p>
        </li>
      ))}
    </ul>
  );
}
