"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  FileText,
  Info,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import {
  buildInitialEditableBrief,
  formatBriefAsText,
  formatQuestionsAsText,
} from "@/lib/export";
import { DEFAULT_SAMPLE_TEXT } from "@/lib/samples";
import {
  AnalyseResponseSchema,
  Analysis,
  CHECKLIST_KEYS,
  CHECKLIST_LABELS,
  ChecklistKey,
  ClientQuestion,
  EditableBrief,
  ITEM_STATUSES,
  ItemStatus,
  MAX_INPUT_LENGTH,
  MIN_INPUT_LENGTH,
  OPEN_FIELD_VALUE,
} from "@/lib/schema";

const DRAFT_STORAGE_KEY = "briefready:draft:v1";

interface SavedDraft {
  inputText: string;
  analysis: Analysis | null;
  source: "ai" | "fallback" | null;
  fallbackReason: string | null;
  editableBrief: EditableBrief | null;
  editableQuestions: ClientQuestion[];
}

export default function HomePage() {
  const [inputText, setInputText] = useState("");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [source, setSource] = useState<"ai" | "fallback" | null>(null);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const [editableBrief, setEditableBrief] = useState<EditableBrief | null>(
    null
  );
  const [editableQuestions, setEditableQuestions] = useState<ClientQuestion[]>(
    []
  );
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedTarget, setCopiedTarget] = useState<"brief" | "questions" | null>(
    null
  );
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SavedDraft>;
        if (typeof parsed.inputText === "string") {
          setInputText(parsed.inputText);
        }
        if (parsed.analysis) {
          setAnalysis(parsed.analysis);
        }
        if (parsed.source === "ai" || parsed.source === "fallback") {
          setSource(parsed.source);
        }
        if (typeof parsed.fallbackReason === "string") {
          setFallbackReason(parsed.fallbackReason);
        }
        if (parsed.editableBrief) {
          setEditableBrief(parsed.editableBrief);
        }
        if (Array.isArray(parsed.editableQuestions)) {
          setEditableQuestions(parsed.editableQuestions);
        }
      }
    } catch {
      // Ignore malformed localStorage drafts
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const draft: SavedDraft = {
      inputText,
      analysis,
      source,
      fallbackReason,
      editableBrief,
      editableQuestions,
    };
    try {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    hydrated,
    inputText,
    analysis,
    source,
    fallbackReason,
    editableBrief,
    editableQuestions,
  ]);

  const trimmedLength = inputText.trim().length;

  async function handleAnalyse(textOverride?: string) {
    const textToAnalyse = (textOverride ?? inputText).trim();
    setErrorMessage(null);
    setCopiedTarget(null);

    if (textToAnalyse.length < MIN_INPUT_LENGTH) {
      setErrorMessage(
        `Please paste at least ${MIN_INPUT_LENGTH} characters (currently ${textToAnalyse.length}).`
      );
      return;
    }

    if (textToAnalyse.length > MAX_INPUT_LENGTH) {
      setErrorMessage(
        `Request is too long (${textToAnalyse.length} characters). Maximum is ${MAX_INPUT_LENGTH} characters.`
      );
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/analyse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: textToAnalyse }),
      });

      const payload: unknown = await response.json();
      if (!response.ok) {
        const err =
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof (payload as { error: unknown }).error === "string"
            ? (payload as { error: string }).error
            : "Failed to analyse request.";
        setErrorMessage(err);
        return;
      }

      const validated = AnalyseResponseSchema.parse(payload);
      setAnalysis(validated.result);
      setSource(validated.source);
      setFallbackReason(validated.fallback_reason ?? null);
      setEditableBrief(buildInitialEditableBrief(validated.result));
      setEditableQuestions(validated.result.client_questions);
    } catch {
      setErrorMessage("Could not reach the analysis endpoint. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function handleTrySample() {
    setInputText(DEFAULT_SAMPLE_TEXT);
    setErrorMessage(null);
    setCopiedTarget(null);
  }

  function handleClearAll() {
    setInputText("");
    setAnalysis(null);
    setSource(null);
    setFallbackReason(null);
    setEditableBrief(null);
    setEditableQuestions([]);
    setErrorMessage(null);
    setCopiedTarget(null);
    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  function updateChecklistStatus(key: ChecklistKey, status: ItemStatus) {
    if (!analysis) return;
    setAnalysis({
      ...analysis,
      decision_checklist: {
        ...analysis.decision_checklist,
        [key]: status,
      },
    });
  }

  function updateBriefField(field: keyof EditableBrief, value: string) {
    if (!editableBrief) return;
    setEditableBrief({
      ...editableBrief,
      [field]: value,
    });
  }

  function updateQuestionText(index: number, value: string) {
    setEditableQuestions((prev) =>
      prev.map((q, i) => (i === index ? { ...q, question: value } : q))
    );
  }

  async function handleCopy(target: "brief" | "questions") {
    if (!analysis || !editableBrief) return;
    const content =
      target === "brief"
        ? formatBriefAsText(editableBrief, analysis)
        : formatQuestionsAsText(editableQuestions);
    try {
      await navigator.clipboard.writeText(content);
      setCopiedTarget(target);
      window.setTimeout(() => setCopiedTarget(null), 2000);
    } catch {
      setErrorMessage("Clipboard write failed. Please copy manually.");
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            BriefReady
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Separate confirmed facts from unclear wording and missing decisions
            before quoting or building.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTrySample}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-500 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Try sample</span>
          </button>
          <button
            type="button"
            onClick={handleClearAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-500 disabled:opacity-50"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Clear all</span>
          </button>
        </div>
      </header>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left Pane: Original Request */}
        <section
          aria-labelledby="request-heading"
          className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <h2
              id="request-heading"
              className="text-base font-semibold text-slate-900"
            >
              Original Client Request
            </h2>
            <span className="text-xs text-slate-500">
              {trimmedLength} / {MAX_INPUT_LENGTH} chars
            </span>
          </div>

          <div
            role="note"
            className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
          >
            <ShieldAlert
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <p>
              <strong>Privacy notice:</strong> Remove client names, emails,
              phone numbers, and confidential or NDA details before pasting.
              Drafts stay in your browser only.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAnalyse();
            }}
            className="flex flex-col gap-3"
          >
            <label
              htmlFor="client-request-input"
              className="text-sm font-medium text-slate-700"
            >
              Paste the client&apos;s message ({MIN_INPUT_LENGTH}–
              {MAX_INPUT_LENGTH} characters)
            </label>
            <textarea
              id="client-request-input"
              rows={8}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Paste a WhatsApp, email, or chat message from a client..."
              className="w-full rounded-md border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-600 focus:outline-none focus:ring-2 focus:ring-slate-500"
            />

            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{errorMessage}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  <span>Analysing request...</span>
                </>
              ) : (
                <span>Analyse Request</span>
              )}
            </button>
          </form>

          {analysis && analysis.is_valid_request && (
            <div className="mt-2 space-y-2 border-t border-slate-200 pt-4">
              <h3 className="text-sm font-medium text-slate-800">
                Submitted Wording (read-only reference)
              </h3>
              <p className="whitespace-pre-wrap rounded-md border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-800">
                {inputText.trim()}
              </p>
            </div>
          )}
        </section>

        {/* Right Pane: Structured Review */}
        <section
          aria-labelledby="review-heading"
          className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="review-heading"
              className="text-base font-semibold text-slate-900"
            >
              Structured Review &amp; Editable Brief
            </h2>

            {analysis && analysis.is_valid_request && editableBrief && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy("brief")}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-500"
                >
                  {copiedTarget === "brief" ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copied brief</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy brief</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy("questions")}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-500"
                >
                  {copiedTarget === "questions" ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copied questions</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy questions</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {source === "fallback" && analysis && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-medium">
                  Rule-based fallback active (no items auto-confirmed).
                </p>
                {fallbackReason && <p className="mt-0.5">{fallbackReason}</p>}
              </div>
            </div>
          )}

          {loading && (
            <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-slate-200 py-12 text-sm text-slate-600">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              <span>Checking scope items and 8 mandatory decisions...</span>
            </div>
          )}

          {!loading && !analysis && (
            <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-slate-200 py-12 text-center text-sm text-slate-600">
              <FileText className="h-6 w-6 text-slate-400" aria-hidden="true" />
              <p className="max-w-sm">
                Paste a client message on the left or click{" "}
                <strong>Try sample</strong>, then click{" "}
                <strong>Analyse Request</strong>.
              </p>
            </div>
          )}

          {!loading && analysis && !analysis.is_valid_request && (
            <div
              role="status"
              className="rounded-md border border-slate-300 bg-slate-50 p-4 text-sm text-slate-800"
            >
              <p className="font-medium text-slate-900">
                This does not look like a project request.
              </p>
              <p className="mt-1 text-slate-600">
                Please paste a message describing something to build, design, or
                deliver (for example, a website, app, logo, or feature request).
              </p>
            </div>
          )}

          {!loading && analysis && analysis.is_valid_request && editableBrief && (
            <div className="space-y-6">
              {/* 8-Point Decision Checklist */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  8-Point Decision Checklist
                </h3>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {CHECKLIST_KEYS.map((key) => (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <label
                          htmlFor={`checklist-${key}`}
                          className="block text-xs font-medium text-slate-700"
                        >
                          {CHECKLIST_LABELS[key]}
                        </label>
                        <div className="mt-1">
                          <StatusBadge status={analysis.decision_checklist[key]} />
                        </div>
                      </div>
                      <select
                        id={`checklist-${key}`}
                        aria-label={`${CHECKLIST_LABELS[key]} status`}
                        value={analysis.decision_checklist[key]}
                        onChange={(e) =>
                          updateChecklistStatus(
                            key,
                            e.target.value as ItemStatus
                          )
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
                  ))}
                </div>
              </div>

              {/* Extracted Items */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Extracted Items ({analysis.items.length})
                </h3>
                {analysis.items.length === 0 ? (
                  <p className="mt-1 text-xs text-slate-600">
                    No explicit scope items extracted.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {analysis.items.map((item) => (
                      <li
                        key={item.id}
                        className="rounded-md border border-slate-200 p-3 text-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-slate-900">
                            {item.summary}
                          </span>
                          <StatusBadge status={item.status} />
                        </div>
                        {item.quote && (
                          <p className="mt-1 text-xs text-slate-700">
                            Quote: &ldquo;{item.quote}&rdquo;
                          </p>
                        )}
                        <p className="mt-1 text-xs text-slate-500">
                          {item.reason}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Vague Terms */}
              {analysis.vague_terms.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Flagged Vague Terms ({analysis.vague_terms.length})
                  </h3>
                  <ul className="mt-2 space-y-1.5">
                    {analysis.vague_terms.map((vague, index) => (
                      <li
                        key={`${vague.term}-${index}`}
                        className="rounded-md border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950"
                      >
                        <span className="font-semibold">
                          &ldquo;{vague.term}&rdquo;
                        </span>{" "}
                        — {vague.why_vague}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Editable Brief */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Editable Draft Brief (open fields marked &ldquo;
                  {OPEN_FIELD_VALUE}&rdquo;)
                </h3>
                <div className="mt-2 space-y-3">
                  <div>
                    <label
                      htmlFor="brief-deliverable"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Deliverable
                    </label>
                    <input
                      id="brief-deliverable"
                      type="text"
                      value={editableBrief.deliverable}
                      onChange={(e) =>
                        updateBriefField("deliverable", e.target.value)
                      }
                      className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-500"
                    />
                  </div>

                  {CHECKLIST_KEYS.map((key) => (
                    <div key={key}>
                      <label
                        htmlFor={`brief-${key}`}
                        className="block text-xs font-medium text-slate-700"
                      >
                        {CHECKLIST_LABELS[key]}
                      </label>
                      <input
                        id={`brief-${key}`}
                        type="text"
                        value={editableBrief[key]}
                        onChange={(e) => updateBriefField(key, e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-500"
                      />
                    </div>
                  ))}

                  <div>
                    <label
                      htmlFor="brief-notes"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Additional Notes
                    </label>
                    <textarea
                      id="brief-notes"
                      rows={2}
                      value={editableBrief.notes}
                      onChange={(e) =>
                        updateBriefField("notes", e.target.value)
                      }
                      placeholder="Optional internal scoping notes..."
                      className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-500"
                    />
                  </div>
                </div>
              </div>

              {/* Prioritised Client Questions */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Prioritised Client Questions ({editableQuestions.length} / 7)
                </h3>
                {editableQuestions.length === 0 ? (
                  <p className="mt-1 text-xs text-slate-600">
                    No open questions.
                  </p>
                ) : (
                  <ol className="mt-2 space-y-2">
                    {editableQuestions.map((q, idx) => (
                      <li
                        key={`${q.category}-${idx}`}
                        className="rounded-md border border-slate-200 p-2.5"
                      >
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-700">
                            #{idx + 1} · {q.priority} priority ({q.category})
                          </span>
                        </div>
                        <label
                          htmlFor={`question-${idx}`}
                          className="sr-only"
                        >
                          Question {idx + 1}
                        </label>
                        <input
                          id={`question-${idx}`}
                          type="text"
                          value={q.question}
                          onChange={(e) =>
                            updateQuestionText(idx, e.target.value)
                          }
                          className="w-full rounded border border-slate-300 px-2 py-1 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-500"
                        />
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
