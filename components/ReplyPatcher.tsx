"use client";

import { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckSquare,
  Info,
  Loader2,
  MessageSquarePlus,
  Quote,
  ShieldAlert,
  Undo2,
  X,
} from "lucide-react";
import {
  DecisionChecklist,
  EditableBrief,
  MAX_INPUT_LENGTH,
  MIN_REPLY_LENGTH,
  PatchResponseSchema,
  VerifiedPatchProposal,
} from "@/lib/schema";

interface ReplyPatcherProps {
  currentBrief: EditableBrief;
  checklist: DecisionChecklist;
  canUndo: boolean;
  onApplyApproved: (
    proposals: VerifiedPatchProposal[],
    approvedIds: string[]
  ) => void;
  onUndo: () => void;
}

export function ReplyPatcher({
  currentBrief,
  checklist,
  canUndo,
  onApplyApproved,
  onUndo,
}: ReplyPatcherProps) {
  const [replyText, setReplyText] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [proposals, setProposals] = useState<VerifiedPatchProposal[] | null>(
    null
  );
  const [droppedCount, setDroppedCount] = useState(0);
  const [approvedIds, setApprovedIds] = useState<string[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const safeProposals = (proposals ?? []).filter((p) => !p.conflict);
  const conflictProposals = (proposals ?? []).filter((p) => p.conflict);

  async function handleCheckReply() {
    const trimmed = replyText.trim();
    setErrorMessage(null);
    setStatusMessage(null);

    if (trimmed.length < MIN_REPLY_LENGTH) {
      setErrorMessage(
        `Please paste at least ${MIN_REPLY_LENGTH} characters from the client's reply.`
      );
      return;
    }

    if (trimmed.length > MAX_INPUT_LENGTH) {
      setErrorMessage(
        `Reply is too long (${trimmed.length} characters). Maximum is ${MAX_INPUT_LENGTH}.`
      );
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/patch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          replyText: trimmed,
          currentBrief,
          checklist,
        }),
      });

      const payload: unknown = await response.json();
      if (!response.ok) {
        const err =
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof (payload as { error: unknown }).error === "string"
            ? (payload as { error: string }).error
            : "Could not inspect client reply. Your brief was not changed.";
        setErrorMessage(err);
        return;
      }

      const validated = PatchResponseSchema.parse(payload);
      setProposals(validated.proposals);
      setDroppedCount(validated.dropped_unverified_count);
      setApprovedIds([]);
    } catch {
      setErrorMessage(
        "Could not reach the reply patcher endpoint. Your brief was not changed."
      );
    } finally {
      setLoading(false);
    }
  }

  function toggleProposal(id: string) {
    setApprovedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleApply() {
    if (!proposals || approvedIds.length === 0) return;
    const count = approvedIds.length;
    onApplyApproved(proposals, approvedIds);
    setProposals(null);
    setApprovedIds([]);
    setDroppedCount(0);
    setStatusMessage(
      `Applied ${count} approved update${count === 1 ? "" : "s"} to your brief.`
    );
  }

  function handleCancelProposals() {
    setProposals(null);
    setApprovedIds([]);
    setDroppedCount(0);
    setStatusMessage("Cancelled — no changes were applied to your brief.");
  }

  return (
    <div
      id="section-patcher"
      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
          <MessageSquarePlus
            className="h-4 w-4 text-[var(--accent)]"
            aria-hidden="true"
          />
          <span>Client Reply Patcher</span>
        </h3>

        {canUndo && (
          <button
            type="button"
            onClick={() => {
              onUndo();
              setStatusMessage("Reverted the last applied reply patch.");
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-page)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Undo last patch</span>
          </button>
        )}
      </div>

      <p className="mt-2 text-xs text-[var(--text-muted)]">
        Paste the client&apos;s follow-up reply to propose verified brief updates.
        Nothing changes unless you tick and apply it.
      </p>

      <div className="mt-4 space-y-2">
        <label
          htmlFor="client-reply-input"
          className="block text-xs font-medium text-[var(--text-primary)]"
        >
          Client&apos;s reply ({MIN_REPLY_LENGTH}–{MAX_INPUT_LENGTH} characters)
        </label>
        <textarea
          id="client-reply-input"
          rows={3}
          value={replyText}
          onChange={(e) => setReplyText(e.target.value)}
          placeholder='For example: "We want Home, Menu, Contact pages. Budget is Rs 30,000. Hosting on Vercel."'
          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
        />

        <button
          type="button"
          disabled={loading}
          onClick={() => void handleCheckReply()}
          className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-page)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Checking reply...</span>
            </>
          ) : (
            <span>Check Reply for Updates</span>
          )}
        </button>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-lg border border-[var(--missing-border)] bg-[var(--missing-bg)] p-3 text-xs text-[var(--missing-text)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="mt-4 flex items-start gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs text-[var(--text-primary)]"
        >
          <Info
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]"
            aria-hidden="true"
          />
          <span>{statusMessage}</span>
        </div>
      )}

      {proposals !== null && (
        <div className="mt-4 space-y-4 border-t border-[var(--border-subtle)] pt-4">
          {droppedCount > 0 && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg border border-[var(--manual-border)] bg-[var(--manual-bg)] p-3 text-xs text-[var(--manual-text)]"
            >
              <ShieldAlert
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                Dropped {droppedCount} AI proposal
                {droppedCount === 1 ? "" : "s"} whose quote was not found
                verbatim in the reply.
              </span>
            </div>
          )}

          {proposals.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              No verified updates found in this reply. Your brief is unchanged.
            </p>
          ) : (
            <>
              {safeProposals.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Proposed Updates (select updates to apply)
                  </p>
                  <ul className="space-y-2">
                    {safeProposals.map((proposal) => {
                      const checked = approvedIds.includes(proposal.id);
                      return (
                        <li
                          key={proposal.id}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs"
                        >
                          <label className="flex cursor-pointer items-start gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleProposal(proposal.id)}
                              className="mt-0.5 h-4 w-4 rounded border-[var(--border-subtle)] accent-[var(--accent)] focus:ring-[var(--accent)]"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="font-semibold text-[var(--text-primary)]">
                                {proposal.label}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[var(--text-primary)]">
                                <span className="rounded bg-[var(--bg-page)] px-1.5 py-0.5 text-[var(--text-muted)] line-through">
                                  {proposal.old_value}
                                </span>
                                <ArrowRight
                                  className="h-3 w-3 shrink-0 text-[var(--text-muted)]"
                                  aria-hidden="true"
                                />
                                <span className="rounded border border-[var(--confirmed-border)] bg-[var(--confirmed-bg)] px-1.5 py-0.5 font-medium text-[var(--confirmed-text)]">
                                  {proposal.new_value}
                                </span>
                              </div>
                              <div className="inline-flex items-center gap-1 text-[var(--unclear-text)]">
                                <Quote
                                  className="h-3 w-3 shrink-0"
                                  aria-hidden="true"
                                />
                                <span>
                                  &ldquo;{proposal.supporting_quote_from_reply}
                                  &rdquo;
                                </span>
                              </div>
                              {proposal.hedged && (
                                <div className="flex items-center gap-1.5 rounded border border-[var(--unclear-border)] bg-[var(--unclear-bg)] px-2 py-1 text-[11px] font-medium text-[var(--unclear-text)]">
                                  <AlertTriangle
                                    className="h-3.5 w-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>
                                    Hedged answer, will be marked Unclear
                                  </span>
                                </div>
                              )}
                            </div>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {conflictProposals.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[var(--missing-text)]">
                    Conflicts with Confirmed Items (Not Applied)
                  </p>
                  <ul className="space-y-2">
                    {conflictProposals.map((conflict) => (
                      <li
                        key={conflict.id}
                        className="rounded-lg border border-[var(--missing-border)] bg-[var(--missing-bg)] p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {conflict.label}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--missing-border)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--missing-text)]">
                            <ShieldAlert
                              className="h-3 w-3 shrink-0"
                              aria-hidden="true"
                            />
                            <span>Conflict — not applied</span>
                          </span>
                        </div>
                        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <div className="rounded-md border border-[var(--missing-border)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[var(--text-primary)]">
                            <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                              Current Confirmed
                            </span>
                            <span>{conflict.old_value}</span>
                          </div>
                          <div className="rounded-md border border-[var(--missing-border)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[var(--text-primary)]">
                            <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                              Proposed in Reply
                            </span>
                            <span>{conflict.new_value}</span>
                          </div>
                        </div>
                        <p className="mt-2 text-[var(--unclear-text)]">
                          Reply quote: &ldquo;
                          {conflict.supporting_quote_from_reply}&rdquo;
                        </p>
                        {conflict.conflict_reason && (
                          <p className="mt-1 font-medium text-[var(--missing-text)]">
                            {conflict.conflict_reason}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-2">
                {safeProposals.length > 0 && (
                  <button
                    type="button"
                    disabled={approvedIds.length === 0}
                    onClick={handleApply}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-medium text-white hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 disabled:opacity-50"
                  >
                    <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      Apply Approved Changes ({approvedIds.length})
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCancelProposals}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-page)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
