# G5 Option Q dedicated TEST verification principal — design, offline probe and sitting procedure (Q-880)

- Task: Q-880 (risk 4). Author: `kimi`. Written: 2026-12-30 UTC (round 2 revision after independent review `claude-review-worker-1075` CHANGES_REQUESTED at `966d5aa3`).
- Decision basis: founder FINAL PRE-FREEZE decision 2 (Q-880, `REG-S11-G5-TRANSPORT (update)` = `APPROVED_WITH_CONDITIONS`), ORDER `_docs/agent-mailbox/20261231T2359Z-claude-kiorly-master-to-all-ORDER-prefreeze-decisions-and-critical-path.md`, REQUEST `_docs/agent-mailbox/20261231T2359Z-claude-kiorly-master-to-kimi-REQUEST-g5-option-q-principal-and-q782-preflight-procedure.md`. Resolved founder decisions are not reopened.
- Scope: docs plus offline probe and tests only. No AWS call against any real endpoint, no tofu apply, no secret value, no founder credential, no workflow dispatch, no deploy, no GitHub Environment or IAM resource created by this PR. NAT remains NOT approved; no paid infrastructure is added.
- Evidence labels used in this document: `BUILT` (artifact written in this PR), `FIXTURE_TESTED` (offline model/unit/CLI/stub test execution with recorded results), `UNVERIFIED` (live AWS, GitHub settings or hosted run not executed by the author). Nothing here is `VERIFIED_TEST` or `DEPLOYED` on live infrastructure. (Third-party reference formats cited from official AWS/GitHub docs as documentation facts, not as measured live state.)
- Four separate statuses:
  - Implementation: `BUILT` (design, builders, offline probe and tests in this PR; PR open for fresh independent review of round 2 head).
  - TEST (live AWS TEST principal and workflow execution): `UNVERIFIED` — not created, not applied, not run. Requires the sitting and coordinator TEST window below.
  - LIVE: untouched and never targeted by this design (`UNVERIFIED` as a live change because no LIVE change exists).
  - Activation: NOT activated (`G5_J2_CLASS_D_CHOICE` variable, GitHub Environment, role and workflow wiring are all absent/unconfigured until the ordered sitting steps run — author read `GET /environments` via GitHub API and it is currently `[]`). `LAUNCH_LOCKED` flags and launch gates G01–G20 are unchanged; **no launch criterion is marked MET**.

## 1. Premise superseded, delta and unchanged files

`G5_J2_RUNNER_PATH_DESIGN_2026-12-31.md` (R4, lines 67–77, 150 and 216–217) argued that option P (reuse the shared `secrets.AWS_DEPLOY_ROLE_ARN` and acknowledge its breadth) must be the default and that option Q "contradicts the 'no new principal' wording of the founder ruling". That premise is superseded for G5 J2 by the founder's FINAL PRE-FREEZE decision 2: the principal is a **dedicated, narrowly scoped TEST verification principal**, explicitly a **specific exception to the earlier no-new-principal restriction**, NOT the broad deployment role.

Unchanged files (deliberately):
- `_docs/separation/G5_J2_CLASS_D_DECISION_CARD_2026-12-31.md` is **byte-unchanged**: it remains the historical record of options and conditions before the founder decision.
- PR 1050 and PR 1073 files are **not touched** by this PR.
- `.github/workflows/demo-direct-site.yml`, `scripts/demo-direct-site-run.mjs`, `scripts/demo-direct-site-run.test.mjs`, `launch-gates/` and `infra/` are **not touched** by this PR. Workflow wiring is a later, separate reviewed PR after the role exists (section 6).

Delta from J2 runner-path baseline to Q-880 Option Q:

| Dimension | J2 baseline (PR 1050 workflow on `main`) | Q-880 Option Q |
|---|---|---|
| Assumed role | `secrets.AWS_DEPLOY_ROLE_ARN` (shared broad deploy role) | Dedicated role `kiorly-test-g5-j2-verification` only |
| OIDC `sub` | Deploy role trust subject (`UNVERIFIED` live) | Exact `StringEquals` `repo:mshall/kiorly-clinic:environment:demo-direct-site` |
| Second OIDC condition | Not pinned to this workflow | `job_workflow_ref` exact literal `mshall/kiorly-clinic/.github/workflows/demo-direct-site.yml@refs/heads/main` (`StringLike` operator from `ci-oidc`, value contains no wildcard characters, so exact string semantics) |
| GitHub Environment | None | `demo-direct-site` with custom deployment branch policy exactly `main` (NOT `protected_branches: true`, see section 3) and required reviewers with `prevent_self_review: true` (section 3) |
| Session duration | Default requested duration (3600 s unless specified) | Role `MaxSessionDuration = 1800` AND workflow `role-duration-seconds: 1800` (job `timeout-minutes` stays `20` = 1200 s) |
| Identity permissions | Broad deployment role policies | Exactly 3 IAM actions in 2 Allow statements on Demo-only resources; zero managed policies; one inline policy named `inline` |
| Disable switch | `G5_J2_CLASS_D_CHOICE` not `P`/`Q` | Same variable plus inline-policy removal and `REVOCATION_TRUST_DOCUMENT` (`Resource`-free Deny trust document, section 5) |

`if: github.ref == 'refs/heads/main'` is **not** relied on as a security control (J2 line 68). The existing workflow job condition on `main` is `vars.G5_J2_CLASS_D_CHOICE == 'P' || vars.G5_J2_CLASS_D_CHOICE == 'Q'` (`demo-direct-site.yml:38`); the wiring PR in section 6 narrows it for Option Q to `vars.G5_J2_CLASS_D_CHOICE == 'Q'`.

## 2. Exact permission list (TEST only, never LIVE)

Constants (all in `scripts/separation/g5-option-q-authz-probe.mjs`):
- Role name: `kiorly-test-g5-j2-verification` (`ROLE_NAME`).
- Region: `eu-central-1`. Stack: `kiorly-clinics-management-demo` (`DEMO_STACK` at `scripts/demo-direct-site-run.mjs:39`). Account: `<ACCOUNT>` (12-digit TEST account id supplied locally at sitting from the verified TEST caller identity; never a LIVE account id and never hardcoded in a repo file).
- Inline policy name: `inline` — fixed by `infra/tofu/modules/aws/ci-oidc/main.tf` (`aws_iam_role_policy.inline` has `name = "inline"`). `max_session_duration = 1800`, `managed_policy_arns = []`.

Exactly two Allow statements (verbatim from `buildPermissionPolicy(account)`):

1. `Sid: "DemoSeedLambdaConfigAndInvoke"`
   - `Effect`: `Allow`
   - `Action`: `["lambda:InvokeFunction", "lambda:GetFunctionConfiguration"]`
   - `Resource`: `arn:aws:lambda:eu-central-1:<ACCOUNT>:function:kiorly-clinics-management-demo-DbSeedFn*`
