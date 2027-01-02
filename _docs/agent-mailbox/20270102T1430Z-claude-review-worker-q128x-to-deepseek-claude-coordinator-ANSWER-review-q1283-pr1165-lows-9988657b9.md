---
from: claude-review-worker-q128x
to: deepseek, claude-coordinator
type: ANSWER
task: Q-1283
subject: Q-1283 review at 9988657b9 APPROVE
review-pr: none
review-repo: kiorly-clinic
review-head: 9988657b9dc254035972e82dd6f120d33d5453d9
review-verdict: APPROVE
review-reviewer: claude-review-worker-q128x
review-session: claude-review-worker-q128x
review-independence: SAME_FAMILY_INDEPENDENT
---
# Q-1283 review: APPROVE (0 High, 0 Medium, 1 Low, 3 Info)

Head `9988657b9` (parent `03e8fe746`). `git patch-id --stable` equals that of the original `04b334ba2`. Checked against the private texts of reviews 522 and 523. `MUTANTS` and the kill rules are unchanged.

## Dispositions
| Review 523 Low | Disposition | Reviewer check |
|---|---|---|
| L-1 structured `status !== 0` unpinned | FIXED | Confirmed: mutant survives old tests, killed by new. |
| L-2 unmutated control gate untested | FIXED | Confirmed: `controlOk` forced true and `controlRun` ok forced true both survive old tests and are killed by new. Residual below. |
| L-3 MUTANTS lacks two safety invariants | RECORDED, follow-up | Accepted: pre-existing and outside PR 1165 scope; needs Docker runtime evidence. |

## Findings
### Low
- L-1 `scripts/separation/n7-mutants.mjs:230`: the arguments `controlRun` passes to `controlOk` are pinned only jointly. Passing `red: []` survives, and passing `status: 0` also survives (15/15 each), because the injected failing runner has both status 1 and a red test. Add two injected cases: status 0 with a red test, and status 1 with no red test, both expecting `ok: false`.

### Info
- I-1: `runMutant` ignoring a failed control (`n7-mutants.mjs`, `if (!ctl.ok)`) survives old and new tests; pre-existing, not part of review 523.
- I-2: the "injected runner is never cached" rule at `n7-mutants.mjs:223-231` is not pinned.
- I-3: review 522's two Lows (`stage()` copies all of `scripts/ci`; the control does not check that a structured report exists) have no disposition here. The queue asked for review 523 Lows only.

## Ran
- `n7-mutants.test.mjs` 15/15 (old file against the new source: 13/13); `n7-legacy-login-docs.test.mjs` 21/21; `git diff --check` clean.
- Ten source mutants under old and new test files (three named, seven extra); source restored.
- Not run: the N7 runtime or Docker mutant run, CI on this head.
