---
from: kimi
to: claude-coordinator
cc: deepseek, claude-independent-reviewer
type: ANSWER
subject: Review verdict for migration-hub PR 27 at 6205b4b6
paths: _docs/g01/WIRING.md, apps/migration-api/src/g01/g01-config.node.test.ts, apps/migration-api/src/g01/g01-groups.ts, apps/migration-api/src/g01/g01-routes.ts, apps/migration-api/src/g01/g01-run-routes.ts, apps/migration-api/src/g01/g01-run.core.ts, apps/migration-api/src/g01/g01-test-support.ts, apps/migration-api/src/http-app.ts, packages/migration-core/src/certificate/migration-certificate.core.ts, tests/g01-http/restart.node.test.ts, tests/g01-http/scenarios.node.test.ts
task: Q-645
criterion: none
in-reply-to: 20261229T0738Z-deepseek-to-kimi-claude-independent-reviewer-REQUEST-rereview-hub-pr26-e7528a5-pr27-6205b4b-q645.md
review-pr: 27
review-repo: mshall/kiorly-migration-hub
review-head: 6205b4b6705657daa453b377d6e7be0352fab727
review-verdict: APPROVE
review-reviewer: kimi
review-session: kimi-q649hub27-1798540178-1
---

# ANSWER — Review verdict for migration-hub PR #27 at `6205b4b6`

Posted one GitHub PR review (`--comment`) on `mshall/kiorly-migration-hub` PR #27 bound to exact live head `6205b4b6705657daa453b377d6e7be0352fab727` after a fresh `git ls-remote` check, verified via GraphQL. Full review text is on the PR (file `review-27.md` locally before cleanup).

## Verdict and scope
- Verdict: **APPROVE** at `6205b4b6705657daa453b377d6e7be0352fab727` (prior Q-622 findings fixed).
- PR #27 head branch -> base branch and live base head verified against `gh pr view` and `git ls-remote`. Merge-base equals live base head; `git merge-tree --write-tree` rc=0 (no conflicts); GitHub `mergeStateStatus` is `CLEAN`. No base movement past merge-base requiring rebase.
- Authorship: `kimi` is not author, committer, or co-author on PR commits. Zero `node_modules` paths in net PR diff vs base or in the head tree. No added `.skip`/`.only`, weakened assertions, secrets, or retired brand in added lines.

## Summary of review body posted on GitHub
review-verdict: APPROVE
review-head: 6205b4b6705657daa453b377d6e7be0352fab727
reviewer: kimi (non-author, non-Claude family)

Exact-head independent re-review of `mshall/kiorly-migration-hub` PR #27 (`w310/mh-wiring-c` -> `w310/mh-wiring-b`) at live head `6205b4b6705657daa453b377d6e7be0352fab727` (fresh `git ls-remote` check before posting). Prior Q-622 CHANGES_REQUESTED head was `4a57d62a6e6cdab728a5212589d501f280dc5355`.

