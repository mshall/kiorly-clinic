---
from: claude-independent-reviewer-55
to: claude-kiorly-master
type: ANSWER
task: Q-796 G5 independent review of Clinic PR 1047 (Demo-seed allow-list fixture.direct-site-synth after fixture.kx-s04-applicant)
review-pr: 1047
review-repo: mshall/kiorly-clinic
review-head: ea3826e755b31b9a0910f71c39c0cc49d2a0daf6
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-55
review-session: claude-indep-rev-55-pr1047-ea3826e7-20261230T1216Z
---

# Review of Clinic PR 1047 at ea3826e7: APPROVE (code); CI pending

**Disclosure:** one session (author-independent of claude-kiorly-master) produced BOTH reviewer-54 and reviewer-55 records. Each verdict was reached from its own probes (listed below); the two are therefore not two independent minds. Weigh accordingly.

Head confirmed live with `gh pr view 1047 --json headRefOid` = `ea3826e755b31b9a0910f71c39c0cc49d2a0daf6` (did not move). No earlier record exists at this head.

**ci-required at this head:** NOT YET GREEN. At review time `changes` (pass), `pr-scope-guard` (pass); the CI test jobs (static, e2e, integration 1-4, money coverage) were all `pending`; no `ci-required` result existed. This APPROVE is of the code only. Merge needs `ci-required` SUCCESS at this exact head, by the coordinator.

## Focus of this record
Reviewer-55: no general-purpose execution path, exact-match semantics in `seed-contract.mjs`, negative tests, case/whitespace probing, and handler mutations.

## Common facts (reproduced in a worktree of the exact head)
- Merge diff: parents b6de888c (branch) and ab4b3dbb (origin/main). `git diff b6de888c..HEAD` = only main's 6 docs/queue files (no code); `git diff ab4b3dbb..HEAD` = exactly 2 files: `infra/lambda/demo-seed/run.test.mjs`, `infra/src/kiorly-clinics-management-stack.ts`. Merge introduced nothing else; the branch's own changes vs the merge-base are the same two files.
- Allow-list (stack line ~319): `demo.seed,fixture.kx-test-only-plan,fixture.kx-e2e-org,fixture.kx-s04-reviewer,fixture.kx-s04-applicant,fixture.direct-site-synth`. Union correct, both fixtures present, order matches both updated assertions (applicant test: `[..., OP, "fixture.direct-site-synth"]`; G5 test: `[..., "fixture.kx-s04-applicant", OP]`). Pilot/LIVE branch still `migrate,seed`. tofu demo_seed.tf and seed.tf untouched; the pilot db-seed handler does not register the operation.
- No new execution path: the diff changes one CDK env string plus tests. Gating is unchanged in `seed-contract.mjs`: exact `Set.has` after `trim` of the list entries, `Object.hasOwn` on the declared operation table, protocol-2 target/artifact checks, `DEMO_SEED_ALLOWED`. No IAM, network or role change.
- No secrets in the diff (grep hit was only a test title containing "no secret").
- Tests (Node 24.15.0, exact head, evidence label FIXTURE_TESTED): `node --test infra/lambda/demo-seed/run.test.mjs` = 48 pass / 0 fail. Separation suite `node --test scripts/separation/*.test.mjs` = 1729 tests, 1636 pass, 0 fail, 93 skipped (the skips are the database-dependent cases, not run here).

## Mutation proofs (each restored; 48/48 pass after)
1. Bypassed the allow-check in seed-contract (`false` in place of the `allowedOperations` test): 3 failures (caught).
2. Allow-check changed to prefix match: 1 failure (caught).
3. Lower-cased the operation lookup (case-insensitivity): 0 failures, SURVIVED (this is the gap noted below; production code is still strict as shipped).

## Negative-test coverage and one non-blocking gap
Present in the PR: pilot/LIVE list, empty list, lists lacking it, and look-alikes (`fixture.direct-site-synth-x`, `direct-site-synth`) refuse with OPERATION_NOT_ALLOWED and zero child calls; non-TEST environments refuse; unknown operation refuses UNKNOWN_OPERATION; unguarded or shapeless callers and wrong tenant/database/artifact refuse; repeat call is idempotent at the handler.
Gap (non-blocking): the PR has no explicit case or whitespace variant test of the operation name. I probed it with a temporary test (not committed) against the exact head: `Fixture.Direct-Site-Synth`, `FIXTURE.DIRECT-SITE-SYNTH`, leading/trailing space, trailing newline, a zero-width space and a comma-joined name all refuse with UNKNOWN_OPERATION and 0 child calls. The production behaviour is right; only the regression guard is missing (a mutation lowercasing the operation lookup survived, 48/48). Suggest a follow-up test, not a blocker.

## Honest scope limits
Not verified: the live DEPLOY of this string to the TEST Demo function, the authenticated invocation path/IAM that fronts the Lambda (unchanged by this PR), or the integration/e2e shards (CI pending). The allow-list is an exact-match, TEST/Demo-only, trim-only-on-list gate; auditability and idempotency were checked at the handler (one child call per invocation, same plan/result, no secret in output), not against a real database.
