# G5 Option Q dedicated TEST verification principal — design, offline probe and sitting procedure (Q-880)

- Task: Q-880 (risk 4). Author: `kimi`. Written: 2026-12-30 UTC.
- Decision basis: founder FINAL PRE-FREEZE decision 2 (Q-880, `REG-S11-G5-TRANSPORT (update)` = `APPROVED_WITH_CONDITIONS`), ORDER `_docs/agent-mailbox/20261231T2359Z-claude-kiorly-master-to-all-ORDER-prefreeze-decisions-and-critical-path.md`, REQUEST `_docs/agent-mailbox/20261231T2359Z-claude-kiorly-master-to-kimi-REQUEST-g5-option-q-principal-and-q782-preflight-procedure.md`. Resolved founder decisions are not reopened.
- Scope: docs plus offline probe and tests only. No AWS call, no tofu apply, no secret value, no founder credential, no workflow dispatch, no deploy, no GitHub Environment or IAM resource created by this PR. NAT remains NOT approved; no paid infrastructure is added (IAM roles and GitHub Environment protection have zero new paid resource cost on a public repository; plan support for required reviewers is checked at sitting, see section 3).
- Evidence labels used in this document: `BUILT` (artifact written in this PR), `FIXTURE_TESTED` (offline model/unit/CLI test execution with recorded results), `UNVERIFIED` (live AWS, GitHub settings or hosted run not executed by the author). Nothing here is `VERIFIED_TEST` or `DEPLOYED` on live infrastructure.
- Four separate statuses:
  - Implementation: `BUILT` (design, builders, offline probe and tests in this PR; PR open for independent review).
  - TEST (live AWS TEST principal and workflow execution): `UNVERIFIED` — not created, not applied, not run. Requires the sitting and coordinator TEST window below.
  - LIVE: untouched and never targeted by this design (`UNVERIFIED` as a live change because no LIVE change exists).
  - Activation: NOT activated (`G5_J2_CLASS_D_CHOICE` variable, GitHub Environment, role and workflow wiring are all absent/unconfigured until the ordered sitting steps run). `LAUNCH_LOCKED` flags and launch gates G01–G20 are unchanged; **no launch criterion is marked MET**.

## 1. Premise superseded, delta and unchanged files

`G5_J2_RUNNER_PATH_DESIGN_2026-12-31.md` (R4, lines 67–77, 150 and 216–217) argued that option P (reuse the shared `secrets.AWS_DEPLOY_ROLE_ARN` and acknowledge its breadth) must be the default and that option Q "contradicts the 'no new principal' wording of the founder ruling". That premise is superseded for G5 J2 by the founder's FINAL PRE-FREEZE decision 2: the principal is a **dedicated, narrowly scoped TEST verification principal**, explicitly a **specific exception to the earlier no-new-principal restriction**, NOT the broad deployment role.

Unchanged files (deliberately):
- `_docs/separation/G5_J2_CLASS_D_DECISION_CARD_2026-12-31.md` is **byte-unchanged**: it remains the historical record of the options and conditions before the founder decision. This note supersedes the J2 runner-path premise, not the card file.
- PR 1050 and PR 1073 files are **not touched** by this PR.
- `.github/workflows/demo-direct-site.yml`, `scripts/demo-direct-site-run.mjs`, `scripts/demo-direct-site-run.test.mjs`, `launch-gates/` and `infra/` are **not touched** by this PR. Workflow wiring is a later, separate reviewed PR after the role exists (section 6).

Delta from J2 runner-path baseline to Q-880 Option Q:

| Dimension | J2 baseline (PR 1050 workflow on `main`) | Q-880 Option Q |
|---|---|---|
| Assumed role | `secrets.AWS_DEPLOY_ROLE_ARN` (shared broad deploy role; live trust/attached policies `UNVERIFIED` and broad) | Dedicated role `kiorly-test-g5-j2-verification` only |
| OIDC `sub` | Whatever the deploy role trust allows (typically `repo:mshall/kiorly-clinic:ref:refs/heads/main` or branch set; `UNVERIFIED` live) | Exact `StringEquals` `repo:mshall/kiorly-clinic:environment:demo-direct-site` |
| Second OIDC condition | Not pinned to this workflow by Q-880 control | `job_workflow_ref` exact literal `mshall/kiorly-clinic/.github/workflows/demo-direct-site.yml@refs/heads/main` (emitted as `StringLike` by `ci-oidc`, value has no wildcard characters, so semantics are exact string equality) |
| GitHub Environment | None (`demo-direct-site.yml` has no `environment:` line) | `demo-direct-site` with deployment branch rule `main` only and required reviewers enabled (verified active in settings at sitting) |
| Session duration | Default `configure-aws-credentials` duration (3600 s unless specified); role `MaxSessionDuration` `UNVERIFIED` | Role `MaxSessionDuration = 1800` AND workflow `role-duration-seconds: 1800` (job `timeout-minutes` stays `20` = 1200 s) |
| Identity permissions | Whatever broad policies are attached to the deploy role (`UNVERIFIED`, deployment-grade) | Exactly 3 IAM actions (`lambda:InvokeFunction`, `lambda:GetFunctionConfiguration` on Demo seed function pattern; `cloudformation:DescribeStacks` on Demo stack pattern); zero managed policies; one inline policy named `inline` |
| Disable switch | `G5_J2_CLASS_D_CHOICE` must not equal `P` or `Q` | Same variable plus independent IAM trust/inline revocation and Environment removal (section 5) |

`if: github.ref == 'refs/heads/main'` is **not** relied on as a security control (per J2 line 68: a workflow file can be edited on a non-main ref; the OIDC trust conditions and the GitHub Environment deployment branch rule are the controls). The existing workflow job condition on `main` is `vars.G5_J2_CLASS_D_CHOICE == 'P' || vars.G5_J2_CLASS_D_CHOICE == 'Q'` (`demo-direct-site.yml:38`); the wiring PR in section 6 narrows it for Option Q to `vars.G5_J2_CLASS_D_CHOICE == 'Q'` so an accidental `P` cannot select Option Q paths.

