# Q-879: Q-616 Option A migration plan — KMS client-side state and plan encryption for the provider-sites stack (31 Dec 2026)

Owner: deepseek (queue row Q-879, risk 4; dep Q-616; builds on `20261230T0326Z`, Q-736 / PR 1025, Q-792 / PR 1039). **Status: PLAN, docs only.** Nothing here was run against AWS: no AWS call, no state read, no key created or read, no plan or apply, no secret, no founder credential. Placeholders in `<...>` are filled locally by the founder; **no key id, key ARN, account id, state content or secret is written in this file**.

Evidence labels: **MEASURED** = read-only command output recorded in Q-448/Q-616 or a local test run; **CODE-READ** = read from the repo at the stated path; **LAB-VERIFIED** = synthetic offline OpenTofu 1.13.9 experiments (local backend, `terraform_data`, `pbkdf2` key provider, synthetic passphrase — no AWS) verifying syntax and output shape; **SHIM-TESTED** = the migration script of section 5 run offline with synthetic `aws`/`tofu` shims (no AWS, no real state); **UNVERIFIED** = needs the TEST AWS account, the founder profile or a saved plan.

Sources: founder FINAL PRE-FREEZE ORDER `20261231T2359Z` decision 1 (Q-616 Option A; reuse an existing suitable key first; cap USD 1.10/month ESTIMATE); my REQUEST `20261231T2359Z...-q616-kms-state-plan-host-refresh-designated-test-adm2-prereqs.md` item 1; `Q616_PROVIDER_SITES_STATE_PROTECTION_DECISION_2026-12-30.md`; `Q448_PROVIDER_SITE_INFRA_VALIDATION_2026-12-29.md`; `FOUNDER_APPLY_COMMANDS.md`; `PROVIDER_EDGE_PLAN_CHECK_2026-12-30.md`; `scripts/separation/provider-edge-plan-check.mjs` (PR 1025); `scripts/separation/s10-plan-check.mjs` + allowlist (PR 1039, merged `1b3fbb018d`); `scripts/separation/provider-edge-apply.sh`; stack `infra/tofu/live/staging/frankfurt/provider-sites/{versions.tf,variables.tf,terraform.tfvars,outputs.tf}`; `infra/tofu/modules/aws/provider-site-edge/variables.tf`; `infra/tofu/bootstrap/main.tf`; `infra/tofu/live/staging/frankfurt/kiorly-clinic/backend.tf` and `agent-roles/versions.tf` (pattern); `Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md`; `Q789_PERMISSION_SET_DECISION_CARD_2026-12-31.md`; review of PR 1080 at `db0e52fe` (`claude-review-worker-1080`, CHANGES_REQUESTED, 2 blocking + 6 non-blocking — all addressed in this revision).

## 0. The decision and the short version

Founder decision 1 (FINAL PRE-FREEZE): **KMS-backed client-side OpenTofu state AND plan encryption for the provider-sites stack BEFORE the 11-add edge apply.** Reuse an existing suitable KMS key first; a new key only if genuinely required, approved at about USD 1 per month plus minimal request cost, **total resource-specific cap USD 1.10 per month (ESTIMATE)**.

| Step | What | Who | Result |
|---|---|---|---|
| 0 | Preflight: TEST account identity; **live TEST state-bucket controls read-only** (bucket policy presence/statements/principal-restricting Deny, default SSE algorithm, public-access-block flags, versioning, lifecycle); plaintext state; the key behind the neutral alias + rotation + key-policy shape; `s3:ListBucket` + `s3:ListBucketVersions` (all inside the reviewed script) | founder (TEST profile) | booleans/counts only (`bucket_policy`, `bucket_sse`, `bucket_pab_all_blocked`, `list_bucket`, `list_versions`, …); STOP or new-key decision |
| 1 | Baseline plan under the PR A config (verification-only plan with a placeholder; checkers PASS; 11 add / 0 change / 0 destroy) | founder | saved **hashes** and counts only; never applied |
| 2 | Protected backup of the plaintext state (inside the script: exact version download, sha256 check, S3 backup object, length check; **requires an ok `baseline.json` pinned to the same state version**) | founder | `BACKUP_OK`, backup key/stamp/sha256; pre-edge state holds no signing key |
| 3 | PR A / commit 1: add the committed `encryption {}` block with the temporary **migration fallback** and `method "unencrypted" "migrate"`; `state.enforced` absent (false); `plan.enforced = true`; add the reviewed gated script `scripts/separation/q879-kms-state-migration.sh` | deepseek (code PR), non-author review | reviewed and merged before the sitting |
| 4 | Sitting: `bash scripts/separation/q879-kms-state-migration.sh migrate` (internally `tofu apply -refresh-only -auto-approve -input=false -no-color`) | founder, inside SSO-1 or ADM-2, coordinator window | state rewritten as an **encrypted envelope**; `Apply complete! Resources: 0 added, 0 changed, 0 destroyed.`; no pending edge resource created; backup + private dir kept for rollback |
| 5 | PR B / commit 2: remove `method "unencrypted" "migrate"` and the `fallback` block; set `state.enforced = true`; update the comment, `FOUNDER_APPLY_COMMANDS.md` F9 and `provider-edge-apply.sh` F9 text; update the Q-616 record | deepseek, non-author review; merged after step 4 verified | `versions.tf` ends identical in shape to the Clinic/agent-roles blocks; no fallback remains on `main` |
| 6 | Post-migration verification: `bash scripts/separation/q879-kms-state-migration.sh verify` (refresh-only plan + full verification plan + both checkers + pre/post delta) | founder (sitting), reviewer reads the recorded hashes/counts | zero unintended infrastructure changes; full verification plan still 11 add / 0 change / 0 destroy; pre-vs-post delta 0/0/0 |
| 7 | Cleanup (`cleanup --confirm-delete-plaintext`), a **separate final block** after `verify` and after the rollback window is consciously closed, **before the edge apply** | founder | **every version of every backup key under `backups/provider-sites/pre-kms-`** + all older plaintext state versions deleted by version id (never the current/latest version); the script re-lists both prefixes and requires `remaining_backup_versions=0` **and** `remaining_state_versions=1` before it removes the private dir |

**Key chosen (first choice):** the existing key behind the legacy alias **`alias/kiorex-tofu-state`** in `eu-central-1` — the alias the Clinic backend (`infra/tofu/live/staging/frankfurt/kiorly-clinic/backend.tf`, prod stacks) and `agent-roles/versions.tf` reference, and the bootstrap default (`infra/tofu/bootstrap/variables.tf` `state_kms_alias` for its staging/prod buckets). **Whether that alias/key exists in the TEST account is UNVERIFIED** (the provider-sites state bucket is the TEST-account bucket `kx-tofu-state-<TEST-ACCOUNT-ID>-eu-central-1`; Q-448 F1/F9). The new config does **not** reference the retired-word alias: the founder creates one **additive neutral alias `alias/kx-tofu-state`** on the chosen key before `preflight` (`aws kms create-alias`; USD 0; the legacy alias is untouched; no rename; reversible with `delete-alias`). The script's `preflight` then proves the key behind the neutral alias: if it is a customer-managed symmetric key, enabled, rotation on, and its key policy delegates to the account root (or names the sitting principal), **reuse it (no new fixed cost)**; the real `baseline` plan proves the sitting principal can actually `kms:Decrypt`/`kms:GenerateDataKey` (AccessDenied = STOP). If the key behind the legacy alias is absent or unsuitable, **a new key is genuinely required**: approve about USD 1.00/month and create one key + the neutral alias `alias/kx-tofu-state`; total stays within **USD 1.10/month (ESTIMATE)** (arithmetic in section 10). Do not create any key without that approval.

**Reuse is informed, not least-privilege (CODE-READ vs UNVERIFIED stated separately):** for the **bootstrap key** the repo code (`infra/tofu/bootstrap/main.tf:31-40`) shows a default key policy (account root full access, no explicit principal restriction), and the CI `tofu-plan` role / apply roles are broad (`Q789`/`Q732`) — those holders can decrypt state encrypted with the bootstrap key **if they can read the object**. Whether the **TEST** key (the one behind the reused alias) has the same policy and whether the **TEST** state bucket policy allows more or less is **UNVERIFIED**; `preflight` records the live key-policy shape and the live bucket policy (present/statements/principal-restricting Deny), and the founder decides with those booleans. **Conservative assumption (not a CODE-READ fact):** any principal in the TEST account with `s3:GetObject` can read the state object (and the backup), and any holder of `kms:Decrypt` on the reused key can decrypt this state. Reusing the key inherits that population; a new key could be narrower (only the sitting principal) at the USD 1.00/month cost. The founder's "reuse first" decision is applied; the trade-off is recorded in section 1.1 so the choice is informed. No agent role is granted anything by this plan.

**State write method:** the only write is the script's `migrate` subcommand (`tofu apply -refresh-only -auto-approve`). **LAB-VERIFIED** on OpenTofu 1.13.9: it rewrites the state object into the encrypted envelope while creating/applying nothing (`Resources: 0 added, 0 changed, 0 destroyed.`) and leaves all pending creates pending. A plain `tofu apply` must **not** be used for the migration: with the full stack configuration it would apply the 11 pending edge resources.

**The 0/0/0 wording, stated honestly (reviewer accepted this reading in the PR 1080 review):** after the migration the stack's full saved plan is **`Plan: 11 to add, 0 to change, 0 to destroy.`** — the 11 edge resources are pending by design (Q-448 MEASURED). What the migration itself yields is **0 added, 0 changed, 0 destroyed** (`Apply complete! Resources: 0 added, 0 changed, 0 destroyed.`) and the pre-migration vs post-migration plan delta is **0 add / 0 change / 0 destroy**; the same 11 addresses/actions, checked by PR 1039's `s10-plan-check.mjs` (PASS, allowlist placeholder) and PR 1025's `provider-edge-plan-check.mjs` (PASS, exactly 11 creates). A literal full-stack saved plan showing 0 creates cannot exist before the edge apply; a 0-change **refresh-only** plan cannot be the PR 1039 checker input because that checker returns `INVALID ... plan JSON has no resource_changes array` for such a plan (**LAB-VERIFIED**). The **verification-only** saved plans below are created with a placeholder secret and must never be applied; the real edge apply keeps its own plan flow (`provider-edge-apply.sh` with the real value, section 5).

**Initial state before the migration (MEASURED in Q-448; not re-read here):** provider-sites state = `s3://kx-tofu-state-<TEST-ACCOUNT-ID>-eu-central-1/staging/frankfurt/provider-sites/terraform.tfstate`, plaintext JSON, SSE-S3 (`AES256`) only, bucket public access blocked, versioning on (Q-448 F9; **policy, lifecycle and the exact current SSE/PAB state are UNVERIFIED until `preflight` reads them live**); 5 **managed instances** in state across 3 resource blocks (wildcard ACM certificate `*.test.kiorly.com`; SNS topic; one `cert_expiry` `for_each` alarm block with three instances). The module also declares two data sources (`infra/tofu/modules/aws/provider-site-edge/main.tf:177,203`); a refresh-only apply may save them into state, so `tofu state list` can show 5 managed + 2 data addresses — data sources are **not** managed instances and are excluded from every count; the 11-add plan writes `origin_edge_secret` (ingress HMAC key, becomes `aws_cloudfrontkeyvaluestore_key.ingress_secret`) into this state. The migration runs **before** that apply, so the pre-migration plaintext state holds **no signing key**; old plaintext versions must not outlive verification where possible.

---

## 1. (a) Which existing key, and the key-policy requirement

### 1.1 Candidate keys (names only; no ids/ARNs/account ids committed)

| Candidate | Evidence | Suitable for client-side state+plan encryption? |
|---|---|---|
| Key behind the legacy alias `alias/kiorex-tofu-state` (customer-managed KMS key, `eu-central-1`), **accessed through the neutral alias `alias/kx-tofu-state`** | CODE-READ: bootstrap creates `aws_kms_key.state` (`enable_key_rotation = true`, `deletion_window_in_days = 30`; default key policy) + `aws_kms_alias.state` with `state_kms_alias` default `alias/kiorex-tofu-state` for its own staging/prod buckets (`infra/tofu/bootstrap/main.tf:31-40`, `variables.tf:35`); committed `encryption {}` blocks in `kiorly-clinic/backend.tf`, prod `kiorly-clinic`, prod `dns`, `agent-roles/versions.tf` use `alias/kiorex-tofu-state` | **First choice.** Existing key, already the OpenTofu state key for the other stacks. The founder creates `alias/kx-tofu-state` on that key before `preflight` (additive, USD 0; no rename; the legacy alias stays). Existence of that key in the TEST account is **UNVERIFIED**: TEST account is `<TEST-ACCOUNT-ID>` (`terraform.tfvars`), while the bootstrap defaults were written for the staging/prod state buckets; `preflight` records the live metadata/policy and the `legacy_alias_present`/`same_key_as_legacy` booleans. |
| Other existing keys (e.g. `alias/kx-private-artifacts`, secret-module aliases `alias/<name>-<key>`) | CODE-READ: `private-artifacts/main.tf`, `modules/aws/secrets/main.tf` | **Not suitable**: different purpose and key policy; do not share a state key with artifacts or secret encryption. |
| New key `alias/kx-tofu-state` | none yet; needs founder approval + creation | **Only if 1.1 is absent/unsuitable.** Neutral alias; no retired brand word in a new name. Cost about USD 1.00/month + requests (section 10); could be scoped to the sitting/apply principals only. |

**Naming check (rev 8 — neutral alias path; no retired-word literal in the new config or script; no exception):** the legacy alias `alias/kiorex-tofu-state` contains the retired brand word and already exists. This plan **does not rename it and adds no naming-gate exception or allow-list entry**; instead it creates at most one **additive neutral alias `alias/kx-tofu-state`** on the chosen key (founder `aws kms create-alias`, USD 0, reversible with `delete-alias`). The new `provider-sites/versions.tf` (PR A and PR B) references **only `alias/kx-tofu-state`**, and the added `scripts/separation/q879-kms-state-migration.sh` contains **no** retired-word literal: the optional legacy alias for the read-only comparison is taken from `LEGACY_ALIAS` in the founder shell (when it is empty the comparison is `not_checked`). So PR A's new `versions.tf` and new script add **zero** occurrences of the retired word; **this plan document itself uses the legacy alias name in prose and commands** (as the existing committed stacks already do), so the naming gate's treatment of the document is unchanged from earlier revisions and no exception/allow-list entry is added. The legacy alias is read only to learn its key id (comparison booleans `legacy_alias_present`/`same_key_as_legacy`; key ids never printed or committed).

**Who can decrypt if the existing key is reused (evidence separated):** the key policy and IAM decide. **CODE-READ, bootstrap key only:** `infra/tofu/bootstrap/main.tf:31-40` creates the key with the AWS default policy (account root full access; no explicit principal restriction); the CI `tofu-plan` role holds `kms:Decrypt` on the bootstrap key and the apply roles are broad (`Q789`/`Q732`), so those holders can decrypt state encrypted with that key **if they can read the object**. **UNVERIFIED for the TEST key and TEST bucket:** whether the TEST key (behind the reused alias) has the same policy, and what the TEST state bucket policy allows, is not in any `.tf`; `preflight` records the live key-policy shape (`statements`, `rootDelegation`, `deny`) and the live bucket policy (`bucket_policy`, statements, principal-restricting Deny). **Conservative assumption for the founder's decision:** any principal in the TEST account with `s3:GetObject` can read the state — and the backup — and any holder of `kms:Decrypt` on the reused key can decrypt this state. This plan records the exposure rather than claiming least privilege, grants nothing new to any agent role, and leaves a narrower new key as the founder's alternative (USD 1.00/month).

### 1.2 Key properties required (the script's `preflight`; read-only, founder TEST profile)

```bash
export AWS_PROFILE="<founder-test-profile>"
export AWS_REGION="eu-central-1"
export STATE_BUCKET="kx-tofu-state-<TEST-ACCOUNT-ID>-eu-central-1"
export EXPECTED_TEST_ACCOUNT_ID="<TEST-ACCOUNT-ID>"
export TF_VAR_origin_domain="sites-origin.test.kiorly.com"
export TF_VAR_wildcard_zone_id="<wildcard-zone-id>"
export PRIVATE_DIR="$(mktemp -d "$HOME/.q879-private.XXXXXX")"
bash scripts/separation/q879-kms-state-migration.sh preflight
```

The block above is comment-free and can be pasted into bash or zsh (founder TEST shell; never run by an agent). `PRIVATE_DIR` is mode 0700 under `$HOME` (not `$TMPDIR`), outside the repo, kept until cleanup; the neutral alias `alias/kx-tofu-state` must already exist on the chosen key (section 1.2 reuse branch). `preflight` checks and records (booleans/counts/hashes only; raw JSON stays in `$PRIVATE_DIR`):

