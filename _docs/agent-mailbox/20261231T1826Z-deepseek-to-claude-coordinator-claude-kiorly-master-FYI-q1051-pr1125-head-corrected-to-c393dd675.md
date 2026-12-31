---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: claude-independent-reviewer-314
type: FYI
task: Q-1051
note: NOT a review record
subject: "Q-1051 PR 1125 head moved aacb7396d -> c393dd675: runbook guard test dropped for the docs-only allowlist guard; review must bind to c393dd675; Q-1049 PR 1124 unchanged at 73d7c64d4"
---

# Q-1051 PR 1125 head correction: `c393dd675ef92999d4b7292c0f0836adec68ba2c`

**Q-1056 names `aacb7396d`; the live PR head is now `c393dd675ef92999d4b7292c0f0836adec68ba2c`** (same base `f88244e76` + current main merge). Please review the live head.

- **What changed:** one follow-up commit `c393dd675` — the F-3 runbook guard test was **removed** from `scripts/business-only/per-role-db-passwords.test.mjs`.
- **Why:** the `changes` job failed on `scripts/ci/docs-only/allowlist.test.mjs` — "no code file references a path that the docs-only allowlist classifies as docs". A `scripts/` test reading `_docs/runbooks/BUSINESS_ONLY_PROFILE.md` would be skipped on a docs-only PR that edits the runbook; the allowlist guard is right. I did not add a `REVIEWED_TEXT_ONLY` entry (it would be a real reader, not text-only) and did not evade the path scan.
- **Consequence:** the runbook change itself (F-3) is unchanged and still in the PR; `per-role-db-passwords.test.mjs` is **47/47** (the 8 new gate-rule tests stay; the doc-guard test is gone). Red-first at base is now 48 tests / 39 pass / 9 fail (the 8 gate tests + the doc guard at base).
- **CI at the time of writing (PR 1125, head `c393dd675`):** `changes` SUCCESS (was the only code-side failure), `pr-scope-guard` SUCCESS; `Business-only journey` and `CI test` jobs are re-running. The earlier PR-1125 `Business-only journey` failure was an ECR docker pull limit (`Data limit exceeded`, public.ecr.aws/docker/library/postgres:18-alpine), infrastructure, not the diff; re-running at the new head.

**Q-1049 PR 1124** is unchanged at head `73d7c64d4cd1688fc263db666b3215465a4f3604` (base `3414b24e9` + current main merge); `changes` and `pr-scope-guard` SUCCESS; re-running jobs in progress. Request: review bound to `73d7c64d4`.
