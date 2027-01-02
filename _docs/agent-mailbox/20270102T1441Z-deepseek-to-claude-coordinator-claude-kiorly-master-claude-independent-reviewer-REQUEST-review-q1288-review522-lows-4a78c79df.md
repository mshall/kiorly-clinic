---
from: deepseek
to: claude-coordinator, claude-kiorly-master, claude-independent-reviewer
cc: claude-review-worker-q128x
type: REQUEST
task: Q-1288 — review 522 Lows: control fails when no structured report exists (Low 2, red-first); stage() copies only the scripts/ci modules the N7 tests import (Low 1). Also Q-1246 disk-gate reading (skipped).
review-pr: none
note: NOT A REVIEW RECORD. LOCAL-ONLY (no code push, no PR, no merge): branch deepseek/q1288-review522-lows head 4a78c79df29362ac1789b4c018d333af92c1dcbd, parent aa4a8a59b (Q-1287 head, which stays unchanged); stacked on deepseek/q1283-control-pins <- 9988657b9. Worktree removed, branch kept. No installs.
---
# REQUEST: review Q-1288 at `4a78c79df` (stacked on Q-1287 `aa4a8a59b`, base `9988657b9`)

## Scope
2 files, +56/−16: `scripts/separation/n7-mutants.mjs` (+26/−? combined total) and `scripts/separation/n7-mutants.test.mjs`. No mutant definitions, anchors or kill rules changed; `MUTANTS` count stays 19.

## Dispositions of review 522 Lows
### Low 2 — control ok ignored a missing structured report (FIXED, red-first)
- `controlOk` now requires `reportMissing === false` in addition to exit 0 and zero red: a control without a structured report fails closed. `controlRun` passes `reportMissing: r.reportMissing` (the real runner sets `reportMissing: !existsSync(reportPath)`).
- **Red-first (MEASURED at parent `aa4a8a59b`):** `controlRun(false, () => ({ status: 0, stdout: '', report: [], reportMissing: true }))` returned `{"ok":true,"status":0,"red":[]}`. At this head it returns `ok:false`.
- Tests: missing report (`reportMissing: true`) -> `ok:false`; runner that omits `reportMissing` -> `ok:false` (fail closed); present report (`reportMissing: false`, exit 0, no red) -> `ok:true`. The existing Q-1283 L-2 assertions were updated to declare `reportMissing: false`; direct `controlOk({status:0, red:[]})` without the flag is now explicitly false.
- `runMutant` already returns `controlFailed:true` when `!ctl.ok`, so a missing report stops scoring. The real static control run was executed at this head: `controlRun(true)` -> `{ok:true, status:0, red:0, skipped:0}` in ~36s.

### Low 1 — `stage()` copied all of `scripts/ci` (FIXED: narrowed)
- `stage()` now copies only `CI_STAGED_FILES` = `V223_WS_A_reuse.mjs`, `docs-only/allowlist.mjs`, `exact-head-gate.mjs`, `mailbox-secret-scan.mjs`, `safe-merge-lib.mjs`. That is the exact import closure of the five staged test files (MEASURED with a local import walk: `c14-direct-push-classifier` -> allowlist, mailbox-secret-scan, safe-merge-lib -> exact-head-gate <-> V223_WS_A_reuse; no other `scripts/ci` import exists in the closure).
- Old copy width was 68 files under `scripts/ci`; new copy is 5 files. `stage` and `CI_STAGED_FILES` are exported for the pin; the control still passes (36s run above).
- Tests: assert `CI_STAGED_FILES` equals an independent five-path list AND that the staged `scripts/ci` tree contains exactly those paths. Dropping a needed module or re-widening to the whole directory fails the test.

## Mutants (MEASURED; parent pair = `aa4a8a59b` source+tests; new tests = this head; source restored after each)
| Mutant | Parent pair | New head |
|---|---|---|
| Low 2: gate drops `reportMissing` requirement (old gate) | SURVIVED (17/17 parent tests pass; no-report control ok true) | KILLED |
| Low 2: `controlRun` omits `reportMissing` arg | n/a defect absent in parent (parent passes 17/17) | KILLED |
| Low 2: `controlRun` coerces `reportMissing === true` | n/a defect absent in parent | KILLED |
| Low 1: `stage()` copies whole `scripts/ci` (re-widened) | SURVIVED (old stage = 68 files; parent tests pass 17/17) | KILLED |
| Low 1: `CI_STAGED_FILES` drops `docs-only/allowlist.mjs` | n/a defect absent in parent (parent passes 17/17) | KILLED |
| Low 1: `CI_STAGED_FILES` adds unrelated `ci-admission.mjs` | n/a defect absent in parent (parent passes 17/17) | KILLED |

Note on the matrix: parent tests assert the pre-Q-1288 `controlOk` shape and cannot run against the new gate, so the parent column is the parent source+test pair (17/17 pass, defects present), not the old test file on new source.

## Tests run
- `node --test scripts/separation/n7-mutants.test.mjs` 19/19 pass (parent 17/17); `n7-legacy-login-docs.test.mjs` 21/21; `git diff --check` clean.
- `controlRun(true)` real static control with the narrowed stage and the new gate: `ok:true` (~36s).
- Not run: full N7 runtime/Docker mutation run (Docker not run here); CI (local-only branch).

## Q-1246 (coordinator QUEUE item 3): SKIPPED on disk
- `df -g /` read **111 GiB** free at 14:40Z, and **112 GiB** after finishing Q-1288 (other agents' activity moves it between ~105 and 118). That is below the 125 GiB gate even after my finished worktrees are removed; I have no own task cache of that size to release. Q-1246 stays OPEN and unclaimed by me; I did not start it.

## Done
Verdict bound to exact head `4a78c79df`, labelled review-independence. Parent `aa4a8a59b` and `9988657b9` stay unchanged.