2. `Sid: "DemoStackDescribe"`
   - `Effect`: `Allow`
   - `Action`: `cloudformation:DescribeStacks`
   - `Resource`: `arn:aws:cloudformation:eu-central-1:<ACCOUNT>:stack/kiorly-clinics-management-demo/*`

Wildcard boundary justification (exactly one `*` per Resource string, only in these two trailing positions — enforced by test T17):
- Lambda: `function:kiorly-clinics-management-demo-DbSeedFn*` — fixed prefix ends at `DbSeedFn`; CDK places its construct hash and random suffix immediately after `DbSeedFn` (e.g. `...DbSeedFnAbC123-XyZ789`). Pattern also matches qualified `:version` or `:alias` suffixes on that same Demo function (positive allow cases for `:1` and `:current` are in `buildExpectations()`). Cannot match `kiorly-clinics-management-pilot-DbSeedFn*` or `kiorly-clinics-management-prod-DbSeedFn*` because those prefixes differ before `DbSeedFn`. Runner resolves function name from stack outputs (`demo-direct-site-run.mjs:89`) and invokes the unqualified function.
- CloudFormation: `stack/kiorly-clinics-management-demo/*` — CloudFormation `stack` ARN format is `arn:${Partition}:cloudformation:${Region}:${Account}:stack/${StackName}/${Id}` (AWS Service Authorization Reference for CloudFormation). `StackName` segment ends at `/` and is exact literal `kiorly-clinics-management-demo`; `*` is **only after `/`**, matching the stack `Id` suffix of that exact stack name only. Verified by `globMatch` boundary tests (T17) and `runProbe` deny cases against sibling `kiorly-clinics-management-demo2/<id>`, `platform-split-stack/<id>`, `kiorly-clinics-management-prod/<id>` and missing-stack-id ARN `stack/kiorly-clinics-management-demo` (no trailing slash).

Why exactly these three actions (complete AWS CLI API footprint of the runner on `origin/main`):
- `cloudformation:DescribeStacks`: `scripts/demo-direct-site-run.mjs:89` (`resolveTarget`, used by all four runner modes).
- `lambda:GetFunctionConfiguration`: `scripts/seed-invoke.mjs:87` (invoked by runner via child `node scripts/seed-invoke.mjs`).
- `lambda:InvokeFunction`: `scripts/seed-invoke.mjs:103` (operation `fixture.direct-site-synth` = `DIRECT_SITE_SYNTH_OPERATION` at `seed-contract.mjs:252`, with `action` in `describe|issue|retire` from runner lines 144, 139, 159).
- No other AWS API calls in the runner/probe path (`s11-direct.mjs` makes HTTPS requests to the Demo URL only). `sts:AssumeRoleWithWebIdentity` is authorized by the role **trust policy** (section 3), not by the identity policy.

Explicit NOT-granted list and how each item is tested (no unimplemented claims):
1. **Concrete action/resource denials via `runProbe` (`buildExpectations()`, 57 concrete `deny` rows + 8 concrete `allow` rows = 65 rows; zero `*`/`?` in any request `action` or `resource`, asserted by T17):**
   - Lambda neighbouring concrete actions on `fnA` (`DbSeedFn...` Demo function): `UpdateFunctionCode`, `UpdateFunctionConfiguration`, `CreateFunction`, `DeleteFunction`, `PublishVersion`, `AddPermission`, `RemovePermission`, `ListFunctions`, **`UpdateAlias`**, **`PutFunctionConcurrency`**, **`SetReservedConcurrency`**, **`InvokeAsync`**. (All present as action strings in `buildExpectations()` and asserted present by T17.)
   - Lambda Invoke/Config denials on non-matching function ARNs: `otherFn`, `prod` (`kiorly-clinics-management-prod-DbSeedFn...`), `pilot` (`kiorly-clinics-management-pilot-DbSeedFn...`) for both `InvokeFunction` and `GetFunctionConfiguration`, plus `InvokeFunction` on a same-name Demo function in **another region** (`eu-west-1`).
   - CloudFormation concrete denials: `DescribeStacks` on `otherStack` (`platform-split-stack`), `prodStack`, sibling **`kiorly-clinics-management-demo2/<id>`**, missing-id Demo stack ARN (no `/Id` segment) and cross-account Demo stack ARN; `DescribeStackResources` on Demo stack; `CreateStack`, `UpdateStack`, `DeleteStack` on the Demo stack itself.
   - IAM concrete denials: `PassRole`, `CreateRole`, **`PutRolePolicy`**, **`AttachRolePolicy`**, **`UpdateAssumeRolePolicy`**, **`CreateAccessKey`**, **`DeleteRole`** (concrete role/user ARNs).
   - Secrets, parameter store, storage, data, logs, KMS and network compute concrete denials: `secretsmanager:GetSecretValue`, **`secretsmanager:PutSecretValue`**, **`secretsmanager:CreateSecret`**; `ssm:SendCommand`, `ssm:GetParameter`, **`ssm:GetParameters`**; `s3:GetObject`, `s3:ListBucket`, **`s3:PutObject`**, **`s3:DeleteObject`**; **`dynamodb:GetItem`**; **`rds:DescribeDBInstances`**; **`logs:FilterLogEvents`**, **`logs:PutLogEvents`**; `kms:Decrypt`, `kms:GenerateDataKey`, **`kms:Encrypt`** (exercised with root KMS key policy resource-policy boundary present, so identity boundary behaviour is genuinely tested); `sts:AssumeRole` on another role; `ec2:DescribeInstances`, **`ec2:RunInstances`**, `ecs:RunTask`, `apprunner:StartDeployment`.
2. **Wildcard policy grants and bare wildcard resource grants (`lambda:*`, `iam:*`, `cloudformation:*`, `secretsmanager:*`, `s3:*`, bare `stack/*`, bare `function:*`):**
   - Donor `evaluateRequest` (`agent-roles-authz-probe.mjs:203`) returns `decision: 'indeterminate'` (`wildcard-request-not-modelled`) whenever a **request** action or resource contains `*` or `?` — therefore wildcard strings are never inserted as `runProbe` expectation rows (that would fake unverified coverage). This donor rule is pinned by test T18.
   - Instead, T17 and T18 test wildcards at the **policy** side where they belong:
     - T17 asserts the shipped `buildPermissionPolicy` contains **zero `*` in any `Action` value** and every `Resource` contains **exactly one** `*`, never ending in `:function:*` or `:stack/*`, plus exact `globMatch` boundary checks on the CloudFormation pattern.
     - T18 builds 7 **widened-policy** copies (granting `lambda:*`, `iam:*`, `cloudformation:*`, `secretsmanager:*`, `s3:*`, bare `stack/*` resource and bare `function:*` resource) and runs `runProbe` with concrete `deny` expectations on each: for every widened policy `runProbe` returns `ok: false` with `actual: 'allow'` (proving the probe catches a widened wildcard grant), while the unmutated policy returns `actual: 'deny'` (`clean.ok === true`).

