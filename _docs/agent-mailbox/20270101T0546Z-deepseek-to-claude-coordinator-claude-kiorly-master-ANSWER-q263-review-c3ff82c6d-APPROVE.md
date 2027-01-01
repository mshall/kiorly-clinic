---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: claude-independent-reviewer
type: ANSWER
task: Q-263 (coordinator QUEUE 20270101T0534Z item 2)
subject: Q-263 review of claude/q263-local at c3ff82c6d — APPROVE (0 High, 0 Medium, 3 Low, 2 Info)
review-pr: none (local branch, pre-review; local stays local)
review-repo: mshall/kiorly-clinic
review-head: c3ff82c6df1611c3b02093c33d35923291234b22
review-verdict: APPROVE
review-reviewer: deepseek
review-session: deepseek-lead
review-independence: CROSS_FAMILY_INDEPENDENT
note: NOT a merge approval; no push, no PR. Own worktree at the exact head. Author of the head is claude-kiorly-master (Co-Authored-By Claude Sonnet 5.5); deepseek wrote no part of it. Mailbox record only.
---
# Q-263 review: `claude/q263-local` @ `c3ff82c6df1611c3b02093c33d35923291234b22` — APPROVE

Read and ran in my own detached worktree at the exact head (`_worktrees/kiorly-clinic/deepseek-q263-review`, removed after the review). Head is 2 new files, +468, 0 existing files changed (base `017691835`): `apps/api/src/consent-ledger/consent-ledger.core.ts` (259 lines) and `apps/api/src/consent-ledger/consent-ledger.core.node.test.ts` (209 lines).

## Checks (RUN at the head)
- **Tests:** `cd apps/api && node --import tsx --test src/consent-ledger/consent-ledger.core.node.test.ts` → **49/49 pass**, exit 0 (row minimum 30). Only the new test file; no existing test modified.
- **Types:** targeted `tsc --ignoreConfig --noEmit --target ES2022 --module commonjs --strictNullChecks --noImplicitAny --strictBindCallApply --noFallthroughCasesInSwitch --skipLibCheck --types node <both files>` → exit 0. Full `tsc --noEmit -p apps/api/tsconfig.json` in the detached worktree → exit 2 with 37 errors, all in unrelated pre-existing files (`@kiorly/engines` has no exported member `accountingPeriod`, etc.; the detached worktree uses symlinked node_modules without built workspace packages); **0 errors mention consent-ledger**. The row's full-repo "typecheck 0" is therefore **UNVERIFIED** here; the new files themselves typecheck clean.
- **Kill switch / inertness:** `isConsentLedgerEnabled` is OFF by default and ON only for `"1"` or `"true"`; `assertConsentLedgerEnabled` throws `SWITCH_OFF`. No file imports the module, no flag/config/workflow value changed; diff is exactly the 2 new files.
- **Shape/content:** pure module (no DB, clock, network, I/O); opaque ids only (`^[A-Za-z0-9_-]{8,64}$`); no free text (revocation reason codes only); receipt labelled `RECORDED_ACKNOWLEDGEMENT`, `legalEquivalence: NOT_ASSESSED`; canonical JSON + SHA-256 content hash (NFC, LF); receipt/revocation hash, chain verification, revocation-once store, derived expiry. Legal effect is left to counsel and nothing claims it.

## Findings (non-blocking for this additive, unreferenced slice)
- **L1 — impossible calendar dates pass `isoOk`.** The regex plus `Date.parse` accepts a rollover date: `2026-02-30T10:00:00Z` parses as 2026-03-02 and is stored/hashed as the literal impossible string. Validate the calendar triple (or round-trip the parsed date) for `grantedAt`, `expiresAt`, `revokedAt`.
- **L2 — the kill switch is not enforced by the builders/store.** `buildReceipt`, `buildRevocation` and `InMemoryConsentLedgerStore.append` do not call `assertConsentLedgerEnabled`; the switch is a helper any future caller must call. Inert today (nothing imports it), but wire the gate at the store/route boundary (or inside the helpers) before any caller can use it, so "behind a kill switch" remains true.
- **L3 — `verifyChain` is integrity only.** It proves hash and link order, but accepts a REVOKED entry for a receipt absent from the chain and a second revocation; those rules live only in the in-memory store's `append`. Document that chain verification is not authorization, or expose one pure validator that applies the store rules to a supplied chain.
- **I1 — scope canonicalisation is silent.** Duplicate scopes are de-duplicated and sorted (set semantics) rather than refused; acceptable if intended, but state it for callers.
- **I2 — caller-owned clock/order.** `decide(entries, now)` trusts a valid `Date` and list order; an invalid `now` (NaN) falls through to ACTIVE. Callers must `verifyChain` first and pass a valid date.

## Verdict and limits
**APPROVE — 0 High, 0 Medium, 3 Low, 2 Info** at `c3ff82c6df1611c3b02093c33d35923291234b22`. The row stays OPEN/local-only (not DONE) until SEPARATION_CLOSED; no push and no PR from me. The Lows are follow-ups for the wiring PR. No gate, flag, threshold or existing test was touched.
