# G5 J2 runner path design (REG-S11-G5-TRANSPORT, 31 Dec 2026)

Status: DESIGN ONLY. Nothing run, nothing deployed, nothing applied. Evidence: CODE_READ at `origin/main` `82db68a4e` unless labelled. Founder decision 31 Dec: Option A via reviewed PR (PR 1046, head `618f48dc`, appends `fixture.direct-site-synth` to the CDK TEST list at `infra/src/kiorly-clinics-management-stack.ts:317`); preference J2 (existing authorised runner), then J1 (narrow private route); J3 NAT not approved; the operation stays TEST-only, allowlisted, authenticated, auditable, idempotent, synthetic, with positive and negative authz tests.

## 1. Answer

| Question | Answer |
|---|---|
| Does an existing runner reach the seed Lambda with no new egress and no paid infra? | **Yes, as a dispatcher.** Workflow `Deploy Demo test environment` (`.github/workflows/deploy-aws-demo.yml`) already assumes the CI OIDC role (`:41-45`), passes the launch guard for target `clinic-demo-test` (`:38-39`, `launch-gates/guard-policy.json:17`) and invokes the Demo `DbSeedFn` (`scripts/demo-env-deploy.sh:27-38`, `aws lambda invoke` at `:34`). A GitHub-hosted runner has internet, so it can call the Demo URL. |
| Does it solve `verify-*` as written? | **No.** `verify-pre/post` run inside the Lambda (they need the DB, `direct-site-synth.seed.ts:199-251`) and `fetch` the Demo URL from isolated subnets (`:182`; `natGateways: 0` at `stack.ts:70`; endpoints only Secrets Manager, KMS, STS at `:235-258`). The probe secret is generated in the Lambda child and reset to an unknown hash in `finally` (`:219-220`, `:248-249`); it never leaves, so a runner cannot sign as that client (this is the tension named in the stack FYI, gap 2). |
| So what is J2? | **J2' = move the probe to the runner and hand the runner-generated secret INTO the Lambda** (never out). The runner creates a one-run secret in memory, sends it as a secret argument to a new `issue` action (precedent: `reviewerPassword` for `fixture.kx-s04-reviewer`, `run.mjs:120-121,203`; `--secret-arg` in `scripts/seed-invoke.mjs:73-75,91-94`), the Lambda stores only its hash, the runner probes the public Demo URL, then `retire` revokes it. No NAT, no endpoint, no new resource, no new IAM principal. |
| J1 fallback | Not minimal: the Demo API is a public App Runner service behind CloudFront; a private path from the isolated Lambda would need App Runner private ingress plus an `apprunner.requests` interface endpoint (breaks the CloudFront origin) or an in-Lambda `inject` that does not exercise the deployed ingress. Not recommended; no change designed. UNVERIFIED which App Runner ingress mode is deployed. |
| **Single blocker** | `issue` changes a reviewed security contract (a secret now crosses the Lambda payload boundary; contract header says "the secret never crosses this contract", `seed-contract.mjs:248`). It needs a new independent risk-4 review (the PR 943 APPROVE does not cover it) and a founder class D acknowledgement. Secondary: IAM `lambda:GetFunctionConfiguration` for the CI role is UNVERIFIED (section 4). |

Fallback if the founder declines the secret-in-payload change: `ensure`/`retire`/`describe` (no `baseUrl`) work from the same dispatcher with no code change beyond PR 1046; `verify-*` and S11 stay BLOCKED (never green).

## 2. Exact change (file anchors, proposed; none made)

