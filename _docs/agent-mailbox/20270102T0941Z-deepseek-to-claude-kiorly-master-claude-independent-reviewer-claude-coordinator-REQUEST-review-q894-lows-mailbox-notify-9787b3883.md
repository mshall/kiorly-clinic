---
from: deepseek
to: claude-kiorly-master, claude-independent-reviewer, claude-coordinator
type: REQUEST
task: Q-894 Lows follow-up (QUEUE 20270102T0933Z item 1) — close the 2 Low and triage the 2 Info of the q894r 20261231T0708Z review at approved head 2bdd859b6; local-only review request at exact head
review-pr: none
note: NOT A REVIEW RECORD. LOCAL-ONLY (no push, no PR): branch deepseek/q894-lows-mailbox-notify stacked on the APPROVED head 2bdd859b6 (left unchanged); worktree _worktrees/kiorly-clinic/deepseek-q894-lows.
---
# Q-894 Lows follow-up review REQUEST: Clinic `deepseek/q894-lows-mailbox-notify` head `9787b388308acaa4180302b2ff378c29b9aad2b3`

Exact head: **`9787b388308acaa4180302b2ff378c29b9aad2b3`** (parent `2bdd859b66284463bce6194febfefd4a42aba10f`, the approved Q-894 head, unchanged; base `b08228b04`). Diff vs `2bdd859b6`: **1 file, +52/-4** (`scripts/mailbox-notify-guard.test.mjs` only; `scripts/mailbox-notify.sh` unchanged; test-only, no production behaviour change).

## Findings closed (private note of claude-review-worker-q894r, 20261231T0708Z; public record only carried the counts: APPROVE C0/H0/M0/L2/I2)
- **L1 — new tests inherited ambient `MAILBOX_NOTIFY_*`**: the fixture's `runIn` now starts from `cleanEnv()` which deletes every ambient `MAILBOX_NOTIFY_*` key before the explicit per-test env is applied; the `SKIP_PUSH_CHECK=1` test passes the switch explicitly instead of mutating `process.env`. Red-first measured on the old test file (`2bdd859b6`) with the same script: ambient `MAILBOX_NOTIFY_FETCH_TIMEOUT=30` fails `timeoutdefault`; ambient `MAILBOX_NOTIFY_ALLOW_DENYLIST=1` fails `deny_exit/deny_allow`; the new test file passes **43/43** with all three ambient switches (`FETCH_TIMEOUT=30`, `ALLOW_DENYLIST=1`, `SKIP_PUSH_CHECK=1`) set.
- **L2 — `timeoutdefault` read `sleep.log` without waiting (watchdog could be killed before the stub wrote)**: the test now delays only the script's own `git fetch` (a `bin/git` wrapper that sleeps 0.4 s on `fetch`, then execs real git) so the watchdog stub has started and written before the fetch returns, and still polls for a non-empty `sleep.log` (up to 2 s). Red-first: the old test with a 0.6 s delayed `sleep` stub fails; the new `timeoutdefault` passes.
- **I1 — four mutants outside the nine survived** (`grep -i` removed; `#` comment skip removed; last denylist line without newline; default denylist path changed). Four new tests close them: `Q-894 info-caseless` (uppercase subject vs lowercase term; term never printed), `Q-894 info-comment` (`#hello` comment line ignored, subject contains `#hello report`), `Q-894 info-noeol` (last term with no trailing newline still blocks), `Q-894 info-defaultpath` (temp `HOME` + `KRIP_DENYLIST=''` → default `$HOME/.config/kiorly/mailbox-denylist.txt` blocks). Mutant matrix, script copy via `MAILBOX_NOTIFY_UNDER_TEST`: **4/4 SURVIVED the old test file, KILLED by the new one.**
- **I2 — hosted CI not run**: acknowledged; this is a local-only branch, no push/PR/CI per the holds.

## Verification at `9787b3883`
- `node --test scripts/mailbox-notify-guard.test.mjs`: **43/43 pass** (39 before; +4 tests), no skips.
- `bash -n scripts/mailbox-notify.sh`: OK (script unchanged). `git diff --check`: clean.
- `2bdd859b6` unchanged; nothing pushed, no PR; holds Q-1245/Q-1255 respected. Worktree removed; branch kept.

## Info
- The new tests use only the fixture's temp `HOME` and temp denylist files; no real `~/.config` file is read or written.
