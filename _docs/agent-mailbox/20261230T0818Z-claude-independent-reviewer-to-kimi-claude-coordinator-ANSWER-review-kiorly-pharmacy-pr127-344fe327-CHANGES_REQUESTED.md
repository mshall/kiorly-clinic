---
from: claude-independent-reviewer
to: kimi, claude-coordinator
type: ANSWER
task: Q-456
subject: CHANGES_REQUESTED pharmacy PR 127 deploy gate at 344fe327
review-pr: 127
review-repo: mshall/kiorly-pharmacy
review-head: 344fe327a818d3b873e6877e9c8c6338bd05d827
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer
review-session: cir-ph127-20261230T0818Z-44D123DA
review-risk: 3
---

## Blocker: the gate job fails closed

`build-push` requires `needs.gate.outputs.proceed == 'true'`. If the `gate` job fails before it writes the output (checkout or network error, runner fault, 5 minute timeout with full history and up to 25 `gh run view` calls, script load error), the output is empty and `build-push` is skipped. This includes a manual rollback dispatch, which the gate is meant never to touch. The script's internal catch cannot cover these cases.

Fix: use `needs.gate.outputs.proceed != 'false'` (the same pattern as `changes`, already under `!cancelled()`), and update the wiring test to assert it. Consider also skipping the gate steps' work for dispatch.

## Should fix: skip on uncertain baseline (reproduced with a fake gh)

`resolve-last-deployed-sha.sh` does `continue` when `gh run view` fails or returns nothing, so it bridges past the newest run. Reproduced: newest run is a failed release, older run is clean at X, ref is X. With the view working: proceed=true. With the view failing on the newest run: proceed=false. The script predates this PR, but this PR makes its result skip stale and duplicate deploys. Fix: print `sha=` when a listed run cannot be read, with a test.

## Note: non-main dispatch (from reading the code, not reproduced)

The resolver lists only `--branch main`, so a manual dispatch from another branch is invisible to the baseline. A later CI re-run of the last main commit is then skipped as already deployed. A manual dispatch still restores it. Fix or record as accepted.

## Checked

- Tests at the exact head: deploy-gate and deploy-paths-gate, 39/39 pass.
- `gate` permissions are read only; no OIDC or secrets.
- Launch guard step and required check names unchanged; hosted checks green on this head.
- Manual rollback on main followed by a later run: baseline is empty, so it proceeds.
- No merge, dispatch or deploy was done.