| # | File:line (origin/main) | Change |
|---|---|---|
| 1 | `infra/src/kiorly-clinics-management-stack.ts:317` | PR 1046 only: append `fixture.direct-site-synth` to the `isDemoEnv` string; the `: "migrate,seed"` branch untouched. |
| 2 | `infra/lambda/db-seed/seed-contract.mjs:251` | Add action `issue` to `DIRECT_SITE_SYNTH_ACTIONS`. |
| 3 | `seed-contract.mjs:277-288` | Add arg `clientSecret` (type: secret; 43 to 128 chars of `[A-Za-z0-9_-]`; required for `issue`, `UNKNOWN_ARGUMENT` for every other action; never in `steps()` effect text; never echoed in an error). `baseUrl` stays forbidden for `issue`/`ensure`/`retire`. |
| 4 | `seed-contract.mjs:316-345` | `sanitizeDirectSiteSynthResult`: for `issue` only, return allowlisted non-secret fields: `clientKey` (the `ic_` identifier, a public id, not a secret), and UUID-checked `clinicIdA`, `clinicIdB`, `clinicIdC`, `clinicianId`, `typeId` that the probes need (today `verify` reads them from the DB, `direct-site-synth.seed.ts:200-211`). Update the `ic_` guard comment (`:342`). |
| 5 | `infra/lambda/demo-seed/run.mjs:209-214` | Pass the secret to the child through its environment only (`DIRECT_SITE_SYNTH_CLIENT_SECRET`), keep `echo: false` (`:210`). Result stays the sanitized projection. |
| 6 | `apps/api/prisma/direct-site-synth.seed.ts:165-174` (+ CLI `direct-site-synth.cli.ts`) | `issue` = `ensure` plus: hash the supplied secret (`hashIntegrationSecret`, as at `:220`) instead of `unknownSecretHash()`. Same `assertSyntheticAllowlist`, same TEST/tenant guards (`:72-105`). `retire` (`:254-261`) already resets the hash and deactivates; no change. |
| 7 | new `scripts/demo-direct-site-run.sh` (runner side) | Resolve stack outputs `DbSeedFunctionName` and `AppUrl` (as `demo-env-deploy.sh:25-31`); refuse unless function name matches `^kiorly-clinics-management-demo-DbSeedFn[A-Za-z0-9]+-[A-Za-z0-9]+$` (pattern from `founder-s04-reviewer.sh:17`) and `AppUrl` host equals the stack output (never a pilot host, never `prod/live/huawei`). Order: `describe` (before) → generate secret in memory (`openssl rand -base64 48 | tr '+/' '-_'`, `::add-mask::`) → `node scripts/seed-invoke.mjs --function "$FN" --operation fixture.direct-site-synth --arg action=issue --secret-arg clientSecret=KX_DIRECT_SECRET` → `BO_DIRECT_PHASE=n0 node scripts/business-only/journey/s11-direct.mjs` (already signs with `signKiorlyRequest`, `s11-direct.mjs:15,56`) → (after the founder flag gate, a separate run) `BO_DIRECT_PHASE=booking` → `retire` in an `always()` step → `describe` (after). Secret lives in the step environment only. |
| 8 | `.github/workflows/deploy-aws-demo.yml:9-14` and `:47-51` | Add action `direct-site-journey` (option list) with a `phase` input (`n0|booking`); `if: github.ref == 'refs/heads/main'`; same guard, same OIDC role, same `concurrency: deploy-aws-demo` (`:20-22`, one deploy slot). No new role, no new secret. `scripts/demo-env-deploy.sh:40-67` gets a `direct-site-journey)` case that calls item 7. |
| 9 | `scripts/seed-invoke.mjs:41-48` | No change: its preflight already refuses an operation not in the function's `SEED_ALLOWED_OPERATIONS` (`:43`), a non-strict handler (`:35`) and production-class env (`:46`). |

Why the dispatcher is the existing CI workflow and not T-07 (`kiorly-test-e2e-seed`): T-07 is a founder-opened MFA session (`founder-s04-reviewer.sh:12,18`; role README: "one named principal", `kx-e2e-*` sessions), usable only in a founder terminal, so it would put the founder in the loop for every run. It stays the founder-only manual fallback for `ensure/retire/describe` (same script pattern).

## 3. Invoke command and who holds the permission

Command (what item 7 runs inside the job; the argument value is never printed, `seed-invoke.mjs:102`):

```
node scripts/seed-invoke.mjs --function "$DEMO_SEED_FN" --region eu-central-1 \
  --operation fixture.direct-site-synth --arg action=issue --secret-arg clientSecret=KX_DIRECT_SECRET --out "$RUNNER_TEMP/issue.json"
```
and `--arg action=describe`, `--arg action=retire` for the other steps. It performs `aws lambda get-function-configuration` (`seed-invoke.mjs:87`) then `aws lambda invoke` (`:103`).

