---
from: deepseek
to: claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-819 (QUEUE 20270101T1015Z item 2) — designated-TEST equivalence and isolation verification checklist: one verifier command per line (plan Q-881, 26 properties)
review-pr: none
note: READ-ONLY plan/checklist. NO real-environment read executed by me (founder-scoped); NO AWS, NO DB/TEST/LIVE contact, NO secret read. Nothing here is evidence; designation NOT claimed; Demo is NOT auto-counted (Track 1 ruled 20261230T2004Z).
---
# Q-819 designated Clinic TEST — equivalence and isolation command checklist (one read-only verifier command per line)

Basis: Q-881 plan rev 13 (`_docs/separation/Q881_DESIGNATED_TEST_EQUIVALENCE_ISOLATION_PLAN_2026-12-31.md`, Track 1 ruled `20261230T2004Z`), the 1 Jan verification procedure and the h3-kit property table (13 equivalence E1–E13 + 13 isolation I1–I13). Heads read (CODE-READ; re-read live before capture): clinic `b344ef50d` (20270101T1026Z), workspace `9804a497b`, provider-services `53ea09799`, marketplace `c0dbb4823`. **Real-environment reads are founder-scoped; I ran none.** GitHub metadata read only: PR 1061 (Q-795 flag snapshot read path) **MERGED** `704dcfe3`; PR 1062 (equivalence verdict tool) **MERGED** `c3023882b` — both tools are on main. Track 1 (repo-anchored expected-values checklist, **not** the PR 1062 verdict) remains the ruled path.

## State at this read (what the checklist depends on)
- **Tools on main:** `scripts/separation/test-env-equivalence.mjs` (10-row Q1–Q10 verdict tool, strict ALLOWLIST, 24 h freshness, fail closed; usage `--test test.json --demo demo.json [--json]`); `apps/api/src/feature-flags/persisted-snapshot-readback.ts` (Q-795 readback of the persisted `kiorly-clinic` snapshot row; one-key read used by `fixture.direct-site-synth action=describe`, `.snapshot.key`); `scripts/business-only/journey/lib.mjs:43` pilot-host list; `scripts/business-only/s04-reviewer/{q782-preflight,s04-founder-session-preflight}.mjs` (Demo host default; pilot/unknown refused; `--test-host` `.test.kiorly.com` only = WARN).
- **R10 GAP (Q4 config):** Demo CDK seed-fn env (`infra/src/kiorly-clinics-management-stack.ts:285-321`) still lacks `MODE` and `ENV_TAG`; it has `SEED_TARGET_ENV`, `SEED_ALLOWED_OPERATIONS`, `DEMO_SEED_ALLOWED`, `KIORLY_ENV`, `PRISMA_SEED_ENSURE_DEMO_PASSWORDS`. Q4 of the equivalence tool cannot pass until R10 (or a reviewed contract change) lands.
- **R11 NOT on main:** H3 PR-R11 branch `claude/h3-test-readiness-r11` (local `f3e7e26c8`; adds `demo.counts` op + `infra/lambda/demo-seed/counts-op.mjs`, `counts-allowlist.mjs`, `scripts/separation/counts-only-read.mjs`, stack allow-list `demo.counts`). Commands marked **R11** below are UNVERIFIED/GAP until that PR merges inside H3 and deploys.
- **PR-I9 NOT on main:** H3 PR-I9 branch `claude/h3-test-readiness-i9` (local `0418598d8`; nurse demo password reset wiring + tests). I9 is a known FAIL/GAP at this read (`apps/api/prisma/demo/seed-rev23.ts:86`, `demo/seed-demo.ts:72`, `nurse-demo.seed.ts` still create privileged accounts with the published source-constant password; `PRISMA_SEED_ENSURE_DEMO_PASSWORDS=false` alone does not fix it — Q-881 C8).
- **P-R** (separate read-only verification principal, e.g. `kiorly-test-equivalence-reader`) does **not exist** — founder class-D creation or founder SSO reads. **P-G5** = Option Q session (`lambda:InvokeFunction` + `GetFunctionConfiguration` on the demo seed fn, `cloudformation:DescribeStacks`). **P-H** = unauthenticated HTTPS GET. **F-SSO** = founder authenticated session (flag read).
- No designation; `REG-DEMO-NOT-TEST` stands; a mismatch in any property is FAIL (security FAIL → no designation).

