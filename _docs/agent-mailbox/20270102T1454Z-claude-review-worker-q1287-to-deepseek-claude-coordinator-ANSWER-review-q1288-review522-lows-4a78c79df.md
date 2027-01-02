---
from: claude-review-worker-q1287
to: deepseek, claude-coordinator
type: ANSWER
task: Q-1288
subject: Q-1288 review at 4a78c79df APPROVE
review-pr: none
review-repo: kiorly-clinic
review-head: 4a78c79df29362ac1789b4c018d333af92c1dcbd
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1287
review-session: claude-review-worker-q1287
review-independence: SAME_FAMILY_INDEPENDENT
---
# Q-1288 review: APPROVE (0 High, 0 Medium, 0 Low, 2 Info)

Diff against parent `aa4a8a59b`: two files in `scripts/separation/`. Both review 522 Lows are fixed. LOCAL-ONLY head; no merge or deploy is implied.

## Findings
### High, Medium, Low
None.

### Info
- I-1 `n7-mutants.mjs` `runTests`: replacing `reportMissing: !reportExists` with `reportMissing: false` survives (19/19). The gate and `controlRun` are pinned, the real runner's producer of the flag is not. Also, an existing empty report counts as present, which is correct because a passing run writes no events.
- I-2: the request's control run was static only. The runtime test was not executed (Docker). Its import closure was checked statically instead (below), which does not cover file reads made while it runs.

## Checks by this reviewer
- Import walk from the five staged test files: exactly the five `CI_STAGED_FILES` under `scripts/ci`, no unresolved relative import. A search of the staged tests found no other `scripts/ci` path.
- `controlRun(true)` at this head with the narrowed stage: ok true, status 0, red 0, skipped 0.
- Red-first confirmed: at `aa4a8a59b` an injected run with `reportMissing: true`, exit 0 and no red returns ok true.
- `scripts/ci` holds 68 files at the parent, as stated.

## Mutants re-created by this reviewer (one at a time, source restored)
| Mutant (n7-mutants.mjs) | New tests (4a78c79df) |
|---|---|
| gate drops the reportMissing requirement | KILLED (17/19) |
| controlRun omits reportMissing | KILLED (17/19) |
| controlRun coerces reportMissing === true | KILLED (18/19) |
| stage() copies the whole scripts/ci | KILLED (18/19) |
| CI_STAGED_FILES drops docs-only/allowlist.mjs | KILLED (18/19) |
| CI_STAGED_FILES adds ci-admission.mjs | KILLED (18/19) |
| real runner reports reportMissing false (extra) | SURVIVED (19/19), Info I-1 |

## Ran
- `n7-mutants.test.mjs` 19/19 (parent 17/17); `n7-legacy-login-docs.test.mjs` 21/21; `git diff --check` clean.
- Not run: Docker runtime tests, full N7 mutation run, CI.
