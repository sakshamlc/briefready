# BriefReady

BriefReady turns an informal, vague client message (WhatsApp, Slack, or email) into a verified, editable project brief, an 8-point decision checklist, flagged vague terms, possible tensions, and prioritised client follow-up questions — with no login and no database.

Built by **Team Nexus (Saksham Laxman Chaudhari)** for **CodeCrafters India 2026 (Round 2)**.

- **Repository**: https://github.com/sakshamlc/briefready
- **Live App**: *(Add deployed Vercel URL after final push & incognito verification)*

---

## Core Idea: AI Reads, Code Decides

Instead of trusting an LLM to invent or write a final project brief on its own, BriefReady splits extraction from verification:

1. **AI Extracts (`POST /api/analyse`)**: Wraps the pasted request in `<client_request>` tags as untrusted data and calls Google Gemini (`gemini-3.5-flash-lite` via `@google/genai`) with structured JSON output (`responseMimeType: "application/json"` + `responseSchema`) and a 12-second timeout.
2. **TypeScript Code Verifies & Decides**:
   - Validates every payload strictly with **Zod**.
   - Normalizes case, whitespace, and curly quotes (`‘ ’ “ ”`) while keeping a character index map back to the original request (`lib/verify.ts`).
   - Strips any quote not found verbatim and sets that item's status to **`Needs manual check`**.
   - Runs a **sentence-level hedge guard**: if the sentence containing a verified quote includes `maybe`, `might`, or `probably` (whole words, case-insensitive), that item can never be `Confirmed` and is forced to **`Unclear`** (`Needs manual check` stays `Needs manual check`).
   - Enforces the **8-point decision checklist** (`pages`, `features`, `content`, `responsibilities`, `deadline`, `budget`, `hosting`, `definition_of_done`) in code from verified items + keyword hits (`Missing` when neither exists).
   - Flags subjective/vague words (`modern`, `simple`, `quickly`, `ASAP`, `soon`, `tight`, etc.).
   - Keeps **`possible_tension`** entries only when both cited quotes verify verbatim, and drops self-tensions.
   - Deduplicates and sorts **`client_questions`** (at most 7, `High` priority first, client perspective `"your..."`, guaranteeing `definition_of_done` when `Missing`, and `"What exactly do you want built?"` when no deliverable type is stated).
3. **Rule-Based Fallback**: On missing API key, 12s timeout, HTTP 429, 5xx, malformed JSON, or Zod failure, switches automatically to `lib/fallback.ts` with a visible amber banner. The fallback **never** returns `Confirmed`.
4. **Client Reply Patcher (`POST /api/patch`)**: After the client replies to follow-up questions, proposes `{ field, new_value, supporting_quote_from_reply }`, verifies each quote verbatim against the reply, flags hedged answers (`maybe`, `might`, `probably`, `perhaps`, `possibly`, `"not sure"`, `around`, `approximately`) as **`Unclear`**, shows conflicts against already-`Confirmed` items instead of applying them, applies only user-checked changes, records approved updates in Extracted Items (`from client reply`), removes answered questions for patched fields, and supports **Undo**.

---

## Working Features

- **No-login split-screen workspace**: Original request + verified quote/vague-word highlights on the left; structured review, editable brief, checklist, tensions, questions, and reply patcher on the right (stacked on mobile).
- **Try sample & Clear all**: One-click sample loader and full reset (including `localStorage` draft cleanup).
- **Input validation**: Enforces 20–10,000 characters on both client and server (`400` on invalid input), plus dedicated `not a project request` state (`is_valid_request: false`).
- **Editable review & copy**: Edit item summaries/statuses, 8-point checklist statuses, `"To be confirmed"` draft brief fields, notes, and client questions; **Copy brief** and **Copy questions** reflect all edits.
- **Accessible status indicators**: Every status badge renders both an icon and text label, never color alone.
- **Draft persistence**: Saves active drafts in browser `localStorage` only (no server database).

---

## Architecture

