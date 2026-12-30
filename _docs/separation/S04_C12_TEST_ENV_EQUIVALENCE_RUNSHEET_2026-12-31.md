# S04 / C12 designated-TEST runsheet: requirements, equivalence rows, seed, reviewer access, journey (Q-819)

Docs only. Nothing was executed: no AWS call, no host call, no seed, no deploy, no dispatch, no MFA. Companion to `S04_C12_TEST_ENVIRONMENT_EVIDENCE_PLAN_2026-12-31.md` (the plan, 25 prerequisites) and `DESIGNATED_TEST_ENV_DECISION_CARD_2026-12-31.md` (which stack). This file adds what those do not: one comparison row with a read-only command per dimension, and the ordered journey with expected evidence rows. Ruling applied, not reopened: `REG-DEMO-NOT-TEST` (Demo is not TEST for formal acceptance; Demo results are supplementary and never auto-count). No criterion is marked MET here; only `scripts/separation/ah-c2-verify.mjs` assigns MET.

Labels: CODE-READ, DOC-READ, PROPOSED (not built), UNVERIFIED (needs AWS, a host or a human). Statuses: implementation = docs BUILT; TEST = NOT_RUN; LIVE = NO; activation = NOT_ACTIVE.

## 1. What must exist for a designated TEST environment

| # | Needed | Done when (measurable) | State |
|---|---|---|---|
| R1 | Stack | One named Clinic stack in the TEST AWS account, not the pilot App Runner behind `clinics.test.kiorly.com` | UNVERIFIED (which stack is open: decision card) |
| R2 | Domain | One exact host recorded in the run sheet; `GET /build-id.json` on it equals the deployed head SHA | UNVERIFIED |
| R3 | Database | Postgres with all migrations applied (head equals `main`), EG market and plans, then market `TEST_ONLY` from `fixture.kx-test-only-plan` | UNVERIFIED |
| R4 | Seed function | Handler and `CodeSha256` recorded; `SEED_ALLOWED_OPERATIONS` holds `fixture.kx-test-only-plan` and `fixture.kx-s04-reviewer`; `DEMO_SEED_ALLOWED=true`; no production-class name | NOT_READY (allow-list gap: `demo_seed.tf:41`, `seed.tf:89`) |
| R5 | Identities | Scoped founder session role able to invoke and read config of that seed function only; synthetic applicant and `[TEST_ONLY]` tenant; reviewer user created by the operation, MFA enrolled by the founder | UNVERIFIED (private IAM policy; founder-only) |
| R6 | Flags | Flag snapshot for the flags the 20 steps touch recorded; `LAUNCH_LOCKED` and MFA-gated flags unchanged | UNVERIFIED |
| R7 | Deployed commit | Candidate head frozen in the manifest by the coordinator (all `null` today) | NOT_READY |
| R8 | Tooling | Helper and preflight accept the designated function and host; pilot-host denial in `lib.mjs`; S04 able to record PASS | NOT_READY (plan items 13, 17, 22) |
| R9 | Boundary | Providers `mock`, no real data or PHI, no Dr Ahmed data, pilot never a target | CODE-READ for refusals; runtime UNVERIFIED |

## 2. If the Demo stack is reused: one equivalence row each

Independent = a reviewer who did not build or operate either side records the method and both outputs on the same day. All commands are read-only and are run by the founder in the scoped session (or by a human with read access); an agent only receives pasted non-secret output. Placeholders in angle brackets. A mismatch is recorded, never explained away; any `DIFF` blocks the equivalence row.