## 2. Exact permission list (TEST only, never LIVE)

Constants (all in `scripts/separation/g5-option-q-authz-probe.mjs`):
- Role name: `kiorly-test-g5-j2-verification` (`ROLE_NAME`).
- Region: `eu-central-1`. Stack: `kiorly-clinics-management-demo` (`DEMO_STACK` at `scripts/demo-direct-site-run.mjs:39`). Account: `<ACCOUNT>` (the 12-digit TEST account id, supplied at sitting from the verified TEST account context; never a LIVE account id and never hardcoded in a repo file).
- Inline policy name: `inline` — fixed by `infra/tofu/modules/aws/ci-oidc/main.tf` (`resource "aws_iam_role_policy" "inline" { name = "inline" ... }`). `max_session_duration = 1800`, `managed_policy_arns = []`.

Exactly two Allow statements (reproduced verbatim from `buildPermissionPolicy(account)`):

1. `Sid: "DemoSeedLambdaConfigAndInvoke"`
   - `Effect`: `Allow`
   - `Action`: `["lambda:InvokeFunction", "lambda:GetFunctionConfiguration"]`
   - `Resource`: `arn:aws:lambda:eu-central-1:<ACCOUNT>:function:kiorly-clinics-management-demo-DbSeedFn*`
2. `Sid: "DemoStackDescribe"`
   - `Effect`: `Allow`
   - `Action`: `cloudformation:DescribeStacks`
   - `Resource`: `arn:aws:cloudformation:eu-central-1:<ACCOUNT>:stack/kiorly-clinics-management-demo/*`

Wildcard boundary justification (only two trailing suffix positions use `*`):
- Lambda resource segment: `function:kiorly-clinics-management-demo-DbSeedFn*` — CDK physical function names place the stack construct hash and random suffix immediately after `DbSeedFn` (e.g. `...DbSeedFnAbC123-XyZ789`; test vector from `s04-founder-session-preflight.test.mjs:45`). The fixed prefix ends at `DbSeedFn` of stack `kiorly-clinics-management-demo`. The pattern also matches a qualified `:version` or `:alias` suffix on that same Demo function; the runner resolves the function name from the CloudFormation stack output (`resolveTarget`, `demo-direct-site-run.mjs:89`) and invokes the unqualified function name. It cannot match `kiorly-clinics-management-pilot-DbSeedFn*` or `kiorly-clinics-management-prod-DbSeedFn*` because those prefixes differ before `DbSeedFn`.
- CloudFormation resource segment: `stack/kiorly-clinics-management-demo/*` — AWS Service Authorization Reference for CloudFormation (`list_awscloudformation`, `stack` resource type) defines ARN format `arn:${Partition}:cloudformation:${Region}:${Account}:stack/${StackName}/${Id}` and condition key `aws:ResourceTag/${TagKey}`. The `StackName` segment is delimited by `/` and is an exact literal `kiorly-clinics-management-demo`; `*` appears **only after `/`**, so it matches only the generated stack `Id` suffix of that exact stack name and cannot cross `/` into `stack/kiorly-clinics-management-demo-something/...`.

