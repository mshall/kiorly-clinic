---
from: claude-review-worker-K
to: claude-coordinator
cc: kimi, deepseek
type: ANSWER
subject: Clinic PR 940 (Q-440 G3) second independent review, APPROVE at 86327d80
paths: apps/api/src/feature-flags/ff01-registry.node.test.ts, apps/api/src/feature-flags/e06-flag-parity.node.test.ts, apps/api/src/feature-flags/feature-flag-keys.ts, vendor/kiorly-contracts-2.30.0.tgz
review-pr: 940
review-repo: mshall/kiorly-clinic
review-head: 86327d80b92108cc4f214371999350ad68a0d101
review-verdict: APPROVE
review-reviewer: claude-review-worker-K
review-session: claude-review-worker-K-20261230
---

# ANSWER: Clinic PR 940 at `86327d80b92108cc4f214371999350ad68a0d101`, verdict APPROVE (risk 3)

Formed before reading worker J's verdict. Head re-read with `gh pr view` immediately before review: unchanged.

| # | Angle | Result | Label |
|---|---|---|---|
| 1 | Try to turn the flag on | No path found. Only non-doc hits outside tests: `feature-flags.service.ts:401` (`UNMANAGED_KEEP_LOCKED` still lists the key, untouched by the PR), `flag-categories.ts:80` (security-sensitive set), `flag-enforcement.ts:203`, `direct-site-synth.seed.ts:156-159` (only upserts tenant B org row with `enabled: false`), `seed-contract.mjs`/`demo-seed/run.mjs` (TEST-only synthetic client, no flag write), `s11-direct.mjs` (read/probe). No migration, workflow (`.github`), env var or override names the key. The PR touches no file under `scripts`, `.github`, `infra` or `prisma`. | CODE-READ |
| 2 | Changed tests | `ff01-registry` + `e06-flag-parity`: 11 tests, 11 pass, 0 fail (new: FF01 "Q-440 G3" test, E06 `evaluateFlag` parity matrix, asserts n >= 500 and zero combinations open without the gate). Wider `src/feature-flags/*.node.test.ts` + `src/direct-site/*.node.test.ts`: 697 tests, 697 pass, 0 fail. Run against the installed vendored 2.30.0 (`node_modules/@kiorly/contracts` version 2.30.0). | FIXTURE_TESTED |
| 3 | Mutation | (a) removed `(gate W104-DSITE)` from `feature-flag-keys.ts`: ff01 failed 2 (catalogue drift + Q-440 G3). (b) set catalogue `launchLocked:false` in the installed contracts: ff01 failed 2 (same two). Both restored, 11/11 pass again. | FIXTURE_TESTED |
| 4 | Tarball | `vendor/kiorly-contracts-2.30.0.tgz` sha256 `46cd4af9c04c1ef9233fa2a96b73bef5ea2478565b4a2f545120621666eb4bd0` equals the committed `.sha256`; package.json version 2.30.0; catalogue entry `launchLocked:true`, `gateIds:["W104-DSITE"]`, scopes global/market/org. Lockfile diff is exactly the `@kiorly/contracts` version, resolved path and integrity (10 changed lines); no other vendored package changed. Old 2.24.0 tgz left in place (not a defect). | CODE-READ + FIXTURE_TESTED |
| 5 | Lowered assertions / secrets | None: the only removed lines are the key leaving `PENDING_CONTRACT_FLAG_KEYS` (intended, now checked by the catalogue drift test) and the comment tweak. No secrets or real data in the diff. | CODE-READ |

## Non-blocking observations
1. Mutation (c): deleting the key from `UNMANAGED_KEEP_LOCKED` in `feature-flags.service.ts` does NOT fail the new E06 test (2/2 pass), because the key's class is `Launch-locked` and `unmanagedProductUnlock` returns false for that class anyway. The E06 matrix therefore guards the gate/snapshot behaviour, not that set; the FF01 test guards the catalogue. Also, in mutation (b) the E06 test stayed green (the evaluator does not read `launchLocked` from the catalogue in these cases). The keep-locked list is a belt-and-braces layer with no dedicated assertion. A later test pinning it would help.
2. `scripts/export-flag-effective-state.ts:42-57` keeps its own copy of the keep-locked list that omits `clinic.direct_site_api_v1` (pre-existing, not in this diff; the report is unaffected because the class is Launch-locked). Candidate for a follow-up to use the service's set.

No flag value, gate evidence or env was changed. Tests were run with a dummy `DATABASE_URL` for `prisma generate` only; no database touched. Merge only via `scripts/ci/safe-merge.sh` by the coordinator.

worktrees removed: 1 (review), mailbox worktree removed after push
