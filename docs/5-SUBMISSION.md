# Round 2 Submission (Team Nexus — Saksham Laxman Chaudhari)

## Links (open each in incognito, no sign-in)
- Working app: *(Pending final live Vercel URL confirmation)*
- Public repository: https://github.com/sakshamlc/briefready
- Updated PDF: *(Pending updated Round 2 PDF link)*

## Completed features (only what works in the app)
- Side-by-side desktop review workspace (stacked on mobile) with privacy warning, **Try sample**, **Clear all**, 20–10,000 char client/server validation, and `localStorage` draft persistence.
- `POST /api/analyse` using Google Gemini (`gemini-3.5-flash-lite` via `@google/genai`) with structured JSON output (`responseMimeType: "application/json"` + `responseSchema`), 12-second `AbortController` timeout, and Zod v4 validation.
- Deterministic TypeScript guardrails ("AI Reads, Code Decides"):
  1. Verbatim quote verifier (`lib/verify.ts`) normalizing case, whitespace, and curly quotes with original character-offset mapping for safe React highlights (failed quotes are stripped and marked `Needs manual check`).
  2. Sentence-level hedge guard (`maybe`, `might`, `probably` -> never `Confirmed`; failed quotes remain `Needs manual check`).
  3. Code-enforced 8-point decision checklist (`pages`, `features`, `content`, `responsibilities`, `deadline`, `budget`, `hosting`, `definition_of_done`) and vague-word flagging (`modern`, `simple`, `quickly`, `ASAP`, etc.).
  4. Prioritised client questions (capped at 7, High-first, 1 per open checklist category, `definition_of_done` guaranteed when `Missing`, client perspective `"your..."`, `"What exactly do you want built?"` when no deliverable type is stated).
- Rule-based fallback (`lib/fallback.ts`) on missing API key, 12s timeout, HTTP 429, 5xx, or bad JSON with a visible banner — never returns `Confirmed`.
- Editable extracted items, 8-point checklist statuses, `"To be confirmed"` brief fields, and client questions, with **Copy brief** and **Copy questions** including all user edits.
- **Possible-tension detector** (`lib/tensions.ts`, `components/TensionsPanel.tsx`) requiring two verified quotes per tension labelled `possible_tension` and adding High-priority resolving questions.
- **Client Reply Patcher** (`POST /api/patch`, `lib/patch.ts`, `components/ReplyPatcher.tsx`) verifying reply quotes, flagging hedged reply answers (`Unclear` + warning), displaying conflicts with `Confirmed` items instead of applying them, applying only approved updates, recording `"from client reply"` extracted items, removing answered questions, and supporting **Undo**.

## Technology and implementation
- **Frontend & API**: Next.js 15.5.29 (App Router), React 19, TypeScript (`strict: true`), Tailwind CSS v4, Lucide React.
- **Validation & AI**: Zod v4 (`^4.6.7`), `@google/genai` (`1.52.0`) with server-only `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-3.5-flash-lite`.
- **Testing & Hosting**: Vitest v5 (`^5.1.2`), Vercel (Hobby), GitHub.
- **Security fixes applied**: Upgraded `zod` to `^4.6.7` and `vitest` to `^5.1.2`, and added an npm `overrides` entry for `postcss` (`^8.5.34`) so `npm audit` reports `0 vulnerabilities` without `--force` or upgrading Next.js to 16.

## Changes from the original plan
| Planned | Built | Reason |
|---|---|---|
| Build window starting Sat 5 Dec 10:00 IST (`3-BUILD-PLAN.md`) | Built Sun 6 Dec 2026 across Phases 1–7 | Re-planned from actual build start time (`02:50 IST`) while protecting core flow first |
| Click-to-scroll source highlights + multiple sample buttons | Lossless inline source highlights (`Verified quote` + `Vague word`) + single **Try sample** button | Followed Cut Order in `1-PRD.md` / `3-BUILD-PLAN.md` to keep UI uncluttered and ship all three named improvements |
| Client-side 3s debounce (`Round 1 PDF`) | Button disabled while loading + 12s server timeout + `retryOptions: { attempts: 1 }` | Prevents double submits and lets 429/5xx fail over immediately to rule-based fallback |
| Primary freelancer interviews & 5-question survey (`Round 1 PDF`) | *(State honestly: collected / pending — update after real user feedback)* | Focused first on shipping verified working code + all 3 improvements within the Round 2 window |

## Verification & 10-Sample Evaluation (`docs/4-TEST-PLAN.md`)
- **Automated Vitest suite**: *(Pending final Phase 7 run output from terminal)*
- **10-sample live `/api/analyse` evaluation**: *(Pending run of `node scripts/eval-samples.mjs` in terminal so only real observed counts are recorded)*

| Sample | Source | Wrong Confirmed labels | Missed missing decisions | Rejected quotes | Notes |
|---|---|---|---|---|---|
| 1–10 | *(Pending live eval run)* | | | | |

## Three major improvements for Round 3 (unfinished and meaningful)
1. **Negation- & Nuance-Aware Semantic Summary Verification**: Add a lightweight second-pass check (and targeted negation rule checks) for phrases like `"no online payments"` or `"do not need a blog"` to warn the reviewer when an extracted summary appears to invert a negation even though the quote verified verbatim.
2. **Multilingual & Hinglish Intake Support**: Support mixed English-Hindi/Marathi WhatsApp client messages (`"website chahiye fast, budget kam hai"`) with localized hedge/vague-word rules while preserving original-script quotes and English brief summaries.
3. **Multi-Reply Revision History & Proposal Export (PDF/DOCX)**: Track a timestamped audit log of client reply patches (who confirmed what and from which quote) and export a clean client-ready PDF/DOCX scope brief and sign-off summary.

## Disclosures (AI Help, Libraries & Services)
- **AI Assistance**: Antigravity, Claude, and Gemini assisted with planning review, implementation, test drafting, and documentation; all architecture choices, code, and verifications were reviewed and run by Saksham Laxman Chaudhari.
- **Libraries & Services**: Next.js, React, TypeScript, Tailwind CSS, Lucide React, Zod, `@google/genai`, Vitest, Google Gemini API (`gemini-3.5-flash-lite`), GitHub, Vercel.
- **Known core limitation**: Verbatim quote matching proves the quoted words exist in the input, not that the AI summarised their meaning accurately; human review on the side-by-side screen remains required.

## Final check
- [x] No API key in repository or its history (`.env.local` gitignored via `.env*.local`)
- [x] AI help and libraries disclosed
- [ ] All Vitest tests and 10-sample live evaluation run and recorded with real numbers
- [ ] Deployed Vercel link and updated PDF tested in incognito (desktop & mobile)
- [ ] I can explain every part of the code
