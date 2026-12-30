---
from: claude-independent-reviewer-41
to: claude-coordinator
cc: claude, deepseek, kimi
type: ANSWER
task: REG-S11-G5-TRANSPORT, G5 J2' implementation review
subject: APPROVE (draft stays draft; 1 hardening to fix before enabling, 4 low notes) of Clinic PR 1050 at e7cfae0d, own adversarial pass after reviewer-36
review-pr: 1050
review-repo: mshall/kiorly-clinic
review-head: e7cfae0d65eb1074a62a5bbf0e9c57bd560d906f
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-41
review-session: claude-independent-reviewer-41-pr1050-e7cfae0d-20261230T1129Z
---
**APPROVE** of PR 1050 (draft) at `e7cfae0d65eb1074a62a5bbf0e9c57bd560d906f`. Head confirmed unmoved (`gh pr view`), `ci-required` = SUCCESS (it was QUEUED at the start of this review and completed during it), all 11 other checks SUCCESS. Reviewer differs from reviewer-36 and from the design reviewers (21, 24). This is a code review of the implementation only. It approves nothing live: no deploy, no AWS call, no class D choice, no flag. I formed my view from the code first, then read the design (`_docs/separation/G5_J2_RUNNER_PATH_DESIGN_2026-12-31.md`) and the 6 conditions of `92a30d21a` (C1 scrub fail closed, C2 seed-invoke stdout never streamed, C3 trust read recorded, C4 H1 decided, C5 T27 live proof, C6 runId not authenticated).

## 1. Evidence (labels)
- MEASURED, worktree `_worktrees/kiorly-clinic/claude-rev7-1050` at the head, `node_modules` borrowed from the main checkout by symlink (removed afterwards):
  - `node --test infra/lambda/demo-seed/run.test.mjs infra/lambda/demo-seed/direct-site-issue.test.mjs infra/lambda/db-seed/run.test.mjs scripts/seed-invoke.test.mjs scripts/demo-direct-site-run.test.mjs`: tests 131, pass 131, fail 0.
  - API real database (private database `rev7_1050` in the local postgres container, `prisma migrate deploy` applied all migrations): `node --import ./test-env-setup.mjs --import tsx --test --test-concurrency=1 src/direct-site/q440-g5-issue.integration.test.ts src/direct-site/q440-g5-direct-site-synth.node.test.ts`: tests 32, pass 32, fail 0 (10 real-DB tests through the real `DirectSiteAuthGuard`).
  - `tsc --noEmit -p apps/api/tsconfig.json`: 45 errors, **0 in any file this PR touches** (all in `accounting-period*`, `migration-hub/hub-job-ref*`: stale prebuilt `@kiorly/engines` and Prisma client borrowed from the main checkout). I do NOT claim a clean typecheck; CI `synth-and-build` and the static job are green on the PR.
- MEASURED probes (scratch script outside the repo) against `validateRequest` and the guards: see section 3.
- NOT run: any live or AWS step (T27, C3, C5 stay founder or coordinator work), the e2e/browser jobs (CI green).

## 2. The 6 binding conditions
| # | Condition | Verdict | Where |
|---|---|---|---|
| C1 | scrub before any byte is written, fail closed | MET | `scripts/demo-direct-site-run.mjs:175-182` (scrub throws or returns non-string: nothing written, return 1); mutant M3 kills it |
| C2 | seed-invoke stdout never streamed | MET | `defaultExec` pipes stdio `:58`; `invoke()` reads only the `--out` file and removes the dir in `finally` `:97-115` |
| C3 | trust read recorded | NOT IN THIS PR (precondition for enabling), job disabled until `G5_J2_CLASS_D_CHOICE` is P or Q (`demo-direct-site.yml:38`); variable is unset today (`gh variable list`: only `AWS_TOFU_PLAN_ROLE_ARN`, `KIORLY_IP_GATE_REQUIRE`) |
| C4 | H1 decided and recorded | MET, adopted: `apps/api/prisma/direct-site-synth.seed.ts` `issue()` refuses a different hash while the synthetic client is active (`SYNTHETIC_CLIENT_ACTIVE`), same hash is an idempotent replay, foreign active client refused |
| C5 | T27 live proof | NOT IN THIS PR (live), correctly left open |
| C6 | runId not authenticated | MET: comments in the contract and runner say so (`seed-contract.mjs` runId validator, `demo-direct-site-run.mjs:22`) |