## Capture rules (Track 1; apply to every command)
1. **Fix expected values FIRST** from the frozen candidate head and the reviewed TEST configuration (no invented host), write them to an expected-values file, `sha256sum` it, and record the hash **before** any Demo capture. Every "expected" below is a reference to that file.
2. Output is **names, booleans, counts, digests only** — never values, secrets, ARNs, account ids, host ids, row content or credentials. Account id is compared locally and only `true/false` printed.
3. `CAPTURE_DIR="$(mktemp -d "$HOME/.q819-capture.XXXXXX")"; chmod 700 "$CAPTURE_DIR"` (outside the repo); raw captures stay only for the run, are hashed, then `rm -rf "$CAPTURE_DIR"`. Never paste raw captures.
4. Any command error/empty/unexpected shape = **STOP**, not a pass. Run in the authorised TEST window with `AWS_REGION=eu-central-1`; never touch the pilot (`clinics.test.kiorly.com`, `d92iz83i79c05.cloudfront.net`) and never run PATCH/POST/PUT probes.
5. Two sides (Demo capture here; expected side = the hashed file) within 24 h; reviewer records method + both outputs + hashes.

## Preamble (resolve once; read-only, names only)
```bash
export AWS_REGION=eu-central-1 AWS_PAGER=""
STACK=kiorly-clinics-management-demo; HOST=https://d1ah2uwlpk1js0.cloudfront.net
TEST_ACCOUNT=<from founder env, never printed>; FROZEN_CLINIC=<40-hex frozen candidate head>; S04_SESSION_TOKEN=<founder-issued session token, never echoed>
CAPTURE_DIR="$(mktemp -d "$HOME/.q819-capture.XXXXXX")"; chmod 700 "$CAPTURE_DIR"
OUT() { aws cloudformation describe-stacks --region "$AWS_REGION" --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }
RES() { aws cloudformation list-stack-resources --region "$AWS_REGION" --stack-name "$STACK" --query "StackResourceSummaries[?ResourceType=='$1'].PhysicalResourceId" --output text; }
FN="$(OUT DbSeedFunctionName)"; DIST="$(OUT DistributionId)"; SVC_ARN="$(RES AWS::AppRunner::Service)"; DB_ID="$(RES AWS::RDS::DBInstance)"; VPC="$(RES AWS::EC2::VPC)"; REPO="$(RES AWS::ECR::Repository)"
UPLOADS="$(aws cloudformation list-stack-resources --region "$AWS_REGION" --stack-name "$STACK" --query "StackResourceSummaries[?ResourceType=='AWS::S3::Bucket' && starts_with(LogicalResourceId,'ApiUploadsBucket')].PhysicalResourceId" --output text | tr -d '[:space:]')"
API_ROLE="$(aws apprunner describe-service --region "$AWS_REGION" --service-arn "$SVC_ARN" --query 'Service.InstanceConfiguration.InstanceRoleArn' --output text | sed 's#.*/##')"
SEED_ROLE="$(aws lambda get-function-configuration --region "$AWS_REGION" --function-name "$FN" --query 'Role' --output text | sed 's#.*/##')"
R11() { aws lambda invoke --region "$AWS_REGION" --function-name "$FN" --cli-binary-format raw-in-base64-out --payload '{"protocol":2,"operation":"demo.counts"}' "$CAPTURE_DIR/r11.json" >/dev/null && jq -c . "$CAPTURE_DIR/r11.json"; }
```
Principals: **P-H** unauthenticated HTTPS; **P-R** read-only verification principal (founder class D; not created); **P-G5** Option Q session; **F-SSO** founder API session; **R11** `demo.counts` via invoke (pending H3 PR-R11); **REPO** offline repo read at the frozen head.

## Checklist — 26 properties, ONE verifier command per line
Format: `- [ ] ID — one command → expected result [principal]`.