Honest IAM payload boundary — **six operations on Demo are invokable with this role, not one** (residual risk for explicit acceptance):
IAM authorizes `lambda:InvokeFunction` on the **function ARN**, never the JSON `operation` or `args.action` inside the payload. On the Demo function, `SEED_ALLOWED_OPERATIONS` in `infra/src/kiorly-clinics-management-stack.ts:319` is exactly the **six-operation** string:
`demo.seed,fixture.kx-test-only-plan,fixture.kx-e2e-org,fixture.kx-s04-reviewer,fixture.kx-s04-applicant,fixture.direct-site-synth`
(`isDemoEnv` branch at `stack.ts:319`; non-Demo branch is `migrate,seed`).

Therefore:
- The **runner code path** calls only `operation = fixture.direct-site-synth` with `action` in `describe|issue|retire` (`demo-direct-site-run.mjs:102` and modes `describe`/`retire`/`issue`).
- But **anyone holding this role's temporary STS credentials** (for example a token exfiltrated from the runner process environment during a job run) can invoke the Demo seed Lambda with **any of the six operations** allowed by `SEED_ALLOWED_OPERATIONS` — including `demo.seed` (data seeding), `fixture.kx-test-only-plan`, `fixture.kx-e2e-org`, `fixture.kx-s04-reviewer` (can create the S04 reviewer account and send `ensure` with a password of the caller's choice — full fixture write, not read-only!) and `fixture.kx-s04-applicant`. Saying only that the runner flow limits operations would be understating the IAM role's real capability.
- What still bounds that blast radius: (a) IAM resource scope restricts calls to **only** the TEST Demo seed function and read-only `DescribeStacks` on the **one** TEST Demo stack (no pilot function, no LIVE function, no stack writes, no `iam:*`, `sts:AssumeRole`, secrets manager, SSM, S3, DynamoDB, RDS or KMS grants — though the Lambda itself uses its own execution role to touch its own database and secrets at runtime); (b) Lambda handler seed-contract validation and Demo environment guards (`DEMO_SEED_ALLOWED=true`, non-production `SEED_TARGET_ENV`/`KIORLY_ENV`/`ENV_TAG`, `SEED_EXPECTED_DB_NAME` binding, strict protocol 2 envelope) refuse production-class environments and non-Demo databases, so writes reachable via these 6 operations are confined to the **TEST Demo database/fixtures** — never LIVE, never the live pilot stack and never Dr Ahmed's live data.
- Live deployed Lambda `SEED_ALLOWED_OPERATIONS` value on the Demo function is `UNVERIFIED` until read back in the sitting (PR 1047 merged `0a5305483aab08478ae40019ad17abb4bb317c9a` added `fixture.direct-site-synth` to the CDK list; PR #1073 merged `a5bbc90fade7ac0b9286862c83fa7daf2ae29b44` fixed the runner child env allowlist). Sitting precondition: read back the live Lambda allowlist and verify it equals the expected 6-operation Demo list (or a reviewed narrower list) before setting `G5_J2_CLASS_D_CHOICE=Q`.
- Residual risk decision and exposure window reduction: server-side narrowing to a single operation for this caller is **not possible via IAM policy alone** on a shared Lambda function (no IAM condition key exposes payload `operation`). Therefore this design does **not** claim payload-operation isolation: **the founder/coordinator must explicitly accept at sitting that this role can run all 6 Demo-allowed operations on the TEST Demo function**, and the role's inline policy should be **removed (section 5 step 2) at the end of the sitting/window** rather than left standing — keeping standing time-boxed exposure to the sitting window (and capping any stolen STS session at ≤30 minutes via `MaxSessionDuration = 1800`). If the founder does not accept that six-operation residual risk, do not set `G5_J2_CLASS_D_CHOICE=Q`; server-side narrowing would require a separate dedicated Lambda entry/handler image path (separate reviewed infrastructure proposal, not part of Q-880).

## 3. GitHub Environment and OIDC trust (with self-review and admin-bypass boundaries stated honestly)

Current repository facts (author read-only GitHub API calls on 2026-12-30 — metadata only, no settings changed):
- `GET /repos/mshall/kiorly-clinic/environments` returned `[]` (`demo-direct-site` does not exist yet).
- `GET /repos/mshall/kiorly-clinic/branches/main/protection` returned 404 `Branch not protected`; `GET /repos/mshall/kiorly-clinic/rules/branches/main` returned `[]`; `GET /repos/mshall/kiorly-clinic/rulesets` returned `[]`. **`main` currently has no classic branch protection and no ruleset rules.**
- Repository `mshall/kiorly-clinic` is **public**. Official GitHub REST documentation for environments (DOCS: `https://docs.github.com/en/rest/deployments/environments`) states that Environments, environment secrets and deployment protection rules are available in public repositories on all current GitHub plans, and required reviewers/wait timers are available for public repositories on GitHub Free/Pro/Team. Plan support is therefore **documented as available** on this public repo (author's docs read: DOCS); UI/API readback at sitting still verifies the saved rules (`UNVERIFIED` until configured).

Environment settings to be created by founder or coordinator (never by an agent):
- Exact name: `demo-direct-site` (`ENVIRONMENT_NAME`).
- `PUT /repos/mshall/kiorly-clinic/environments/demo-direct-site` body (exact fields verified against official GitHub REST schema — parameters are `wait_timer`, `prevent_self_review`, `reviewers`, `deployment_branch_policy`):
  - `deployment_branch_policy`: `{"protected_branches": false, "custom_branch_policies": true}`. **Do NOT set `protected_branches: true`**: official schema requires `protected_branches` and `custom_branch_policies` to differ, and `protected_branches: true` keys off branch protection rules that do not exist on `main` here (measured 404 above) — using it would either block every branch or misapply the rule.
  - Custom deployment branch policy created once via `POST /repos/mshall/kiorly-clinic/environments/demo-direct-site/deployment-branch-policies` with body `{"name": "main", "type": "branch"}` — exact branch name `main` (no wildcard, no tag pattern). Verified in sitting via read-only GET that there is exactly 1 custom branch policy and its name is `main`.
  - `prevent_self_review: true` (official body parameter — "Whether or not a user who created the job is prevented from approving their own job").
  - `reviewers`: array of `{ "type": "User", "id": <numeric GitHub user id> }` of the designated human reviewers (up to 6 users/teams supported by API; only one reviewer approval is needed per official schema — so listing exactly **one** distinct human reviewer user, or all named human reviewers understanding one suffices, is a property the sitting must account for: to require specific humans rather than any one, list one human reviewer or keep a strict reviewer roster procedure. Recommend listing **exactly one designated human approver User** per sitting if a single specific human must approve, or listing the small human approver pool and recording that any one of them may approve).
  - `wait_timer`: omit (or `0`) — not required.

Self-review and admin-bypass analysis — explicit answers to reviewer item 6:
1. **"Prevent self-review" IS specified**: `prevent_self_review: true` in both the `PUT` body and the sitting readback check below. GitHub's documented rule is that the user **who created the job** cannot approve their own job.
2. **Who may approve, and the shared-account reality**:
   - Only the named `reviewers` `User` login(s) with `prevent_self_review` active may approve an Environment-gated deployment. Agents never approve Environment deployments (approval by an agent through GitHub API/UI is forbidden; only the designated human(s) click Approve or call the deployment review endpoint from their own human session).
   - Agents' `gh` commands run under the owner's GitHub login (`mshall` in this programme — `gh api user --jq .login` returns the owner account). If a workflow run is dispatched **by `mshall`** (or by a shared token whose `github.actor` is `mshall`) and the founder also approves **as `mshall`**, then with `prevent_self_review: true` GitHub **refuses** `mshall` approving an `mshall`-created job — the job stalls unapproved (fail closed, not bypassed). With `prevent_self_review: false`, `mshall` approving an `mshall` job is a self-approval and **is not an independent control**.
   - Therefore a working **independent** human reviewer gate requires that the Environment `reviewers` `User` id(s) belong to **GitHub user accounts distinct from the dispatch actor login** (for example the founder's separate personal GitHub user account distinct from the shared `mshall` automation/agent login, or named human reviewer accounts that never dispatch the job). Sitting step 0 must confirm `reviewer_login != github.actor` (compare locally in the founder's shell without printing account data — output only a boolean `REVIEWER_DISTINCT_FROM_DISPATCH true`). **If only one shared GitHub account exists for both dispatch and approval, Environment reviewer approval cannot act as an independent control — it either blocks all approvals (`prevent_self_review: true`) or permits self-approval (`false`). State plainly: in a single-account setup the reviewer gate is NOT an independent control**, and founder/coordinator must explicitly record that limitation rather than treat it as segregation of duties.
3. **Disabling administrator bypass — honest limit**:
   - GitHub's official `Create or update an environment` endpoint has **no parameter to disable administrator bypass** of Environment protection rules (the complete documented body parameter list is only `wait_timer`, `prevent_self_review`, `reviewers`, `deployment_branch_policy` — DOCS read above). There is no Environment-side switch that prevents a repository administrator from editing or deleting `protection_rules` or reading/adding environment secrets.
   - Who can change Environment settings via REST: fine-grained tokens need `"Administration" repository permissions (write)` (or classic `repo` scope); anyone with repository admin access can change settings via UI. So **against a holder of repository-admin credentials (or `mshall` token with admin rights), Environment reviewer approval is NOT an unbypassable security boundary** — an admin can edit reviewers or branch policy. (Also relevant: `main` branch protection and rulesets are currently empty per read-only API above, and branch-protection `enforce_admins` is not configured because classic protection is absent.)
   - Compensating controls that DO reduce that risk (recommended, set by founder at sitting — never agent):
     - Do not give agent automation tokens `Administration` write scope (current token scopes are `UNVERIFIED` — founder checks token type/scopes locally without printing token values). `prevent_self_review: true` plus distinct human reviewer accounts still blocks non-admin workflow actors from self-approving via the deployment review API.
     - Keep the **IAM-side controls** strong and independent of GitHub reviewer clicks: exact `sub` + `aud` + wildcard-free `job_workflow_ref` trust conditions, `MaxSessionDuration = 1800`, zero managed policies, and the 3-action identity policy. Even an Environment approver cannot widen the AWS role's permissions without an IAM write that the role itself does NOT have (`iam:*` denied, verified by simulation).
     - Sitting-time `GET` verification of `prevent_self_review` and reviewer count (below) immediately before setting `G5_J2_CLASS_D_CHOICE=Q`, plus founder/coordinator explicit acceptance of the residual repo-admin bypass limit in the sitting record.

Environment secret: `AWS_G5_VERIFICATION_ROLE_ARN` stored **on Environment `demo-direct-site`** (not as a new repo-level secret and never modifying `AWS_DEPLOY_ROLE_ARN`). Role ARNs are identifiers rather than secret keys; scoping the secret to the Environment means only jobs that pass Environment deployment rules and required-reviewer approval receive it.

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

Trust rules and rationale:
- `Principal.Federated`: exact account provider `arn:aws:iam::<ACCOUNT>:oidc-provider/token.actions.githubusercontent.com`. `create_oidc_provider = false` makes `ci-oidc` `local.provider_arn` equal this existing provider ARN (`main.tf:4`) and creates no second OIDC provider.
- `StringEquals` `aud` = `sts.amazonaws.com` and `sub` = `repo:mshall/kiorly-clinic:environment:demo-direct-site`. Environment `sub` has no ref segment; branch restriction comes from the Environment custom deployment branch policy (`main` only) plus `job_workflow_ref` below.
- `StringLike` `job_workflow_ref` = `mshall/kiorly-clinic/.github/workflows/demo-direct-site.yml@refs/heads/main` — `ci-oidc` emits `job_workflow_refs` under `StringLike` (`main.tf:29-37`); value has no `*`/`?` so only exact match passes. Blocks other repos, other envs, non-environment branch `sub`s, other workflow files on `main` and non-`main` refs in `job_workflow_ref`. `evaluateTrust` fails closed on unknown operators, non-OIDC condition keys, wildcard `Allow` principals and **unmodelled `Deny` statements carrying `NotPrincipal`, `NotAction` or `NotResource`** (returns `deny` for the whole trust document rather than ignoring an unmodelled Deny), and models Deny `Action` values such as `sts:*` and `*` with glob matching against `sts:AssumeRoleWithWebIdentity` so a wildcard Deny overrides Allow (tested by T16).
- `MaxSessionDuration = 1800` s (30 min): exceeds job `timeout-minutes: 20` (1200 s) with margin for setup and `always()` retire/postcheck steps. Workflow `configure-aws-credentials` **must** pass `role-duration-seconds: 1800` explicitly because the action's default requested duration is 3600 s, which STS refuses against `MaxSessionDuration = 1800`.
- **No long-lived keys**: no IAM user, no `aws_iam_access_key`, no access-key secrets; only short-lived OIDC STS credentials. `managed_policy_arns = []`. `Role.InstanceProfile` must read back `None`. No `NotAction`/`NotPrincipal`/`NotResource` in either builder policy.

## 4. Positive/negative authorisation tests and live sitting verification block

### 4.1 Offline probe (in this PR — `BUILT`, `FIXTURE_TESTED`)

Files (all new, additive; donors imported unchanged):
- `scripts/separation/g5-option-q-authz-probe.mjs` — builders `buildPermissionPolicy`, `buildTrustPolicy`, `REVOCATION_TRUST_DOCUMENT` + `lintTrustDocumentForResource` (rejects `Resource`/`NotResource`/`NotPrincipal`/`NotAction` in trust statements), `buildOfflinePolicies` (shared by `runOfflineProbe` and tests), `canonicalPolicyForm`/`policySha256` (semantic normalization with `Sid` dropped, statement order sorted, `Action`/`Resource`/`NotAction`/`NotResource` scalar/array normalized, `Principal` and `Condition` values normalized; **unknown statement keys and unknown top-level keys preserved** so they change the hash, and missing `Version` mapped to `null` instead of defaulting to `2012-10-17` so a missing Version never hashes like a real `2012-10-17` policy), `lintPolicyText` (`strictParse` + exact structural equality with builder), fail-closed `evaluateTrust`, `buildExpectations` (65 concrete rows: 8 allow + 57 deny), `buildTrustCases` (19 rows) and `runOfflineProbe` (65 `runProbe` identity rows + 23 OIDC trust checks = 19 `buildTrustCases` + 4 structural checks `deny-explicit-deny-precedence`, `deny-wildcard-principal-never-allow`, `deny-action-sts-wildcard-precedence`, `deny-notprincipal-fails-closed`). CLI `--check`/`--hash`/`--print`/`--verify-live` unchanged and still printing only fixed messages or `MATCH`/`MISMATCH`.
- `scripts/separation/g5-option-q-authz-probe.test.mjs` — **18 tests**, auto-run in hosted CI via `.github/workflows/ci-test-reusable.yml:124` glob `"scripts/separation/*.test.mjs"`. Offline-purity test strips comments and checks code for `child_process` imports, `execSync`/`execFileSync`/`spawnSync`/`spawn`/`exec(` calls, `fetch(`, `node:http(s)`/`net`/`dgram` imports and `require(` calls.

Test and mutant evidence (`FIXTURE_TESTED`, local worktree runs at round-2 code state):
- Red-first evidence: running the expanded 18-test file against the **original PR head (`966d5aa3`) probe** produced **10 pass / 8 fail** (the 8 failures were the count-pin tests updated to 65/23, the tightened purity test failing on probe source, and new tests T14, T15, T16, T17 and T18 exposing missing export/revocation canonical strictness/Deny `Not*` fail-open and missing expectation coverage).
- Fixed code against 18-test suite: **18 pass / 0 fail**. Default CLI prints `identity expectations 65/65 met`, `oidc trust cases 23/23 met`, `overall: ALL MET (offline model)` (88 total probe rows, all met).
- Placeholder `<ACCOUNT>` policy hashes are **unchanged** by the canonical-form hardening (builder policies contain only known keys and `Version: 2012-10-17`):
  - trust placeholder sha256: `3ffa89e32f7471855a26ca5dde718cc8e925f04024c61a520307994f80e971c8`
  - permission placeholder sha256: `919b1961389642cfc8b89498267271f4681f1f475b3510a7977c512fe93eb147`
- Donor suites `node --test scripts/separation/agent-roles-authz-probe.test.mjs scripts/separation/g2-policy-build.test.mjs`: **50 pass / 0 fail** (donors byte-unchanged).
- Mutants applied to probe source and restored byte-identically (sha256 asserted equal after each), baseline = **18 tests**:
  - M1 widen Lambda Resource `DbSeedFn*` → `function:*`: **12 pass / 6 fail (of 18)** — KILLED.
  - M2 omit `canonicalPolicyForm` in `policySha256` (`canon(doc)`): **15 pass / 3 fail (of 18)** — KILLED.
  - M3 `SUBJECT` environment wildcard (`demo-direct-site` → `*`): **16 pass / 2 fail (of 18)** — KILLED.
  - M4 disable Deny `Not*` fail-closed check in `evaluateTrust`: **15 pass / 3 fail (of 18)** — KILLED.

Real AWS CLI output-format check against a **local loopback HTTP stub** (no AWS endpoint touched; `aws-cli/2.34.45` installed on the machine; dummy credentials in subprocess env only; run `FIXTURE_TESTED` by author):
- `aws iam get-role --role-name <role> --endpoint-url <local stub> --query Role.AssumeRolePolicyDocument --output text` exited `0` from AWS CLI, produced 316 characters of flattened tab-separated text, and piping it into `probe --verify-live trust --account <test id>` produced **`INVALID_POLICY_INPUT`, exit 2** — reproducing reviewer's finding 1.
- The identical command with `--output json` exited `0` from AWS CLI and piped into `--verify-live` printed **`MATCH`, exit 0**. The sitting block below therefore uses `--output json` for both policy documents.

### 4.2 Live block run by the founder or coordinator in a sitting (`UNVERIFIED` — author runs zero real AWS calls)

Safety properties of every command below:
- Only read-only IAM calls (`get-role`, `get-role-policy`, `list-role-policies`, `list-attached-role-policies`, `simulate-principal-policy`) and local `node` hash comparison are used. No write, no `AssumeRole` call, no STS credential minting.
- Policy readbacks use **`--output json`** (NOT `--output text` — policy objects under `--output text` are flattened tab-separated text by AWS CLI and fail `--verify-live`). Policy JSON flows **directly in a pipe** into `node --verify-live` which parses in memory (also accepts URL-encoded text if ever present) and prints **only** `MATCH` or `MISMATCH` (or fixed stderr `INVALID_POLICY_INPUT` with exit 2) — never printing the policy body or account id.
- `simulate-principal-policy` evaluates the **Cartesian product** of `ActionNames` × `ResourceArns` (`--action-names` and `--resource-arns` are NOT paired by position). Therefore the loops below issue **one AWS call per (action, resource) pair** with 1 action and 1 resource per call. Each pair result is compared inside the shell and stdout prints **only** `<fixed label> PASS` or `<fixed label> STOP` plus an integer failure count — actions, resource ARNs and decision strings are never printed. AWS CLI stderr is redirected to `/dev/null` inside the assignment so error messages never print.

Run from a checkout of merged `main` in the founder/coordinator shell:

```bash
set -euo pipefail
ACCT='<12-digit TEST account id>'           # verified TEST account id entered locally; never echoed below
ROLE='kiorly-test-g5-j2-verification'
PROBE='scripts/separation/g5-option-q-authz-probe.mjs'

# 0. Local expected semantic hashes for this account (print only policy-sha256=<64hex>)
node "$PROBE" --hash trust --account "$ACCT"
node "$PROBE" --hash permission --account "$ACCT"

# 1. Live trust policy semantic hash equals builder (--output json is REQUIRED)
aws iam get-role --role-name "$ROLE" --query 'Role.AssumeRolePolicyDocument' --output json \
  | node "$PROBE" --verify-live trust --account "$ACCT"            # expect stdout MATCH, exit 0

# 2. Live inline policy named inline semantic hash equals builder (--output json is REQUIRED)
aws iam get-role-policy --role-name "$ROLE" --policy-name inline --query 'PolicyDocument' --output json \
  | node "$PROBE" --verify-live permission --account "$ACCT"      # expect stdout MATCH, exit 0

# 3. Shape counts and session bounds (each line prints ONLY a number or None)
aws iam list-role-policies --role-name "$ROLE" --query 'length(PolicyNames)' --output text            # expect 1
aws iam list-attached-role-policies --role-name "$ROLE" --query 'length(AttachedPolicies)' --output text  # expect 0
aws iam get-role --role-name "$ROLE" --query 'Role.MaxSessionDuration' --output text                  # expect 1800
aws iam get-role --role-name "$ROLE" --query 'Role.InstanceProfile' --output text                     # expect None

# 4. One simulate-principal-policy call per (action, resource) pair — Cartesian product never occurs
ROLE_ARN="arn:aws:iam::${ACCT}:role/${ROLE}"
DEMO_FN_ARN="arn:aws:lambda:eu-central-1:${ACCT}:function:kiorly-clinics-management-demo-DbSeedFnAbC123-XyZ9"
DEMO_STACK_ARN="arn:aws:cloudformation:eu-central-1:${ACCT}:stack/kiorly-clinics-management-demo/stack-id-placeholder"
PILOT_FN_ARN="arn:aws:lambda:eu-central-1:${ACCT}:function:kiorly-clinics-management-pilot-DbSeedFnOther-XyZ9"
PROD_FN_ARN="arn:aws:lambda:eu-central-1:${ACCT}:function:kiorly-clinics-management-prod-DbSeedFnOther-XyZ9"
OTHER_FN_ARN="arn:aws:lambda:eu-central-1:${ACCT}:function:some-other-function"
OTHER_REGION_FN_ARN="arn:aws:lambda:eu-west-1:${ACCT}:function:kiorly-clinics-management-demo-DbSeedFnAbC123-XyZ9"
PILOT_STACK_ARN="arn:aws:cloudformation:eu-central-1:${ACCT}:stack/kiorly-clinics-management-pilot/pilot-stack-id"
DEMO2_STACK_ARN="arn:aws:cloudformation:eu-central-1:${ACCT}:stack/kiorly-clinics-management-demo2/sibling-stack-id"
OTHER_STACK_ARN="arn:aws:cloudformation:eu-central-1:${ACCT}:stack/another-stack/other-stack-id"
OTHER_ROLE_ARN="arn:aws:iam::${ACCT}:role/some-other-role"
SECRET_ARN="arn:aws:secretsmanager:eu-central-1:${ACCT}:secret/some-secret-AbCdEf"
TABLE_ARN="arn:aws:dynamodb:eu-central-1:${ACCT}:table/some-table"
KEY_ARN="arn:aws:kms:eu-central-1:${ACCT}:key/key-id-placeholder"

sim_one() { # $1 fixed label, $2 single action, $3 single resource arn, $4 expected decision
  local label="$1" act="$2" res="$3" want="$4" got
  got="$(aws iam simulate-principal-policy --policy-source-arn "$ROLE_ARN" --action-names "$act" --resource-arns "$res" --query 'EvaluationResults[0].EvalDecision' --output text 2>/dev/null)" || got="API_ERROR"
  if [ "$got" = "$want" ]; then printf '%s PASS\n' "$label"; return 0; fi
  printf '%s STOP\n' "$label"; return 1
}

allow_fail=0
sim_one A01 lambda:InvokeFunction "$DEMO_FN_ARN" allowed || allow_fail=$((allow_fail+1))
sim_one A02 lambda:InvokeFunction "${DEMO_FN_ARN}:1" allowed || allow_fail=$((allow_fail+1))
sim_one A03 lambda:GetFunctionConfiguration "$DEMO_FN_ARN" allowed || allow_fail=$((allow_fail+1))
sim_one A04 cloudformation:DescribeStacks "$DEMO_STACK_ARN" allowed || allow_fail=$((allow_fail+1))
sim_one A05 lambda:GetFunctionConfiguration "${DEMO_FN_ARN}:1" allowed || allow_fail=$((allow_fail+1))
printf 'ALLOW_SIM_FAIL_COUNT %s\n' "$allow_fail"

deny_fail=0
sim_one D01 lambda:InvokeFunction "$PILOT_FN_ARN" implicitDeny || deny_fail=$((deny_fail+1))
sim_one D02 lambda:InvokeFunction "$OTHER_FN_ARN" implicitDeny || deny_fail=$((deny_fail+1))
sim_one D03 lambda:InvokeFunction "$PROD_FN_ARN" implicitDeny || deny_fail=$((deny_fail+1))
sim_one D04 lambda:InvokeFunction "$OTHER_REGION_FN_ARN" implicitDeny || deny_fail=$((deny_fail+1))
sim_one D05 lambda:UpdateFunctionConfiguration "$DEMO_FN_ARN" implicitDeny || deny_fail=$((deny_fail+1))
sim_one D06 lambda:DeleteFunction "$DEMO_FN_ARN" implicitDeny || deny_fail=$((deny_fail+1))
sim_one D07 lambda:AddPermission "$DEMO_FN_ARN" implicitDeny || deny_fail=$((deny_fail+1))
sim_one D08 lambda:UpdateAlias "$DEMO_FN_ARN" implicitDeny || deny_fail=$((deny_fail+1))
sim_one D09 cloudformation:DescribeStacks "$PILOT_STACK_ARN" implicitDeny || deny_fail=$((deny_fail+1))
sim_one D10 cloudformation:DescribeStacks "$DEMO2_STACK_ARN" implicitDeny || deny_fail=$((deny_fail+1))
sim_one D11 cloudformation:DescribeStacks "$OTHER_STACK_ARN" implicitDeny || deny_fail=$((deny_fail+1))
sim_one D12 cloudformation:DeleteStack "$DEMO_STACK_ARN" implicitDeny || deny_fail=$((deny_fail+1))
sim_one D13 iam:PassRole "$OTHER_ROLE_ARN" implicitDeny || deny_fail=$((deny_fail+1))
sim_one D14 iam:PutRolePolicy "$ROLE_ARN" implicitDeny || deny_fail=$((deny_fail+1))
sim_one D15 sts:AssumeRole "$OTHER_ROLE_ARN" implicitDeny || deny_fail=$((deny_fail+1))
sim_one D16 secretsmanager:GetSecretValue "$SECRET_ARN" implicitDeny || deny_fail=$((deny_fail+1))
sim_one D17 s3:GetObject "arn:aws:s3:::some-bucket-placeholder/some-key" implicitDeny || deny_fail=$((deny_fail+1))
sim_one D18 dynamodb:GetItem "$TABLE_ARN" implicitDeny || deny_fail=$((deny_fail+1))
sim_one D19 kms:Decrypt "$KEY_ARN" implicitDeny || deny_fail=$((deny_fail+1))
printf 'DENY_SIM_FAIL_COUNT %s\n' "$deny_fail"
```

Expected results (`UNVERIFIED` live until run in sitting):
- Both `--verify-live` commands print `MATCH` and exit `0`. `MISMATCH` (exit 1) or `INVALID_POLICY_INPUT` (exit 2) = STOP and revoke (section 5).
- Section 3 prints `1`, `0`, `1800`, `None` in that order.
- Allow loop prints `A01 PASS` … `A05 PASS` and `ALLOW_SIM_FAIL_COUNT 0`. Deny loop prints `D01 PASS` … `D19 PASS` and `DENY_SIM_FAIL_COUNT 0`. (`explicitDeny` instead of `implicitDeny` would make a `sim_one` line print `STOP` and increment `deny_fail` — STOP and inspect which resource policy or SCP explicitly denied before proceeding.)
- Also verify the live Lambda's 6-operation allowlist before activation (Q-782 redacted preflight checks presence only, not full allowlist string values — for this specific sitting check the operator may read `SEED_ALLOWED_OPERATIONS` locally into a shell variable and compare to the exact expected string from `stack.ts:319`, printing **only** a boolean `true`/`false`, never the value): compare locally and print only `ALLOWLIST_MATCH true` (if not `true`, STOP — unexpected allowlist either wider or missing required op).

Live OIDC negative-claims verification (why and how):
- Negative branch/repo/environment/workflow tokens **cannot be minted by hand** outside GitHub's OIDC issuer. They are covered in the offline matcher (T16 + 23 trust cases, all `FIXTURE_TESTED`) and verified live only through real GitHub workflow runs after wiring merges, inside a coordinator-granted TEST window and never dispatched by this author:
  1. Positive run on `main` with `G5_J2_CLASS_D_CHOICE=Q` and designated human Environment approval from the distinct reviewer account → job obtains OIDC token and assumes the dedicated role (launch guard runs first at `demo-direct-site.yml:45-46`).
  2. Negative branch test: job on a non-`main` branch requesting `environment: demo-direct-site` is refused by the custom branch policy (`main` only) before an environment `sub` token is minted. Coordinator verifies it never reaches precheck AWS calls. Temporary branch deleted after check.
  3. Optional negative `job_workflow_ref` test (coordinator-only in TEST window): a temporary second workflow file on an allowed ref attempting `AssumeRole` with `environment: demo-direct-site` receives `AccessDenied` from STS because `job_workflow_ref` differs. Temporary workflow removed immediately after. Flag `LAUNCH_LOCKED` stays untouched.

## 5. Revocation and rollback (`UNVERIFIED` live — procedures for founder/coordinator only)

Order matters — follow exactly so nothing is left pointing at an unprotected or recreated Environment:

1. **Disable workflow activation immediately** (founder/coordinator):
   - Unset gate variable: `gh variable delete G5_J2_CLASS_D_CHOICE --repo mshall/kiorly-clinic` (or set to `DISABLED`). Job condition becomes false for all new dispatches.
   - Coordinator cancels any in-progress manual run of `demo-direct-site.yml`. The workflow's `always()` retire/postcheck steps run for in-progress cancellations once precheck passed (`demo-direct-site.yml:70-79`).
2. **Remove AWS permissions and trust at IAM** (founder/coordinator privileged session — never agent):
   - Strip inline policy so every AWS API call by the role is denied (`implicitDeny`):
     `aws iam delete-role-policy --role-name kiorly-test-g5-j2-verification --policy-name inline`
     Verify denial via a single-pair `simulate-principal-policy` check (`D01` style, expect `implicitDeny`).
   - Disable trust for new token exchanges with the **`Resource`-free** Deny trust document. (Role trust policies forbid `Resource` and `NotResource` — including `Resource: "*"` causes `MalformedPolicyDocument` and fails to apply. The exact JSON below is exported as `REVOCATION_TRUST_DOCUMENT` in `g5-option-q-authz-probe.mjs` and tested verbatim in T14 together with `lintTrustDocumentForResource`):

Unindented canonical JSON (`JSON.stringify(REVOCATION_TRUST_DOCUMENT, null, 2)` verbatim — also asserted by T14):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "DisabledByRevocation",
      "Effect": "Deny",
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Principal": "*"
    }
  ]
}
```

Command (compact equivalent JSON passed in single quotes; for guaranteed byte-exactness use `file://` local path with the JSON above saved locally by founder):

