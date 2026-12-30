# G5 J2 runner path design (REG-S11-G5-TRANSPORT)

## REVISION 1 (after independent review `113d33a0c`, verdict CHANGES_REQUESTED on `c61de3f09`)

**Status: DESIGN REVISION 1. NOT APPROVED.** It needs a new independent risk-4 review at the head of the commit that carries this revision (the earlier verdict binds only to `c61de3f09`). Nothing run, nothing deployed, nothing applied. Founder ruling unchanged: J2 first, then J1, J3 (NAT) not approved, TEST only, synthetic data, no general seed capability, no new AWS resource.

Labels: **VERIFIED** = read in this worktree at `origin/main` `582a1d8b1` (anchors below are at that head; the original body below cites older line numbers, the table in R2 supersedes them). **UNVERIFIED** = not provable from the repo. **MEASURED** = run in this session (only the one bcrypt format check in R3). Where this revision and the original body below disagree, this revision wins; superseded lines carry a `[SUPERSEDED by R#]` marker and stay readable.

### R0. The 7 required changes at a glance

| # | Required change (review) | Resolution in this revision | Status |
|---|---|---|---|
| 1 | Send a bcrypt hash, not the secret | `clientSecret` argument deleted; `secretHash` argument (cost 12, validated); the secret never leaves one runner process (R2, R3) | RESOLVED (design) |
| 2 | Record the authorisation boundary with evidence; stop calling it narrow | Wording corrected; `github.ref` condition withdrawn as a control; trust policy read made a precondition; two options, one default (R4) | **NEEDS FOUNDER CHOICE** (class D) |
| 3 | Fail-closed lifecycle | Pre-check aborts on any active DIRECT_SITE client; `retire` in `if: always()`; post-check must be 0; break-glass; `issue` = overwrite (R5) | RESOLVED (design) |
| 4 | No client ids in CloudWatch; name the pinned-test edits | Log line projected to action, exit, counts, runId; ids only in the invoke response; edits to 6 pinned places listed (R6) | RESOLVED (design) |
| 5 | Correct the fallback and the file list | Fallback sentence corrected, workflow and script changes listed for every use (R7) | RESOLVED (design) |
| 6 | Mandatory correlation | `runId` required on every action, in the log line and the evidence artifact (R6, R8) | RESOLVED (design) |
| 7 | Mandatory test set | Full positive and negative list T1 to T27 (R9) | RESOLVED (design) |

Result: **6 of 7 fully resolved at design level; 1 (change 2) needs a founder-level class D choice.** "Resolved (design)" means the design now states the control and its test; nothing is implemented or proven live.

### R1. Corrected answer (replaces section 1 rows "So what is J2?" and "Single blocker")

