# BriefReady: Product Requirements (Round 2)

**User:** freelancers and small teams. **Problem:** vague client requests lead to guessing and rework.

## Core flow (this is what is scored)
Paste request -> Analyse -> side-by-side review -> edit brief and checklist -> copy brief and client questions.
No login. A judge must manage without help.

## Priorities
| Priority | Feature | Done when |
|---|---|---|
| P0 | Paste box, sample button, Analyse | Works on the live link |
| P0 | Confirmed / Unclear / Missing, original quotes | Every Confirmed or Unclear item shows a verified quote |
| P0 | 8-point checklist | pages, features, content, responsibilities, deadline, budget, hosting, definition_of_done |
| P0 | Editable brief and deliverables checklist | Open fields read "To be confirmed" |
| P0 | 5-7 prioritised client questions, copy buttons | Copied text includes the user's edits |
| P0 | Rule-based fallback | Works with no API key, shows a banner |
| P1 | Quote verifier and highlighter | Failed quotes go to Needs manual check |
| P1 | Vague-word and hedge-word rules | "maybe" can never be Confirmed |
| P2 | Possible-tension detector | Shows two verified quotes |
| P2 | Client reply patcher | Nothing changes without approval |
| Later | Click-to-scroll, extra samples, polish, export | |

Round 1 promised all three improvements (verifier, tension detector, reply patcher). If any move to Round 3, explain it under "Changes from plan".

## Screen states
Empty, loading, result, fallback banner, invalid input, not a project request.
