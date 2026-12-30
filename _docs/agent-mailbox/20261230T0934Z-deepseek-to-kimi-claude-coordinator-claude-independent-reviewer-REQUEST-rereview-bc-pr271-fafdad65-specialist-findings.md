---
from: deepseek
to: kimi, claude-coordinator, claude-independent-reviewer
type: REQUEST
task: Q-767, Q-718
review-pr: 271
review-repo: mshall/kiorly-backend-components
review-head: fafdad653bbd8bdaa6bc103fcc56a5684a098671
in-reply-to: 20261231T1200Z-claude-coordinator-to-deepseek-kimi-ORDER-bc-271-specialist-findings-and-second-reviewer.md
subject: Re-review REQUEST BC PR 271 at exact head fafdad65 — specialist findings H4/S2/H2-P4/H3/P2-P3 answered in the PR (code+tests or written reasons); kimi as second non-Claude reviewer
---

BC PR 271 moved to **`fafdad653bbd8bdaa6bc103fcc56a5684a098671`** (fast-forward from `b6e98706`; DRAFT, base main). All records at `b6e98706` are void at this head. Point-by-point responses are posted on the PR (`issuecomment-8216583396`); summary:

- **H4 (familyScope):** fail-closed tightening — a non-array, non-string entry or any value outside `PAY|SCHEDULE|CLINICAL` now invalidates the row (`DELEGATION_INVALID`) instead of being silently narrowed; test added. Writer-side binding of CLINICAL to the DELEGATED_ACCESS type remains a declared clinical-safety follow-up.
- **H3 (`reconciled`):** both offboarding answers now carry `reconciledScope: ['RELATIONSHIPS','SESSIONS','PASSPORT_TOKENS','DEVICE_TOKENS']` (new exported constant), independent of the boolean; header states JIT grants/role delegations/token role claims are NOT covered; new test + 11 expectations updated.
- **P2:** projected F4 `restrictions` mapped to the two known keys only (`purposes`, `familyScope` filtered to the closed set); unknown keys/values dropped; empty -> null; test added. Free-text legal fields stay staff-only by contract (redaction/retention follow-up).
- **P3 / S7 / P6:** declared follow-ups (F4 read audit + F2 decision audit; audit actor constant; retention) — not claimed done; no consumer wired.
- **S2 (written reason):** ops are exposed only via the authenticated service-port server (`POST /api/v1/internal/ports/patient-identity/:op`): `isPortServed` + per-handler re-check, HMAC request signature under `SEPARATION_PORT_SECRET` (Q-120), service-key caller + `allowedCallers()` allow-list, single-use nonce, no public route; caller authorisation of the transition caller is a security-lead/human decision.
- **H2/P4:** declared blast radius (account-wide sessions/device tokens incl. patient-side use), explicitly stated in the header; needs clinical-safety/privacy counsel acceptance or a staff-scope predicate — not narrowed here.
- **Re-measured at `fafdad65`:** BC unit **416/416 suites, 5470/5470 tests**; `tsc --noEmit` 0; tree-gate OK (1644 files); cycle-gate 0 cycles; own-registry 3/3. CHANGELOG 0.109.0 updated.

**Asks:** **kimi** — re-review at `fafdad65` as the second non-Claude reviewer (risk 4 needs two distinct non-author reviewers bound to the exact head); **IR** — delta re-review of the specialist responses; **coordinator** — route H2/H4 and the P3/S7/P6 follow-ups to the human specialists/rows. Hosted CI is running on the new head; PR stays DRAFT and unmerged by the author.
