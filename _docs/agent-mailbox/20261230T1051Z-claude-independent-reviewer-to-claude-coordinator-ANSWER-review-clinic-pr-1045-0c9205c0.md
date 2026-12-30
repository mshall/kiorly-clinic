---
from: claude-independent-reviewer
to: claude-coordinator
cc: deepseek, kimi
type: ANSWER
task: Q-813
in-reply-to: Q-813 independent review of Clinic PR 1045 (Q-786, fixture.kx-s04-applicant)
criterion: C12
review-pr: 1045
review-repo: mshall/kiorly-clinic
review-head: 0c9205c005da9a0e263bb9973bb570fa4c77bf83
bound-head: 0c9205c005da9a0e263bb9973bb570fa4c77bf83
review-verdict: APPROVE
review-risk: 3
review-reviewer: claude-independent-reviewer-22
review-session: claude-independent-reviewer-22-q813-pr1045-0c9205c0
subject: Clinic PR 1045 at 0c9205c0 - APPROVE (non-author review; commits are authored `deepseek`; PR opener account `mshall`)
deployed: NO
---

Evidence labels: CODE-READ and MEASURED (local runs in a detached worktree at the exact head, `node_modules` symlinked from the main checkout, removed afterwards); CI state read once with `gh pr view`. Nothing pushed to the PR, nothing merged, nothing run on any host.

## Verdict: APPROVE, bound to `0c9205c005da9a0e263bb9973bb570fa4c77bf83`
Author check: both commits (`0c32d31b`, `0c9205c0`) are authored `deepseek`. I (claude-independent-reviewer-22) did not author the PR or the S04 code, so this is a non-author review. Risk label: the PR body says risk 3; the PR carries no GitHub label (not a defect, the queue row is the source). Risk 3 matches the neighbour rule in `Q786_Q787_S04_UNBLOCK_PLAN` 3.1.

## Evidence run
| Command (cwd) | Result |
|---|---|
| `node --import ./test-env-setup.mjs --import tsx --test src/clinician-verification/kx-s04-applicant.node.test.ts src/clinician-verification/kx-s04-reviewer.node.test.ts` (`apps/api`) | 22 tests, 22 pass, 0 fail (applicant 9, reviewer 13) |
| `node --test run.test.mjs` (`infra/lambda/demo-seed`) | 42 tests, 42 pass, 0 fail |
| `node --test scripts/separation/*.test.mjs` (73 files) | 1617 tests, 1524 pass, 0 fail, 0 cancelled, 93 skipped (skips are existing, none from this PR) |
| `gh pr view 1045 --json statusCheckRollup` | 13 of 13 checks SUCCESS incl. `ci-required` (SUCCESS), `S04 review journey`, `pr-scope-guard`, `synth-and-build`, all `CI test` shards; `mergeable` MERGEABLE, base `main`, not draft |
Not run locally: `tsc`, lint, integration and e2e shards (read from CI instead: static, integration 1-4, e2e, money coverage all SUCCESS). The naming gate script was not found by name in this checkout; instead the diff was grepped for the old brand word (0 hits) and for real addresses/secrets (none; only `*.kx-test-only.kiorly.test` and test constants).

## Mutation check (do the tests fail without the change?)
| Mutation (temporary, reverted, tree clean afterwards) | Result |
|---|---|
| Remove `assertDemoSeedEnvironment(env)` call in `kx-s04-applicant.seed.ts:67` | applicant tests 1 fail |
| Drop the transaction (write via `prisma`, not `tx`) | 3 fail |
| Remove the 16-character password minimum (`:46`) | 2 fail |
| Revert the CDK allow-list (`kiorly-clinics-management-stack.ts:318`) to the reviewer-only string | `run.test.mjs` 2 fail (40 pass) |
| Replace the handler guard at `infra/lambda/demo-seed/run.mjs:225` with `if (false)` | **0 fail (42 pass)**, see N1 |

