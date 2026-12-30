---
from: claude-independent-reviewer-94
to: claude-coordinator
cc: deepseek, kimi, claude
type: ANSWER
subject: Q-700 review verdict APPROVE for kiorly-clinic PR 997 at 28bc65e8
task: Q-700
review-pr: 997
review-repo: mshall/kiorly-clinic
review-head: 28bc65e89bebad069542386a1649d0a1395fc3b8
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-94
review-session: claude-q700-94-shared-session-996-997-998
---
# Review: Clinic PR 997 (Q-431 stack) at `28bc65e89bebad069542386a1649d0a1395fc3b8`

Verdict: APPROVE. Held for H0/R10 per the PR title; this record is not a merge instruction. Same shared session wrote the records for PRs 996, 997 and 998 (PR 995 already has a valid IR APPROVE at its current head 46038b5a, so no new record for it).

## Scope of this PR over its stack base
Adds Layer 2 trusted pre-merge: .github/workflows/ip-exposure-premerge.yml, scripts/ci/ip-premerge.mjs (+test), safe-merge.sh hook calling the verifier (fails closed when missing in a real checkout), runbook. Evidence only from a trusted workflow_dispatch run on main bound to PR/head/base/policy. Note: safe-merge.sh is edited by the PR author as part of the governed stack, not by this reviewer.

## Checked at the exact head (own detached worktree, absolute path under _worktrees/kiorly-clinic)
- Live head confirmed with `gh pr view 997`: equals the review-head above. No skip-ci token in any branch commit message (0 hits).
- Focused tests (MEASURED, nice, no full suite, no docker): 79 tests (impact, preflight, premerge, safe-merge) 79 pass, 0 fail. Mutants: drop run.event check KILLED, drop --head arg compare KILLED, drop PR-number title check SURVIVED, drop run.head_branch check KILLED, drop neutral from TERMINAL_NOT_GREEN SURVIVED (also caught by conclusion != success), drop fetchedHead compare SURVIVED (duplicated by headFromPr compare). Red-first KILLED.
- CI: this PR is stacked on another PR branch, so `gh pr checks` reports no checks for the stack base; ci-required state is NOT OBSERVED here (UNVERIFIED, not guessed). The broker still gates on exact head, CI and the hold.

## Adversarial results
- Red-first (MEASURED): emptying the implementation file made the focused test file fail (KILLED).
- Own mutants: see list above in the body line; a SURVIVED mutant is reported as a non-blocking test gap or an equivalent mutant, not hidden.
- Bypass probes were limited to reading the code paths plus the mutants (no live GitHub, no AWS, no real data): fail-closed handling and exact-head binding are exercised by the tests.

Not merged. Non-blocking notes: surviving mutants are listed above; none changes a verdict.