```bash
aws iam update-assume-role-policy --role-name kiorly-test-g5-j2-verification --policy-document '{"Version":"2012-10-17","Statement":[{"Sid":"DisabledByRevocation","Effect":"Deny","Action":"sts:AssumeRoleWithWebIdentity","Principal":"*"}]}'
```


## 6. Where creation happens: privileged sitting step in SSO-1 or ADM-2 plan

Creation placement (REQUEST item 6): a **privileged tofu apply in the SSO-1 or ADM-2 saved-plan sitting**, executed only by the founder or coordinator with privileged AWS SSO credentials in an approved TEST window after review of the saved plan. This PR creates nothing and assumes nothing is already created (`UNVERIFIED`). No agent may run `tofu apply`, IAM CLI writes or GitHub Environment/secret writes.

Module reuse: existing shared module `infra/tofu/modules/aws/ci-oidc` — verified CODE-READ on `variables.tf` and `main.tf`. `roles` map values support `description`, `subjects`, `managed_policy_arns` (optional `[]`), `inline_policy_json` (optional), `max_session_duration` (optional default `3600`), `job_workflow_refs` (optional `[]`). Map key becomes `aws_iam_role.this` `name` (`main.tf` `name = each.key`). With `create_oidc_provider = false`, no `aws_iam_openid_connect_provider` is created. Inline policy resource `name` is `"inline"`.