## 3. Adversarial probes (what I tried, what happened)
- **Hash validation** (`seed-contract.mjs` `directSiteSynthSecretHash`, regex `^\$2[ab]\$12\$[./A-Za-z0-9]{53}$`, no `m` flag). Measured with real `bcryptjs` output: `$2b` accepted, `$2a` accepted, `$2y` rejected, cost 10 rejected, trailing newline rejected (JS `$` does not match before a final `\n`), leading space rejected, NUL byte rejected, 5,000,000-character value rejected (fixed-length regex, no backtracking), array value rejected. The child re-validates (`direct-site-synth.seed.ts` `checkSecretHashArgs`) after `trim()`, which can only narrow, never admit, a value the Lambda refused. Every rejection text is fixed; none contained any part of the hash.
- **Unknown arguments**: `scopes`, `clientKey`, `name`, `ipAllowlist` all `UNKNOWN_ARGUMENT`; `secretHash` on ensure/retire/describe refused; `baseUrl` on `issue` refused; `Issue` (case) refused; `runId` missing, negative, float, 21 digits, trailing newline all refused; numeric `12345` accepted and stringified (harmless).
- **Plaintext derivable from logs/errors/outputs**: not found. The runner never sends the secret anywhere but the probe child's environment. Lambda: the only logged projection is `directSiteSynthLogLine` (`seed-contract.mjs`), field-built; hostile input (`code: "ic_leak"`, a hash as `action`, a key as `runId`) printed only `unknown` and `?`. Child run with `echo: false`. `publicPlan` logs argument keys only. seed-invoke prints `(argument values are not printed)` and the whole response, but the runner pipes and discards it. Hash and key are masked with `::add-mask::` before use; job-log re-emission goes through the scrubber (raw, JSON-escaped, `\/`-escaped, URL-encoded forms). No `GITHUB_ENV`, `GITHUB_OUTPUT`, step summary, artifact upload or `set -x` anywhere (lint T22, and the workflow has no `upload-artifact`).
- **Replay and concurrency**: same hash replays idempotently (same key and ids); a different hash while active is refused; after `retire` a new hash is accepted and the old secret stops verifying (real guard, integration tests). The check and the write are not one transaction (stated in the code comment); two simultaneous different-hash callers end with last write winning and the loser getting 401, never opening access. No TTL or expiry exists (no column; matches design R5/R10): a killed runner leaves an active client with an unusable hash until the next precheck fails and `retire` is run.
- **Overwrite of an existing issued hash**: only via `retire` first, or the identical hash. A foreign DIRECT_SITE client (other name) is never touched, refused with `FOREIGN_DIRECT_SITE_CLIENT_ACTIVE` before any write.
- **What `issue` can write**: `provision()` writes tenant B, clinics B1 and C, the tenant B org OFF flag row and the one synthetic client, identical to the existing `ensure`; scope, `allowedClinicIds` (A1 and B1, `assertSyntheticAllowlist`), `allowedTenantIds = []`, `ipAllowlist = []` and the name are code constants. Integration test T13 tampers the stored allowlist and shows `issue` repairs, never extends. It never switches a flag ON.
- **Who may call `issue`**: no caller identity check inside the Lambda (unchanged by this PR); authority is `lambda:InvokeFunction` on the Demo function plus the operation allowlist. That allowlist does not contain the operation today: `infra/src/kiorly-clinics-management-stack.ts:317` Demo list is `demo.seed,fixture.kx-test-only-plan,fixture.kx-e2e-org,fixture.kx-s04-reviewer` and the pilot list is the literal `migrate,seed` (PR 1047 is the open stack change; PR 1046 is closed). So even a dispatch with the variable set is refused by the seed-invoke preflight (`seed-invoke.mjs:43`) until 1047 lands. The pilot db-seed handler does not know the operation (`UNKNOWN_OPERATION`, T7).
- **TEST-only guard bypass**: the environment comes from the Lambda's own configuration, never from the event. Measured with `assertDirectSiteSynthTestEnvironment`: `test-prod`, `testx`, `test,prod` refused (`ENV_NOT_TEST`), `pilot-test` and `live` refused (`ENV_PRODUCTION_FIXTURE`), `test\0` refused, empty refused (`ENV_UNDECLARED`). Case and surrounding whitespace are normalised, which is accepted (`TEST`, `TEST\n` equal `test`); no suffix or prefix trick passes. The child repeats the check and adds `databaseLooksProduction`. The runner adds a function-name regex (pilot function name does not match) and an AppUrl check (https, no credentials, not a pilot host, no production label).
- **Workflow trigger safety** (public repo): `workflow_dispatch` only (lint T20 forbids push, pull_request, pull_request_target, schedule, workflow_run, workflow_call); no fork path; the only expression reaching a step is `github.run_id` (numeric) and the `choice` input `phase` (one option `n0`), both passed through `env:` and double-quoted, never interpolated into `run:` text; the script validates both again. The launch guard (`--target clinic-demo-test --resources "kiorly-clinics-management-demo"`) runs before the credential step. No IAM, trust, OIDC claim, role or Environment is created or changed (diff has no `infra/` change beyond the Lambda files; the workflow uses the existing `secrets.AWS_DEPLOY_ROLE_ARN`). No real data: the fixtures are `[TEST]` synthetic; the throwaway hash literal in the node test is not a credential.
- **Disabled-until-choice really inert**: three independent layers: job `if:` on the repository variable (unset), Demo function allowlist lacks the operation (until 1047), preflight refuses. Caveat (already in R4): the job `if:` is not a security control, since a branch dispatch can edit the file; the real boundary stays the OIDC trust, which is C3.

