# Q-879: Q-616 Option A migration plan — KMS client-side state and plan encryption for the provider-sites stack (31 Dec 2026)

Owner: deepseek (queue row Q-879, risk 4; dep Q-616; builds on `20261230T0326Z`, Q-736 / PR 1025, Q-792 / PR 1039). **Status: PLAN, docs only.** Nothing here was run against AWS: no AWS call, no state read, no key created or read, no plan or apply, no secret, no founder credential. Placeholders in `<...>` are filled locally by the founder; **no key id, key ARN, account id, state content or secret is written in this file**.

Evidence labels: **MEASURED** = read-only command output recorded in Q-448/Q-616 or a local test run; **CODE-READ** = read from the repo at the stated path; **LAB-VERIFIED** = a synthetic offline OpenTofu 1.13.9 experiment (local backend, `terraform_data`, `pbkdf2` key provider, synthetic passphrase — no AWS) verifying syntax and output shape; **UNVERIFIED** = needs the TEST AWS account, the founder profile or a saved plan.

Sources: founder FINAL PRE-FREEZE ORDER `20261231T2359Z` decision 1 (Q-616 Option A; reuse an existing suitable key first; cap USD 1.10/month ESTIMATE); my REQUEST `20261231T2359Z...-q616-kms-state-plan-host-refresh-designated-test-adm2-prereqs.md` item 1; `Q616_PROVIDER_SITES_STATE_PROTECTION_DECISION_2026-12-30.md`; `Q448_PROVIDER_SITE_INFRA_VALIDATION_2026-12-29.md`; `FOUNDER_APPLY_COMMANDS.md`; `PROVIDER_EDGE_PLAN_CHECK_2026-12-30.md`; `scripts/separation/provider-edge-plan-check.mjs` (PR 1025); `scripts/separation/s10-plan-check.mjs` + allowlist (PR 1039, merged `1b3fbb018d`); stack `infra/tofu/live/staging/frankfurt/provider-sites/{versions.tf,variables.tf,terraform.tfvars,outputs.tf}`; `infra/tofu/bootstrap/{main.tf,variables.tf}`; `infra/tofu/live/staging/frankfurt/kiorly-clinic/backend.tf` and `agent-roles/versions.tf` (pattern); `Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md`; `Q789_PERMISSION_SET_DECISION_CARD_2026-12-31.md`; R8 ruling `20261230T1717Z` (not this task; referenced only for the `ip-exposure` P9 state).

## 0. The decision and the short version

Founder decision 1 (FINAL PRE-FREEZE): **KMS-backed client-side OpenTofu state AND plan encryption for the provider-sites stack BEFORE the 11-add edge apply.** Reuse an existing suitable KMS key first; a new key only if genuinely required, approved at about USD 1 per month plus minimal request cost, **total resource-specific cap USD 1.10 per month (ESTIMATE)**.

| Step | What | Who | Result |
|---|---|---|---|
| 0 | Preflight: TEST account identity, state bucket controls, plaintext state, existing key + key policy | founder (TEST profile) | booleans/counts only; STOP or new-key decision |
| 1 | Protected backup of the plaintext state | founder | S3 backup object + sha256 + recorded `VersionId`; pre-edge state holds no signing key |
| 2 | PR A / commit 1: add the committed `encryption {}` block with the temporary **migration fallback** and `method "unencrypted" "migrate"`; `state.enforced` absent (false); `plan.enforced = true` | deepseek (code PR), non-author review | reviewed and merged before the sitting |
| 3 | Sitting: `tofu apply -refresh-only -auto-approve -input=false -lock=false` with the migration config | founder, inside SSO-1 or ADM-2, coordinator window | state rewritten as an **encrypted envelope**; `Apply complete! Resources: 0 added, 0 changed, 0 destroyed.` (latest output section), no pending edge resource created |
| 4 | PR B / commit 2: remove `method "unencrypted" "migrate"` and the `fallback` block; set `state.enforced = true`; update the comment + `FOUNDER_APPLY_COMMANDS.md` F9 + Q-616 record | deepseek, non-author review; merged after step 3 verified | `versions.tf` ends identical in shape to the Clinic/agent-roles blocks; no fallback remains |
| 5 | Post-migration verification: enforced config reads the encrypted state; `tofu plan -lock=false` still the **same 11 planned creates**; checkers PR 1025 + PR 1039 PASS on the new saved plan; pre-vs-post plan delta is 0 add / 0 change / 0 destroy | founder (sitting), then reviewer reads the recorded hashes/counts | zero unintended infrastructure changes; run stays 11 add / 0 change / 0 destroy until the edge apply |

**Key chosen (first choice):** the existing alias **`alias/kiorex-tofu-state`** in `eu-central-1` — the same alias the Clinic backend (`infra/tofu/live/staging/frankfurt/kiorly-clinic/backend.tf`, prod stacks) and `agent-roles/versions.tf` reference, and the bootstrap default (`infra/tofu/bootstrap/variables.tf` `state_kms_alias`). **Whether that alias exists in the TEST account is UNVERIFIED** (the provider-sites state bucket is the TEST-account bucket `kx-tofu-state-<TEST-ACCOUNT-ID>-eu-central-1`; Q-448 F1/F9). Step 0 proves it in two read-only calls: if it exists, is a customer-managed symmetric key, is enabled, has rotation on and its key policy allows the founder/apply principal the three KMS actions, **reuse it (no new fixed cost)**. If it is absent or unsuitable, **a new key is genuinely required**: approve about USD 1.00/month and create one key + one neutral alias **`alias/kx-tofu-state`** (the old brand word must not be in a new name); the total stays within **USD 1.10/month (ESTIMATE)** (arithmetic in section 11). Do not create any key without that approval.

**State write method:** `tofu apply -refresh-only` is the only write used for the migration. **LAB-VERIFIED** on OpenTofu 1.13.9: it rewrites the state object into the encrypted envelope while creating/applying nothing (`Resources: 0 added, 0 changed, 0 destroyed.`) and leaves all pending creates pending. A plain `tofu apply` must **not** be used for the migration: with the full stack configuration it would apply the 11 pending edge resources.

**The 0/0/0 wording, stated honestly (so the reviewer and founder read the same numbers):** after the migration the stack's full saved plan is **`Plan: 11 to add, 0 to change, 0 to destroy.`** — the 11 edge resources are pending by design (Q-448 MEASURED). What the migration itself yields is **0 added, 0 changed, 0 destroyed** (`Apply complete! Resources: 0 added, 0 changed, 0 destroyed.`) and the pre-migration vs post-migration plan delta is **0 add / 0 change / 0 destroy**; the same 11 addresses/actions, checked by PR 1039's `s10-plan-check.mjs` (PASS, allowlist placeholder) and PR 1025's `provider-edge-plan-check.mjs` (PASS, exactly 11 creates). A literal full-stack saved plan showing 0 creates cannot exist before the edge apply; a 0-change **refresh-only** plan cannot be the PR 1039 checker input because that checker returns `INVALID ... plan JSON has no resource_changes array` for such a plan (**LAB-VERIFIED**). Section 8 records both facts and asks the reviewer to confirm this reading; nothing is forced or claimed green.

