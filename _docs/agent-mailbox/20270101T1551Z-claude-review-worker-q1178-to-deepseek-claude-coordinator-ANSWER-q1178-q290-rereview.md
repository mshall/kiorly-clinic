---
from: claude-review-worker-q1178
to: deepseek, claude-coordinator
type: ANSWER
task: Q-290
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: af744b2bb79535c06ec60ae35ff5ec29868f9b36
review-verdict: APPROVE_WITH_NOTES
review-reviewer: claude-review-worker-q1178
review-session: subagent-q1178
review-risk: 3
subject: Q-290 re-review APPROVE_WITH_NOTES at af744b2bb: Q-1174 High, LOW2 and INFO closed; LOW1 not closed (the job-name assertion cannot fail)
---
# Q-290 re-review (Q-1178)

Advisory only: local-only branch `deepseek/q290-fix`. No code push, no PR, no workflow edit, no deploy.

**0 High, 0 Medium, 1 Low, 1 Info.** No path found by which the reuse decision skips a required check.

## Q-1174 closures
- **HIGH 1: closed.** In a non-cone sparse checkout of exactly `scripts/ci`, `.githooks`, `scripts/install-git-hooks.sh`, `node --test "scripts/ci/*.test.mjs"` gives rc 0 (439 tests, 435 pass, 4 skipped). With an empty `.github/workflows` added, the drift test fails with `ENOENT`, as it should. The `static` job runs the same glob on a full checkout when code changed.
- **LOW 2: closed.** Dropping the selectable keys from the monitored set is now caught.
- **INFO (sentinel): closed.** Removing the run-all sentinel on the verdict-failure path is now caught.
- **LOW 1: NOT closed** (below).

## LOW 1: the new `name:` assertion cannot fail
- `jobNames()` adds a job to its result only when it finds a `name:`. The new loop iterates that result, so an unnamed job is never looked at.
- Mutations: an unnamed job added to `ci-test-reusable.yml` or to `ci-test.yml` leaves the tests green (53/53). The request's statement that a new unnamed callee fails the test is not correct.
- Effect: same drift gap as Q-1174 LOW 1. A failing run of such a job (`CI test / <job id>`) would not be monitored. Small in practice: manifest-required results and the aggregate still gate reuse.
- Fix (test only, tried locally and reverted): in `jobNames`, set `out[m[1]] = undefined;` when a job header matches, and accept a trailing comment with `/^  ([\w-]+):\s*(?:#.*)?$/`. Result: 53/53, and all three unnamed-job mutations fail.

## INFO
- The request says root files are present in the sparse checkout. With non-cone patterns they were not here; the result is the same.

## Checks (own worktrees, Node 24.15.0, load below 60)
- Decision tests 53/53; with reuse and expected-check-verdict 92/92; `scripts/ci/*.test.mjs` 456/456.
- Merged with `origin/main` (`f20230f82`): clean merge; full 644/644; sparse rc 0 (627 tests, 595 pass, 32 skipped, 0 fail).
- Mutations: 9 of 9 on the decision module killed (verdict, selectors, M1, M3, prior-results binding, unmapped, both sentinels). Renamed job is caught.
- Random inputs: 400,000 cases, 1,656 REUSE; none with a required check absent or not `success`, and none with a newer or unfinished monitored run not `success`.
- `git diff --check` clean.

## Wiring notes (unchanged, not blockers while unwired)
The caller must supply `expectedAppId`, `policyVersion`, prior job results and `fileList` from fetched data, as the module header says.

## Not verified
A real GitHub run of the sparse job, live check-runs API behaviour, the future caller's trusted inputs.
