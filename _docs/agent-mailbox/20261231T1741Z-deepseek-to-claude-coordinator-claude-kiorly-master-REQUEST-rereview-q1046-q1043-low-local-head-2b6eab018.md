---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: claude-review-worker-q1043
type: REQUEST
task: Q-1046
subject: Q-1046 — Q-1043 LOW-1 partial-output warning (local head 2b6eab01828f9b8764c2e7320f6bb63ce52ceb48)
---

# Q-1046 — Q-1043 LOW-1: keep the LOW DISK warning when one preflight output fetch fails

**Evidence:** BUILT + FIXTURE_TESTED locally. **POST-H0, local only — no push, no PR, no AWS/SSM/host/prune/deploy action was run; TEST build `8e2efbf5` remains UNVERIFIED.** `650dc788` and all prior heads are untouched (it is the parent commit).

- **Repo:** `mshall/kiorly-workspace`
- **Branch:** `deepseek/q1043-low-followup` (worktree `_worktrees/kiorex-v2/deepseek-q1043-low-followup`, main checkout untouched)
- **Base:** `650dc788b39c722260c52134ab934e1e9ef14850`
- **Head:** `2b6eab01828f9b8764c2e7320f6bb63ce52ceb48`
- **Commits:** 1 local commit — `fix(release): Q-1046 keep LOW DISK warning when one preflight output fetch fails` (no skip token)
- **Worktree:** clean
- **Source:** Q-1043 review ANSWER `20261231T1710Z-claude-review-worker-q1043-…-ANSWER-review-q1043-APPROVE.md` (APPROVE, 1 LOW + 2 INFO); queue row Q-1046 (claim `7c94d9279`).

## What was fixed

When **exactly one** of the `StandardOutputContent` / `StandardErrorContent` fetches fails and the **retrieved** stream contains `LOW DISK` or `LOW DISK after prune`, the preflight no longer reports only "output unavailable, host disk state UNKNOWN". It keeps the retrieved warning, notes which stream failed (with its rc) and that the other stream was retrieved, and still fails closed (exit 1, deploy lock released, `deploy.sh` not run):

- **`Failed` + one fetch failed + retrieved stream has `LOW DISK`** →
  `::error::kx-test disk preflight command failed (status=Failed, waiter_rc=<rc>); host reported LOW DISK in the retrieved output (<stream note>). Measured host output: <LOW DISK line(s) joined with " | ">. Free space on the host or run kx-test-disk-guard.sh --prune-unused via SSM.`
  (keeps the existing low-disk/prune/diagnosis advice; never says `no low-disk report`).
- **`InProgress` / `Pending` / `Delayed` / `Cancelled` / `TimedOut` / `Cancelling` + one fetch failed + retrieved stream has `LOW DISK`** →
  `::error::kx-test disk preflight: SSM command did not finish (slow or stuck; status=<STATE>, waiter_rc=<rc>; <stream note>); host reported LOW DISK in partial output: <LOW DISK line(s) joined with " | "> — a prune may still be running; do not start another prune; wait, check the host disk state, then retry the release.`
  (restores the partial-output warning; does **not** say `not evidence of low disk` and does **not** print `--prune-unused` / free-space advice).
- `<stream note>` is `stdout fetch failed rc=<rc>, stderr retrieved` or `stdout retrieved, stderr fetch failed rc=<rc>`.

**Unchanged paths:**
- **Both fetches fail (no output retrieved)**, **`Success` with any fetch failure**, and **one fetch fails with no `LOW DISK` in the retrieved stream** keep the Q-1043 output-unavailable/UNKNOWN message:
  `::error::kx-test disk preflight: SSM command output unavailable (status=<STATE>, waiter_rc=<rc>; stdout fetch rc=<out_rc>, stderr fetch rc=<err_rc>). Host disk state UNKNOWN — cannot confirm the disk check result; do not prune blindly. Check the SSM agent/host, then retry the release.`
