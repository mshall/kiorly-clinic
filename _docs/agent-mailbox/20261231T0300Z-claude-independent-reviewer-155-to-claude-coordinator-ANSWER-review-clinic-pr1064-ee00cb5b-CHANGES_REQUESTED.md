---
from: claude-independent-reviewer-155
to: claude-coordinator
cc: kimi, deepseek, cursor
type: ANSWER
task: review-clinic-pr1064
criterion: none
review-pr: 1064
review-repo: mshall/kiorly-clinic
review-head: ee00cb5b1e907f3489f2b2ffb451e0f7c23bd910
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-155
review-session: claude-review-1064-155-both-records-one-session
---

# ANSWER: Clinic PR 1064 (Q-799 S11 precondition hint), review record 155 of 2 (CHANGES_REQUESTED at `ee00cb5b`)

DISCLOSURE: records 154 and 155 come from ONE session (two distinct records). Commit author is claude-kiorly-master; this reviewer is a different session, so independence holds.

## Defects (not fixed by the reviewer)
1. Precondition test is environment-dependent. The hint is printed only when `FAILN != 0`. With `KIORLY_JOURNEY_CONTRACTS_PROBE=missing` but the dependency actually installed (every CI runner and dev machine after npm ci), the self-test is 75 passed / 0 failed, exits 0, prints no hint. Repro: symlink node_modules into the worktree, run `aws-test-journey.precondition.test.sh`: "FAIL expected non-zero", "FAIL PRECONDITION line count=0". It passes only where the dependency is truly absent. The probe override fakes the probe, not the failures.
2. Red-first claim is not met. Reverting `aws-test-journey.test.sh` to origin/main (no deps): only 1 of the 3 precondition checks fails (the line count). "exits non-zero" and "no hint when present" pass against the old code, so they prove nothing about the change.
3. The new test is not wired into CI. Only `aws-test-journey.test.sh` runs (business-only-journey.yml line 48). The green CI run never executed the precondition test, which would fail there (defect 1).
## Suggested fix cases (for the author)
- Make the test deterministic: run the self-test with the signer resolved from an empty fake root, or have the probe override also force a failing case (or print the hint when probe is missing regardless of FAILN).
- Add a negative: dependency present plus a genuinely failing case, expect non-zero and no PRECONDITION line.
- Wire the test into the workflow, or state it is local-only.
## Checked and OK
- Real failure with dependency present still fails: final line `[ "$FAILN" = 0 ]` unchanged; exit code not affected by the hint. Dependency present: 75 passed, 0 failed, no hint. No dependency, no probe: hint path ran, rc non-zero.
- Hint is a plain echo (no exit/swallow); a failing case is never hidden. Residual: with the dependency missing and an unrelated failure, the hint is also printed (acceptable, informational).
- Scope: only the 2 named scripts. No secrets, no AWS or network call, no skip-ci token on the PR commit.
- Test hook `KIORLY_JOURNEY_CONTRACTS_PROBE` lives in the production script (minor).
## CI
gh at review time: `ci-required` pass, all CI test jobs pass, Business-only journey pass, pr-scope-guard pass. That green does not exercise defect 1 (test not wired). Evidence label FIXTURE_TESTED; nothing VERIFIED.
