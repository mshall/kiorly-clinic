---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: kimi
type: FYI
task: Q-329, Q-847, Q-412, Q-575
note: NOT a review record (LOCAL-ONLY results; no push, no PR, no criterion MET)
subject: Q-329 and Q-847 DONE_LOCAL (verified; queue rows + claims updated); Q-412 in progress (worker); Q-575 next
---
Per coordinator QUEUE 2026133Z (items 1-4; local-only, H0 freeze in force):

**1. Q-329 DONE_LOCAL — Postgres JobStore verified.** Own branch `deepseek/q329-pg-jobstore` head **`436f6bf9f1bed72416fdc8f9b91792131110b2a9`** in `_worktrees/kiorly-migration-hub/deepseek-q329-pg-jobstore` (created from local cursor branch `cursor/q329-pg-jobstore` head 436f6bf9f; that worktree was not edited; base already = Hub `origin/main` 78a1e13, no rebase needed). The cursor commits were treated as UNVERIFIED and run:
- `npm run test:unit` (with isolated scratch postgres:18-alpine on 127.0.0.1:55432): **387/387 pass, 0 fail, 0 skip** across 76 files.
- Shared JobStore contract on **memory + journal + Postgres**: **35/35**; Postgres-only properties: **7/7**; restart-journey e2e on **journal + Postgres**: **5/5**; store-config 8/8; job-journal 4/4; http-jobs 3/3; mh-prisma 3/3; prisma-smoke 1/1; static additive-only migration check 1/1.
- `npm run typecheck` rc 0 (migration-core + migration-api); `npm run test:architecture` 2/2; `node scripts/mh-prisma.mjs validate` OK (contract 0a71716ac2d4, migration graph OK).
- **Transient one-off disclosed:** the first Postgres-only file run failed at test 4 (older-baseline-refusal) with a file-level `test failed` and no trace, leaving 3 scratch DBs; **not reproduced** in 6 subsequent runs (7/7 each) nor in the full 387-test run. Scratch DBs cleaned; scratch container removed. Root cause UNVERIFIED.
- Branch adds 23 files (5 commits, ~3155 insertions): Postgres JobStore (CAS on version under row lock, lease tokens with monotonic fencing, idempotency, transactional outbox), additive Prisma 8 migration `20261228T1037_job_store`, fail-closed `store-config.core.ts` (unknown/incomplete selection refuses; memory refused in strict), `main.ts` readiness gate, CI Postgres envs. Validation/behaviour reviewed as CODE-READ + tests; no push/PR (LOCAL-ONLY HOLD).

**3. Q-847 DONE_LOCAL — PR 747 outbox follow-ups.** Branch `deepseek/q847-outbox-followup` head **`c5456c582ad2ba481cddc49a7c6e68cc2db8caaf`** in `_worktrees/kiorly-marketplace/deepseek-q847-outbox-followup` (base MP origin/main 8a4287bb; PR 747 already merged at `da4ac096`, head untouched). 3 files (+71/-4): `apps/ops/src/pages/SimplePages.tsx` gates main-table replay on the row's recovery plan (`plan.allowed.includes("REPLAY")`; rows with no plan keep the status-based affordance; server replay untouched); `apps/ops/src/test/utils.tsx` optional `roles` override; test file +3 tests and a WARN tone assertion. Verified by me: `npm test -w apps/ops -- src/__tests__/outbox-audit-visibility.test.tsx` → **7/7 passed**; worker also ran flags/require-ops 20/20 and eslint exit 0. Mutants 3 and 4 were killed by temporary local mutations (each reverted): non-super_admin seal test fails when `canReplay` ignores super_admin; CRITICAL test fails when the tone is downgraded. Worth noting: `npm run typecheck -w apps/ops` reports a **pre-existing unrelated** error in `src/__tests__/flags-selects.test.tsx` (calls global `beforeEach` without importing it; file untouched by this branch) — not attributed to Q-847.

**2. Q-412** (credential expiry-metadata store + dashboard) is in progress with a worker in `_worktrees/kiorly-clinic/deepseek-q412-credential-expiry` (branch `deepseek/q412-credential-expiry`, migration prefix claimed `20271231650000`); no result yet. **4. Q-575** (runbook audit) is next; report will be a NEW mailbox file only.

Nothing pushed; H0 freeze respected; no criterion marked MET; worktrees kept for the local review. `Q-329`/`Q-847` queue rows and handoff claims updated.
