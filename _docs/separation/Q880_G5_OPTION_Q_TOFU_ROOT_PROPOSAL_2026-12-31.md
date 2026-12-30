# Q-880 G5 Option Q verification principal — proposed tofu root and state backend (31 Dec 2026)

Owner: deepseek (master REQUEST `20261230T2049Z`; builds on merged PR 1075 `9cce701bad2b251a647fa3f73fe8bb68a8263fb3`). **Status: PLAN, docs only.** No tofu plan or apply, no AWS call, no IAM or GitHub Environment change, no secret, no account id written. **Ruling `20261230T2111Z` recorded (coordinator, within delegated engineering authority): Option A was adopted; PR 1085 merged `0daad28d` (head `d71ffc4c`, approve `claude-review-worker-1085a`).** The config-only PR adds the root described in section 3 (4 files incl. the pinned `.terraform.lock.hcl`; no tofu plan/apply, no AWS call, no IAM or GitHub Environment change by an agent). The sitting remains founder/coordinator only.

Evidence labels: **CODE-READ** = read from `origin/main` at `1d4a9ce44` (file:line below); **MEASURED** = a recorded earlier run by its owner (cited, not re-run here); **UNVERIFIED** = needs the sitting/live read.

Sources: PR 1075 design `_docs/separation/G5_OPTION_Q_VERIFICATION_PRINCIPAL_DESIGN_2026-12-31.md` (merged `9cce701bad`; immutable-subject head `9671abdf`); `infra/tofu/modules/aws/ci-oidc/{main,variables}.tf`; the six live staging roots plus `bootstrap/`; `.github/workflows/infra-plan.yml`; `_docs/agent-knowledge/w395.md`; `_docs/agent-knowledge/w550.md`; `_docs/architecture-hardening/AH-D3_ARTIFACT_REGISTRY_DECISION_2026-12-24.md`.

## 0. Decision requested and recommendation

PR 1075 §6 leaves this open prerequisite (`CODE-READ`, design line 516): **`SSO-1` and `ADM-2` are sitting names, not tofu roots; `infra/tofu` has no root designated for the `ci-oidc` module entry, and whether any state has been applied for the TEST account is `UNVERIFIED`; activation step 3 is blocked until the coordinator names the root and its state in a reviewed change.**

**Recommended — Option A: a new dedicated root `infra/tofu/live/staging/frankfurt/g5-verification`.**

| Item | Proposal (CODE-READ from the sibling TEST roots; nothing created here) |
|---|---|
| Root | `infra/tofu/live/staging/frankfurt/g5-verification` (new directory, 4 small files incl. the pinned `.terraform.lock.hcl`, neutral name) |
| State backend | Committed S3 backend: bucket `kiorex-tofu-state-staging-euc1`, **key `staging/frankfurt/g5-verification/terraform.tfstate`**, region `eu-central-1`, `encrypt = true`, `use_lockfile = true`; client-side KMS `alias/kiorex-tofu-state` with `state.enforced = true` and `plan.enforced = true` (same committed shape as `agent-roles/versions.tf:11-37`) |
| Entry | `module "g5_option_q_verification_principal"` (design §6 template verbatim, `source = "../../../../modules/aws/ci-oidc"`) plus root-level `data "aws_caller_identity" "current" {}` (design §6 note) |
| Expected saved plan | **`Plan: 2 to add, 0 to change, 0 to destroy.`** — 1 role `kiorly-test-g5-j2-verification`, 1 inline policy `inline`; 0 OIDC providers (`create_oidc_provider = false`), 0 managed attachments (`managed_policy_arns = []`) |
| Why this one | The plan is exactly the design's expected creation and nothing else; no coupling to the shared `agent-roles` state or its known drift/destroy trap; no founder-private policy folder needed; teardown leaves an empty root state; CI static validation auto-discovers any root with `main.tf` (`infra-plan.yml:43`); single-purpose roots are already an accepted shape under `live/staging/frankfurt/` (`media-purge`, `private-artifacts`, `agent-access`) |

**Alternative — Option B: add one new file `g5-option-q.tf` to the existing applied `infra/tofu/live/staging/frankfurt/agent-roles` root** (state key `staging/frankfurt/agent-roles/terraform.tfstate`, same bucket/KMS/guard). No new root or state key, but the G5 role then lives in the shared agent-roles state, the full plan covers that whole root and needs its founder-private inputs, and the root has a documented destroy trap (section 4). Acceptable only if the sitting full plan shows exactly the same two adds and **zero** changes/destroys.

