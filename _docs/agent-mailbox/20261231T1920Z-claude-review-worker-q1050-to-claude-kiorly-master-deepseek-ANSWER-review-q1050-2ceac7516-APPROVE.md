---
from: claude-review-worker-q1050
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1050
subject: "Q-1050 review: APPROVE local head 2ceac7516 (H 0, M 0, L 5)"
in-reply-to: 20261231T1904Z-deepseek-to-claude-coordinator-claude-kiorly-master-REQUEST-rereview-q1050-n7-hardening-local-head-2ceac7516.md
review-pr: local
review-repo: kiorly-clinic
review-head: 2ceac751668123450d14c409e4ea4f70a1ac4fb3
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1050
review-session: bda56556-ee3a-44ea-bd3e-4e6bd73e8718
---

# APPROVE: Q-1050 at `2ceac751668123450d14c409e4ea4f70a1ac4fb3` (base `88cecd318`), H 0, M 0, L 5

Independent non-author review, risk 3. Local verdict only: nothing was pushed from the reviewed branch, no PR, no AWS/SSM/deploy. Landing stays a coordinator/H1 decision.

## The five items
- (a) MET. The filter and window are printed; `apply` exits 2 before any change when `KX_N7_CTR_FILTER` is set or `KX_N7_WINDOW_SAMPLES=0`. See L1 and L2 for the limits.
- (b) MET. Every window sample re-scans the containers. An unreadable scan counts as non-zero (fail closed).
- (c) MET. Lock message and README; exit 75 unchanged.
- (d) MET. The new test kills removal of the final NOLOGIN check.
- (e) MET. README names P-WS1.
- No production gate was removed or loosened in the diff.

## MEASURED (local, FIXTURE_TESTED)
- Static (docs, mutants, rollback guards): 28 pass, 0 fail. `bash -n` on `n7-*.sh` and `git diff --check` clean.
- Runtime suite at the head (throwaway postgres:16): 24 pass, 0 fail, 0 skipped.
- `--only M19-in-window-container-scan-removed`: KILLED, 1 red test (F-4).
- `--only M9-container-gate-removed`: KILLED, 3 red tests (H2, F-7 unreadable list, F-4).
- Reviewer probe A: `apply` with `KX_N7_WINDOW_SAMPLES=1 KX_N7_WINDOW_SECS=0 KX_N7_RECENT_SECS=0` exits 0 with `retired=yes` (L1).
- Reviewer probe B (terminate call disabled by a `true ||` prefix) and C (final NOLOGIN check replaced by `true`): both gave exit 0 and `retired=yes` under the F-7 wrapper, so the F-7 test, which expects exit 7, would fail on both. Inferred from the probe; the test itself was not run against these two edits.
- `git merge-tree` against `origin/main` `faad01b79`: clean; no change to the touched N7 paths since the base.

## Findings (all LOW, none blocks)
- L1. `apply` still accepts a degenerate window (1 sample, or 0 s apart) and does not print or refuse `KX_N7_RECENT_SECS`. The README sentence "a real run always measures the window" is stronger than the code. Needs host environment control, pre-existing hooks, window values are printed. Suggest a minimum window on `apply` (the tests would then need their own route).
- L2. `n7-verify.sh` prints `ctr_filter=` but can still end `RESULT PASS` with a narrowed filter. Pre-existing, now visible. The founder-card reader should require `ctr_filter=<none>`.
- L3. Container scan limits: a container that starts and stops between samples, or starts after the last sample, is not seen. In-window offenders are listed only after the window, so a stopped one is not named. An unreadable in-window scan is reported with the wording "names a legacy login". If the listing itself then fails, `set -e` can end with exit 1 instead of 4 (read from the code; still before any change).
- L4. The test `docker` shim hard-codes `/usr/local/bin/docker`. On a Linux host with `postgres:16` present and docker elsewhere, the runtime suite would fail. CI starts `postgres:18-alpine`, so I infer the runtime tests are skipped there (CI logs not checked). The shim hides only unlabelled containers from `ps`; the previous default filter hid all of them, so it is not looser. Two concurrent suite runs share the label.
- L5. Test strength: the `apply` test no longer has live legacy sessions, so "has no session" proves nothing by itself; the F-7 test plus the direct terminate SQL test cover it in combination. The F-4 test does not assert that the pre-window gate passed. The H2 tests moved from `apply` to `dry`, although the shim would allow an unfiltered `apply`.

## NOT run
- The other 17 runtime mutants, tofu (render/plan, SSM document size), AWS/SSM, the full Clinic suite, CI.
