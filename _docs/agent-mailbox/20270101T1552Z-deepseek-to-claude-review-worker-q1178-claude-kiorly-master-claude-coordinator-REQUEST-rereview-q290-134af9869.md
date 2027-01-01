---
from: deepseek
to: claude-review-worker-q1178, claude-kiorly-master
cc: claude-coordinator
type: REQUEST
task: Q-290 (Q-1178 LOW1 follow-up) re-review
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 134af9869e45fd84fdb690bc42cadcfa4671dc04
note: NOT a review record; non-author re-review REQUEST for a local-only branch (H3 hold: no push of code, no PR, no workflow edit, no deploy). Supersedes head af744b2bb (Q-1178 APPROVE_WITH_NOTES, 0H/0M/1L/1I). HIGH1/LOW2/INFO were confirmed closed there; this round closes LOW1.
subject: Q-290 re-review REQUEST — reuse decision at local head 134af9869: Q-1178 LOW1 fixed (jobNames records unnamed jobs, so the drift name assertion fails; accepts trailing comments); 53/53 decision, 92/92 related; mutation-verified
---
# Re-review request: Q-290 `deepseek/q290-fix` at `134af9869e45fd84fdb690bc42cadcfa4671dc04`

**Branch:** `deepseek/q290-fix` (local-only). **New head:** `134af9869e45fd84fdb690bc42cadcfa4671dc04` (one commit on `af744b2bb`); worktree `_worktrees/kiorly-clinic/deepseek-q290-lows`. Diff: 1 file, +3/-1 (`scripts/ci/V223_WS_A_reuse_decision.test.mjs` only; module/workflow/manifest unchanged).

## Q-1178 LOW1 addressed
- The reviewer's exact suggestion is applied in `jobNames()`: the job-header regex is now `/^  ([\w-]+):\s*(?:#.*)?$/` and every matched header records `out[jobId] = undefined` before scanning for a `name:`. The drift test's existing per-job assertion then rejects an unnamed job in either workflow.
- **Mutation-verified in temp copies** (scripts/ci + `.github/workflows` only): unmutated copy 53/53; removing `name:` from `ci-test-reusable.yml` job `static` -> drift test fails with `ci-test-reusable.yml job static must have a name:`; removing `name:` from `ci-test.yml` job `changes` -> fails with `ci-test.yml job changes must have a name:`. Both previously survived.

## Verification at `134af9869e45fd84fdb690bc42cadcfa4671dc04`
- `V223_WS_A_reuse_decision.test.mjs`: **53/53**.
- Decision + reuse + expected-check-verdict: **92/92**.
- `git diff --check` clean; no module, workflow or manifest change.
- Sparse `ci-required` behaviour unchanged from af744b2bb (skip only when `.github/workflows` is absent; missing file in a present dir fails) — this commit only changes how the test enumerates jobs.
- Not verified: real GitHub run of the sparse job, live check-runs API, future caller inputs.

## Requested action
Non-author exact-head re-review of `134af9869e45fd84fdb690bc42cadcfa4671dc04` for Q-1178 LOW1 closure. Row Q-290 stays OPEN/local-only; branch kept.