- **J2'** = move the probe to the runner. The runner generates a one-run signing secret in memory, computes `bcrypt.hash(secret, 12)` itself, sends **only the hash** to a new `issue` action of `fixture.direct-site-synth`, probes the public Demo URL, then `retire` revokes. The Lambda stores the hash verbatim and never sees the secret. No NAT, no endpoint, no new resource.
- The contract sentence "the secret never crosses this contract" stays **true** (`seed-contract.mjs:248`): its wording gains "a hash, never a secret may cross". The earlier "single blocker" (a secret crossing the payload boundary) **no longer exists**. What remains for the risk-4 review is smaller: a caller-chosen hash (entropy is the runner's job, R3), a CI-provisioned credential (R4) and the lifecycle (R5).
- J1 (private route) alternatives, for the record (ESTIMATE only, from public list prices, not measured; deployed App Runner ingress mode UNVERIFIED): (a) private path to App Runner needs private ingress plus an `apprunner.requests` interface endpoint (roughly USD 8 to 10 per AZ per month) and breaks the CloudFront origin; J3 NAT roughly USD 35 to 40 per month plus data and is not approved. (b) **in-Lambda in-process request**: no network, no new infra, no secret crossing, but it needs the API bundle inside the seed image (`apps/api/Dockerfile.seed:14,28` ships only prisma and selected sources; size and boot cost UNVERIFIED) and it proves guard and flag logic only, **not** CloudFront, App Runner ingress or headers. J1(b) is a legitimate fallback for evidence of the application contract; it does not replace the S11 journey on the deployed URL. Not designed here.

### R2. Corrected exact change (supersedes the section 2 table; none made)

| # | File:line (`582a1d8b1`) | Change | Status |
|---|---|---|---|
| 1 | `infra/src/kiorly-clinics-management-stack.ts:317` | PR 1046 only: append `fixture.direct-site-synth` to the `isDemoEnv` string (`demo.seed,fixture.kx-test-only-plan,fixture.kx-e2e-org,fixture.kx-s04-reviewer`); the `"migrate,seed"` branch untouched. | VERIFIED anchor |
| 2 | `infra/lambda/db-seed/seed-contract.mjs:248` and `:251` | Rewrite the header sentence to "No argument carries a secret: the runner sends a bcrypt hash, never a secret; the child never creates one for `issue`; only sanitized output leaves the handler". Add action `issue` to `DIRECT_SITE_SYNTH_ACTIONS`. | VERIFIED anchor |
| 3 | `seed-contract.mjs:277-288` | Args: `secretHash` (validator `directSiteSynthSecretHash`: `^\$2[ab]\$12\$[./A-Za-z0-9]{53}$`; required for `issue`; `UNKNOWN_ARGUMENT` for `ensure/retire/describe/verify-*`; never in `steps()` text, never echoed in an error: validators use fixed text, cf. `arg.secretString` at `:61-63`). `runId` (`^[0-9]{1,20}$`, **required for every action**; `0` is reserved for a manual break-glass run). `refine` at `:284`: extend the existing `baseUrl` refusal from `ensure\|retire` to `ensure\|retire\|issue`. | VERIFIED anchor, proposal |
| 4 | `seed-contract.mjs:316-345` (`sanitizeDirectSiteSynthResult`) | Add `issue` handling. Split output in two allowlists: (a) the **log projection** (new `directSiteSynthLogLine`): action, exit, `ok`, `code`, counts, `runId`. (b) the **response projection**: for `issue` only, `issued = { clientKey, clinicIdA, clinicIdB, clinicIdC, clinicianId, typeId }` with format checks (`ic_` key token, UUIDs). `:342-343` (a build id never starts with `ic_`) stays; its comment gains "describe fields only". | VERIFIED anchor, proposal |
| 5 | `infra/lambda/demo-seed/run.mjs:209-214` | Child env gains `DIRECT_SITE_SYNTH_SECRET_HASH` and `DIRECT_SITE_SYNTH_RUN_ID` (environment only, never argv; `echo: false` at `:210` stays). `:213` stops logging `JSON.stringify(result)`: it logs `directSiteSynthLogLine(...)`. The return value carries the response projection including `issued`. | VERIFIED anchor, proposal |
| 6 | `apps/api/prisma/direct-site-synth.seed.ts:144-175` (`ensure`), `:306-345` (CLI), header `:15` | `issue` = `ensure` with `secretHash: <supplied hash>` instead of `unknownSecretHash()` at `:166` (same `assertSyntheticAllowlist` at `:163`, same TEST and tenant guards `:72-105`). `issue` refuses with `FOREIGN_DIRECT_SITE_CLIENT_ACTIVE` when an active DIRECT_SITE client other than the synthetic one exists (the existing code at `:259-260` already names that code for `retire`). `issue` reads ids with `fixtureA`/`fixtureB` and the doctor and type lookups exactly as `verify` does at `:200-211`. The CLI reads the two new env vars and validates the hash again. Header `:15` becomes "The secret never reaches this code at all; the client key and ids appear only in the invoke response of `issue`, never in a log line". `retire` (`:254-261`) unchanged. | VERIFIED anchor, proposal |
| 7 | new `scripts/demo-direct-site-run.mjs` (runner side, one Node process, modes `precheck`, `run`, `retire`, `postcheck`) | See R3 and R5. Resolves `DbSeedFunctionName` and `AppUrl` from CloudFormation outputs exactly as `scripts/demo-env-deploy.sh:15` (`out`) does; refuses a function name outside `^kiorly-clinics-management-demo-DbSeedFn[A-Za-z0-9]+-[A-Za-z0-9]+$` (pattern at `scripts/business-only/s04-reviewer/founder-s04-reviewer.sh:17`, VERIFIED) and any `AppUrl` that is not `https`, carries credentials, is a pilot host (`DIRECT_SITE_SYNTH_PILOT_HOSTS`, `seed-contract.mjs`) or a production-labelled host (same rules as `directSiteSynthBaseUrl`, reused by import). | proposal |
| 8 | `.github/workflows/deploy-aws-demo.yml:14` (options), `:26-` (job), `:39` (guard), `:20-22` (concurrency) | Input `action` options become `[deploy, seed, direct-site-journey, direct-site-retire]`; new input `phase` (`n0\|booking`, default `n0`). The existing job `deploy-demo` gets `if:` limiting it to `deploy\|seed`. A **new job** `direct-site` (`if: action is direct-site-*`, `timeout-minutes: 20`) repeats the same checkout, `setup-node-deps`, the **same launch guard command** (`--target clinic-demo-test ... --resources "kiorly-clinics-management-demo"`) and the same OIDC step, and runs the four modes as separate steps (R5). Same workflow-level `concurrency: deploy-aws-demo` with `cancel-in-progress: false`: one deploy slot. **No `if: github.ref == ...` is added as a control** (R4). | VERIFIED anchors, proposal |
| 9 | `scripts/demo-env-deploy.sh:40-66` | **No change.** The new job does not go through this script (its `seed` payload is hard-coded at `:32`, usage line `:66`). Stated explicitly because the original text implied the script serves `ensure/retire/describe`. | VERIFIED |
| 10 | `scripts/seed-invoke.mjs:30-50` (preflight), `:73-75` and `:91-94` (`--secret-arg` from an env var), `:100-102` (payload file mode 600), `:111-113` (`rmSync` in `finally`) | No change. `secretHash` travels with `--secret-arg secretHash=KX_DIRECT_SECRET_HASH`; `runId` with `--arg`. | VERIFIED |

### R3. Hash handoff and how the verifier keeps its own secret out of logs (change 1)

**Order inside the single `run` step** (one Node process, `scripts/demo-direct-site-run.mjs run`):

1. `secret = randomBytes(32).toString("base64url")` (43 characters; the only source, no shell tool); runner-side assertion length >= 43.
2. Print `::add-mask::<secret>` **before any other use**.
3. `hash = await bcrypt.hash(secret, 12)` with `bcryptjs` (VERIFIED: `apps/api/package.json:64`, `apps/api/src/integrations/integration-token.ts:2,40-42`; resolved from the workspace with the `createRequire` pattern of `scripts/business-only/journey/s11-direct.mjs:43`). Validate the hash against the Lambda's regex before sending (fail early, no network). MEASURED locally in this session with `bcryptjs` from this repo's `node_modules` at cost 4: prefix `$2b$`, length 60, so the cost-12 shape `$2b$12$` plus 53 characters matches the regex; the cost-12 run itself was not executed.
4. Spawn `scripts/seed-invoke.mjs` (no shell, `execFileSync` argument array) with `env.KX_DIRECT_SECRET_HASH = hash`, `--arg action=issue --arg runId=<n> --secret-arg secretHash=KX_DIRECT_SECRET_HASH --out <RUNNER_TEMP file>`.
5. Read `issued` from the response file, mask `clientKey` and every id with `::add-mask::`, delete the response file immediately (`rmSync`, also on error).
6. Spawn `scripts/business-only/journey/s11-direct.mjs` with `env.BO_DIRECT_CLIENT_SECRET = secret` (that script reads it at `:56`, signs with `signKiorlyRequest`) plus `BO_DIRECT_CLIENT_KEY`, ids, `BO_DIRECT_BASE_URL` = the checked `AppUrl`, `BO_DIRECT_PHASE = phase`.
7. The process exits; the secret never reached disk, argv, `GITHUB_ENV`, `GITHUB_OUTPUT`, an artifact or a later step. The `retire` step needs no secret.

**Secret hygiene (the verifier's own secret):**
- In memory of one process; handed to exactly one child through its environment (the `s11-direct.mjs` process, which loads the workspace package `@kiorly/contracts` and its transitive `node_modules`: a residual, not zero, exposure).
- Children run with piped stdout and stderr; before anything is re-emitted to the job log, every occurrence of the secret, the hash, the client key and each id is replaced by `***`. `::add-mask::` (exact-string masking) is the second layer, not the only one.
- `set -x`, `bash -x`, `aws ... --debug`, `GITHUB_ENV`, `GITHUB_OUTPUT`, `GITHUB_STEP_SUMMARY` with values: forbidden in the new job and its script; a lint test greps for them (T22).
- Uploaded evidence is limited to: the scrubbed `ROW` lines (`s11-direct.mjs:36` writes `ROW\t<id>\t<status>\t<detail>`; the detail strings were not audited line by line: UNVERIFIED, the scrub covers it), the `describe` result lines, the launch-guard output, run id, actor, SHA. Never the response file.
- The Lambda never has the secret: its log, payload memory, child env, RDS row and any CloudTrail data event (coverage UNVERIFIED) carry a bcrypt hash of a 256-bit random value, which is not usable to sign. A hash is still never logged: it is not in `publicPlan` (argument **keys** only, `seed-contract.mjs:200-203`) and not in the log projection (R6).
- Caller-chosen entropy: the Lambda sees only a hash and cannot judge strength. Control: one generator, in the runner script, `crypto.randomBytes` only; test T21. Residual in R10.

### R4. Authorisation boundary (change 2): corrected wording, evidence needed, founder choice

Corrections to the original text (claims 10 and 11 of the review): the dispatch is **not** narrow at the AWS layer.
- Both `deploy-aws-demo.yml:44` and `deploy-aws.yml` use `secrets.AWS_DEPLOY_ROLE_ARN`. VERIFIED: the Demo workflow uses that secret; UNVERIFIED: that it is the LIVE pilot deploy role with AdministratorAccess and trust on `main` and `deploy/*` (memory note `aws-deploy-role-trust`, 10 Dec; trust JSON not read). The Demo workflow has no `environment:` gate (VERIFIED, `deploy-aws-demo.yml` contains none). So the narrowing is **code-level only**: the launch guard (`:39`, `launch-gates/guard-policy.json:17`), the per-function allowlist (`stack.ts:317`), the handler TEST-environment check (`run.mjs:156-164`) and the child guard.
- `if: github.ref == 'refs/heads/main'` is **withdrawn as a control** (a workflow file runs as it exists on the dispatched ref, so a ref that can assume the role can edit that line away). It may stay as a readable check inside the script, labelled "defence in depth, not a control".
- The real control is the OIDC trust `sub` condition. **Precondition before implementation: read and record the actual trust policy and attached policies of `AWS_DEPLOY_ROLE_ARN`** (MEASURED, by the founder or the coordinator; I have no AWS access in this task and did not read them).
- Policy step to name: this is the first CI run that provisions a signing credential for a public API (the S04 reviewer helper is founder-terminal only: `founder-s04-reviewer.sh:11` "not in CI"). The class D acknowledgement must name that, plus the admin-level trust anchor.

**Founder-level choice (class D, not decided here):**

| Option | What | Cost | My recommendation |
|---|---|---|---|
| P | Founder acknowledges, after the MEASURED trust read, that the trust is `main` only and that the dispatch uses the existing deploy role; code guards plus R5 lifecycle are the compensating controls | none; no IAM change | **Default**: stays inside the founder ruling (no new principal) |
| Q | New GitHub Environment `demo-direct-site` (branch rule `main`; required reviewer only if the plan allows it: UNVERIFIED for this repo's plan) plus an OIDC `sub` condition for it, ideally a **new** invoke-only role (`lambda:InvokeFunction`, `lambda:GetFunctionConfiguration` on the Demo `DbSeedFn`, `cloudformation:DescribeStacks` on the demo stack) | IAM change = privileged infrastructure access change: founder-only; a new principal contradicts the "no new principal" wording of the founder ruling | Later hardening, only if the founder wants it |

### R5. Lifecycle, fail-closed (change 3)

Job `direct-site`, separate steps, all on the one concurrency slot:

1. **precheck**: `describe` (runId required). The job **fails** when `activeDirectSiteClients != 0` (foreign **or** stale synthetic) and never calls `issue`. `describe` counts every active DIRECT_SITE client (`direct-site-synth.seed.ts:113,284`), so a stale client is caught too. Sets a step output `precheck=ok` only on success.
2. **run** (R3): `issue`, probe the public Demo URL (`phase=n0` before the founder gate, `booking` only in a separate dispatch after the founder opens the flag), step `timeout-minutes: 10`.
3. **retire**: `if: always() && steps.precheck.outputs.precheck == 'ok'`. Runs after success, failure, timeout and cancellation (`always()` also runs on cancel). Needs no secret. `retire` resets the hash and deactivates (`:254-261`).
4. **postcheck**: `if: always() && steps.precheck.outputs.precheck == 'ok'`; `describe`; the job **fails** when `activeDirectSiteClients != 0`.
5. **break-glass**: dispatch action `direct-site-retire` (runs only `retire` then `describe`, `runId` from the run, no secret) or, founder-only, the T-07 `retire` manual invoke (`runId=0`). A stale client from a killed runner therefore blocks the next run until one of these is done: fail-closed by design.

Definitions: `issue` is an **overwrite of the synthetic client's hash, i.e. rotation**; the previous secret stops verifying at once (the verified-secret cache is keyed on the stored hash, `platform-integration-client.service.ts:77`). Re-delivery of the same payload (Lambda sync retry) is harmless: same hash, same row. No IP binding is claimed: `ipAllowlist` is an exact-match list (`platform-integration-client.service.ts:111-118`) and unusable for hosted-runner addresses. No expiry exists (no column on `PlatformIntegrationClient`, `schema.prisma:3623-3639`); a schema change reaches LIVE and is not proposed for a test fixture. A concurrent in-Lambda `verify-*` or a manual `ensure` would reset the same hash (`:249`): the run then fails closed with 401, it never opens access. Both are unusable in the Demo stack after this design anyway (no egress), and the concurrency group does not cover manual T-07 calls: stated, not hidden.

### R6. Logging and the pinned invariants (changes 4 and 6)

- `run.mjs:213` today logs the whole sanitized result. After the change it logs only: `[demo-seed] direct-site-synth <action> exit <n> runId <id> <counts and booleans>`. `clientKey` and ids are returned **only** in the invoke response (written to the runner's response file, masked, deleted). The hash, client key and ids never appear in a Lambda log line (T14).
- `runId` is mandatory on every action of this operation, validated, logged, and recorded with actor, ref and SHA in the evidence artifact. Reason: CloudTrail Lambda data-event coverage is UNVERIFIED, so the Lambda line is the only AWS-side audit record.
- Pinned places this design edits on purpose; each edit must be named in the implementation PR, none slipped in:

| Pinned place | Today | Edit |
|---|---|---|
| `infra/lambda/db-seed/seed-contract.mjs:248` | "The secret never crosses this contract" | add "a hash, never a secret, may cross" |
| `seed-contract.mjs:342-343` | an `ic_` key is never a build id | stays; comment scoped to `describe` fields |
| `apps/api/prisma/direct-site-synth.seed.ts:15` | "secret and client key never reach a file, a log line or a result" | secret never reaches the code; key and ids only in the `issue` response, never a log line |
| `infra/lambda/demo-seed/run.test.mjs:400` | "created in the child's memory: never an argument ... a result field" | rewritten for `issue` (hash argument allowed; secret still never present) |
| `run.test.mjs:433-448` (`leaks` includes `ic_dsite_`) | no leak in result or log | log-line check **unchanged and kept**; the result check keeps for every action except `issue`, where only `result.result.issued` may hold the key and ids |
| `run.test.mjs:533` | the secret and key never reach the result or a log line | split into two tests: log lines never (all actions); result never except `issued` of `issue` |

### R7. Fallback and file list corrected (change 5)

The original sentence "`ensure/retire/describe` work from the same dispatcher with no code change beyond PR 1046" was **false** (the workflow input is only `deploy | seed`, `deploy-aws-demo.yml:14`; the script accepts `deploy|seed|status|destroy`, `demo-env-deploy.sh:66`, with a hard-coded seed payload at `:32`). Correct statement: **any** use of the operation, including `ensure`, `retire` and `describe`, needs PR 1046 **plus** the workflow input and new job (R2 item 8), the runner script (item 7) and the contract additions that make `runId` required (item 3). If the founder declines J2', `ensure/retire/describe` remain usable only by the founder through T-07 (the S04 helper pattern) and S11 stays BLOCKED, never green.

### R8. Where the audit record lives

Lambda log line with `runId` (R6); GitHub run id, actor, ref, SHA (immutable); OIDC session name (pattern UNVERIFIED); evidence artifact with `describe` before, after retire and after, the `issue` ok flag, scrubbed `ROW` lines, launch-guard output. CloudTrail `Invoke` data events: UNVERIFIED, not cited as evidence.

### R9. Mandatory tests (change 7). All fixture or script tests unless marked LIVE

Positive
- T1 `issue` then n0 probe row then `retire`: counts 0, 1, 0 (`describe`).
- T2 two `issue` calls leave exactly one active synthetic client; the first hash no longer verifies the first secret.
- T3 `retire` twice: second `deactivated: 0`, `activeDirectSiteClients: 0`.
- T4 `issue` returns `issued` only in the response projection; the log line has counts and `runId` only.

Negative authz and guards
- T5 operation absent from `SEED_ALLOWED_OPERATIONS` gives `OPERATION_NOT_ALLOWED` (`seed-contract.mjs:148`); mutant: delete the string from the list, test fails.
- T6 pilot string `migrate,seed` gives `OPERATION_NOT_ALLOWED`.
- T7 `issue` on the pilot `db-seed` handler gives `UNKNOWN_OPERATION` (`run.test.mjs:566` pattern).
- T8 `ENV_PRODUCTION_FIXTURE`, `ENV_NOT_TEST`, `ENV_UNDECLARED` (`assertDirectSiteSynthTestEnvironment`, `seed-contract.mjs`; handler `run.mjs:156-164`; child `direct-site-synth.seed.ts:72-78`).
- T9 `secretHash`: missing, wrong prefix, wrong cost (`$2b$10$`), wrong length, bad charset, each `MISSING_ARGUMENT` or `MALFORMED_ARGUMENT`.
- T10 `secretHash` passed to `ensure`, `retire`, `describe`, `verify-pre`, `verify-post` gives `UNKNOWN_ARGUMENT`.
- T11 `runId` missing or non-numeric on any action is refused.
- T12 `baseUrl` on `issue` is refused.
- T13 non-synthetic allowlist, non-`[TEST]` tenant, clinic outside A1/B1 refused (`assertSyntheticAllowlist`, `:99-107`).
- T14 log capture: the hash, the client key, the ids and the fake secret are absent from every stdout and stderr line of the handler, also when the child prints them (extend `capture` and the rig at `run.test.mjs:407-448`).
- T15 a foreign active DIRECT_SITE client makes `issue` refuse (`FOREIGN_DIRECT_SITE_CLIENT_ACTIVE`) and the job fail at `precheck` before `issue`.
- T16 CDK synth assertion: no function other than the Demo stack lists `fixture.direct-site-synth` in `SEED_ALLOWED_OPERATIONS` (covers the `kx-test` slug route: `DIRECT_SITE_SYNTH_TEST_ENVIRONMENTS` admits `test, demo, kx-test`).
- T17 `scripts/seed-invoke.test.mjs`: preflight refuses a function whose list lacks the operation, whose handler is not a strict handler or whose env is production-class (`seed-invoke.mjs:30-50`).
- T18 runner script test: refuses a function name outside the Demo regex (including the pilot `kiorly-clinics-management-DbSeedFn*`), a pilot, `http`, credential or production-labelled base URL.
- T19 runner script test: a failed `issue` or probe still triggers `retire`; a non-zero `postcheck` fails the job (workflow lint on the `if: always()` conditions).
- T20 workflow lint: the new job keeps `launch-guard.mjs --target clinic-demo-test` and `--resources "kiorly-clinics-management-demo"` and the `deploy-aws-demo` concurrency group (extend `launch-gates/tests/guard.test.mjs:24-25`); the pilot resource is refused.
- T21 runner script test: the secret is generated only by `crypto.randomBytes`, at least 43 characters; no secret in argv of any spawned process (spy on `execFileSync` args).
- T22 lint: the new job and script contain none of `set -x`, `bash -x`, `--debug`, `GITHUB_ENV`, `GITHUB_OUTPUT`; the response file is removed on success and on error.
- T23 scrub test: a fake child that prints the secret, the hash, the key and an id is re-emitted with `***` in place of each.
- T24 `retire` after `issue` stores an unknown hash and `activeDirectSiteClients: 0`.
- T25 `issue` is idempotent under re-delivery of the same payload (same hash, one client).
- T26 contract test: the `secretHash` value never appears in the `publicPlan` output nor in any `MALFORMED_ARGUMENT` message.
- T27 LIVE after the Demo redeploy, MEASURED when run: the CI role cannot make the **pilot** function run the operation (`OPERATION_NOT_ALLOWED` or unknown operation); read-back of the Demo function environment shows the new list and `SEED_ARTIFACT_VERSION` equal to the merged SHA; pilot and LIVE read-back unchanged.

### R10. Residual risks (accepted only with the founder's class D acknowledgement)

- A credential for the synthetic client exists for the length of one run; a killed runner can leave the client active (hash of a lost or leaked secret) until the next dispatch's precheck fails and `direct-site-retire` or T-07 `retire` is run. Impact: synthetic clinics A1 and B1 only; the flag stays OFF (403 `FEATURE_DISABLED`) until the founder gate.
- The admin-level CI role is the real trust anchor; this revision does not improve it (R4).
- Anyone who can `lambda:InvokeFunction` on the Demo `DbSeedFn` can call every allowed operation, including `issue`: the new thing they gain is a signing credential for the public Demo API (synthetic data). Acceptable for an AWS admin; a real new capability for T-07 and any future narrow invoker. Pinned here for the review record.
- Caller-chosen entropy: only the runner generator protects it.
- `s11-direct.mjs` runs with the secret in its environment next to workspace and transitive packages.
- Concurrent manual `verify-*` or `ensure` resets the hash: fail-closed 401.
- UNVERIFIED and not to be cited as evidence: CloudTrail data-event coverage, App Runner ingress mode, deployed image contents, hosted-runner reachability of the Demo URL, `GetFunctionConfiguration` on the CI role.

### R11. UNVERIFIED list, updated (the original 12 stand; changes)

- Item 11 (hash-only handoff feasible) is now **VERIFIED**: `bcryptjs` is a workspace dependency (`apps/api/package.json:64`), the hashing parameter is cost 12 (`integration-token.ts:41`), the format check was MEASURED at cost 4 (R3).
- Item 9 stays: no emitter for `BO_DIRECT_CLIENT_KEY` exists in `main` (`s11-direct.mjs:169` needs it); `issued` in the response is the proposed emitter.
- New UNVERIFIED: repo plan support for Environment protection rules (R4 option Q); step-output gating behaviour of `always()` on a cancelled job should be confirmed on first run (documented GitHub behaviour, not exercised here).
- Items 1 to 8, 10, 12 unchanged.

### R12. What the re-review should check

1. R0 table against the diff of this file only (docs). 2. R2 anchors still match the head. 3. R4: that the founder choice P or Q is recorded before implementation starts. 4. R9 completeness against the review's change 7 list. Verdict must bind to the exact head of this commit.

---

# ORIGINAL DESIGN (c61de3f09), kept readable; superseded lines are marked

## (original title) G5 J2 runner path design (REG-S11-G5-TRANSPORT, 31 Dec 2026)

Status: DESIGN ONLY. Nothing run, nothing deployed, nothing applied. Evidence: CODE_READ at `origin/main` `82db68a4e` unless labelled. Founder decision 31 Dec: Option A via reviewed PR (PR 1046, head `618f48dc`, appends `fixture.direct-site-synth` to the CDK TEST list at `infra/src/kiorly-clinics-management-stack.ts:317`); preference J2 (existing authorised runner), then J1 (narrow private route); J3 NAT not approved; the operation stays TEST-only, allowlisted, authenticated, auditable, idempotent, synthetic, with positive and negative authz tests.

## 1. Answer

| Question | Answer |
|---|---|
| Does an existing runner reach the seed Lambda with no new egress and no paid infra? | **Yes, as a dispatcher.** Workflow `Deploy Demo test environment` (`.github/workflows/deploy-aws-demo.yml`) already assumes the CI OIDC role (`:41-45`), passes the launch guard for target `clinic-demo-test` (`:38-39`, `launch-gates/guard-policy.json:17`) and invokes the Demo `DbSeedFn` (`scripts/demo-env-deploy.sh:27-38`, `aws lambda invoke` at `:34`). A GitHub-hosted runner has internet, so it can call the Demo URL. |
| Does it solve `verify-*` as written? | **No.** `verify-pre/post` run inside the Lambda (they need the DB, `direct-site-synth.seed.ts:199-251`) and `fetch` the Demo URL from isolated subnets (`:182`; `natGateways: 0` at `stack.ts:70`; endpoints only Secrets Manager, KMS, STS at `:235-258`). The probe secret is generated in the Lambda child and reset to an unknown hash in `finally` (`:219-220`, `:248-249`); it never leaves, so a runner cannot sign as that client (this is the tension named in the stack FYI, gap 2). |
| So what is J2? | **[SUPERSEDED by R1: hash, not secret] J2' = move the probe to the runner and hand the runner-generated secret INTO the Lambda** (never out). The runner creates a one-run secret in memory, sends it as a secret argument to a new `issue` action (precedent: `reviewerPassword` for `fixture.kx-s04-reviewer`, `run.mjs:120-121,203`; `--secret-arg` in `scripts/seed-invoke.mjs:73-75,91-94`), the Lambda stores only its hash, the runner probes the public Demo URL, then `retire` revokes it. No NAT, no endpoint, no new resource, no new IAM principal. |
| J1 fallback | Not minimal: the Demo API is a public App Runner service behind CloudFront; a private path from the isolated Lambda would need App Runner private ingress plus an `apprunner.requests` interface endpoint (breaks the CloudFront origin) or an in-Lambda `inject` that does not exercise the deployed ingress. Not recommended; no change designed. UNVERIFIED which App Runner ingress mode is deployed. |
| **[SUPERSEDED by R1: no secret crosses any more] Single blocker** | `issue` changes a reviewed security contract (a secret now crosses the Lambda payload boundary; contract header says "the secret never crosses this contract", `seed-contract.mjs:248`). It needs a new independent risk-4 review (the PR 943 APPROVE does not cover it) and a founder class D acknowledgement. Secondary: IAM `lambda:GetFunctionConfiguration` for the CI role is UNVERIFIED (section 4). |

[SUPERSEDED by R7: the next sentence is FALSE as written] Fallback if the founder declines the secret-in-payload change: `ensure`/`retire`/`describe` (no `baseUrl`) work from the same dispatcher with no code change beyond PR 1046; `verify-*` and S11 stay BLOCKED (never green).

## 2. Exact change (file anchors, proposed; none made)

| # | File:line (origin/main) | Change |
|---|---|---|
| 1 | `infra/src/kiorly-clinics-management-stack.ts:317` | PR 1046 only: append `fixture.direct-site-synth` to the `isDemoEnv` string; the `: "migrate,seed"` branch untouched. |
| 2 | `infra/lambda/db-seed/seed-contract.mjs:251` | Add action `issue` to `DIRECT_SITE_SYNTH_ACTIONS`. |
| 3 | [SUPERSEDED by R2 item 3: `secretHash`, not `clientSecret`] `seed-contract.mjs:277-288` | Add arg `clientSecret` (type: secret; 43 to 128 chars of `[A-Za-z0-9_-]`; required for `issue`, `UNKNOWN_ARGUMENT` for every other action; never in `steps()` effect text; never echoed in an error). `baseUrl` stays forbidden for `issue`/`ensure`/`retire`. |
| 4 | [SUPERSEDED by R2 item 4 and R6: ids only in the response, never logged] `seed-contract.mjs:316-345` | `sanitizeDirectSiteSynthResult`: for `issue` only, return allowlisted non-secret fields: `clientKey` (the `ic_` identifier, a public id, not a secret), and UUID-checked `clinicIdA`, `clinicIdB`, `clinicIdC`, `clinicianId`, `typeId` that the probes need (today `verify` reads them from the DB, `direct-site-synth.seed.ts:200-211`). Update the `ic_` guard comment (`:342`). |
| 5 | `infra/lambda/demo-seed/run.mjs:209-214` | Pass the secret to the child through its environment only (`DIRECT_SITE_SYNTH_CLIENT_SECRET`), keep `echo: false` (`:210`). Result stays the sanitized projection. |
| 6 | `apps/api/prisma/direct-site-synth.seed.ts:165-174` (+ CLI `direct-site-synth.cli.ts`) | `issue` = `ensure` plus: hash the supplied secret (`hashIntegrationSecret`, as at `:220`) instead of `unknownSecretHash()`. Same `assertSyntheticAllowlist`, same TEST/tenant guards (`:72-105`). `retire` (`:254-261`) already resets the hash and deactivates; no change. |
| 7 | [SUPERSEDED by R2 item 7 and R3: Node orchestrator, hash only] new `scripts/demo-direct-site-run.sh` (runner side) | Resolve stack outputs `DbSeedFunctionName` and `AppUrl` (as `demo-env-deploy.sh:25-31`); refuse unless function name matches `^kiorly-clinics-management-demo-DbSeedFn[A-Za-z0-9]+-[A-Za-z0-9]+$` (pattern from `founder-s04-reviewer.sh:17`) and `AppUrl` host equals the stack output (never a pilot host, never `prod/live/huawei`). Order: `describe` (before) → generate secret in memory (`openssl rand -base64 48 | tr '+/' '-_'`, `::add-mask::`) → `node scripts/seed-invoke.mjs --function "$FN" --operation fixture.direct-site-synth --arg action=issue --secret-arg clientSecret=KX_DIRECT_SECRET` → `BO_DIRECT_PHASE=n0 node scripts/business-only/journey/s11-direct.mjs` (already signs with `signKiorlyRequest`, `s11-direct.mjs:15,56`) → (after the founder flag gate, a separate run) `BO_DIRECT_PHASE=booking` → `retire` in an `always()` step → `describe` (after). Secret lives in the step environment only. |
| 8 | [SUPERSEDED by R2 item 8 and R4: the `github.ref` condition is not a control] `.github/workflows/deploy-aws-demo.yml:9-14` and `:47-51` | Add action `direct-site-journey` (option list) with a `phase` input (`n0|booking`); `if: github.ref == 'refs/heads/main'`; same guard, same OIDC role, same `concurrency: deploy-aws-demo` (`:20-22`, one deploy slot). No new role, no new secret. [SUPERSEDED by R2 item 9: no change to this script] `scripts/demo-env-deploy.sh:40-67` gets a `direct-site-journey)` case that calls item 7. |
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
| CI OIDC role `secrets.AWS_DEPLOY_ROLE_ARN` (`deploy-aws-demo.yml:44`) | `lambda:InvokeFunction` | Demo `DbSeedFn` | [see R4: this is the shared deploy role, not a narrow one] already used by `demo-env-deploy.sh:34` (PRIOR_REPORT: run `52643375732` success) | none |
| same | `lambda:GetFunctionConfiguration` | Demo `DbSeedFn` | `seed-invoke.mjs:87` needs it; `deploy.yml:109-110` already calls `seed-invoke.mjs` for the tofu staging function with its own role; for the CDK Demo role UNVERIFIED | if missing: **founder-only** IAM change (class D, C-G5/Q-815 conditions); alternative with no IAM change: read the function env from `cloudformation:DescribeStacks` outputs, or drop the preflight in this one path (weaker: do not) |
| same | `cloudformation:DescribeStacks` | demo stack | used at `demo-env-deploy.sh:25` | none |
| agent (human or LLM) | GitHub `workflow_dispatch` on `Deploy Demo test environment` | repo | existing GitHub write permission; no AWS credential, no permanent AWS role | none; **never add a permanent agent AWS role** |
| founder (MFA session, T-07) | invoke `describe/ensure/retire` manually | Demo `DbSeedFn` | founder-only | none; fallback only |

An agent never receives the OIDC session, the secret (runner process memory; see R3), the DB credentials or any Lambda output beyond the sanitized line.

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
- [SUPERSEDED by R6: runId is mandatory] Add one non-secret `runId` string to the payload args so the Lambda log line and the GitHub run correlate (small addition to item 3; optional).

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
11. [RESOLVED by R3/R11: hash-only handoff adopted] Whether the independent reviewers accept a runner-held, Lambda-hashed secret (class D) versus a hash-only handoff (`secretHash` argument; would require the runner to know the hashing parameters in `hashIntegrationSecret`, not read here).
12. Deployed App Runner ingress mode and whether the Demo stack is the only CDK TEST stack in use (OpenTofu staging apply state not evidenced; the stack FYI row 8).

worktrees removed: pending (this one), kept: 0
