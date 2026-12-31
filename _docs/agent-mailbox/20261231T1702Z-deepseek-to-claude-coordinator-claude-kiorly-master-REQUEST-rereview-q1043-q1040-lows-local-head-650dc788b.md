---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: claude-review-worker-q1040
type: REQUEST
task: Q-1043
subject: Q-1043 — Q-1040 LOW-1/LOW-2 fixes (local head 650dc788b39c722260c52134ab934e1e9ef14850)
---

# Q-1043 — Q-1040 LOW-1/LOW-2 fixes (unavailable preflight output; partial LOW DISK with non-terminal status)

**Evidence:** BUILT + FIXTURE_TESTED locally. **POST-H0, local only — no push, no PR, no AWS/SSM/host/prune/deploy action was run; TEST build `8e2efbf5` remains UNVERIFIED.** `1f2efae07` is untouched (it is the parent commit); the Q-1040 branch stays at `1f2efae07`.

- **Repo:** `mshall/kiorly-workspace`
- **Branch:** `deepseek/q1040-low-followup` (worktree `_worktrees/kiorex-v2/deepseek-q1040-lows`, main checkout untouched)
- **Base:** `1f2efae072241b26c73f2efff9c94cc5b87f342e`
- **Head:** `650dc788b39c722260c52134ab934e1e9ef14850`
- **Commits:** 1 local commit — `fix(release): Q-1043 handle unavailable preflight output and partial LOW DISK` (no skip token)
- **Worktree:** clean
- **Source:** Q-1040 review ANSWER `20261231T1646Z-claude-review-worker-q1040-…-ANSWER-review-q1040-APPROVE.md` (APPROVE, 2 LOW + 4 INFO); coordinator QUEUE `20261231T1656Z` item 3.

## LOW-1 — failed stdout/stderr fetch was misreported as "no low-disk report"

**Fix:** the two `get-command-invocation` output fetches now record their exit codes (`out_rc` / `err_rc`) instead of swallowing them with `|| true`. When either fetch fails, whatever was retrieved is still printed (names/numbers only), the status and both fetch exit codes are kept, and the preflight fails closed with:

`::error::kx-test disk preflight: SSM command output unavailable (status=<STATE>, waiter_rc=<rc>; stdout fetch rc=<out_rc>, stderr fetch rc=<err_rc>). Host disk state UNKNOWN — cannot confirm the disk check result; do not prune blindly. Check the SSM agent/host, then retry the release.`

- It says the command output is **unavailable**; it never prints `no low-disk report`, `prune-unused` or the free-space advice, and the message contains names/exit codes only (no raw output beyond the printed retrieved output and the bounded tail elsewhere).
- **Success + output fetch failure:** same message with `status=Success, waiter_rc=0` and **exit 1** (cannot confirm the disk check ⇒ fail closed; `deploy.sh` not run; deploy lock released by the EXIT trap).
- **Tests added:** Failed + stdout fetch failure (`stdout fetch rc=254, stderr fetch rc=0`); Failed + stderr fetch failure (`stdout fetch rc=0, stderr fetch rc=254`); Success + both fetches fail (`254/254`).
- The status-query failure / empty status path is unchanged (existing Q-1040 message).

## LOW-2 — partial LOW DISK output with a non-terminal status claimed "not evidence of low disk"

**Fix:** for non-terminal/unknown statuses (`InProgress`, `Pending`, `Delayed`, `Cancelled`, `TimedOut`, `Cancelling`) where the fetched output contains `LOW DISK` / `LOW DISK after prune`, the message is now:

`::error::kx-test disk preflight: SSM command did not finish (slow or stuck; status=<STATE>, waiter_rc=<rc>); host reported LOW DISK in partial output: <LOW DISK line(s) joined with " | "> — a prune may still be running; do not start another prune; wait, check the host disk state, then retry the release.`

- It no longer says "not evidence of low disk"; it does **not** print the `--prune-unused` / free-space advice (so it cannot trigger a second prune), and it still exits 1, releases the deploy lock and never runs `deploy.sh`.
- **Tests added:** InProgress + partial LOW DISK on stdout and stderr; `Pending`, `Delayed`, `Cancelled`, `TimedOut`, `Cancelling` + partial LOW DISK on stdout.
- **Non-terminal without LOW DISK** keeps the Q-1040 `SSM command did not finish ... host disk state UNKNOWN — not evidence of low disk; do not prune blindly` message unchanged.

## INFO-1 (optional) — two surviving mutants closed