| # | Dimension | Read-only command, run once per side (Demo and designated TEST) | Equal when | Known difference (CODE-READ) |
|---|---|---|---|---|
| Q1 | Deployed code SHA (web) | `curl -sS https://<host>/build-id.json` | same Clinic head SHA both sides | none known |
| Q2 | Deployed code SHA (API and image) | `aws apprunner describe-service --service-arn <arn> --query 'Service.SourceConfiguration.ImageRepository.ImageIdentifier'` then `aws ecr describe-images --repository-name <repo> --image-ids imageTag=<tag> --query 'imageDetails[0].imageDigest'` | same digest | Demo from `deploy-aws-demo.yml`, staging from `deploy.yml` |
| Q3 | Seed function code | `aws lambda get-function-configuration --function-name <fn> --query '{h:Handler,sha:CodeSha256,rt:Runtime}'` | same handler and `CodeSha256` | Q-782 covers Demo only |
| Q4 | Config (non-secret keys) | `aws lambda get-function-configuration --function-name <fn> --query 'Environment.Variables' ` piped through a key-name and allow-listed-value filter (print `SEED_TARGET_ENV`, `SEED_ALLOWED_OPERATIONS`, `DEMO_SEED_ALLOWED`, `MODE`, `KIORLY_ENV`, `ENV_TAG`; drop every other value) and `aws apprunner describe-service ... --query 'Service.SourceConfiguration.ImageRepository.ImageConfiguration.RuntimeEnvironmentVariables'` keys only | same keys; values equal or each difference listed | `SEED_ALLOWED_OPERATIONS` differs (`stack.ts:317` vs `demo_seed.tf:41`) |
| Q5 | DB schema | `node scripts/separation/c13-heads.mjs` (head tool) and, from the seed function, the migrate status read | migration heads equal; no pending migration | none known |
| Q6 | Identities | `aws iam get-role --role-name <role> --query 'Role.AssumeRolePolicyDocument'` for the scoped session role; DB role list (4 per database) by name; `status` of `fixture.kx-s04-reviewer` (read-only operation) | role names and trust shape recorded; `reviewerExists`, `applicantStatus`, `pendingSynthetic`, `pendingTotal` printed | stack-specific role names |
| Q7 | Feature flags | `GET https://<host>/api/v1/health/ready` (public, status only) plus the flag snapshot read from the TEST read path (Clinic PR 1061, draft, read-only, head `869c4c29`; not merged, so UNVERIFIED until it is) | every flag the 20 steps touch equal; `LAUNCH_LOCKED` and MFA-gated unchanged | not measured |
| Q8 | Infrastructure | `aws rds describe-db-instances --db-instance-identifier <id> --query 'DBInstances[0].[Engine,EngineVersion,DBInstanceClass,MultiAZ,PubliclyAccessible]'`; `aws ec2 describe-nat-gateways --filter Name=vpc-id,Values=<vpc>`; `aws cloudfront get-distribution-config --id <id> --query 'DistributionConfig.Origins.Items[].DomainName'` | engine, version, class equal or differences listed; no NAT; origin is not the pilot | CDK Demo vs OpenTofu staging shape (decision card E7, E8) |
| Q9 | Boundary | `git grep -n "clinics.test.kiorly.com" -- <evidence files>` returns nothing; providers read `mock` from Q4 | zero pilot hits; `MODE=mock` | Demo seed Lambda is `MODE=mock` (CODE-READ) |
| Q10 | Governance | register row naming reviewer, both SHAs, Q1 to Q9 outputs (SHA-256 recorded), coordinator decision | row exists before any Demo result is counted | none |

## 3. Synthetic provider applicant seed (steps, all PREPARED, NOT RUN)

| Step | Action | Source | Gate |
|---|---|---|---|
| 1 | `dryRun:true` then `ensure` of `fixture.kx-test-only-plan` on the designated function (protocol 2, target environment = the declared TEST name, artifactVersion read from the function) | `seed-contract.mjs:10-14,228-235` | Q3, Q4 equal; R4 |
| 2 | Applicant `applicant@kx-test-only.kiorly.test` exists in tenant `[TEST_ONLY] KX Pricing Fixture (removable)`, no verification yet | `kx-test-only-plan.seed.ts:89` (Clinic PR 1042 merged) | step 1 `ok true` |
| 3 | Direct-site synthetic seed (Clinic PR 1047, MERGED `0a5305483`): `fixture.direct-site-synth` allowed on the TEST Demo seed only; it refuses names other than `test`, `demo`, `kx-test` | `seed-contract.mjs:252`; `direct-site-synth.seed.ts:27` | needed only for the G5 sibling, not for S04 itself; a `staging` function name is refused (decision card E5) |
| 4 | Fresh-applicant operation `fixture.kx-s04-applicant` (Clinic PR 1045, open `0c32d31b`; the repeat-run path; commit `1e8d0ab1a` on the local branch is the Q-786 seed action) | queue Q-786 | optional for a single run |
| 5 | Provider half: `scripts/business-only/journey/remote-journey.mjs S04 --execute --base-url https://<TEST host>/api/v1` (`BO_EXTRA_TEST_HOSTS=<host>` only if the name has no `.test.` label, `lib.mjs:48-52`) | `remote-journey.mjs:217-221` | R2; pilot-host denial (plan item 22) |
| 6 | Read `status`: `applicantStatus PENDING`, `pendingSynthetic >= 1`, audit counts zero | `kx-s04-reviewer.seed.ts:153+` | step 5 |
| 7 | Retire at end of the whole window (not per run): `retireTestOnlyPricingFixture` | `seed.ts:115-121` | after E9 below |

