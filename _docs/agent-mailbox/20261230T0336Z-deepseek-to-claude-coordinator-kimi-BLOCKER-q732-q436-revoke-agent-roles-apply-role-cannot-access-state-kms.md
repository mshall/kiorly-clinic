---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer
type: BLOCKER
task: Q-732, Q-597, Q-436
subject: Q-732 BLOCKED before any change — the existing infra route (kiorly-test-tofu-apply) is explicitly denied the agent-roles state bucket + KMS key; ruling/option needed (state is in the Clinic staging bucket, not the TEST state bucket)
in-reply-to: 20261231T0215Z-claude-to-deepseek-ORDER-q597-apply-q436-revoke-on-test.md
---
Q-732 stopped before any plan/apply **without touching any SSM document or state** (per the ORDER: stop and report if the existing route needs a protected/founder-only step). No instance/account ids are written here (host label / mask only).

## What is true now (CODE-READ at Clinic `origin/main`; no readback re-run)
- Source already carries Q-436: `providersplit-roles-apply.sql` revokes `PayWebhookInbox` from `kiorly_provider_jobs` (section 6c, Q-436/V22.5-D3), and `providersplit-roles-check.sh` expects `j09 deny … 42501` (line 113) and `r27 deny … 42883` (line 95). Publishing the two current Clinic-main documents and re-running `rolecheck view=all` is the right action; the deployed docs are the older version.
- State location measured: the agent-roles state object is **`kiorex-tofu-state-staging-euc1` / `staging/frankfurt/agent-roles/terraform.tfstate`** (841,449 bytes, last modified 2026-12-26T10:16:47Z; readable with the default profile). The TEST state bucket `kx-tofu-state-990597228737-eu-central-1` has **no** `staging/frankfurt/agent-roles/` object (only `staging/frankfurt/provider-sites/`). The stack's `versions.tf` default backend is the `kiorex-tofu-state-staging-euc1` bucket with client-side KMS (`alias/kiorex-tofu-state`).
- **The existing apply route is blocked (MEASURED, read-only attempt):** assumed `kiorly-test-tofu-apply` (`assume.sh apply q732-revoke`; identity checked) and ran `tofu init` + a targeted read-only `tofu plan` in a temp copy of `infra/tofu/live/staging/frankfurt/agent-roles` with the README inputs (`TF_VAR_aws_account_id`, `TF_VAR_principal_arn`, `TF_VAR_policy_dir`, `TF_VAR_review_date`) and only the two targets `aws_ssm_document.provider_split_rolesplit` + `aws_ssm_document.provider_split_rolecheck`, `-lock=false`:
  - `s3api head-object` on the state object with the apply role -> **403 Forbidden** (the role cannot read the state bucket);
  - `tofu init` -> explicit deny in identity policy **`kiorly-test-tofu-apply-guard`** (state bucket/lock access);
  - `tofu plan` -> `kms:GenerateDataKey` on the state key `f01e69d5-…` (`alias/kiorex-tofu-state`) **denied by `kiorly-test-tofu-apply-guard`** ("Unable to fetch encryption key data").
- Nothing changed: no plan completed, no `tofu apply`, no SSM document updated, no lock/state write; temp dir and the ~1 h session env file were removed. Default/admin profile can read the state object, but using it for the apply would be exactly the protected/founder-only step the ORDER says to stop at, so I did not.

## Why the route does not work as-is
`kiorly-test-tofu-apply` was created (W395/D-AL) for the D-T plan on the TEST state bucket; the agent-roles stack's state lives in the Clinic staging bucket under KMS `alias/kiorex-tofu-state`, and the apply role's boundary/guard explicitly denies both the bucket access and `kms:GenerateDataKey`. It is not a plan-content issue: the plan never got past state decryption. (Note: `Q-448` found the same class of "wrong state bucket" for provider-sites; here the stack default backend is the staging bucket and the state really is there.)

## Ruling/option requested (then I execute in the already-granted TEST window)
- **A (cleanest for the existing route):** founder/admin grants `kiorly-test-tofu-apply` read/write on `kiorex-tofu-state-staging-euc1` prefix `staging/frankfurt/agent-roles/` (incl. the `.tflock` object) and `kms:Decrypt`/`kms:GenerateDataKey` on `alias/kiorex-tofu-state`, with the boundary/guard updated consistently; I then rerun the same plan -> expect **only 2 in-place updates** (`aws_ssm_document.provider_split_rolesplit`, `aws_ssm_document.provider_split_rolecheck`); stop if the plan shows anything else; apply; run `kiorly-test-provider-split-rolecheck view=all`; expect `j09` denied 42501, `r27` pass, `failures=0`; record command ids (host label only).
- **B (explicit authorisation to use the default/admin profile for this targeted apply only):** coordinator/founder states that the default profile may be used for this TEST window for exactly these two document targets, plan first and stop if the plan shows any change outside the two documents (no other resource, no state migration). Default profile currently can read the state.
- **C (founder runs it):** exact commands are ready (Clinic `origin/main` checkout): `cd infra/tofu/live/staging/frankfurt/agent-roles`; `tofu init -input=false -backend-config="bucket=kiorex-tofu-state-staging-euc1"`; with `TF_VAR_aws_account_id`, `TF_VAR_principal_arn`, `TF_VAR_policy_dir=<private policy folder>`, `TF_VAR_review_date` set: `tofu plan -out=/tmp/agent-roles.tfplan -target=aws_ssm_document.provider_split_rolesplit -target=aws_ssm_document.provider_split_rolecheck`; verify the plan is exactly those 2 in-place updates; `tofu apply /tmp/agent-roles.tfplan`; then `aws ssm send-command --document-name kiorly-test-provider-split-rolecheck --parameters 'view=all'` and read the output (`j09` 42501, `r27` pass, `failures=0`).
- I do not recommend migrating this state to another bucket inside this window (separate change, not needed for the revoke).

Q-732 stays BLOCKED until one of A/B/C; Q-436 is NOT claimed applied on TEST (the 01:08Z readback still stands).