**Initial state before the migration (MEASURED in Q-448; not re-read here):** provider-sites state = `s3://kx-tofu-state-<TEST-ACCOUNT-ID>-eu-central-1/staging/frankfurt/provider-sites/terraform.tfstate`, plaintext JSON, SSE-S3 (`AES256`) only, bucket public access blocked, versioning on; 5 instances in state (wildcard ACM certificate `*.test.kiorly.com`, SNS topic, three expiry alarms); the 11-add plan writes `origin_edge_secret` (ingress HMAC key, becomes `aws_cloudfrontkeyvaluestore_key.ingress_secret`) into this state. The migration runs **before** that apply, so the pre-migration plaintext state holds **no signing key**; old plaintext versions must not outlive verification where possible.

---

## 1. (a) Which existing key, and the key-policy requirement

### 1.1 Candidate keys (names only; no ids/ARNs/account ids committed)

| Candidate | Evidence | Suitable for client-side state+plan encryption? |
|---|---|---|
| `alias/kiorex-tofu-state` (customer-managed KMS key, `eu-central-1`) | CODE-READ: bootstrap creates `aws_kms_key.state` + `aws_kms_alias.state` with `state_kms_alias` default `alias/kiorex-tofu-state`, `enable_key_rotation = true`, `deletion_window_in_days = 30`; committed `encryption {}` blocks in `kiorly-clinic/backend.tf`, prod `kiorly-clinic`, prod `dns`, `agent-roles/versions.tf` use `key_provider "aws_kms" "state" { kms_key_id = "alias/kiorex-tofu-state" ... }` | **First choice.** Existing, already the OpenTofu state key for the other stacks. Existence in the TEST account (same account as the state bucket) is **UNVERIFIED**: TEST account is `<TEST-ACCOUNT-ID>` (`terraform.tfvars`), while the bootstrap defaults were written for the staging/prod state buckets. |
| Other existing keys (e.g. `alias/kx-private-artifacts`, secret-module aliases `alias/<name>-<key>`) | CODE-READ: `private-artifacts/main.tf`, `modules/aws/secrets/main.tf` | **Not suitable**: different purpose and key policy; do not share a state key with artifacts or secret encryption. |
| New key `alias/kx-tofu-state` | none yet; needs founder approval + creation | **Only if 1.1 is absent/unsuitable.** Neutral alias; no retired brand word in a new name. Cost about USD 1.00/month + requests (section 11). |

**Naming check:** `alias/kiorex-tofu-state` contains the retired brand word and already exists; this plan **does not create or rename any name**. Reusing an existing alias adds one new reference to an already-referenced identifier (Q-616 cost note: "reuse needs a naming-gate check, no rename in this task"): the new `provider-sites/versions.tf` reference is the only new occurrence; no new identifier is introduced, and no rename is attempted. If a naming check is run, record that the alias predates this change (bootstrap + 3 committed stack configs). A new key, only if required, uses `alias/kx-tofu-state` which contains no retired word.

### 1.2 Key properties required (preflight, read-only, founder TEST profile)

```bash
export AWS_PROFILE="<founder-test-profile>"
export AWS_REGION="eu-central-1"
export PRIVATE_DIR="$(mktemp -d "${TMPDIR:-/tmp}/q879-private.XXXXXX")"
umask 077
# (1) identity: compare locally with <TEST-ACCOUNT-ID>; do not paste the output into any record
aws sts get-caller-identity --query Account --output text
# (2) key metadata only (no ARN printed): expected "True Enabled CUSTOMER SYMMETRIC_DEFAULT ENCRYPT_DECRYPT AWS_KMS"
aws kms describe-key --key-id alias/kiorex-tofu-state --region eu-central-1 \
  --query 'KeyMetadata.[Enabled,KeyState,KeyManager,KeySpec,KeyUsage,Origin]' --output text
aws kms get-key-rotation-status --key-id alias/kiorex-tofu-state --region eu-central-1 --query KeyRotationEnabled --output text
# (3) key policy: saved locally only; print booleans and the statement count, never the policy text
aws kms get-key-policy --key-id alias/kiorex-tofu-state --policy-name default --region eu-central-1 --query Policy --output text > "$PRIVATE_DIR/key-policy.json"
python3 - "$PRIVATE_DIR/key-policy.json" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
p = json.loads(d) if isinstance(d, str) else d  # --query Policy --output text yields the policy JSON
st = p.get("Statement", [])
print("statements=%d" % len(st))
print("has_allow_stmt=%s" % any(s.get("Effect") == "Allow" for s in st))
print("has_explicit_deny=%s" % any(s.get("Effect") == "Deny" for s in st))
PY
```

Required results (all against the account that owns the state bucket):

| Check | Required for reuse | If it fails |
|---|---|---|
| Key exists behind `alias/kiorex-tofu-state` | yes | STOP reuse; new key approved |
| `Enabled=True`, `KeyState=Enabled` | yes | STOP; do not enable/repair an unknown key; founder decides, or new key |
| `KeyManager=CUSTOMER`, `KeySpec=SYMMETRIC_DEFAULT`, `KeyUsage=ENCRYPT_DECRYPT`, `Origin=AWS_KMS` | yes | unsuitable; new key |
| `KeyRotationEnabled=True` | yes; if false, founder enables it (`aws kms enable-key-rotation --key-id alias/kiorex-tofu-state`) before the sitting | tick a box, no key change |
| Key policy permits the sitting principal to `kms:Decrypt`, `kms:GenerateDataKey`, `kms:DescribeKey` | yes | see key-policy requirement below; adjust the founder's IAM or key policy only as a separately approved narrow change, never widen an agent role |
| No cross-account use needed | yes (same TEST account, `eu-central-1`) | new key in TEST; cross-account rejected |

**Key-policy requirement (what "suitable" means for the policy):** the key policy must either delegate to the TEST account root principal (placeholder `<ACCOUNT-ROOT-PRINCIPAL>`, the account root form filled locally; `Action: kms:*` or the three actions) so that the founder's existing admin/apply IAM policy can grant them, or name the founder/apply role (placeholder `<FOUNDER-APPLY-ROLE-ARN>`) directly for **`kms:Decrypt`, `kms:GenerateDataKey`, `kms:DescribeKey`** on this key. No `kms:CreateGrant`, `PutKeyPolicy`, `ScheduleKeyDeletion` or `DisableKey` right is needed by the migration; no `*` principal; no other account. The AWS KMS key provider runs in the AWS SDK **outside** the `provider "aws"` `allowed_account_ids` guard, so identity check (1) and a successful `describe-key` are mandatory before any plan.

If any check fails and a **new key** is genuinely required, the founder-only creation sequence (after explicit approval of the USD 1.00/month key; this is a privileged, class D action, not run by an agent) is:

```bash
# founder, TEST account, eu-central-1, after approval
NEW_KEY_ID="$(aws kms create-key --region eu-central-1 \
  --description "OpenTofu client-side state and plan encryption (TEST provider-sites)" \
  --key-usage ENCRYPT_DECRYPT --key-spec SYMMETRIC_DEFAULT \
  --tags TagKey=ManagedBy,TagValue=opentofu TagKey=Env,TagValue=test \
  --query KeyMetadata.KeyId --output text)"
aws kms create-alias --region eu-central-1 --alias-name alias/kx-tofu-state --target-key-id "$NEW_KEY_ID"
aws kms enable-key-rotation --region eu-central-1 --key-id "$NEW_KEY_ID"
unset NEW_KEY_ID
# then repeat 1.2 (2)/(3) with --key-id alias/kx-tofu-state and require the same results
```