```text
app/
  page.tsx                  Split-screen & mobile-stacked review UI + localStorage drafts
  api/analyse/route.ts      POST /api/analyse (20-10,000 char Zod check, Gemini + fallback)
  api/patch/route.ts        POST /api/patch (reply quote verification, conflict check)
components/
  HighlightedSourcePane.tsx Lossless React span renderer (no raw HTML) for quotes & vague words
  ReviewItemsList.tsx       Editable extracted items with status badges & reply-source tag
  TensionsPanel.tsx         Possible-tension cards with two verified quotes
  ReplyPatcher.tsx          Approval checkboxes, conflict warnings, hedge warnings, undo
  StatusBadge.tsx           Icon + text status pills
lib/
  schema.ts                 Zod v4 schemas & TypeScript types
  verify.ts                 Text normalizer, original index map, quote verifier, sentence finder
  rules.ts                  Hedge guard, 8-point checklist, question coverage & deduplication
  tensions.ts               Deterministic tension detector & resolution question builder
  fallback.ts               No-AI deterministic analyzer (never marks Confirmed)
  patch.ts                  Reply proposal verification, conflict guard, apply & undo snapshots
  prompt.ts                 Untrusted-data prompts & @google/genai responseSchema definitions
  gemini.ts                 Server-only @google/genai wrapper with 12s AbortController timeout
  export.ts                 Brief & question text exporters reflecting user edits
  samples.ts                Default sample & 10 evaluation samples from docs/4-TEST-PLAN.md
tests/
  fallback.test.ts          Fallback & input validation tests
  verify.test.ts            Normalization, index mapping, sentence lookup & highlight span tests
  rules.test.ts             Quote rejection, hedge rule, 8-point checklist, question rules tests
  analyse.route.test.ts     Mocked Gemini /api/analyse success & all failure fallback tests
  tensions.test.ts          Possible-tension verification & fake-quote drop tests
  patch.test.ts             Reply patcher verification, conflict, approval, hedge & undo tests
  export.test.ts            Brief & question export tests with edits
  samples.test.ts           Deterministic checks across all 10 evaluation samples
```

---

## Local Setup

1. Clone the repository and install dependencies:
   ```powershell
   git clone https://github.com/sakshamlc/briefready.git
   cd briefready
   npm install
   ```
2. Create `.env.local` from `.env.example` (never commit `.env.local`):
   ```env
   GEMINI_API_KEY=your_google_ai_studio_key
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```
3. Run tests, typecheck, build, and dev server:
   ```powershell
   npm test
   npx tsc --noEmit
   npm run build
   npm run dev
   ```
4. Optional: evaluate all 10 samples against a running local or deployed server:
   ```powershell
   node scripts/eval-samples.mjs http://localhost:3000
   ```

---

## Privacy & Security

- **Free-tier data notice**: A visible warning above the input box advises users to remove client names, emails, phone numbers, and confidential/NDA details before pasting, since unpaid Gemini API usage may be subject to Google's free-tier terms.
- **Server-only secrets**: `GEMINI_API_KEY` and `GEMINI_MODEL` are read only in server routes (`runtime = "nodejs"`) and never exposed to the browser or committed to Git (`.env.local` is gitignored).
- **Untrusted input isolation**: User messages are wrapped in `<client_request>` / `<client_reply>` delimiters with explicit prompt-injection instructions, and rendered strictly as React text nodes (never `dangerouslySetInnerHTML`).
- **No database**: Briefs and drafts exist only in memory and browser `localStorage` (cleared via **Clear all**).

---

## Honest Limitations

- **A verified quote can still be summarised wrongly**: Verbatim quote matching proves the quoted words exist in the client's message—it does **not** prove the AI interpreted negations, sarcasm, or complex nuance accurately (for example, quoting `"no online payments"` and mis-summarising it). Mandatory side-by-side human review and inline editing remain essential.
- **Free-tier rate limits**: Under heavy load, Gemini's free tier may return HTTP 429 or time out after 12 seconds; BriefReady falls back automatically to rule-based analysis, which never marks any requirement `Confirmed`.
- **English-focused heuristics**: Keyword lists, vague-word rules, and hedge guards (`maybe`, `might`, `probably`, etc.) are currently English-only; Hinglish or regional-language requests rely primarily on Gemini extraction.
- **No multi-user sync or document export**: Drafts are stored locally in one browser (`localStorage`), and export is plain text/Markdown copy (no PDF/DOCX export yet).

---

## Libraries, Services & AI Assistance Disclosure

- **AI Coding & Planning Assistance**: **Antigravity**, **Claude**, and **Gemini** assisted with problem breakdown, architecture critique, code drafting, test writing, and documentation. All architecture decisions, code changes, test runs, and live verifications were reviewed and verified by **Saksham Laxman Chaudhari (Team Nexus)**.
- **External Services**: Google Gemini API (`gemini-3.5-flash-lite` via `@google/genai`), Vercel (hosting), GitHub (source repository).
- **Open-Source Libraries**: Next.js (15.x App Router), React (19.x), TypeScript (strict), Tailwind CSS (v4), Lucide React, Zod (v4), `@google/genai`, Vitest (v5). Standard Next.js App Router structure only; no pre-built project code.
