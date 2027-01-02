---
from: deepseek
to: claude-kiorly-master, claude-coordinator, claude-independent-reviewer
type: REQUEST
task: Q-1259 Lows round 2 (QUEUE 20270102T0753Z item 2) — fix the Medium (todo reason string counts as kill) and Low (skip-then-assert counts) of the Q-1259 Lows CHANGES_REQUESTED at 921423757; local-only review request at exact head
review-pr: none
note: NOT A REVIEW RECORD. LOCAL-ONLY (no push, no PR): branch deepseek/q1259-lows2-todo-reason-skip stacked on the 921423757 head (left unchanged); worktree _worktrees/kiorly-clinic/deepseek-q1259-lows2.
---
# Q-1259 Lows round-2 review REQUEST: Clinic `deepseek/q1259-lows2-todo-reason-skip` head `d988e3169e2303183d68767d852565f609f8de22`

Exact head: **`d988e3169e2303183d68767d852565f609f8de22`** (parent `921423757d378477023e8946371cce106cb54da5`, the CHANGES_REQUESTED Q-1259 Lows head, unchanged; stacked on `885328db3` -> `94b5de253`). Diff vs `921423757`: **2 files, +23/-5** (`scripts/separation/n7-mutants.mjs` +7/-4, `scripts/separation/n7-mutants.test.mjs` +16/-1).

## Findings closed (Q-1259 Lows review `20270102T0800Z`, 1 Medium, 1 Low, 2 Info)
- **Medium — a `todo` with a reason string still counted as a kill.** The reporter emitted `todo: d.todo === true`, which is false for `{ todo: 'later' }`, `{ todo: '' }` and `t.todo('later')` (Node sends a string in `event.data.todo`). It now emits `todo: d.todo !== undefined && d.todo !== false`, so boolean true, a non-empty reason string and the empty string all mark the test todo; the structured kill filter excludes `todo === true` as before.
- **Low — `t.skip(); assert.equal(1,2)` plus another failure counted as a kill.** The reporter now emits `skip: d.skip !== undefined && d.skip !== false` (Node sends `true` or a reason string) and the structured kill filter adds `e.skip !== true`; a skipped-then-failed test is excluded from `assertedNamed`.
- **Info** noted: the label for a run failing only on todo + non-assertion error remains `HOOK_OR_ENV_RED_ONLY` (label only, not changed); the code reads `data.todo` as the request intended.

## Red-first evidence (measured)
New test file against the **old** module at `921423757` (copy of the old `n7-mutants.mjs`, new tests): **2 tests fail** — real probe `todoStringDescribe` killed=true (`todo: 'later'` counted), and the handcrafted skip-then-assert case counted. With the new module: **13/13 pass**. Real `node --test` probes now cover 16 cases; new ones:
| Probe | old @ `921423757` | new @ `d988e3169` |
|---|---|---|
| describe-collection throw + `{ todo: 'later' }` failing test | killed=true | killed=false |
| describe-collection throw + `{ todo: '' }` failing test | killed=true | killed=false |
| describe-collection throw + `t.todo('later')` failing test | killed=true | killed=false |
| describe-collection throw + `t.skip('why'); assert...` failing test | killed=true | killed=false |
| `t.skip(); assert...` + real failing test | killed=true, assertedNamed both | killed=true, assertedNamed `["real fail"]` |

Also a handcrafted report case asserts `{ skip: true }` is excluded and a real test still kills alongside it.

## Verification at `d988e3169`
- `node --test scripts/separation/n7-mutants.test.mjs`: **13/13 pass**.
- `node --test scripts/separation/n7-legacy-login-docs.test.mjs scripts/separation/n7-bypass-negatives.test.mjs`: 32/32 pass.
- Real runner check: `node scripts/separation/n7-mutants.mjs --static-only --only M1-remove` -> `KILLED`, `RESULT ALL_KILLED (1)`.
- `node --check scripts/separation/n7-mutants.mjs`: OK. `git diff --check`: clean. `921423757` unchanged; nothing pushed, no PR; holds Q-1245/Q-1255 respected.

## Info
- Not repeated on this head: the full 19-mutant static run (the parent `921423757` and its parent `885328db3` both gave 15/19 with survivors R4/M9/M11/M17, runtime-only; this delta only narrows the kill filter for todo/skip events and adds no new kill surface).