`create-key` without `--policy` gets the AWS default key policy (account root full access), which satisfies the delegation requirement; a founder-chosen narrower policy must still permit the sitting principal the three actions. `deletion_window_in_days` defaults to 30 (the bootstrap key sets 30 explicitly); keep 30. The created key id/ARN stays out of every repo file, record and chat; only the alias `alias/kx-tofu-state` goes into the committed config of PR A/B (section 2).

**What the committed block references:** only `kms_key_id = "alias/kiorex-tofu-state"` (preferred) or `"alias/kx-tofu-state"` (only after step 1.2 proves the first unusable and the new key exists), `region = "eu-central-1"`, `key_spec = "AES_256"` (OpenTofu data-key spec, as in the existing stack blocks). No key id, key ARN or account id is committed.

---

## 2. (b) Loading the current SSE-S3 state under encryption — the two configs

Stack file today: `infra/tofu/live/staging/frankfurt/provider-sites/versions.tf` — partial S3 backend (`encrypt = true`, `use_lockfile = true`), **no committed `encryption` block**; its comment says encryption is supplied via `TF_ENCRYPTION` (the old design; Q-448 showed the enforced env block fails on the plaintext state). `tofu init` is run with `-backend-config` for bucket/key/region.

Why a plain enforced block cannot load the current state: a plaintext state payload is not an encrypted envelope; with `state.enforced = true` and no unencrypted method, OpenTofu fails **before planning**:
`Error: error loading state: encountered unencrypted payload without unencrypted method configured` (Q-448 line 57 MEASURED; reproduced LAB-VERIFIED).

### 2.1 Commit 1 (PR A) — temporary migration config: fallback for the migration only

Add to `infra/tofu/live/staging/frankfurt/provider-sites/versions.tf` inside the existing `terraform { ... }` block (or an equivalent committed `encryption.tf` in the same stack directory; the Clinic stacks keep it in their backend file):