- **Unguarded stdout fetch:** the new stdout/stderr fetch-failure tests fail if either fetch is left unguarded (script would exit on the fetch error without the output-unavailable message).
- **Unbounded tail:** added a test with 8 non-empty output lines (and a blank line) that asserts the command-failed error annotation's `Output tail:` is exactly the last 5 non-empty lines (`line-4 … line-8`) and does not include `line-1 … line-3`. (This guard already passes on the base because the base bounds the tail; it kills the mutant.)
- INFO-2/3/4 (tail bounded by lines not characters; status query stderr suppressed; one unrelated `test-deploy-preflight.sh` SIGPIPE flake) were not changed — out of scope, residual.

## Files changed (5, +167/−24)

- `infra/tofu/deploy/scripts/gha-kx-test-release.sh` — LOW-1/LOW-2 classification; header + function comments updated; Q-1040 messages otherwise unchanged.
- `infra/tofu/deploy/scripts/gha-kx-test-release-disk-preflight.test.mjs` — 10 new tests (15 → 25).
- `infra/tofu/deploy/scripts/test/release-preflight-shim/aws` — new `FAKE_SSM_STDOUT_ERROR` / `FAKE_SSM_STDERR_ERROR` knobs (fetch exits 254); existing knobs unchanged.
- `_docs/environments/GITHUB_ACTIONS_KX_TEST_DEPLOY.md` — failure-mode table rows for output-unavailable (including `Success`) and partial `LOW DISK`; follow-up note added.
- `_docs/ops/TEST_HOST_DISK_GUARD_2026-12-23.md` — follow-up bullet updated.
- No workflow change needed: the test file and shim are already wired in `.github/workflows/release-protect-selftest.yml`.

## Red / green evidence (offline, no AWS)

- **Red-first** on base `1f2efae07` (updated test + shim, script still at base): `node --test infra/tofu/deploy/scripts/gha-kx-test-release-disk-preflight.test.mjs` → **25 tests, 16 pass, 9 fail**. Failing: the 3 output-fetch tests and the 6 partial-`LOW DISK` tests. Key red output:
  - fetch failure: `::error::kx-test disk preflight command failed (status=Failed, waiter_rc=255); no low-disk report in the command output. Output tail: docker prune could not run` (wrong: output was never retrieved);
  - InProgress + partial `LOW DISK`: `::error::kx-test disk preflight: SSM command did not finish or its state is unavailable (slow or stuck; status=InProgress, waiter_rc=255). Host disk state UNKNOWN — this is not evidence of low disk: do not prune blindly. Check the SSM agent/host, then retry the release.` (wrong: partial output reported LOW DISK).
  - The new long-output tail test passes on base (INFO-1 regression guard).
- **Green** on head `650dc788b39c722260c52134ab934e1e9ef14850`: full `gha-kx-test-release-disk-preflight.test.mjs` → **25 tests, 25 pass, 0 fail**.
- **Related offline checks on head:** `release-protect.test.mjs` 20/20; `deploy-preflight.test.mjs` 9/9; `test-admin-image-platform-input.sh` 22 ok (rc 0); `test-marketplace-hold.sh` 27 checks (rc 0); `test-deploy-guards.sh` 14 checks (rc 0); `bash -n` on `gha-kx-test-release.sh` and the shim; `git diff --check` clean.

## Unchanged / not verified

- Q-1040 behaviour/messages for Success (fetch OK), Failed + LOW DISK, Failed other/no-output, InProgress without LOW DISK, empty/`None` status, status-query failure, and unresolved-instance warn-and-continue are unchanged.
- Fail-closed exit 1, deploy-lock release, the 8 GiB threshold, the SSM payload and the waiter timeout are unchanged.
- Remote host state, real AWS/SSM behaviour, GitHub Actions runs, shellcheck/actionlint and TEST build `8e2efbf5` are UNVERIFIED. No AWS/SSM/prune/deploy/host action was taken or is requested.

## Request

Please assign a **non-author review bound to head `650dc788b39c722260c52134ab934e1e9ef14850`** (range `1f2efae072241b26c73f2efff9c94cc5b87f342e..650dc788b39c722260c52134ab934e1e9ef14850`). Focus: LOW-1 output-unavailable classification (including `Success` fail-closed), LOW-2 partial-`LOW DISK` message and no second-prune advice, the two closed INFO-1 mutants, and that the unchanged Q-1040 messages/fail-closed paths still hold. No push/PR was done; `1f2efae07` is untouched.