**Ruled: Option A** (`20261230T2111Z`; PR 1085 merged `0daad28d`). The config change lands as a separate small reviewed PR to the new root (section 3); nothing on the root is edited by this docs PR. The coordinator's ruling above is the designation.

## 1. What has to be created (CODE-READ)

- Shared module: `infra/tofu/modules/aws/ci-oidc`; from any root under `infra/tofu/live/staging/frankfurt/<root>` the source is `../../../../modules/aws/ci-oidc` (same as `private-artifacts/main.tf:210`).
- `create_oidc_provider = false` makes the module use the existing account provider ARN (`main.tf:4`, no provider resource created at `main.tf:9-13`); role name is the map key (`aws_iam_role.this` `name = each.key`, `main.tf:46-48`); inline policy name is fixed `"inline"` (`main.tf:69-71`); `max_session_duration` comes from the role object (`main.tf:51`); `managed_policy_arns = []` gives no attachments (`main.tf:63-67`); the role object fields are `description`, `subjects`, `managed_policy_arns` (optional), `inline_policy_json` (optional), `max_session_duration` (optional, default 3600), `job_workflow_refs` (optional) (`variables.tf:7-17`).
- Trust emitted by the module: `StringEquals aud = sts.amazonaws.com`, `StringEquals sub = <subjects>`, and (when `job_workflow_refs` is non-empty) `StringLike job_workflow_ref = <values>` (`main.tf:16-44`).
- Payload from PR 1075 §6 (design lines 518-560): role `kiorly-test-g5-j2-verification`; `subjects = ["repo:mshall@2468189/kiorly-clinic@1228186725:environment:demo-direct-site"]` (the immutable PR 1075 subject, design lines 27/140/152-156 — the name-based literal is deny-only and must not be used); `job_workflow_refs = ["mshall/kiorly-clinic/.github/workflows/demo-direct-site.yml@refs/heads/main"]`; `max_session_duration = 3600`; `managed_policy_arns = []`; inline policy = two statements (`lambda:InvokeFunction` + `lambda:GetFunctionConfiguration` on `arn:aws:lambda:eu-central-1:${account}:function:kiorly-clinics-management-demo-DbSeedFn*`; `cloudformation:DescribeStacks` on `arn:aws:cloudformation:eu-central-1:${account}:stack/kiorly-clinics-management-demo/*`); tags `KiorlyScope = "TEST"`, `Task = "Q-880"`.
- **Root scope must declare `data "aws_caller_identity" "current" {}`** because the inline policy interpolates `data.aws_caller_identity.current.account_id` in the root module (design lines 565-567; the module's own data source is not visible to the root). None of the six live roots declares it today (CODE-READ grep).
- Expected plan recorded by PR 1075 step 3 (design line 630): **1 role, 1 inline policy, 0 OIDC providers, 0 managed attachments, 0 changes to the deploy role or LIVE resources.**

## 2. Candidate roots — file evidence and fit

| Root | State backend (CODE-READ) | TEST account guard | `ci-oidc` / applied-state evidence | Fit for the G5 role |
|---|---|---|---|---|
| `agent-roles` | **Committed** S3 backend (`versions.tf:11-17`): bucket `kiorex-tofu-state-staging-euc1`, key `staging/frankfurt/agent-roles/terraform.tfstate`, `encrypt = true`, `use_lockfile = true`; committed KMS `alias/kiorex-tofu-state` with state+plan `enforced = true` (`versions.tf:19-37`) | `allowed_account_ids = [var.aws_account_id]` (`main.tf:19-21`); 12-digit validation (`variables.tf:1-8`) | No `ci-oidc`. **Applied**: README lists live roles T-01..T-12 (`README.md:5-12`); W395 MEASURED apply "16 add, 0 change, 0 destroy; state in the TEST state bucket with native lock" (`_docs/agent-knowledge/w395.md:5`), later roles applied through the same stage | **Good alternative (Option B)**: the TEST scoped-roles house; but shared state + full-root plan + private `policy_dir`/`principal_arn` inputs + destroy trap (section 4) |
| `private-artifacts` | **Partial** backend, bucket/key/region passed at init (`versions.tf:11-17`); state/plan encryption from `TF_ENCRYPTION` env (not committed) | `allowed_account_ids` (`main.tf:7`); TEST-only account validation in `variables.tf`/`terraform.tfvars` (value not repeated here) | **Only live root already using `ci-oidc`** (`main.tf:209-231`, `create_oidc_provider = false`, roles `kx-erx-core-read`/`kx-erx-core-publish`). **Not applied** as of 24 Dec (`AH-D3_ARTIFACT_REGISTRY_DECISION_2026-12-24.md:33`: "designed — not applied (founder action)"; README:4 "Plan and validate only") | **Not recommended**: an unapplied stack would plan its whole artifact store (bucket, KMS key, two roles) together with the G5 role; artifact-store semantics are unrelated |
| `agent-access` | Partial backend, `TF_ENCRYPTION` env | `allowed_account_ids` (`main.tf:8`) | No `ci-oidc`; header says "NOT applied" (`main.tf:2`); uses `modules/aws/agent-access` | Not recommended: empty state would plan the whole agent-access stack |
| `kiorly-clinic` | Committed S3 backend + KMS encryption (`backend.tf:11-38`), key `staging/frankfurt/kiorly-clinic/terraform.tfstate` | `allowed_account_ids` (`main.tf:11-13`) | No `ci-oidc`; product stack whose state describes health-data infrastructure (`backend.tf:19`) | Not recommended: wrong blast radius and state sensitivity |
| `provider-sites` | Partial backend, `TF_ENCRYPTION` env (`versions.tf:11-17`) | `allowed_account_ids` (`main.tf:4-6`) | No `ci-oidc`; its state is the subject of the open Q-879 KMS migration plan (PR 1080, not merged) | Not recommended: wrong home; state migration in flight |
| `media-purge` | Partial backend, `TF_ENCRYPTION` env (`versions.tf:11-17`) | `allowed_account_ids` (`main.tf:4-6`) | No `ci-oidc`; a single-purpose TEST root ("dedicated purge worker role, queue and job table for withdrawn media", `main.tf:1`), `enable_worker = false` (`terraform.tfvars:2`), plan/validate only (`main.tf:2`); applied state not established | Not recommended: purge-worker stack, wrong semantics and unapplied state; but it is a precedent that single-purpose roots under `live/staging/frankfurt/` are an accepted shape |
| `bootstrap` | One-time root, local state per README §1 | n/a | **Creates** the GitHub OIDC provider and the `tofu-plan`/`tofu-apply-*` roles (`main.tf:264-267`, `create_oidc_provider = var.create_oidc_provider`) | Not recommended: one-time bootstrap, local state; must not be reused for a single verification role |

## 3. Recommended root (Option A) — exact proposal

New root `infra/tofu/live/staging/frankfurt/g5-verification` with four small files: `versions.tf`, `variables.tf`, `main.tf` and `.terraform.lock.hcl` (the pinned provider lock, copied from the sibling roots: `hashicorp/aws 6.75.0`, `~> 6.0`). The config PR adds them after the ruling; this docs PR adds none.

**`versions.tf`** — the committed backend + KMS shape of `agent-roles/versions.tf:11-37`, only the state key differs:

```hcl
terraform {
  required_version = ">= 1.10.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  backend "s3" {
    bucket       = "kiorex-tofu-state-staging-euc1"
    key          = "staging/frankfurt/g5-verification/terraform.tfstate"
    region       = "eu-central-1"
    encrypt      = true
    use_lockfile = true
  }

  encryption {
    key_provider "aws_kms" "state" {
      kms_key_id = "alias/kx-tofu-state" # neutral alias on the existing state key (additive; created before the sitting)
      region     = "eu-central-1"
      key_spec   = "AES_256"
    }
    method "aes_gcm" "default" {
      keys = key_provider.aws_kms.state
    }
    state {
      method   = method.aes_gcm.default
      enforced = true
    }
    plan {
      method   = method.aes_gcm.default
      enforced = true
    }
  }
}
```

**`variables.tf`** — the same TEST-guard variable as `agent-access/variables.tf:1-8` (account id passed at plan time, never in the repo):

```hcl
variable "aws_account_id" {
  description = "AWS account id of the TEST account (provider allowed_account_ids guard). Not stored in the repo: pass TF_VAR_aws_account_id."
  type        = string
  validation {
    condition     = can(regex("^[0-9]{12}$", var.aws_account_id))
    error_message = "aws_account_id must be a 12-digit AWS account id."
  }
}
```

**`main.tf`** — provider with the TEST guard, the root-scope data source, and the module block from PR 1075 §6 verbatim:

```hcl
provider "aws" {
  region              = "eu-central-1"
  allowed_account_ids = [var.aws_account_id]

  default_tags {
    tags = {
      Project   = "kiorly-g5-verification"
      Env       = "test"
      Owner     = "platform-team"
      ManagedBy = "opentofu"
    }
  }
}

data "aws_caller_identity" "current" {}

module "g5_option_q_verification_principal" {
  source               = "../../../../modules/aws/ci-oidc"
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

**Neutral KMS alias (founder pre-step, additive, USD 0):** the sibling `agent-roles` state was applied with the committed `alias/kiorex-tofu-state` encryption block (MEASURED W395, `_docs/agent-knowledge/w395.md:5`), so that key exists in TEST; before the sitting the founder creates the neutral alias on it (`aws kms create-alias --alias-name alias/kx-tofu-state --target-key-id <id behind alias/kiorex-tofu-state>` — additive, no rename, the legacy alias is untouched, `delete-alias` reversible). The same neutral alias is assumed by the Q-879 plan rev 7; if it already exists, reuse it. The config references only `alias/kx-tofu-state`; the existing bucket name in `versions.tf:11-17` is an existing resource identifier (not a new name). If the coordinator's naming gate objects to that bucket literal, the config PR switches to the partial-backend init form (bucket/key/region passed at init, like `private-artifacts`/`provider-sites`) with the same state key.

**State backend and sitting run (text only; founder/coordinator, never run by the author):**

- The state key `staging/frankfurt/g5-verification/terraform.tfstate` does not exist yet; the first apply creates it. There is **no prior applied state to reconcile** for this root. No new bucket, no new KMS key, no DynamoDB table, no new policy: USD 0 new fixed cost (ESTIMATE; the role and inline policy are free).
- Init with the committed backend (`tofu init` in the root; the bucket is the one the two committed sibling TEST roots use). `TF_VAR_aws_account_id` is set in the founder shell (never committed); `TF_ENCRYPTION` must not be set for this root because the committed block is the only encryption source (`agent-roles/versions.tf:19-37` pattern). The account gate and saved-plan review of PR 1075 step 3 apply unchanged: `TEST_ACCOUNT_CONFIRMED`, `OIDC_PROVIDER_PRESENT true`, `SUB_PREFIX_MATCH true`.
- Plan and apply are saved-plan only: `tofu plan -out <file>`, review `tofu show -no-color <file>`, then apply exactly that saved plan. Expected **`Plan: 2 to add, 0 to change, 0 to destroy.`**: `module.g5_option_q_verification_principal.aws_iam_role.this["kiorly-test-g5-j2-verification"]` and `...aws_iam_role_policy.inline["kiorly-test-g5-j2-verification"]`. No `-target` is needed because the root contains nothing else. Any other resource, any change or any destroy → **STOP**, do not apply.
- The new root's `main.tf` is auto-discovered by CI static validation (`infra-plan.yml:43` loops `find live bootstrap -name main.tf` and runs `tofu init -backend=false && tofu validate`, plus `tofu fmt -check -recursive`). CI does not plan this root (the plan job targets `kiorly-clinic` and previews `agent-access`, `infra-plan.yml:68`, `:101`); the plan is the sitting's.
- The role ARN for the Environment secret (PR 1075 step 4) is the documented name `arn:aws:iam::<ACCOUNT>:role/kiorly-test-g5-j2-verification`; no output is needed.

## 4. Alternative root (Option B) — existing `agent-roles` root

If the coordinator prefers no new root and no new state key, add **one new file** `infra/tofu/live/staging/frankfurt/agent-roles/g5-option-q.tf` containing `data "aws_caller_identity" "current" {}` and the same `module "g5_option_q_verification_principal"` block (source `../../../../modules/aws/ci-oidc`, identical arguments). Existing files are not edited; the role name does not collide with the existing `agent-roles` role names (CODE-READ `main.tf:40-104`).

| Aspect | Option B facts |
|---|---|
| State backend | Existing committed backend (`versions.tf:11-17`): bucket `kiorex-tofu-state-staging-euc1`, **key `staging/frankfurt/agent-roles/terraform.tfstate`**, native lock; committed KMS state+plan `enforced = true` (`versions.tf:19-37`) |
| Existing root inputs | `TF_VAR_aws_account_id` and `TF_VAR_principal_arn`, `-var policy_dir=<private folder>`, `-var review_date=<YYYY-MM-DD>` (`variables.tf:1-30`; `main.tf:110-117` reads the founder-private policy documents) — the G5 module itself reads no private file, but planning the root does |
| Applied evidence | MEASURED W395 apply ("16 add, 0 change, 0 destroy; state in the TEST state bucket with native lock", `_docs/agent-knowledge/w395.md:5`); the TEST roles T-01..T-12 are listed in `README.md:5-12` (several since removed) |
| Plan at the sitting | Full-root plan (not just the module); must read **exactly 2 adds, 0 changes, 0 destroys**, and the two adds must be the G5 role + inline policy. Provider `default_tags` (`main.tf:19-24`) also tag the new resources with `ExpiresReview = var.review_date` |
| Known trap | "A full agent-roles plan shows other agents' applied but unmerged documents as destroys: use `-target` for your own resources and never apply a plan with destroys" (`_docs/agent-knowledge/w550.md:8`). If the full plan shows any destroy, STOP and reconcile — do not apply it and do not fall back to `-target` without a new coordinator ruling |
| Rollback blast radius | Removing the module block plans 2 destroys (module addresses only); **never `tofu destroy` the whole `agent-roles` root**, which would delete every live T-01..T-12 role/document (`w395.md:10` records stage `tofu destroy` as the stage-wide deletion) |

## 5. Rollback

**Before apply:** close/abandon the config PR; no state exists for Option A; Option B is unchanged because nothing was applied.

**After apply — containment first, then state reconciliation (same order as PR 1075 §5):**

1. Emergency containment by the founder/coordinator follows PR 1075 §5 exactly (delete the inline policy, disable the trust with the Deny document and read it back `MATCH`, confirm 0 instance profiles / 0 managed attachments, delete the role). Those CLI changes intentionally drift tofu state; record booleans/hashes only.
2. **Reviewed revert PR** removes the `g5_option_q_verification_principal` module block (and, for Option A, leaves a root with no resources; for Option B removes `g5-option-q.tf`). A privileged, reviewed saved-plan sitting then reconciles:
   - Option A — **both acceptable outcomes stated:** if the role and its inline policy still exist in state, expected **`Plan: 0 to add, 0 to change, 2 to destroy.`** (the two module addresses only; any other resource or change → STOP); if PR 1075 §5 containment already deleted the inline policy and the role by CLI and the state was refreshed, the revert plan shows **no resource change** (`0 add, 0 change, 0 destroy`). Both are correct; apply only a saved plan whose only changes are those two module addresses (or none).
   - Option B: expected the same two module-address destroys and **0 other changes/destroys**; any additional destroy/change → STOP and reconcile before applying. If the role was already CLI-deleted, refresh first and follow PR 1075 §5's drift reconciliation text (tofu refresh drops the already-deleted role; the revert PR then plans no change for it).
3. Never delete the state bucket, the KMS key or the `agent-roles` stack as part of this rollback. Option A's empty state object may stay in the bucket; removing the now-empty root directory is an optional later docs cleanup PR.
4. The role is **pre-edge-apply only** in the sense of PR 1075; nothing here restores or reorders the PR 1075 rollback rules for the Environment, secret, workflow or LIVE.

## 6. What stays UNVERIFIED

| Item | Label | How it is settled |
|---|---|---|
| `kiorex-tofu-state-staging-euc1` is the TEST account's state bucket and the sitting principal can read/write it and take the native lock | CODE-READ from sibling TEST roots (`agent-roles/versions.tf:12`, `kiorly-clinic/backend.tf:12`), no AWS read here | sitting `tofu init`/plan; STOP on access/identity/lock error |
| The existing key behind `alias/kiorex-tofu-state` exists in TEST and the neutral alias `alias/kx-tofu-state` points to it; the sitting principal can `GenerateDataKey`/`Decrypt` with it | key existence CODE-READ (`agent-roles/versions.tf:20-37`; agent-roles state applied per `w395.md:5`); neutral alias creation is a founder pre-step; **UNVERIFIED live** | founder creates the neutral alias on the existing key before the sitting (additive, USD 0; shared with the Q-879 plan); sitting plan/apply; AccessDenied or alias-not-found = STOP |
| The new root validates (`tofu fmt`/`validate`) and CI static passes | local offline `tofu fmt -check` and `tofu init -backend=false && tofu validate` **passed** on the config PR (v1.13.9; no backend init, no AWS, no plan/apply); CI static runs on the PR (`infra-plan.yml:43`) | CI `static` on the config PR |
| The sitting plan is exactly 2 adds / 0 change / 0 destroy | UNVERIFIED live — no plan run | saved plan review at step 3; any other delta = STOP |
| `data "aws_caller_identity" "current"` at root scope resolves the account id used in both inline-policy ARNs | CODE-READ design note (design lines 565-567) | sitting plan; ARNs shown/hashed in the saved plan review, no account id printed in public records |
| Option B full-root plan has no drift/destroys from other agents' applied resources | UNVERIFIED — recorded trap `w550.md:8`; agent-roles applied state not re-read | sitting full plan: any destroy = STOP |
| **State isolation:** a separate state key limits plan/destroy blast radius, **not IAM access** — the bootstrap plan role can read every state object and the staging apply role is administrator; this is the same for Options A and B; access of other TEST roles to the new key is **UNVERIFIED** | UNVERIFIED | recorded here; no IAM change in this work |
| Neutral alias `alias/kx-tofu-state` exists on the existing key | founder pre-step (additive, USD 0) | sitting `tofu init`/plan; alias-not-found = STOP |
| `private-artifacts` applied state | UNVERIFIED; `AH-D3...:33` says not applied (founder action pending) | not needed unless the coordinator considers that root; a fresh read would be required first |
| Account identity at plan/apply (`TEST_ACCOUNT_CONFIRMED`), OIDC provider present, immutable `sub` prefix (`SUB_PREFIX_MATCH`), trust/policy readback, live authz probe | UNVERIFIED live — PR 1075 steps 2-4, unchanged by this proposal | PR 1075 §4.2 live blocks and §6 steps 2-4 at the sitting |
| Role/trust/ARN form returned by IAM matches the PR 1075 probe expectation; `ci-oidc` has no module tests in the repo | CODE-READ / UNVERIFIED live | PR 1075 `--verify-live` blocks; a different trust form gives MISMATCH → STOP |
| GitHub Environment, `AWS_G5_VERIFICATION_ROLE_ARN` secret and workflow wiring | UNVERIFIED — separate PR 1075 steps 2, 4, 5; not changed here | founder/coordinator; separate reviewed wiring PR |
| Cost | ESTIMATE only: no new fixed cost (role + inline policy free, existing bucket/KMS, tiny state); no billing read | n/a |

## 7. Coordinator decision and next steps

1. **Ruled `20261230T2111Z`: Option A** — new root `infra/tofu/live/staging/frankfurt/g5-verification`; state key `staging/frankfurt/g5-verification/terraform.tfstate`; PR 1085 merged `0daad28d`. The four non-blocking review notes were applied here (line pointers, both rollback outcomes, lock file, state-isolation wording).
2. **Done in the config-only PR:** deepseek adds Option A's four files (`versions.tf`, `variables.tf`, `main.tf`, `.terraform.lock.hcl`), additive, no edit to existing root files, no `[skip ci]` token, for non-author review at risk 4 (PR 1075 level). Local offline `tofu fmt -check` + `tofu validate` pass; no agent runs tofu plan/apply; no IAM or GitHub Environment change by an agent.
3. After that PR merges, PR 1075 activation step 3 proceeds as written: founder/coordinator privileged saved-plan sitting, expected 1 role + 1 inline policy, then steps 4-6 unchanged (Environment secret, separate workflow wiring PR, first controlled TEST window).
4. **Nothing here designates the environment, marks a criterion MET, or changes any IAM/GitHub/Environment/LIVE state.** All evidence labels stand as written; the coordinator's ruling is the designation.

---

**Review note (rev 2, with the config PR):** root files added under `infra/tofu/live/staging/frankfurt/g5-verification/`; this proposal doc updated for the ruling, the fixed line pointers, both rollback outcomes, the lock file and the state-isolation wording. No tofu plan/apply, no AWS call, no IAM/GitHub Environment change, no secret, no account id, no LIVE. Reviewer: please check the root files against the approved Option A, the neutral alias pre-step, and the UNVERIFIED list.