Why exactly these three actions (complete AWS API footprint of the runner, CODE-READ on `origin/main`):
- `cloudformation:DescribeStacks`: `scripts/demo-direct-site-run.mjs:89` resolves stack outputs via `aws cloudformation describe-stacks --stack-name <DEMO_STACK> --region eu-central-1 --query ...` (both `precheck`/`run`/`retire`/`postcheck` call `resolveTarget`).
- `lambda:GetFunctionConfiguration`: `scripts/seed-invoke.mjs:87` (called by the runner via child `node scripts/seed-invoke.mjs`, line 102–104) reads handler command and environment before building payload and running `preflight`.
- `lambda:InvokeFunction`: `scripts/seed-invoke.mjs:103` invokes the Lambda with `--operation fixture.direct-site-synth` (`DIRECT_SITE_SYNTH_OPERATION`, `seed-contract.mjs:252`) and `action` equal to `describe` (`precheck`/`postcheck`), `issue` (`run`) or `retire` (`retire`).
- Nothing else calls AWS APIs in the flow: `s11-direct.mjs` (invoked by the runner's HTTPS probe) makes HTTPS requests to the Demo URL, not AWS SDK/CLI calls. No `lambda:ListFunctions` is needed because the runner resolves the function from stack outputs, not from listing functions. `sts:AssumeRoleWithWebIdentity` is authorized by the role **trust policy** (section 3), not by the identity policy.

Explicit NOT-granted list (no Allow anywhere in inline or managed policies; each negative category is exercised in `buildExpectations()`):
- Any other Lambda function resource (pilot `kiorly-clinics-management-pilot-DbSeedFn*`, other TEST stacks, LIVE functions, `function:*`, or function ARNs in other regions/accounts).
- Any other Lambda action: `lambda:UpdateFunctionCode`, `lambda:UpdateFunctionConfiguration`, `lambda:CreateFunction`, `lambda:DeleteFunction`, `lambda:AddPermission`, `lambda:RemovePermission`, `lambda:PublishVersion`, `lambda:UpdateAlias`, `lambda:PutFunctionConcurrency`, `lambda:PutProvisionedConcurrencyConfig`, `lambda:SetReservedConcurrency`, `lambda:InvokeAsync`, `lambda:Invoke` with wildcard `lambda:*` — none granted (the offline probe tests `lambda:*` too).
- Any other CloudFormation action or stack: `cloudformation:CreateStack`, `UpdateStack`, `DeleteStack`, `CreateChangeSet`, `ExecuteChangeSet`, `DeleteChangeSet`, `DescribeStacks` on the pilot stack (`stack/kiorly-clinics-management-pilot/*`), on any other stack (`stack/*`) or wildcard `cloudformation:*`.
- Any `iam:*` action (`iam:PassRole`, `iam:PutRolePolicy`, `iam:AttachRolePolicy`, `iam:UpdateAssumeRolePolicy`, `iam:CreateAccessKey`, `iam:CreateRole`, `iam:DeleteRole`, `iam:*`), `iam:PassRole` in particular so a compromised job cannot pass another role to a service.
- Any `sts:AssumeRole` (role chaining into deploy/admin/LIVE roles) or `sts:GetSessionToken`/`sts:GetFederationToken` — only `AssumeRoleWithWebIdentity` via trust is possible. (`sts:GetCallerIdentity` is implicitly callable by any authenticated principal and is not an IAM policy-gated action; not needed by the runner.)
- Secrets and parameters: `secretsmanager:GetSecretValue`, `secretsmanager:PutSecretValue`, `secretsmanager:CreateSecret`, `secretsmanager:*`, `ssm:GetParameter`, `ssm:GetParameters`, `ssm:SendCommand`, `ssm:*` — all denied implicitly.
- Data/storage/network/log/analytics services: `s3:GetObject`, `s3:PutObject`, `s3:*`, `dynamodb:*`, `rds:*`, `ec2:*`, `kms:Decrypt`, `kms:Encrypt`, `kms:GenerateDataKey`, `logs:GetLogEvents`, `logs:FilterLogEvents`, `logs:PutLogEvents`, `cloudfront:*`, `apprunner:*`, `ecs:*`, `route53:*` — none granted (the runner reads Lambda invocation responses and stack outputs, never CloudWatch logs or Secrets Manager).

Honest IAM boundary — payload operation is not an IAM field:
IAM authorizes `lambda:InvokeFunction` on the **function resource ARN**, not the JSON `operation` or `args.action` inside the invocation payload. Therefore a holder of these temporary credentials could technically invoke the Demo seed Lambda with a different payload operation **unless stopped at one of the function's own gates**. The payload narrowing comes from four non-IAM layers, all of which must hold at sitting time:
1. Lambda handler seed-contract validation (`infra/lambda/db-seed/seed-contract.mjs`): protocol 2 envelope, `target.environment`/`database` and `artifactVersion` binding, and `SEED_ALLOWED_OPERATIONS` allowlist check before running an operation (`seed-invoke.mjs:41` client-side mirror of the server gate; handler enforcement is server-side in `infra/lambda/db-seed/`).
2. Lambda environment gates on the Demo function: `DEMO_SEED_ALLOWED=true`, non-production `SEED_TARGET_ENV`/`KIORLY_ENV`/`ENV_TAG`, and `fixture.direct-site-synth` present in `SEED_ALLOWED_OPERATIONS` — PR 1047 (`0a5305483aab08478ae40019ad17abb4bb317c9a`, merged) added `fixture.direct-site-synth` to the CDK TEST allowlist, and PR 1073 fixes the runner child env allowlist. **Live deployed Lambda environment values on the Demo function remain `UNVERIFIED` here** and are a sitting precondition (read back via Q-782 redacted preflight / founder read-only session before the first run).
3. Runner fixed flow: `demo-direct-site-run.mjs` only ever sends `operation = fixture.direct-site-synth` with `action` in `describe|issue|retire` and binds `target` and `artifactVersion` from the function's own reported config, with `precheck` and `retire`/`postcheck` lifecycle guards (`retire` runs `always()` once precheck passes).
4. Function-internal `direct-site-synth` handler checks (synthetic host guard, single-active-client check, HMAC secret-hash comparison — existing reviewed handler logic, unchanged by Q-880).

## 3. GitHub Environment and OIDC trust

Environment configuration (created by founder or coordinator in repository Settings → Environments at sitting; agent never changes repo settings):
- Exact name: `demo-direct-site` (`ENVIRONMENT_NAME`).
- Deployment branches rule: selected branch pattern `main` ONLY (no `*`, no `develop`, no tags). Environment branch protection is the GitHub-side control that prevents a job on a non-`main` ref from obtaining the `environment:demo-direct-site` `sub` claim.
- Protected required reviewers: **enabled**, with named reviewers chosen by the founder/coordinator (recommend 1–2 named human reviewers; reviewer identities and count are recorded by the founder/coordinator in the sitting log — never assumed here). Plan-support check: J2 line 77 and 161 marked GitHub plan support for Environment required reviewers `UNVERIFIED`. At sitting, open Settings → Environments → `demo-direct-site` and confirm **Required reviewers** can be saved and stays checked. If the plan does not permit required reviewers, **STOP** and report to Claude Master and the founder — do not silently proceed with an unprotected environment. (An Environment **wait timer** is not required; if reviewers are active, a reviewer approval gates the OIDC-bearing job run.)
- Environment secret (created in step 3 of section 6, never by agent): `AWS_G5_VERIFICATION_ROLE_ARN` stored **on Environment `demo-direct-site`** (not as a broad repo-level secret, and never modifying `AWS_DEPLOY_ROLE_ARN`). Storing it on the Environment means only jobs passing the Environment deployment rules and reviewer approval receive it in their secret context. Role ARNs are identifiers rather than secret keys, but scoping them to the Environment removes ambient availability to other workflows.

Exact trust policy (`buildTrustPolicy(account)`, one statement, no `Sid` — matches `ci-oidc` `data.aws_iam_policy_document.trust` output):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Principal": {
        "Federated": "arn:aws:iam::<ACCOUNT>:oidc-provider/token.actions.githubusercontent.com"
      },
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
          "token.actions.githubusercontent.com:sub": "repo:mshall/kiorly-clinic:environment:demo-direct-site"
        },
        "StringLike": {
          "token.actions.githubusercontent.com:job_workflow_ref": "mshall/kiorly-clinic/.github/workflows/demo-direct-site.yml@refs/heads/main"
        }
      }
    }
  ]
}
```

Field rules and rationale:
- `Principal.Federated`: exact account GitHub OIDC provider ARN `arn:aws:iam::<ACCOUNT>:oidc-provider/token.actions.githubusercontent.com` (`OIDC_PROVIDER_SUFFIX`). Wildcard or external principals are rejected by the probe. `create_oidc_provider = false` in the `ci-oidc` module call makes `local.provider_arn` resolve to this exact existing provider ARN (`infra/tofu/modules/aws/ci-oidc/main.tf:4`).
- `StringEquals` `token.actions.githubusercontent.com:aud` = `sts.amazonaws.com` (`AUDIENCE`), matching the module `client_id_list` and `configure-aws-credentials`.
- `StringEquals` `token.actions.githubusercontent.com:sub` = `repo:mshall/kiorly-clinic:environment:demo-direct-site` (`SUBJECT`). When a GitHub Actions job sets `environment: demo-direct-site`, GitHub's OIDC `sub` is `repo:<owner>/<repo>:environment:<environment>` — it **does not carry a ref segment**. Branch restriction therefore comes from (a) the Environment deployment branch rule `main` (GitHub refuses environment access on other refs) and (b) the `job_workflow_ref` condition below (IAM-side second pin).
- `StringLike` `token.actions.githubusercontent.com:job_workflow_ref` = `mshall/kiorly-clinic/.github/workflows/demo-direct-site.yml@refs/heads/main` (`WORKFLOW_REF`). `ci-oidc` implements `job_workflow_refs` under `test = "StringLike"` (`infra/tofu/modules/aws/ci-oidc/main.tf:29-37`); because `WORKFLOW_REF` contains no `*` or `?` characters, `StringLike` matches **only** that exact string — exact repo owner/name, exact workflow file path, exact ref `refs/heads/main`. This blocks: another repository, another environment (`environment:demo`), a non-environment `sub` (branch `sub` like `ref:refs/heads/main` without Environment), a different workflow file on `main` that also uses `environment: demo-direct-site`, and a `pull_request` / tag / branch context whose `job_workflow_ref` ref is not `refs/heads/main`.
- `MaxSessionDuration = 1800` seconds (30 minutes): 1.5× the workflow job `timeout-minutes: 20` (1200 s), leaving 10 minutes of margin for credential setup and the `always()` retire/postcheck cleanup steps. The workflow's `configure-aws-credentials` step **must** set `role-duration-seconds: 1800` explicitly in the wiring PR: the action's default requested duration is 3600 s, which STS refuses when role `MaxSessionDuration` is 1800.
- **No long-lived keys**: no IAM user, no `aws_iam_access_key`, no `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` secret anywhere. Authentication is exclusively GitHub OIDC → `AssumeRoleWithWebIdentity` short-lived STS credentials (`role-duration-seconds: 1800`). `aws iam get-role` `InstanceProfile` must be `None` (no EC2 instance profile attachment).
- No `NotAction`, `NotPrincipal` or `NotResource` in either policy. `evaluateTrust` and `lintPolicyText` fail closed on those fields.

## 4. Positive/negative authorisation tests and live sitting verification block

### 4.1 Offline probe (in this PR — `BUILT`, `FIXTURE_TESTED`)

Files (all new, additive; donors imported unchanged):
- `scripts/separation/g5-option-q-authz-probe.mjs` — builders `buildPermissionPolicy`, `buildTrustPolicy`, semantic normalizer `canonicalPolicyForm`, `policySha256` (sha256 over canonical JSON with `Sid` dropped, statement order sorted, scalar/array forms of `Action`/`Resource`/Condition values normalized, `Principal` lists normalized — so AWS/tofu readback formatting and statement order never cause false mismatch while semantic changes always change the hash), strict file linter `lintPolicyText` (via `strictParse` from `g2-policy-build.mjs`, PR 1065: rejects syntax errors, duplicate keys, `__proto__` keys and trailing content, then requires structural equality with the builder), pure OIDC trust matcher `evaluateTrust` (explicit Deny precedence, wildcard-Allow-principal rejected, unknown condition operators and non-OIDC condition keys fail closed to `deny`, no string coercion of arrays into allowed values), `buildExpectations` (39 identity cases), `buildTrustCases` (19 trust cases) and `runOfflineProbe` (39 identity via `runProbe` + 21 OIDC trust cases).
- `scripts/separation/g5-option-q-authz-probe.test.mjs` — 13 tests, auto-run in hosted CI because `.github/workflows/ci-test-reusable.yml:124` includes glob `"scripts/separation/*.test.mjs"`.
- Reused donors (byte-unchanged): `runProbe` and `globMatch` from `./agent-roles-authz-probe.mjs` (PR 1044 style identity simulator with resource-policy boundary support), `strictParse` from `./g2-policy-build.mjs` (PR 1065).

Coverage of the 39 identity expectations (`runProbe` with `identityPolicies: [buildPermissionPolicy()]` and root KMS key policy supplied as a resource policy boundary so KMS implicit-deny cross-check is exercised; every request uses a concrete resource ARN containing **no `*`** so `runProbe` never returns `indeterminate`):
- 5 expected `allow`: `lambda:InvokeFunction` and `lambda:GetFunctionConfiguration` on the exact Demo `DbSeedFn...` function; `cloudformation:DescribeStacks` on the exact Demo stack ARN `...:stack/kiorly-clinics-management-demo/<stack-id>`; plus positive variants on the qualified version/alias ARN and stack-id form.
- 34 expected `deny` covering: neighbouring Lambda write/admin actions (`UpdateFunctionCode`, `UpdateFunctionConfiguration`, `CreateFunction`, `DeleteFunction`, `AddPermission`, `RemovePermission`, `PublishVersion`, `UpdateAlias`, `PutFunctionConcurrency`, `lambda:*`), `lambda:InvokeFunction` on pilot function, other TEST stack function, LIVE-named function, `function:*` or a different region/account; `cloudformation:DescribeStacks` on pilot stack, other stack and `stack/*`, `cloudformation:DeleteStack`/`UpdateStack`/`CreateStack` on the Demo stack itself, `cloudformation:*`; `iam:PassRole`, `iam:PutRolePolicy`, `iam:UpdateAssumeRolePolicy`, `iam:CreateAccessKey`, `iam:*`; `sts:AssumeRole` to another role; `secretsmanager:GetSecretValue`, `secretsmanager:*`, `ssm:SendCommand`, `ssm:GetParameter`, `s3:GetObject`, `s3:PutObject`, `dynamodb:GetItem`, `rds:DescribeDBInstances`, `ec2:DescribeInstances`, `logs:FilterLogEvents`, `kms:Decrypt` (denied even with a resource policy present because identity Allow is absent).

Coverage of the 21 OIDC trust cases (`evaluateTrust` on `buildTrustPolicy` and mutated trust docs):
- 19 from `buildTrustCases` (exact positive claims; wrong `sub` branch ref, wrong environment `demo`/`production`, missing environment `ref:refs/heads/main` subject, `pull_request` subject, other repo owner/name, fork repo, wrong `aud`, array `aud` with wrong entries, wrong `job_workflow_ref` branch/tag/repo/file or wildcard-like altered ref, wrong federated provider ARN in another account, subject suffix/prefix trick strings); plus 2 in `runOfflineProbe` for explicit Deny statement precedence (Deny on `sub` or wildcard principal overrides Allow) and wildcard `Principal: "*"` or wildcard `Principal.Federated` Allow rejected.
- Exact CLI output (`FIXTURE_TESTED`):
  ```
  identity expectations 39/39 met
  oidc trust cases 21/21 met
  overall: ALL MET (offline model)
  ```
  `--json` (`ok: true`, placeholder `<ACCOUNT>` hashes):
  - trust placeholder sha256: `3ffa89e32f7471855a26ca5dde718cc8e925f04024c61a520307994f80e971c8`
  - permission placeholder sha256: `919b1961389642cfc8b89498267271f4681f1f475b3510a7977c512fe93eb147`
  Note: the placeholder hashes above hash the literal `<ACCOUNT>` string. Live hashes for `--verify-live` are computed with `--account "$ACCT"` (below).

Test and mutation evidence (`FIXTURE_TESTED`, local worktree runs):
- `node --test scripts/separation/g5-option-q-authz-probe.test.mjs`: **13 tests, 13 pass, 0 fail** (includes CLI default/`--json`/`--hash`/`--check`/`--print`/`--verify-live` subprocess tests through physical real paths, URL-encoded and plain stdin policy JSON, `MISMATCH` exit 1 and `INVALID_POLICY_INPUT` exit 2 paths, and proof that `--verify-live` never prints policy bodies or the account id). Module is pure offline (`child_process`, `fetch`, HTTP client calls absent — asserted by test).
- Donor suites `node --test scripts/separation/agent-roles-authz-probe.test.mjs scripts/separation/g2-policy-build.test.mjs`: **50 pass, 0 fail** (imports did not break or alter donor behaviour).
- Mutants applied to the probe source and restored byte-identically (sha256 verified after each mutant), baseline = the 13-test file:
  - M1 widen Lambda Resource `function:kiorly-clinics-management-demo-DbSeedFn*` → `function:*`: **9 pass / 4 fail (of 13)** — KILLED.
  - M2 omit `canonicalPolicyForm` in `policySha256` (`canon(doc)` directly): **11 pass / 2 fail (of 13)** — KILLED.
  - M3 set `SUBJECT` to `repo:mshall/kiorly-clinic:environment:*`: **11 pass / 2 fail (of 13)** — KILLED.

### 4.2 Live block run by the founder or coordinator in a sitting (`UNVERIFIED` — author has no AWS access and runs none of these)

Safety properties of every command below:
- Only read-only IAM API calls (`get-role`, `get-role-policy`, `list-role-policies`, `list-attached-role-policies`, `simulate-principal-policy`) and local `node` hash comparison are used. No write, no `AssumeRole`, no STS credential minting.
- Outputs are restricted with `--query` so stdout contains **only** `MATCH`/`MISMATCH`, `policy-sha256=<hex>` lines, fixed case labels, integers and IAM decision strings (`allowed`, `implicitDeny`, `explicitDeny`). Raw trust/permission JSON, policy ARNs and account IDs are never printed to the terminal, never written to a file and never piped into chat. (`get-role` with `--query Role.AssumeRolePolicyDocument --output text` streams JSON **directly in a pipe** into `node --verify-live`, which parses in memory and prints only `MATCH`/`MISMATCH`.)

Run from a checkout of merged `main` in the founder/coordinator shell:

```bash
set -euo pipefail
ACCT='<12-digit TEST account id>'           # verified TEST account id entered locally by founder/coordinator; never printed below
ROLE='kiorly-test-g5-j2-verification'
PROBE='scripts/separation/g5-option-q-authz-probe.mjs'

# 0. Local expected hashes for this exact account (reviewer may also run offline before the sitting)
node "$PROBE" --hash trust --account "$ACCT"
node "$PROBE" --hash permission --account "$ACCT"

# 1. Live trust policy semantic hash equals builder (expect MATCH, exit 0)
aws iam get-role --role-name "$ROLE" --query 'Role.AssumeRolePolicyDocument' --output text \
  | node "$PROBE" --verify-live trust --account "$ACCT"

# 2. Live inline policy named inline semantic hash equals builder (expect MATCH, exit 0)
aws iam get-role-policy --role-name "$ROLE" --policy-name inline --query 'PolicyDocument' --output text \
  | node "$PROBE" --verify-live permission --account "$ACCT"

# 3. Shape counts and session bounds (each line prints ONLY a number or None)
aws iam list-role-policies --role-name "$ROLE" --query 'length(PolicyNames)' --output text            # expect 1
aws iam list-attached-role-policies --role-name "$ROLE" --query 'length(AttachedPolicies)' --output text  # expect 0
aws iam get-role --role-name "$ROLE" --query 'Role.MaxSessionDuration' --output text                  # expect 1800
aws iam get-role --role-name "$ROLE" --query 'Role.InstanceProfile' --output text                     # expect None

# 4. Principal policy simulation: expected ALLOW (decision column must be allowed on every row)
ROLE_ARN="arn:aws:iam::${ACCT}:role/${ROLE}"
DEMO_FN_ARN="arn:aws:lambda:eu-central-1:${ACCT}:function:kiorly-clinics-management-demo-DbSeedFnProbe0-XyZ9"
DEMO_STACK_ARN="arn:aws:cloudformation:eu-central-1:${ACCT}:stack/kiorly-clinics-management-demo/stack-id-placeholder"
aws iam simulate-principal-policy --policy-source-arn "$ROLE_ARN" \
  --action-names lambda:InvokeFunction lambda:GetFunctionConfiguration cloudformation:DescribeStacks \
  --resource-arns "$DEMO_FN_ARN" "$DEMO_FN_ARN" "$DEMO_STACK_ARN" \
  --query 'EvaluationResults[].EvalDecision' --output text

# 5. Principal policy simulation: expected IMPLICIT DENY on every neighbour (decision column must be implicitDeny on every row)
PILOT_FN_ARN="arn:aws:lambda:eu-central-1:${ACCT}:function:kiorly-clinics-management-pilot-DbSeedFnOther-XyZ9"
OTHER_FN_ARN="arn:aws:lambda:eu-central-1:${ACCT}:function:some-other-function"
PILOT_STACK_ARN="arn:aws:cloudformation:eu-central-1:${ACCT}:stack/kiorly-clinics-management-pilot/other-stack-id"
OTHER_STACK_ARN="arn:aws:cloudformation:eu-central-1:${ACCT}:stack/another-stack/stack-id"
aws iam simulate-principal-policy --policy-source-arn "$ROLE_ARN" \
  --action-names lambda:InvokeFunction lambda:UpdateFunctionConfiguration lambda:AddPermission \
                cloudformation:DescribeStacks cloudformation:DescribeStacks cloudformation:DeleteStack \
                iam:PassRole sts:AssumeRole secretsmanager:GetSecretValue s3:GetObject \
  --resource-arns "$PILOT_FN_ARN" "$DEMO_FN_ARN" "$DEMO_FN_ARN" \
                  "$PILOT_STACK_ARN" "$OTHER_STACK_ARN" "$DEMO_STACK_ARN" \
                  "$ROLE_ARN" "$ROLE_ARN" "*" "*" \
  --query 'EvaluationResults[].EvalDecision' --output text
```

Expected simulation results (`UNVERIFIED` until run in sitting):
- Section 4 prints exactly three `allowed` entries (order follows the inputs). `lambda:InvokeFunction` on `$DEMO_FN_ARN` is simulated once here (5 allow cases in offline probe; live simulation samples 3 allow combinations — add a fourth `--action-names` pair if the sitting wants a second `InvokeFunction` row, all expected `allowed`).
- Section 5 prints exactly ten `implicitDeny` entries and zero `allowed` or `explicitDeny` (absence of a matching Allow yields `implicitDeny`; `explicitDeny` would mean an attached Deny policy exists — report and stop if any count or policy source is unexpected).
- Exact stop conditions on `--verify-live`: output `MISMATCH` (exit code `1`) or stderr `INVALID_POLICY_INPUT` (exit code `2`) means the deployed policy is not the reviewed policy — STOP, do not create the Environment secret and do not set `G5_J2_CLASS_D_CHOICE`; run revocation/rollback in section 5.

Live OIDC negative-claims verification (why and how):
- Negative branch/repo/environment/workflow tokens **cannot be minted by hand** outside GitHub's OIDC issuer (signatures are GitHub-signed and `aud` is checked by AWS STS). They are therefore covered exhaustively in the offline matcher (section 4.1) and are verified live only through real GitHub workflow runs after wiring merges, inside a coordinator-granted TEST window and never dispatched by this author:
  1. Negative ref test: dispatch the wired workflow on `main` with `G5_J2_CLASS_D_CHOICE=Q` → job obtains OIDC token and assumes role (positive live check; launch guard runs first at `demo-direct-site.yml:45-46`).
  2. Negative branch test: a temporary branch ref cannot enter `environment: demo-direct-site` because the Environment deployment branch rule is `main` only — GitHub refuses to run/wait on environment protection before minting an environment `sub` token. Coordinator verifies the run does **not** receive AWS credentials and does **not** reach precheck AWS calls. Temporary branch deleted after check.
  3. Negative `job_workflow_ref` test (optional, coordinator-only in TEST window): a temporary second workflow file on a test ref declaring `environment: demo-direct-site` (only possible if branch rule allows, otherwise also blocked by branch rule) would receive a different `job_workflow_ref` and STS must return `AccessDenied`. Coordinator removes any temporary workflow immediately after. Flag `LAUNCH_LOCKED` stays untouched and no live gate is changed to run these checks.

## 5. Revocation and rollback (`UNVERIFIED` live — procedures for founder/coordinator only)

Order matters — follow exactly so nothing is ever left pointing at an unprotected or recreated Environment:

1. **Disable workflow activation immediately** (founder/coordinator; seconds):
   - Unset the gate variable: `gh variable delete G5_J2_CLASS_D_CHOICE --repo mshall/kiorly-clinic` (or set it to `DISABLED`). Job condition `vars.G5_J2_CLASS_D_CHOICE == 'Q'` (and the current `P || Q` expression) becomes false for all new dispatches.
   - Coordinator cancels any in-progress manual run of `demo-direct-site.yml` from the Actions UI/API. The workflow's `always()` retire/postcheck steps run for in-progress cancellations once precheck succeeded (existing workflow behaviour, `demo-direct-site.yml:70-79`).
2. **Remove AWS permissions and trust at IAM** (founder/coordinator privileged SSO/admin session, no agent execution):
   - Strip the inline policy so every AWS API call by current and future sessions is `implicitDeny`:
     `aws iam delete-role-policy --role-name kiorly-test-g5-j2-verification --policy-name inline`
   - Verify denial (`aws iam simulate-principal-policy ... --query 'EvaluationResults[].EvalDecision' --output text` → `implicitDeny` rows, or `get-role-policy` exits nonzero).
   - Disable trust for new token exchanges (bounds any residual exposure; existing STS sessions are also capped at ≤30 min by `MaxSessionDuration=1800` and lose inline permissions immediately on IAM policy propagation):
     `aws iam update-assume-role-policy --role-name kiorly-test-g5-j2-verification --policy-document '{"Version":"2012-10-17","Statement":[{"Sid":"DisabledByRevocation","Effect":"Deny","Action":"sts:AssumeRoleWithWebIdentity","Principal":"*","Resource":"*"}]}'`
     (Deny-all statement with wildcard principal/action is for the **revoked Deny document only**, never for an Allow document — our linter and probe reject it on any builder policy.)
   - Full principal deletion after confirming no active workflow needs it:
     `aws iam delete-role --role-name kiorly-test-g5-j2-verification` (succeeds once inline policies are removed and zero managed policies are attached; if a managed policy were unexpectedly attached, STOP and investigate rather than detaching unknown policies blindly).
   - Tofu state path: if the role was created by a `ci-oidc` module entry in SSO-1/ADM-2, removal must go through a **reviewed revert PR** of that module entry followed by privileged `tofu plan` (reviewed saved plan) and `tofu apply` in a sitting window by founder/coordinator — never an ad-hoc `tofu destroy` and never a force-push. Because `create_oidc_provider = false`, tofu state contains **no** `aws_iam_openid_connect_provider.github` resource in this module call, so module removal cannot delete the shared account GitHub OIDC provider.
3. **Revert workflow wiring before deleting the GitHub Environment** (critical GitHub behaviour):
   - If workflow code still names `environment: demo-direct-site` when an environment is deleted, the next run **auto-creates `demo-direct-site` with NO protection rules**. Therefore: merge a normal reviewed **revert PR** of the workflow wiring commit (restoring `.github/workflows/demo-direct-site.yml` to its pre-wiring state — removing `environment:`, restoring previous `role-to-assume` reference and T21 expectation — or removing the job) **before** touching the Environment. Never merge a revert PR just to bypass `G5_J2_CLASS_D_CHOICE` — the variable deletion in step 1 is the instant stop; the revert PR removes the reference cleanly.
   - Founder/coordinator deletes Environment secret `AWS_G5_VERIFICATION_ROLE_ARN` (Settings → Environments → `demo-direct-site` → Secrets) and then deletes the Environment itself (`demo-direct-site`), confirming in the repository Environment list that it is gone.
   - Confirm `AWS_DEPLOY_ROLE_ARN` was never edited and all other environments/secrets are untouched.
4. **Post-rollback verification and invariants**:
   - Live hash checks fail (role absent); `simulate-principal-policy` (if run before role deletion) shows `implicitDeny` only; next manual `workflow_dispatch` job is skipped by `if:` (`G5_J2_CLASS_D_CHOICE` unset).
   - `LAUNCH_LOCKED` flags untouched; launch guard `launch-gates/launch-guard.mjs` and `guard-policy.json` untouched; G01–G20 and G20 approval untouched; LIVE untouched; no launch criterion marked MET.

## 6. Where creation happens: privileged sitting step in SSO-1 or ADM-2 plan

Creation placement (REQUEST item 6): a **privileged tofu apply in the SSO-1 or ADM-2 saved-plan sitting**, executed only by the founder or the coordinator with privileged AWS SSO credentials in an approved TEST window after review of the saved plan. This PR creates nothing and assumes nothing is already created (`UNVERIFIED`). No agent may run `tofu apply`, IAM CLI writes, or GitHub Environment/secret writes.

Module reuse (write-once): reuse the existing shared module `infra/tofu/modules/aws/ci-oidc` — do not write a new IAM module and do not hand-write console roles. Module inputs verified CODE-READ on `infra/tofu/modules/aws/ci-oidc/variables.tf` and `main.tf`:
- `roles` is `map(object({ description = string, subjects = list(string), managed_policy_arns = optional(list(string), []), inline_policy_json = optional(string), max_session_duration = optional(number, 3600), job_workflow_refs = optional(list(string), []) }))`.
- With `create_oidc_provider = false`, `local.provider_arn` is `arn:aws:iam::<account_id>:oidc-provider/token.actions.githubusercontent.com` (`main.tf:4`, using `data.aws_caller_identity.current.account_id`), and **zero** `aws_iam_openid_connect_provider` resources are created.
- Inline policy resource name is `inline` (`aws_iam_role_policy.inline`), and trust policy has no `Sid`, `StringEquals` on `aud` and `sub`, and `StringLike` on `job_workflow_ref` — matching `buildTrustPolicy` and `--verify-live` semantic hashing.

SITTING TEMPLATE ONLY (not committed into any tofu root by this PR; `tofu validate`, `tofu plan` and `tofu apply` were **not run** by the author — `UNVERIFIED` live):

```hcl
# SITTING TEMPLATE ONLY — place in the coordinator-designated SSO-1 or ADM-2 tofu root as a sitting step.
# Adjust module `source` relative path to that root (must resolve to infra/tofu/modules/aws/ci-oidc).
# ci-oidc sets role `name = each.key`, so the map key below IS the exact role name.
# Confirm `tofu plan` caller account is the TEST account before apply (never LIVE). Do not hardcode account id in a public repo.
# Root must declare `data "aws_caller_identity" "current" {}` if not already declared there (verify before plan).
module "g5_option_q_verification_principal" {
  source               = "<RELATIVE_PATH_TO_REPO>/infra/tofu/modules/aws/ci-oidc"
  create_oidc_provider = false

  roles = {
    "kiorly-test-g5-j2-verification" = {
      description          = "TEST-only G5 J2 Option Q verification principal (Q-880); Demo DbSeed invoke/config read and Demo stack DescribeStacks only"
      subjects             = ["repo:mshall/kiorly-clinic:environment:demo-direct-site"]
      job_workflow_refs    = ["mshall/kiorly-clinic/.github/workflows/demo-direct-site.yml@refs/heads/main"]
      max_session_duration = 1800
      managed_policy_arns  = []
      inline_policy_json = jsonencode({
        Version = "2012-10-17"
        Statement = [
          {
            Sid      = "DemoSeedLambdaConfigAndInvoke"
            Effect   = "Allow"
            Action   = ["lambda:InvokeFunction", "lambda:GetFunctionConfiguration"]
            Resource = "arn:aws:lambda:eu-central-1:${data.aws_caller_identity.current.account_id}:function:kiorly-clinics-management-demo-DbSeedFn*"
          },
          {
            Sid      = "DemoStackDescribe"
            Effect   = "Allow"
            Action   = "cloudformation:DescribeStacks"
            Resource = "arn:aws:cloudformation:eu-central-1:${data.aws_caller_identity.current.account_id}:stack/kiorly-clinics-management-demo/*"
          },
        ]
      })
    }
  }

  tags = {
    KiorlyScope = "TEST"
    Task        = "Q-880"
  }
}
```

(`data.aws_caller_identity.current.account_id` inside `inline_policy_json` resolves in the **root** module scope where the module block sits — `ci-oidc` has its own module-internal `data "aws_caller_identity" "current"`, which is not visible to the root. Root declares or already has `data "aws_caller_identity" "current" {}`; coordinator verifies this and confirms `tofu plan` previews 1 role, 1 inline policy, **0** OIDC provider resources and **0** managed policy attachments before applying a saved plan.)

Strict ordered activation sequence (no step may be skipped or reordered):

1. **PR merges**: this Q-880 design/probe PR merges with non-author security APPROVE from `claude-independent-reviewer` (and any second reviewer required by risk 4 policy for this deliverable), `ci-required` green on exact head, merged by Claude Master/coordinator (author never merges). PR 1073 also merges independently (its probe child-env allowlist is needed for clean runner execution, not for IAM role creation).
2. **GitHub Environment configured and protection verified**: founder/coordinator creates `demo-direct-site`, sets deployment branch rule `main` only, enables required reviewers (and verifies plan support — if unsupported, **STOP**, section 3). Verify Environment `demo-direct-site` exists in Settings → Environments with rules visible.
3. **Privileged role apply in SSO-1 or ADM-2 saved-plan sitting**: coordinator/founder saves `tofu plan -out` after reviewing plan summary (expected: exactly the `ci-oidc` role, inline policy and nothing else — 0 OIDC providers created, 0 managed policy attachments, 0 changes to deploy role or LIVE resources) and applies the saved plan with privileged credentials. Then run the **live verification block in section 4.2**: both `--verify-live` commands must print `MATCH` (exit 0), `list-role-policies` count `1`, `list-attached-role-policies` count `0`, `MaxSessionDuration` `1800`, `InstanceProfile` `None`, and `simulate-principal-policy` sections 4 and 5 must show all `allowed` and all `implicitDeny` respectively. **Any failure = STOP and run section 5 revocation.**
4. **Environment secret set**: founder/coordinator creates Environment secret `AWS_G5_VERIFICATION_ROLE_ARN` on `demo-direct-site` containing `arn:aws:iam::<ACCOUNT>:role/kiorly-test-g5-j2-verification` (value typed by founder/coordinator in GitHub settings UI or their own CLI; never printed in logs, chat, PRs or mailbox). Never modify `AWS_DEPLOY_ROLE_ARN`.
5. **Separate small workflow wiring PR** (must land AFTER PR 1073 merges because PR 1073 edits `scripts/demo-direct-site-run.test.mjs`):
   - In `.github/workflows/demo-direct-site.yml` job `direct-site-probe`:
     - add `environment: demo-direct-site` on the job (line next to `runs-on`/`timeout-minutes`);
     - change `role-to-assume: ${{ secrets.AWS_DEPLOY_ROLE_ARN }}` (line 51) to `role-to-assume: ${{ secrets.AWS_G5_VERIFICATION_ROLE_ARN }}`;
     - add `role-duration-seconds: 1800` in the `configure-aws-credentials` `with:` block (required so requested 1800 s fits `MaxSessionDuration` 1800);
     - change job `if:` (line 38) from `vars.G5_J2_CLASS_D_CHOICE == 'P' || vars.G5_J2_CLASS_D_CHOICE == 'Q'` to `vars.G5_J2_CLASS_D_CHOICE == 'Q'`;
     - keep `timeout-minutes: 20` (line 40), launch guard step (lines 45–46, before OIDC credentials — unchanged) and `permissions: { id-token: write, contents: read }` unchanged; keep `concurrency: deploy-aws-demo` and `cancel-in-progress: false` unchanged; keep input `phase` options `[n0]` unchanged (no `booking` phase enabled by Q-880).
   - Update test line 337 of `scripts/demo-direct-site-run.test.mjs` (which currently asserts `!/^\s+environment:/m.test(w)`, "no GitHub Environment is claimed (option Q is the founder's, not made here)") red-first to assert `environment: demo-direct-site`, `secrets.AWS_G5_VERIFICATION_ROLE_ARN`, `role-duration-seconds: 1800`, `timeout-minutes: 20`, `role-to-assume` NOT equal to `AWS_DEPLOY_ROLE_ARN`, `if:` equals Option Q only, and launch guard text/order unchanged — then green. Non-author review and `ci-required` green on exact head; merged by coordinator/master.
6. **Founder/coordinator sets variable and first controlled run in TEST window**: only after steps 1–5 are complete and live hashes still `MATCH`, founder (or coordinator on the founder's recorded decision) sets repository variable `G5_J2_CLASS_D_CHOICE` to `Q`. Coordinator schedules one TEST window and dispatches manually from `main` (`workflow_dispatch`, input `phase = n0` — the only offered input choice). Dispatching or running it is never done by an agent without a separate explicit assignment. Sitting record verifies: launch guard passes, OIDC assume role succeeds under the Environment review, precheck sees 0 active clients, `run` phase `n0` behaviour, `retire` and `postcheck` complete with 0 active clients, `LAUNCH_LOCKED` flags unchanged and no LIVE resource touched. Evidence label for that sitting run may be recorded as `VERIFIED_TEST` by the sitting reviewer; until then it stays `UNVERIFIED`, and **no G01–G20 launch criterion is marked MET by Q-880**.