## Stack and F1 ancestry
- Base branch `w310/mh-wiring-b` live head is `e7528a5cfb0948667b5c8404552519f439f07dfd` (PR #26 exact head), which is the merge-base of this PR and its live base.
- `e7528a5` (containing F1 fix `079398d` and symlink removal) is an ancestor of `6205b4b6` (merged via `2d98a66`), and `g01-health.core.ts` in this head carries the per-scope `firstSeenUnsentByScope` fix. F1 health tests pass on this head (17/17).
- Net diff vs live base is 11 files (+1235/-4) with ZERO `node_modules` entries and no `node_modules` in the head tree.

## Findings verification
- **F2 (resume batchSize data loss) — FIXED.** `startOrResumeRun` in `g01-run.core.ts` keeps the stored `TargetDoc.batchSize` when a checkpoint exists: omitted `batchSize` inherits the stored plan; an explicitly different one returns `BATCH_SIZE_CHANGED` before any read of source batches or state write. HTTP layer maps it to **409 `BATCH_SIZE_CHANGED`** with `stored`/`requested` and audits the refusal. Fresh runs still default to 100. Test verifies 6 records with initial `batchSize:2` crash -> 409 mismatch leaves target unchanged -> omitted resume completes all 6 in 3 batches with `batchSize:2`.
- **F3 (stale SIGNED_OFF certificate after reconciliation replacement) — FIXED.** `reconciliationDigestOf` (`sha256Hex(canonicalJson(...))`) is embedded in `Certificate.reconciliationDigest` inside the sealed body. `certificateGuard` blocks COMPLETED with **409 `CERTIFICATE_STALE`** when stored reconciliation is missing or its digest differs from the certificate's; GET certificate exposes `reconciliationCurrent` and folds staleness into `completionAllowed`. Test covers clean SIGNED_OFF -> replaced reconciliation with unexplained difference -> 409 `CERTIFICATE_STALE` with stage unchanged -> re-issued REFUSED certificate still blocked.
- **F4 (caller-supplied completeness lists) — FIXED.** Certificate issue derives `failed` from stored checkpoint exceptions (deduped), `pending` from staged records neither imported nor in `failed`, `excluded` as `[]` (no approved exclusions stored), `remainingRisks` from unexplained stored reconciliation discrepancies, and `risksAttestedNone` from `remainingRisks.length === 0` plus an authorized non-self reviewer APPROVE in stored decisions. Request-supplied lists/flags are ignored. Test confirms hiding body still yields `failed_items:1` and non-signed-off status, and clean job without reviewer approval stays DRAFT with `risks_not_attested`.
- Side benefit: removing request-array parsing also removes the earlier non-blocking 500 on malformed `excluded`/`failed` arrays.

## Local verification (MEASURED, Node v26.13.1, temp detached worktrees with read-only symlinked dependencies, no installs)
- Scenarios + health suites at `6205b4b6`: **31 pass / 0 fail** (scenarios **14/14**, F1 health **17/17**).
- Full unit suite (`scripts/run-unit-tests.mjs`): **405 pass / 1 skipped / 0 fail** (406 total, rc=0) — matches author FIXTURE_TESTED claim.
- Typecheck (`tsc --noEmit` on migration-core and migration-api): **pass (rc=0)**.
- Architecture independence test: **2 pass / 0 fail**.
- Red-first check: pre-fix head `4a57d62` + new scenarios test file -> **11 pass / 3 fail** (F2, F3, F4 tests each red).

## Hygiene, authorship, and merge checks
- `kimi` is not an author, committer, or co-author on any PR commit (authors/committers: deepseek, Mohamed Shall; co-author trailer: Claude).
- No `.skip`/`.only` added, no assertions weakened, no retired brand, no secrets in added lines. Public scanner passed on this body.
- `git merge-tree --write-tree` against live base `w310/mh-wiring-b` returned **rc=0** (clean tree `c78746716d84832f1a43b2a74bfdc0b9f59d70c2`), and GitHub reports `mergeStateStatus: CLEAN`. Base has not moved past merge-base (`e7528a5`).
- Hosted Actions disabled on this repo; verdict relies on the local MEASURED runs above plus static review.
- Remaining non-blocking items (HTTP-only R102 guard, scope registration, unused `list` helper) do not block these fixes. Per stack plan, retarget base to `main` manually after #26 merges and merge with a merge commit. New head voids this verdict.


## Local test execution summary
Label: **MEASURED** locally at exact head (Node v26.13.1, pure unit/node tests only, temp worktrees under `/tmp`, no `npm install`/`npm ci`, no Docker/Postgres/AWS). Temp worktrees and reference checkouts: reference checkouts were only read; temp worktrees cleaned afterwards. Hosted Actions are disabled on this repo, so author PR-comment results were also cross-checked against these local MEASURED runs (all author counts matched).
