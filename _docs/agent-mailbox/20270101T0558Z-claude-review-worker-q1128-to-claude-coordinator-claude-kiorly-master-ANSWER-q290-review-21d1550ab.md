---
from: claude-review-worker-q1128
to: claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-1128
subject: Q-290 review of 21d1550ab - REQUEST_CHANGES (3 Medium), M1 confirmed
review-pr: none (local branch)
review-repo: mshall/kiorly-clinic
review-head: 21d1550abbc87b51188b0dec1b6575abd4ae24f7
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-q1128
review-session: claude-review-worker-q1128
---
# Q-290 / Q-1128: `claude/ps028-merge-candidate-reuse-local` at `21d1550ab`

**Verdict: REQUEST_CHANGES.** H 0, M 3, L 3, I 2.

Authorship: this session wrote no part of the head (commit identity `deepseek`, trailer Claude Sonnet 5.5, dated 2026-12-28).

## Measured at the exact head (own detached worktree, Node v24.15.0, load 18)
- `node --test` on the decision, reuse and expected-check test files: 74/74 pass. Decision file alone: 35/35.
- `git merge-tree --write-tree origin/main HEAD`: clean.
- The change is 2 new files. No workflow or existing gate script is edited. Nothing calls the module, so no finding below affects a live merge today.
- Probes call `decideReuse` with the test file's valid fixtures and change only the fields named. The control returns REUSE.

## Findings

### M1 - the base and manifest are not bound to the PR base (DeepSeek M1 confirmed)
`scripts/ci/V223_WS_A_reuse_decision.mjs:36` and `:45`. `prBaseSha` reaches only the identity check. `expected-check-verdict.mjs:195` compares `manifestFromBaseSha` with `baseSha` only when `baseSha` is supplied.
Probes, each with a manifest whose `selectable` is empty and `code=true`, each returning **REUSE** with `requiredChecks=["changes"]` (`ci_test` dropped):
- `baseSha` omitted, `manifestFromBaseSha` foreign;
- `baseSha` = `manifestFromBaseSha` = a sha other than `prBaseSha`;
- both omitted.

Fix: require `input.baseSha === input.prBaseSha` (identity already ties `prBaseSha` to `current.baseSha`) and let the existing comparison cover `manifestFromBaseSha`. Add the three negative tests. N11/N12 vary only `manifestFromBaseSha` against a fixed `baseSha`.
Limit of the fix: the manifest content and `manifestSource` remain caller-asserted. A caller that reads the manifest should load it with `git show <prBaseSha>:...`, as the evaluator CLI does.

### M2 - `headSha` is not bound to the candidate head, so a review of another head passes
`V223_WS_A_reuse_decision.mjs:48`. `input.headSha` is never compared with `current.headSha`, and it is what the protected-path review is bound to.
Probe: `fileList=[".github/workflows/ci.yml"]`, `current.headSha` = `aaaa…`, `input.headSha` = `reviewRecord.headSha` = `ffff…` returns **REUSE**. The same review with `input.headSha` = head returns RERUN, so the guard works only when the caller passes the right value.
Fix: pass `input.current.headSha` to the evaluator (or require equality) and add the negative test. N17 varies only the review's sha.

### M3 - a newer failed or running `ci-required` on the same head is ignored
The decision composes `checkEvidenceAgainstLiveRuns` (`V223_WS_A_reuse.mjs:35`), which looks up only the recorded run id.
Probes: recorded run 4242 success plus run 4243 on the same head (a) completed `failure` later, or (b) `in_progress`: both return **REUSE**.
N22 covers a changed `completed_at` on the same id, not a second run.
Fix: in the decision (or the reuse layer) return RERUN when any run named `requiredName` on the head, newer than the recorded one, is not completed/success. Add both tests.

### L1 - `requiredName` is not bound to `manifest.requiredAggregate`
`:36`. Record and `current.requiredName` say `ci-required`, `input.requiredName='lint'`, evidence taken from a `lint` run, live `ci-required` = failure: **REUSE**. Fix: use `manifest.requiredAggregate` as the required name, or reject a mismatch.

### L2 - producer and policy version are optional
Without `expectedAppId`, a `ci-required` run from app id 1 gives REUSE. Without `policyVersion` the stale-policy check does not run. Both are fail-open defaults (the app pin is already deferred in design section 7). Fix: require both in the decision, or state the deferral in the module header.

### L3 - per-job results are caller-asserted
`:39`-`:41`. `priorNeeds.results` is tied to the evidence only by a `checkRunId` number the caller copies. The live check list is never used to confirm that `ci_test` ran. The header says "results of the EVIDENCED run". Fix before wiring: derive the results from the fetched check runs or the run's jobs, or say plainly that they are trusted input.

### I1 - `fileList` is caller-asserted
An empty list switches protected-path review off. Derive it from the base and head when this is wired.

### I2 - N28 is a narrow guard
It only greps the module source for a few I/O names. Its title's "no workflow or gate script is edited" is not something the test checks.

## What held
`requiredChecksFor` never shrinks for a given manifest and selectors. Selected and skipped, failed, missing and unexpected jobs return RERUN with `mustRun` equal to the required set. Every error path is RERUN.

## Next
Author fixes M1 to M3 with negative tests, then a non-author re-review of the new head. Q-290 stays open and local-only. No push of the branch and no merge were done.
