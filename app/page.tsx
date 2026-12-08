"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  HelpCircle,
  Info,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { EmptyStatePanel } from "@/components/EmptyStatePanel";
import { HighlightedSourcePane } from "@/components/HighlightedSourcePane";
import { ReplyPatcher } from "@/components/ReplyPatcher";
import { ReviewItemsList } from "@/components/ReviewItemsList";
import { StatusBadge } from "@/components/StatusBadge";
import { TensionsPanel } from "@/components/TensionsPanel";
import {
  buildInitialEditableBrief,
  formatBriefAsText,
  formatQuestionsAsText,
} from "@/lib/export";
import {
  DRAFT_STORAGE_KEY,
  restoreDraftFromStorage,
  serializeDraftForStorage,
  shouldShowNonRequestMessage,
} from "@/lib/draft";
import { applyApprovedPatches, type BriefSnapshot } from "@/lib/patch";
import { DEFAULT_SAMPLE_TEXT } from "@/lib/samples";
import {
  AnalyseResponseSchema,
  Analysis,
  AnalysisItem,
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
  QUESTION_PRIORITIES,
  QuestionPriority,
  VerifiedPatchProposal,
} from "@/lib/schema";

export default function HomePage() {
  const [inputText, setInputText] = useState("");
  const [analysedText, setAnalysedText] = useState("");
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
  const [undoStack, setUndoStack] = useState<BriefSnapshot[]>([]);
  const [analysisVersion, setAnalysisVersion] = useState(0);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const restored = restoreDraftFromStorage(
        window.localStorage.getItem(DRAFT_STORAGE_KEY)
      );
      setInputText(restored.inputText);
      setAnalysedText(restored.analysedText);
      setAnalysis(restored.analysis);
      setSource(restored.source);
      setFallbackReason(restored.fallbackReason);
      setEditableBrief(restored.editableBrief);
      setEditableQuestions(restored.editableQuestions);
    } catch {
      // Ignore storage access errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const serialized = serializeDraftForStorage({
      inputText,
      analysedText,
      analysis,
      source,
      fallbackReason,
      editableBrief,
      editableQuestions,
    });
    try {
      if (serialized === null) {
        window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      } else {
        window.localStorage.setItem(DRAFT_STORAGE_KEY, serialized);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [
    hydrated,
    inputText,
    analysedText,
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
      if (textToAnalyse.length === 0) {
        setAnalysedText("");
        setAnalysis(null);
        setSource(null);
        setFallbackReason(null);
        setEditableBrief(null);
        setEditableQuestions([]);
        setUndoStack([]);
      }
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
      setAnalysedText(textToAnalyse);
      setAnalysis(validated.result);
      setSource(validated.source);
      setFallbackReason(validated.fallback_reason ?? null);
      setEditableBrief(buildInitialEditableBrief(validated.result));
      setEditableQuestions(validated.result.client_questions);
      setUndoStack([]);
      setAnalysisVersion((v) => v + 1);
    } catch {
      setErrorMessage("Could not reach the analysis endpoint. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function handleInputChange(nextValue: string) {
    setInputText(nextValue);
    if (nextValue.trim().length === 0) {
      setAnalysedText("");
      setAnalysis(null);
      setSource(null);
      setFallbackReason(null);
      setEditableBrief(null);
      setEditableQuestions([]);
      setUndoStack([]);
      setErrorMessage(null);
      setCopiedTarget(null);
    }
  }

  function handleLoadSampleText(sampleText: string) {
    setInputText(sampleText);
    setAnalysedText("");
    setAnalysis(null);
    setSource(null);
    setFallbackReason(null);
    setEditableBrief(null);
    setEditableQuestions([]);
    setUndoStack([]);
    setErrorMessage(null);
    setCopiedTarget(null);
  }

  function handleTrySample() {
    handleLoadSampleText(DEFAULT_SAMPLE_TEXT);
  }

  function handleClearAll() {
    setInputText("");
    setAnalysedText("");
    setAnalysis(null);
    setSource(null);
    setFallbackReason(null);
    setEditableBrief(null);
    setEditableQuestions([]);
    setUndoStack([]);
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

  function updateItem(
    id: string,
    patch: Partial<Pick<AnalysisItem, "summary" | "status">>
  ) {
    if (!analysis) return;
    setAnalysis({
      ...analysis,
      items: analysis.items.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    });
  }

  function updateBriefField(field: keyof EditableBrief, value: string) {
    if (!editableBrief) return;
    setEditableBrief({
      ...editableBrief,
      [field]: value,
    });
  }

  function updateQuestion(
    index: number,
    patch: Partial<Pick<ClientQuestion, "question" | "priority">>
  ) {
    setEditableQuestions((prev) =>
      prev.map((q, i) => (i === index ? { ...q, ...patch } : q))
    );
  }

  function handleApplyApprovedPatches(
    proposals: VerifiedPatchProposal[],
    approvedIds: string[]
  ) {
    if (!analysis || !editableBrief) return;
    const {
      nextBrief,
      nextChecklist,
      nextItems,
      nextQuestions,
      snapshot,
      appliedCount,
    } = applyApprovedPatches({
      currentBrief: editableBrief,
      checklist: analysis.decision_checklist,
      items: analysis.items,
      questions: editableQuestions,
      proposals,
      approvedIds,
    });

    if (appliedCount === 0) return;

    setUndoStack((prev) => [...prev, snapshot]);
    setEditableBrief(nextBrief);
    setEditableQuestions(nextQuestions);
    setAnalysis({
      ...analysis,
      decision_checklist: nextChecklist,
      items: nextItems,
    });
  }

  function handleUndoLastPatch() {
    if (!analysis || undoStack.length === 0) return;
    const lastSnapshot = undoStack[undoStack.length - 1]!;
    setUndoStack((prev) => prev.slice(0, -1));
    setEditableBrief(lastSnapshot.brief);
    setEditableQuestions(lastSnapshot.questions);
    setAnalysis({
      ...analysis,
      decision_checklist: lastSnapshot.checklist,
      items: lastSnapshot.items,
    });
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

  const checklistCounts = analysis
    ? CHECKLIST_KEYS.reduce(
        (acc, key) => {
          acc[analysis.decision_checklist[key]] += 1;
          return acc;
        },
        {
          Confirmed: 0,
          Unclear: 0,
          Missing: 0,
          "Needs manual check": 0,
        } as Record<ItemStatus, number>
      )
    : null;

  const checklistChipStyle: Record<ItemStatus, string> = {
    Confirmed:
      "border-[var(--confirmed-border)] bg-[var(--confirmed-bg)]/35",
    Unclear: "border-[var(--unclear-border)] bg-[var(--unclear-bg)]/35",
    Missing: "border-[var(--missing-border)] bg-[var(--missing-bg)]/35",
    "Needs manual check":
      "border-[var(--manual-border)] bg-[var(--manual-bg)]/35",
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardCheck
              className="h-6 w-6 text-[var(--accent)]"
              aria-hidden="true"
            />
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              BriefReady
            </h1>
          </div>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Turn one vague client message into verified scope, an 8-point
            checklist, and prioritised client questions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTrySample}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-page)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <span>Try sample</span>
          </button>
          <button
            type="button"
            onClick={handleClearAll}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-page)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-50"
          >
            <RotateCcw className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            <span>Clear all</span>
          </button>
        </div>
      </header>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        {/* Left Pane: Original Request & Verified Highlights */}
        <section
          aria-labelledby="request-heading"
          className="flex flex-col gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xs lg:sticky lg:top-6"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="request-heading"
              className="text-base font-semibold text-[var(--text-primary)]"
            >
              Original Client Request
            </h2>
            <span className="text-xs font-medium text-[var(--text-muted)]">
              {trimmedLength} / {MAX_INPUT_LENGTH} chars
            </span>
          </div>

          <div
            role="note"
            className="flex items-start gap-2 rounded-lg border border-[var(--manual-border)] bg-[var(--manual-bg)] p-3 text-xs text-[var(--manual-text)]"
          >
            <ShieldAlert
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <p>
              <strong>Privacy notice:</strong> This app uses a free AI tier.
              Remove client names, emails, phone numbers, and confidential or
              NDA details before pasting. Drafts stay in your browser only.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAnalyse();
            }}
            className="flex flex-col gap-4"
          >
            <div className="space-y-2">
              <label
                htmlFor="client-request-input"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                Paste the client&apos;s message ({MIN_INPUT_LENGTH}–
                {MAX_INPUT_LENGTH} characters)
              </label>
              <textarea
                id="client-request-input"
                rows={7}
                value={inputText}
                onChange={(e) => handleInputChange(e.target.value)}
                placeholder="Paste a WhatsApp, email, or chat message from a client..."
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[var(--missing-border)] bg-[var(--missing-bg)] p-3 text-sm text-[var(--missing-text)]"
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
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-white hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 disabled:opacity-60"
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

          {analysis && analysis.is_valid_request && analysedText && (
            <HighlightedSourcePane
              analysedText={analysedText}
              items={analysis.items}
              vagueTerms={analysis.vague_terms}
              isStale={inputText.trim() !== analysedText.trim()}
            />
          )}
        </section>

        {/* Right Pane: Structured Review, Editable Brief & Questions */}
        <section
          aria-labelledby="review-heading"
          className="flex flex-col gap-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-4">
            <h2
              id="review-heading"
              className="text-base font-semibold text-[var(--text-primary)]"
            >
              Structured Review &amp; Editable Brief
            </h2>

            {analysis && analysis.is_valid_request && editableBrief && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy("brief")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-page)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  {copiedTarget === "brief" ? (
                    <>
                      <Check
                        className="h-3.5 w-3.5 text-[var(--confirmed-text)]"
                        aria-hidden="true"
                      />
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
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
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
              className="flex items-start gap-2 rounded-lg border border-[var(--manual-border)] bg-[var(--manual-bg)] p-3 text-xs text-[var(--manual-text)]"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-medium">
                  AI is temporarily busy; showing rule-based review (no items
                  auto-confirmed).
                </p>
                {fallbackReason && (
                  <p className="mt-0.5">Reason: {fallbackReason}</p>
                )}
              </div>
            </div>
          )}

          {loading && (
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-page)] py-14 text-sm text-[var(--text-muted)]">
              <Loader2
                className="h-5 w-5 animate-spin text-[var(--accent)]"
                aria-hidden="true"
              />
              <span>
                Verifying quotes and checking 8 mandatory scope decisions...
              </span>
            </div>
          )}

          {!loading &&
            (!analysis ||
              (inputText.trim().length === 0 && !analysis.is_valid_request)) && (
              <EmptyStatePanel
                onSelectSample={handleLoadSampleText}
                disabled={loading}
              />
            )}

          {shouldShowNonRequestMessage({
            loading,
            analysis,
            inputText,
            analysedText,
          }) && (
            <div
              role="status"
              className="rounded-lg border border-[var(--missing-border)] bg-[var(--missing-bg)] p-4 text-sm text-[var(--missing-text)]"
            >
              <p className="font-semibold">
                This does not look like a project request.
              </p>
              <p className="mt-1">
                Please paste a message describing something to build, design, or
                deliver (for example, a website, app, logo, or feature request).
              </p>
            </div>
          )}

          {!loading &&
            analysis &&
            analysis.is_valid_request &&
            editableBrief &&
            checklistCounts && (
              <div className="space-y-6">
                {/* Summary Strip & Jump Links */}
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--confirmed-border)] bg-[var(--confirmed-bg)] px-2 py-0.5 font-medium text-[var(--confirmed-text)]">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{checklistCounts.Confirmed} Confirmed</span>
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--unclear-border)] bg-[var(--unclear-bg)] px-2 py-0.5 font-medium text-[var(--unclear-text)]">
                      <AlertTriangle
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      <span>{checklistCounts.Unclear} Unclear</span>
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--missing-border)] bg-[var(--missing-bg)] px-2 py-0.5 font-medium text-[var(--missing-text)]">
                      <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{checklistCounts.Missing} Missing</span>
                    </span>
                    {checklistCounts["Needs manual check"] > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--manual-border)] bg-[var(--manual-bg)] px-2 py-0.5 font-medium text-[var(--manual-text)]">
                        <ShieldAlert
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>
                          {checklistCounts["Needs manual check"]} Needs check
                        </span>
                      </span>
                    )}
                  </div>

                  <nav
                    aria-label="Review sections"
                    className="flex flex-wrap gap-3 text-xs font-medium text-[var(--accent)]"
                  >
                    <a
                      href="#section-checklist"
                      className="underline decoration-[var(--border-subtle)] underline-offset-2 hover:text-[var(--accent-hover)]"
                    >
                      Checklist
                    </a>
                    <a
                      href="#section-items"
                      className="underline decoration-[var(--border-subtle)] underline-offset-2 hover:text-[var(--accent-hover)]"
                    >
                      Items
                    </a>
                    {analysis.tensions.length > 0 && (
                      <a
                        href="#section-tensions"
                        className="underline decoration-[var(--border-subtle)] underline-offset-2 hover:text-[var(--accent-hover)]"
                      >
                        Tensions ({analysis.tensions.length})
                      </a>
                    )}
                    <a
                      href="#section-brief"
                      className="underline decoration-[var(--border-subtle)] underline-offset-2 hover:text-[var(--accent-hover)]"
                    >
                      Brief
                    </a>
                    <a
                      href="#section-questions"
                      className="underline decoration-[var(--border-subtle)] underline-offset-2 hover:text-[var(--accent-hover)]"
                    >
                      Questions ({editableQuestions.length})
                    </a>
                    <a
                      href="#section-patcher"
                      className="underline decoration-[var(--border-subtle)] underline-offset-2 hover:text-[var(--accent-hover)]"
                    >
                      Reply Patcher
                    </a>
                  </nav>
                </div>

                {/* 8-Point Decision Checklist */}
                <div id="section-checklist">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    8-Point Decision Checklist
                  </h3>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {CHECKLIST_KEYS.map((key) => {
                      const status = analysis.decision_checklist[key];
                      return (
                        <div
                          key={key}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 shadow-xs ${checklistChipStyle[status]}`}
                        >
                          <div className="min-w-0">
                            <label
                              htmlFor={`checklist-${key}`}
                              className="block text-xs font-medium text-[var(--text-primary)]"
                            >
                              {CHECKLIST_LABELS[key]}
                            </label>
                            <div className="mt-1">
                              <StatusBadge status={status} />
                            </div>
                          </div>
                          <select
                            id={`checklist-${key}`}
                            aria-label={`${CHECKLIST_LABELS[key]} status`}
                            value={status}
                            onChange={(e) =>
                              updateChecklistStatus(
                                key,
                                e.target.value as ItemStatus
                              )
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
                      );
                    })}
                  </div>
                </div>

                {/* Extracted Items (Editable) */}
                <div id="section-items">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      Extracted Items ({analysis.items.length})
                    </h3>
                    <span className="text-xs text-[var(--text-muted)]">
                      Editable — check summaries against quotes
                    </span>
                  </div>
                  <ReviewItemsList
                    items={analysis.items}
                    onUpdateItem={updateItem}
                  />
                </div>

                {/* Possible Tensions */}
                <TensionsPanel tensions={analysis.tensions} />

                {/* Vague Terms */}
                {analysis.vague_terms.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      Flagged Vague Terms ({analysis.vague_terms.length})
                    </h3>
                    <ul className="mt-2 space-y-2">
                      {analysis.vague_terms.map((vague, index) => (
                        <li
                          key={`${vague.term}-${index}`}
                          className="flex items-start gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--vague-bg)]/45 px-3 py-2 text-xs text-[var(--vague-text)]"
                        >
                          <Sparkles
                            className="mt-0.5 h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            <strong className="rounded bg-[var(--vague-bg)] px-1 py-0.5">
                              &ldquo;{vague.term}&rdquo;
                            </strong>{" "}
                            — {vague.why_vague}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Editable Brief */}
                <div id="section-brief">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Editable Draft Brief (open fields marked &ldquo;
                    {OPEN_FIELD_VALUE}&rdquo;)
                  </h3>
                  <div className="mt-2 space-y-4">
                    <div>
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="brief-deliverable"
                          className="block text-xs font-medium text-[var(--text-primary)]"
                        >
                          Deliverable
                        </label>
                        {editableBrief.deliverable.trim() ===
                          OPEN_FIELD_VALUE && (
                          <span className="text-[11px] font-medium text-[var(--missing-text)]">
                            Open
                          </span>
                        )}
                      </div>
                      <input
                        id="brief-deliverable"
                        type="text"
                        value={editableBrief.deliverable}
                        onChange={(e) =>
                          updateBriefField("deliverable", e.target.value)
                        }
                        className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                      />
                    </div>

                    {CHECKLIST_KEYS.map((key) => (
                      <div key={key}>
                        <div className="flex items-center justify-between">
                          <label
                            htmlFor={`brief-${key}`}
                            className="block text-xs font-medium text-[var(--text-primary)]"
                          >
                            {CHECKLIST_LABELS[key]}
                          </label>
                          {editableBrief[key].trim() === OPEN_FIELD_VALUE && (
                            <span className="text-[11px] font-medium text-[var(--missing-text)]">
                              Open
                            </span>
                          )}
                        </div>
                        <input
                          id={`brief-${key}`}
                          type="text"
                          value={editableBrief[key]}
                          onChange={(e) => updateBriefField(key, e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                        />
                      </div>
                    ))}

                    <div>
                      <label
                        htmlFor="brief-notes"
                        className="block text-xs font-medium text-[var(--text-primary)]"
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
                        className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                      />
                    </div>
                  </div>
                </div>

                {/* Prioritised Client Questions */}
                <div id="section-questions">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Prioritised Client Questions ({editableQuestions.length} / 7)
                  </h3>
                  {editableQuestions.length === 0 ? (
                    <p className="mt-2 text-xs text-[var(--text-muted)]">
                      No open questions.
                    </p>
                  ) : (
                    <ol className="mt-2 space-y-2">
                      {editableQuestions.map((q, idx) => (
                        <li
                          key={`${q.category}-${idx}`}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-xs"
                        >
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[var(--text-primary)]">
                              #{idx + 1} · {q.category}
                            </span>
                            <div className="flex items-center gap-2">
                              <label
                                htmlFor={`question-priority-${idx}`}
                                className="sr-only"
                              >
                                Priority for question {idx + 1}
                              </label>
                              <select
                                id={`question-priority-${idx}`}
                                value={q.priority}
                                onChange={(e) =>
                                  updateQuestion(idx, {
                                    priority: e.target
                                      .value as QuestionPriority,
                                  })
                                }
                                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-0.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                              >
                                {QUESTION_PRIORITIES.map((priority) => (
                                  <option key={priority} value={priority}>
                                    {priority}
                                  </option>
                                ))}
                              </select>
                            </div>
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
                              updateQuestion(idx, { question: e.target.value })
                            }
                            className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                          />
                        </li>
                      ))}
                    </ol>
                  )}
                </div>

                {/* Client Reply Patcher */}
                <ReplyPatcher
                  key={analysisVersion}
                  currentBrief={editableBrief}
                  checklist={analysis.decision_checklist}
                  canUndo={undoStack.length > 0}
                  onApplyApproved={handleApplyApprovedPatches}
                  onUndo={handleUndoLastPatch}
                />
              </div>
            )}
        </section>
      </div>
    </main>
  );
}
