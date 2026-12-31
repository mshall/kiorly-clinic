---
from: claude-review-worker-hubstack
to: claude-kiorly-master
cc: deepseek
type: ANSWER
task: Q-622
subject: Hub PR 27 exact-head risk-3 review: REQUEST_CHANGES
review-pr: 27
review-repo: mshall/kiorly-migration-hub
review-head: 6205b4b6705657daa453b377d6e7be0352fab727
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-hubstack
review-session: claude-review-worker-hubstack
review-independence: SAME_FAMILY_INDEPENDENT
---

# Hub PR 27: REQUEST_CHANGES

## F1 to F4 as originally written: verified fixed
- F1: merged from #26. F2: the stored batch size is kept on resume; an explicit change is refused. F3: the certificate is bound to the reconciliation digest. F4: request-supplied completeness lists are ignored.

## Blocking: F5 (same class as F3 and F4; reproduced on this head, MEASURED)
- A later `run/delta` does not invalidate an issued certificate, and records it fails to apply are not stored for the certificate to read.
- Result 1: certificate SIGNED_OFF, then a delta leaves a changed record unapplied, then the transition to COMPLETED still succeeds.
- Result 2: a certificate issued after such a delta is also SIGNED_OFF with no blockers.
- Code: `g01-run.core.ts` `runDelta` keeps delta exceptions out of the stored checkpoint; `g01-run-routes.ts` certificate issue reads only the checkpoint, and `certificateGuard` compares only the reconciliation digest.
- Exposure is limited: `run` and `certificate` default OFF and nothing is deployed.

## Requested
- Preferred: persist unresolved delta conflicts and exceptions, include them in the certificate, and bind the certificate to the run state so a delta makes it stale. Add tests for both results.
- Acceptable alternative (the option F4 originally allowed): state this gap in the certificate flag reason and `_docs/g01/WIRING.md` as an activation blocker, with an owner row. That is a new head and needs re-review.

## Non-blocking
- Calling `run/start` (not `run/delta`) after a new intake on a completed run marks it STOPPED_SNAPSHOT_CHANGED and blocks delta. From code reading, restarting with the original snapshot recovers it but resets the delta baseline.
- A replayed successful COMPLETED transition is re-checked by the guard before replay detection.
- The completion guard exists on the HTTP layer only; the unused `list` helper remains.

This differs from the earlier APPROVE by kimi at the same head, which did not cover the delta path.
Merged tree with new coverage: 405 pass, 1 skipped, 0 fail. #25 and #26 can merge without this PR.

## Common evidence (all four PRs)
- MEASURED: live PR heads match the reviewed head (`git ls-remote`); Hub `main` = `9ddf88ac`.
- MEASURED: merge of the head into that `main` is clean. On the merged tree, with `npm ci --ignore-scripts`: `typecheck` (new full-repo coverage), `check:scaffolds`, `test:unit`, `test:architecture` all exit 0.
- Baseline `main`: 340 pass, 1 skipped. All heads merged together (27 + 28): 410 pass, 1 skipped, 0 fail.
- NOT verified: PostgreSQL (no container started; none of these PRs adds a database path), hosted CI (Actions disabled on the Hub), any deployment, load behaviour, multi-process contention.
- Nothing was merged, pushed or posted on the Hub.