Clinic PR 1061 (flags snapshot read path) is a DRAFT read-only change; it is a dependency of row Q7 only, never of the seed.

## 4. Reviewer access (who may do what)

| Actor | Access | Not allowed |
|---|---|---|
| Founder (authenticated, scoped session SSO-1) | invoke the TEST seed function; type the reviewer password twice (hidden); enrol the authenticator; open `/platform/verifications`; pick only the `[TEST_ONLY]` row; tick the four physician checklist items; approve | any other pending row; sharing a secret or MFA code in chat |
| Independent equivalence reviewer | read-only commands of section 2; records outputs and method | building or operating either stack |
| Agents | offline preflight on pasted values; provider half with the synthetic applicant credential; evidence registration | AWS calls, reviewer password, MFA, approving, touching the pilot host |
| Two verifiers (one foreign family) | rerun `ah-c2-verify.mjs` on registered evidence | marking MET by hand |

The reviewer user has `tenantId: null`, role `PLATFORM_SUPER_ADMIN`, no MFA bypass (`kx-s04-reviewer.seed.ts:57-67,88-90`). The platform queue is database-wide: open only the row whose organisation starts `[TEST_ONLY]` and compare `pendingSynthetic` with `pendingTotal` first.

## 5. Verification journey with expected evidence rows

Evidence rows E1 to E13 are defined in section 3 of the plan; this table orders them and binds each to the runsheet step. Every expected value is PROPOSED until observed. Evidence JSON is kept outside the repo with its SHA-256 recorded.

| # | Step | Expected evidence row (plan id) | Observed |
|---|---|---|---|
| J0 | Section 2 rows Q1 to Q10 filled by the independent reviewer (only if Demo is reused) | equivalence register row; no `DIFF` left | NOT_RUN |
| J1 | Environment binding: host, `/build-id.json` equals frozen candidate head, origin not pilot | E1 | NOT_RUN |
| J2 | Function readback plus `PREFLIGHT OK (offline)` | E2 | NOT_RUN |
| J3 | Seed `dryRun`, `ensure` | E3 (`ok true`, target environment named) | NOT_RUN |
| J4 | Provider half on the TEST host | E5 (uploads, `PENDING`, applicant gets 403 on the review queue) | NOT_RUN |
| J5 | `status` before | E4 (`PENDING`, `pendingSynthetic >= 1`, audit zero) | NOT_RUN |
| J6 | Founder: reviewer `ensure`, sign-in, authenticator, approve the `[TEST_ONLY]` row | E6 (decision line in chat, no secret) | NOT_RUN |
| J7 | `status` after | E7 (`VERIFIED`, `reviewerMfaEnabled true`, `clinician.verification.approved` count 1 with four checklist keys, plausible `reviewDurationMs`) | NOT_RUN |
| J8 | Verified-only capability check by the applicant (Q-787 R9) | E8 | NOT_RUN |
| J9 | `retire`, `status`; a pre-retire token answers 401 | E9 | NOT_RUN |
| J10 | S04 recorded PASS by a reviewed code change tied to J5 to J9 | E10 (needs F4 change) | NOT_RUN |
| J11 | Full 20-step run in one TEST window | E11 (`steps_pass 20`, `steps_non_pass 0`, `marketplace_requests 0`) | NOT_RUN |
| J12 | Register evidence with frozen heads; two verifiers; `node scripts/separation/ah-c2-verify.mjs` | E12 (C12 MET only from this output) | NOT_RUN |
| J13 | Pilot untouched | E13 | NOT_RUN |

## 6. Blockers (unchanged from the plan, restated)

1. No designated TEST environment is named (decision card; founder or coordinator class D). Everything in sections 3 to 5 waits on it.
2. Allow-list, helper, preflight and S04-PASS changes are unbuilt (plan items 11, 13, 17, 22); one reviewed PR set, risk 3, two non-author reviews.
3. Founder-only steps: IAM for the scoped session, reviewer password, MFA enrolment, the approval itself.
4. Siblings: S10, S11, B4 and the frozen candidate heads.
