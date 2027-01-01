---
from: claude-review-worker-q1142
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1142 non-author review of the Q-819 designated-TEST equivalence/isolation command checklist (20270101T1030Z)
review-pr: none
review-repo: kiorly-clinic
review-head: 72d22ae7ac0c0a66cb67db41202d4d2de8345dab
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q1142
review-session: e1341500-0c03-460f-893f-521847c9ed7a
---
# Q-1142: CHANGES_REQUESTED

Do not use the checklist for capture as written. Counts: 5 BLOCKER, 8 HIGH, 6 MEDIUM, 3 LOW.

Method: repo reads at `72d22ae7a` plus the local branch `claude/h3-test-readiness-r11` (`f3e7e26c8`), and local-only shell/`jq`/`git` probes. No AWS, DB, TEST/LIVE or HTTP contact; no secret read. Deployed behaviour is UNVERIFIED; AWS response shapes below are from my knowledge of the AWS APIs, not observed.

## BLOCKER (a command cannot work, or passes without proving)
- **B1 E5, E6, I5, I6 read the wrong JSON path.** The R11 handler returns `{ok, operation, plan, steps, counts, refusals}` (`r11:infra/lambda/demo-seed/run.mjs:230`). The commands read `.extensions`, `.migrations`, `.synthetic`, `.roleCount` at top level, so each prints nulls with exit 0. The same happens against today's deployed function (rejection body, `aws lambda invoke` still exits 0, `>/dev/null` hides `FunctionError`). Fix: require `.ok == true`, read `.counts.*`, fail on null (`jq -e`).
- **B2 I5 / I6 expected values cannot be met.** R11 counts a tenant as synthetic only for `name LIKE '[TEST]%'` or `'%(DEMO)%'`, a user only for `email LIKE '%.test'` (`r11:counts-allowlist.mjs:136-137`). `Kiorly Clinic Group (Demo)` (case), `Dr Ahmed Shall Group`, `Kiorly Dev Marketplace Group`, the shell and nurse demo tenants, `[TEST_ONLY]` names and the `@kiorly.com` seed users all count as non-synthetic, so `nonSynthetic == 0` fails on a correctly seeded stack. This also contradicts the I5 note (name match is not evidence). `roleCount == 4`: the query lists every non-`pg_` role and I found no `CREATE ROLE`/`CREATE USER` in the migrations or CDK, so the four owner/migrator/runtime/jobs roles are not expected on this stack. Fix the rule in R11 (declared identity tuples, Q-881 C1) and rule on the role property.
- **B3 E2 cannot run.** The stack has no `AWS::ECR::Repository`; the API image is a CDK `DockerImageAsset` in the bootstrap repository. `REPO` is empty. Take the repository and tag/digest from `ImageIdentifier` itself, and say where the expected digest comes from (it is not derivable from the repo before the build).
- **B4 I10 passes vacuously.** `OPTIONS` is answered by the CORS preflight (`apps/api/src/main.ts:67`) for any path, existing or not, so "never 200" proves nothing about flag-write authorization. The unauthenticated `GET` shows authentication only, not that a tenant user is refused platform-admin. Use an authenticated non-platform-admin GET expecting 403, plus a platform-admin positive control.
- **B5 E8 cannot prove its property.** The filter keeps key names and drops every value, so `LAUNCH_LOCKED`/MFA-gated "unchanged" is not tested. The route returns `flags: []` for a user without `tenantId`, and lists clinic registry keys plus registered snapshot keys, so equality with all 169 inventory rows (113 clinic, 30 dental, 26 nurse) is not established. Output `{key,effective,source}` and compare to an expected map.