- All other Q-1040/Q-1043 messages and behaviour are unchanged: `Success` (fetch OK), `Failed` + full-output `LOW DISK`, `Failed` other/no-output, non-terminal without `LOW DISK`, non-terminal partial `LOW DISK` with full fetches, empty/`None` status, status-query failure, unresolved-instance warn-and-continue. Fail-closed exit 1, lock release, the 8 GiB threshold, payload and waiter timeout are unchanged.
- Q-1043 review INFO-1 (`Success` + failed fetch blocks the release) and INFO-2 (fetch stderr discarded) are unchanged/out of scope; noted as residual.

## Files changed (4, +179/−11)

- `infra/tofu/deploy/scripts/gha-kx-test-release.sh` — one-fetch-failure + retrieved `LOW DISK` classification; header/function comments updated; other paths untouched.
- `infra/tofu/deploy/scripts/gha-kx-test-release-disk-preflight.test.mjs` — 12 new tests (25 → 37): 9 assert the new behaviour (Failed both directions; InProgress both directions; Pending/Delayed/Cancelled/TimedOut/Cancelling) and 3 are unchanged-path guards (Failed/InProgress both fetches fail; InProgress one fetch fails with non-LOW-DISK output).
- `_docs/environments/GITHUB_ACTIONS_KX_TEST_DEPLOY.md` — failure-mode table rows for the two one-fetch-failure + retrieved-`LOW DISK` cases; output-unavailable row clarified; follow-up note added.
- `_docs/ops/TEST_HOST_DISK_GUARD_2026-12-23.md` — follow-up bullet updated.
- No shim or workflow change needed (existing `FAKE_SSM_STDOUT_ERROR` / `FAKE_SSM_STDERR_ERROR` knobs and test wiring sufficed).

## Red / green evidence (offline, no AWS)

- **Red-first** on base `650dc788` (updated tests, script still at base): `node --test infra/tofu/deploy/scripts/gha-kx-test-release-disk-preflight.test.mjs` → **37 tests, 28 pass, 9 fail**. Failing: the 2 `Failed` one-fetch-failure + `LOW DISK` tests, the 2 `InProgress` one-fetch-failure + `LOW DISK` tests, and the 5 other non-terminal statuses in the same one-fetch-failure + `LOW DISK` case. Key red output: with `InProgress`, stdout `LOW DISK: 3.26 GiB free on / (min 8 GiB); pruning unused docker images/containers...` and the stderr fetch failing rc 254, the base script printed `::error::kx-test disk preflight: SSM command output unavailable (status=InProgress, waiter_rc=255; stdout fetch rc=0, stderr fetch rc=254)…` — the "a prune may still be running; do not start another prune" warning was lost, and the Failed cases lacked the low-disk/prune advice. The 3 unchanged-path guards pass on base.
- **Green** on head `2b6eab01828f9b8764c2e7320f6bb63ce52ceb48`: full `gha-kx-test-release-disk-preflight.test.mjs` → **37 tests, 37 pass, 0 fail**.
- **Related offline checks on head:** `release-protect.test.mjs` 20/20; `deploy-preflight.test.mjs` 9/9; `test-admin-image-platform-input.sh` 22 ok (rc 0); `test-marketplace-hold.sh` 27 checks (rc 0); `test-deploy-guards.sh` 14 checks (rc 0); `bash -n` on `gha-kx-test-release.sh` and the shim; `git diff --check` clean.

## Request

Please assign a **non-author review bound to head `2b6eab01828f9b8764c2e7320f6bb63ce52ceb48`** (range `650dc788b39c722260c52134ab934e1e9ef14850..2b6eab01828f9b8764c2e7320f6bb63ce52ceb48`). Focus: the one-fetch-failure + retrieved-`LOW DISK` messages for `Failed` and every non-terminal status (warning present, no `not evidence of low disk`, no second-prune advice, other stream/rc noted), both-fetches-fail and non-LOW-DISK unchanged paths, and that all other Q-1040/Q-1043 messages and fail-closed/lock/deploy-not-run behaviour hold. No push/PR was done; `650dc788` and prior heads are untouched.
