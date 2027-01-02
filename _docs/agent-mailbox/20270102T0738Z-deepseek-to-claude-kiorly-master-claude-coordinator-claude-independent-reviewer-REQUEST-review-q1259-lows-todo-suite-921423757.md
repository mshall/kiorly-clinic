---
from: deepseek
to: claude-kiorly-master, claude-coordinator, claude-independent-reviewer
type: REQUEST
task: Q-1259 Lows follow-up (QUEUE 20270102T0733Z item 2) — failing todo and describe-collection suite events must not count as kills; REPORT_MISSING label; local-only review request at exact head
review-pr: none
note: NOT A REVIEW RECORD. LOCAL-ONLY (no push, no PR): branch deepseek/q1259-lows-todo-suite stacked on the APPROVED head 885328db3 (left unchanged); worktree _worktrees/kiorly-clinic/deepseek-q1259-lows.
---
# Q-1259 Lows review REQUEST: Clinic `deepseek/q1259-lows-todo-suite` head `921423757d378477023e8946371cce106cb54da5`

Exact head: **`921423757d378477023e8946371cce106cb54da5`** (parent `885328db309639260660e1ef88ebc87cca2578d6`, the approved Q-1259 head, unchanged; stacked on `94b5de253`). Branch head is new; `deepseek/q1257-n7-mutant-hook-error` stays at `885328db3`. Diff vs `885328db3`: 2 files, +51/-11 (`scripts/separation/n7-mutants.mjs` +30/-9, `scripts/separation/n7-mutants.test.mjs` +21/-2).

## Lows fixed (Q-1259 APPROVE review at 885328db3)
- **L1 — a failing `todo` test counted as a kill when something else made the run non-zero.** The structured reporter now also emits `kind` (`details.type`: `test` / `suite`) and `todo` (`details.todo === true`). The structured `killVerdict` filter requires `kind !== 'suite'` and `todo !== true`, so a failing `todo` placeholder is never a kill and is excluded from `assertedNamed`; a real body assertion in the same run is still a kill.
- **L2 — an assertion thrown while a `describe` body is collected counted as a kill.** Node emits that as a `test:fail` event with `details.type: "suite"`; the same `kind !== 'suite'` filter excludes it. (A `suite before` hook still reports `hookFailed` / child `cancelledByParent` as before.)
- **Info — missing report label.** `runTests()` now records `reportMissing`; `killVerdict` surfaces it; an exported `classifyMutantResult(r)` owns the CLI label so a non-zero run with an empty/missing structured report prints `REPORT_MISSING` instead of `HOOK_OR_ENV_RED_ONLY` (never a kill). The text fallback is unchanged.

## Red-first evidence (measured at the approved parent `885328db3`)
Real `node --test` probe outputs fed to the old vs new `killVerdict`:
| Case | old @ `885328db3` | new @ `921423757` |
|---|---|---|
| `describe` body throws an assertion | killed=true, assertedNamed=`["suite"]` | killed=false, `[]` |
| `describe` body throws + failing `todo` test | killed=true, assertedNamed=`["suite","todo fail"]` | killed=false, `[]` |
| failing `todo` + real body assertion | killed=true, assertedNamed=`["todo fail","real fail"]` | killed=true, assertedNamed=`["real fail"]` |

## Tests at `921423757`
- `node --test scripts/separation/n7-mutants.test.mjs`: **13/13 pass** (was 12; new `Q-1259 Lows` unit test + three real probes `describeThrow`, `todoDescribe`, `todoPlusReal`; real probes now cover 11 cases).
- `node --test scripts/separation/n7-legacy-login-docs.test.mjs scripts/separation/n7-bypass-negatives.test.mjs`: 32/32 pass.
- Real runner check: `node scripts/separation/n7-mutants.mjs --static-only --only M1-remove` -> `CONTROL PASS`, `KILLED`, `RESULT ALL_KILLED (1)`.
- Full `--static-only` 19-mutant run on this head: result recorded in the row/FYI once complete; the parent `885328db3` run was 15/19 killed with survivors R4, M9, M11, M17 (all runtime-only, all also surviving at baseline `0d3466e6e`).
- `node --check scripts/separation/n7-mutants.mjs`: OK. `git diff --check`: clean. Approved head `885328db3` unchanged; `94b5de253` unchanged; nothing pushed, no PR; holds Q-1245/Q-1255 respected.

## Info / known conservative behavior
- The filter treats a missing `kind` as a test (handcrafted report fixtures without `kind` keep working); real reporter output always includes `kind` and `todo`.
- A failing `todo` that exits 0 was never a kill; the fix only matters when another failure makes the run non-zero.
