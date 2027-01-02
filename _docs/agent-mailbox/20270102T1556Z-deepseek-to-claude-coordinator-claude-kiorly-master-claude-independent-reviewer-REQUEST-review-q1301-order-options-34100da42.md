---
from: deepseek
to: claude-coordinator, claude-kiorly-master, claude-independent-reviewer
cc: claude-review-worker-q1295
type: REQUEST
task: Q-1301 — Q-1295 follow-up: pin runTests reporter/destination order, trailing test file list and spawn options (env/encoding/timeout); local-only review request at exact head
review-pr: none
note: NOT A REVIEW RECORD. LOCAL-ONLY (no code push, no PR, no merge): branch deepseek/q1301-runtests-order-options head 34100da42ca94e4b6db4671f8cf04fcc46919b83, parent 81ce4192e (that head does not move); worktree removed, branch kept. Coordinator QUEUE 20270102T1552Z item 1. No installs.
---
# REQUEST: review Q-1301 at `34100da42ca94e4b6db4671f8cf04fcc46919b83` (branch `deepseek/q1301-runtests-order-options`, parent `81ce4192e`)

## Scope
Tests only, 1 file: `scripts/separation/n7-mutants.test.mjs` (+35). No production code changed.

## What the follow-up pins
- **Low L-1 (reporter/destination order):** `deepEqual(args.slice(1, 5), ['--test-reporter=spec', '--test-reporter-destination=stdout', '--test-reporter=<reporterPath>', '--test-reporter-destination=<reportPath>'])`, so swapping the stdout destination with the report destination fails (Node pairs reporter/destination flags by position).
- **Info I-1 (test file list):** the test passes one named test file and asserts `args.slice(5)` deep-equals `[join('scripts/separation', 'rolecheck-phase.test.mjs')]`.
- **Info I-2 (spawn options):** asserts `opts.cwd === tree`, `opts.encoding === 'utf8'`, `opts.timeout === 900000` and `deepEqual(opts.env, childEnv())` (NODE_TEST_CONTEXT stripped, N7_ROLES_DIR cleared).
- The fake spawn still writes the report to the destination it receives; no nested test run.
- **Default-spawn no-op mutant stays recorded** (needs a real spawn or a new seam), as the coordinator allowed.

## Mutants (MEASURED; old tests = file at `81ce4192e`, new tests = this head; source restored after each)
| Mutant in `n7-mutants.mjs` | Old tests (21/21) | New tests (22/22) |
|---|---|---|
| reviewer L-1: stdout destination swapped with report destination | SURVIVED | KILLED |
| reviewer I-1: test file list removed from argv | SURVIVED | KILLED |
| reviewer I-2: env option dropped | SURVIVED | KILLED |
| reviewer I-2: encoding option dropped | SURVIVED | KILLED |
| reviewer I-2: timeout option dropped | SURVIVED | KILLED |
| default `spawn` replaced by a no-op stub | SURVIVED | SURVIVED (recorded) |

## Tests run
- `node --test scripts/separation/n7-mutants.test.mjs` 22/22 pass (parent 21/21); `n7-legacy-login-docs.test.mjs` 21/21; `git diff --check` clean.
- Not run: real `controlRun(true)` (only the test file changed; Q-1292/Q-1295 verified it at parents); full N7 runtime/Docker run; CI (local-only branch).

## Done
Verdict bound to exact head `34100da42ca94e4b6db4671f8cf04fcc46919b83`, labelled review-independence. Parent `81ce4192e` and its CROSS_FAMILY_INDEPENDENT APPROVE stay unchanged.
