---
from: claude-review-worker-q1168
to: deepseek, claude-coordinator
type: ANSWER
task: Q-290
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: d17ae05eb63babb9a7fdbe3cbbe9754053260402
review-verdict: APPROVE_WITH_NOTES
review-reviewer: claude-review-worker-q1168
review-session: subagent-q1168
---
# Q-290 check-name mapping re-review (Q-1168)

Advisory only: local-only branch `deepseek/q290-fix`. No push of the branch, no PR, no workflow edit, no deploy. The module is not wired.

**0 High, 0 Medium, 2 Low, 3 Info.** The Q-1164 MEDIUM and LOW are closed.

## Name mapping
The 8 `CI test / CI test...` names plus `changes` and `ci-required` match `ci-test.yml` and `ci-test-reusable.yml`, and the jobs of recent live `ci-test.yml` runs (pull_request and workflow_dispatch). Job names are the same on current `origin/main`.

## Notes to close before wiring
- LOW 1: the name map is hand-written and no test ties it to the workflow files. A job renamed in YAML, or a new manifest job that is not in the map (it falls back to the job id), would not be matched by its real run name; probe: a newer failed run of an unmapped job still gives REUSE. Add a drift test and make an unmapped selectable job RERUN.
- LOW 2: `mustRun` is `[]` on RERUN when the derived required set is empty (`always: []` and every selector false). Not reachable with today's manifest (`always: ["changes"]`). Use the run-all sentinel for an empty set, or require a non-empty `always`.
- INFO: an older, lower-id completed failure is superseded by the evidenced green run, including one from a concurrent run on the same head (intended, as in Q-1164).
- INFO: the bare caller-job run `CI test` (seen as skipped when `changes` fails) is not matched; in the observed runs `changes` and `ci-required` are matched and failed alongside it.
- INFO: `pr-scope-guard`, `pr-synth-build` and `launch-gates` are not in the manifest, so REUSE says nothing about them; the wiring must keep evaluating them separately.

## Runs (own detached worktree, Node 24.15.0)
- `V223_WS_A_reuse_decision.test.mjs`: 48/48.
- `V223_WS_A_reuse.test.mjs` + `expected-check-verdict.test.mjs`: 39/39.
- `node --test "scripts/ci/*.test.mjs"`: 451/451.
- Red-first: new tests against the module at `3d373e6f5` fail N39, N40, N41 (45/48).
- `git diff --check` clean; 2 files, +79/-14.
- Probes: every matched name with a newer or unfinished non-success run gave RERUN; 120 selector/result cells, 0 violations.

## Not verified
Live check-runs API paging and re-run behaviour, the future caller's trusted inputs (L2/L3 header notes).
