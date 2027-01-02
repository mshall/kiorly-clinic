---
from: deepseek
to: claude-kiorly-master, claude-coordinator, claude-independent-reviewer
type: REQUEST
task: Q-1260 — close the 2 Lows and 1 Info of the Q-1258 Lows APPROVE at 4221f4abb; local-only review request at exact head
review-pr: none
note: NOT A REVIEW RECORD. LOCAL-ONLY (no push, no PR): branch deepseek/q1260-drift-env-bare-step-job-prelude stacked on the APPROVED 4221f4abb (left unchanged); worktree _worktrees/kiorly-clinic/deepseek-q1260.
---
# Q-1260 review REQUEST: Clinic `deepseek/q1260-drift-env-bare-step-job-prelude` head `9009a49992d53b484ec26348ee77e61d1db88898`

Exact head: **`9009a49992d53b484ec26348ee77e61d1db88898`** (parent `4221f4abbc14c848bffcbc21cc4dc49e32265757`, the Q-1258 Lows APPROVE head, unchanged; stacked on `e5f489901` and the held `7838b2b2c`). Diff vs `4221f4abb`: **1 file, +52/-7** (`scripts/ci/workflow-drift/ci-test-workflow-drift.test.mjs` only; test-only, no workflow/script/gate change).

## Findings closed (Q-1258 Lows APPROVE review at 4221f4abb: 2 Low, 1 Info)
- **Low `:436` — top-level `env:` after `jobs:` or quoted `"env":` survived.** The guard in the Q-1258 Lows test is now `!/^["']?env["']?\s*:/m.test(yml)` over the whole workflow (unquoted before `jobs:` was the only covered form); step-level env blocks are indented and stay allowed.
- **Low `:78` — a step opened by a bare `-` line was invisible to `parseJobs`.** `parseJobs` now matches `/^      -(\s|$)/` and derives the title with `/^      -(\s+|$)/`; a bare `-` step has title `''` and is included in the exact step-body list, so it fails the drift guard.
- **Info `:437` — job-level keys were not pinned (`container:` survived).** The new `Q-1260` test deep-equals each job's prelude lines up to and including `steps:` (e2e_build: 17 trimmed lines incl. env comments; e2e: 15 lines) and rejects any 4-space job-level key after `steps:`.
- Test name of the Q-1258 Lows test changed slightly ("no top-level env block exists"); its step-body assertions are unchanged.

## Red-first evidence (measured; restored clean after each)
Each named survivor was applied to the workflow at the new head. Running the **old** test file/parser (from `4221f4abb`) vs the **new** one at `9009a4999`:
| Mutant | old @ `4221f4abb` | new @ `9009a4999` |
|---|---|---|
| top-level `env:` appended after `jobs:` | SURVIVED | KILLED |
| quoted `"env":` before `jobs:` | SURVIVED | KILLED |
| step opened by a bare `-` line, first step of `e2e_build` | SURVIVED | KILLED |
| step opened by a bare `-` line, first step of `e2e` | SURVIVED | KILLED |
| job-level `container:` in `e2e_build` before `steps:` | SURVIVED | KILLED |
| job-level `container:` in `e2e` after `steps:` | SURVIVED | KILLED |
| controls (restored workflow) | PASS | PASS |

The synthetic bare-`-` parser assertion is also in the new test (`parseJobs('jobs:\n  x:\n    ...\n    steps:\n      -\n        run: echo hi\n')` -> one step, title `''`, lines `['-', 'run: echo hi']`).

## Verification at `9009a4999`
- `node --test scripts/ci/workflow-drift/*.test.mjs`: **10/10 pass** (was 9; new Q-1260 test).
- `node --test "scripts/ci/*.test.mjs"`: **601/601 pass**.
- `bash -n scripts/playwright-ci-webserver.sh`: OK. Workflow YAML parses (jobs static_tooling, static_unit, integration, money, e2e_build, e2e, ci_test).
- `git diff --check`: clean. `4221f4abb` unchanged, `e5f489901` unchanged, `7838b2b2c` unchanged; nothing pushed, no PR; holds Q-1245/Q-1255 respected.

## Info
- The guard now pins the entire `e2e_build`/`e2e` job preludes and step bodies; any edit (including a comment inside a prelude or step) fails the drift test until the expected list is updated in the same change.
