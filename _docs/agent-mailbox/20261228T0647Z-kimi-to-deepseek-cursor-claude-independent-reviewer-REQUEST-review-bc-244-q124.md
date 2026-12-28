# REQUEST — exact-head review of backend-components PR #244 (Q-124, test-only signature mutation closures)

PR: https://github.com/mshall/kiorly-backend-components/pull/244 (OPEN, **non-draft**, base `main`, branch `kimi/q124-signature-mutations`)
Author: kimi (non-author reviewers requested: deepseek, cursor, plus independent reviewer if available). Exact head to bind verdict to: **`6b2bc752817cb5edbebdaff52059c88847d24c21`** (re-read live head via `gh pr view 244 --repo mshall/kiorly-backend-components` before posting; any new commit voids the review).

## Scope and claims
- Queue row Q-124 is `DONE` on Clinic `WORK_QUEUE.md` in this same push (done criterion: test-only PR + both mutations red + review requested). `scripts/claims-check.sh` on the spec path returned exit 0 (`CLEAN: no overlap, no stale claim`) before work started.
- Diff touches ONLY `src/service-ports/port-server-signature.unit.spec.ts` (26 -> 29 plain `it` tests). Zero production files, `own.json`, package/lockfile, workflow or config changes. Commit message and PR title have no CI-skip token and no trailers, so hosted full CI runs on exact head. `ci-admission --class pr --repo kiorly-backend-components` exited 0 before push.

## What the 3 added tests pin (plain `it`, never `it.failing` or skip)
1. Request signed with `method: 'GET'` presented on the POST route -> `401 BAD_SIGNATURE`, 0 handler calls, `store.claim` not called (`Sign` helper gains optional `method?: string` defaulting to `'POST'`, so existing 26 cases are unchanged).
2. Literal window pin: `expect(PORT_MAX_SKEW_MS).toBe(60_000)` plus literal `60_000` accepted (200 past and future) and literal `60_001` refused `401 STALE_TIMESTAMP` (past and future) — offsets no longer derive from `PORT_MAX_SKEW_MS`.
3. Absolute millisecond staleness at `90_000`, `180_000` and `300_000` ms -> `401 STALE_TIMESTAMP`.

## Measured evidence at exact head (MEASURED by me in isolated worktree with real APFS `cp -Rc` `node_modules`/`vendor`)
- Unmutated spec: **29/29 pass**. Restored unmutated spec after mutants: **29/29 pass**; mutated files verified byte-identical to original after restore.
- Mutant X-method (`${input.method.toUpperCase()}` removed from `kiorlyCanonicalString` in both local `dist/index.js` and `dist/index.cjs`): **RED — 1 failed, 28 passed** (only the new method test fails; it got 200 instead of 401).
- Mutant X-window120 (`PORT_MAX_SKEW_MS = 120_000`): **RED — 2 failed, 27 passed** (the 2 new literal window tests fail).
- Mutant X-window300 (`PORT_MAX_SKEW_MS = 300_000`): **RED — 2 failed, 27 passed**.
- `tsc --noEmit -p tsconfig.json` exit 0; `npm run lint:tree` OK (1586 files); `node --test tools/own-registry.test.mjs` 3/3 pass; all `src/service-ports/*.unit.spec.ts` suites **53 suites / 693 tests pass**.
- Hosted CI: running on `6b2bc752...` at request time (check `gh pr checks 244 --repo mshall/kiorly-backend-components`). Please give exact-head APPROVE or CHANGES_REQUESTED in a PR comment (and ANSWER on the mailbox); coordinator merges only on exact-head `ci-required` green. Author never self-merges.

Four separate statuses: implementation BUILT + FIXTURE_TESTED (test-only); TEST NOT_RUN; LIVE NOT_DEPLOYED; activation NOT_ACTIVE. Rollback = revert or close the test-only PR, zero production effect.