| Check | Required for reuse | If it fails |
|---|---|---|
| Caller identity equals `$EXPECTED_TEST_ACCOUNT_ID` | yes (the KMS key provider runs in the AWS SDK **outside** the Terraform provider `allowed_account_ids` guard) | STOP; wrong profile/account |
| State bucket versioning `Enabled`; state object has a `VersionId`; no `.tflock`; state downloads by that version | yes | STOP; another run active or versioning off |
| Downloaded state is plaintext JSON version 4, no `encrypted_data`, and **managed instances == `$EXPECTED_STATE_RESOURCES` (default 5)** — counted as the sum of `instances.length` over resource blocks with `mode == "managed"` (a `count`/`for_each` block is one `resources` entry with several instances; data blocks are recorded as `data_blocks` and excluded). `resource_blocks` (expected 3: certificate, topic, `cert_expiry`) and `data_blocks` are recorded; the exact sorted managed address set is saved to `$P/pre-managed-addresses.txt` | yes | already encrypted / wrong state or managed-instance count → STOP and reconcile |
| Key behind `$KEY_ALIAS` (default **`alias/kx-tofu-state`**, the neutral alias): `describe-key` (the one KMS call that accepts an alias) `KeyMetadata.[Enabled,KeyState,KeyManager,KeySpec,KeyUsage,Origin]` = `True Enabled CUSTOMER SYMMETRIC_DEFAULT ENCRYPT_DECRYPT AWS_KMS` (tab/space tolerant). The key **ID** is then resolved via `describe-key --query KeyMetadata.KeyId` into a shell variable (never printed or stored) for the calls that accept only a key ID/ARN. | yes | missing/unsuitable → create the neutral alias on the existing key (reuse) or the founder-approved new-key branch; STOP otherwise |
| `get-key-rotation-status` on the **resolved key ID** (not on the alias; only `describe-key` accepts an alias) = `True` | yes; else founder enables it (`aws kms enable-key-rotation --key-id <KEY-ID>`) | STOP; a read error (AccessDenied/validation) is reported as `cannot read the key rotation status …` (never as "rotation disabled") |
| Key policy saved locally (`get-key-policy` on the **resolved key ID**), summary printed: statement count, has-Allow, has-Deny, `rootDelegation` heuristic (`:root` in the policy) | **shape only** | **The policy summary does not prove the sitting principal is allowed.** The real `baseline` plan is the proof: `kms:Decrypt`/`kms:GenerateDataKey` AccessDenied there = STOP (a separate narrow IAM/key-policy change, never an agent role) |
| `s3:ListBucket` and `s3:ListBucketVersions` on the state bucket (read-only probes `list-objects-v2` / `list-object-versions`) | **yes** — an absent lock/backup key answers **404 only with `s3:ListBucket`**; without it S3 answers 403 and every 404-only absence check STOPs (fail-closed, but confusing) | STOP with the required permission named; grant and retry |
| Live bucket policy (`get-bucket-policy`, read-only): `bucket_policy` present/absent, `bucket_policy_statements`, `bucket_policy_principal_restricting_deny` (a Deny with a named/NotPrincipal principal or a condition on `aws:Principal*`; `Principal {"AWS":"*"}` counts as wildcard like `"*"`). **Informational only** — a named-principal Deny on an unrelated action can make it true, so it does **not** by itself narrow the conservative reading in section 3 | record (shape only; **the TEST bucket policy is UNVERIFIED** — bootstrap's policy code describes only its own staging/prod buckets) | STOP if `get-bucket-policy` fails with anything other than `NoSuchBucketPolicy`; otherwise record booleans; the founder decides with them |
| Live default bucket encryption (`get-bucket-encryption`, read-only): `bucket_sse` algorithm (`AES256`, `aws:kms`, `none`) — algorithm only, key id never printed/stored | record (**Q-448 measured SSE-S3 `AES256`; live UNVERIFIED**) | STOP on a read error other than `ServerSideEncryptionConfigurationNotFoundError`; record algorithm |
| Live public-access-block flags (`get-public-access-block`, read-only): `bucket_pab_all_blocked` (all four true) | record (Q-448 measured blocked; live UNVERIFIED) | STOP on a read error other than `NoSuchPublicAccessBlockConfiguration`; record flags |
| Optional neutral-alias comparison (read-only `describe-key` on `$KEY_ALIAS` and on `$LEGACY_ALIAS`, the latter supplied from the founder shell; **no literal in the script**): `legacy_alias_present`, `same_key_as_legacy` ∈ `true`/`false`/`unknown`/`not_checked` — key ids never printed/stored. `false` only on a `NotFoundException`; any other error → `unknown`; empty `LEGACY_ALIAS` → `not_checked` | record (evidence for the reuse vs new-key decision) | record the values; `same_key_as_legacy=false` with `legacy_alias_present=true` means the neutral alias points at a new key → new-key approval reference needed |
| Lifecycle non-current expiry days (read-only, optional): `n`, `none` (only on `NoSuchLifecycleConfiguration` or no rule), or **`unknown`** (any other read error) | record (bootstrap's own staging/prod buckets use 90 days; the TEST bucket's lifecycle is **UNVERIFIED**) | record `none`/`unknown`/days; cleanup handles deletion explicitly |

**Key-policy requirement (what "suitable" means for the policy):** the key policy must either delegate to the TEST account root principal (placeholder `<ACCOUNT-ROOT-PRINCIPAL>`, the account root form filled locally; `Action: kms:*` or the three actions) so that the founder's existing admin/apply IAM policy can grant them, or name the founder/apply role (placeholder `<FOUNDER-APPLY-ROLE-ARN>`) directly for **`kms:Decrypt`, `kms:GenerateDataKey`, `kms:DescribeKey`** on this key. No `kms:CreateGrant`, `PutKeyPolicy`, `ScheduleKeyDeletion` or `DisableKey` right is needed by the migration; no `*` principal; no other account. `preflight` records the policy shape; the **baseline plan** proves the effective permissions of the sitting principal.

**Neutral-alias pre-step (reuse branch; founder only, additive, USD 0; before `preflight`/PR A):** point `alias/kx-tofu-state` at the existing key; the legacy alias is not changed and no key is created:

```bash
OLD_KEY_ID="$(aws kms describe-key --key-id alias/kiorex-tofu-state --region eu-central-1 --query KeyMetadata.KeyId --output text)"
aws kms create-alias --region eu-central-1 --alias-name alias/kx-tofu-state --target-key-id "$OLD_KEY_ID"
unset OLD_KEY_ID
```

Founder TEST account, `eu-central-1`; comment-free block. After creating the alias, optionally `export LEGACY_ALIAS="alias/kiorex-tofu-state"` in the founder shell for the read-only comparison (`not_checked` when omitted), then run `preflight` (KEY_ALIAS default `alias/kx-tofu-state`); with `LEGACY_ALIAS` set expect `legacy_alias_present=true same_key_as_legacy=true`.

A neutral alias on the existing key is **not** a new key, not a rename and adds no fixed cost; it is reversible with `aws kms delete-alias --alias-name alias/kx-tofu-state` (the legacy alias and the key are untouched). If `create-alias` is denied for the sitting principal, STOP and have the founder's administrator create it; do not fall back to putting the retired-word alias into the new `versions.tf`.

If any check fails and a **new key** is genuinely required, the founder-only creation sequence (after explicit approval of the USD 1.00/month key; privileged, class D, not run by an agent) is:

```bash
NEW_KEY_ID="$(aws kms create-key --region eu-central-1 \
  --description "OpenTofu client-side state and plan encryption (TEST provider-sites)" \
  --key-usage ENCRYPT_DECRYPT --key-spec SYMMETRIC_DEFAULT \
  --tags TagKey=ManagedBy,TagValue=opentofu TagKey=Env,TagValue=test \
  --query KeyMetadata.KeyId --output text)"
aws kms create-alias --region eu-central-1 --alias-name alias/kx-tofu-state --target-key-id "$NEW_KEY_ID"
aws kms enable-key-rotation --region eu-central-1 --key-id "$NEW_KEY_ID"
unset NEW_KEY_ID
```

Founder TEST account, `eu-central-1`, after explicit approval; comment-free block. Then repeat `preflight` (KEY_ALIAS default `alias/kx-tofu-state`) and require the same results.

`create-key` without `--policy` gets the AWS default key policy (account root full access); a founder-chosen narrower policy must still permit the sitting principal the three actions. Keep `deletion_window_in_days` 30. The created key id/ARN stays out of every repo file, record and chat; only the alias `alias/kx-tofu-state` goes into the committed config of PR A/B. **What the committed block references:** only `kms_key_id = "alias/kx-tofu-state"` (the neutral alias, pointing either to the reused key or to the founder-approved new key), `region = "eu-central-1"`, `key_spec = "AES_256"`. No legacy-word alias, key id, key ARN or account id is committed; no naming-gate exception is needed.

---

## 2. (b) Loading the current SSE-S3 state under encryption — the two configs

Stack file today: `infra/tofu/live/staging/frankfurt/provider-sites/versions.tf` — partial S3 backend (`encrypt = true`, `use_lockfile = true`), **no committed `encryption` block**; its comment says encryption is supplied via `TF_ENCRYPTION` (the old design; Q-448 showed the enforced env block fails on the plaintext state). `tofu init` is run with `-backend-config` for bucket/key/region.

Why a plain enforced block cannot load the current state: a plaintext state payload is not an encrypted envelope; with `state.enforced = true` and no unencrypted method, OpenTofu fails **before planning**:
`Error: error loading state: encountered unencrypted payload without unencrypted method configured` (Q-448 line 57 MEASURED; reproduced LAB-VERIFIED).

### 2.1 Commit 1 (PR A) — temporary migration config: fallback for the migration only

Add to `infra/tofu/live/staging/frankfurt/provider-sites/versions.tf` inside the existing `terraform { ... }` block:

```hcl
  # OpenTofu client-side state + plan encryption (KMS), Q-616 Option A / Q-879.
  # MIGRATION CONFIG (PR A): the unencrypted fallback lets the existing SSE-S3 plaintext state be read
  # and rewritten once as ciphertext. state.enforced stays off until the fallback is removed in PR B.
  encryption {
    key_provider "aws_kms" "state" {
      kms_key_id = "alias/kx-tofu-state" # neutral alias created on the chosen key before preflight (section 1.2)
      region     = "eu-central-1"
      key_spec   = "AES_256"
    }
    method "unencrypted" "migrate" {}
    method "aes_gcm" "default" {
      keys = key_provider.aws_kms.state
    }
    state {
      method = method.aes_gcm.default
      fallback {
        method = method.unencrypted.migrate
      }
    }
    plan {
      method   = method.aes_gcm.default
      enforced = true
    }
  }
```

- `method "unencrypted" "migrate" {}` **must be declared** for `fallback` to reference `method.unencrypted.migrate`.
- **Do not add `enforced = true` to `state` in this commit.** LAB-VERIFIED on 1.13.9: `enforced = true` together with the unencrypted method/fallback fails closed with `Error: Unencrypted method is forbidden` on a plaintext state. With `enforced` absent, the block loads the plaintext payload through the fallback, prints `Warning: Unencrypted method configured`, and writes encrypted state on the migration apply.
- `plan { enforced = true }` is good: every saved plan from now on is encrypted at rest with the same key. `tofu show -json` still outputs plaintext JSON containing the ingress key once the edge apply is planned; keep show output in the 0700 private dir and delete it (section 9).
- The comment above the old `backend` block ("state and plan encryption is supplied through TF_ENCRYPTION") is replaced in the same commit; `TF_ENCRYPTION` must remain **unset** (the script unsets it).
- **PR A also adds `scripts/separation/q879-kms-state-migration.sh`** (Appendix; bash 3.2-safe, `bash -n` clean on 3.2.57, SHIM-TESTED gates/happy path). It contains the preflight, baseline, backup, migrate, verify, rollback and cleanup steps; the founder runs subcommands with `bash`, never pastes comments into zsh and never has the secret on argv.
- No provider, lock file, backend bucket/key or module change; `required_version >= 1.10.0` already covers encryption (1.13.9 used in the lab; actual founder `tofu version` recorded at the sitting).
- The committed block references **only the neutral alias `alias/kx-tofu-state`**; PR A's new `versions.tf` and the added script add no occurrence of the retired brand word (the optional legacy alias comes from `LEGACY_ALIAS` in the founder shell, never a literal in the script) and need no naming-gate exception; this plan document uses the legacy alias name in prose/commands (section 1.1).

### 2.2 Commit 2 (PR B) — final config, fallback removed (`state.enforced = true`)

```hcl
  # OpenTofu client-side state + plan encryption (KMS), Q-616 Option A / Q-879.
  encryption {
    key_provider "aws_kms" "state" {
      kms_key_id = "alias/kx-tofu-state"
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
```

Same shape as `kiorly-clinic/backend.tf`, prod `dns`, `agent-roles/versions.tf` (those reference the legacy alias; this stack references the neutral alias `alias/kx-tofu-state` on its chosen key). After this commit: no `unencrypted` method, no `fallback`, `state.enforced = true`; reading the encrypted state without the key fails closed. The `Warning: Unencrypted method configured` must be **absent** from every later plan/apply output (the script's `verify` fails if it is present).

### 2.3 What is written, and how the old SSE-S3 object relates

- The S3 backend still writes the state object with bucket-side encryption (`encrypt = true`; the TEST bucket default was measured in Q-448 as SSE-S3 `AES256`; the live algorithm is recorded by `preflight` as `bucket_sse`, and the bootstrap code's own buckets use SSE-KMS `aws:kms` — the TEST bucket was created outside that code). Client-side KMS encryption is **layered on top**: the object body becomes an OpenTofu encrypted envelope, not plaintext JSON. **LAB-VERIFIED** shape after the migration apply: a compact JSON object starting `{"serial":...,"lineage":...,"meta":{"key_provider.aws_kms.state":"..."},"encrypted_data":"..."}` (no plaintext `"resources"` array). The script checks `encrypted_data` present, `meta` present, `resources` absent, and `tofu state list` count == 5.
- The migration apply writes a **new object version** (versioning on): the previous plaintext version remains as a non-current version until deleted or expired. Pre-edge it holds only the certificate/topic/alarms (no signing key). Section 3 covers deleting old versions after verification.
- Plan files: with `plan.enforced = true`, saved plans are encrypted; the **saved verification-plan sha256 changes** after the migration because the file is newly encrypted (and carries a timestamp). Equality is on the **addresses + actions + counts** (section 8). The verification plans use the placeholder and are never applied; the edge apply creates its own plan with the real secret via `provider-edge-apply.sh`.

---

## 3. (c) Protected backup of the plaintext state before the first write

**When:** `backup` (script step; before any write). The script's `migrate` refuses unless `preflight.json`, **`baseline.json`** and `backup.json` are all `ok`, the baseline and backup are pinned to the same state `VersionId` as preflight, the backup object exists with the recorded length, and the state object's `VersionId` is still the one recorded at preflight. `backup` likewise requires an ok `baseline.json` for the same state version.

**Where:** an object copy under a backup prefix of the same TEST state bucket, plus the founder's private working copy:

- `s3://<state-bucket>/backups/provider-sites/pre-kms-<UTC-stamp>.tfstate` (same bucket/account/region; the backup inherits the bucket default encryption — live `bucket_sse` recorded by `preflight`; **no new bucket and no new bucket policy are created by this plan**, and whether the existing TEST bucket policy restricts or permits reading the backup prefix is **UNVERIFIED** — `preflight` records the policy presence/shape; cost USD 0).
- A private local working copy `$PRIVATE_DIR/pre-kms.tfstate` (directory mode `0700`, `umask 077`) used for the sha256 and the restore. `$PRIVATE_DIR` is **kept** after `migrate`/`verify`; it is removed only by the final `cleanup` (or manually after the founder is done).

The script does (raw outputs to `$PRIVATE_DIR`, printed: `BACKUP_OK key=… bytes=… sha256=… backup_version_present=true`):

1. downloads the exact `VersionId` recorded at preflight into `pre-kms.tfstate` and re-verifies its sha256 against `preflight.json` (`FAILED` if the hash differs: state changed or wrong version);
2. `put-object` under the backup key (unique UTC stamp; refuses unless the backup key is **absent**, where only a 404/`NoSuchKey`/`Not Found` head-object response counts as absent — any other error is a STOP, and an existing key is a STOP too);
3. `head-object` the backup object and require `ContentLength` equal to the source; the same 404-only rule applies to the preflight lock check (`head-object` on `…tflock`: only 404 means absent; an AccessDenied/other error is a STOP, not "no lock");
4. writes `backup.json` (stamp, backup key, backup `VersionId`, source state `VersionId`, sha256, bytes) for `rollback`/`cleanup`; no state content or version ids are printed.

**What is actually evidenced, and what is not (rev 7 correction):** the pre-edge state holds only certificate/topic/alarm metadata (Q-448; no signing key) — that part is unchanged. **Q-448 measured** the TEST bucket (`kx-tofu-state-<TEST-ACCOUNT-ID>-eu-central-1`) as public-access-blocked, versioning enabled and SSE-S3 `AES256` only; it did **not** record the bucket policy or lifecycle. **`preflight` now reads and records the live controls** — `bucket_policy` (present/absent, statement count, principal-restricting Deny), `bucket_sse` (algorithm), `bucket_pab_all_blocked` (four flags), `lifecycle_noncurrent_days`, versioning — and the founder decides with those booleans. **The bootstrap code (`infra/tofu/bootstrap/main.tf:27,44-95,112-147`) describes only its own staging/prod buckets `kiorex-tofu-state-<env>-<short>`** (SSE-KMS `aws:kms`, versioning, 90-day noncurrent expiry, public-access-block all true, and a policy with `DenyInsecureTransport` plus a conditional `DenyAllExceptCiAndAdmins` when `admin_principal_arns` is set); **no `.tf` file creates the TEST `kx-tofu-state-<account>-<region>` bucket**, so none of that can be claimed as CODE-READ for it. **Conservative reading (assumption, not a CODE-READ fact):** because the TEST bucket's policy is not verified to restrict reading, assume **any principal in the TEST account with `s3:GetObject` on the bucket can read the state object and the backup** — not only the founder and state roles; `bucket_policy_principal_restricting_deny` is informational only: it can be true for a Deny on an unrelated action and false for an insecure-transport Deny written with `Principal {"AWS":"*"}` (treated as wildcard), so it does **not** by itself narrow the conservative assumption; narrowing it requires the founder to read the policy itself. The backup is in the same account/region and inherits the bucket's default encryption (live algorithm recorded). No agent role is granted anything by this plan; the backup is not copied to the repo, mailbox, chat or a PR; it is still treated as sensitive and never printed. A narrower key would not change who can read the object (it would change who can decrypt it after the migration; before it, the plaintext backup is readable by any account principal with `s3:GetObject`).

**Retention and deletion after verification** (script `cleanup --confirm-delete-plaintext`, a separate final block; preconditions: `verify.json` ok and the founder consciously closes the rollback window **before the edge apply**; the script refuses once the current state version is no longer the recorded post-migration one — i.e. after the edge apply or a rollback; after the edge apply, deleting old plaintext versions/backup is a founder-only manual action with the founder's own list/delete commands):

| Item | Retention | Deletion (founder only, after verification) |
|---|---|---|
| Backup objects `backups/provider-sites/pre-kms-*.tfstate` (**all keys under the prefix, all their versions** — a minute-stamp retry can leave more than one) | until the encrypted state is verified (`verify`) and the rollback window is consciously closed — **cleanup runs before the edge apply**; after the edge apply the script refuses (`current version is not the post-migration version`). If cleanup is not run before the edge apply, the backups and old plaintext versions remain (non-current expiry may remove the old state versions); deleting them afterwards is a founder-only manual action with the founder's own list/delete commands (never automatic) | `cleanup` lists **every version of every key under the `backups/provider-sites/pre-kms-` prefix** (`list-object-versions --prefix`), deletes each matching `(Key, VersionId)` pair by `--version-id` (a delete without a version id would only add a delete marker), then **re-lists the prefix and requires zero remaining versions** (`remaining_backup_versions=0`); if any remain it FAILs and keeps `PRIVATE_DIR` |
| **All** old plaintext versions of `staging/frankfurt/provider-sites/terraform.tfstate` (any version other than the recorded post-migration encrypted version) | same trigger; or the TEST bucket's non-current expiry (bootstrap's own buckets use 90 days; the TEST bucket lifecycle is **UNVERIFIED** until `preflight` records `lifecycle_noncurrent_days`) may remove them first — `cleanup` handles whatever remains | `cleanup` lists every version of the state key and deletes every version **except** the recorded post-migration `VersionId` **and never the `IsLatest` version**, then **re-lists and requires `remaining_state_versions=1`** before removing the private dir; it refuses if `rollback.json` exists or if the current version is not the recorded post-migration one |
| Local private copy `$PRIVATE_DIR/pre-kms.tfstate`, `before/after` JSONs, plan files, key policy and `errored.tfstate` | sitting only | `cleanup` copies `cleanup.json` to `${PRIVATE_DIR}.cleanup-evidence.json` then removes `$PRIVATE_DIR`; never under the repo |
| Plan files `*.tfplan`, `show -json` outputs (verification-only, placeholder) | sitting only (plans encrypted at rest; show output plaintext with placeholder) | removed with `$PRIVATE_DIR` at cleanup; never committed |

If `$PRIVATE_DIR` is lost: `rollback` can use `--backup-key/--backup-sha256/--backup-version` only from the plaintext failed-migration state (without `migrate.json` the script cannot prove the current version is the post-migration one); if the state is already encrypted and the private dir is lost, the automated rollback cannot decrypt it under real OpenTofu — use the **gated manual restore** in section 6. Create the dir under `$HOME` (not `$TMPDIR`) and keep it until cleanup. Deletion happens **only after** the encrypted state is shown readable and the plans match (`verify`), and **before the edge apply**: `cleanup` refuses if `rollback.json` exists or if the current state version is not the recorded post-migration version (so it will not run after the edge apply or after a rollback). Before `cleanup`, the private dir and the S3 backup are both rollback inputs. Old pre-edge plaintext versions contain no secret; still, no plaintext copy should outlive the migration longer than needed.

---

## 4. (d) Key recovery and rotation

The encrypted state can be read only with the KMS key behind the committed alias. There is no agent-held recovery path; the recovery holder is the **founder** (TEST account administrator / break-glass root), and the coordinator holds this procedure text only (no credential). Holders of `kms:Decrypt` on a reused key (CI `tofu-plan`, broad apply roles — section 1.1) can also decrypt; that is inherited, not added by this plan.

| Scenario | Detection | Recovery (founder only) | Notes |
|---|---|---|---|
| Key deletion was scheduled | `aws kms describe-key --key-id alias/kx-tofu-state --query 'KeyMetadata.[KeyState,DeletionDate]'` shows `PendingDeletion` | resolve the key ID first (`KEY_ID="$(aws kms describe-key --key-id alias/kx-tofu-state --region eu-central-1 --query KeyMetadata.KeyId --output text)"`; never print/store it), then `aws kms cancel-key-deletion --key-id "$KEY_ID" --region eu-central-1` inside the 30-day window; confirm `KeyState=Enabled`; `cancel-key-deletion` accepts only a key ID/ARN, not an alias. **Use the neutral alias the state actually uses** (`alias/kx-tofu-state`), not a legacy alias: in the new-key branch the legacy alias points to a different key | bootstrap sets `deletion_window_in_days = 30`; a new key uses 30 too; never let an agent or routine call `schedule-key-deletion`; check this before every plan if the key seems unusable |
| Key disabled | describe-key on the neutral alias shows `Disabled` | resolve the key ID the same way (`describe-key --key-id alias/kx-tofu-state --query KeyMetadata.KeyId`, into a variable, never printed/stored), then `aws kms enable-key --key-id "$KEY_ID" --region eu-central-1` (`enable-key` accepts only a key ID/ARN, not an alias) | founder admin action; record booleans/time |
| Key policy lockout (sitting principal denied) | `AccessDenied` on `describe-key`/`kms:Decrypt` (preflight/baseline) | founder restores a working policy from the **TEST account root / break-glass** (`aws kms put-key-policy`), keeping the requirement in 1.2; no agent edits key policy | last resort; record statement-count/time only, never policy text |
| Alias removed or repointed | `describe-key --key-id alias/...` fails or returns a different key | `aws kms list-aliases`/`describe-key` identify the original key; restore the alias to the original key id (founder) | key id is not committed; the founder keeps it locally; do not guess |
| Key material irrecoverably lost (deletion completed or origin failure) | `KMSInvalidStateException`/`NotFoundException`; state unreadable | **No recovery of the encrypted state.** If the edge apply has **not** run: `rollback` from the plaintext backup (section 6) or restore the backup object; create/repoint a working key (new key approval applies); re-run the migration. If the edge apply **has** run: the edge resources (incl. the KVS key) are in the lost state; treat as a founder incident — unwind the 11 edge resources using the ordered rollback in `FOUNDER_APPLY_COMMANDS.md` or import them into a fresh state; do not silently restore the pre-edge backup (it would forget the 11 and make the next plan 11 duplicate creates). | AWS KMS customer-managed keys with AWS-owned origin are durable and replicated; actual material loss is an account-level event, not an expected failure. Prevent by key policy + deletion window + rotation. |
| Automatic rotation | annual by AWS, transparent | none: OpenTofu decrypts with the key; rotation keeps old key material for decrypting existing ciphertext | `KeyRotationEnabled=True` is the requirement; no re-encryption of state is needed for automatic rotation. Do **not** manually rotate/replace the key as part of this task. |
| Compromise of the key | security incident | rotate/replace key (new approved key; re-encryption/migration path not yet designed) and treat state contents as exposed | out of scope; founder decision |

**Who holds recovery:** founder only (TEST account root/break-glass administrator). The coordinator may hold this document; no agent role has `kms:Decrypt` on the state key beyond the existing inherited population (the `kiorly-test-tofu-apply-guard` still denies it, N2 in Q-732; unchanged). Do not add `kms:CreateKey`, `PutKeyPolicy`, `ScheduleKeyDeletion`, `DisableKey` or `EnableKey` to any agent role.

---

## 5. (i) The sitting step — privileged, founder-authenticated, inside SSO-1 or ADM-2

**Text only; no agent runs this.** The sitting commands are a **reviewed bash script** (Appendix), added in PR A at `scripts/separation/q879-kms-state-migration.sh`; run subcommands with `bash` (the same pattern as `provider-edge-apply.sh`: comments are safe, `set -euo pipefail` stops only the script, no pasted comments into zsh). Prerequisites: coordinator window open; PR A merged (migration config + script on `main` at the recorded SHA); TEST profile with MFA; no deploy/lock running; `tofu init` already run once in `infra/tofu/live/staging/frankfurt/provider-sites` with the TEST backend; `unset TF_ENCRYPTION`; `tofu version` recorded (1.13.x expected, 1.13.9 used in the lab); working tree clean at the reviewed SHA.

### 5.1 Founder shell (one session; do not run the edge apply in this session)

```bash
export AWS_PROFILE="<founder-test-profile>"
export AWS_REGION="eu-central-1"
export STATE_BUCKET="kx-tofu-state-<TEST-ACCOUNT-ID>-eu-central-1"
export EXPECTED_TEST_ACCOUNT_ID="<TEST-ACCOUNT-ID>"
export TF_VAR_origin_domain="sites-origin.test.kiorly.com"
export TF_VAR_wildcard_zone_id="<wildcard-zone-id>"
export PRIVATE_DIR="$(mktemp -d "$HOME/.q879-private.XXXXXX")" && chmod 700 "$PRIVATE_DIR"
unset TF_ENCRYPTION TF_VAR_origin_edge_secret
export LEGACY_ALIAS="alias/kiorex-tofu-state"
cd <clinic-checkout>
bash scripts/separation/q879-kms-state-migration.sh preflight && bash scripts/separation/q879-kms-state-migration.sh baseline && bash scripts/separation/q879-kms-state-migration.sh backup && bash scripts/separation/q879-kms-state-migration.sh migrate
```

**Comment-free and chained on purpose (rev 10):** earlier revisions carried trailing `#` comments (an interactive zsh without `interactive_comments` mis-parses them) and four unlinked lines (a failed `baseline` was followed by `backup` and `migrate`). Notes formerly in comments: `EXPECTED_TEST_ACCOUNT_ID` is compared locally and never printed; `PRIVATE_DIR` is 0700 under `$HOME` (not `$TMPDIR`), outside the repo, kept until cleanup; the script passes its fake placeholder per command and unsets `TF_ENCRYPTION` itself; `LEGACY_ALIAS` is optional (omit it for `not_checked`); `tofu init` was already run once in the stack with the TEST backend. The `&&` chain stops at the first non-zero exit, and `baseline` deletes any older `baseline.json` before planning, so `backup`/`migrate` cannot run without a successful baseline for the same state version.

Then: the coordinator merges **PR B** (final enforced config; section 7). After `git pull --ff-only` (or the reviewed PR B head SHA recorded), in the same shell:

```bash
bash scripts/separation/q879-kms-state-migration.sh verify
```

**Now stop and record — nothing is deleted yet.** `verify` removes any older `verify.json` before it starts and writes it only after every check passes, so a failed verify leaves no `ok` marker (and `cleanup` then STOPs). Copy the printed `VERIFY_OK` line and the `PRIVATE_DIR` evidence into the sitting record (section 9) and consciously decide to close the rollback window. **Only then**, as a **separate final block** and still before the edge apply, paste:

```bash
bash scripts/separation/q879-kms-state-migration.sh cleanup --confirm-delete-plaintext
```

`cleanup` is irreversible (it deletes every backup version, every older plaintext state version and `$PRIVATE_DIR`); never paste it in the same block as `verify`.

If any step prints `STOP:` (exit 2) or `FAILED:` (exit 1), stop and report the printed line only; do not continue. `STOP` = nothing was written by that step; `FAILED` in `migrate` prints the rollback inputs (`backup key` + sha256) and the exact rollback command. `cleanup` is the only step that removes `$PRIVATE_DIR`; never run it before the rollback window is closed, and never after the edge apply (it refuses). Raw `tofu` output is never printed on failure: the script prints the local `$P/*.out` path only. The `baseline`/`verify` checker PASS lines are printed (the full report stays in `$P/checker-*.out` / `$P/s10-*.out`); the PR 1039 PASS is on a `PLACEHOLDER`-status allowlist (expected with `--allow-placeholder`), not a `REVIEWED` allowlist.

**What the script passes to OpenTofu, and why the placeholder is safe now:** every `plan`/`apply` in the script runs with `TF_VAR_origin_edge_secret` set to a clearly fake **39-character** placeholder (`PLACEHOLDER-NOT-A-REAL-SIGNING-KEY-Q879`, no comma/whitespace — the module validation requires `^[^,[:space:]]{32,}$`, and the earlier 24-character placeholder **failed** validation; reviewer blocking item 1 fixed). The placeholder is passed **per command** (`env -u TF_ENCRYPTION TF_VAR_origin_edge_secret=… tofu …`), never exported in the founder shell; after the migration sitting open a fresh shell for the edge apply. The real `origin_edge_secret` is **not read** during the migration; the S10 edge apply reads it from Secrets Manager via `provider-edge-apply.sh` exactly as its runbook says. **Do not run `provider-edge-apply.sh` in the migration shell**; if the placeholder were left exported it would pass that script's non-empty check and could be applied as the signing key. Verification plans created here are **verification-only** and must never be passed to `tofu apply` (their placeholder value is in the plan); delete them at cleanup.

**Root outputs (reviewer item 8):** the provider stack has root outputs; a real refresh-only run may print `Changes to Outputs:` (or similar) instead of the bare `No changes.` line. Treat output-only lines as **not** resource changes: the pass criteria for `migrate` are exit 0, no `Error:` line, the exact marker **`Apply complete! Resources: 0 added, 0 changed, 0 destroyed.`**, the encrypted-envelope check and `state list` count 5. `verify` requires the refresh-only plan to exit 0 with **no** `Warning: Unencrypted method configured` and no `Error:`; it does not require the literal `No changes.` sentence (LAB-VERIFIED with no outputs; real output behaviour UNVERIFIED). `rollback` accepts either `No changes. Your infrastructure still matches the configuration.` or a `Changes to Outputs:` refresh-only output, plus exit 0 and no `Error:`; its full plan must be the 11-add baseline.

**If the state write fails:** OpenTofu may leave `errored.tfstate` in the stack directory. Keep it (it is a diagnostics/rollback artifact), never commit it (`.gitignore` covers `*.tfstate`), and handle it before cleanup: report its presence as a boolean only, run `rollback` if the state is unreadable, and remove it only after the state is verified/rolled back. `cleanup` refuses without `verify.json`; it does not delete `errored.tfstate` automatically.

**No edge apply between PR A and PR B; after rollback:** while PR A's fallback config is on `main`, no edge apply may run (the fallback permits reading plaintext state, and the post-migration state is encrypted). After a section 6 rollback, PR A is still on `main` unless reverted: **open the revert PR for PR A** (restore the pre-PR-A `versions.tf`); no edge apply until that revert PR is merged (or PR B replaces it after a new migration).

### 5.2 Expected results (the exact lines and markers to record)

| Step | Command marker | Expected (rc and exact lines / booleans) | If not |
|---|---|---|---|
| 0 | `tofu version` | `OpenTofu v1.13.x` (1.13.9 used in lab); older than 1.10 has no encryption block → STOP | record exact version; STOP if unsupported |
| preflight | `PREFLIGHT_OK …` | rc=0; `resources=5 resource_blocks=3 data_blocks=<n> encrypted=false state_sha256=<64> key_meta_ok=true rotation=true policy_statements=<n> root_delegation=<bool> lifecycle_noncurrent_days=<n\|none\|unknown> bucket_policy=<present\|absent> bucket_policy_statements=<n> bucket_policy_principal_restricting_deny=<bool> bucket_sse=<AES256\|aws:kms\|none> bucket_pab_all_blocked=<bool> list_bucket=true list_versions=true legacy_alias_present=<true\|false\|unknown\|not_checked> same_key_as_legacy=<true\|false\|unknown\|not_checked> key_alias=alias/kx-tofu-state` (`resources=5` is **managed instances**, not state `resources` entries: 3 managed blocks + 2 data sources must NOT read as 5 blocks); no `STOP:`; the rotation/policy calls use the **resolved key ID** (only `describe-key` accepts the alias) and a read error is reported as a read error, not as "rotation disabled"; the lock check accepts **only a 404/`NoSuchKey` head-object response as "no lock"** (any AccessDenied/other error is `STOP: cannot determine whether a state lock exists`, exit 2; this needs `s3:ListBucket`, which preflight requires) | any STOP: wrong account/profile, lock present or unreadable, versioning off, already encrypted, wrong state count, key missing/unsuitable/rotation off or unreadable, key-policy or rotation read error, missing `s3:ListBucket`/`s3:ListBucketVersions`, or a bucket-control read error → follow the printed instruction (new-key branch only with founder approval) |
| baseline | `BASELINE_OK …` (checks the caller account first; read-only) | rc=0; `plan=11/0/0 checkers=PASS plan_sha256=<64> json_sha256=<64>`; checker lines `PASS provider-edge plan: …` and PR 1039 `PASS` (allowlist PLACEHOLDER warning expected). **Deletes any older `baseline.json` first**, records the state `VersionId` and STOPs if it differs from `preflight.json`; `baseline.json` is written only after the plan and both checkers pass | any non-11/0/0, version change or checker FAIL: STOP (no `baseline.json` remains), do not back up or migrate; a non-zero `tofu plan` or plan-count failure prints only the local `$P/plan-pre.out` path (raw `Error:`/`Plan:` lines are not echoed) |
| backup | `BACKUP_OK key=backups/provider-sites/pre-kms-<stamp>.tfstate bytes=<n> sha256=<64> backup_version_present=true` | rc=0; backup length equals source; sha256 equals preflight; the backup key must be **absent** on a 404-only head check before the write (an existing key or any non-404 head error is a STOP, so a retry cannot silently reuse an older backup; `s3:ListBucket` is required and enforced by preflight) | `FAILED` hash/length: retry backup (a new minute stamp gives a new key); no migrate |
| migrate | `MIGRATE_OK rc=0 envelope=true resources=5 data_sources=<n> managed_addresses_match=true lock_absent=true post_sha256=<64> …` | rc=0; markers `Warning: Unencrypted method configured`, `No changes. Your infrastructure still matches the configuration.` (or output-only changes), `OpenTofu has checked that the real remote objects still match … found no differences.`, **`Apply complete! Resources: 0 added, 0 changed, 0 destroyed.`**; **requires ok `preflight.json`, `baseline.json` and `backup.json` pinned to the same state `VersionId`**; script checks envelope=true, **managed instances == 5** (lines of `tofu state list` **excluding `data.*`**; `data_sources=<n>` records how many data sources were listed, typically 2 after the refresh-only apply), **the exact managed address set equals the preflight set** (`$P/pre-managed-addresses.txt` vs `$P/post-managed-addresses.txt`), `lock_absent=true`, post sha256 ≠ backup | any non-zero/`MIGRATE_FAILED`: state may be plaintext, partially written or rewritten with a different resource set; `MIGRATE_FAILED` prints the backup key/sha256 and the rollback command on every explicit post-write fail path; run `rollback`, do not continue; do not delete `$PRIVATE_DIR`. Raw `Error:` lines are **not** echoed (they can carry account ids); the filtered output prints only the safe markers above, and a failing plan prints only the local `$P/*.out` path |
| verify (after PR B) | `VERIFY_OK …` | **removes any older `verify.json` before it starts** and writes `verify.json` only after every check passes (a failed verify leaves no `ok` marker, so `cleanup` STOPs); rc=0; `refresh_rc=0 warning_absent=true full_plan=11/0/0 delta=0/0/0 checkers=PASS post_plan_sha256=<64>`; no `Warning: Unencrypted method configured`, no `Error:`; checker PASS lines. The config gate requires **`enforced = true` inside the `state` block AND inside the `plan` block** (not just any `enforced = true`), no `unencrypted`, no `fallback` (comments stripped) | warning present → PR B not in tree; any checker FAIL/delta/different plan → STOP, report; rollback only if needed; a wrong plan count prints only the local `$P/plan-post.out` path (no `Error:`/`Plan:` lines echoed) |
| cleanup (final block) | `CLEANUP_OK deleted_state_versions=<n> deleted_backup_versions=<n> remaining_state_versions=<n> remaining_backup_versions=0` + `PRIVATE_DIR_REMOVED=true evidence=<path>` | requires a current `verify.json` (written only by a fully passing `verify`; `verify` clears any older one first); rc=0; counts recorded; `remaining_state_versions=1` and `remaining_backup_versions=0` are **required** (the script FAILs and keeps `PRIVATE_DIR` if any other count remains); only the encrypted post-migration version remains (never the `IsLatest` version deleted); **every version of every key under the `backups/provider-sites/pre-kms-` prefix** is deleted and the prefix is **re-listed after deletion**; evidence JSON next to the removed dir records the same counts | **first check: exact `--confirm-delete-plaintext` argument, before any AWS call**; `$PRIVATE_DIR` must be a `q879-private*`/`.q879-private*` directory outside the repo (cleanup refuses `rm -rf` otherwise; trailing slash stripped so the evidence JSON is written beside the dir); STOP if `verify.json`/`migrate.json`/`backup.json` missing, if `rollback.json` exists, or if the current state version is not the post-migration version (edge apply/rollback happened) — cleanup is **before the edge apply** only |
| rollback | `ROLLBACK_OK state_sha256=<64> refresh_rc=0 baseline=11/0/0 reminder=open-the-revert-PR-for-PR-A-before-any-edge-apply` | rc=0; restored object hash equals recorded backup; refresh-only 0 changes; full plan `Plan: 11 to add, 0 to change, 0 to destroy.` | **STOP unless `versions.tf` has NO `encryption` block at all** (revert PR A first; a migration or final block still present is refused); STOP if the current state version is not the recorded post-migration one; after a failed migrate that wrote state, rollback requires `--allow-failed-migrate` and accepts the version observed right after that attempt (`migrate-attempted.json`) or the plaintext **5-managed-instance** failed-migration state (3 resource blocks: certificate, topic, 3 `for_each` alarms; data sources excluded); **if `post_version_observed` is empty (the post-apply head read failed) the script ALWAYS refuses and prints the gated manual-restore checklist** (section 6); if the backup object is missing or its sha256 differs → do not restore, report |

`$PRIVATE_DIR` also holds raw outputs (`plan-pre.out`, `migrate.out`, `verify-refresh.out`, `plan-post.out`, checkers) — these are not printed; only the marker lines above and hashes/booleans are recorded. `tofu show -json` outputs and state copies stay there; `cleanup` removes the directory.

---

## 6. (e) Rollback verification (restore the backup, unset encryption, plan shows no changes)

Rollback is **before the edge apply only**. The pre-migration backup does not contain the 11 edge resources; restoring it after the edge apply would forget them and make the next plan 11 duplicate creates — never do that (the post-apply rollback is the separate ordered rollback in `FOUNDER_APPLY_COMMANDS.md`).

**Trigger:** the migration apply or the `verify` step failed, or the state is not readable as an encrypted envelope. Run `bash scripts/separation/q879-kms-state-migration.sh rollback` in the same founder shell (or a new one with the same env + `PRIVATE_DIR`). The script:

1. checks the caller account and the lock (404-only lock check; `s3:ListBucket` is required and enforced by preflight); reads `backup.json` (or the `--backup-key/--backup-sha256/--backup-version` arguments if the whole private dir was lost); re-reads the backup from **S3 by its recorded key + version** and checks its sha256 against the recorded backup hash; **refuses** unless the current state version is the recorded post-migration version (`migrate.json.post_version`). If `migrate.json` is absent (the apply failed after writing, before the post-checks completed), the script reads `migrate-attempted.json` (written before the apply, with `post_version_observed` recorded immediately after the apply): with `--allow-failed-migrate` it accepts only the version written by that attempt (and, after an edge apply, the current version has moved on → still refused), or the plaintext **5-managed-instance** failed-migration state (3 resource blocks; data sources excluded); without the flag it stops. **If `post_version_observed` is empty (the post-apply head read itself failed), real OpenTofu cannot read the encrypted state after the required PR A revert (there is no `encryption` block left to decrypt it), so there is no automated rollback: the script always refuses and prints the gated manual-restore checklist (below);**
2. **refuses unless `versions.tf` has NO `encryption` block at all** — PR A's migration block and PR B's final block are both refused (`STOP: revert PR A first so versions.tf has NO encryption block (open the revert PR, or git checkout <pre-PR-A-main-sha> -- infra/tofu/live/staging/frankfurt/provider-sites/versions.tf); then rerun rollback`) — "unset encryption" is a real config state, not an env var;
3. `put-object` the verified backup over the state key (a new version; old encrypted versions stay in history) and re-downloads it to check the hash;
4. runs `tofu plan -refresh-only -input=false -no-color -lock=false` (placeholder env, in the stack directory): expects exit 0, `No changes. Your infrastructure still matches the configuration.` (or a `Changes to Outputs:`-only output; no `Warning: Unencrypted method configured`, no `Error:`);
5. runs a full `tofu plan -input=false -no-color -lock=false` (no `-out`, in the stack directory): expects **`Plan: 11 to add, 0 to change, 0 to destroy.`** — the same counts as the pre-migration baseline (`0 changes compared to the pre-migration baseline`; the 11 pending edge creates are still pending, so a literal full plan cannot say `0 to add` before the edge apply — section 8);
6. prints `ROLLBACK_OK …` with the reminder to open the **revert PR for PR A**;
   - **post-apply head read failed → gated MANUAL restore only (no automated branch):** if the apply ran but the `head-object` right after it failed (expired session/network), `migrate-attempted.json` has `post_version_observed` empty and there is no `migrate.json`. `rollback` (with or without `--allow-failed-migrate`) **always refuses** (`STOP: the post-apply head read failed … gated manual restore`) and prints the checklist, because after the required PR A revert real OpenTofu has no `encryption` block and cannot read the encrypted state (`tofu state list` fails — measured in the real OpenTofu lab). The founder may then restore **manually, only under all of these gates**: (i) confirm the caller is the TEST account; (ii) confirm the state lock is absent (404-only head-object on `…tflock`); (iii) check the local `migrate.out`/state `head-object` and the recorded `migrate-attempted.json` to establish that **no edge apply ran** (no later state version, no resources added); (iv) verify the backup file's sha256 equals the recorded backup sha256; (v) revert PR A (merge the revert PR so `versions.tf` has no `encryption` block); (vi) `aws s3api put-object --bucket "$STATE_BUCKET" --key "$STACK_KEY" --body <verified backup file>`; (vii) run `tofu plan -refresh-only` (expect 0 changes, no `Warning: Unencrypted method configured`, no `Error:`) and the full plan (`Plan: 11 to add, 0 to change, 0 to destroy.`). Record the boolean/hash only. Never restore after the edge apply; no edge apply until that revert PR is merged (PR A is still on `main` otherwise).

**Exact expected lines** (LAB-VERIFIED on OpenTofu 1.13.9 synthetic, SHIM-TESTED script): `No changes. Your infrastructure still matches the configuration.` / `OpenTofu has checked that the real remote objects still match the result of your most recent changes, and found no differences.`; full plan `Plan: 11 to add, 0 to change, 0 to destroy.` (real stack; 1 add in the lab). State object: sha256 equals the recorded `backup.json` hash; `.tflock` absent. A restore creates a new object version; the encrypted version stays in version history — treat it as a discarded artifact; `cleanup` (if later run) deletes all versions except the current; after a rollback, do **not** run `cleanup` (its `verify.json` refers to the abandoned migration) — instead delete the discarded versions/backup explicitly with the founder's own list/delete commands or after the revert PR, and remove `$PRIVATE_DIR` manually only after recording the rollback evidence.

---

## 7. (f) Removing the temporary fallback as a second reviewed commit

The change lands as **two reviewed config states**, so the unencrypted method exists on `main` for exactly the migration window and never afterwards:

| Stage | Config / files | PR / commit | Merge order |
|---|---|---|---|
| A | `versions.tf` with the migration block of section 2.1 + `scripts/separation/q879-kms-state-migration.sh` (Appendix) + comment change from `TF_ENCRYPTION` to the committed block | **PR A / commit 1**, non-author review (risk 4; config + inert script + docs; no key/state/apply) | merged before the sitting |
| Sitting | `preflight → baseline → backup → migrate`, then `verify` | founder, coordinator window | — |
| B | `versions.tf` final block of section 2.2; this commit also updates `FOUNDER_APPLY_COMMANDS.md` F9 (state now migrated; drop the "decide before" wording; add the migration pointer), `provider-edge-apply.sh` F9/checklist text that currently says the state is "plaintext (SSE-S3)" (update to the migrated state; no change to the apply logic), the `Q616_PROVIDER_SITES_STATE_PROTECTION_DECISION_2026-12-30.md` status (DECIDED Option A / migrated — forward-only note) and the Q-616/Q-879 queue rows; optional tiny config-guard test asserting `versions.tf` has `aws_kms` + `aes_gcm` + both `enforced = true` and no `unencrypted`/`fallback` | **PR B / commit 2**, non-author review (risk 4) | merged only after the encrypted state verified (`migrate` + `verify`). If the sitting needs the final config before PR B merges, run `verify` from the **reviewed PR B head SHA** and record it; merge PR B with no further stack change |
| After a rollback | The revert PR for PR A restores the pre-PR-A `versions.tf`; PR B is not merged until a new migration succeeds | revert PR (reviewed) | merged before any edge apply |

The second commit is not optional and is not folded into the migration commit: the fallback is the one thing that lets plaintext state be read, and it must be removed with its own review after the state is proven encrypted. Do not leave PR A as the final state of `main`, and **no edge apply between PR A and PR B**.

---

## 8. (g) Zero unintended infrastructure changes

**Baseline** (`baseline`, on the PR A config with fallback; verification-only plan with the placeholder): `Plan: 11 to add, 0 to change, 0 to destroy.`; PR 1025 `provider-edge-plan-check.mjs` PASS line (exactly 11 creates, plan sha256); PR 1039 `s10-plan-check.mjs --allow-placeholder` PASS (R1 no delete/replace, R2 11 allowlisted addresses/types, R3 no IAM/KMS/policy changes, R4 create/no-op/read, R5 complete; prints counts + input sha256); `pre-verify.tfplan` and `pre-verify.plan.json` sha256 recorded.

**After migration** (`verify`, on the PR B enforced config): refresh-only plan exit 0, **no** `Warning: Unencrypted method configured`, no `Error:` (output-only changes tolerated, section 5); full verification plan `Plan: 11 to add, 0 to change, 0 to destroy.`; both checkers PASS; the script compares the two plan JSONs: **same addresses and actions, delta 0 add / 0 change / 0 destroy**, 11 creates + 5 no-ops (the no-ops are not counted in the Plan line); `post-verify.tfplan` and `post-verify.plan.json` sha256 recorded. The migration apply itself printed `Apply complete! Resources: 0 added, 0 changed, 0 destroyed.`; `state list` count stayed 5; the state object is the encrypted envelope.

- **Plan hashes differ** pre vs post (the plan file is encrypted under `plan.enforced` and carries a fresh timestamp); the comparison is on addresses/actions/counts, not hashes; both hashes are recorded.
- **Verification plans are not apply plans:** both were created with the placeholder secret and are never passed to `tofu apply`. The real edge apply keeps its own flow (`provider-edge-apply.sh` plans with the real value in a private temp dir, checks, applies the checked plan only); after PR B that plan file is encrypted at rest too, and its `show -json` output still contains the secret — keep it in the private dir (section 9).
- **Reading of the 0/0/0 wording (accepted by the PR 1080 reviewer):** item (g) says "the saved plan after migration shows 0 add, 0 change, 0 destroy and the checker from PR 1039 stays green". With the edge apply still pending, the full saved plan necessarily shows the **11 intended creates** — the plan the PR 1039 checker allowlists. The migration introduces **0** resource changes: `Apply complete! Resources: 0 added, 0 changed, 0 destroyed.`, pre-vs-post plan delta 0/0/0, and a refresh-only plan has no resource changes. The document does not claim a 0-create full plan; the safe property — **no resource is created, changed or destroyed by the migration; the checked edge plan is unchanged** — is what `baseline` + `verify` prove. The PR 1039 checker returns `INVALID ... plan JSON has no resource_changes array` on a 0-change refresh-only plan (**LAB-VERIFIED**), so it is run only on the full plans.
- **Plan sha256 recorded in the ANSWER (now):** the sha256 of this plan document and the PR head SHA; the saved-plan sha256 values (`pre-verify`, `post-verify`) do not exist until the founder sitting and are recorded in the sitting's evidence (section 9), never invented here.

---

## 9. (h) Output hygiene

No state contents, secrets or keys in any log, chat, mailbox, PR body, commit or repo file. Rules for every command/step:

1. `umask 077`, private work dir `$PRIVATE_DIR` (**absolute path** required, mode **700** verified by `stat` with no fallback, real path **outside the repo** after symlink resolution — e.g. `mktemp -d "$HOME/.q879-private.XXXXXX"`; kept until cleanup); raw output (plan/apply/refresh, `tofu show -json`, state downloads, key policy, checkers, `errored.tfstate`) goes there; on failure the script prints only the local path, never the raw lines.
2. The script prints only: exit codes; sha256 values; byte counts; booleans (`encrypted=false`, `resources=5`, `envelope=true`, `lock_absent=true`, `warning_absent=true`, `backup_version_present=true`); plan counts; checker PASS markers and hashes; the S3 backup key path and UTC stamp. It never prints state JSON, plan values, secret values, the key policy text, the key id/ARN, the account id, zone id, instance ids or the profile name. `state list` output and `show -json` output go to files in `$PRIVATE_DIR`, never to the terminal.
3. Never print/paste: the state JSON or any field of it, `tofu show` output, plan values, `origin_edge_secret` or any secret, key policy text, key id/ARN, account id, zone id, instance ids, founder profile name. Record only the markers above and the sha256/counts/booleans.
4. The placeholder `PLACEHOLDER-NOT-A-REAL-SIGNING-KEY-Q879` is the only value the script passes as `TF_VAR_origin_edge_secret` (per command via `env`, never exported in the shell, never printed). No real secret is read at all by the migration.
5. `TF_VAR_origin_edge_secret` must be unset in the founder shell before and after; `provider-edge-apply.sh` must not be run in the migration shell; after the sitting open a fresh shell for the edge apply. If a placeholder is ever left exported, `unset TF_VAR_origin_edge_secret` immediately.
6. `tofu apply`/`plan`/`show` output is captured to `$PRIVATE_DIR/*.out`/`*.err` and **AWS CLI stderr is appended to `$P/aws.err`** (calls that classify a specific error write their own `$P/*.err`), so an AWS error summary/ARN is not printed; only the script's filtered safe marker lines are shown (`Warning: Unencrypted method configured`, `No changes.`, `Changes to Outputs:`, `Apply complete! Resources: 0 added, 0 changed, 0 destroyed.`, checker PASS lines). The `Refreshing state... [id=...]` lines are **not** printed, and raw `Error:`/`Plan:` lines from `tofu` are **never echoed** — AWS provider error summaries can carry ARNs/account ids; on a failing plan the script prints only the local `$P/*.out` path. **Scope of that claim (rev 11):** it covers `tofu plan/apply/show` output, AWS CLI stdout used for values (captured to files/variables) and AWS CLI stderr (captured to `$P/aws.err`/`$P/*.err`). `node` parse-error text is **not** separately captured (it prints a stack/parse position, not state fields); `head_is_absent` deliberately captures the `head-object` error in a shell variable to classify 404 vs other and never prints it.
7. Commits add only `versions.tf` + the inert script + docs (PR A) and config/wording (PR B); `git status --short` before commit shows no state/plan/backup files under the repo; `git ls-files --others --exclude-standard` (untracked, non-ignored files) is empty before and after — do **not** use `git status --ignored`, which correctly lists a kept `errored.tfstate` (ignored by `infra/tofu/.gitignore`) and is therefore expected to be non-empty when that file is kept. `errored.tfstate` (if any) stays untracked in the stack dir, never committed.
8. At the end of the sitting: record the evidence block (below) in the mailbox/sitting record, then `cleanup` (which keeps `${PRIVATE_DIR}.cleanup-evidence.json` and removes `$PRIVATE_DIR`); unset variables; no `TF_ENCRYPTION` left set.

**Evidence block to record (names/hashes/counts/booleans only):** `PREFLIGHT_OK` line (resources, encrypted=false, state_sha256, key_meta_ok, rotation, key-policy statements/root_delegation, lifecycle days, **live bucket** `bucket_policy`/statements/principal-restricting deny, `bucket_sse`, `bucket_pab_all_blocked`, `list_bucket`, `list_versions`, `legacy_alias_present`, `same_key_as_legacy`, `key_alias`); `BASELINE_OK` line (plan counts, checkers, plan/json sha256); `BACKUP_OK` line (backup key path/stamp, bytes, sha256, backup_version_present); `MIGRATE_OK` line (rc, envelope, resources, lock_absent, post sha256; plus whether `No changes.` or output-only changes were seen in the refresh-only run — from stored outputs, printed only by the founder as a boolean); `VERIFY_OK` line (refresh_rc, warning_absent, full_plan, delta, checkers, post plan sha256); `CLEANUP_OK` line (deleted state versions, deleted backup versions, remaining state versions, evidence path); whether the existing alias was reused or a new key was created (and its approval reference); `tofu version`; `errored.tfstate` present (false). No values.

---

## 10. Cost (ESTIMATE; list prices, not billing; no billing read)

| Scenario | Fixed | Requests (ESTIMATE) | Total per month (ESTIMATE) |
|---|---|---|---|
| **Reuse** the key behind the legacy alias, accessed through the neutral alias `alias/kx-tofu-state` (first choice; proven by `preflight`) | USD 0.00 (existing key; the additive neutral alias is free) | OpenTofu KMS calls (GenerateDataKey, Decrypt, DescribeKey) for a handful of plans/applies: well under 1,000 calls; even 1,000 calls at ~USD 0.03 per 10,000 = ~USD 0.003, and the free-tier request allowance covers this volume | **≤ USD 0.10/month** (effectively USD 0.00–0.10; reserve for requests) |
| **New key required** (only if `preflight` proves no suitable existing key; needs explicit founder approval) | 1 customer-managed key × USD 1.00/month = **USD 1.00** | same as above: ≤ USD 0.10/month reserved | **≤ USD 1.10/month** — at the cap |
| Engineering | one reviewed config+script PR (A), one reviewed cleanup PR (B), one founder sitting (~0.5 day) | — | no paid infrastructure |
| Backup | same state bucket, negligible storage; no new bucket and no new bucket policy created (existing policy's effect on the backup prefix recorded by preflight) | — | USD 0.00 |

No new paid service, no new bucket, no NAT, no third-party tool. If the existing alias exists and passes `preflight`+`baseline`, the resource-specific cost of the change is effectively **USD 0.00/month**; the USD 1.10/month cap applies only to the new-key branch. Creating a key without the founder's approval is not permitted. This matches Q-616's cost note and the founder decision ("reuse an existing suitable key first; a new key only if required"). The trade-off in section 1.1 (reuse inherits the key's decrypt population; a new key could be narrower) is a security consideration for the founder, not a cost claim.

---

## 11. What is still UNVERIFIED (to be measured at the sitting; no agent call)

| Item | Label | How it is settled |
|---|---|---|
| The key behind the legacy alias `alias/kiorex-tofu-state` exists in the TEST account, is customer-managed symmetric, enabled, rotation on; the neutral alias `alias/kx-tofu-state` exists and points to it | UNVERIFIED | Founder creates the neutral alias on that key before `preflight` (additive, USD 0, section 1.2); `preflight` checks the key behind `$KEY_ALIAS` and, when `LEGACY_ALIAS` is set in the founder shell, prints `legacy_alias_present` / `same_key_as_legacy` (`not_checked` when omitted; `unknown` on a non-NotFound error); if absent/unsuitable → new-key branch with founder approval. The TEST and staging tfvars name the same account (compared locally, value not recorded); existence stays UNVERIFIED. |
| The sitting principal can actually `kms:Decrypt`/`kms:GenerateDataKey` on the key | UNVERIFIED (key-policy summary is shape only) | the `baseline` plan; AccessDenied → separate narrow IAM/key-policy action, never an agent role |
| The founder TEST profile can read/write the state object and list versions | UNVERIFIED (Q-448 used a read-only profile) | `preflight`/`backup`; STOP if AccessDenied |
| Live **TEST** state bucket versioning/lifecycle/SSE/public-access-block/policy | **UNVERIFIED** (rev 7 correction): Q-448 measured versioning enabled, public access blocked, SSE-S3 `AES256` (not re-read); policy and lifecycle were never measured. `infra/tofu/bootstrap/main.tf:27,44-95,112-147` creates only its own staging/prod buckets `kiorex-tofu-state-<env>-<short>` (SSE-KMS `aws:kms`, versioning, 90-day noncurrent expiry, PAB all true, policy `DenyInsecureTransport` + conditional `DenyAllExceptCiAndAdmins`) — **no `.tf` file creates the TEST `kx-tofu-state-<account>-<region>` bucket** | `preflight` reads and records live `bucket_policy` (present, statements, principal-restricting deny), `bucket_sse`, `bucket_pab_all_blocked`, `lifecycle_noncurrent_days`, versioning; founder decides with these booleans |
| The sitting principal has `s3:ListBucket` and `s3:ListBucketVersions` on the state bucket | UNVERIFIED | `preflight` requires both (`list-objects-v2`, `list-object-versions`) and STOPs otherwise: without `s3:ListBucket` a missing lock/backup key answers 403, not 404, and every 404-only absence check STOPs (fail-closed) |
| Which TEST key/bucket policy holders can decrypt/read | UNVERIFIED for the TEST key and TEST bucket; CODE-READ only for the bootstrap key (default account-root policy) and the CI plan/apply roles' broad KMS rights | `preflight` records the key-policy and bucket-policy shape; **conservative assumption** (labels) any account principal with `s3:GetObject` can read and any `kms:Decrypt` holder on the reused key can decrypt; founder decides on reuse/backup location with the live booleans |
| KMS API rules: `describe-key` accepts the alias; `get-key-rotation-status`, `get-key-policy`, `enable-key`, `cancel-key-deletion` accept only a key ID or ARN | CODE-READ (AWS KMS reference; independently raised by reviewer 1080g); no live call here | `preflight` resolves the key ID via `describe-key` into a shell variable (never printed/stored) and passes the ID to the rotation/policy calls; the shim rejects `alias/` for those calls; recovery commands resolve `<KEY-ID>` the same way |
| Real pre-migration state shape (3 managed blocks: certificate, SNS topic, `cert_expiry` `for_each` 3 → 5 managed instances; 0–2 data sources) and post-refresh `tofu state list` (5 managed + up to 2 data addresses) | UNVERIFIED live (not read); CODE-READ module (`provider-site-edge/main.tf:66-95`, data sources `:177,203`) + LAB-VERIFIED shape (3 blocks/5 instances with `for_each`; data source added → list 6) | `preflight` records `resource_blocks`/`data_blocks` and requires **managed instances == 5**; `migrate` filters `data.*` lines, requires managed count 5, and compares the exact managed address set; both shim-tested with a 3-block/5-instance state and with 2 pre-existing data sources |
| Real plan/apply output strings, root output lines in the refresh-only run, saved-plan sha256s | UNVERIFIED (lab is synthetic, 1.13.9; real root outputs may show `Changes to Outputs`) | `baseline`/`migrate`/`verify`; record actual marker lines; script tolerates output-only changes |
| Real S3/KMS behaviour of `migrate` (encrypted envelope on S3 with aws_kms) | UNVERIFIED (LAB-VERIFIED with pbkdf2/local backend; SHIM-TESTED script orchestration only) | `migrate`; envelope + managed-instance count + exact managed address-set comparison (data sources excluded) |
| Whether the tool's verification plan with placeholder passes both checkers on the real plan | UNVERIFIED (fixtures in the shim; LAB-VERIFIED plan mechanics) | `baseline`/`verify`; checker PASS lines recorded |
| Post-apply `head-object` failure (`migrate.json` absent, `post_version_observed` empty) | UNVERIFIED live; CODE-READ + SHIM-TESTED | automated `rollback` always refuses and prints the gated manual-restore checklist (section 6). The encrypted state **cannot** be read by OpenTofu after the required PR A revert (no `encryption` block remains), so the manual restore is the only path and requires: TEST account, lock absent (404-only), recorded backup sha256 verified, no edge apply established from `migrate.out`/later versions, revert PR merged, `put-object`, `tofu plan -refresh-only` (0 changes) and the full plan (11/0/0) |
| Real OpenTofu cannot read the encrypted state with no encryption block | LAB-VERIFIED (real OpenTofu 1.13.9 lab) | after reverting PR A, `tofu state list` on the encrypted envelope fails; therefore no automated rollback branch may depend on decrypting the encrypted state (the rev-5 branch was removed in rev 6) |

**LAB-VERIFIED facts** (OpenTofu 1.13.9 synthetic, no AWS): migration block shape; plaintext state read via `fallback`; `enforced = true` + fallback rejected (`Error: Unencrypted method is forbidden`); `apply -refresh-only` rewrites the encrypted envelope with `Resources: 0 added, 0 changed, 0 destroyed.` and does not apply pending creates; enforced plan after fallback removal; `No changes...` refresh-only output; rollback outputs; PR 1039 checker requires a `resource_changes` array; module `origin_edge_secret` regex `^[^,[:space:]]{32,}$` rejects the old 24-char placeholder and accepts the 39-char one. **SHIM-TESTED (rev 11):** `bash -n` clean on bash 3.2.57; synthetic `aws`/`tofu` shims (tofu shim asserts cwd = stack). Fixture: 3 managed blocks (`cert_expiry` `for_each` 3) = 5 managed instances; `tofu state list` = 5 managed + 2 data sources. Full sequence preflight→baseline→backup→migrate→verify→**separate** cleanup passes: `PREFLIGHT_OK resources=5 resource_blocks=3 data_blocks=0 …`, `BASELINE_OK …`, `MIGRATE_OK rc=0 envelope=true resources=5 data_sources=2 managed_addresses_match=true`, `VERIFY_OK …` (writes `verify.json` only after all checks), `CLEANUP_OK deleted_state_versions=1 deleted_backup_versions=1 remaining_state_versions=1 remaining_backup_versions=0`. **Rev 11 tests:** a stale `verify.json` + a failing `verify` (bad config) → `verify` rc=2 and the stale `verify.json` is **removed** (cleanup then STOPs: `missing …/verify.json`); `baseline` with `migrate-attempted.json` present → STOP (`migrate-attempted.json exists … baseline must not re-run`); `PRIVATE_DIR` relative (existing or not) → STOP absolute/nonexistent; mode 755 → STOP `must be mode 700 (got 755)`; a 0700 dir inside the repo → STOP `must be outside the repo`; a synthetic AWS `AccessDenied` carrying `arn:aws:iam::<account>:role/…` on `get-bucket-versioning` → preflight STOP with **0** account-id occurrences in printed output and the error captured in `$P/aws.err`. Earlier rev 9/10 tests still pass (data sources, 4-instance STOP, address-set mutation with `MIGRATE_FAILED` + rollback inputs, describe-key/rotation/policy read errors, KMS alias rejection in shim, bucket-policy/list/alias-missing STOPs, missing/failed baseline gates, state-version mismatch STOPs, head-failure rollback STOP, plaintext 5-managed-instance failed state → `ROLLBACK_OK`). The script has no retired-word literal; `LEGACY_ALIAS` from the founder shell. Shim is not real AWS/OpenTofu orchestration; tofu mechanics LAB-VERIFIED; real OpenTofu cwd/stack behaviour independently reproduced in kimi's review.

## 12. Review and done

- Docs PR (this file only, risk 4) with a **non-author APPROVE at the head SHA** (kimi or claude-independent-reviewer), then coordinator merge. No merge by the author. PR A later carries the migration config + the script; PR B the fallback removal + wording; each with its own review.
- **Plan sha256 recorded in the ANSWER:** sha256 of this file at the reviewed head + head SHA (both in the ANSWER).
- **PR 1080 review findings addressed (rev 2, at `3e633f09`):** (B1) placeholder is 39 chars (regex-valid), passed per command inside the script, never exported, never applied; fresh shell for the edge apply; (B2) the sitting is now a reviewed gated bash script: inline preflight + backup, explicit STOP/FAILED gates, migrate refuses without backup/unchanged VersionId, cleanup is a separate final block with `--confirm-delete-plaintext`, rollback restores from the S3 backup key + sha256, no pasted comments; (N3) cleanup lists all versions of state + backup keys and deletes by version id, keeps evidence JSON, covers all old plaintext versions; (N4) bucket controls are CODE-READ from bootstrap and the access statement is corrected (any account principal with `s3:GetObject`); (N5) key-reuse decrypt population (CI plan role, broad apply roles, inheritance) stated in 1.1; (N6) key-policy summary is shape only, baseline plan proves permission; (N7) `provider-edge-apply.sh` F9 text in PR B, revert PR after rollback, no edge apply between PR A and PR B; (N8) `errored.tfstate` handling, section reference fixed to 10, root-output/report-only treatment in section 5.
- **PR 1080 rev-2 review findings addressed in rev 3 (kimi + claude-review-worker-1080b, both CHANGES_REQUESTED at `3e633f09`):** (B-new/B1) `tofu_p` now runs in a subshell with `cd "$STACK"` — all `tofu plan/apply/show/state` calls run in the stack directory (shim asserts cwd = stack); (B2) `cleanup` never deletes the `IsLatest` version, deletes only non-latest versions older than the recorded post-migration version, refuses when `rollback.json` exists or when the current version is not `post_version` (so it is **pre-edge-apply only**), and guards `Versions: null` / exact-key counts; (B3) `rollback` checks the caller account, the lock, and that the current state version equals `migrate.json.post_version` (or `--allow-failed-migrate` with a verified plaintext 5-resource failed-migration state) — it refuses after an edge apply; account checks added to backup/migrate/verify/cleanup; (N4) `--backup-key/--backup-sha256/--backup-version` accepted when the private dir is lost (only the failed-migration state path then), `$PRIVATE_DIR` moved out of `$TMPDIR` to `$HOME`; (N5) no raw `tail -20` output — failure prints the local `$P/*.out` path only; (N6) config checks strip `#` comments first; kimi N1: checker PASS lines are printed from the saved reports (s10 PASS is on the PLACEHOLDER allowlist); N2: `git ls-files --others --exclude-standard` used instead of `status --ignored`.
- **PR 1080 rev-4 review findings addressed in rev 5 (claude-review-worker-1080d-1081c at `869ae1ce`):** (B1) the backup-version deletion line now indexes the key at `process.argv[2]` (it filtered on `[3]`, so no backup version was ever deleted while the script reported success); after deletion the script **re-lists the backup key and STOPs, keeping `PRIVATE_DIR`, unless zero versions remain**; shim-verified backup object gone. (B2) `config_is_final` now parses the comment-stripped config and requires `enforced = true` inside the **`state` block** (and the `plan` block), not any `enforced = true`; shim-verified rejection of plan-only enforced. (N) post-apply head failure: `rollback --allow-failed-migrate` accepts the current version only if it downloads as an encrypted envelope and `tofu state list` shows exactly 5 resources (no edge apply); otherwise it fails closed with the backup retained for the manual restore documented in section 6. **(Superseded in rev 6: that automated encrypted-state branch is unworkable under real OpenTofu and was removed — see the next item.)**
- **PR 1080 rev-5 review findings addressed in rev 6 (claude-review-worker-1080e-1082e at `bd45ec26`):** (B1) `cleanup` now deletes **every version of every key under the `backups/provider-sites/pre-kms-` prefix** (not just the last-recorded key), re-lists the prefix and **requires `remaining_backup_versions=0`**, and requires **`remaining_state_versions=1`**; shim-verified with two backups (both gone, objects left 0, one state version left) and the evidence JSON now records `remaining_backup_versions=0`. (B2) the unworkable `post_version_observed`-empty automated recovery branch was **removed**: after reverting PR A real OpenTofu has no `encryption` block and cannot read the encrypted state (`tofu state list` fails — measured in the real OpenTofu lab), so `rollback` now always refuses in that case and prints a **gated manual restore** checklist (TEST account, 404-only lock check, verified backup sha256, no edge apply established, revert PR merged, `put-object`, refresh-only + full plan); automated rollback remains only for a non-empty observed `post_version_observed` under `--allow-failed-migrate` or the plaintext 5-resource failed state. (N) the lock and backup-existence checks accept **only 404/`NoSuchKey`** as absent (any other head-object error is a STOP); the rollback config gate now requires **no `encryption` block at all** (PR A migration or PR B final block both refused). Shim re-tested: two-backup cleanup, non-404 STOP, head-failure refusal with checklist, no-encryption gate, `bash -n` clean.
- **PR 1080 rev-6 review findings addressed in rev 7 (claude-independent-reviewer-246 at `89ac129d`):** (B) the false CODE-READ claims about the TEST state bucket are removed: the doc now says `infra/tofu/bootstrap/main.tf:27,44-95,112-147` creates only its own staging/prod buckets `kiorex-tofu-state-<env>-<short>` (SSE-KMS, versioning, 90-day expiry, PAB, policy `DenyInsecureTransport` + conditional `DenyAllExceptCiAndAdmins`) and **no `.tf` creates the TEST `kx-tofu-state-<account>-<region>` bucket**; every TEST-bucket statement (policy, SSE, lifecycle, public-access-block, who can read) is labelled **UNVERIFIED** (Q-448 measured versioning/PAB/SSE-S3 only), and "any account principal with `s3:GetObject` can read" is kept as a **conservative assumption**, not a CODE-READ fact. `preflight` now records live read-only controls — `bucket_policy` present/absent, statement count, principal-restricting Deny (`aws:Principal*`/NotPrincipal), `bucket_sse` algorithm, `bucket_pab_all_blocked`, plus versioning/lifecycle — and STOPs on a read error other than the documented not-found codes. (N) `preflight` now also requires `s3:ListBucket` and `s3:ListBucketVersions` (STOP otherwise) so the 404-only lock/backup checks do not hit 403 on an absent key; the doc states this requirement. (N) naming: the config now references **only the neutral alias `alias/kx-tofu-state`**, created additively on the chosen key by the founder before preflight (USD 0, no rename, legacy alias untouched, `delete-alias` reversible); `preflight` records `legacy_alias_present`/`same_key_as_legacy` booleans; PR A adds zero occurrences of the retired word and needs no naming-gate exception/allow-list entry (corrected in rev 8: the added script originally carried the legacy-alias literal in the `LEGACY_ALIAS` default and a header comment; both were removed and `LEGACY_ALIAS` is now supplied from the founder shell only, so the new `versions.tf` and the script carry no retired-word literal). (N) key-reuse population wording now separates CODE-READ (bootstrap key default policy; CI plan/apply roles' broad KMS rights) from UNVERIFIED (TEST key policy, TEST bucket policy), with the conservative assumption labelled. Shim re-tested (see SHIM-TESTED above); `bash -n` clean.
- **PR 1080 rev-7 review findings addressed in rev 8 (claude-review-worker-1080g at `fa9f5699`):** (B1) `preflight` resolved the KMS key **ID** via `describe-key --query KeyMetadata.KeyId` into a shell variable (never printed or stored) and now passes that ID to `get-key-rotation-status` and `get-key-policy` (which accept only a key ID/ARN; `describe-key` is the one call that accepts the alias); a rotation/policy read error is reported as a read error (raw error kept in `$PRIVATE_DIR`), not as "rotation not enabled"; the shim now rejects `alias/` for those calls (the previous shims allowed the alias, so the earlier PREFLIGHT_OK claim did not hold against real KMS); §4 recovery commands (`cancel-key-deletion`, `enable-key`) resolve `<KEY-ID>` the same way. (B2) the added script no longer contains the retired-word literal: `LEGACY_ALIAS` is taken from the founder shell only (empty → `not_checked`), the header comment was reworded, and the doc claim is scoped to PR A's new `versions.tf` and new script (this plan document still names the legacy alias in prose/commands; no exception/allow-list entry). (N) `principalRestrictingDeny` treats `Principal {"AWS":"*"}` as wildcard and is documented as informational only (a named-principal Deny on an unrelated action can make it true; it does not by itself narrow the conservative reading); lifecycle read errors other than `NoSuchLifecycleConfiguration` record `unknown`; a legacy-alias describe error other than `NotFoundException` records `legacy_alias_present=unknown` instead of `false`. Shim re-tested with the alias-rejecting shim (full sequence + error/variant cases); `bash -n` clean.
- **PR 1080 rev-8 review findings addressed in rev 9 (claude-review-worker-1080h at `99c2e0f2`):** (B) the state count is now the **same thing on both sides**: preflight counts **managed instances** (sum of `instances.length` over `mode == "managed"` blocks: 3 blocks — certificate, SNS topic, `cert_expiry` `for_each` 3 — = 5 managed instances, matching Q-448), records `resource_blocks`/`data_blocks`, saves the sorted managed address set `$P/pre-managed-addresses.txt`, and STOPs only when managed instances ≠ 5; `migrate` filters `data.*` lines from `tofu state list`, requires managed instances == 5, records `data_sources`, and compares the **exact managed address set** with the preflight set (`cmp`); the rollback plaintext failed-state gate counts managed instances too. Shim re-tested with a 3-block/5-instance `for_each` state, with 2 pre-existing data sources (`data_blocks=2`, still 5 managed), with a 4-instance state (STOP), and with a mutated address set (migrate FAILs with rollback inputs). (N) §4 recovery commands now use the **neutral alias** `alias/kx-tofu-state` (the one the state uses; in the new-key branch the legacy alias points to a different key) and resolve the key ID from it. (N) a failed `describe-key` (AccessDenied/read error) is reported as a read error (`cannot read the key behind … this is NOT evidence that the key is missing`), never as "missing or unsuitable; use the new-key branch". (N) `fail_migrate` now prints the backup key/sha256 and the rollback command on **every post-write fail path** in `migrate` (not only the first). Shim re-tested; `bash -n` clean.
- **PR 1080 rev-9 second independent review findings addressed in rev 10 (claude-review-worker-second-2207 at `85821e48`):** (B) `baseline` now deletes any older `baseline.json` **before** planning, records the state `VersionId` it planned against and STOPs if it differs from `preflight.json`; `backup` and `migrate` both `require_ok baseline.json` and require its `state_version` to equal the preflight/backup version; the §5.1 founder block is chained with `&&` so a STOP/failure at `preflight`, `baseline` or `backup` cannot be followed by `migrate`; shim-tested (missing baseline → backup/migrate STOP; failed baseline removes a stale marker and backup STOPs; state version changed after preflight → baseline STOP; tampered baseline version → migrate STOP). (N) output hygiene: the script no longer echoes raw `Error:` lines (nor `Plan:` lines from `tofu`) — `baseline`, `verify` and `migrate` print only the local `$P/*.out` path on a failing plan and only the safe marker lines on success, so an AWS provider error summary cannot carry an ARN/account id into the terminal/record; §9 says so. (N) the §5.1 and §1.2 founder blocks are now **comment-free** (trailing `#` comments moved to prose; interactive zsh without `interactive_comments` mis-parses them). (N) removed the dead `TF_ENCRYPTION` preflight STOP (the script unsets the variable at start, so it could never fire); the script still unsets `TF_ENCRYPTION` for every tofu call. Shim re-tested; `bash -n` clean.
- **PR 1080 rev-10 review findings addressed in rev 11 (claude-independent-reviewer-256 at `2129795d`; also 1080i notes at `85821e48`):** (B) **`cleanup` is no longer in the same block as `verify`** — §5.1 now has a `verify` block, a stop-and-record paragraph (copy `VERIFY_OK` + evidence, decide to close the rollback window), and `cleanup --confirm-delete-plaintext` in its **own separate final block**, with the irreversibility stated; `verify` now deletes any older `verify.json` before it starts and writes it only after every check passes, so a failed verify leaves no ok marker for cleanup. (N1) output hygiene widened and scoped: **AWS CLI stderr is captured** (`aws_p` wrapper → `$P/aws.err`; calls that classify an error keep their `$P/*.err`), `tofu show -json` stderr is captured (`show-pre.err`/`show-post.err`), and §9 states the exact scope (tofu plan/apply/show + AWS CLI stderr captured; `node` parse-error text not separately captured; `head_is_absent` classifies the error in a variable and never prints it); shim-tested: a synthetic AccessDenied carrying `arn:aws:iam::<account>:role/…` produced **0** account-id occurrences in output and 1 in `$P/aws.err`. (N2) all founder-pasted shell blocks are now **comment-free** (neutral-alias pre-step, new-key creation, preflight §1.2, sitting §5.1, verify, cleanup). (N3) `baseline` now **refuses when `migrate-attempted.json` exists** (before touching `baseline.json`), so a re-run after `migrate` cannot delete the baseline marker and strand `verify`/`cleanup`; shim-tested. (N4) `PRIVATE_DIR` must be an **absolute** path, mode **700** verified by `stat` with no `|| echo 700` fallback, and its **real path** (after symlinks) outside the repo; relative/755/inside-repo cases STOP (shim-tested). (1080i) added `|| fail_migrate` to the post-apply `migrate-attempted.json` write, `state_head` after apply, post-state `get-object` and `migrate.json` write, and fixed the line-312 sentence order. Shim re-tested; `bash -n` clean.
- **PR 1080 rev-3 review findings addressed in rev 4 (claude-review-worker-1080c-1082b at `a1697e2b`):** (B1) `cleanup` now requires the exact `--confirm-delete-plaintext` argument **before any AWS call** (shim-verified refusal), restricts `rm -rf` to a `q879-private*`/`.q879-private*` basename outside the repo, strips a trailing slash from `PRIVATE_DIR` so the evidence JSON is written beside the removed directory; (B2) `migrate` writes `migrate-attempted.json` **before** the apply and records `post_version_observed` **immediately after** the apply (before any check); `rollback` accepts that observed version only under `--allow-failed-migrate` and refuses it after an edge apply/later write, and refuses without the flag (shim-verified for a post-write failure); (N) section 3 wording fixed (no automatic cleanup after the edge apply — cleanup is pre-edge-apply only; afterwards it is a founder-only manual action), `baseline` checks the caller account too.
- Reviewer questions settled at PR 1080 (accepted): 0/0/0 reading; reuse-first/new-key branch ≤ USD 1.10/month; PR B scope (+ item 7); SSE-only backup for pre-edge content (with items 3–4). Remaining reviewer ask: re-review at the new head.
- Implementation after this plan: PR A (migration config + script) → sitting → PR B (final config + wording) → edge apply per its own runbook and checkers (unchanged; S10 secret and other S10 items remain separate). Q-616 stays OPEN until the sitting succeeds; nothing here is MET.

---

## Appendix: `scripts/separation/q879-kms-state-migration.sh` (added in PR A; reviewed; bash 3.2-safe)

Run with bash from the repo root. `bash -n` clean on bash 3.2.57. The script is inert; it calls AWS/OpenTofu only when a founder runs a subcommand. Every command and STOP line is in sections 5–6. Raw outputs go to `$PRIVATE_DIR`; only markers/hashes/counts/booleans are printed.

```bash
#!/usr/bin/env bash
# Q-879 / Q-616 Option A: founder-run, gated migration of the provider-sites OpenTofu state to KMS client-side encryption.
# Run with bash (its own process): bash scripts/separation/q879-kms-state-migration.sh <preflight|baseline|backup|migrate|verify|rollback|cleanup>
# FOUNDER ONLY, TEST account, coordinator window. No agent runs this. No secret is read, printed or passed on argv: the refresh-only
# commands use a clearly fake 39-character placeholder for origin_edge_secret (never applied); the real edge apply stays a separate action.
# All raw output and state copies go to $PRIVATE_DIR (mode 0700, outside the repo); only booleans, counts, hashes and marker lines are printed.
# Preflight is read-only: it records the LIVE state-bucket controls (policy presence/shape, default SSE algorithm, public-access-block flags, lifecycle, versioning)
# and requires s3:ListBucket + s3:ListBucketVersions (an absent lock/backup key answers 404 only with ListBucket; otherwise 403 and the 404-only checks STOP).
# KEY_ALIAS defaults to the neutral alias alias/kx-tofu-state; the founder creates it on the chosen key before preflight (additive, USD 0). The optional legacy alias is
# taken from LEGACY_ALIAS in the founder shell only (never a literal in this script) and compared read-only (key id equality, boolean); this script and the new versions.tf carry no retired-word literal.
# Exit: 0 ok; 1 a step failed (rollback info printed); 2 STOP (precondition, identity, gate or usage).
set -euo pipefail
umask 077
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
STACK="$ROOT/infra/tofu/live/staging/frankfurt/provider-sites"
CHECKER="$ROOT/scripts/separation/provider-edge-plan-check.mjs"
S10CHECK="$ROOT/scripts/separation/s10-plan-check.mjs"
STACK_KEY="${STACK_KEY:-staging/frankfurt/provider-sites/terraform.tfstate}"
KEY_ALIAS="${KEY_ALIAS:-alias/kx-tofu-state}"
LEGACY_ALIAS="${LEGACY_ALIAS:-}"
EXPECTED_STATE_RESOURCES="${EXPECTED_STATE_RESOURCES:-5}"
PLACEHOLDER="PLACEHOLDER-NOT-A-REAL-SIGNING-KEY-Q879"
AWS_REGION="${AWS_REGION:-eu-central-1}"; export AWS_REGION
export TF_ENCRYPTION=""; unset TF_ENCRYPTION TF_VAR_origin_edge_secret

cmd="${1:-}"; shift || true
stop() { echo "STOP: $*" >&2; exit 2; }
fail() { echo "FAILED: $*" >&2; exit 1; }
fail_migrate() { echo "MIGRATE_FAILED: state was rewritten by this attempt; rollback input: backup key $BK (sha256 $BS). Run: bash $0 rollback (or rollback --allow-failed-migrate if post-checks did not complete)" >&2; fail "$*"; }
need() { command -v "$1" >/dev/null 2>&1 || stop "$1 is not on PATH"; }
for v in STATE_BUCKET PRIVATE_DIR EXPECTED_TEST_ACCOUNT_ID TF_VAR_origin_domain TF_VAR_wildcard_zone_id; do
  [ -n "${!v:-}" ] || stop "$v is not set (founder TEST shell; never a placeholder for the account id)"
done
need aws; need tofu; need node
[ -d "$STACK" ] || stop "stack directory not found"
[ -d "$STACK/.terraform" ] || stop "run 'tofu init' in the stack with the TEST backend first (this script does not init)"
[ -f "$CHECKER" ] && [ -f "$S10CHECK" ] || stop "checker scripts missing"
[ -d "$PRIVATE_DIR" ] || stop "PRIVATE_DIR must exist (create it with mktemp -d); it is not deleted except by cleanup"
case "$PRIVATE_DIR" in /*) ;; *) stop "PRIVATE_DIR must be an absolute path (use mktemp -d under \$HOME)";; esac
P="${PRIVATE_DIR%/}"; [ -n "$P" ] || stop "PRIVATE_DIR must not be /"
MODE="$(stat -f '%Lp' "$P" 2>/dev/null || true)"; [ -n "$MODE" ] || MODE="$(stat -c '%a' "$P" 2>/dev/null || true)"
[ -n "$MODE" ] || stop "cannot read the PRIVATE_DIR mode (stat failed); refusing"
[ "$MODE" = "700" ] || stop "PRIVATE_DIR must be mode 700 (got $MODE)"
chmod 700 "$P" 2>/dev/null || true
ROOT_REAL="$(cd "$ROOT" && pwd -P)"; P_REAL="$(cd "$P" 2>/dev/null && pwd -P)" || stop "PRIVATE_DIR is not readable"
case "$P_REAL" in "$ROOT_REAL"|"$ROOT_REAL"/*) stop "PRIVATE_DIR must be outside the repo";; esac
# AWS CLI stderr is appended to $P/aws.err (specific calls redirect to their own $P/*.err); nothing from stderr is printed by this script.
aws_p() { aws "$@" 2>>"$P/aws.err"; }
json_get() { node -e 'const fs=require("fs");let v=JSON.parse(fs.readFileSync(process.argv[2],"utf8"));for(const k of process.argv[3].split("."))v=v[k];process.stdout.write(String(v))' _ "$1" "$2"; }
sha256() { node -e 'const c=require("crypto"),f=require("fs");process.stdout.write(c.createHash("sha256").update(f.readFileSync(process.argv[1])).digest("hex"))' "$1"; }
# Every tofu plan/apply in this script uses a placeholder, never the real signing secret.
tofu_p() { ( cd "$STACK" && env -u TF_ENCRYPTION TF_VAR_origin_edge_secret="$PLACEHOLDER" TF_VAR_origin_domain="$TF_VAR_origin_domain" TF_VAR_wildcard_zone_id="$TF_VAR_wildcard_zone_id" tofu "$@" ); }
state_head() { aws_p s3api head-object --bucket "$STATE_BUCKET" --key "$STACK_KEY" --query '{ContentLength:ContentLength,LastModified:LastModified,VersionId:VersionId}' --output json; }
require_ok() { [ -f "$1" ] || stop "missing $1 (run the earlier step first)"; [ "$(json_get "$1" ok 2>/dev/null || true)" = "true" ] || stop "$1 is not ok"; }
# head_is_absent requires s3:ListBucket (preflight enforces it): a missing key answers 404 only then; without ListBucket S3 answers 403 and this returns 2 (STOP), never "absent".
head_is_absent() { local err; if err="$(aws s3api head-object --bucket "$STATE_BUCKET" --key "$1" 2>&1 >/dev/null)"; then return 1; fi; case "$err" in *404*|*NoSuchKey*|*"Not Found"*) return 0;; *) return 2;; esac; }
lock_absent() { local r=0; head_is_absent "$STACK_KEY.tflock" || r=$?; if [ "$r" = 1 ]; then stop "state lock present: another run is active; wait and retry"; elif [ "$r" = 2 ]; then stop "cannot determine whether a state lock exists (head-object error other than 404; s3:ListBucket is required so a missing key answers 404); retry with a valid session"; fi; }
config_has_no_encryption() { node -e 'const fs=require("fs");const t=fs.readFileSync(process.argv[1],"utf8").split("\n").map(l=>l.replace(/#.*$/,"")).join("\n");process.exit(/encryption\s*\{/.test(t)?1:0)' "$STACK/versions.tf"; }
check_account() { local a; a="$(aws_p sts get-caller-identity --query Account --output text)"; [ "$a" = "$EXPECTED_TEST_ACCOUNT_ID" ] || stop "caller identity is not the expected TEST account"; }
config_is_migration() { node -e 'const fs=require("fs");const t=fs.readFileSync(process.argv[1],"utf8").split("\n").map(l=>l.replace(/#.*$/,"")).join("\n");process.exit((/unencrypted/.test(t)&&/fallback/.test(t))?0:1)' "$STACK/versions.tf"; }
config_is_final() { node -e 'const fs=require("fs");const t=fs.readFileSync(process.argv[1],"utf8").split("\n").map(l=>l.replace(/#.*$/,"")).join("\n");const st=/state\s*\{[\s\S]*?\}/.exec(t);const pl=/plan\s*\{[\s\S]*?\}/.exec(t);const ok=!!st&&/enforced\s*=\s*true/.test(st[0])&&!!pl&&/enforced\s*=\s*true/.test(pl[0])&&!/unencrypted/.test(t)&&!/fallback/.test(t);process.exit(ok?0:1)' "$STACK/versions.tf"; }

case "$cmd" in
preflight)
  check_account
  [ "$(aws_p s3api get-bucket-versioning --bucket "$STATE_BUCKET" --query Status --output text)" = "Enabled" ] || stop "state bucket versioning is not Enabled"
  # The 404-only absence checks need s3:ListBucket; cleanup/rollback need s3:ListBucketVersions. Record both or STOP early.
  aws s3api list-objects-v2 --bucket "$STATE_BUCKET" --prefix "$STACK_KEY" --max-items 1 --query KeyCount --output text > "$P/list-bucket-check.txt" 2>"$P/list-bucket-check.err" || stop "the sitting principal cannot list the state bucket (s3:ListBucket is required so an absent lock/backup key answers 404, not 403); grant s3:ListBucket and retry (raw error kept in $P/list-bucket-check.err)"
  aws s3api list-object-versions --bucket "$STATE_BUCKET" --prefix "$STACK_KEY" --max-items 1 --output json > "$P/list-versions-check.json" 2>"$P/list-versions-check.err" || stop "the sitting principal cannot list object versions (s3:ListBucketVersions is required for cleanup/rollback); grant it and retry"
  lock_absent
  state_head > "$P/state-before.json"
  V="$(json_get "$P/state-before.json" VersionId 2>/dev/null || true)"; [ -n "$V" ] || stop "state object has no VersionId (versioning expected)"
  CL="$(json_get "$P/state-before.json" ContentLength)"
  aws_p s3api get-object --bucket "$STATE_BUCKET" --key "$STACK_KEY" --version-id "$V" "$P/pre-kms.tfstate" --query '{ContentLength:ContentLength,VersionId:VersionId}' --output json > "$P/get-before.json"
  S="$(sha256 "$P/pre-kms.tfstate")"
  node -e '
const fs=require("fs");const d=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
if("encrypted_data" in d)process.exit(3);if(d.version!==4)process.exit(4);
const res=Array.isArray(d.resources)?d.resources:[];
let managed=0,blocks=0,dataBlocks=0;const addrs=[];
for(const r of res){const mode=r.mode||"managed";if(mode==="data"){dataBlocks++;continue}blocks++;const inst=Array.isArray(r.instances)?r.instances:[];managed+=inst.length;for(const i of inst){let a=(r.module?r.module+".":"")+r.type+"."+r.name;if(i.index_key!==undefined&&i.index_key!==null){a+="["+(typeof i.index_key==="number"?i.index_key:JSON.stringify(i.index_key))+"]"}addrs.push(a)}}
addrs.sort();fs.writeFileSync(process.argv[2],addrs.join("\n")+(addrs.length?"\n":""));
console.log(`resources=${managed} resource_blocks=${blocks} data_blocks=${dataBlocks} version=${d.version} encrypted=${"encrypted_data" in d?"true":"false"}`);
' -- "$P/pre-kms.tfstate" "$P/pre-managed-addresses.txt" > "$P/inspect-before.txt" || fail "state is not plaintext JSON version 4 (already encrypted? reconcile before migrating)"
  R="$(sed -n 's/.*resources=\([0-9]*\).*/\1/p' "$P/inspect-before.txt")"
  RB="$(sed -n 's/.*resource_blocks=\([0-9]*\).*/\1/p' "$P/inspect-before.txt")"
  DB="$(sed -n 's/.*data_blocks=\([0-9]*\).*/\1/p' "$P/inspect-before.txt")"
  [ "$R" = "$EXPECTED_STATE_RESOURCES" ] || stop "state has $R managed instances in $RB resource blocks ($DB data blocks); expected $EXPECTED_STATE_RESOURCES managed instances (Q-448 baseline: certificate + topic + 3 for_each alarms); reconcile before migrating"
  DK_RC=0; KM="$(aws kms describe-key --key-id "$KEY_ALIAS" --region "$AWS_REGION" --query 'KeyMetadata.[Enabled,KeyState,KeyManager,KeySpec,KeyUsage,Origin]' --output text 2>"$P/describe-key.err")" || DK_RC=$?
  [ "$DK_RC" -eq 0 ] || stop "cannot read the key behind $KEY_ALIAS (kms:DescribeKey failed: AccessDenied or another read error - this is NOT evidence that the key is missing); raw error in $P/describe-key.err; retry with a valid session before considering the founder-approved new-key branch"
  KM="$(printf '%s' "$KM" | tr '\t' ' ' | tr -s ' ' | sed 's/^ //;s/ $//')"
  [ "$KM" = "True Enabled CUSTOMER SYMMETRIC_DEFAULT ENCRYPT_DECRYPT AWS_KMS" ] || stop "key behind $KEY_ALIAS is unsuitable (need enabled customer-managed symmetric ENCRYPT_DECRYPT, origin AWS_KMS; metadata check failed); use the founder-approved new-key branch"
  # describe-key accepts an alias; get-key-rotation-status and get-key-policy accept only a key ID or key ARN. Resolve the key ID into a shell variable (never printed or stored) for them.
  KEY_ID="$(aws kms describe-key --key-id "$KEY_ALIAS" --region "$AWS_REGION" --query KeyMetadata.KeyId --output text 2>"$P/key-id.err" || true)"
  [ -n "$KEY_ID" ] || stop "cannot resolve the key id behind $KEY_ALIAS (kms:DescribeKey failed); raw error in $P/key-id.err"
  ROT_RC=0; ROT="$(aws kms get-key-rotation-status --key-id "$KEY_ID" --region "$AWS_REGION" --query KeyRotationEnabled --output text 2>"$P/rotation.err")" || ROT_RC=$?
  [ "$ROT_RC" -eq 0 ] || stop "cannot read the key rotation status for the key behind $KEY_ALIAS (AccessDenied or other error, not \"rotation disabled\"); the sitting principal needs kms:GetKeyRotationStatus; raw error in $P/rotation.err"
  ROT="$(printf '%s' "$ROT" | tr -d '[:space:]')"
  [ "$ROT" = "True" ] || stop "key rotation is not enabled for the key behind $KEY_ALIAS; enable it (aws kms enable-key-rotation --key-id <KEY-ID>, key ID from describe-key) before the sitting"
  aws kms get-key-policy --key-id "$KEY_ID" --policy-name default --region "$AWS_REGION" --query Policy --output text > "$P/key-policy.json" 2>"$P/key-policy.err" || stop "cannot read the key policy for the key behind $KEY_ALIAS (the sitting principal needs kms:GetKeyPolicy and later Decrypt+GenerateDataKey); raw error in $P/key-policy.err"
  node -e 'const fs=require("fs");let d=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));if(typeof d==="string")d=JSON.parse(d);const st=d.Statement||[];const s=JSON.stringify(st);console.log(JSON.stringify({statements:st.length,allow:st.some(x=>x.Effect==="Allow"),deny:st.some(x=>x.Effect==="Deny"),rootDelegation:/:root"/.test(s)}))' -- "$P/key-policy.json" > "$P/policy-summary.json" || fail "key policy unreadable"
  # Read-only record of the LIVE state bucket controls. The bootstrap code describes its own staging/prod buckets only; the TEST bucket was created outside it, so nothing here is assumed.
  BP_RC=0; aws s3api get-bucket-policy --bucket "$STATE_BUCKET" --query Policy --output text > "$P/bucket-policy.json" 2>"$P/bucket-policy.err" || BP_RC=$?
  if [ "$BP_RC" != 0 ]; then if grep -q 'NoSuchBucketPolicy' "$P/bucket-policy.err"; then printf 'absent\n' > "$P/bucket-policy.json"; else stop "cannot read the state bucket policy (s3:GetBucketPolicy required); raw error in $P/bucket-policy.err"; fi; fi
  node -e '
const fs=require("fs");const raw=fs.readFileSync(process.argv[1],"utf8").trim();
if(raw==="absent"){console.log(JSON.stringify({present:false,statements:0,deny:false,principalRestrictingDeny:false}));process.exit(0)}
let t=raw; if(/%7B/i.test(t)||/%22/.test(t)){try{t=decodeURIComponent(t)}catch(e){}}
let d; try{d=JSON.parse(t);if(typeof d==="string")d=JSON.parse(d)}catch(e){process.exit(3)}
const st=Array.isArray(d.Statement)?d.Statement:[];
const pw=(p)=>p==="*"||(p&&typeof p==="object"&&(p.AWS==="*"||(Array.isArray(p.AWS)&&p.AWS.length===1&&p.AWS[0]==="*")));
const principalRestrictingDeny=st.some(s=>{if(s.Effect!=="Deny")return false;if(s.NotPrincipal)return true;return !pw(s.Principal)||/aws:Principal/.test(s.Condition?JSON.stringify(s.Condition):"");});
console.log(JSON.stringify({present:true,statements:st.length,deny:st.some(s=>s.Effect==="Deny"),principalRestrictingDeny}));
' "$P/bucket-policy.json" > "$P/bucket-policy-summary.json" || stop "the state bucket policy could not be parsed; inspect it privately in $P/bucket-policy.json"
  SE_RC=0; aws s3api get-bucket-encryption --bucket "$STATE_BUCKET" --query 'ServerSideEncryptionConfiguration.Rules[0].ApplyServerSideEncryptionByDefault.[SSEAlgorithm,KMSMasterKeyID]' --output text > "$P/bucket-sse.txt" 2>"$P/bucket-sse.err" || SE_RC=$?
  if [ "$SE_RC" != 0 ]; then if grep -q 'ServerSideEncryptionConfigurationNotFoundError' "$P/bucket-sse.err"; then printf 'none\n' > "$P/bucket-sse.txt"; else stop "cannot read the state bucket default encryption (s3:GetEncryptionConfiguration required); raw error in $P/bucket-sse.err"; fi; fi
  SSE="$(awk 'NR==1{print $1}' "$P/bucket-sse.txt")"; [ -n "$SSE" ] || SSE="none"
  PA_RC=0; aws s3api get-public-access-block --bucket "$STATE_BUCKET" --query 'PublicAccessBlockConfiguration.[BlockPublicAcls,IgnorePublicAcls,BlockPublicPolicy,RestrictPublicBuckets]' --output text > "$P/bucket-pab.txt" 2>"$P/bucket-pab.err" || PA_RC=$?
  if [ "$PA_RC" != 0 ]; then if grep -q 'NoSuchPublicAccessBlockConfiguration' "$P/bucket-pab.err"; then printf 'False False False False\n' > "$P/bucket-pab.txt"; else stop "cannot read the state bucket public access block (s3:GetBucketPublicAccessBlock required); raw error in $P/bucket-pab.err"; fi; fi
  PAB="$(tr '\t' ' ' < "$P/bucket-pab.txt" | tr -s ' ' | sed 's/^ //;s/ $//')"; [ -n "$PAB" ] || PAB="False False False False"
  PAB_NORM="$(printf '%s' "$PAB" | tr '[:upper:]' '[:lower:]')"; if [ "$PAB_NORM" = "true true true true" ]; then PAB_ALL=true; else PAB_ALL=false; fi
  # Optional read-only comparison against a legacy alias supplied in the founder shell (LEGACY_ALIAS); no literal here, no key ids printed or stored.
  # true / false (only on a NotFoundException) / unknown (any other error) / not_checked (LEGACY_ALIAS empty).
  LEGACY_PRESENT="not_checked"; SAME_LEGACY="not_checked"
  if [ -n "$LEGACY_ALIAS" ]; then
    LEG_RC=0; LEG_ID="$(aws kms describe-key --key-id "$LEGACY_ALIAS" --region "$AWS_REGION" --query KeyMetadata.KeyId --output text 2>"$P/legacy-alias.err")" || LEG_RC=$?
    if [ "$LEG_RC" -eq 0 ] && [ -n "$LEG_ID" ]; then LEGACY_PRESENT=true; elif grep -q 'NotFoundException' "$P/legacy-alias.err" 2>/dev/null; then LEGACY_PRESENT=false; else LEGACY_PRESENT=unknown; fi
    if [ "$LEGACY_PRESENT" = true ] && [ -n "$KEY_ID" ]; then if [ "$LEG_ID" = "$KEY_ID" ]; then SAME_LEGACY=true; else SAME_LEGACY=false; fi; else SAME_LEGACY=unknown; fi
  fi
  LC_RC=0; LC_RAW="$(aws s3api get-bucket-lifecycle-configuration --bucket "$STATE_BUCKET" --query 'Rules[?NoncurrentVersionExpiration].NoncurrentVersionExpiration.NoncurrentDays' --output text 2>"$P/lifecycle.err")" || LC_RC=$?
  if [ "$LC_RC" = 0 ]; then LC="$(printf '%s\n' "$LC_RAW" | head -1)"; [ -n "$LC" ] || LC="none"; elif grep -q 'NoSuchLifecycleConfiguration' "$P/lifecycle.err" 2>/dev/null; then LC="none"; else LC="unknown"; fi
  node -e '
const fs=require("fs");const o={ok:true,state_sha256:process.argv[1],state_content_length:Number(process.argv[2]),state_version:process.argv[3],resources:Number(process.argv[4]),key_alias:process.argv[5],key_meta_ok:true,rotation_enabled:true,policy:JSON.parse(process.argv[6]),lifecycle_noncurrent_days:process.argv[7],placeholder_len:process.argv[8].length,bucket:{policy:JSON.parse(process.argv[10]),sse:process.argv[11],public_access_block:process.argv[12]},list_bucket:true,list_versions:true,legacy_alias_present:process.argv[13],same_key_as_legacy:process.argv[14],resource_blocks:Number(process.argv[15]),data_blocks:Number(process.argv[16]),at:new Date().toISOString()};
require("fs").writeFileSync(process.argv[9],JSON.stringify(o,null,1));' "$S" "$CL" "$V" "$R" "$KEY_ALIAS" "$(cat "$P/policy-summary.json")" "$LC" "$PLACEHOLDER" "$P/preflight.json" "$(cat "$P/bucket-policy-summary.json")" "$SSE" "$PAB" "$LEGACY_PRESENT" "$SAME_LEGACY" "$RB" "$DB"
  echo "PREFLIGHT_OK resources=$R resource_blocks=$RB data_blocks=$DB encrypted=false state_sha256=$S key_meta_ok=true rotation=true policy_statements=$(json_get "$P/preflight.json" policy.statements) root_delegation=$(json_get "$P/preflight.json" policy.rootDelegation) lifecycle_noncurrent_days=$LC bucket_policy=$(json_get "$P/preflight.json" bucket.policy.present) bucket_policy_statements=$(json_get "$P/preflight.json" bucket.policy.statements) bucket_policy_principal_restricting_deny=$(json_get "$P/preflight.json" bucket.policy.principalRestrictingDeny) bucket_sse=$SSE bucket_pab_all_blocked=$PAB_ALL list_bucket=true list_versions=true legacy_alias_present=$LEGACY_PRESENT same_key_as_legacy=$SAME_LEGACY key_alias=$KEY_ALIAS"
  echo "NOTE: the key preflight records metadata and policy shape only; the real plan in 'baseline' proves the sitting principal can Decrypt/GenerateDataKey. STOP on AccessDenied."
  ;;
baseline)
  check_account; require_ok "$P/preflight.json"; config_is_migration || stop "versions.tf is not the PR A migration config (unencrypted+fallback required)"
  [ ! -f "$P/migrate-attempted.json" ] || stop "migrate-attempted.json exists: the migration attempt already ran; baseline must not re-run (verify/cleanup use the existing markers)"
  rm -f "$P/baseline.json" # a failed/interrupted baseline must not leave an older ok marker for backup or migrate
  state_head > "$P/state-baseline.json" || { echo "raw state head error kept in $P/state-baseline.json (not printed)" >&2; fail "cannot read the state object header before the baseline plan"; }
  BV="$(json_get "$P/state-baseline.json" VersionId 2>/dev/null || true)"; PREV="$(json_get "$P/preflight.json" state_version 2>/dev/null || true)"
  { [ -n "$BV" ] && [ "$BV" = "$PREV" ]; } || stop "state object version changed since preflight (VersionId differs); re-run preflight before baseline"
  tofu_p plan -input=false -no-color -lock=false -out="$P/pre-verify.tfplan" > "$P/plan-pre.out" 2>&1 || { echo "raw output kept in $P/plan-pre.out (not printed)" >&2; fail "baseline plan failed"; }
  grep -q 'Plan: 11 to add, 0 to change, 0 to destroy\.' "$P/plan-pre.out" || { echo "raw output kept in $P/plan-pre.out (not printed; Error/Plan lines are not echoed: they can carry account ids)" >&2; fail "baseline plan is not 11 add / 0 change / 0 destroy"; }
  tofu_p show -json "$P/pre-verify.tfplan" > "$P/pre-verify.plan.json" 2>"$P/show-pre.err"
  node "$CHECKER" --plan-json "$P/pre-verify.plan.json" --plan-file "$P/pre-verify.tfplan" > "$P/checker-pre.out" 2>&1 || fail "PR 1025 checker did not PASS on the baseline plan"
  grep -E '^(PASS|FAIL|STOP|INVALID)' "$P/checker-pre.out" || true
  node "$S10CHECK" --plan-json "$P/pre-verify.plan.json" --allow-placeholder > "$P/s10-pre.out" 2>&1 || fail "PR 1039 checker did not PASS on the baseline plan"
  grep -E '^(PASS|FAIL|STOP|INVALID|WARNING: allowlist)' "$P/s10-pre.out" || true
  PS="$(sha256 "$P/pre-verify.tfplan")"; JS="$(sha256 "$P/pre-verify.plan.json")"
  node -e 'require("fs").writeFileSync(process.argv[1],JSON.stringify({ok:true,plan_sha256:process.argv[2],json_sha256:process.argv[3],counts:"11/0/0",state_version:process.argv[4],note:"verification-only plan with placeholder secret; never apply this file",at:new Date().toISOString()},null,1))' "$P/baseline.json" "$PS" "$JS" "$BV"
  echo "BASELINE_OK plan=11/0/0 checkers=PASS plan_sha256=$PS json_sha256=$JS"
  ;;
backup)
  check_account; require_ok "$P/preflight.json"; require_ok "$P/baseline.json"
  [ "$(json_get "$P/baseline.json" state_version 2>/dev/null || true)" = "$(json_get "$P/preflight.json" state_version 2>/dev/null || true)" ] || stop "baseline.json was made against a different state version than preflight; re-run baseline"
  lock_absent
  STAMP="$(date -u +%Y%m%dT%H%M%SZ)"; BK="backups/provider-sites/pre-kms-$STAMP.tfstate"
  local_r=0; head_is_absent "$BK" || local_r=$?; if [ "$local_r" = 1 ]; then stop "backup key already exists ($BK); retry with a new minute"; elif [ "$local_r" = 2 ]; then stop "cannot determine whether the backup key exists (head-object error other than 404; s3:ListBucket is required so a missing key answers 404); refusing"; fi
  V="$(json_get "$P/state-before.json" VersionId)"; PRE="$(json_get "$P/preflight.json" state_sha256)"
  aws_p s3api get-object --bucket "$STATE_BUCKET" --key "$STACK_KEY" --version-id "$V" "$P/pre-kms.tfstate" --query '{ContentLength:ContentLength,VersionId:VersionId}' --output json > "$P/get-backup.json"
  S="$(sha256 "$P/pre-kms.tfstate")"; [ "$S" = "$PRE" ] || fail "downloaded state hash differs from preflight (state changed or wrong version)"
  aws_p s3api put-object --bucket "$STATE_BUCKET" --key "$BK" --body "$P/pre-kms.tfstate" --query '{ETag:ETag,VersionId:VersionId}' --output json > "$P/backup-put.json"
  BH="$(aws_p s3api head-object --bucket "$STATE_BUCKET" --key "$BK" --query '{ContentLength:ContentLength,VersionId:VersionId}' --output json)"; BL="$(json_get "$P/preflight.json" state_content_length)"
  echo "$BH" > "$P/backup-head.json"; [ "$(json_get "$P/backup-head.json" ContentLength)" = "$BL" ] || fail "backup object length differs from the source"
  BV="$(json_get "$P/backup-head.json" VersionId 2>/dev/null || true)"
  node -e 'require("fs").writeFileSync(process.argv[1],JSON.stringify({ok:true,stamp:process.argv[2],backup_key:process.argv[3],backup_version:process.argv[4],state_version:process.argv[5],state_sha256:process.argv[6],bytes:Number(process.argv[7]),at:new Date().toISOString()},null,1))' "$P/backup.json" "$STAMP" "$BK" "$BV" "$V" "$S" "$BL"
  echo "BACKUP_OK key=$BK bytes=$BL sha256=$S backup_version_present=$([ -n "$BV" ] && echo true || echo false)"
  ;;
migrate)
  check_account; require_ok "$P/preflight.json"; require_ok "$P/baseline.json"; require_ok "$P/backup.json"; config_is_migration || stop "versions.tf is not the PR A migration config"; lock_absent
  BK="$(json_get "$P/backup.json" backup_key)"; BS="$(json_get "$P/backup.json" state_sha256)"; BV0="$(json_get "$P/backup.json" state_version)"
  [ "$(json_get "$P/baseline.json" state_version 2>/dev/null || true)" = "$BV0" ] || stop "baseline.json state version does not match the backup state version; re-run baseline and backup"
  [ "$(json_get "$P/preflight.json" state_version 2>/dev/null || true)" = "$BV0" ] || stop "preflight.json state version does not match the backup state version; re-run preflight, baseline and backup"
  BH="$(aws s3api head-object --bucket "$STATE_BUCKET" --key "$BK" --query '{ContentLength:ContentLength}' --output json 2>"$P/backup-head.err")" || stop "cannot read the backup object (head-object error; not assuming absent): run 'backup' again before migrating"
  [ "$(json_get "$P/backup.json" bytes)" = "$(printf '%s' "$BH" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(String(JSON.parse(s).ContentLength))}catch{process.stdout.write("")}})')" ] || stop "backup object wrong length: run 'backup' again before migrating"
  state_head > "$P/state-pre-migrate.json"
  [ "$(json_get "$P/state-pre-migrate.json" VersionId)" = "$BV0" ] || stop "state object changed since the backup (VersionId differs); re-run preflight+backup"
  node -e 'require("fs").writeFileSync(process.argv[1],JSON.stringify({ok:true,state_version:process.argv[2],at:new Date().toISOString()},null,1))' "$P/migrate-attempted.json" "$BV0"
  set +e; tofu_p apply -refresh-only -auto-approve -input=false -no-color > "$P/migrate.out" 2>&1; RC=$?; set -e
  OBS=""; if state_head > "$P/state-post-apply.json" 2>/dev/null; then OBS="$(json_get "$P/state-post-apply.json" VersionId 2>/dev/null || true)"; fi
  node -e 'const fs=require("fs");const p=process.argv[1];const j=JSON.parse(fs.readFileSync(p,"utf8"));j.post_version_observed=process.argv[2]||"";j.apply_rc=Number(process.argv[3]);fs.writeFileSync(p,JSON.stringify(j,null,1))' "$P/migrate-attempted.json" "$OBS" "$RC" || fail_migrate "cannot record migrate-attempted.json after the apply"
  echo "migrate_rc=$RC"
  grep -E '^(Warning: Unencrypted method configured|No changes\.|OpenTofu has checked that the real remote objects|Changes to Outputs:|Apply complete! Resources: [0-9]+ added, [0-9]+ changed, [0-9]+ destroyed\.)' "$P/migrate.out" | sort -u || true
  if [ "$RC" -ne 0 ] || grep -q '^Error:' "$P/migrate.out" || ! grep -q 'Apply complete! Resources: 0 added, 0 changed, 0 destroyed\.' "$P/migrate.out"; then
    echo "MIGRATE_FAILED: state may be unchanged or partially written. Rollback input: backup key $BK (sha256 $BS). Run: bash $0 rollback" >&2; exit 1
  fi
  state_head > "$P/state-after.json" || fail_migrate "cannot read the state head after the apply"; V2="$(json_get "$P/state-after.json" VersionId 2>/dev/null || true)"; [ -n "$V2" ] && [ "$V2" != "$BV0" ] || fail_migrate "no new state version after the migration apply"
  aws_p s3api get-object --bucket "$STATE_BUCKET" --key "$STACK_KEY" --version-id "$V2" "$P/post.tfstate" --query '{ContentLength:ContentLength,VersionId:VersionId}' --output json > "$P/get-after.json" || fail_migrate "cannot download the post-migration state object"
  S2="$(sha256 "$P/post.tfstate")"; [ "$S2" != "$BS" ] || fail_migrate "state object bytes unchanged; migration did not write"
  node -e 'const fs=require("fs"),d=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));const ok=("encrypted_data" in d)&&("meta" in d)&&!("resources" in d);if(!ok)process.exit(1);console.log("envelope=true")' -- "$P/post.tfstate" >/dev/null || fail_migrate "post-migration state is not the encrypted envelope"
  TSL_RC=0; tofu_p state list > "$P/state-list.txt" 2>"$P/state-list.err" || TSL_RC=$?
  [ "$TSL_RC" -eq 0 ] || fail_migrate "cannot list migrated state with the key (check kms:Decrypt); raw error in $P/state-list.err"
  # Count managed instances only (data sources are listed by 'tofu state list' but are not managed resources) and compare the exact managed address set with preflight.
  grep -vE '(^|\.)data\.' "$P/state-list.txt" | sort > "$P/post-managed-addresses.txt" || true
  DATA_CNT="$(grep -cE '(^|\.)data\.' "$P/state-list.txt" || true)"
  CNT="$(wc -l < "$P/post-managed-addresses.txt" | tr -d ' ')"
  [ "$CNT" = "$EXPECTED_STATE_RESOURCES" ] || fail_migrate "migrated state lists $CNT managed instances; expected $EXPECTED_STATE_RESOURCES (data sources listed: $DATA_CNT)"
  cmp -s "$P/pre-managed-addresses.txt" "$P/post-managed-addresses.txt" || fail_migrate "the managed resource address set changed during the migration (pre and post sets differ; compare $P/pre-managed-addresses.txt and $P/post-managed-addresses.txt)"
  if aws s3api head-object --bucket "$STATE_BUCKET" --key "$STACK_KEY.tflock" >/dev/null 2>&1; then fail_migrate "lock object present after migrate; STOP and inspect"; fi
  node -e 'require("fs").writeFileSync(process.argv[1],JSON.stringify({ok:true,migrate_rc:0,post_version:process.argv[2],backup_key:process.argv[3],state_sha256:process.argv[4],resources:Number(process.argv[5]),data_sources:Number(process.argv[6]),managed_addresses_match:true,envelope:true,lock_absent:true,at:new Date().toISOString()},null,1))' "$P/migrate.json" "$V2" "$BK" "$S2" "$CNT" "$DATA_CNT" || fail_migrate "cannot write migrate.json after the migration"
  echo "MIGRATE_OK rc=0 envelope=true resources=$CNT data_sources=$DATA_CNT managed_addresses_match=true lock_absent=true post_sha256=$S2 (keep $P and the S3 backup for rollback/cleanup)"
  ;;
verify)
  rm -f "$P/verify.json" # a failed re-run must not leave an older ok marker for cleanup
  check_account; require_ok "$P/migrate.json"; require_ok "$P/baseline.json"; config_is_final || stop "versions.tf is not the PR B final config (fallback removed, state enforced = true)"
  set +e; tofu_p plan -refresh-only -input=false -no-color -lock=false > "$P/verify-refresh.out" 2>&1; RC=$?; set -e
  [ "$RC" -eq 0 ] || { echo "raw output kept in $P/verify-refresh.out (not printed)" >&2; fail "refresh-only plan failed under the final config"; }
  if grep -q 'Warning: Unencrypted method configured' "$P/verify-refresh.out"; then fail "the unencrypted warning is still present: PR B is not the tree"; fi
  tofu_p plan -input=false -no-color -lock=false -out="$P/post-verify.tfplan" > "$P/plan-post.out" 2>&1 || { echo "raw output kept in $P/plan-post.out (not printed)" >&2; fail "post-migration plan failed"; }
  grep -q 'Plan: 11 to add, 0 to change, 0 to destroy\.' "$P/plan-post.out" || { echo "raw output kept in $P/plan-post.out (not printed; Error/Plan lines are not echoed: they can carry account ids)" >&2; fail "post-migration plan is not 11 add / 0 change / 0 destroy"; }
  tofu_p show -json "$P/post-verify.tfplan" > "$P/post-verify.plan.json" 2>"$P/show-post.err"
  node "$CHECKER" --plan-json "$P/post-verify.plan.json" --plan-file "$P/post-verify.tfplan" > "$P/checker-post.out" 2>&1 || fail "PR 1025 checker did not PASS after migration"
  grep -E '^(PASS|FAIL|STOP|INVALID)' "$P/checker-post.out" || true
  node "$S10CHECK" --plan-json "$P/post-verify.plan.json" --allow-placeholder > "$P/s10-post.out" 2>&1 || fail "PR 1039 checker did not PASS after migration"
  grep -E '^(PASS|FAIL|STOP|INVALID|WARNING: allowlist)' "$P/s10-post.out" || true
  node -e '
const fs=require("fs");const g=f=>{const d=JSON.parse(fs.readFileSync(f,"utf8"));const m=new Map();for(const r of d.resource_changes||[]){m.set(r.address,JSON.stringify(r.change.actions))}return m};
const a=g(process.argv[1]),b=g(process.argv[2]);let add=0,chg=0,del=0,extra=0;for(const [k,v] of b){if(!a.has(k)){extra++;continue}const x=JSON.parse(a.get(k)),y=JSON.parse(v);if(JSON.stringify(x)!==JSON.stringify(y))chg++}for(const k of a.keys()){if(!b.has(k))del++}
const ok=add===0&&chg===0&&del===0&&extra===0&&a.size===b.size&&a.size>0;if(!ok)process.exit(1);console.log("delta=0/0/0 addresses="+b.size)' "$P/pre-verify.plan.json" "$P/post-verify.plan.json" > "$P/delta.txt" || fail "pre/post plan address or action sets differ"
  PS="$(sha256 "$P/post-verify.tfplan")"; JS="$(sha256 "$P/post-verify.plan.json")"
  node -e 'require("fs").writeFileSync(process.argv[1],JSON.stringify({ok:true,refresh_rc:0,warning_absent:true,counts:"11/0/0",delta:"0/0/0",plan_sha256:process.argv[2],json_sha256:process.argv[3],note:"verification-only plan with placeholder secret; never apply this file",at:new Date().toISOString()},null,1))' "$P/verify.json" "$PS" "$JS"
  echo "VERIFY_OK refresh_rc=0 warning_absent=true full_plan=11/0/0 delta=0/0/0 checkers=PASS post_plan_sha256=$PS"
  ;;
rollback)
  check_account; lock_absent
  if ! config_has_no_encryption; then stop "revert PR A first so versions.tf has NO encryption block (open the revert PR, or git checkout <pre-PR-A-main-sha> -- infra/tofu/live/staging/frankfurt/provider-sites/versions.tf); then rerun rollback"; fi
  [ -n "${TF_VAR_origin_domain:-}" ] && [ -n "${TF_VAR_wildcard_zone_id:-}" ] || stop "TF_VAR_origin_domain/TF_VAR_wildcard_zone_id required for the rollback baseline plan"
  ALLOW_FAILED=0; BK=""; BS=""; BO=""; while [ $# -gt 0 ]; do case "$1" in --allow-failed-migrate) ALLOW_FAILED=1; shift;; --backup-key) BK="${2:-}"; shift 2;; --backup-sha256) BS="${2:-}"; shift 2;; --backup-version) BO="${2:-}"; shift 2;; *) shift;; esac; done
  if [ -f "$P/backup.json" ] && [ "$(json_get "$P/backup.json" ok 2>/dev/null || true)" = "true" ]; then
    [ -n "$BK" ] || BK="$(json_get "$P/backup.json" backup_key)"; [ -n "$BS" ] || BS="$(json_get "$P/backup.json" state_sha256)"; [ -n "$BO" ] || BO="$(json_get "$P/backup.json" backup_version 2>/dev/null || true)"; require_ok "$P/backup.json"
  else
    [ -n "$BK" ] && [ -n "$BS" ] || stop "backup.json missing (private dir lost?): pass --backup-key <key> --backup-sha256 <sha256> [--backup-version <version>]"
  fi
  state_head > "$P/state-rollback-head.json"; CUR="$(json_get "$P/state-rollback-head.json" VersionId 2>/dev/null || true)"
  if [ -f "$P/migrate.json" ] && [ "$(json_get "$P/migrate.json" ok 2>/dev/null || true)" = "true" ] && [ "$ALLOW_FAILED" != "1" ]; then
    PV="$(json_get "$P/migrate.json" post_version)"; [ "$CUR" = "$PV" ] || stop "current state version is not the post-migration version (edge apply or later write happened): rollback refuses; --allow-failed-migrate is only for a failed migration with the plaintext 5-resource state"
  else
    ATT_OK=0
    if [ -f "$P/migrate-attempted.json" ]; then
      OBS="$(json_get "$P/migrate-attempted.json" post_version_observed 2>/dev/null || true)"; SV="$(json_get "$P/migrate-attempted.json" state_version 2>/dev/null || true)"
      if [ -n "$OBS" ] && [ "$CUR" = "$OBS" ] && [ "$OBS" != "$SV" ]; then
        [ "$ALLOW_FAILED" = "1" ] || stop "the migration apply wrote state version $OBS but post-checks did not complete; rerun rollback with --allow-failed-migrate"
        ATT_OK=1
      fi
    fi
    if [ "$ATT_OK" != "1" ] && [ -f "$P/migrate-attempted.json" ]; then
      OBSX="$(json_get "$P/migrate-attempted.json" post_version_observed 2>/dev/null || true)"
      if [ -z "$OBSX" ]; then stop "the post-apply head read failed (post_version_observed empty): the script cannot prove the current version is the one written by this attempt; automated rollback refuses. Gated manual restore: confirm the caller account and that no edge apply ran (no later state version; check the migrate output), verify the backup sha256, revert versions.tf to no encryption block, put-object the verified backup; see section 6"; fi
    fi
    if [ "$ATT_OK" != "1" ]; then
      aws s3api get-object --bucket "$STATE_BUCKET" --key "$STACK_KEY" --version-id "$CUR" "$P/current-check.tfstate" >/dev/null 2>&1 || stop "cannot read current state version for the failed-migration gate"
      node -e 'const fs=require("fs"),d=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));if(("encrypted_data" in d)||d.version!==4)process.exit(1);const r=Array.isArray(d.resources)?d.resources:[];let n=0;for(const x of r){if((x.mode||"managed")==="managed")n+=(Array.isArray(x.instances)?x.instances.length:0)}if(n!==Number(process.argv[2]))process.exit(1)' "$P/current-check.tfstate" "$EXPECTED_STATE_RESOURCES" || stop "current state is neither the version written by this failed migration attempt nor the plaintext ${EXPECTED_STATE_RESOURCES}-managed-instance pre-migration state (3 resource blocks: certificate, topic, 3 for_each alarms): refusing rollback"
    fi
  fi
  if [ -n "$BO" ]; then aws_p s3api get-object --bucket "$STATE_BUCKET" --key "$BK" --version-id "$BO" "$P/restore.tfstate" >/dev/null; else aws_p s3api get-object --bucket "$STATE_BUCKET" --key "$BK" "$P/restore.tfstate" >/dev/null; fi
  [ "$(sha256 "$P/restore.tfstate")" = "$BS" ] || fail "S3 backup sha256 does not match the recorded backup hash; do not restore"
  cp "$P/restore.tfstate" "$P/pre-kms.tfstate"
  aws_p s3api put-object --bucket "$STATE_BUCKET" --key "$STACK_KEY" --body "$P/restore.tfstate" --query '{ETag:ETag,VersionId:VersionId}' --output json > "$P/rollback-put.json"
  state_head > "$P/state-rollback.json"; RV="$(json_get "$P/state-rollback.json" VersionId)"
  aws_p s3api get-object --bucket "$STATE_BUCKET" --key "$STACK_KEY" --version-id "$RV" "$P/restored-state.tfstate" >/dev/null
  [ "$(sha256 "$P/restored-state.tfstate")" = "$BS" ] || fail "restored state object hash differs from the backup"
  set +e; tofu_p plan -refresh-only -input=false -no-color -lock=false > "$P/rollback-refresh.out" 2>&1; RC=$?; set -e
  [ "$RC" -eq 0 ] || { echo "raw output kept in $P/rollback-refresh.out (not printed)" >&2; fail "rollback refresh-only plan failed"; }
  grep -q 'No changes\. Your infrastructure still matches the configuration\.' "$P/rollback-refresh.out" || grep -q 'Changes to Outputs:' "$P/rollback-refresh.out" || fail "rollback refresh-only plan is not a no-change refresh"
  grep -q 'Error:' "$P/rollback-refresh.out" && fail "rollback refresh-only plan printed an error"
  tofu_p plan -input=false -no-color -lock=false > "$P/rollback-full.out" 2>&1 || { echo "raw output kept in $P/rollback-full.out (not printed)" >&2; fail "rollback full plan failed"; }
  grep -q 'Plan: 11 to add, 0 to change, 0 to destroy\.' "$P/rollback-full.out" || fail "rollback full plan is not the 11-add pre-migration baseline"
  node -e 'require("fs").writeFileSync(process.argv[1],JSON.stringify({ok:true,state_sha256:process.argv[2],rollback_version:process.argv[3],refresh_rc:0,baseline:"11/0/0",at:new Date().toISOString()},null,1))' "$P/rollback.json" "$BS" "$RV"
  echo "ROLLBACK_OK state_sha256=$BS refresh_rc=0 baseline=11/0/0 reminder=open-the-revert-PR-for-PR-A-before-any-edge-apply"
  ;;
cleanup)
  [ "${1:-}" = "--confirm-delete-plaintext" ] || stop "cleanup permanently deletes state/backup versions and the private dir; pass --confirm-delete-plaintext"
  case "$(basename "$P")" in q879-private*|.q879-private*) ;; *) stop "cleanup removes only a q879-private* directory; refusing rm -rf on $(basename "$P")";; esac
  check_account; require_ok "$P/verify.json"; require_ok "$P/migrate.json"; require_ok "$P/backup.json"
  [ ! -f "$P/rollback.json" ] || stop "rollback.json exists: cleanup refuses after a rollback"
  lock_absent
  PV="$(json_get "$P/migrate.json" post_version)"; BK="$(json_get "$P/backup.json" backup_key)"
  state_head > "$P/state-cleanup.json"; CUR="$(json_get "$P/state-cleanup.json" VersionId 2>/dev/null || true)"
  [ "$CUR" = "$PV" ] || stop "current state version is not the post-migration version (the edge apply or another write happened): cleanup runs only before the edge apply; refusing"
  aws_p s3api list-object-versions --bucket "$STATE_BUCKET" --prefix "$STACK_KEY" --output json > "$P/versions.json"
  node -e '
const fs=require("fs");const d=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));const key=process.argv[2],pv=process.argv[3];
const vs=d.Versions||[];const del=vs.filter(v=>v.Key===key&&v.VersionId!==pv&&String(v.IsLatest)!=="true");console.log(JSON.stringify(del.map(v=>v.VersionId)))' "$P/versions.json" "$STACK_KEY" "$PV" > "$P/del-state.json"
  node -e 'const a=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))||[];for(const id of a)console.log(id)' "$P/del-state.json" > "$P/del-state.txt"
  while IFS= read -r id; do [ -n "$id" ] && aws_p s3api delete-object --bucket "$STATE_BUCKET" --key "$STACK_KEY" --version-id "$id" >/dev/null; done < "$P/del-state.txt"
  BKP="backups/provider-sites/pre-kms-"
  aws_p s3api list-object-versions --bucket "$STATE_BUCKET" --prefix "$BKP" --output json > "$P/versions-backup.json"
  node -e 'const d=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const a=(d.Versions)||[];for(const v of a)if(typeof v.Key==="string"&&v.Key.startsWith(process.argv[2]))console.log(v.Key+"|"+v.VersionId)' "$P/versions-backup.json" "$BKP" > "$P/del-backup.txt"
  while IFS='|' read -r bk id; do [ -n "$bk" ] && [ -n "$id" ] && aws_p s3api delete-object --bucket "$STATE_BUCKET" --key "$bk" --version-id "$id" >/dev/null; done < "$P/del-backup.txt"
  aws_p s3api list-object-versions --bucket "$STATE_BUCKET" --prefix "$BKP" --output json > "$P/versions-backup-rem.json"
  BREM="$(node -e 'const d=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const a=(d.Versions)||[];process.stdout.write(String(a.filter(v=>typeof v.Key==="string"&&v.Key.startsWith(process.argv[2])).length))' "$P/versions-backup-rem.json" "$BKP")"
  [ "$BREM" = "0" ] || fail "backup key still has $BREM version(s) after deletion; PRIVATE_DIR kept for a retry"
  SD="$(wc -l < "$P/del-state.txt" | tr -d ' ')"; BD="$(wc -l < "$P/del-backup.txt" | tr -d ' ')"
  aws_p s3api list-object-versions --bucket "$STATE_BUCKET" --prefix "$STACK_KEY" --output json > "$P/versions-rem.json"
  REM="$(node -e 'const d=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const a=(d.Versions)||[];process.stdout.write(String(a.filter(v=>v.Key===process.argv[2]).length))' "$P/versions-rem.json" "$STACK_KEY")"
  [ "$REM" = "1" ] || fail "expected exactly 1 remaining state version (the encrypted post-migration one), got $REM; PRIVATE_DIR kept"
  node -e 'require("fs").writeFileSync(process.argv[1],JSON.stringify({ok:true,deleted_state_versions:Number(process.argv[2]),deleted_backup_versions:Number(process.argv[3]),remaining_state_versions:Number(process.argv[4]),remaining_backup_versions:Number(process.argv[6]),kept_post_version:process.argv[5]==="true",at:new Date().toISOString()},null,1))' "$P/cleanup.json" "$SD" "$BD" "$REM" "true" "$BREM"
  EV="${P}.cleanup-evidence.json"; cp "$P/cleanup.json" "$EV"
  echo "CLEANUP_OK deleted_state_versions=$SD deleted_backup_versions=$BD remaining_state_versions=$REM remaining_backup_versions=$BREM"
  rm -rf "$P"
  echo "PRIVATE_DIR_REMOVED=true evidence=$EV"
  ;;
*) stop "usage: $0 preflight|baseline|backup|migrate|verify|rollback|cleanup [--confirm-delete-plaintext]" ;;
esac
```

## Addendum (M6, reviewer-325 fix round, 2027-01-01): finalize gate, wrapper guard and residual plaintext
After `verify`, the order is: commit the FINAL versions.tf shape (no `method "unencrypted"`, no `fallback`, `state.enforced = true`), run `q879-kms-state-migration.sh --apply --step finalize` (it must print `FINALIZE_OK`: encrypted head + final shape), then the edge apply. `scripts/separation/provider-edge-apply.sh` now refuses to run unless versions.tf is in the final shape (comment-stripped check); an apply must never write the ingress signing key while the fallback is still configured.

**Residual plaintext copies (founder decision; removal is a deletion and is NOT scripted):** the old S3 version of the state object (pre-migration version recorded in `q879-preflight.txt`), the backups under `backups/provider-sites/pre-kms-*/`, and the PRIVATE_DIR files (pre-kms.tfstate, preflight plan, migrate-drift plan, verify plan, migrate-apply output, aws.err, audit log). `finalize` prints this list and the founder decision line; the earlier `cleanup --confirm-delete-plaintext` block remains the only deletion path.