```hcl
  # OpenTofu client-side state + plan encryption (KMS), Q-616 Option A / Q-879.
  # MIGRATION CONFIG (PR A): the unencrypted fallback lets the existing SSE-S3 plaintext state be read
  # and rewritten once as ciphertext. state.enforced stays off until the fallback is removed in PR B.
  encryption {
    key_provider "aws_kms" "state" {
      kms_key_id = "alias/kiorex-tofu-state" # or alias/kx-tofu-state only if 1.2 proves the first unusable and the new key exists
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
- `plan { enforced = true }` is fine and good: every saved plan from now on is encrypted at rest with the same key (the edge saved plan will contain the signing key once the edge apply runs, so plan encryption matters as much as state encryption).
- The comment above the old `backend` block ("state and plan encryption is supplied through TF_ENCRYPTION") is replaced in the same commit by the committed-block wording; `TF_ENCRYPTION` must remain **unset** in the founder shell (`unset TF_ENCRYPTION`): the committed block is the only encryption source (env would conflict/override unpredictably).
- No provider, lock file, backend bucket/key or module change; `required_version >= 1.10.0` already covers encryption (1.13.9 used in the lab; actual founder `tofu version` recorded at the sitting).

### 2.2 Commit 2 (PR B) — final config, fallback removed (`state.enforced = true`)

```hcl
  # OpenTofu client-side state + plan encryption (KMS), Q-616 Option A / Q-879.
  encryption {
    key_provider "aws_kms" "state" {
      kms_key_id = "alias/kiorex-tofu-state"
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

Same shape as `kiorly-clinic/backend.tf`, prod `dns`, `agent-roles/versions.tf`. After this commit: no `unencrypted` method, no `fallback`, `state.enforced = true`; reading the encrypted state without the key fails closed (as it should). The `Warning: Unencrypted method configured` must be **absent** from every later plan/apply output.

### 2.3 What is written, and how the old SSE-S3 object relates

- The S3 backend still writes the state object with bucket-side encryption (`encrypt = true`; bucket default SSE-S3 `AES256` today). Client-side KMS encryption is **layered on top**: the object body becomes an OpenTofu encrypted envelope, not plaintext JSON. **LAB-VERIFIED** shape after the migration apply: a compact JSON object starting `{"serial":...,"lineage":...,"meta":{"key_provider.aws_kms.state":"..."},"encrypted_data":"..."}` (no plaintext `"resources"` array; resource count 0 in JSON is expected — do not print it beyond booleans).
- The migration apply writes a **new object version** (versioning on): the previous plaintext version remains as a non-current version until deleted or expired. Pre-edge it holds only the certificate/topic/alarms (no signing key). Section 3 covers deleting old versions after verification.
- Plan files: with `plan.enforced = true`, saved plans are encrypted; the **saved plan sha256 changes** after the migration because the file is newly encrypted (and carries a timestamp), so the pre-migration plan hash must not be reused as an equality check; equality is on the **addresses + actions + counts** (section 8).

---

## 3. (c) Protected backup of the plaintext state before the first write

**When:** step 1 of the sitting, before any plan/apply that can write state (the baseline plan may also be run before the backup only with `-lock=false` and writes nothing; the backup still comes first in the command order below).

**Where:** an object copy under a backup prefix of the same TEST state bucket, plus the founder's private working copy:

- `s3://<state-bucket>/backups/provider-sites/pre-kms-<UTC-stamp>.tfstate` (same bucket/account/region, public access blocked per Q-448, versioning on, SSE as the bucket default; no new bucket, no new policy, no new cost).
- A private local working copy `$PRIVATE_DIR/pre-kms.tfstate` (directory mode `0700`, `umask 077`) used for the sha256 and the restore; deleted at the end of the sitting after the hashes match.

```bash
export STATE_BUCKET="kx-tofu-state-<TEST-ACCOUNT-ID>-eu-central-1"
export STACK_KEY="staging/frankfurt/provider-sites/terraform.tfstate"
export STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
# (1) record the current object identity (names/length/time/version presence only)
aws s3api head-object --bucket "$STATE_BUCKET" --key "$STACK_KEY" \
  --query '{ContentLength:ContentLength,LastModified:LastModified,VersionId:VersionId}' --output json | tee "$PRIVATE_DIR/before.json"
# (2) download the exact current version to the private working copy and hash it (do NOT cat/print it)
VERSION_ID="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("VersionId",""))' "$PRIVATE_DIR/before.json")"
umask 077
aws s3api get-object --bucket "$STATE_BUCKET" --key "$STACK_KEY" ${VERSION_ID:+--version-id "$VERSION_ID"} \
  "$PRIVATE_DIR/pre-kms.tfstate" --query '{ContentLength:ContentLength,VersionId:VersionId}' --output json > "$PRIVATE_DIR/get.json"
shasum -a 256 "$PRIVATE_DIR/pre-kms.tfstate" | tee "$PRIVATE_DIR/pre-kms.sha256"
# (3) protect a copy in the bucket under the backup prefix (same server-side encryption as the bucket default)
aws s3api put-object --bucket "$STATE_BUCKET" --key "backups/provider-sites/pre-kms-$STAMP.tfstate" \
  --body "$PRIVATE_DIR/pre-kms.tfstate" --query '{ETag:ETag,VersionId:VersionId}' --output json | tee "$PRIVATE_DIR/backup-put.json"
# (4) confirm the backup object exists and its length equals the source (names/length only)
aws s3api head-object --bucket "$STATE_BUCKET" --key "backups/provider-sites/pre-kms-$STAMP.tfstate" \
  --query '{ContentLength:ContentLength,VersionId:VersionId}' --output json | tee "$PRIVATE_DIR/backup-head.json"
```

Expected: `before.json` has `ContentLength` > 0, a `LastModified`, and (versioning on) a non-empty `VersionId`; `get.json` returns the same `ContentLength`; `sha256` recorded; `put-object` returns an `ETag`/`VersionId`; `backup-head.json` length equals the source length. If `VersionId` is empty (versioning off — unexpected; Q-448/runbook say on), STOP and report the boolean only.

**Who can read it:** the same principals that can already read the state object — those the TEST state bucket policy allows `s3:GetObject` on `<state-bucket>/*` (the founder's TEST admin/SSO principal used for the sitting and any state-reading role); public access blocked; no agent role is granted anything by this plan; no copy goes into the repo, the mailbox, chat or a PR body. Content is pre-edge infrastructure metadata (certificate/topic/alarm ids, account/zone references) and holds **no signing key**; it is still treated as sensitive and never printed.

**Retention and deletion after verification:**

| Item | Retention | Deletion (founder only, after) |
|---|---|---|
| Backup object `backups/provider-sites/pre-kms-<stamp>.tfstate` | until (i) the encrypted state is verified (step 5: enforced config plan + checkers PASS), (ii) rollback verification is done or consciously waived (section 6), (iii) the first edge apply succeeds, plus a 7-day buffer | delete the backup object (record key + version + UTC time, no content); or keep until the item below is done |
| Old plaintext state version(s) of `staging/frankfurt/provider-sites/terraform.tfstate` (the recorded `VersionId`) | same trigger | delete by exact `--version-id` (never the current encrypted version) once the encrypted state is verified; if bucket lifecycle already expires non-current versions (check `get-bucket-lifecycle-configuration`; UNVERIFIED for this bucket) record the rule instead |
| Local private copy `$PRIVATE_DIR/pre-kms.tfstate` and other private outputs | sitting only | delete at the end of the sitting after hashes are recorded and checks pass; `rm -rf "$PRIVATE_DIR"` |
| Plan files `*.tfplan`, `show -json` outputs | sitting only (encrypted at rest by `plan.enforced`) | removed at the end; never under the repo |

Deletion of the backup and old plaintext versions is the final step, **never** before the encrypted state has been shown readable and the plan counts match. Old pre-edge plaintext versions contain no secret; still, no plaintext copy should outlive the migration longer than needed. The backup is deliberately **not** KMS-encrypted client-side (it is the rollback to plaintext); treat it as sensitive metadata.

---

## 4. (d) Key recovery and rotation

The encrypted state can be read only with the KMS key behind the committed alias. There is no agent-held recovery path; the recovery holder is the **founder** (TEST account administrator / break-glass root), and the coordinator holds this procedure text only (no credential).

| Scenario | Detection | Recovery (founder only) | Notes |
|---|---|---|---|
| Key deletion was scheduled | `aws kms describe-key --key-id alias/kiorex-tofu-state --query 'KeyMetadata.[KeyState,DeletionDate]'` shows `PendingDeletion` | `aws kms cancel-key-deletion --key-id alias/kiorex-tofu-state --region eu-central-1` inside the 30-day window; then confirm `KeyState=Enabled` | bootstrap sets `deletion_window_in_days = 30`; a new key uses 30 too; never let an agent or routine call `schedule-key-deletion`; check this before every plan if the key seems unusable |
| Key disabled | describe-key shows `Disabled` | `aws kms enable-key --key-id alias/kiorex-tofu-state --region eu-central-1` | founder admin action; record booleans/time |
| Key policy lockout (sitting principal denied) | `AccessDenied` on `describe-key`/`kms:Decrypt` | founder restores a working policy from the **TEST account root / break-glass** (`aws kms put-key-policy`), keeping the requirement in 1.2; no agent edits key policy | last resort; record statement-count/time only, never policy text |
| Alias removed or repointed | `describe-key --key-id alias/...` fails or returns a different key | `aws kms list-aliases`/`describe-key` identify the original key; restore the alias to the original key id (founder) | key id is not committed; the founder keeps it locally at the sitting; do not guess |
| Key material irrecoverably lost (deletion completed or origin failure) | `KMSInvalidStateException`/`NotFoundException`; state unreadable | **No recovery of the encrypted state.** If the edge apply has **not** run: restore the pre-migration plaintext backup (section 3/6), create/repoint a working key (new key approval applies), re-run the migration. If the edge apply **has** run: the edge resources (incl. the KVS key) are in the lost state; treat as a founder incident — unwind the 11 edge resources using the recorded apply/rollback procedure or import them into a fresh state; do not silently restore the pre-edge backup (it would forget the 11 and make the next plan 11 duplicate creates). | AWS KMS customer-managed keys with AWS-owned origin are durable and replicated; actual material loss is an account-level event, not an expected failure. Prevent by key policy + deletion window + rotation. |
| Automatic rotation | annual by AWS, transparent | none: OpenTofu decrypts with the key; rotation keeps old key material for decrypting existing ciphertext | `KeyRotationEnabled=True` is the requirement; no re-encryption of state is needed for automatic rotation. Do **not** manually rotate/replace the key as part of this task. |
| Compromise of the key | security incident | rotate/replace key (new approved key; needs a re-encryption/migration path not yet designed), and treat state contents as exposed | out of scope; founder decision |

**Who holds recovery:** founder only (TEST account root/break-glass administrator). The coordinator may hold this document; no agent role has `kms:Decrypt` on the state key (the existing `kiorly-test-tofu-apply-guard` still denies it, N2 in Q-732; unchanged by this plan). Do not add `kms:CreateKey`, `PutKeyPolicy`, `ScheduleKeyDeletion`, `DisableKey` or `EnableKey` to any agent role.

---

## 5. (i) The sitting step — privileged, founder-authenticated, inside SSO-1 or ADM-2

Text only; **no agent runs this**. Place it in the SSO-1 sequence immediately before the S10 edge apply (the Q-616 decision is an S10 prerequisite), or in ADM-2 if the coordinator schedules it there. Prerequisites: coordinator window open; PR A merged (commit 1 = migration config on `main` at the recorded SHA); TEST profile with MFA; no deploy/lock running (no `.tflock` and no deployment in progress); private dir `0700`; `unset TF_ENCRYPTION`; `tofu version` recorded (1.13.x expected, 1.13.9 used in the lab); working tree clean at the reviewed SHA.

```bash
# ---- 0. shell, private dir, identity, stack ----
export AWS_PROFILE="<founder-test-profile>"
export AWS_REGION="eu-central-1"
export PRIVATE_DIR="$(mktemp -d "${TMPDIR:-/tmp}/q879-private.XXXXXX")"
umask 077
unset TF_ENCRYPTION
aws sts get-caller-identity --query Account --output text          # must equal <TEST-ACCOUNT-ID>; do not paste
export REPO="<clinic-checkout>"
cd "$REPO/infra/tofu/live/staging/frankfurt/provider-sites"
export STATE_BUCKET="kx-tofu-state-<TEST-ACCOUNT-ID>-eu-central-1"
export STACK_KEY="staging/frankfurt/provider-sites/terraform.tfstate"
export TF_VAR_wildcard_zone_id="<wildcard-zone-id>"              # reviewed TEST zone id; from the runbook
export TF_VAR_origin_domain="sites-origin.test.kiorly.com"       # reviewed TEST origin host
export TF_VAR_origin_edge_secret="placeholder-not-a-secret"      # refresh-only never applies it; see note below
tofu init -input=false -backend-config="bucket=$STATE_BUCKET" -backend-config="key=$STACK_KEY" -backend-config="region=eu-central-1"

# ---- 1. preflight (read-only; booleans/counts only) ----
# 1.1 existing key: run the commands of section 1.2; record results, no ids/ARNs/policy text
# 1.2 state bucket + lock + versioning + lifecycle
aws s3api head-object --bucket "$STATE_BUCKET" --key "$STACK_KEY" --query '{ContentLength:ContentLength,LastModified:LastModified,VersionId:VersionId}' --output json
aws s3api head-object --bucket "$STATE_BUCKET" --key "$STACK_KEY.tflock" 2>&1 | tail -1   # expect NoSuchKey/404 -> no lock
aws s3api get-bucket-versioning --bucket "$STATE_BUCKET" --query Status --output text      # expect Enabled
aws s3api get-bucket-lifecycle-configuration --bucket "$STATE_BUCKET" --query 'Rules[?NoncurrentVersionExpiration].{Id:Id,Days:NoncurrentVersionExpiration.NoncurrentDays}' --output json 2>&1 | head -c 400   # record whether non-current expiry exists (rule Id/days only); an error name is recorded as such
# 1.3 state is plaintext JSON before the migration: download to the private dir, print only booleans/counts
aws s3api get-object --bucket "$STATE_BUCKET" --key "$STACK_KEY" "$PRIVATE_DIR/pre.tfstate" > "$PRIVATE_DIR/get-pre.json"
python3 - "$PRIVATE_DIR/pre.tfstate" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
print("version=%s serial=%s resources=%d encrypted_envelope=%s" % (d.get("version"), d.get("serial"), len(d.get("resources", [])), "encrypted_data" in d))
PY
shasum -a 256 "$PRIVATE_DIR/pre.tfstate"

# ---- 2. protected backup (section 3) ----
# run the four commands of section 3; record sha256, ContentLength and version presence; do not print state

# ---- 3. baseline plan under the migration config (fallback) -> pre.tfplan; no state write ----
tofu plan -input=false -no-color -lock=false -out="$PRIVATE_DIR/pre.tfplan" > "$PRIVATE_DIR/plan-pre.out" 2>&1; echo "plan_pre_rc=$?"
grep -E "^(Warning: Unencrypted method configured|Plan: [0-9]+ to add, [0-9]+ to change, [0-9]+ to destroy\.|No changes\.)" "$PRIVATE_DIR/plan-pre.out" | sort -u
tofu show -json "$PRIVATE_DIR/pre.tfplan" > "$PRIVATE_DIR/pre.plan.json"
node "$REPO/scripts/separation/provider-edge-plan-check.mjs" --plan-json "$PRIVATE_DIR/pre.plan.json" --plan-file "$PRIVATE_DIR/pre.tfplan"
node "$REPO/scripts/separation/s10-plan-check.mjs" --plan-json "$PRIVATE_DIR/pre.plan.json" --allow-placeholder
shasum -a 256 "$PRIVATE_DIR/pre.tfplan" "$PRIVATE_DIR/pre.plan.json"

# ---- 4. migration write (only write; refresh-only creates/applies NO pending resource) ----
tofu apply -refresh-only -auto-approve -input=false -no-color > "$PRIVATE_DIR/migrate.out" 2>&1; echo "migrate_rc=$?"
grep -E "^(Warning: Unencrypted method configured|No changes\.|OpenTofu has checked that the real remote objects|Apply complete! Resources: [0-9]+ added, [0-9]+ changed, [0-9]+ destroyed\.|Error:)" "$PRIVATE_DIR/migrate.out" | sort -u

# ---- 5. verify the encrypted state (names/lengths/hashes/booleans only) ----
aws s3api head-object --bucket "$STATE_BUCKET" --key "$STACK_KEY" --query '{ContentLength:ContentLength,LastModified:LastModified,VersionId:VersionId}' --output json | tee "$PRIVATE_DIR/after.json"
aws s3api get-object --bucket "$STATE_BUCKET" --key "$STACK_KEY" "$PRIVATE_DIR/post.tfstate" > "$PRIVATE_DIR/get-post.json"
shasum -a 256 "$PRIVATE_DIR/post.tfstate"
python3 - "$PRIVATE_DIR/post.tfstate" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
print("top_level_encrypted_envelope=%s has_meta=%s has_encrypted_data=%s has_resources_role=%s" % ("encrypted_data" in d, "meta" in d, "encrypted_data" in d, "resources" in d))
PY
aws s3api head-object --bucket "$STATE_BUCKET" --key "$STACK_KEY.tflock" 2>&1 | tail -1   # expect NoSuchKey/404 -> no lock

# ---- 6. after PR B (final enforced config) is merged: pull and verify again ----
git pull --ff-only
tofu plan -input=false -no-color -lock=false -out="$PRIVATE_DIR/post.tfplan" > "$PRIVATE_DIR/plan-post.out" 2>&1; echo "plan_post_rc=$?"
grep -E "^(Warning: Unencrypted method configured|Plan: [0-9]+ to add, [0-9]+ to change, [0-9]+ to destroy\.|No changes\.|Error:)" "$PRIVATE_DIR/plan-post.out" | sort -u
tofu show -json "$PRIVATE_DIR/post.tfplan" > "$PRIVATE_DIR/post.plan.json"
node "$REPO/scripts/separation/provider-edge-plan-check.mjs" --plan-json "$PRIVATE_DIR/post.plan.json" --plan-file "$PRIVATE_DIR/post.tfplan"
node "$REPO/scripts/separation/s10-plan-check.mjs" --plan-json "$PRIVATE_DIR/post.plan.json" --allow-placeholder
shasum -a 256 "$PRIVATE_DIR/post.tfplan" "$PRIVATE_DIR/post.plan.json"

# ---- 7. evidence + cleanup (after the recorded lines are posted names-only) ----
rm -rf "$PRIVATE_DIR"
unset TF_VAR_origin_edge_secret
```

Notes on the block:

- **`TF_VAR_origin_edge_secret`**: `origin_edge_secret` is a required sensitive variable, but every command here is `plan` or `apply -refresh-only`; no resource or output is applied, so a **placeholder** value satisfies validation and the real signing secret does not need to be read at all for the migration. If the founder prefers the real value (e.g. the S10 secret already exists), export it from Secrets Manager in the shell exactly as `FOUNDER_APPLY_COMMANDS.md` does and `unset` it afterwards; never put it on a command line, in a file, or in any record. The S10 edge apply later reads the real value as its runbook says.
- **`tofu apply -refresh-only` is deliberate.** A normal `tofu apply` would create the 11 pending edge resources during the migration. Refresh-only writes the state (and therefore performs the encryption migration) with `Resources: 0 added, 0 changed, 0 destroyed.` **LAB-VERIFIED**.
- **Lock:** the migration apply runs with the native S3 lock (`use_lockfile = true`) and **without `-lock=false`**, so a concurrent writer is refused; the coordinator window and the preflight lock check mean no other run should be active. Plans use `-lock=false` so the state object is not touched; verify `.tflock` is absent before and after (section 5 table).
- **Plan counts**: with the migration config (fallback) and with the final enforced config, the full stack plan is the pending edge plan (`Plan: 11 to add, 0 to change, 0 to destroy.` on the real state; Q-448 MEASURED). On the final enforced config, the `Warning: Unencrypted method configured` line must **not** appear.
- **Checker inputs**: `s10-plan-check.mjs` currently prints its allowlist status (`PLACEHOLDER`); `--allow-placeholder` is required for exit 0 until Q-791's reconcile replaces it with a `REVIEWED` allowlist. `provider-edge-plan-check.mjs` prints its PASS line with the plan sha256 (section 8).
- The `tofu init` in step 0 is needed once for the backend config; the encryption block is read from the configuration at plan/apply (no re-init needed when it changes). If the founder already ran `tofu init` earlier in the S10 session, re-running it is harmless and re-asserts the backend.
- **Rollback for a failed migration** is section 6; do not continue to step 6 if step 4 failed or the state does not read as an encrypted envelope.

### 5.1 Expected results (the exact lines and markers to record)

| Step | Command marker | Expected (rc and exact lines / booleans) | If not |
|---|---|---|---|
| 0 | `tofu version` | `OpenTofu v1.13.x` (1.13.9 used in the lab) | record exact version; older than 1.10 has no encryption block — STOP |
| 1.2 | `head-object` state / lock | state object present with `ContentLength`, `VersionId`; lock key returns `NoSuchKey`/404 | lock present: STOP, another run is working; versioning off: STOP |
| 1.3 | private inspect | `version=4 serial=<n> resources=5 encrypted_envelope=False`; sha256 recorded (5 = Q-448 baseline; any other count: STOP and reconcile) | `encrypted_envelope=True` already: STOP and reconcile with the coordinator (someone migrated) |
| 2 | backup | backup object returned `ETag`/`VersionId`; same `ContentLength`; sha256 recorded | retry once; no migration until backup exists |
| 3 | baseline plan | rc=0; `Warning: Unencrypted method configured`; `Plan: 11 to add, 0 to change, 0 to destroy.`; PR 1025 PASS line (11 creates, its plan sha256); PR 1039 `PASS` (11 addresses in the review-allowlist; 0 update/delete/replace) | any update/delete/replace, or counts ≠ 11/0/0: STOP, do not migrate |
| 4 | migration apply (native S3 lock via `use_lockfile`; no concurrent deploy; `.tflock` absent after) | rc=0; **`Warning: Unencrypted method configured`**; **`No changes. Your infrastructure still matches the configuration.`**; **`OpenTofu has checked that the real remote objects still match the result of your most recent changes, and found no differences.`**; **`Apply complete! Resources: 0 added, 0 changed, 0 destroyed.`**; no `Error:` lines | any error: state may still be plaintext; go to rollback (section 6), do not continue |
| 5 | state after | new `VersionId` (different from `before.json`), new `LastModified`; `top_level_encrypted_envelope=True has_meta=True has_encrypted_data=True has_resources_role=False`; sha256 differs from backup; lock 404 | envelope false: STOP; treat as failed migration (rollback) |
| 6 | enforced plan | rc=0; **no** `Warning: Unencrypted method configured`; `Plan: 11 to add, 0 to change, 0 to destroy.`; PR 1025 PASS; PR 1039 PASS; record pre/post plan hashes | warning present → PR B not in the tree; error → key access/setting wrong; rollback only if needed |
| 7 | cleanup | `$PRIVATE_DIR` removed; `git status --short` clean; no `*.tfstate`/`*.tfplan` under the repo | remove strays |

Exact wording of the multiline `OpenTofu has checked ...` sentence and the warning block is from OpenTofu 1.13.9 (LAB-VERIFIED); a different patch version may wrap the sentence differently — match on the markers **`No changes. Your infrastructure still matches the configuration.`** and **`Apply complete! Resources: 0 added, 0 changed, 0 destroyed.`** and record the actual lines.

---

## 6. (e) Rollback verification (restore the backup, unset encryption, plan shows no changes)

Rollback is **before the edge apply only**. The pre-migration backup does not contain the 11 edge resources; restoring it after the edge apply would forget them and make the next plan 11 duplicate creates — never do that (the post-apply rollback is the separate ordered rollback of `FOUNDER_APPLY_COMMANDS.md`).

**Trigger:** the migration apply or the step-5/6 verification failed or the state is not readable as an encrypted envelope.

```bash
# founder, same shell, same TEST profile; PRIVATE_DIR still exists
export AWS_PROFILE="<founder-test-profile>"; export AWS_REGION="eu-central-1"; unset TF_ENCRYPTION
export REPO="<clinic-checkout>"; cd "$REPO/infra/tofu/live/staging/frankfurt/provider-sites"
# (1) restore the recorded plaintext backup over the state key (a new version; never overwrite only)
aws s3api put-object --bucket "$STATE_BUCKET" --key "$STACK_KEY" --body "$PRIVATE_DIR/pre-kms.tfstate" \
  --query '{ETag:ETag,VersionId:VersionId}' --output json
# (2) unset encryption: revert the working tree to the commit before PR A (no encryption block, no fallback)
git checkout <pre-PR-A-main-sha> -- infra/tofu/live/staging/frankfurt/provider-sites/versions.tf
# (3) read the plaintext state back with the unencrypted config; 0 changes on the existing objects
tofu plan -refresh-only -input=false -no-color -lock=false > "$PRIVATE_DIR/rollback.out" 2>&1; echo "rollback_rc=$?"
grep -vE '^$' "$PRIVATE_DIR/rollback.out" | grep -E "Refreshing state|No changes\.|OpenTofu has checked|found no differences|Error:" | head -12
# (4) full plan must equal the pre-migration baseline (the 11 pending adds are unchanged)
tofu plan -input=false -no-color -lock=false > "$PRIVATE_DIR/rollback-full.out" 2>&1; echo "rollback_full_rc=$?"
grep -E "Plan: [0-9]+ to add, [0-9]+ to change, [0-9]+ to destroy\." "$PRIVATE_DIR/rollback-full.out" | tail -1
# (5) state object is the plaintext backup again: hashes match, no lock
aws s3api get-object --bucket "$STATE_BUCKET" --key "$STACK_KEY" "$PRIVATE_DIR/restored.tfstate" > /dev/null
shasum -a 256 "$PRIVATE_DIR/restored.tfstate" "$PRIVATE_DIR/pre-kms.tfstate"
aws s3api head-object --bucket "$STATE_BUCKET" --key "$STACK_KEY.tflock" 2>&1 | tail -1   # expect NoSuchKey/404
```

**Exact expected lines** (LAB-VERIFIED on OpenTofu 1.13.9 synthetic; the real run prints the 5 existing addresses in the `Refreshing state...` lines, which are filtered out of the record):

- rc=0 for the refresh-only plan.
- `No changes. Your infrastructure still matches the configuration.`
- `OpenTofu has checked that the real remote objects still match the result of your most recent changes, and found no differences.`
- No `Warning: Unencrypted method configured` (the encryption block is removed) and no `Error:` line.
- Then, for the full plan on the same pre-migration configuration: `Plan: 11 to add, 0 to change, 0 to destroy.` — the **same** counts as the pre-migration baseline (0 changes **compared to the pre-migration baseline**; the 11 pending edge creates are still pending, so a literal full plan cannot say `0 to add` before the edge apply — see section 8).
- State object: `shasum -a 256` of the restored object equals the recorded `pre-kms.sha256`; no `.tflock`.

If the restore itself fails (wrong profile/bucket), STOP and report the exact error line (no state content). A restore creates a new object version; the encrypted version stays in version history — after a successful rollback, record the new state `VersionId` and treat the old encrypted version as a discarded artifact (do not delete the restored plaintext version).

---

## 7. (f) Removing the temporary fallback as a second reviewed commit

The change lands as **two reviewed config states**, so the unencrypted method exists on `main` for exactly the migration window and never afterwards:

| Stage | Config | PR / commit | Merge order |
|---|---|---|---|
| A | `versions.tf` with the migration block of section 2.1: `key_provider "aws_kms" "state"`, `method "unencrypted" "migrate" {}`, `method "aes_gcm" "default"`, `state { method; fallback { method = method.unencrypted.migrate } }`, `plan { method; enforced = true }`; comment changed from `TF_ENCRYPTION` to the committed block | **PR A / commit 1**, non-author review (risk 4; docs+config only; no key/state/apply) | merged before the sitting |
| Sitting | migration (`apply -refresh-only`) + verification | founder, coordinator window | — |
| B | `versions.tf` with the final block of section 2.2: no `unencrypted` method, no `fallback`, `state { method; enforced = true }`, `plan { method; enforced = true }`; this commit also updates `FOUNDER_APPLY_COMMANDS.md` F9 (state now migrated; remove the "decide before" wording; add the migration pointer), `Q616_PROVIDER_SITES_STATE_PROTECTION_DECISION_2026-12-30.md` status (DECIDED Option A / migrated — forward-only note) and the Q-616/Q-879 queue rows | **PR B / commit 2**, non-author review (risk 4) | merged only after the encrypted state verified (step 5/6). If the sitting needs the final config before PR B merges, run step 6 from the **reviewed PR B head SHA** and record it; merge PR B with no further stack change |
| Guard (optional, recommended in PR B) | a tiny offline test (e.g. next to the existing checker tests) that reads `provider-sites/versions.tf` and asserts: an `encryption` block with `key_provider "aws_kms"`, `alias/kiorex-tofu-state` (or `alias/kx-tofu-state`), `aes_gcm`, `state.enforced = true`, `plan.enforced = true`, and **no** `unencrypted`/`fallback` | included in PR B | keeps a later edit from reintroducing the fallback |

The second commit is not optional and is not folded into the migration commit: the fallback is the one thing that lets plaintext state be read, and it must be removed with its own review after the state is proven encrypted. Do not leave PR A as the final state of `main`.

---

## 8. (g) Zero unintended infrastructure changes

**Before the migration** (on the PR A config; fallback reads plaintext): save `pre.tfplan` and `pre.plan.json` as in section 5 step 3. Expected:
- `Plan: 11 to add, 0 to change, 0 to destroy.`
- `provider-edge-plan-check.mjs`: PASS line (`PASS provider-edge plan: 11 add, 0 change, 0 destroy, only ...; plan-sha256=<64 hex>` — exact wording from the script; record it).
- `s10-plan-check.mjs --allow-placeholder`: `PASS` (R1 no delete/replace; R2 11 addresses+types in the allowlist; R3 no IAM/KMS/bucket-policy changes; R4 actions create/no-op/read; R5 plan complete); prints add/change/destroy and input sha256.

**After the migration** (on the PR B enforced config): save `post.tfplan` and `post.plan.json` as in section 5 step 6; run both checkers again. Expected:
- `Plan: 11 to add, 0 to change, 0 to destroy.` with the **same 11 addresses and actions** as `pre.plan.json` and the same 5 no-op resources; **0 addresses added, 0 changed, 0 destroyed between the two plans**.
- Both checkers PASS; PR 1025 expects exactly the 11 creates; PR 1039 expects the allowlisted 11 creates and no update/delete/replace.
- The saved plan sha256 **differs** between pre and post (the plan file is encrypted under `plan.enforced` and has a fresh timestamp); record both hashes and compare addresses/actions, not the hashes.
- The migration apply itself printed `Apply complete! Resources: 0 added, 0 changed, 0 destroyed.` (section 5 table).
- A refresh-only plan after migration shows `No changes. Your infrastructure still matches the configuration.` — that is a readability/consistency check, not a checker input: `s10-plan-check.mjs` returns `INVALID ... plan JSON has no resource_changes array` for a 0-change refresh-only plan (LAB-VERIFIED), so the "saved plan + PR 1039 checker" pair is the 11-add edge plan.

**Reading of the 0/0/0 wording — please confirm in review:** item (g) says "the saved plan after migration shows 0 add, 0 change, 0 destroy and the checker from PR 1039 stays green". With the edge apply still pending, the full saved plan necessarily shows the **11 intended creates** (that is the plan the PR 1039 checker allowlists). The migration introduces **0** resource changes: `Apply complete! Resources: 0 added, 0 changed, 0 destroyed.`, pre-vs-post plan delta 0/0/0, and a refresh-only plan says `No changes...`. This document does not claim a 0-create full plan; if the founder intended a literal `Plan: 0 to add, 0 to change, 0 to destroy.` before the edge apply, that is mutually exclusive with "the checker from PR 1039 stays green" on that same plan and needs a one-line clarification (no plan is fabricated). The safe property — **no resource is created, changed or destroyed by the migration; the checked edge plan is unchanged** — is what steps 3–6 prove.

**Plan sha256 recorded in the ANSWER (now):** the sha256 of this plan document and the PR head SHA; the saved-plan sha256 values (`pre.tfplan`, `post.tfplan`, `post.plan.json`) do not exist until the founder sitting and are recorded in the sitting's evidence (section 9), never invented here.

---

## 9. (h) Output hygiene

No state contents, secrets or keys in any log, chat, mailbox, PR body, commit or repo file. Rules for every command in this plan:

1. `umask 077`, private work dir `$PRIVATE_DIR` (0700, under `$TMPDIR`, never inside the repo); raw output (plan/apply/refresh, `tofu show -json`, state downloads, key policy) goes to files there, never to the terminal unfiltered.
2. Print only: exit codes; sha256 values; byte counts; booleans (`encrypted_envelope=`, `has_encrypted_data=`); plan counts; checker PASS lines and hashes; `VersionId` **presence** (do not paste `VersionId`/`ETag` values into public records — they are harmless-looking but stay local; record presence only).
3. Never print/paste: the state JSON or any field of it, `tofu show` output, plan values, `origin_edge_secret` or any secret, the key policy text, the key id or ARN, the account id, zone id, instance ids, or the founder profile name (keep `<founder-test-profile>` a placeholder).
4. No `cat`/`head`/`jq` on `*.tfstate`, `*.tfplan` beyond the boolean/count scripts shown; no debug/verbose flags; no `TF_LOG`.
5. `tofu apply`/`plan` output is captured to `$PRIVATE_DIR/*.out` and only the filtered marker lines are shown. The `Refreshing state... [id=...]` lines are **not** recorded.
6. `TF_VAR_origin_edge_secret` for the refresh-only run is the explicit placeholder `placeholder-not-a-secret` (no real secret read); if the founder uses the real value, it is exported in the shell only and `unset` afterwards, never on a command line or in a file.
7. The commits add only `versions.tf` (+ runbook/doc text in PR B); `git status --short` before commit shows no state/plan/backup files under the repo; check `git status --short --ignored | grep -E 'tfstate|tfplan'` is empty before and after.
8. At the end of the sitting: record the evidence block (below) in the mailbox/sitting record, `rm -rf "$PRIVATE_DIR"`, unset variables, no `TF_ENCRYPTION` left set.

**Evidence block to record (names/hashes/counts/booleans only):** `plan_pre_rc`, `plan_post_rc`, `migrate_rc`, `rollback_rc`; `plan counts pre=11/0/0 post=11/0/0 delta=0/0/0`; `pre.tfplan sha256`, `post.tfplan sha256`, `pre.plan.json sha256`, `post.plan.json sha256`; PR 1025 / PR 1039 verdict lines; backup `sha256` and `ContentLength`; migrated state `sha256` and `ContentLength`; `VersionId` presence booleans before/after; `encrypted_envelope=True`; `lock_absent=True`; key preflight booleans (`exists`, `enabled`, `customer_managed`, `symmetric`, `rotation_enabled`, `policy_allows`); whether the existing alias was reused or a new key was created (and its approval reference); `backup_deleted`, `old_plaintext_versions_deleted` (boolean/time). No values.

---

## 10. Cost (ESTIMATE; list prices, not billing; no billing read)

| Scenario | Fixed | Requests (ESTIMATE) | Total per month (ESTIMATE) |
|---|---|---|---|
| **Reuse** `alias/kiorex-tofu-state` (first choice; proven by step 0) | USD 0.00 (existing key) | OpenTofu KMS calls (GenerateDataKey, Decrypt, DescribeKey) for a handful of plans/applies: well under 1,000 calls; even 1,000 calls at ~USD 0.03 per 10,000 = ~USD 0.003, and the free-tier request allowance covers this volume | **≤ USD 0.10/month** (effectively USD 0.00–0.10; reserve for requests) |
| **New key required** (only if step 0 proves no suitable existing key; needs explicit founder approval) | 1 customer-managed key × USD 1.00/month = **USD 1.00** | same as above: ≤ USD 0.10/month reserved | **≤ USD 1.10/month** — at the cap |
| Engineering | one reviewed config PR (A), one reviewed cleanup PR (B), one founder sitting (~0.5 day) | — | no paid infrastructure |
| Backup | same state bucket, negligible storage; no new bucket/policy | — | USD 0.00 |

No new paid service, no new bucket, no NAT, no third-party tool. If the existing alias exists and passes step 0, the resource-specific cost of the change is effectively **USD 0.00/month**; the USD 1.10/month cap applies only to the new-key branch. Creating a key without the founder's approval is not permitted. This matches Q-616's cost note and the founder decision ("reuse an existing suitable key first; a new key only if required").

---

## 11. What is still UNVERIFIED (to be measured at the sitting; no agent call)

| Item | Label | How it is settled |
|---|---|---|
| `alias/kiorex-tofu-state` exists in the TEST account, is customer-managed symmetric, enabled, rotation on | UNVERIFIED | section 1.2 (read-only); if absent → new key branch (founder approval) |
| Key policy allows the founder/apply principal `kms:Decrypt`, `kms:GenerateDataKey`, `kms:DescribeKey` | UNVERIFIED | section 1.2 (3) + actual plan; if denied → separate narrow IAM/key-policy action, never an agent role |
| The founder TEST profile can read/write the state object and list versions | UNVERIFIED (Q-448 used a read-only profile) | section 5 step 1/2; STOP if AccessDenied |
| Bucket versioning on and whether non-current expiry exists on the TEST state bucket | UNVERIFIED | `get-bucket-versioning` / `get-bucket-lifecycle-configuration` in step 1.2 |
| Real plan/apply output strings and the saved-plan sha256s | UNVERIFIED (lab is synthetic, 1.13.9) | section 5 steps 3/4/6; record actual marker lines |
| Whether the state bucket policy permits per-object SSE-KMS on the backup | UNVERIFIED (backup inherits bucket default SSE-S3; optional KMS on the backup is not required) | record the bucket default; no bucket policy change in this plan |

LAB-VERIFIED facts (OpenTofu 1.13.9, synthetic local backend, `pbkdf2` key provider): the migration block shape; plaintext state read via `fallback`; `enforced = true` + fallback rejected (`Error: Unencrypted method is forbidden`); `apply -refresh-only` rewrites to the encrypted envelope with `Resources: 0 added, 0 changed, 0 destroyed.` and does not apply pending creates; enforced plan after the fallback removal; `No changes...` refresh-only output; rollback outputs; PR 1039's checker requires a `resource_changes` array.

## 12. Review and done

- Docs PR (this file only, risk 4) with a **non-author APPROVE at the head SHA** (kimi or claude-independent-reviewer), then coordinator merge. No merge by the author.
- **Plan sha256 recorded in the ANSWER:** sha256 of this file at the reviewed head + head SHA (both in the ANSWER).
- Reviewer questions to settle in the PR (not blockers if the reviewer accepts the stated reading):
  1. Confirm the 0/0/0 reading in section 8 (migration apply 0/0/0 + pre-vs-post plan delta 0/0/0 + the 11-add checked plan unchanged; a literal 0-create full saved plan cannot coexist with the pending edge apply and the PR 1039 checker).
  2. Confirm the key reuse-first branch and the new-key fallback (`alias/kx-tofu-state`, founder approval, ≤ USD 1.10/month).
  3. Confirm commit 2's scope (fallback removal + F9/Q-616 wording + optional config-guard test).
  4. Confirm that the pre-migration backup is S3-server-side encrypted only and that its `sha256`/counts are the only recorded evidence.
- Implementation after this plan: PR A (migration config) → sitting → PR B (final config + wording) → edge apply per its own runbook and checkers (unchanged). Q-616 stays OPEN until the sitting succeeds; nothing here is MET.