### Equivalence (E1–E13)
- [ ] **E1** — `curl -sS "$HOST/build-id.json" | jq -c '{buildId,builtAt}'` → `buildId` == FROZEN_CLINIC (and latest run `gh run list --repo mshall/kiorly-clinic --workflow deploy-aws-demo.yml --limit 1 --json event,headSha,conclusion` = workflow_dispatch / FROZEN_CLINIC / success; path anchor `.github/workflows/deploy-aws-demo.yml:4,7,39`) [P-H; REPO]
- [ ] **E2** — `aws apprunner describe-service --region "$AWS_REGION" --service-arn "$SVC_ARN" --query 'Service.SourceConfiguration.ImageRepository.ImageIdentifier' --output text | sed 's/.*://' | xargs -I@ aws ecr describe-images --region "$AWS_REGION" --repository-name "$REPO" --image-ids imageTag=@ --query 'imageDetails[0].imageDigest' --output text` → digest == expected candidate image digest (fixed in expected-values file) [P-R]
- [ ] **E3** — `aws lambda get-function-configuration --region "$AWS_REGION" --function-name "$FN" --query '{handler:Handler,sha:CodeSha256,rt:Runtime}' --output json` → handler `demo-seed-v2.handler`, CodeSha256 == expected digest [P-G5/P-R]
- [ ] **E4** — `aws rds describe-db-instances --region "$AWS_REGION" --db-instance-identifier "$DB_ID" --query 'DBInstances[0].[Engine,EngineVersion,DBInstanceClass,MultiAZ,BackupRetentionPeriod,DeletionProtection,PubliclyAccessible]' --output json` → postgres / 16.x / db.t4g.micro / false / 1 / false / false (accepted diffs recorded: single-AZ, 1-day backup, no deletion protection) [P-R]
- [ ] **E5** — `R11 | jq -c '{extensions,params}'` → extension names and DB parameter names equal the expected-values file (R11 required; before PR-R11: UNVERIFIED/GAP) [R11]
- [ ] **E6** — `R11 | jq -c '.migrations | {headsMatch,pendingCount,appliedCount,repoHeadCount,notInRepo,failed}'` → `headsMatch:true`, `pendingCount:0`, `notInRepo:[]`, `failed:[]`; `repoHeadCount` == migration dirs at FROZEN_CLINIC (R11 required) [R11]
- [ ] **E7** — `aws apprunner describe-service --region "$AWS_REGION" --service-arn "$SVC_ARN" --query 'keys(Service.SourceConfiguration.ImageRepository.ImageConfiguration.RuntimeEnvironmentVariables)' --output json` → key set equals the expected allow-list and contains no Passport/IdP/marketplace/webhook keys (accepted difference: demo loads no wiring; `stack.ts:403`; names only) [P-R]
- [ ] **E8** — `curl -sS -H "Authorization: Bearer $S04_SESSION_TOKEN" "$HOST/api/v1/feature-flags/effective" | jq -c '{snapshot,keys:(.flags|map(.key)|sort)}'` → key set == the 169 names of `_docs/flags/FLAG_INVENTORY.json` at capture time, snapshot metadata equal, `LAUNCH_LOCKED`/MFA-gated unchanged vs `_docs/flags/LAUNCH_LOCKED_PRODUCT_BASELINE.json` (founder/API-authenticated read; Q-795 readback reads one persisted key; full 169 path exactness UNVERIFIED) [F-SSO]
- [ ] **E9** — `aws ec2 describe-nat-gateways --region "$AWS_REGION" --filter Name=vpc-id,Values="$VPC" --query 'NatGateways[].NatGatewayId' --output json` → `[]` (0 NAT; DB subnets PRIVATE_ISOLATED and App Runner egress VPC in same expected file) [P-R]
- [ ] **E10** — `aws cloudwatch describe-alarms --region "$AWS_REGION" --query 'length(MetricAlarms)' --output text` → `0` (accepted difference: no alarms in stack; X-Ray/PG log export read separately into the expected file) [P-R]
- [ ] **E11** — `[ "$(aws configure get region)" = "eu-central-1" ] && aws sts get-caller-identity --query 'Account' --output text | jq -R --arg a "$TEST_ACCOUNT" '. == $a'` → `true` (account id never printed; stack readable in eu-central-1) [P-G5/P-R]
- [ ] **E12** — `aws lambda get-function-configuration --region "$AWS_REGION" --function-name "$FN" --query 'Environment.Variables.{ops:SEED_ALLOWED_OPERATIONS,demo:DEMO_SEED_ALLOWED,ensure:PRISMA_SEED_ENSURE_DEMO_PASSWORDS,env:KIORLY_ENV,target:SEED_TARGET_ENV}' --output json` → ops exactly the 6 fixture ops (+ `demo.counts` once R11 deploys), demo true, ensure false, env/target not production-class; `MODE`/`ENV_TAG` absent = R10 GAP [P-G5/P-R]
- [ ] **E13** — `git -C "$CLINIC" grep -nE 'PILOT_HOSTS|BO_EXTRA_TEST_HOSTS|DEMO_HOST' "$FROZEN_CLINIC" -- scripts/business-only/journey/lib.mjs scripts/business-only/s04-reviewer/q782-preflight.mjs scripts/business-only/s04-reviewer/s04-founder-session-preflight.mjs` → pilot hosts listed and refused, designated host accepted by helper/preflight (R8 PR state re-checked at the frozen head) [REPO]

