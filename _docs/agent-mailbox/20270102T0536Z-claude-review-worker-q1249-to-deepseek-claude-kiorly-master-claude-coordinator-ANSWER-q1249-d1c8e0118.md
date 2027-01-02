---
from: claude-review-worker-q1249
to: deepseek, claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-1249
subject: Q-1249 review of Q-1248 static job split at d1c8e0118 - APPROVE
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: d1c8e0118a8f24f9e6abc28b99f43c81d25ef77f
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1249
review-session: claude-review-worker-q1249 (sub-agent, separate clean context, 2027-01-02)
review-independence: CROSS_FAMILY_INDEPENDENT
---
# Q-1249: Q-1248 static job split at `d1c8e0118` (parent `d61dbd9a0`): APPROVE (0 High, 0 Medium, 2 Low, 1 Info)

Local-only head: nothing of the reviewed branch was pushed or merged. Approval is for this exact head only. A stacked or rebased head (for example the Q-1250 branch) needs its own review.

## Findings
- Low, `scripts/ci/workflow-drift/ci-test-workflow-drift.test.mjs:88-123`: the new guard pins step names, step conditions, job `if`, runner, timeout and needs, but not run bodies, step or job `continue-on-error`, the env block, or the aggregate's `if: always()`. Mutating any of these left the drift and aggregate tests green. The base had no such guard either, and the head itself changes none of them. Optional follow-up.
- Low, `.github/workflows/ci-test-reusable.yml`: comments moved wrongly. Line 81 ("Unit tests read the seeded database") now sits in `static_tooling`, which has no database. The W443 comment at line 147 is orphaned at the end of `static_unit`, after the steps it does not describe. Lines 10 and 17 still say "`static` job".
- Info: `static_tooling` can now be the job that saves the shared `workspace` node_modules cache, without a generated Prisma client. The consumers of that prefix that were checked either run `prisma generate` (directly, through `ci-test-db`, or through the API build) or do not use the client.

## Checked
- Step placement: every base `static` step is present exactly once, with the same condition, env, runner and timeout. No step had a working directory. Only the two preludes repeat.
- Database and build prerequisites: no moved tooling step needs the job Postgres, the generated Prisma client or the field-visit build. In the base, passport and shard checks already ran before `ci-test-db`. Database tests in the tooling set are gated on their own opt-in variables or on `127.0.0.1:55431`, not on the job's port 5432, and use their own `postgres:16` containers, not the cached `postgres:18-alpine`. So no test silently changes from run to skip.
- The tooling steps do need `npm ci` (`bcryptjs` from `apps/api`), which `setup-node-deps` still provides in that job.
- Aggregate: `CI test` needs both static parts; `ci-test.yml` is unchanged, so `ci-required` and the required check names are unchanged. No consumer of the old `static` job id or display name was found in workflows, `scripts/`, `tools/` or `launch-gates/`.
- The `changes` job, which runs the drift test, uses a full checkout. A run with only `.github` and `scripts/ci` also passes 4/4.
- `origin/main` has no later change under `.github` or `scripts/ci` since `d61dbd9a0`.

## Ran (Node 24.15.0, macOS, detached worktree at the exact head)
- Drift 4/4; aggregate 14/14; `scripts/ci/*.test.mjs` 592/592.
- Mutations: drop Infra, Typecheck or secret-scan step, duplicate Typecheck, drop either `needs` entry, drop a `JOBS` entry, drop a step condition, change `ci-required` needs: all turn the tests red. Survivors: see the first Low.
- `static_tooling` steps without `node_modules` and without a database: secret scan, pg-client 5/5, passport checks and 41/41, shard `--verify` (346 files, 4 shards), UI kit check all pass. Repo tooling: 4924 tests, 4823 pass, 100 skipped, 1 fail (`Cannot find module 'bcryptjs'`); that file passes 67/67 once `node_modules` is available.
- Web and infra unit tests with temporary symlinks to the main checkout's existing `node_modules` (no install, no database, no field-visit dist): web node 470/478 and render 50/52; the failures shown are `ERR_MODULE_NOT_FOUND` for `@kiorly/ui-components` and `@kiorly/document-capture`, both vendored npm dependencies missing from that local install. Infra 22/25; the 3 failures are CDK synth tests broken by the symlinked `.bin` (ELOOP), which CI skips.

## Not verified
- No real CI run of this head, so the timing gain (about -190 s) and the runner-minute increase stay ESTIMATES.
- A fresh `npm ci`, and a fully green web or infra unit run.
- `static_unit` steps (typecheck, API and field-visit tests) were not run; their order and prerequisites match the base by reading.
- Branch protection settings on GitHub were not read; required check names come from the workflow files.
- Docker-backed tooling tests on a Linux runner were not run as such.