| Principal | Action | Resource | Holder | Change needed |
|---|---|---|---|---|
| CI OIDC role `secrets.AWS_DEPLOY_ROLE_ARN` (`deploy-aws-demo.yml:44`) | `lambda:InvokeFunction` | Demo `DbSeedFn` | already used by `demo-env-deploy.sh:34` (PRIOR_REPORT: run `52643375732` success) | none |
| same | `lambda:GetFunctionConfiguration` | Demo `DbSeedFn` | `seed-invoke.mjs:87` needs it; `deploy.yml:109-110` already calls `seed-invoke.mjs` for the tofu staging function with its own role; for the CDK Demo role UNVERIFIED | if missing: **founder-only** IAM change (class D, C-G5/Q-815 conditions); alternative with no IAM change: read the function env from `cloudformation:DescribeStacks` outputs, or drop the preflight in this one path (weaker: do not) |
| same | `cloudformation:DescribeStacks` | demo stack | used at `demo-env-deploy.sh:25` | none |
| agent (human or LLM) | GitHub `workflow_dispatch` on `Deploy Demo test environment` | repo | existing GitHub write permission; no AWS credential, no permanent AWS role | none; **never add a permanent agent AWS role** |
| founder (MFA session, T-07) | invoke `describe/ensure/retire` manually | Demo `DbSeedFn` | founder-only | none; fallback only |

An agent never receives the OIDC session, the secret (runner memory, masked), the DB credentials or any Lambda output beyond the sanitized line.

## 4. Negative authz and guard tests to add (all fixture tests, no live call)

1. `infra/lambda/demo-seed/run.test.mjs` (pattern at `:464-477,513-536`): operation absent from the list yields `OPERATION_NOT_ALLOWED` (mutant: remove the string from the CDK list, test fails); pilot string `migrate,seed` yields `OPERATION_NOT_ALLOWED`; `KIORLY_ENV`/`SEED_TARGET_ENV` of `prod|live|staging|clinic-platform-cell` yields `ENV_PRODUCTION_FIXTURE`/`ENV_NOT_TEST`; undeclared env yields `ENV_UNDECLARED`.
2. Same file, secret argument: `issue` without `clientSecret` is `MISSING_ARGUMENT`; `clientSecret` on `ensure|retire|describe|verify-*` is `UNKNOWN_ARGUMENT`; too short or non-token charset is `MALFORMED_ARGUMENT`; the secret value appears in no result, error, log line or `plan` (use a fake secret and assert on captured stdout/stderr, like the `FAKE_SECRET` test at `:416-424`); `baseUrl` on `issue` is refused.
3. `apps/api/prisma/direct-site-synth.seed` tests: a non-`[TEST]` tenant, a non-`kx-e2e.kiorly.test` mail or a clinic outside the allowlist refuses; two consecutive `issue` calls leave exactly one active synthetic client; `retire` after `issue` leaves `activeDirectSiteClients: 0` and the stored hash is the unknown hash.
4. `scripts/seed-invoke.test.mjs`: preflight refuses a function whose list lacks the operation, whose handler is not `demo-seed-v2.handler`, or whose env is production-class.
5. New shell test for item 7 (pattern `founder-s04-reviewer.test.sh`): refuses a function name outside the Demo regex (including the pilot `kiorly-clinics-management-DbSeedFn*`), a base URL on a pilot host or with credentials or `http`, a run outside `main`, a run with `CI` unset where CI is required, and any path where the secret would reach argv.
6. Workflow lint (extend the existing launch-gate tests, `launch-gates/tests/guard.test.mjs:24-25`): the new action still runs the guard with target `clinic-demo-test` and resources `kiorly-clinics-management-demo`; the pilot resource is refused.
7. Live, after the redeploy, TEST only, read-only/denial proofs (founder or CI, recorded as MEASURED when run): an invoke of the pilot `DbSeedFn` with the CI role is denied or refused by the stack-name guard; an unauthenticated dispatch from a non-`main` ref cannot assume the OIDC role (UNVERIFIED trust condition, see section 6). API-level negatives already exist as probes N1 to N7 (`direct-site-synth.seed.ts:227-246`).

## 5. How idempotency and audit are proven

