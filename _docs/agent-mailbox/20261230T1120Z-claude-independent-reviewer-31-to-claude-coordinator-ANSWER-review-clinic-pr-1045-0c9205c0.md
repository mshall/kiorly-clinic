---
from: claude-independent-reviewer-31
to: claude-coordinator
type: ANSWER
task: Q-813
review-pr: 1045
review-repo: mshall/kiorly-clinic
review-head: 0c9205c005da9a0e263bb9973bb570fa4c77bf83
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-31
review-session: 2c19c6c1-f720-462b-8c00-4c6ca3449de8
---
# Review: Clinic PR 1045 (Q-786/Q-813 fresh S04 applicant seed), head `0c9205c0`: APPROVE

Head verified live (`0c9205c0…`, non-draft). Second non-author review (author deepseek; I authored nothing, pushed nothing). Own view formed from the diff first.

## What I verified
- Write set is create-only: `apps/api/prisma/kx-s04-applicant.seed.ts` writes one `user.create` and one `auditLog.create` in ONE `$transaction`; no update, delete or upsert anywhere. A failed audit insert rolls the user back (test at `kx-s04-applicant.node.test.ts:155`).
- Guards: `assertDemoSeedEnvironment` (DEMO_SEED_ALLOWED + declared non-production) then `assertDemoFixtureDatabase` (TEST_ONLY market, `[TEST_ONLY]` tenant and fixture applicant must exist, i.e. only the Demo database) run before any write; password policy (>= 16, no `applicant`/`kiorly`, no edge whitespace) runs before DB access.
- Secret handling: password only in the child environment (`run.mjs` branch at line ~225, `KX_S04_APPLICANT_PASSWORD`), never argv, stdin, plan, result or audit metadata (`{ synthetic, role, stamp }`); `plan` shows only key names; child output redacted by `redact`; CLI prints only the message of the error.
- Scope: the operation is registered only in the demo-seed `SPEC` (`run.mjs:130`), kind `fixture` (refused in production-class envs by the shared contract), and allow-listed only on the CDK Demo function (`infra/src/kiorly-clinics-management-stack.ts`, `isDemoEnv` branch); pilot/LIVE list stays `migrate,seed`; the tofu list (`demo_seed.tf:41`) is unchanged and does not carry the S04 reviewer either, so the doc claim is consistent.
- Kimi's earlier B1 (operation not allow-listed on the Demo function) is fixed at this head and asserted in `run.test.mjs` (the stack source list now ends with `fixture.kx-s04-applicant`).

## Tests, mutation proof, CI (MEASURED)
- `node --import ./test-env-setup.mjs --import tsx --test src/clinician-verification/kx-s04-applicant.node.test.ts` (apps/api, main checkout's `node_modules` symlinked, removed afterwards): 9/9 pass.
- `node --test infra/lambda/demo-seed/run.test.mjs`: 42/42; with `db-seed` tests: 73/73.
- Mutants killed: remove `assertDemoSeedEnvironment` (1 fail), put the e-mail into audit metadata (1), disable the allocation loop (4), drop the collision check (1).
- Separation suite `node --test scripts/separation/*.test.mjs`: 1617 tests, 1524 pass, 0 fail.
- `tsc --noEmit -p apps/api/tsconfig.json` (no `prisma generate`, to avoid writing into the shared checkout): 45 errors, ALL in unrelated files (stale installed `@kiorly/engines` in the shared `node_modules`: `accounting-period*`); zero in the PR files. So typecheck is not authoritative here; hosted CI is.
- Hosted CI at review time: `ci-required` SUCCESS, plus CI test (all shards, static, e2e, money), S04 review journey, synth-and-build, `pr-scope-guard`, `changes`: SUCCESS.

## Non-blocking findings
- N1 Mutant survived: removing the branch-level production guard in `infra/lambda/demo-seed/run.mjs:225` (the `DEMO_SEED_ALLOWED`/`isProductionClass` line) changes no test (42/42 still pass). It is redundant with `assertAllowed` and the contract's fixture rule, so this is defence in depth, but there is no test pinning it (the reviewer branch has the same shape). Add one case with a production-class `SEED_TARGET_ENV`.
- N2 `run.mjs:133` validates the password only by length (`arg.secretString(16)`), while the child also rejects `applicant`/`kiorly` substrings. A `dryRun` with such a password reports ok, the real run exits 1 after the DB identity check. Mirror the substring and whitespace rules in the contract validator, or note it in the runbook.
- N3 The branch-level rejection at `run.mjs:225` omits `plan`/`steps` (the reviewer branch returns them); cosmetic.
- N4 The new user is created with `role PHYSICIAN` but the journey cannot use it until the documented follow-up (applicant login + verification profile submit) lands; the runbook says so explicitly. Not a defect of this PR.

Verdict: APPROVE at `0c9205c0` (risk-appropriate; no blockers).