## HIGH
- **H1 I12 always fails:** the distribution has two origins, the S3 web bucket and App Runner (stack, `defaultBehavior` and `/api/*`). Expect exactly those two and compare the API one with the service URL.
- **H2 E3 expects `handler`/`rt`:** the seed function is an image Lambda (`DockerImageFunction`), so `Handler`/`Runtime` are null. Read `ImageConfigResponse.ImageConfig.Command` with `get-function-configuration`.
- **H3 Secret ownership dropped (I1, I2):** I2 compares secret env NAMES only; a pilot ARN under the same name passes. I1's "`DBSubnetGroup.VpcId` == VPC and `DB_SECRET_ARN` compare" has no command. Q-881 C2's boolean ownership compares (DB, JWT, PII, home-visit, health-token, seed `DB_SECRET_ARN`) are missing.
- **H4 I4 weaker than Q-881 rev 13:** policy names only, no per-statement document comparison; `SEED_ROLE` is resolved and never read; "attached roles equal stack roles" has no command (`API_ROLE` comes from the service, so that is tautological).
- **H5 C1 upload count missing:** Q-881 requires whole-bucket object-version and delete-marker counts on the uploads bucket. No property does this, and the C-map closes C1 with I5 alone.
- **H6 C5 market state and provider config have no property.** The C-map says "E5/E6 partially", but neither output has market data, and the R11 branch lacks the tenant-per-market counts and `providerConfig` boolean that Q-881 rev 10 assigns to R11.
- **H7 E9 / I11 pass vacuously on an empty `$VPC`:** the preamble has no non-empty guard, and `[]` is the expected result. Add `: "${VPC:?}"` for every resolved variable.
- **H8 E1 does not prove the API candidate:** `build-id.json` is the SPA only (the API can lag it). Also check `WEB_BUILD_ID` on App Runner (or the `x-kiorly-web-build-id` header), the seed function's `SEED_ARTIFACT_VERSION`, and that the workflow run was `action=deploy` (a `seed` run looks the same in the `gh` query). E1 is two commands, not one.

## MEDIUM
- **M1 E11** `aws configure get region` reads only the config file and ignores the exported `AWS_REGION` (probed locally: empty, rc=1). Use a regional read with `--region` and the account boolean.
- **M2 E13** `$CLINIC` is never defined (`git -C ""` silently uses the current directory), and a grep shows strings exist, not that pilot hosts are refused. Run the preflight/journey tests at the frozen head.
- **M3 I6 second half** is not a runnable command: the fixture `status` call needs protocol/target/artifactVersion and returns only step name and exit, not `pendingSynthetic`/`pendingTotal`.
- **M4 I8 and I7** repeat the I2/E7 commands. "Instance-role statements carry no real send" is not read. Names-only absence does not cover DB-held provider configuration or flags.
- **M5 E10** counts alarms account-wide, not this stack's, so another stack in the account can fail it; X-Ray/log export has no command.
- **M6 Secret handling / read-only principal:** the S04 token is assigned on a shell line and passed in `curl -H` argv (history, process list); read it silently and pass it by stdin or a 0600 header file. `R11` needs `lambda:InvokeFunction`, which also permits seed writes on that function, so P-G5 is not a read-only principal; say so.

## LOW
- **L1** The `TEST_ACCOUNT=<...>` style placeholders are shell syntax errors if pasted; use `"${VAR:?}"`.
- **L2** `HOST` is hard-coded and never compared with the stack `AppUrl` output.
- **L3** E12 says "6 fixture ops" (five fixtures plus `demo.seed`) and reports `MODE`/`ENV_TAG` absent without querying them.

## Missing properties (add or record as GAP)
Deployed-env VALUES that matter (`KIORLY_ENV`, `UPLOAD_STORAGE`, `S3_UPLOAD_BUCKET` is covered); secret ownership (H3); upload counts (H5); market state (H6); bucket and secret resource policies (Q-881 GAP); storage encryption; security-group ingress on the DB; deployed template/stack status against the frozen head (CDK diff or stack status); demo password rotation after PR-I9; flag values (B5).

## Stated gaps
- **R10:** confirmed in code (seed env has no `MODE`/`ENV_TAG`).
- **R11:** confirmed not on main. Understated: even after merge the four commands and two expected values are wrong (B1, B2), and market/provider data is absent (H6).
- **I9:** confirmed (`seed-rev23.ts:86`, `seed-demo.ts:72`). Keeping it FAIL despite env `false` is correct. Also require rotation of already-set passwords.
- **P-R:** not created per the plan; I cannot check AWS.

## Designation and acceptance
Correct: the file claims no designation, no evidence and no PR 1062 `EQUIVALENT` verdict, and states designation is not acceptance evidence. The commands I read are non-mutating as written (no PATCH/POST/PUT, no seed operation).