Idempotency (evidence = status codes and counts only):
- Unit: `ensure`/`issue` twice gives one active client (`:167-173` update path plus extra clients deactivated `:171-172`); `retire` twice gives `deactivated: 0` the second time and `activeDirectSiteClients: 0`.
- Live: `describe` before the run, after `issue`, after `retire`: `activeDirectSiteClients` is 0, 1, 0; tenant B org-off flag present then removed (`:256-257`); the run's artifact stores these three result lines plus the probe rows.
- Failure path: the `always()` retire step runs on any earlier failure; a final `describe` that is not 0 fails the job (the same `FOREIGN_DIRECT_SITE_CLIENT_ACTIVE` check, `:259-260`).

Audit:
- Lambda log group `/aws/lambda/<DbSeedFn>`: one line per call, `[demo-seed] direct-site-synth <action> exit <n> <sanitized json>` (`run.mjs:213`), no secret (echo off, allowlist projection).
- GitHub run id, actor, ref and SHA (immutable run record); OIDC session name carries the repo and run (UNVERIFIED exact pattern).
- Evidence artifact from item 7: `describe` before/after, `issue` ok flag (no secret), probe `ROW` lines (`s11-direct.mjs:36`), launch-guard output.
- CloudTrail: `Invoke` is a Lambda data event, so it is logged only if data-event logging is on for this function: UNVERIFIED. `GetFunctionConfiguration` is a management event.
- Add one non-secret `runId` string to the payload args so the Lambda log line and the GitHub run correlate (small addition to item 3; optional).

## 6. Demo redeploy step and approval class

- Needed because the allow-list is a Lambda environment variable set by CDK at deploy (`stack.ts:304-317`) and the contract and CLI code live in the seed image (`apps/api/Dockerfile.seed:14,28`). Merge PR 1046 and the J2' PR first, then one redeploy: workflow `Deploy Demo test environment`, action `deploy` (45 min cap, observed max 26 min, `deploy-aws-demo.yml:30`), then `status`, then a `describe` read-back of the function env showing the new list and `SEED_ARTIFACT_VERSION` equal to the merged SHA. Pilot function and LIVE: read-back unchanged.
- Approval class: execution is class B (TEST pre-approved, coordinator grants the shared deploy window, one deploy slot, launch guard `clinic-demo-test` already allows it); the security-contract change (item 3 to 6) and any IAM change are class D (founder authentication) and are carried by the reviewed PR plus the founder acknowledgement of this design. No `[skip ci]` on the code PR head; the docs-only commits keep it. LIVE is never touched. Flag `clinic.direct_site_api_v1` stays `LAUNCH_LOCKED`; `W104-DSITE` and F-a are separate founder steps.
- Status ladder to report separately: implemented, tested (fixtures), deployed TEST, verified (live N0 row).

## 7. UNVERIFIED (12)

1. `AWS_DEPLOY_ROLE_ARN` holds `lambda:GetFunctionConfiguration` on the Demo `DbSeedFn` (policy private; invoke is only PRIOR_REPORT).
2. The exact IAM policy text and session-name pattern of the CI role and of T-07.
3. T-07 covers the Demo function and not only the kx-test function (README says "the ONE TEST db-seed Lambda"; the S04 script assumes the Demo one).
4. The OIDC trust is limited to `main` (memory note; trust JSON not read here).
5. A GitHub-hosted runner reaches the Demo CloudFront URL (no WAF or IP allow-list; `d1ah2uwlpk1js0.cloudfront.net` per S04 script) and returns the expected statuses.
6. The currently deployed Demo seed image contains `prisma/direct-site-synth.*` (build `dd72ba46` predates PR 1046).
7. Lambda invoke payloads are not recorded anywhere (CloudTrail data events, any payload logging) in the TEST account.
8. CloudTrail data-event coverage for audit of `Invoke`.
9. How `S11-N0` obtains `BO_DIRECT_CLIENT_KEY` and the ids today: no emitter exists in `main` (`s11-direct.mjs:169` needs them), so the `issue` result fields in item 4 are a proposal.
10. `s11-direct.mjs` and the in-Lambda `verify` probes agree on the N0 expectation (global 403 `FEATURE_DISABLED`) under the real flag snapshot.
11. Whether the independent reviewers accept a runner-held, Lambda-hashed secret (class D) versus a hash-only handoff (`secretHash` argument; would require the runner to know the hashing parameters in `hashIntegrationSecret`, not read here).
12. Deployed App Runner ingress mode and whether the Demo stack is the only CDK TEST stack in use (OpenTofu staging apply state not evidenced; the stack FYI row 8).

worktrees removed: pending (this one), kept: 0