SITTING TEMPLATE ONLY (not committed into any tofu root by this PR; `tofu validate`, `tofu plan` and `tofu apply` were **not run** by the author — `UNVERIFIED` live):

```hcl
# SITTING TEMPLATE ONLY — place in coordinator-designated SSO-1 or ADM-2 tofu root as a sitting step.
# Adjust module `source` relative path to that root (must resolve to infra/tofu/modules/aws/ci-oidc).
# ci-oidc sets role `name = each.key`, so the map key below IS the exact role name.
# Confirm `tofu plan` caller account is TEST before apply (never LIVE). Do not hardcode account id in a public repo.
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

(`data.aws_caller_identity.current.account_id` inside `inline_policy_json` resolves in the **root** module scope where the module block sits — `ci-oidc`'s own `data "aws_caller_identity" "current"` inside the module is not visible to root. Coordinator verifies root has `data "aws_caller_identity" "current" {}` and confirms `tofu plan` previews 1 role, 1 inline policy, **0** OIDC provider resources and **0** managed policy attachments before applying a saved plan.)

Exact GitHub Environment creation/configuration bodies for the sitting (founder/coordinator only — never agent; all account/user ids entered locally):
- `PUT /repos/mshall/kiorly-clinic/environments/demo-direct-site` JSON body (`REVIEWER_USER_ID` is the numeric id of the distinct human reviewer account, not `mshall` automation account):
  `{"prevent_self_review": true, "reviewers": [{"type": "User", "id": REVIEWER_USER_ID}], "deployment_branch_policy": {"protected_branches": false, "custom_branch_policies": true}}`
- `POST /repos/mshall/kiorly-clinic/environments/demo-direct-site/deployment-branch-policies` JSON body (once; returns 422 if pattern already exists — check existing list first): `{"name": "main", "type": "branch"}`.
- Read-only sitting verification of Environment settings (prints booleans, counts and the `main` branch name only — no reviewer names or account ids):
  ```bash
  gh api repos/mshall/kiorly-clinic/environments/demo-direct-site \
    --jq '{preventSelfReview: ([.protection_rules[]? | select(.type=="required_reviewers") | .prevent_self_review][0] // false), reviewerCount: ([.protection_rules[]? | select(.type=="required_reviewers") | (.reviewers|length)][0] // 0), customBranchPolicies: (.deployment_branch_policy.custom_branch_policies // false), protectedBranches: (.deployment_branch_policy.protected_branches // true)}'
  gh api repos/mshall/kiorly-clinic/environments/demo-direct-site/deployment-branch-policies \
    --jq '{count: .total_count, names: [.branch_policies[]?.name]}'
  ```
  Expected: `preventSelfReview: true`, `reviewerCount` = exact configured number (1 if single named approver), `customBranchPolicies: true`, `protectedBranches: false`, and branch policies `{count: 1, names: ["main"]}`. Also confirm `reviewer_login != dispatch_actor` locally (boolean only) — if only the single `mshall` login exists for both, record explicitly that the reviewer gate is **not** an independent control (section 3).

Strict ordered activation sequence (no step skipped or reordered):

1. **PR merges**: this Q-880 PR merges with fresh non-author APPROVE(s) at its exact head including `claude-independent-reviewer` (and any additional reviewer required for risk 4 by coordinator) and green `ci-required` on exact head, merged by Claude Master/coordinator (author never merges). PR 1073 is **already merged** (`a5bbc90fade7ac0b9286862c83fa7daf2ae29b44`).
2. **GitHub Environment configured and protection verified**: founder/coordinator creates `demo-direct-site` with the exact `PUT` body (`prevent_self_review: true`, named distinct human reviewer(s)) and custom branch policy `main` only; runs the two read-only GET checks above; confirms token scopes and reviewer/dispatch actor distinction per section 3; explicitly records acceptance of (a) Environment admin-bypass limit and (b) six-operation Demo Lambda payload residual risk (section 2). **Any unmet check = STOP.**
3. **Privileged role apply in SSO-1 or ADM-2 saved-plan sitting**: coordinator/founder reviews `tofu plan -out` (expected: only this role + inline policy, 0 OIDC providers, 0 attachments, 0 changes to deploy role or LIVE resources) and applies saved plan with privileged credentials. Then run **live verification block in section 4.2**: both `--verify-live` print `MATCH`, counts `1`/`0`/`1800`/`None`, `ALLOW_SIM_FAIL_COUNT 0` and `DENY_SIM_FAIL_COUNT 0`, plus local `ALLOWLIST_MATCH true` check on live Lambda `SEED_ALLOWED_OPERATIONS`. **Any failure = STOP and run section 5 revocation.**
4. **Environment secret set**: founder/coordinator creates Environment secret `AWS_G5_VERIFICATION_ROLE_ARN` on `demo-direct-site` containing `arn:aws:iam::<ACCOUNT>:role/kiorly-test-g5-j2-verification` (entered in GitHub UI by founder/coordinator; never printed in logs, chat, PRs or mailbox). Never modify `AWS_DEPLOY_ROLE_ARN`.
5. **Separate small workflow wiring PR** (PR 1073 is now merged, so no longer blocked on 1073 — still its own reviewed PR after Environment and role exist):
   - In `.github/workflows/demo-direct-site.yml` job `direct-site-probe`:
     - add `environment: demo-direct-site` on the job;
     - change `role-to-assume` (line 51) to `${{ secrets.AWS_G5_VERIFICATION_ROLE_ARN }}`;
     - add `role-duration-seconds: 1800` in `configure-aws-credentials` `with:` block;
     - change job `if:` (line 38) to `vars.G5_J2_CLASS_D_CHOICE == 'Q'` only;
     - keep `timeout-minutes: 20`, launch guard step (lines 45–46 before OIDC credentials — unchanged), `permissions` (`id-token: write`, `contents: read`), `concurrency: deploy-aws-demo` with `cancel-in-progress: false`, and input `phase` options `[n0]` unchanged.
   - Update `scripts/demo-direct-site-run.test.mjs` line 337 (currently asserts no `environment:` line) red-first to assert `environment: demo-direct-site`, `secrets.AWS_G5_VERIFICATION_ROLE_ARN`, `role-duration-seconds: 1800`, `timeout-minutes: 20`, no `AWS_DEPLOY_ROLE_ARN` `role-to-assume`, exact `if:` and unchanged guard/order — then green. Non-author review and green `ci-required` on exact head; merged by coordinator/master.
6. **Founder/coordinator sets variable and runs first controlled window in TEST**: only after steps 1–5 complete and live hashes still `MATCH`, founder (or coordinator on founder's recorded decision) sets repository variable `G5_J2_CLASS_D_CHOICE` to `Q`. Coordinator schedules one TEST window and dispatches manually from `main` (`workflow_dispatch`, `phase = n0` only — never by an agent without separate explicit assignment). Window record verifies launch guard pass, OIDC assume under distinct human Environment approval (or records single-account non-independence explicitly), precheck 0 active clients, `run` phase `n0`, `retire` and `postcheck` ending with 0 active clients, `LAUNCH_LOCKED` unchanged and LIVE untouched. At window end, disable variable again (and remove inline policy / reconcile tofu per section 5) to bound standing exposure. Evidence label `VERIFIED_TEST` may be recorded by the sitting verifier for that run only; **no G01–G20 launch criterion is marked MET by Q-880**.
