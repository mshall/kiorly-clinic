# G5 Option Q dedicated TEST verification principal — design, offline probe and sitting procedure (Q-880)

- Task: Q-880 (risk 4). Author: `kimi`. Written: 2026-12-30 UTC (revised after independent reviews, latest `claude-review-worker-1075e` CHANGES_REQUESTED at `4fc56410`).
- Decision basis: founder FINAL PRE-FREEZE decision 2 (Q-880, `REG-S11-G5-TRANSPORT (update)` = `APPROVED_WITH_CONDITIONS`), ORDER `_docs/agent-mailbox/20261231T2359Z-claude-kiorly-master-to-all-ORDER-prefreeze-decisions-and-critical-path.md`, REQUEST `_docs/agent-mailbox/20261231T2359Z-claude-kiorly-master-to-kimi-REQUEST-g5-option-q-principal-and-q782-preflight-procedure.md`. Resolved founder decisions are not reopened.
- Scope: docs plus offline probe and tests only. No AWS call against any real endpoint, no tofu apply, no secret value, no founder credential, no workflow dispatch, no deploy, no GitHub Environment or IAM resource created by this PR. NAT remains NOT approved; no paid infrastructure is added.
- Evidence labels used in this document: `BUILT` (artifact written in this PR), `FIXTURE_TESTED` (offline model/unit/CLI/stub test execution with recorded results), `UNVERIFIED` (live AWS, GitHub settings or hosted run not executed by the author). Nothing here is `VERIFIED_TEST` or `DEPLOYED` on live infrastructure. (Third-party reference formats cited from official AWS/GitHub docs as documentation facts, not as measured live state.)
- Four separate statuses:
  - Implementation: `BUILT` (design, builders, offline probe and tests in this PR; PR open for fresh independent review of the current head).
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
| OIDC `sub` | Deploy role trust subject (`UNVERIFIED` live) | Exact `StringEquals` `repo:mshall@2468189/kiorly-clinic@1228186725:environment:demo-direct-site` |
| Second OIDC condition | Not pinned to this workflow | `job_workflow_ref` exact literal `mshall/kiorly-clinic/.github/workflows/demo-direct-site.yml@refs/heads/main` (`StringLike` operator from `ci-oidc`, value contains no wildcard characters, so exact string semantics) |
| GitHub Environment | None | `demo-direct-site` with custom deployment branch policy exactly `main` (NOT `protected_branches: true`, see section 3) and required reviewers with `prevent_self_review: true` (section 3) |
| Session duration | Default requested duration (3600 s unless specified) | Role `MaxSessionDuration = 3600` (IAM minimum) AND workflow `role-duration-seconds: 1800` (job `timeout-minutes` stays `20` = 1200 s) |
| Identity permissions | Broad deployment role policies | Exactly 3 IAM actions in 2 Allow statements on Demo-only resources; zero managed policies; one inline policy named `inline` |
| Disable switch | `G5_J2_CLASS_D_CHOICE` not `P`/`Q` | Same variable plus inline-policy removal and `REVOCATION_TRUST_DOCUMENT` (`Resource`-free Deny trust document, section 5) |

`if: github.ref == 'refs/heads/main'` is **not** relied on as a security control (J2 line 68). The existing workflow job condition on `main` is `vars.G5_J2_CLASS_D_CHOICE == 'P' || vars.G5_J2_CLASS_D_CHOICE == 'Q'` (`demo-direct-site.yml:38`); the wiring PR in section 6 narrows it for Option Q to `vars.G5_J2_CLASS_D_CHOICE == 'Q'`.

## 2. Exact permission list (TEST only, never LIVE)

Constants (all in `scripts/separation/g5-option-q-authz-probe.mjs`):
- Role name: `kiorly-test-g5-j2-verification` (`ROLE_NAME`).
- Region: `eu-central-1`. Stack: `kiorly-clinics-management-demo` (`DEMO_STACK` at `scripts/demo-direct-site-run.mjs:39`). Account: `<ACCOUNT>` (12-digit TEST account id supplied locally at sitting from the verified TEST caller identity; never a LIVE account id and never hardcoded in a repo file).
- Inline policy name: `inline` — fixed by `infra/tofu/modules/aws/ci-oidc/main.tf` (`aws_iam_role_policy.inline` has `name = "inline"`). `max_session_duration = 3600`, `managed_policy_arns = []`.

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

`lambda:GetFunctionConfiguration` returns the function's **whole** configuration including every environment variable, and `cloudformation:DescribeStacks` returns every stack output, not only the keys the runner reads. IAM cannot narrow either to one key. CDK sets no secret values there at this head (reviewer CODE-READ); treat both as readable by anyone holding the role session.

Honest IAM payload boundary — **six operations on Demo are invokable with this role, not one** (residual risk for explicit acceptance):
IAM authorizes `lambda:InvokeFunction` on the **function ARN**, never the JSON `operation` or `args.action` inside the payload. On the Demo function, `SEED_ALLOWED_OPERATIONS` in `infra/src/kiorly-clinics-management-stack.ts:319` is exactly the **six-operation** string:
`demo.seed,fixture.kx-test-only-plan,fixture.kx-e2e-org,fixture.kx-s04-reviewer,fixture.kx-s04-applicant,fixture.direct-site-synth`
(`isDemoEnv` branch at `stack.ts:319`; non-Demo branch is `migrate,seed`).