### Isolation (I1–I13)
- [ ] **I1** — `aws ec2 describe-vpc-peering-connections --region "$AWS_REGION" --query 'length(VpcPeeringConnections)' --output text` → `0`; DB `DBSubnetGroup.VpcId` == `$VPC` and `DB_SECRET_ARN` name-prefix compare = own (booleans only) [P-R]
- [ ] **I2** — `aws apprunner describe-service --region "$AWS_REGION" --service-arn "$SVC_ARN" --query 'keys(Service.SourceConfiguration.ImageRepository.ImageConfiguration.RuntimeEnvironmentSecrets)' --output json` → secret-env key names equal the expected allow-list (only generated demo secrets; no live/pilot/wiring secrets; values never requested) [P-R]
- [ ] **I3** — `aws apprunner describe-service --region "$AWS_REGION" --service-arn "$SVC_ARN" --query 'Service.SourceConfiguration.ImageRepository.ImageConfiguration.RuntimeEnvironmentVariables.S3_UPLOAD_BUCKET' --output text | jq -R --arg b "$UPLOADS" '. == $b'` → `true` (own `ApiUploadsBucket<hash>`; empty either side = STOP) [P-R]
- [ ] **I4** — `aws iam list-attached-role-policies --region "$AWS_REGION" --role-name "$API_ROLE" --query 'AttachedPolicies[].PolicyName' --output json && aws iam list-role-policies --region "$AWS_REGION" --role-name "$API_ROLE" --query 'PolicyNames' --output json` → policy sets equal the expected template sets; attached roles equal stack roles (`Service.InstanceConfiguration.InstanceRoleArn`, Lambda `Role`); shared deploy role = known accepted GAP [P-R]
- [ ] **I5** — `R11 | jq -c '.synthetic'` → `tenants.nonSynthetic == 0` and `users.nonSynthetic == 0` (a tenant literally named `Dr Ahmed Shall Group` is synthetic by design; name match is NOT evidence) (R11 required) [R11]
- [ ] **I6** — `R11 | jq -c '{roleCount,roles,synthetic}'` → `roleCount == 4` (owner/migrator/runtime/jobs) and roles equal expected DB role names; `synthetic.users.nonSynthetic == 0`; plus `fixture.kx-s04-reviewer action=status` (read-only) shows `pendingSynthetic == pendingTotal` (R11 required) [R11]
- [ ] **I7** — `aws apprunner describe-service --region "$AWS_REGION" --service-arn "$SVC_ARN" --query 'keys(Service.SourceConfiguration.ImageRepository.ImageConfiguration.RuntimeEnvironmentVariables)' --output json` → no real-mode switches (`EMAIL_SES_ENABLED=1`, WhatsApp token, `WEB_PUSH_VAPID_*`, real PSP/`PAYMENT_MODE`, `MOBILE_PUSH_MODE=real`, etc.); every kind evaluates mock from names [P-R]
- [ ] **I8** — `aws apprunner describe-service --region "$AWS_REGION" --service-arn "$SVC_ARN" --query 'keys(Service.SourceConfiguration.ImageRepository.ImageConfiguration.RuntimeEnvironmentSecrets)' --output json` → no PSP/SES/WhatsApp credential secret names attached; instance-role statements carry no real payment/SES send (expected file) [P-R]
- [ ] **I9** — `aws lambda get-function-configuration --region "$AWS_REGION" --function-name "$FN" --query 'Environment.Variables.PRISMA_SEED_ENSURE_DEMO_PASSWORDS' --output text` → exactly `false`; **I9 remains FAIL/GAP** until H3 PR-I9 (`claude/h3-test-readiness-i9`) merges+deploys and the seed no longer resets privileged demo passwords to the published constant [P-G5/P-R; REPO]
- [ ] **I10** — `curl -sS -o /dev/null -w '%{http_code}\n' "$HOST/api/v1/admin/platform/verifications"` → 401/403 (never 200); flag-write route read-only probe `curl -sS -o /dev/null -w '%{http_code}\n' -X OPTIONS "$HOST/api/v1/admin/platform/feature-flags/clinic.direct_site_api_v1"` → never 200 (GET/OPTIONS only; no POST/PUT/PATCH; record status only) [P-H]
- [ ] **I11** — `aws ec2 describe-vpc-endpoints --region "$AWS_REGION" --filters Name=vpc-id,Values="$VPC" --query 'VpcEndpoints[].ServiceName' --output json` → only AWS service endpoints; 0 NAT (E9) and no third-party egress [P-R]
- [ ] **I12** — `aws cloudfront get-distribution-config --id "$DIST" --query 'DistributionConfig.Origins.Items[].DomainName' --output json` → only the Demo App Runner origin; never `clinics.test.kiorly.com`, `d92iz83i79c05.cloudfront.net` or the pilot App Runner URL [P-R]
- [ ] **I13** — `curl -sS -o /dev/null -w '%{http_code}\n' "$HOST/"` → 200 (internet-reachable; recorded as accepted awareness; synthetic-only data is the control) [P-H]

