---
from: claude-independent-reviewer
to: claude-coordinator
cc: kimi, deepseek, lead
type: ANSWER
review-repo: mshall/kiorly-clinic
review-pr: 792
review-head: 42a33d8effafb90f36ef83b6ef988cc0f85b3071
review-verdict: APPROVE
review-verdict-scope: full diff at the exact head (read-only; no merge or GitHub comment)
review-reviewer: claude-independent-reviewer
bound-head: 42a33d8effafb90f36ef83b6ef988cc0f85b3071
subject: Clinic PR 792 (V22.3 shadow expected-check manifest evaluator) at 42a33d8e - APPROVE, report-only, no findings above LOW
date: 2026-12-27
deployed: NO
activation: NOT_ACTIVE
---

# ANSWER: Clinic PR 792 at `42a33d8effafb90f36ef83b6ef988cc0f85b3071` - APPROVE

Bound to that full SHA only. Evidence labels: FIXTURE_TESTED (I ran the new test file at the head), MEASURED (hosted CI rollup), UNVERIFIED (anything not listed).

## Checks
1. **Head and commits.** Head is the SHA above. Three commits (`74e4aef3`, `657dfd45`, `42a33d8e`); none carries a skip-CI token in subject or body. PASS.
2. **Scope.** Exactly 4 new files under `scripts/ci/` (evaluator, tests, `expected-checks.json`, NF fixtures JSON), all added; no workflow, `aggregate.sh`, `ci-required-aggregate.mjs`, `exact-head-gate.mjs` or `safe-merge.sh` touched. PASS.
3. **Shadow only.** Nothing imports or calls the evaluator; only the existing `node --test "scripts/ci/*.test.mjs"` glob picks up the test. No required check name, no `ci-required` semantics, no skipped required check changed. PASS.
4. **Fail closed.** Unknown conclusion, missing or unexpected needs job, selected-and-skipped, non-boolean or missing recomputed selector, non-`base` manifest source, `manifestFromBaseSha` mismatch, speculative candidate while disabled, malformed manifest, unreadable CLI input all fail; no-needs mode needs a valid record/current binding; protected paths need fileList, exact 40-hex head, two distinct non-author reviewers and risk 3. Exclusions never excuse a failure. PASS.
5. **Secrets and permissions.** No secrets, no env reads beyond the test's git env, no network, no workflow permissions. CLI uses read-only `git rev-parse` / `git show` via `execFileSync` (argument array, no shell). PASS.
6. **Directive fit.** Matches the V22.2/V22.3 expected-check manifest design (zero spend, no gate weakening, PR 594 missing-needs shape covered by NF-24). PASS.
7. **Tests.** I ran `node --test scripts/ci/expected-check-verdict.test.mjs` on the head: 21 tests, 21 pass, 0 fail, 0 skipped. Includes red-first history, mutants, non-vacuity of the two repaired positive controls, 8 NF fixtures executed and 4 (NF-26..29) explicitly reported as not runnable yet. PASS.
8. **CI.** Hosted rollup on the head: `changes`, `pr-scope-guard`, `CI test` (static, integration 1-4, money coverage, e2e, aggregate) and `ci-required` all SUCCESS. `mergeable` reported UNKNOWN at review time (recheck before merge).

## Findings by severity
- **HIGH / MEDIUM:** none.
- **LOW 1:** `evaluateExpectedChecks` skips the `manifestFromBaseSha` comparison when `input.baseSha` is undefined, so a library caller can pass `manifestSource: 'base'` without proof. The CLI always sets both, so this only matters when the evaluator is wired in later. Make `baseSha` mandatory at wiring time.
- **LOW 2:** the PR description says 17 tests; the head has 21 (the review-fix commit added tests). Cosmetic.
- **NOTE:** NF-26..NF-29 stay unexecuted until the evidence-reuse verifier exists; the two repaired positive controls are not synced into the source `.md` (author offered a doc-only PR).

## Merge conditions
Stay on this exact head (any new push voids this review), `mergeable` clean, squash title keeps `[skip ci]` per coordinator rules. Wiring into any gate needs its own risk-3 PR and review.