Therefore:
- The **runner code path** calls only `operation = fixture.direct-site-synth` with `action` in `describe|issue|retire` (`demo-direct-site-run.mjs:102` and modes `describe`/`retire`/`issue`).
- But **anyone holding this role's temporary STS credentials** (for example a token exfiltrated from the runner process environment during a job run) can invoke the Demo seed Lambda with **any of the six operations** allowed by `SEED_ALLOWED_OPERATIONS` — including `demo.seed` (data seeding), `fixture.kx-test-only-plan`, `fixture.kx-e2e-org`, `fixture.kx-s04-reviewer` (can create the S04 reviewer account and send `ensure` with a password of the caller's choice — full fixture write, not read-only!) and `fixture.kx-s04-applicant`. Saying only that the runner flow limits operations would be understating the IAM role's real capability.
- What still bounds that blast radius: (a) IAM resource scope restricts calls to **only** the TEST Demo seed function and read-only `DescribeStacks` on the **one** TEST Demo stack (no pilot function, no LIVE function, no stack writes, no `iam:*`, `sts:AssumeRole`, secrets manager, SSM, S3, DynamoDB, RDS or KMS grants — though the Lambda itself uses its own execution role to touch its own database and secrets at runtime); (b) Lambda handler seed-contract validation and Demo environment guards (`DEMO_SEED_ALLOWED=true`, non-production `SEED_TARGET_ENV`/`KIORLY_ENV`/`ENV_TAG`, `SEED_EXPECTED_DB_NAME` binding, strict protocol 2 envelope) refuse production-class environments and non-Demo databases, so writes reachable via these 6 operations are confined to the **TEST Demo database/fixtures** — never LIVE, never the live pilot stack and never Dr Ahmed's live data.
- Live deployed Lambda `SEED_ALLOWED_OPERATIONS` value on the Demo function is `UNVERIFIED` until read back in the sitting (PR 1047 merged `0a5305483aab08478ae40019ad17abb4bb317c9a` added `fixture.direct-site-synth` to the CDK list; PR #1073 merged `a5bbc90fade7ac0b9286862c83fa7daf2ae29b44` fixed the runner child env allowlist). Sitting precondition: read back the live Lambda allowlist and verify it equals the expected 6-operation Demo list (or a reviewed narrower list) before setting `G5_J2_CLASS_D_CHOICE=Q`.
- Residual risk decision and exposure window reduction: server-side narrowing to a single operation for this caller is **not possible via IAM policy alone** on a shared Lambda function (no IAM condition key exposes payload `operation`). Therefore this design does **not** claim payload-operation isolation: **the founder/coordinator must explicitly accept at sitting that this role can run all 6 Demo-allowed operations on the TEST Demo function**, and the role's inline policy should be **removed (section 5 step 2) at the end of the sitting/window** rather than left standing — keeping standing time-boxed exposure to the sitting window (a stolen STS session from the workflow run lasts at most the 30 minutes the workflow requests; a caller able to mint a matching OIDC token could request up to the 60-minute role maximum). If the founder does not accept that six-operation residual risk, do not set `G5_J2_CLASS_D_CHOICE=Q`; server-side narrowing would require a separate dedicated Lambda entry/handler image path (separate reviewed infrastructure proposal, not part of Q-880).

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
3. **Disabling administrator bypass — a required UI step, with an honest limit**:
   - GitHub allows it: on the Environment settings page deselect **"Allow administrators to bypass configured protection rules"**, then click **"Save protection rules"** (DOCS: `https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments`). The switch is on by default. The REST `PUT` body has no parameter for it, so the founder sets it in the UI at the sitting.
   - Read-back: `GET /repos/{owner}/{repo}/environments/{name}` returns the boolean `can_admins_bypass`. The published REST schema does not list this field; its presence was observed on read-only responses from public repositories (author, `MEASURED`). The section 6 block prints `ADMIN_BYPASS_DISABLED true` only for an explicit `false`, and a STOP label for `true`, a missing field or a failed read.
   - Honest limit: anyone with repository admin access (or a fine-grained token with `"Administration" repository permissions (write)`, or classic `repo` scope) can turn bypass on again or edit reviewers and the branch policy. So **against a holder of repository-admin credentials (including an `mshall` token with admin rights), Environment reviewer approval is NOT an unbypassable security boundary**.
   - `main` currently has no branch protection and no ruleset rules (measured above). The trust pins a workflow path on a mutable ref, so whoever can push to `main` controls the workflow and runner scripts that run under the role. This is a residual risk to accept at sitting, and the reviewer must check the run's commit before approving.
   - Compensating controls that DO reduce that risk (recommended, set by founder at sitting — never agent):
     - Do not give agent automation tokens `Administration` write scope (current token scopes are `UNVERIFIED` — founder checks token type/scopes locally without printing token values). `prevent_self_review: true` plus distinct human reviewer accounts still blocks non-admin workflow actors from self-approving via the deployment review API.
     - Keep the **IAM-side controls** strong and independent of GitHub reviewer clicks: exact `sub` + `aud` + wildcard-free `job_workflow_ref` trust conditions, `MaxSessionDuration = 3600`, zero managed policies, and the 3-action identity policy. Even an Environment approver cannot widen the AWS role's permissions without an IAM write that the role itself does NOT have (`iam:*` denied, verified by simulation).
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
          "token.actions.githubusercontent.com:sub": "repo:mshall@2468189/kiorly-clinic@1228186725:environment:demo-direct-site"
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
- **Immutable subject.** `GET /repos/mshall/kiorly-clinic/actions/oidc/customization/sub` returned `use_default: true`, `use_immutable_subject: true`, `sub_claim_prefix: "repo:mshall@2468189/kiorly-clinic@1228186725"` (`MEASURED`, read-only), matching `subject_prefix` in `infra/tofu/bootstrap/variables.tf`. The name-based form is **not** trusted as a second value. The section 6 read-back STOPs if the prefix changes.
- `UNVERIFIED` until the first real run: the exact environment form of the immutable `sub`, and the presence of `job_workflow_ref` in the token of this job. AWS documents `job_workflow_ref` as a GitHub condition key; GitHub describes the claim only for reusable workflows, and this job is not one. If either differs, STS refuses the role (fails closed). Do not widen the trust to make a run pass; bring the observed difference back for review.
- `Principal.Federated`: exact account provider `arn:aws:iam::<ACCOUNT>:oidc-provider/token.actions.githubusercontent.com`. `create_oidc_provider = false` makes `ci-oidc` `local.provider_arn` equal this existing provider ARN (`main.tf:4`) and creates no second OIDC provider.
- `StringEquals` `aud` = `sts.amazonaws.com` and `sub` = `repo:mshall@2468189/kiorly-clinic@1228186725:environment:demo-direct-site`. Environment `sub` has no ref segment; branch restriction comes from the Environment custom deployment branch policy (`main` only) plus `job_workflow_ref` below.
- `StringLike` `job_workflow_ref` = `mshall/kiorly-clinic/.github/workflows/demo-direct-site.yml@refs/heads/main` — `ci-oidc` emits `job_workflow_refs` under `StringLike` (`main.tf:29-37`); value has no `*`/`?` so only exact match passes. Blocks other repos, other envs, non-environment branch `sub`s, other workflow files on `main` and non-`main` refs in `job_workflow_ref`. `evaluateTrust` fails closed on unknown operators, non-OIDC condition keys, wildcard `Allow` principals and **unmodelled `Deny` statements carrying `NotPrincipal`, `NotAction` or `NotResource`** (returns `deny` for the whole trust document rather than ignoring an unmodelled Deny), and models Deny `Action` values such as `sts:*` and `*` with glob matching against `sts:AssumeRoleWithWebIdentity` so a wildcard Deny overrides Allow (tested by T16).
- `MaxSessionDuration = 3600` s. IAM does not accept less for a role (`roleMaxSessionDurationType` is 3600 to 43200 in the installed AWS CLI service model), so an 1800 s role could not be created. The session is shortened on the request side: workflow `configure-aws-credentials` **must** pass `role-duration-seconds: 1800`, which exceeds job `timeout-minutes: 20` (1200 s) with margin for the `always()` retire and postcheck steps. That request-side value is a workflow setting, not a role limit.
- **No long-lived keys**: no IAM user, no `aws_iam_access_key`, no access-key secrets; only short-lived OIDC STS credentials. `managed_policy_arns = []`. `aws iam list-instance-profiles-for-role` must count `0` instance profiles (the IAM `Role` shape has no `InstanceProfile` member, so a `get-role` query for it would print `None` whatever is attached). No `NotAction`/`NotPrincipal`/`NotResource` in either builder policy.

## 4. Positive/negative authorisation tests and live sitting verification block

### 4.1 Offline probe (in this PR — `BUILT`, `FIXTURE_TESTED`)

Files (all new, additive; donors imported unchanged):
- `scripts/separation/g5-option-q-authz-probe.mjs` — builders `buildPermissionPolicy`, `buildTrustPolicy`, `REVOCATION_TRUST_DOCUMENT` + `lintTrustDocumentForResource` (rejects `Resource`/`NotResource`/`NotPrincipal`/`NotAction` in trust statements), `buildOfflinePolicies` (shared by `runOfflineProbe` and tests), `canonicalPolicyForm`/`policySha256` (semantic normalization with `Sid` dropped, statement order sorted, `Action`/`Resource`/`NotAction`/`NotResource` scalar/array normalized, `Principal` and `Condition` values normalized; **unknown statement keys and unknown top-level keys preserved** so they change the hash, and missing `Version` mapped to `null` instead of defaulting to `2012-10-17` so a missing Version never hashes like a real `2012-10-17` policy), `lintPolicyText` (`strictParse` + exact structural equality with builder), fail-closed `evaluateTrust`, `buildExpectations` (65 concrete rows: 8 allow + 57 deny), `buildTrustCases` (22 rows) and `runOfflineProbe` (65 `runProbe` identity rows + 26 OIDC trust checks = 22 `buildTrustCases` + 4 structural checks `deny-explicit-deny-precedence`, `deny-wildcard-principal-never-allow`, `deny-action-sts-wildcard-precedence`, `deny-notprincipal-fails-closed`). CLI `--check`/`--hash`/`--print`/`--verify-live` still print only fixed messages or `MATCH`/`MISMATCH`; `--verify-live revoked` compares a trust read-back with `REVOCATION_TRUST_DOCUMENT`.
- `scripts/separation/g5-option-q-authz-probe.test.mjs` — **36 tests** (probe/policy/CLI tests, design-doc integrity guards T19–T21 and sitting-block execution tests T22–T36), auto-run in hosted CI via `.github/workflows/ci-test-reusable.yml:124` glob `"scripts/separation/*.test.mjs"`. Offline-purity test strips comments and checks code for `child_process` imports, `execSync`/`execFileSync`/`spawnSync`/`spawn`/`exec(` calls, `fetch(`, `node:http(s)`/`net`/`dgram` imports and `require(` calls.

Test and mutant evidence (`FIXTURE_TESTED`, local worktree runs at round-2 code state):
- Red-first evidence: running the expanded 18-test file against the **original PR head (`966d5aa3`) probe** produced **10 pass / 8 fail** (the 8 failures were the count-pin tests updated to 65/23, the tightened purity test failing on probe source, and new tests T14, T15, T16, T17 and T18 exposing missing export/revocation canonical strictness/Deny `Not*` fail-open and missing expectation coverage).
- Round-2 fixed code passed 18/18. Round-3 doc-guard red-first on the **round-2 doc (`65c9245c`)** with T19–T21 added to the 21-test file: **18 pass / 3 fail (of 21)** — T19 failed on truncated section 5, T20 failed on `protected_branches //` and missing narrow gating commands, T21 failed on `#` comments and `set -e` inside bash blocks. With round-3 doc and code: **21 pass / 0 fail**. At round 3 the default CLI printed `oidc trust cases 23/23 met` and 88 total probe rows; the current default CLI prints `identity expectations 65/65 met`, `oidc trust cases 26/26 met`, `overall: ALL MET (offline model)` (91 rows in total, MEASURED).
- Placeholder `<ACCOUNT>` policy hashes are **unchanged** by the canonical-form hardening (builder policies contain only known keys and `Version: 2012-10-17`):
  - trust placeholder sha256 (round 6, immutable subject): `1d295b414119a82fa0ea18cb313c9940289bfc0a8c3855380490db54c6c90656`
  - permission placeholder sha256: `919b1961389642cfc8b89498267271f4681f1f475b3510a7977c512fe93eb147`
- Donor suites `node --test scripts/separation/agent-roles-authz-probe.test.mjs scripts/separation/g2-policy-build.test.mjs`: **50 pass / 0 fail** (donors byte-unchanged).
- Mutants applied to probe source and restored byte-identically (sha256 asserted equal after each), baseline = **21 tests**:
  - M1 widen Lambda Resource `DbSeedFn*` → `function:*`: **15 pass / 6 fail (of 21)** — KILLED.
  - M2 omit `canonicalPolicyForm` in `policySha256` (`canon(doc)`): **18 pass / 3 fail (of 21)** — KILLED.
  - M3 `SUBJECT` environment wildcard (`demo-direct-site` → `*`): **19 pass / 2 fail (of 21)** — KILLED.
  - M4 disable Deny `Not*` fail-closed check in `evaluateTrust`: **18 pass / 3 fail (of 21)** — KILLED.
  - Mutants run on the **21-test** baseline (`pass + fail == 21`, `fail > 0` each), probe file sha256 asserted unchanged after every restore.

Round 4 (after the `claude-review-worker-1075c` CHANGES_REQUESTED at `1d293e4a`): tests T22–T28 run this doc's `bash` blocks in CI against strict `aws`/`gh` shims and real `jq` (`FIXTURE_TESTED`; 28 pass / 0 fail, and T22–T28 all failed on `1d293e4a`). Round 5 (after `claude-review-worker-1075d` CHANGES_REQUESTED at `24e84be4`) added the account gate, the bypass read-back and STOP labels with tests T29–T31 (31 pass / 0 fail). Round 6 (after `claude-review-worker-1075e` CHANGES_REQUESTED at `4fc56410`): immutable subject, IAM-valid role duration, subject and OIDC provider read-backs, tests T32–T36 (36 pass / 0 fail; offline probe 65/65 and 26/26). Trust placeholder hashes quoted above from round 2 are superseded; run `--hash trust` for the current value. The round-3 harness below is historical: its shims accepted a `gh` flag the real CLI rejects and modelled a non-existent `InstanceProfile` member, so its section 4.2, step 2 and step 4 results are superseded.

Round-3 interactive shell harness (historical, `FIXTURE_TESTED`, author-run locally):
- Every one of the **12 `bash` blocks** in sections 4.2–6 was executed via `zsh -f -i -c` (verified `-o interactive` true — interactive macOS shell mode) against stateful local `aws` and `gh` Python shims and **real `node` and real `jq` (`jq-1.7.1`)**, run with cwd = repo worktree root and `<12-digit TEST account id>` substituted by a synthetic 12-zero test id in the harness only. Assertions all passed:
  - All 12 blocks exited `0` with zero `command not found`, zero syntax errors and zero `set -e` shell exits.
  - Pre-revocation: 2× `MATCH`, counts `1`/`0`/`1800`/`None`; `A01–A05 PASS` and `D01–D19 PASS` with both fail counts `0` (shim **rejected any simulate call with >1 action or >1 resource**, proving no Cartesian product); `ALLOWLIST_MATCH true` on exact 6 ops and `ALLOWLIST_MATCH false` on wrong ops; `protectedBranches: false`, `preventSelfReview: true`, `customBranchPolicies: true` and `{count: 1, names: ["main"]}` from real jq; `REVIEWER_DISTINCT_FROM_DISPATCH true` for distinct human reviewer login and `false` when reviewer login equals dispatch login.
  - Section 5 run in doc order: inline delete counts `0`/`0`, then self-contained revoke simulation turned previously allowed `A01`/`A03`/`A04` into `implicitDeny` (`REVOKE_SIM_FAIL_COUNT 0`), then `update-assume-role-policy` shim **rejected any policy JSON containing `Resource` or `NotResource`** and accepted our `REVOCATION_TRUST_DOCUMENT` (`rc=0`), then `delete-role` and Environment delete succeeded in fake state and step 4 post-checks printed `0`, `false` and `ROLE_ABSENT_OR_INACCESSIBLE`.
  - Zero leaks in stdout+stderr across all runs: never printed the synthetic account id, the resolved Lambda function name, reviewer login or dispatch login.

Real AWS CLI output-format check against a **local loopback HTTP stub** (no AWS endpoint touched; `aws-cli/2.34.45` installed on the machine; dummy credentials in subprocess env only; run `FIXTURE_TESTED` by author):
- `aws iam get-role --role-name <role> --endpoint-url <local stub> --query Role.AssumeRolePolicyDocument --output text` exited `0` from AWS CLI, produced 316 characters of flattened tab-separated text, and piping it into `probe --verify-live trust --account <test id>` produced **`INVALID_POLICY_INPUT`, exit 2** — reproducing reviewer's finding 1.
- The identical command with `--output json` exited `0` from AWS CLI and piped into `--verify-live` printed **`MATCH`, exit 0**. The sitting block below therefore uses `--output json` for both policy documents.

### 4.2 Live block run by the founder or coordinator in a sitting (`UNVERIFIED` — author runs zero real AWS calls)

How to run these blocks (read before pasting):
- Run them inside a **`bash` shell** (type `bash` first if your terminal opens macOS `zsh`; the blocks are plain POSIX-style shell and are ALSO verified to parse and execute cleanly under interactive `zsh -f -i` — author-run with stand-in `aws`/`gh`; T21 only lints for comments and `set -e`, and T22 onward run the blocks under `bash`).
- **Account gate (every block that calls AWS):** set `ACCT` to the TEST account id. Each block first compares `aws sts get-caller-identity` with `ACCT` without printing either. `STOP_WRONG_ACCOUNT` or `STOP_ACCOUNT_READ_FAILED` means nothing else in that block ran: no check, change, delete or absence claim. A valid profile for another account answers `NoSuchEntity`, so without this gate a teardown would falsely report the role absent. Any `STOP_` line anywhere is a hard STOP.
- **No `set -e` is used and every block is completely free of `#` comments** (inline or trailing), so pasting into an interactive shell never kills your terminal session and never passes `#` tokens to `aws`/`gh`. Do not turn on `set -e` before pasting. Check each printed result line against the expected values stated in prose right after each block. For the two `gh variable` / IAM / Environment writes in section 5 and 6, run them ONLY in the designated founder/coordinator shell inside the approved sitting window.
- Safety properties: read-only IAM calls (`get-role`, `get-role-policy`, `list-role-policies`, `list-attached-role-policies`, `simulate-principal-policy`) plus narrow `cloudformation:DescribeStacks` output and `lambda:GetFunctionConfiguration` single-key queries. Policy readbacks use **`--output json`** (never `--output text`, which flattens policy objects into tab-separated text and fails `--verify-live`). Policy JSON flows in a pipe directly into `node --verify-live` which prints **only** `MATCH` or `MISMATCH` (or `INVALID_POLICY_INPUT` on stderr with exit 2) — never the policy body or account id. `simulate-principal-policy` evaluates the **Cartesian product** of `ActionNames` and `ResourceArns`, so `sim_one` below always passes **exactly one action and one resource per call** and prints only `<fixed label> PASS` or `<fixed label> STOP` plus integer fail counts. AWS stderr is redirected to `/dev/null`.

Expected environment policy readbacks: block below must print `MATCH` twice, then `1`, `0`, `3600`, `0` (inline policy count 1, attached managed policy count 0, `MaxSessionDuration` 3600, instance profile count 0). Any `MISMATCH` or `INVALID_POLICY_INPUT` or differing number is a hard STOP.

```bash
ACCT='<12-digit TEST account id>'
CALLER="$(aws sts get-caller-identity --query Account --output text 2>/dev/null)" || CALLER=""
if [ -z "$CALLER" ]; then
  printf '%s\n' "STOP_ACCOUNT_READ_FAILED"
elif [ "$CALLER" != "$ACCT" ]; then
  printf '%s\n' "STOP_WRONG_ACCOUNT"
else
read_one() {
  local label="$1" got
  shift
  if got="$("$@" 2>/dev/null)" && [ -n "$got" ]; then printf '%s\n' "$got"; else printf 'STOP_%s_READ_FAILED\n' "$label"; fi
}
ROLE='kiorly-test-g5-j2-verification'
PROBE='scripts/separation/g5-option-q-authz-probe.mjs'
node "$PROBE" --hash trust --account "$ACCT"
node "$PROBE" --hash permission --account "$ACCT"
aws iam get-role --role-name "$ROLE" --query 'Role.AssumeRolePolicyDocument' --output json 2>/dev/null | node "$PROBE" --verify-live trust --account "$ACCT"
aws iam get-role-policy --role-name "$ROLE" --policy-name inline --query 'PolicyDocument' --output json 2>/dev/null | node "$PROBE" --verify-live permission --account "$ACCT"
read_one INLINE_COUNT aws iam list-role-policies --role-name "$ROLE" --query 'length(PolicyNames)' --output text
read_one ATTACHED_COUNT aws iam list-attached-role-policies --role-name "$ROLE" --query 'length(AttachedPolicies)' --output text
read_one SESSION_DURATION aws iam get-role --role-name "$ROLE" --query 'Role.MaxSessionDuration' --output text
read_one INSTANCE_PROFILE aws iam list-instance-profiles-for-role --role-name "$ROLE" --query 'length(InstanceProfiles)' --output text
fi
CALLER=""
```

Expected simulation results: block below prints `DEMO_FN_RESOLVED true`, then `A01 PASS` through `A05 PASS` and `ALLOW_SIM_FAIL_COUNT 0`, then `D01 PASS` through `D19 PASS` and `DENY_SIM_FAIL_COUNT 0`. Any `STOP` line or non-zero fail count is a hard STOP. `sim_one` receives 1 action and 1 resource per call so no Cartesian cross-product can occur. `DEMO_FN_NAME` is resolved from stack output `DbSeedFunctionName` using a narrow query (never printed) so allow pairs test the exact real deployed Lambda ARN.

```bash
ACCT='<12-digit TEST account id>'
CALLER="$(aws sts get-caller-identity --query Account --output text 2>/dev/null)" || CALLER=""
if [ -z "$CALLER" ]; then
  printf '%s\n' "STOP_ACCOUNT_READ_FAILED"
elif [ "$CALLER" != "$ACCT" ]; then
  printf '%s\n' "STOP_WRONG_ACCOUNT"
else
ROLE='kiorly-test-g5-j2-verification'
ROLE_ARN="arn:aws:iam::${ACCT}:role/${ROLE}"
DEMO_FN_NAME="$(aws cloudformation describe-stacks --stack-name kiorly-clinics-management-demo --region eu-central-1 --query "Stacks[0].Outputs[?OutputKey=='DbSeedFunctionName'].OutputValue | [0]" --output text 2>/dev/null)" || DEMO_FN_NAME=""
if [ -n "$DEMO_FN_NAME" ] && [ "$DEMO_FN_NAME" != "None" ]; then printf '%s\n' "DEMO_FN_RESOLVED true"; else printf '%s\n' "DEMO_FN_RESOLVED false"; fi
DEMO_FN_ARN="arn:aws:lambda:eu-central-1:${ACCT}:function:${DEMO_FN_NAME}"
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
sim_one() {
  local label="$1" act="$2" res="$3" want="$4" got
  got="$(aws iam simulate-principal-policy --policy-source-arn "$ROLE_ARN" --action-names "$act" --resource-arns "$res" --query 'EvaluationResults[0].EvalDecision' --output text 2>/dev/null)" || got="SIM_READ_FAILED"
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
fi
CALLER=""
```

Expected live Lambda allowlist gate (`ALLOWLIST_MATCH`): prints `ALLOWLIST_MATCH true` when the deployed Lambda's `SEED_ALLOWED_OPERATIONS` equals exactly the six-operation CDK Demo string from `infra/src/kiorly-clinics-management-stack.ts:319` AND the function name resolved from stack output `DbSeedFunctionName` matches the Demo `DbSeedFn` prefix. It prints `ALLOWLIST_MATCH false` otherwise and never echoes the value. Query selects **only** `Environment.Variables.SEED_ALLOWED_OPERATIONS` scalar — never `Environment.Variables`.

```bash
ACCT='<12-digit TEST account id>'
CALLER="$(aws sts get-caller-identity --query Account --output text 2>/dev/null)" || CALLER=""
if [ -z "$CALLER" ]; then
  printf '%s\n' "STOP_ACCOUNT_READ_FAILED"
elif [ "$CALLER" != "$ACCT" ]; then
  printf '%s\n' "STOP_WRONG_ACCOUNT"
else
DEMO_FN_NAME="$(aws cloudformation describe-stacks --stack-name kiorly-clinics-management-demo --region eu-central-1 --query "Stacks[0].Outputs[?OutputKey=='DbSeedFunctionName'].OutputValue | [0]" --output text 2>/dev/null)" || DEMO_FN_NAME=""
EXPECTED_OPS="demo.seed,fixture.kx-test-only-plan,fixture.kx-e2e-org,fixture.kx-s04-reviewer,fixture.kx-s04-applicant,fixture.direct-site-synth"
LIVE_OPS="SENTINEL_READ_FAILED"
case "$DEMO_FN_NAME" in
  kiorly-clinics-management-demo-DbSeedFn*) LIVE_OPS="$(aws lambda get-function-configuration --function-name "$DEMO_FN_NAME" --region eu-central-1 --query 'Environment.Variables.SEED_ALLOWED_OPERATIONS' --output text 2>/dev/null)" || LIVE_OPS="SENTINEL_READ_FAILED" ;;
esac
if [ "$LIVE_OPS" = "SENTINEL_READ_FAILED" ]; then printf '%s\n' "STOP_ALLOWLIST_READ_FAILED"; fi
if [ -n "$LIVE_OPS" ] && [ "$LIVE_OPS" = "$EXPECTED_OPS" ]; then printf '%s\n' "ALLOWLIST_MATCH true"; else printf '%s\n' "ALLOWLIST_MATCH false"; fi
fi
CALLER=""
```

Live OIDC negative-claims verification (why and how):
- Negative branch/repo/environment/workflow tokens cannot be minted by hand outside GitHub's OIDC issuer. They are covered in the offline matcher (`evaluateTrust` tests and 26 trust cases, all `FIXTURE_TESTED`) and verified live only through real GitHub workflow runs after wiring merges, inside a coordinator-granted TEST window and never dispatched by this author:
  1. Positive run on `main` with `G5_J2_CLASS_D_CHOICE=Q` and human Environment approval from a reviewer login distinct from the dispatch login → job obtains OIDC token and assumes the dedicated role (launch guard runs first at `demo-direct-site.yml:45-46`).
  2. Negative branch test: job on a non-`main` branch requesting `environment: demo-direct-site` is refused by the custom branch policy (`main` only) before an environment `sub` token is minted. Coordinator verifies it never reaches precheck AWS calls. Temporary branch deleted after check.
  3. Optional negative `job_workflow_ref` test (coordinator-only in TEST window): a temporary second workflow file on an allowed ref attempting `AssumeRole` with `environment: demo-direct-site` receives `AccessDenied` from STS because `job_workflow_ref` differs. Temporary workflow removed immediately after. Flag `LAUNCH_LOCKED` stays untouched.

## 5. Revocation and rollback (`UNVERIFIED` live — procedures for founder/coordinator only)

Order matters — follow steps 1 → 2 → 3 → 4 in order so nothing is left pointing at an unprotected or recreated Environment and tofu state is reconciled explicitly. All IAM, `gh` and Environment mutations below are **founder/coordinator privileged actions inside an approved window — never run by an agent**.

**Step 1 — Disable workflow activation immediately** (instant gate for new dispatches, seconds):
- Unset repository variable `G5_J2_CLASS_D_CHOICE` so job `if:` (`vars.G5_J2_CLASS_D_CHOICE == 'Q'` after wiring PR, or current `P || Q` expression) evaluates false for every new dispatch. Coordinator also cancels any in-progress manual run of `demo-direct-site.yml` from the Actions UI; `always()` retire/postcheck steps run for in-progress cancellations once precheck passed (`demo-direct-site.yml:70-79`).

```bash
gh variable delete G5_J2_CLASS_D_CHOICE --repo mshall/kiorly-clinic
```

**Step 2 — Remove AWS inline permissions, verify previously allowed calls are now denied, disable trust, delete role or reconcile tofu**:
- Delete the inline policy named `inline` first: every subsequent API call by the role loses all identity grants (`implicitDeny`). IAM `delete-role-policy` is idempotent and returns empty on success.

```bash
ACCT='<12-digit TEST account id>'
CALLER="$(aws sts get-caller-identity --query Account --output text 2>/dev/null)" || CALLER=""
if [ -z "$CALLER" ]; then
  printf '%s\n' "STOP_ACCOUNT_READ_FAILED"
elif [ "$CALLER" != "$ACCT" ]; then
  printf '%s\n' "STOP_WRONG_ACCOUNT"
else
ROLE='kiorly-test-g5-j2-verification'
read_one() {
  local label="$1" got
  shift
  if got="$("$@" 2>/dev/null)" && [ -n "$got" ]; then printf '%s\n' "$got"; else printf 'STOP_%s_READ_FAILED\n' "$label"; fi
}
if DEL_ERR="$(aws iam delete-role-policy --role-name "$ROLE" --policy-name inline 2>&1 >/dev/null)"; then
  printf '%s\n' "POLICY_DELETE_OK"
else
  case "$DEL_ERR" in
    *"(NoSuchEntity)"*) printf '%s\n' "POLICY_ALREADY_ABSENT" ;;
    *) printf '%s\n' "STOP_POLICY_DELETE_FAILED" ;;
  esac
fi
DEL_ERR=""
read_one INLINE_COUNT aws iam list-role-policies --role-name "$ROLE" --query 'length(PolicyNames)' --output text
read_one ATTACHED_COUNT aws iam list-attached-role-policies --role-name "$ROLE" --query 'length(AttachedPolicies)' --output text
fi
CALLER=""
```

Expected: `POLICY_DELETE_OK` (or `POLICY_ALREADY_ABSENT`), then the `list-role-policies` count prints `0` and `list-attached-role-policies` count prints `0` (any non-zero managed-policy count is unexpected — STOP and investigate which managed policy exists; never detach unknown policies blindly).
- **Non-vacuous revocation verification (self-contained block — no variables or functions reused from section 4.2):** re-checks allow pairs **`A01`, `A03`, `A04`** (which were proven `allowed` in section 4.2 before revocation) and asserts each now returns `implicitDeny`. Each call has 1 action and 1 resource; output is only labels with `PASS`/`STOP` and integer `REVOKE_SIM_FAIL_COUNT` (expect `0`). It resolves `DEMO_FN_NAME` via a narrow stack-output query and never prints ARNs or names.

```bash
ACCT='<12-digit TEST account id>'
CALLER="$(aws sts get-caller-identity --query Account --output text 2>/dev/null)" || CALLER=""
if [ -z "$CALLER" ]; then
  printf '%s\n' "STOP_ACCOUNT_READ_FAILED"
elif [ "$CALLER" != "$ACCT" ]; then
  printf '%s\n' "STOP_WRONG_ACCOUNT"
else
ROLE='kiorly-test-g5-j2-verification'
ROLE_ARN="arn:aws:iam::${ACCT}:role/${ROLE}"
DEMO_FN_NAME="$(aws cloudformation describe-stacks --stack-name kiorly-clinics-management-demo --region eu-central-1 --query "Stacks[0].Outputs[?OutputKey=='DbSeedFunctionName'].OutputValue | [0]" --output text 2>/dev/null)" || DEMO_FN_NAME=""
case "$DEMO_FN_NAME" in
  kiorly-clinics-management-demo-DbSeedFn*) DEMO_FN_OK=true ;;
  *) DEMO_FN_OK=false ;;
esac
printf 'DEMO_FN_RESOLVED %s\n' "$DEMO_FN_OK"
DEMO_FN_ARN="arn:aws:lambda:eu-central-1:${ACCT}:function:${DEMO_FN_NAME}"
DEMO_STACK_ARN="arn:aws:cloudformation:eu-central-1:${ACCT}:stack/kiorly-clinics-management-demo/stack-id-placeholder"
sim_one() {
  local label="$1" act="$2" res="$3" want="$4" got
  if [ "$DEMO_FN_OK" != "true" ]; then printf '%s STOP\n' "$label"; return 1; fi
  got="$(aws iam simulate-principal-policy --policy-source-arn "$ROLE_ARN" --action-names "$act" --resource-arns "$res" --query 'EvaluationResults[0].EvalDecision' --output text 2>/dev/null)" || got="SIM_READ_FAILED"
  if [ "$got" = "$want" ]; then printf '%s PASS\n' "$label"; return 0; fi
  printf '%s STOP\n' "$label"; return 1
}
revoke_fail=0
sim_one A01 lambda:InvokeFunction "$DEMO_FN_ARN" implicitDeny || revoke_fail=$((revoke_fail+1))
sim_one A03 lambda:GetFunctionConfiguration "$DEMO_FN_ARN" implicitDeny || revoke_fail=$((revoke_fail+1))
sim_one A04 cloudformation:DescribeStacks "$DEMO_STACK_ARN" implicitDeny || revoke_fail=$((revoke_fail+1))
printf 'REVOKE_SIM_FAIL_COUNT %s\n' "$revoke_fail"
fi
CALLER=""
```

Expected: `DEMO_FN_RESOLVED true`, then `A01 PASS`, `A03 PASS`, `A04 PASS` and `REVOKE_SIM_FAIL_COUNT 0` (previously `allowed` pairs are now `implicitDeny` — revocation is real, not vacuous). `DEMO_FN_RESOLVED false` makes all three print `STOP`, because a simulation against an empty or wrong function name would be `implicitDeny` even before revocation.

- **Disable trust for new token exchanges** with the `Resource`-free Deny trust document below. Role trust policies forbid `Resource` and `NotResource` (including `Resource: "*"` — IAM rejects such trust updates with `MalformedPolicyDocument`). The JSON object is exported as `REVOCATION_TRUST_DOCUMENT` in `scripts/separation/g5-option-q-authz-probe.mjs` and validated verbatim and `Resource`-free by T14 and `lintTrustDocumentForResource`. Deny wildcard principal is used **only** in this revoked Deny document, never in an Allow statement.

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

```bash
ACCT='<12-digit TEST account id>'
CALLER="$(aws sts get-caller-identity --query Account --output text 2>/dev/null)" || CALLER=""
if [ -z "$CALLER" ]; then
  printf '%s\n' "STOP_ACCOUNT_READ_FAILED"
elif [ "$CALLER" != "$ACCT" ]; then
  printf '%s\n' "STOP_WRONG_ACCOUNT"
else
ROLE='kiorly-test-g5-j2-verification'
PROBE='scripts/separation/g5-option-q-authz-probe.mjs'
if aws iam update-assume-role-policy --role-name "$ROLE" --policy-document '{"Version":"2012-10-17","Statement":[{"Sid":"DisabledByRevocation","Effect":"Deny","Action":"sts:AssumeRoleWithWebIdentity","Principal":"*"}]}' >/dev/null 2>&1; then printf '%s\n' "TRUST_UPDATE_OK"; else printf '%s\n' "STOP_TRUST_UPDATE_FAILED"; fi
aws iam get-role --role-name "$ROLE" --query 'Role.AssumeRolePolicyDocument' --output json 2>/dev/null | node "$PROBE" --verify-live revoked
fi
CALLER=""
```

Expected: `TRUST_UPDATE_OK`, then `MATCH` (the trust read back from IAM is the revocation document). `STOP_TRUST_UPDATE_FAILED`, `MISMATCH` or `INVALID_POLICY_INPUT` is a hard STOP: the trust is not proven disabled. IAM is eventually consistent, so one re-run of the read-back line after a short pause is acceptable.

- **Full role deletion (permanent rollback) or end-of-window teardown via tofu**:
  - To delete the principal directly in IAM emergency/one-off teardown after inline policy removal and confirming zero attached managed policies (previous count commands both `0`):
    ```bash
    ACCT='<12-digit TEST account id>'
    CALLER="$(aws sts get-caller-identity --query Account --output text 2>/dev/null)" || CALLER=""
    if [ -z "$CALLER" ]; then
      printf '%s\n' "STOP_ACCOUNT_READ_FAILED"
    elif [ "$CALLER" != "$ACCT" ]; then
      printf '%s\n' "STOP_WRONG_ACCOUNT"
    else
    if DEL_ERR="$(aws iam delete-role --role-name kiorly-test-g5-j2-verification 2>&1 >/dev/null)"; then
      printf '%s\n' "ROLE_DELETE_OK"
    else
      case "$DEL_ERR" in
        *"(NoSuchEntity)"*) printf '%s\n' "ROLE_ALREADY_ABSENT" ;;
        *) printf '%s\n' "STOP_ROLE_DELETE_FAILED" ;;
      esac
    fi
    DEL_ERR=""
    fi
    CALLER=""
    ```
    Expected: `ROLE_DELETE_OK` or `ROLE_ALREADY_ABSENT`. `STOP_ROLE_DELETE_FAILED` means the role must be treated as still present. Raw error text is never printed. Step 4 confirms absence independently.
  - **Tofu state reconciliation and reviewed revert path (mandatory explanation — IAM CLI changes drift tofu state):** running `delete-role-policy`, `update-assume-role-policy` or `delete-role` outside OpenTofu leaves the SSO-1/ADM-2 module state drifted relative to IAM until reconciled. That drift is **intended during emergency containment** (stopping access outranks state cosmetics), and it must be reconciled **before any later reuse of the principal** by a **reviewed revert PR** removing (or restoring to canonical) the `g5_option_q_verification_principal` `ci-oidc` module entry in the SSO-1 or ADM-2 root, followed by a privileged, reviewed saved-plan `tofu plan` / `tofu apply` in a sitting window executed by founder/coordinator only — never by an agent and never an ad-hoc `tofu destroy`. Because `create_oidc_provider = false`, this module call creates **no** `aws_iam_openid_connect_provider` resource, so its removal cannot delete the account-wide shared GitHub OIDC provider. To avoid drift altogether at the end of a scheduled window, coordinator may instead keep the role entry in tofu and disable only workflow activation via step 1 variable deletion (role remains least-privilege and unused; inline policy and trust remain exact builder policies verified by `--verify-live`).

**Step 3 — Revert workflow wiring BEFORE deleting the GitHub Environment (prevents auto-creation of an unprotected Environment)**:
- GitHub behaviour: if workflow code still declares `environment: demo-direct-site` when that Environment is deleted, the **next workflow run auto-creates `demo-direct-site` with NO protection rules** (no reviewers, no branch policy). Therefore:
  1. Open and merge a normal reviewed **revert PR** restoring `.github/workflows/demo-direct-site.yml` and the line-337 expectation in `scripts/demo-direct-site-run.test.mjs` to their pre-wiring state (removing `environment: demo-direct-site`, restoring prior `role-to-assume` reference or removing job per pre-PR design, restoring T21 test). Non-author review, green `ci-required` on exact head and coordinator merge — never force-push, never author self-merge. (The instant stop until the revert merges is step 1 variable deletion, which keeps the job skipped by `if:`.)
  2. Only **after** that revert PR has merged and `G5_J2_CLASS_D_CHOICE` is unset, delete Environment secret `AWS_G5_VERIFICATION_ROLE_ARN` first (Settings → Environments → `demo-direct-site` → Secrets → delete `AWS_G5_VERIFICATION_ROLE_ARN`) and then delete the Environment itself. CLI equivalent for founder/coordinator after the secret is deleted:

```bash
gh api -X DELETE repos/mshall/kiorly-clinic/environments/demo-direct-site
```

- Never modify or delete `AWS_DEPLOY_ROLE_ARN`, never touch other environments or other workflows' secrets.

**Step 4 — Post-rollback verification and invariants**:
- Run the read-only block below. A failed read prints a `STOP_` label and is never counted as success. The role is reported absent only when IAM answers `NoSuchEntity`; expired credentials print `STOP_ACCOUNT_READ_FAILED`, a profile for another account prints `STOP_WRONG_ACCOUNT`, and a network error or `AccessDenied` on the role read prints `STOP_ROLE_STATE_UNKNOWN`.

```bash
VAR_COUNT="$(gh variable list --repo mshall/kiorly-clinic --json name --jq '[.[] | select(.name=="G5_J2_CLASS_D_CHOICE")] | length' 2>/dev/null)" && printf 'VARIABLE_COUNT %s\n' "$VAR_COUNT" || printf '%s\n' "STOP_VARIABLE_READ_FAILED"
if ENV_NAMES="$(gh api --paginate repos/mshall/kiorly-clinic/environments --jq '.environments[]?.name' 2>/dev/null)"; then
  if printf '%s\n' "$ENV_NAMES" | grep -qx 'demo-direct-site'; then printf '%s\n' "ENVIRONMENT_PRESENT true"; else printf '%s\n' "ENVIRONMENT_PRESENT false"; fi
else
  printf '%s\n' "STOP_ENVIRONMENT_READ_FAILED"
fi
ACCT='<12-digit TEST account id>'
CALLER="$(aws sts get-caller-identity --query Account --output text 2>/dev/null)" || CALLER=""
if [ -z "$CALLER" ]; then
  printf '%s\n' "STOP_ACCOUNT_READ_FAILED"
elif [ "$CALLER" != "$ACCT" ]; then
  printf '%s\n' "STOP_WRONG_ACCOUNT"
else
if ROLE_ERR="$(aws iam get-role --role-name kiorly-test-g5-j2-verification --query 'Role.MaxSessionDuration' --output text 2>&1 >/dev/null)"; then
  printf '%s\n' "ROLE_PRESENT"
else
  case "$ROLE_ERR" in
    *"(NoSuchEntity)"*) printf '%s\n' "ROLE_ABSENT" ;;
    *) printf '%s\n' "STOP_ROLE_STATE_UNKNOWN" ;;
  esac
fi
ROLE_ERR=""
fi
CALLER=""
```

Expected: `VARIABLE_COUNT 0`, `ENVIRONMENT_PRESENT false`, then `ROLE_ABSENT` (role deleted) or `ROLE_PRESENT` only when the role is intentionally retained. Any `STOP_` line is a hard STOP. A retained role that went through step 2 must still show `TRUST_UPDATE_OK`/`MATCH` from the trust block, inline policy count `0` and `REVOKE_SIM_FAIL_COUNT 0`; coordinator records which branch of rollback was chosen.
- Invariants after rollback: `LAUNCH_LOCKED` flags untouched; `launch-gates/launch-guard.mjs` and `launch-gates/guard-policy.json` never edited or bypassed; G01–G20 launch gates and G20 founder approval untouched; LIVE untouched (and LIVE deployment guard never bypassed); no launch criterion marked MET; no real patients, payments, messages or live customer data touched.

## 6. Where creation happens: privileged sitting step in SSO-1 or ADM-2 plan

Creation placement (REQUEST item 6): a **privileged tofu apply in the SSO-1 or ADM-2 saved-plan sitting**, executed only by the founder or coordinator with privileged AWS SSO credentials in an approved TEST window after review of the saved plan. This PR creates nothing and assumes nothing is already created (`UNVERIFIED`). No agent may run `tofu apply`, IAM CLI writes or GitHub Environment/secret writes.

Module reuse: existing shared module `infra/tofu/modules/aws/ci-oidc` (verified CODE-READ on `variables.tf` and `main.tf`). `roles` map values support `description`, `subjects`, `managed_policy_arns` (optional `[]`), `inline_policy_json` (optional), `max_session_duration` (optional default `3600`), `job_workflow_refs` (optional `[]`). Map key becomes `aws_iam_role.this` `name` (`name = each.key`), so the map key below is the exact hyphenated role name `kiorly-test-g5-j2-verification`. With `create_oidc_provider = false`, `local.provider_arn` resolves to the existing account OIDC provider ARN and **zero** `aws_iam_openid_connect_provider` resources are created. Inline policy resource `name` is `"inline"`.

**Open prerequisite (`CODE-READ`):** `SSO-1` and `ADM-2` are sitting names, not tofu roots. `infra/tofu` has no root designated for this module (`ci-oidc` is used in `bootstrap/` and a staging root only), and whether any state has been applied for the TEST account is `UNVERIFIED`. The coordinator must name the root and its state in a reviewed change before the sitting; until then activation step 3 is blocked.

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
      subjects             = ["repo:mshall@2468189/kiorly-clinic@1228186725:environment:demo-direct-site"]
      job_workflow_refs    = ["mshall/kiorly-clinic/.github/workflows/demo-direct-site.yml@refs/heads/main"]
      max_session_duration = 3600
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


`data.aws_caller_identity.current.account_id` inside `inline_policy_json` resolves in the **root** module scope where the module block sits — `ci-oidc`'s own `data "aws_caller_identity" "current"` inside the module is not visible to root. Coordinator verifies root declares `data "aws_caller_identity" "current" {}` and confirms `tofu plan` previews **1 role, 1 inline policy, 0 OIDC provider resources and 0 managed policy attachments** before applying a saved plan.

GitHub Environment exact creation bodies (founder/coordinator only — never agent):
- `PUT /repos/mshall/kiorly-clinic/environments/demo-direct-site` JSON body (`REVIEWER_USER_ID` integer replaced locally by founder with numeric GitHub user id of the designated human reviewer account distinct from the dispatch account login):
  `{"prevent_self_review": true, "reviewers": [{"type": "User", "id": REVIEWER_USER_ID}], "deployment_branch_policy": {"protected_branches": false, "custom_branch_policies": true}}`
- `POST /repos/mshall/kiorly-clinic/environments/demo-direct-site/deployment-branch-policies` JSON body (create once on the new Environment; returns 422 if pattern already exists — check existing list first): `{"name": "main", "type": "branch"}`.

Administrator bypass (founder, in the UI, after the `PUT` above): open Settings → Environments → `demo-direct-site`, deselect "Allow administrators to bypass configured protection rules", click "Save protection rules" and record that confirmation in the sitting record. Then run the read-back. Run it again after any later `PUT` or settings edit, and immediately before setting `G5_J2_CLASS_D_CHOICE=Q`:

```bash
BYPASS="$(gh api repos/mshall/kiorly-clinic/environments/demo-direct-site --jq '.can_admins_bypass' 2>/dev/null)" || BYPASS="READ_FAILED"
case "$BYPASS" in
  false) printf '%s\n' "ADMIN_BYPASS_DISABLED true" ;;
  true) printf '%s\n' "STOP_ADMIN_BYPASS_ENABLED" ;;
  *) printf '%s\n' "STOP_ADMIN_BYPASS_READ_FAILED" ;;
esac
```

Account gate before the role apply (same shell, same credentials that `tofu` will use):

```bash
ACCT='<12-digit TEST account id>'
CALLER="$(aws sts get-caller-identity --query Account --output text 2>/dev/null)" || CALLER=""
if [ -z "$CALLER" ]; then
  printf '%s\n' "STOP_ACCOUNT_READ_FAILED"
elif [ "$CALLER" != "$ACCT" ]; then
  printf '%s\n' "STOP_WRONG_ACCOUNT"
else
  printf '%s\n' "TEST_ACCOUNT_CONFIRMED"
  PROVIDER_OK="$(aws iam get-open-id-connect-provider --open-id-connect-provider-arn "arn:aws:iam::${ACCT}:oidc-provider/token.actions.githubusercontent.com" --query "contains(ClientIDList, 'sts.amazonaws.com')" --output text 2>/dev/null)" || PROVIDER_OK=""
  if [ "$PROVIDER_OK" = "True" ]; then printf '%s\n' "OIDC_PROVIDER_PRESENT true"; else printf '%s\n' "STOP_OIDC_PROVIDER_NOT_CONFIRMED"; fi
fi
CALLER=""
```

Subject prefix read-back (run before the role apply and again immediately before setting `G5_J2_CLASS_D_CHOICE=Q`; expect `SUB_PREFIX_MATCH true`):

```bash
SUB_NOW="$(gh api repos/mshall/kiorly-clinic/actions/oidc/customization/sub --jq '[.use_default, .use_immutable_subject, .sub_claim_prefix] | map(tostring) | join(" ")' 2>/dev/null)" || SUB_NOW=""
if [ -z "$SUB_NOW" ]; then printf '%s\n' "STOP_SUB_PREFIX_READ_FAILED"; elif [ "$SUB_NOW" = "true true repo:mshall@2468189/kiorly-clinic@1228186725" ]; then printf '%s\n' "SUB_PREFIX_MATCH true"; else printf '%s\n' "STOP_SUB_PREFIX_MISMATCH"; fi
```

Read-only sitting verification of Environment settings (founder/coordinator runs in `bash`; blocks are comment-free with no `set -e`; prints booleans, counts and `main` branch name only — no reviewer names or account ids):

```bash
gh api repos/mshall/kiorly-clinic/environments/demo-direct-site --jq '{preventSelfReview: ([.protection_rules[]? | select(.type=="required_reviewers") | .prevent_self_review][0] == true), reviewerCount: ([.protection_rules[]? | select(.type=="required_reviewers") | (.reviewers|length)][0] // 0), customBranchPolicies: (.deployment_branch_policy.custom_branch_policies == true), protectedBranches: (.deployment_branch_policy.protected_branches)}' 2>/dev/null || printf '%s\n' "STOP_ENVIRONMENT_READ_FAILED"
gh api repos/mshall/kiorly-clinic/environments/demo-direct-site/deployment-branch-policies --jq '{count: .total_count, policies: [.branch_policies[]? | {name, type}]}' 2>/dev/null || printf '%s\n' "STOP_ENVIRONMENT_READ_FAILED"
```

Expected readback JSON: first object has `"preventSelfReview": true`, `"reviewerCount"` equal to configured reviewer count (1 when single designated human reviewer), `"customBranchPolicies": true`, and **`"protectedBranches": false`** (the filter reads `.protected_branches` directly — `// true` is deliberately NOT used because jq `//` treats `false` as empty and turns `false` into `true`; verified locally with `jq-1.7.1` and pinned by T20). Second object is `{"count":1,"policies":[{"name":"main","type":"branch"}]}` (1 custom deployment branch policy, exact name `main`, type `branch`; a `tag` policy named `main` is a STOP).

Exact `REVIEWER_DISTINCT_FROM_DISPATCH` check (reviewer finding 4): compares configured Environment `User` reviewer logins against the local `gh` actor login (or a founder-supplied intended dispatch login in `DISPATCH_LOGIN` if dispatch will use a different account/token — set locally, never echoed). Requires a non-empty reviewer list, **zero non-`User` reviewers** (a `Team` could contain the dispatch account) and **every** listed reviewer login to differ (case-insensitively) from the dispatch login, since `prevent_self_review: true` would block a reviewer whose login equals the run creator. Prints **only** `REVIEWER_DISTINCT_FROM_DISPATCH true` or `REVIEWER_DISTINCT_FROM_DISPATCH false` — never a login or token:

```bash
DISP_LOGIN="$(gh api user --jq '.login' 2>/dev/null)" || DISP_LOGIN=""
REV_LOGINS_JSON="$(gh api repos/mshall/kiorly-clinic/environments/demo-direct-site --jq '[.protection_rules[]? | select(.type=="required_reviewers") | .reviewers[]? | {type: .type, login: .reviewer.login}]' 2>/dev/null)" || REV_LOGINS_JSON="[]"
DISP_LOGIN="$DISP_LOGIN" REV_LOGINS_JSON="$REV_LOGINS_JSON" node -e 'let ok=false;try{const a=JSON.parse(process.env.REV_LOGINS_JSON||"[]");const d=(process.env.DISP_LOGIN||"").toLowerCase();ok=Array.isArray(a)&&a.length>=1&&!!d&&a.every(x=>x.type==="User"&&typeof x.login==="string"&&x.login.toLowerCase()!==d);}catch{ok=false;}console.log("REVIEWER_DISTINCT_FROM_DISPATCH "+(ok?"true":"false"))'
```

If the dispatch is run by founder manually with the same `gh` login as `DISP_LOGIN`, the above is exact; if dispatch later runs in GitHub Actions under `mshall` while founder's local `gh` is a different login, set `DISP_LOGIN` explicitly to the intended GitHub Actions `github.actor` login (`DISP_LOGIN='<intended dispatch login>'` typed locally without printing — or export in local shell only — and re-run the two last lines) — record locally which dispatch login was compared without printing it in shared reports (report only the boolean result). Expected result for an independent reviewer gate: `REVIEWER_DISTINCT_FROM_DISPATCH true`. If false, fix reviewer list to distinct human accounts OR explicitly record in the sitting acceptance that the reviewer gate is **not an independent control** (single-account case, section 3).

Strict ordered activation sequence (no step skipped or reordered):

1. **PR merges**: this Q-880 PR merges with fresh non-author APPROVE(s) at its exact head including `claude-independent-reviewer` (and any second distinct non-author reviewer required by coordinator for risk 4), green `ci-required` on exact head, merged by Claude Master/coordinator (author never merges). PR 1073 is already merged (`a5bbc90fade7ac0b9286862c83fa7daf2ae29b44`).
2. **GitHub Environment configured and protection verified**: founder/coordinator creates `demo-direct-site` with `PUT` body (`prevent_self_review: true`, named human reviewer(s)) and custom branch policy `main` only; the founder turns off administrator bypass in the UI, records that confirmation and gets `ADMIN_BYPASS_DISABLED true`; runs both read-only `gh api` GET blocks above (all expected booleans/counts match) and the `REVIEWER_DISTINCT_FROM_DISPATCH` block; checks token scopes per section 3; explicitly records founder/coordinator acceptance of (a) the Environment limit that an administrator can re-enable bypass or edit the rules, the unprotected `main` risk (section 3) and (b) six-operation Demo Lambda payload residual risk (section 2). **Any unmet check = STOP.**
3. **Privileged role apply in SSO-1 or ADM-2 saved-plan sitting**: coordinator/founder reviews saved `tofu plan -out` (expected: 1 role, 1 inline policy, 0 OIDC providers, 0 managed attachments, 0 changes to deploy role or LIVE resources) and applies saved plan with privileged credentials. Run the account gate block and continue only on `TEST_ACCOUNT_CONFIRMED`, `OIDC_PROVIDER_PRESENT true` and `SUB_PREFIX_MATCH true`. Then run **all three live blocks of section 4.2**: `--verify-live` both `MATCH`, counts `1`/`0`/`3600`/`0`, `ALLOW_SIM_FAIL_COUNT 0`, `DENY_SIM_FAIL_COUNT 0` and **`ALLOWLIST_MATCH true`**. **Any failure = STOP and run section 5 revocation/rollback.**
4. **Environment secret set**: founder/coordinator creates Environment secret `AWS_G5_VERIFICATION_ROLE_ARN` on `demo-direct-site` containing the new role ARN (`arn:aws:iam::<ACCOUNT>:role/kiorly-test-g5-j2-verification` — entered in GitHub UI by founder/coordinator; never printed in logs, chat, PRs or mailbox). Never modify `AWS_DEPLOY_ROLE_ARN`.
5. **Separate small workflow wiring PR** (its own reviewed PR after Environment and role exist):
   - In `.github/workflows/demo-direct-site.yml` job `direct-site-probe`: add `environment: demo-direct-site` on the job; change `role-to-assume` (line 51) to `${{ secrets.AWS_G5_VERIFICATION_ROLE_ARN }}`; add `role-duration-seconds: 1800` in `configure-aws-credentials` `with:` block; change job `if:` (line 38) to `vars.G5_J2_CLASS_D_CHOICE == 'Q'` only; keep `timeout-minutes: 20`, launch guard step (lines 45–46 before OIDC credentials — unchanged), `permissions` (`id-token: write`, `contents: read`), `concurrency: deploy-aws-demo` with `cancel-in-progress: false`, and input `phase` options `[n0]` unchanged.
   - Update `scripts/demo-direct-site-run.test.mjs` line 337 (currently asserts no `environment:` line) red-first to assert `environment: demo-direct-site`, `secrets.AWS_G5_VERIFICATION_ROLE_ARN`, `role-duration-seconds: 1800`, `timeout-minutes: 20`, no `AWS_DEPLOY_ROLE_ARN` `role-to-assume`, exact `if:` and unchanged guard/order — then green. Non-author review and green `ci-required` on exact head; merged by coordinator/master.
6. **Founder/coordinator sets variable and runs first controlled window in TEST**: only after steps 1–5 complete, live hashes still `MATCH` and the bypass read-back still prints `ADMIN_BYPASS_DISABLED true` and the subject read-back `SUB_PREFIX_MATCH true`, founder (or coordinator on founder's recorded decision) sets repository variable `G5_J2_CLASS_D_CHOICE` to `Q`. Coordinator schedules one TEST window and dispatches manually from `main` (`workflow_dispatch`, `phase = n0` only — never by an agent without separate explicit assignment). Window record verifies launch guard pass, OIDC assume under Environment protection (recording explicitly whether reviewer was distinct per `REVIEWER_DISTINCT_FROM_DISPATCH` or accepted non-independent single-account), precheck 0 active clients, `run` phase `n0`, `retire` and `postcheck` ending with 0 active clients, `LAUNCH_LOCKED` unchanged and LIVE untouched. At window end disable variable again (`gh variable delete G5_J2_CLASS_D_CHOICE --repo mshall/kiorly-clinic`) and reconcile IAM/tofu per **section 5 step 2** (at minimum remove the inline policy and get `REVOKE_SIM_FAIL_COUNT 0`, as section 2 requires; the next window restores it only by a reviewed saved-plan apply. Full step 2/3/4 teardown with reviewed tofu reconciliation is the alternative). The role is never left standing with its policy between windows. Evidence label `VERIFIED_TEST` may be recorded by the sitting verifier for that run only; **no G01–G20 launch criterion is marked MET by Q-880**.