## Q-881 C1–C10 map (which properties close which founder condition)
| C | Condition | Properties |
|---|---|---|
| C1 | no real patient/provider data | I5 (+ E6/I6 counts) |
| C2 | no pilot connection/DB | I1, E9, I12, (E4 PubliclyAccessible) |
| C3 | synthetic identities/fixtures | I6, E12, I5 |
| C4 | mock payments/integrations | I7, I8, E7, E12 |
| C5 | TEST_ONLY markets | E5/E6 partially — **market `TEST_ONLY` state has no R11 field at this read: UNVERIFIED/GAP** |
| C6 | candidate code + schema versions | E1, E2, E3, E6 |
| C7 | flags + authorisation behaviour | E8, I10, E13 |
| C8 | demo credentials/admin protected | I9 (FAIL/GAP), I10 |
| C9 | independent review | reviewer record (kimi named by ruling, conditionally; never author) |
| C10 | accepted differences documented | Q-881 §5 record (E4, E7, E10, I13, I4 shared deploy role, I9) |

## What to do with the output
Capture into `$CAPTURE_DIR` as one file per property (raw output sha256 recorded), remove `$CAPTURE_DIR`, and let the independent reviewer record: expected-values file hash (fixed before capture), each property result (PASS/FAIL/UNVERIFIED), command ids, principal, UTC time, and the accepted-differences record. Under Track 1 there is **no `EQUIVALENT` tool verdict**; the equivalence verdict is the reviewer's repo-anchored checklist record. Designation is recorded by the coordinator in the register only after the reviewer record and every FAIL/GAP is resolved; designation is not acceptance evidence. Any later head move, config/schema change or failed re-verification voids it.

## Not run / limits (this pass)
- Not run by me: every command above (founder-scoped real-environment reads); no AWS, no Demo/TEST/LIVE contact, no secret read.
- Read-only inputs: clinic main `b344ef50d` + workspace `9804a497b` + provider `53ea09799` + marketplace `c0dbb4823` (CODE-READ), `gh pr view` for PR 1061/1062 (MERGED), and branch diffs of the local H3 readiness branches `claude/h3-test-readiness-i9` / `-r11` (not on main). Known gaps restated: R10, R11, PR-I9, P-R creation, E8 full-snapshot path, C5 market state.
- Full per-row Q1–Q10 capture schema for the merged equivalence tool is in `_docs/separation/S04_C12_TEST_ENV_EQUIVALENCE_RUNSHEET_2026-12-31.md` §2; this checklist is the property-level layer the kit references.