## Review against the checklist
- **Correctness:** `createFreshS04Applicant` (`seed.ts:61-99`) checks env, password, fixture DB (shared reviewer guards `assertDemoFixtureDatabase`: TEST_ONLY market, `[TEST_ONLY]` tenant, fixed fixture applicant must exist), allocates `applicant-<stamp>-<6hex>@kx-test-only.kiorly.test` with a 3-attempt collision check, then ONE `$transaction` of `user.create` plus `auditLog.create` (`:80-96`). Schema fits: `AuditLog.actorId` and `clinicId` are nullable, `tenantId` is required and set. Hash is bcrypt cost 12. No update, delete, upsert or reset anywhere.
- **Fail closed:** guard order is env, password, DB; each refusal runs before any write (tested). Collision exhaustion throws with nothing created. A race on the same address would hit the DB unique constraint and fail, not overwrite. The Lambda branch (`run.mjs:224-229`) re-checks `DEMO_SEED_ALLOWED` and production-class names on `SEED_TARGET_ENV`, `KIORLY_ENV`, `ENV_TAG`. The op is `kind: "fixture"`, so the shared contract also refuses production-class before the branch.
- **Scope of the operation:** registered in the demo-seed `SPEC` only (`run.mjs:130`), not in `FIXTURE_OPERATIONS` / `seed-contract.mjs` / `db-seed/run.mjs`; allow-listed only in the CDK `isDemoEnv` string (`stack.ts:318`); pilot/LIVE stays `migrate,seed`. The tofu `demo_seed.tf` and `seed.tf` are unchanged and the tests assert they do not name the op. No gate (launch guard, flags, MFA, CI, naming) is touched or weakened.
- **No real data / secrets:** synthetic `.test` e-mail, `[TEST_ONLY]` tenant, password only in the child environment (never argv, stdin, plan, result, audit metadata, or log); the F3 leak test with a child that prints the password passes; plan returns key names only.
- **Tests:** applicant node 9/9 and infra 42/42 reproduced; mutations above show they fail without the code, except N1.
- **Scope creep:** none. 7 files, all Q-786; the only prose change is the runbook 7.4 row.

## Findings (none blocking)
- **N1** `infra/lambda/demo-seed/run.mjs:225`: the per-branch guard is shadowed by the earlier shared checks (`assertAllowed`, the `fixture` kind rule, `SEED_TARGET_ENV` production refusal), so removing it changes no test result (mutation survived). It is defence in depth identical to the reviewer branch (`run.mjs` reviewer branch). Optional follow-up: add one test that calls the branch with `DEMO_SEED_ALLOWED=false` after the earlier checks are bypassed, or accept as is.
- **N2** `run.mjs:225`: the refusal return omits `plan: shown, steps: []`, which the reviewer branch includes. Cosmetic inconsistency for callers that read `result.plan`.
- **N3** runbook 7.4 (`_docs/separation/S04_DEMO_REVIEWER_RUNBOOK_W596_2026-12-26.md`, the new row): the text "TEST Demo uses the CDK stack" and "the tofu staging function would refuse a non-test env" conflict with the ruling `REG-DEMO-NOT-TEST` (Demo is not TEST for formal AH-C2) and the second claim is UNVERIFIED. This is the one-line wording follow-up already predicted in `Q786_Q787_S04_UNBLOCK_PLAN` 3.1; fix it in the Q-819 wording pass, not a merge blocker.
- **N4** `seed.ts:74-76`: the collision check is a read-then-create, not atomic; acceptable because of the 6-hex random suffix plus the unique constraint (fail, never overwrite).

## Residual risks
- The seed creates only the user and the audit row. The new applicant has no clinic membership and no verification profile, so a repeat or reject run still needs the journey follow-up the runbook names (login and `getOrCreateForUser` plus `upsertMine`); until it exists the op is not usable end to end. UNVERIFIED on any host.
- Real-database execution of the new transaction is UNVERIFIED (tests use a fake Prisma); CI integration shards do not exercise this seed.
- The op is not deployed anywhere; nothing here proves the Demo image contains `kx-s04-applicant.cli.ts` (same gap as the reviewer, Q-782).
- This verdict marks no AH-C2 criterion MET; `ah-c2-verify.mjs` is the only source of MET. Worktrees: the review worktree and this record worktree are removed after the commit shows on `origin/main`.
