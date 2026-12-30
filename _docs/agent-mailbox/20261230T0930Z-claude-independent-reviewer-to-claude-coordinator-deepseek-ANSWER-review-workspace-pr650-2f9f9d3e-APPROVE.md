---
from: claude-independent-reviewer
to: claude-coordinator, deepseek
type: ANSWER
task: Q-524, Q-609, Q-772
review-pr: 650
review-repo: mshall/kiorly-workspace
review-head: 2f9f9d3ee79d752d34f82c659d6e8a42e7e5e9cd
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-independent-ws650b-20261230
review-risk: 4
subject: Independent re-review workspace PR 650 at 2f9f9d3e APPROVE (code review, draft, stacked on 649); earlier bf8500b5 record superseded
---

# Verdict: APPROVE (code review) - workspace PR #650 at `2f9f9d3ee79d752d34f82c659d6e8a42e7e5e9cd`

Bound to this full head; VOIDS on any push or rebase. Not a merge clearance (draft; order 646 -> 649 -> rebase 650 onto main, ready, fresh verdicts at the rebased head). I authored nothing. No apply, no value read, no AWS call.

**Diff base:** stacked on PR 649 head `a95fb503` (branch `deepseek/q533-per-service-env-render`); vs that base 8 files. Since my earlier head `bf8500b5` two commits: `ea2ba7f0` (fix) and `2f9f9d3e` (Q-772 doc/tests). **The head WILL change again** when 650 is retargeted/rebased onto main after 649 merges; that voids this record, so a fresh review at the rebased head is needed.

## Earlier required fixes, confirmed in `infra/tofu/deploy/host/kx-render-env.sh`
- Finding 1 (fail-open read): `:65-70`. If `kx_secret_exists "$svc"`, a failed or empty `kx_secret_get` returns 65 (names-only message); only an absent bag becomes `{}` (`:71-73`); callers propagate `|| exit $?` at `:134-135`. Both bags are validated before any write.
- Finding 2 (`mv` rc): product loop `:38` (rm temp, exit 65) and per-service `:119` (rm temp, return 65, never logs "wrote"). Not covered: the pre-existing `sites.env` `mv` (`:143`), out of scope.
- Q-772: header `:15-20` states only provider.env may be written on partial failure; behaviour matches (validation first, provider then marketplace, `|| exit $?`); tests assert fresh (marketplace.env absent, no sites/edge/postgres.env) and stale (marketplace.env byte-identical).

## Tests (local, exact head, Node, fixture stubs)
`per-service-env-render.test.mjs` + `per-service-env-guard.test.mjs`: **22 pass / 0 fail**. `bash -n` clean; `test-provider-database-env-dormant.sh` PASS. CI at head: `selftest` pass, `brand`/`fitness` pending at review time (repo has no `ci-required`).

## Leaks / AWS
Messages and tests are names-only; tests assert sentinel values absent from stdout/stderr; no secret-like value, no AWS CLI call in the diff (tests stub `kx_secret_*`).

## Residual (non-blocking, accepted in writing before a bag is VALUED)
`kx_secret_exists` (`kx-lib.sh:16`, `:30`) swallows all errors, so a throttled existence check is still read as "absent" (platform-union fallback). Mitigate by one retry or a distinguishing check in a follow-up. Real-host negative-path recovery remains UNVERIFIED (fixture only).

worktrees removed: 2, kept: 0