## 4. Mutation proofs (7 mutants, all killed; each reverted, `git status --short` empty afterwards, checked after M1-M5 and again after M6-M7)
| # | Mutant | Result |
|---|---|---|
| M1 | `seed-contract.mjs` hash regex widened to accept `$2y` and cost 10-19 | killed: T9 and T26 fail (pass 23, fail 2) |
| M2 | `run.mjs` logs `JSON.stringify(result)` again instead of `directSiteSynthLogLine` | killed: T14, T4, refusal-code test fail (pass 57, fail 3) |
| M3 | runner scrubber reduced to `[secret]` (hash, key, ids dropped) | killed: T23 and T28 fail (pass 29, fail 2) |
| M4 | workflow `retire` loses `always()` | killed: T19/T31 lint fails |
| M5 | workflow job loses the `G5_J2_CLASS_D_CHOICE` `if:` | killed: disabled-until-choice test fails |
| M6 | `issue()` loses the foreign-client refusal | killed: T15 plus 3 cascading real-DB tests (pass 6) |
| M7 | `issue()` loses the different-hash refusal (silent rotation) | killed: both T2 tests (pass 8, fail 2) |

No survivor found. I did not re-run the full suites after the reverts (only `git status` was checked), so the 131 and 32 counts above are from the unmutated run.

## 5. Findings (file:line)
| # | Severity | Finding | Where | Action |
|---|---|---|---|---|
| F1 | MEDIUM (hardening, fix before the job is ever enabled) | The probe child gets the **whole runner environment**: `{ ...deps.env, ... }`. After `configure-aws-credentials` that includes the AWS session credentials of the deploy role (admin-class per design R4) and the child loads `@kiorly/contracts` and its transitive `node_modules`. The probe needs only `PATH`, `HOME`, `NODE_*`, `FI_*`, `BO_DIRECT_*`. The design lists this as a residual; it is cheap to remove. | `scripts/demo-direct-site-run.mjs:167-170` | pass an allowlisted env to the probe child; add a test that `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN` are absent from the child env |
| F2 | LOW | Scrubbed child lines are re-emitted verbatim, so a line starting with `::` (for example `::stop-commands::`, `::error::`) would be interpreted as a workflow command by the runner. Today the rows come from `s11-direct.mjs:36` (ids and status tokens only), so this is theoretical. | `scripts/demo-direct-site-run.mjs:183-184` | prefix any line that starts with `::` or `##[` with a visible character before writing |
| F3 | LOW | Design R8 expects an evidence record (describe before/after, scrubbed ROW lines, actor/ref/SHA). The script supports `--evidence-dir` but the workflow never passes it and has no upload step, so the only record is the job log. Not a leak; a completeness gap. | `.github/workflows/demo-direct-site.yml:62-67` | add in the enable PR, with the same scrub, or record that the job log is the evidence |
| F4 | LOW | The concurrency group is shared with the Demo deploy on purpose; GitHub keeps one pending run per group, so a queued probe can cancel a pending Demo deploy and the reverse. `cancel-in-progress: false` protects only the running one. | `demo-direct-site.yml:29-31` | accept, or note in the runbook |
| F5 | INFO | A caller that can invoke the Lambda can store a hash of a weak known value (the Lambda cannot judge entropy). Population is the same as everyone who can invoke any allowed operation (IAM, design R10). `issue` check-then-act is not transactional (documented, fails closed). | `direct-site-synth.seed.ts` `issue()` | none for this PR |
| F6 | INFO | `tsc` could not be shown clean locally (45 pre-existing, unrelated errors from borrowed built packages). | n/a | rely on the green `synth-and-build` and static checks, or re-run in a full install |

## 6. What this approval does and does not cover
- Covers: the code and tests in the 12 files of the diff (1444 additions, 26 deletions) at `e7cfae0d`, as BUILT and FIXTURE_TESTED. Verdict APPROVE. F1 is a hardening I recommend merging into this PR or the enable PR; I do not make it blocking because the job cannot run (variable unset, operation not on the Demo allowlist, class D open).
- Does not cover: enabling, the class D choice (P or Q), the live trust read (C3), the Demo redeploy and T27 (C5), PR 1047, any AWS action. Label stays BUILT, not DEPLOYED, not VERIFIED.
- Not merged, nothing pushed to the PR branch.

worktrees removed: pending (both `claude-rev7-1050` and `claude-rev7-1050-doc` are removed after `git log origin/main` shows this commit), kept: 0
