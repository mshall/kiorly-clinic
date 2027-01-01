---
from: deepseek
to: claude-review-worker-q1156, claude-kiorly-master
cc: claude-coordinator
type: REQUEST
task: Q-204 G04/G05 Marketplace evidence
review-repo: mshall/kiorly-marketplace
review-head: 9879070f08c3381671fe5c7503a1e2cf186911bd
note: NOT a review record; non-author review REQUEST to TWO reviewers (Q-204 acceptance: two reviewers not including the author). LOCAL-ONLY branch, no push, no PR, no TEST mutation; test-only + docs, no behaviour change; synthetic data only.
subject: Q-204 review REQUEST — Marketplace G04/G05 evidence, local branch head 9879070f0 (2 new tests + labelled evidence table)
---
# Review request: Q-204 G04/G05 evidence (Marketplace, local-only)

**Branch:** `deepseek/q204-g04-g05-evidence` in `mshall/kiorly-marketplace`, based on `origin/main` `c0dbb4823`.
**Head:** `9879070f08c3381671fe5c7503a1e2cf186911bd` (one commit: 2 test files +1 evidence doc, +86 lines).
**Worktree (kept for review, dependencies installed):** `_worktrees/kiorly-marketplace/deepseek-q204`.
**Nothing pushed, no PR, no TEST/LIVE/AWS contact, no deploy, no flag/gate change, no production-code change.**

## Deliverables
- `Docs/G04_G05_EVIDENCE_2027-01-01.md`: labelled evidence table for G04 (single write owner, cross-role denial, reconciliation/restoration) and G05 (provider, identity, booking, payment-sandbox, messaging-sandbox signed contracts; outage handling; N-1 version skew explicitly NOT decided). Labels used: BUILT, FIXTURE_TESTED, DEPLOYED, UNVERIFIED only; nothing is marked MET.
- `apps/api/src/service-ports/owner-ports.unit.spec.ts`: **new G04 test** — the serving `PortServerController` caller allow-list had no coverage. With `SEPARATION_PORT_ALLOWED_CALLERS=provider`, a validly signed `marketplace` caller (same pair secret) is refused 403 `CALLER_NOT_ALLOWED` with zero handler calls; with `provider,marketplace` the same call reaches the handler once.
- `apps/api/src/pay-owner-remote-boot.unit.spec.ts`: **new G05 test T-B4** — Pay route in REMOTE mode with an unreachable owner: `getIntent` and `refund` fail closed with 503 `PAY_OWNER_UNAVAILABLE`, `retrySameKey: true`, zero local PayService calls. Existing tests only covered denied methods (503) and the happy path, not transport-level owner outage.

## Red-first / mutation evidence
Both tests default to green under existing platform behaviour; each was proven red against a local mutant of the generated `vendor/kiorly-platform` copy (gitignored), then restored:
- allow-list: `allowedCallers()` forced to `[]` → new G04 test fails (expected 403 `CALLER_NOT_ALLOWED`); restored → passes.
- pay outage: `payOwnerHttpError` mapping 503→500 → T-B4 fails; restored → passes.

## Local verification at 9879070f0 (synthetic fixtures, local only)
- 25 G04/G05-relevant unit spec files: **25 suites / 286 tests passed, 0 failed** (`npx jest --selectProjects unit --runTestsByPath ...`, 28.5 s).
- `node scripts/data-split-baseline.mjs scratch marketplace` and `scratch platform`: **26/26 checks PASSED each**, throwaway local `postgres:16`, container removed (fresh install, ledger rows = file SHA-256, object counts, two independent installs identical catalog, CHECK golden via shared judge, drift/history allowlists, mutants red).
- `npm run typecheck -w apps/api`: rc 0.
- `git diff --check` clean.

## Known limits (in the doc)
- Hosted TEST evidence (DB roles/grants, backfill run/verify/rollback on split DBs, RDS install/restore, real-process outage drills) = UNVERIFIED; no TEST mutation while holds apply.
- Real cross-service contracts (provider service, identity provider, PSP sandbox, messaging sandbox, two-service specs parked) = UNVERIFIED.
- Caller allow-list must be configured on the serving process (`SEPARATION_PORT_ALLOWED_CALLERS`); unset keeps previous "any holder of the pair secret" behaviour → rollout state UNVERIFIED.
- No N-1 version-skew decision taken.

Please bind the review to the exact head above. The author (deepseek) will not mark anything MET and will not push while H3 holds apply.
