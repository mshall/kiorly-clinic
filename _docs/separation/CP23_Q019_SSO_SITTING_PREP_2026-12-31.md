# CP-23 steps 2 and 3 and Q-019: preparation for the one founder SSO sitting (31 Dec 2026)

Status of the sitting: **NOT READY**. Docs only. No AWS call, no MFA, no apply, no credential was used or is written here. Evidence labels: CODE-READ (repo at `origin/main`), MEASURED-EARLIER (cited, not re-measured), UNVERIFIED. Sources: `AH_C2_MATRIX_2026-12-31.md` section 3 item 4, `FOUNDER_ACTION_CHECKLIST_2026-12-30.md` items 6 and 7, `B1_B4_WINDOW_READINESS_2026-12-31.md` sections 2 and 4, Q-019, Q-436, Q-732 rows, mailbox BLOCKER `20261230T0336Z` and ruling `20261230T0338Z`, and `infra/tofu/live/staging/frankfurt/agent-roles/*.tf`.

## 1. What the apply must show (CODE-DERIVED)

Basis: the agent-roles state object was last written 26 Dec 2026 10:16Z (MEASURED-EARLIER by deepseek in Q-732). Every document file added, and every embedded script, SQL file or pinned library changed after that time, is pending. No `.tf` file other than documents was touched after it (`main.tf` unchanged, so no IAM role or policy change is expected).

**Expected plan: 14 add, 14 change (in place), 0 destroy, 28 documents, all type `aws_ssm_document`.** Nothing else.

### 1a. Add (14), new files after the state write
| Document name | Resource | File |
|---|---|---|
| `kiorly-test-marketplace-split-rolesplit` | `marketplace_split_rolesplit` | `marketplacesplit-roles.tf` |
| `kiorly-test-marketplace-split-rolecheck` | `marketplace_split_rolecheck` | `marketplacesplit-roles.tf` |
| `kiorly-test-marketplace-split-b1-rollback` | `marketplace_split_b1_rollback` | `marketplacesplit-b1-rollback.tf` |
| `kiorly-test-marketplace-split-b2-install` | `marketplace_split_b2_install` | `marketplacesplit-b2.tf` |
| `kiorly-test-marketplace-split-b2-copy` | `marketplace_split_b2_copy` | `marketplacesplit-b2.tf` |
| `kiorly-test-marketplace-split-b2-verify` | `marketplace_split_b2_verify` | `marketplacesplit-b2.tf` |
| `kiorly-test-marketplace-split-switch-snapshot` | `marketplace_split_switch_snapshot` | `marketplacesplit-switch.tf` |
| `kiorly-test-marketplace-split-switch-freeze` | `marketplace_split_switch_freeze` | `marketplacesplit-switch.tf` |
| `kiorly-test-marketplace-split-switch-write-env` | `marketplace_split_switch_write_env` | `marketplacesplit-switch.tf` |
| `kiorly-test-marketplace-split-switch-remove-env` | `marketplace_split_switch_remove_env` | `marketplacesplit-switch.tf` |
| `kiorly-test-marketplace-split-switch-verify` | `marketplace_split_switch_verify` | `marketplacesplit-switch.tf` |
| `kiorly-test-marketplace-split-restore-drill` | `marketplace_split_restore_drill` | `marketplacesplit-drill.tf` |
| `kiorly-test-platform-split-rolesplit` | `platform_split_rolesplit` | `platformsplit-roles.tf` |
| `kiorly-test-platform-split-migrate` | `platform_split_migrate` | `platformsplit-migrate.tf` |

12 Marketplace plus 2 platform documents.

### 1b. Change in place (14), embedded content changed after the state write
| Resource | Why it changes |
|---|---|
| `db_split_read` | Q-360 `tables`, `growthcheck`, Q-375 `uploads`, Q-751 `specialtycounts` and `specialtycolumns` views, `platform` name allowlist |
| `provider_split_rolesplit`, `provider_split_rolecheck` | Q-436 revoke (apply.sql, reverse.sql, check.sh `j09` 42501 and `r27`), D1/D2 grants |
| `provider_split_parity`, `provider_split_restart`, `provider_split_logs_outbox` | shared `sw2_lib` changed (Q-029), parity script re-pinned (Q-361 error path) |
| `provider_split_p5`, `provider_split_mpenv` | `sw2_lib` and `p5-run.sh` changed (W602, W689 pin) |
| `provider_split_p5a` | p5a script and `.tf` changed (Q-322, Q-410) |
| `provider_split_switch_preflight`, `_freeze`, `_write_env`, `_remove_env`, `_verify` | `sw2_lib` changed (Q-029, #843) |

The Q-732 "only 2 in-place updates" expectation is a subset of this list. The `ExpiresReview` default tag follows `TF_VAR_review_date`: a changed date alters tags on every managed resource, so an untargeted plan shows IAM changes. Use the targeted plan below and the checker; reuse the previous review date if the founder knows it.

### 1c. Stale expectations to retire
- "1 add / 0 change / 0 destroy" (MFA readiness pack, checklist correction 5, `B1_B4_WINDOW_READINESS` section 5 row 3) covers only `platform_split_rolesplit`. Use 14 / 14 / 0.
- Two documents are fail-closed by zero pins (`mp_b2_install_sha`, `pk_migrate_sha`): they are created now, inert, and need a later in-place update after the real pins exist (B2 install image). Not part of this plan.

UNVERIFIED: the split into add and change assumes the live state matches the 26 Dec state write. The plan is the only authority; any other count is a STOP and this table is re-derived, never overridden.
### 1d. Document-name prefixes (gap 2; CODE-READ at this head)

Every `name` attribute of the 28 pending documents was read from the `.tf` files in `infra/tofu/live/staging/frankfurt/agent-roles/`:

- **14 new documents match the two T-11 patterns** checked in item 6: 12 `kiorly-test-marketplace-split-*` (`kiorly-test-marketplace-split-rolesplit`, `-rolecheck`, `-b1-rollback`, `-b2-install`, `-b2-copy`, `-b2-verify`, `-switch-snapshot`, `-switch-freeze`, `-switch-write-env`, `-switch-remove-env`, `-switch-verify`, `-restore-drill`) and 2 `kiorly-test-platform-split-*` (`kiorly-test-platform-split-rolesplit`, `kiorly-test-platform-split-migrate`).
- **14 existing documents do NOT match those two patterns** (by design): 13 `kiorly-test-provider-split-*` (`-rolesplit`, `-rolecheck`, `-parity`, `-restart`, `-logs-outbox`, `-p5`, `-mpenv`, `-p5a`, `-switch-preflight`, `-switch-freeze`, `-switch-write-env`, `-switch-remove-env`, `-switch-verify`) and 1 `kiorly-test-db-split-read`.

So the item-6 prefix answer only gates the 14 new documents: T-11 already runs the provider-split documents under its existing `kiorly-test-provider-split-*` prefix, and `kiorly-test-db-split-read` belongs to T-08 (`kiorly-test-db-split-*`). The "28 of 28 match one of the two prefixes" wording in ORDER `20261230T0940Z` is inaccurate: **14 of 28 match, 14 of 28 are outside the two patterns by design.** No code change is requested by this check.


## 2. Saved-plan checker (b)

`scripts/separation/agent-roles-plan-check.mjs` plus test (12 tests pass offline), **draft PR 1037, branch `claude/cp23-plan-checker`, never merge without independent non-Claude review (risk 3)**. It follows `provider-edge-plan-check.mjs` (Q-736). Reads only `tofu show -json` output and the plan file sha256; prints names, actions and key names, never values.

STOP (exit 1) on: any delete or replace; any create or update outside the 28 names; any non-document change (IAM, KMS, bucket policy, SNS, association: labelled `POLICY_CHANGE` or `OUTSIDE_SET`); import or moved state; errored, incomplete or deferred plan; add or change count not 14 / 14. PASS (exit 0) prints `14 add, 14 change (in place), 0 destroy, only aws_ssm_document`. `--loose-counts` relaxes only the count. `--print-targets` prints the 28 `-target=` flags.

Until PR 1037 is reviewed and merged the checker is a reviewed-code gap: the sitting must not apply on the unreviewed script alone.

## 3. Q-019 host read request (c)

| Field | Value |
|---|---|
| Question | Does the TEST host fit the dormant `platform-marketplace` container (cap 640 MiB)? Floor 1,024 MiB `MemAvailable` before start (O2 pre-switch) |
| Role | `kiorly-test-provider-split` (T-11), session name prefix `kx-psplit-`, 1 h, human-started through the founder SSO (`ACCESS_MODEL.md`) |
| Document | `kiorly-test-provider-split-read`, parameter `view=host` (read only, no row data); exists today (created 25 Dec, unchanged since) |
| Value to record | `mem_available_mb` from the line `mem_total_mb=... mem_available_mb=...` (CODE-READ: `free -m` available column, which is `MemAvailable` in MB). Also keep `load=` and `root free_gib=` lines |
| Not provided by the document | per-container `memory.current` and OOM counters (the C11 note and B1 doc name them, the code does not print them). Say so; do not claim them |
| Recorded in | one mailbox ANSWER by the coordinator, with head SHA, UTC time, `mem_available_mb`, evidence label `TEST_RUNTIME_VERIFIED`, then a Q-019 row update. No instance id, account id or hostnames beyond the label `kx-test-host-0` |
| Staleness | a reading from another day is stale; take it in the window it serves (before B3 step 5) |
| Decision rule | at least 1,024: no change. Less: coordinator picks 2 GiB swap file (`_docs/agent-knowledge/w668.md`) or idle-stop. Larger host is founder-only (about 30 USD/month, financial commitment) |

## 4. One-page run sheet for the founder (d)

All commands below are **founder-run, in the founder's own terminal. Nothing is run by an agent.** Never paste or screenshot credentials, codes, account ids or policy text into chat. Placeholders in angle brackets are filled from the private notes.

**Before you sit (agents must show READY evidence for each, else do not start)**
1. PR 1037 reviewed and merged (checker). 2. Coordinator ruling: founder applies (Q-732 option C). 3. Window grant CP-03 recorded in the mailbox. 4. Host deploy lock free and at least 12 GiB free (checklist predicate). 5. A checkout of Clinic `origin/main` at the head SHA the coordinator names in the grant.

**Step 0, start the session** (profile name from your SSO setup; region `eu-central-1`)
```
aws sso login --profile <founder-sso-profile>
export AWS_PROFILE=<founder-sso-profile> AWS_REGION=eu-central-1
aws sts get-caller-identity --query Arn --output text
```
Expected: your SSO role ARN. Save: nothing. If the login asks for MFA, note that in your reply (UNVERIFIED today).

**Step 1 (gap 5), prove the founder SSO profile can read the state and decrypt it (read only; NEW).** In the same session:
```
aws s3api head-object --bucket kiorex-tofu-state-staging-euc1 --key staging/frankfurt/agent-roles/terraform.tfstate --query '{ContentLength:ContentLength,LastModified:LastModified,VersionId:VersionId}' --output json
```
Expected: HTTP 200 with `ContentLength`, `LastModified` (and `VersionId` if the bucket is versioned). The plan step below then proves state read + KMS decrypt (`tofu init`) and lock access (`tofu plan`); expected `init` exit 0 and `plan` exit 0 producing the saved plan, then the checker PASS 14 add / 14 change / 0 destroy. **Stop rule: any AccessDenied or other error before the plan completes = STOP, change nothing.** Never retry with the agent apply role (`kiorly-test-tofu-apply`) or the admin/default profile. Writing the state and `kms:GenerateDataKey` are proven only by the apply itself; if the apply is denied on write or `GenerateDataKey`, stop and report — Terraform fails at the first refused call, and no partial write is claimed. Record: the `head-object` values, `init` exit code, plan exit code and checker line.

**Step 2 (item 6), prefix check: read only.** Open the private T-11 policy files in `$TF_VAR_policy_dir` (the files for T-11 / W547). Answer in chat one line: `prefix covers` or `prefix does not cover`, for BOTH `kiorly-test-platform-split-*` and `kiorly-test-marketplace-split-*`. (These two patterns cover the 14 new documents listed in section 1d; the other 14 pending documents are existing provider-split and db-split documents outside these patterns.) Evidence: that line, recorded by the coordinator. If "does not cover": stop here, nothing else runs, B1 stays closed.

**Step 2b (P2 statement-logging read; read only; NEW; run before the apply).** T-11 cannot run `AWS-RunShellScript` (its policy is confined to its own documents; N4 of `Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md`), so run this with the founder's own SSO identity in the same session. It reads only `pg_settings` / `pg_extension`; no setting is changed.
```
export TEST_HOST_ID=<TEST-HOST-INSTANCE-ID>
Q="select name||'|'||setting||'|'||source from pg_settings where name in ('log_statement','log_min_duration_statement','logging_collector','log_duration','log_connections','log_disconnections','log_destination','log_directory','shared_preload_libraries') order by name; select 'pgaudit_extension|'||count(*) from pg_extension where extname='pgaudit'; select 'pgaudit_setting|'||count(*) from pg_settings where name like 'pgaudit%';"
CMD="docker exec -i kx-test-postgres-1 psql -U postgres -d postgres -X -A -t -F '|' -c \"$Q\""
CID=$(aws ssm send-command --region eu-central-1 --document-name AWS-RunShellScript --instance-ids "$TEST_HOST_ID" --parameters "$(jq -cn --arg c "$CMD" '{commands: [$c]}')" --query 'Command.CommandId' --output text)
aws ssm get-command-invocation --region eu-central-1 --command-id "$CID" --instance-id "$TEST_HOST_ID" --query '[Status,StandardOutputContent,StandardErrorContent]' --output text
```
Expected: `Status=Success` and these lines (ordered by name; `source` may read `default` or `configuration file`):
```
log_connections|off|default
log_directory|log|default
log_disconnections|off|default
log_destination|stderr|default
log_duration|off|default
log_min_duration_statement|-1|default
log_statement|none|default
logging_collector|off|default
shared_preload_libraries||default
pgaudit_extension|0
pgaudit_setting|0
```
**Decision rule (B1 runbook P2; hard):** `log_statement` must be `none`, `log_min_duration_statement` must be `-1`, `pgaudit_extension` must be `0`, `pgaudit_setting` must be `0`, and `shared_preload_libraries` must not contain `pgaudit` (any pgaudit setting present is a STOP even when the extension row is absent). Anything else means server-side statement text can capture the `ALTER ROLE ... PASSWORD` statements of the B1 `apply`: **do not run that apply**; send the output to the coordinator. If the command is denied (AccessDenied on `ssm:SendCommand` / `AWS-RunShellScript`) or errors: STOP and report — do not widen any policy inside the sitting, do not use T-11 for this read, and B1 stays closed on P2 until the read is obtained. `log_duration` / `log_connections` / `log_disconnections` are informational here (they do not log statement text); the hard gate is the three statement-text settings above. Record: the 11 lines and the UTC time. UNVERIFIED: the exact `--parameters` JSON shape and `jq` availability in the founder's shell — if AWS CLI rejects it, use `aws ssm send-command --cli-input-json` with the same single command; the SQL and expected output do not change.

**Step 3 (item 7), plan, check, apply** (only if step 2 says covers)
```
cd <clinic-checkout>/infra/tofu/live/staging/frankfurt/agent-roles
export TF_VAR_aws_account_id=<test-account-id> TF_VAR_principal_arn=<named-principal-arn> TF_VAR_policy_dir=<private-policy-folder> TF_VAR_review_date=<YYYY-MM-DD>
tofu init -input=false -backend-config="bucket=kiorex-tofu-state-staging-euc1"
TARGETS=$(node ../../../../../scripts/separation/agent-roles-plan-check.mjs --print-targets | tr '\n' ' ')
tofu plan -input=false -lock-timeout=60s -out=agent-roles.tfplan $TARGETS
shasum -a 256 agent-roles.tfplan
tofu show -json agent-roles.tfplan > agent-roles.plan.json
node ../../../../../scripts/separation/agent-roles-plan-check.mjs --plan-json agent-roles.plan.json --plan-file agent-roles.tfplan
```
Expected last line: `PASS agent-roles plan: 14 add, 14 change (in place), 0 destroy, only aws_ssm_document; plan-sha256=<64 hex>`. If it prints `STOP`, do **not** apply: send the output (it holds names only) to the coordinator. Only on PASS:
```
tofu apply -input=false agent-roles.tfplan
echo "apply exit=$?"
aws ssm list-documents --filters Key=Owner,Values=Self --query "DocumentIdentifiers[?starts_with(Name,'kiorly-test-marketplace-split-') || starts_with(Name,'kiorly-test-platform-split-')].Name" --output text | tr '\t' '\n' | sort
```
Expected: `apply exit=0`, `Apply complete! Resources: 14 added, 14 changed, 0 destroyed.`, and the 14 add names of section 1a in the listing (the `provider-split` and `db-split` documents are not in this filter). Save and send: plan sha256, the PASS line, the apply summary line, the sorted name list. Do not paste plan or state content. The listing syntax is UNVERIFIED; if it errors, any read-only `aws ssm list-documents` giving the 14 names is acceptable.

**Step Q-019, host read** (same session)
```
aws ssm send-command --document-name kiorly-test-provider-split-read --parameters view=host --instance-ids <TEST-HOST-INSTANCE-ID> --query Command.CommandId --output text
aws ssm get-command-invocation --command-id <CommandId> --instance-id <TEST-HOST-INSTANCE-ID> --query "[Status,StandardOutputContent]" --output text
```
Expected: `Success` and lines `root free_gib=...`, `load=...`, `mem_total_mb=... mem_available_mb=...`. Send the `mem_available_mb` number, the `root free_gib` and the UTC time. (If your SSO profile may not run SSM, assume T-11 for 1 h via the same assume helper pattern as the other TEST roles and run the same two commands.)

**Rollback**
- Step 2 and Q-019 change nothing.
- Step 3 before apply: delete `agent-roles.tfplan`; nothing changed.
- After apply: the 14 new documents are inert until the coordinator invokes them (never run any with `action=apply` as a test); leaving them is the rollback. The 14 in-place updates create new document versions: to return, check out the previous Clinic commit and run the same flow (the checker will report the reverse counts and must be re-derived first). Any destroy of a document is a separate founder decision and the checker will refuse it.
- Stop on the first unexpected reading and write it to the coordinator.

**After the sitting (agents):** coordinator posts the mailbox ANSWER with the head SHA and READY evidence for items 6, 7, Q-019 and P2, then the CP-03 GRANT opens B1. The P2 statement-logging read command is Step 2b above (written by deepseek in this update); the read itself is NOT RUN and still needs the founder SSO sitting / the same-day window in which B1's apply runs.

## 5. READY predicates (the sitting stays NOT READY until each has evidence)

| # | Predicate | State today |
|---|---|---|
| 1 | Checker merged after independent review (PR 1037) | NOT READY (draft) |
| 2 | Coordinator ruling: founder applies, option C | NOT READY (REG-Q732-AGENT-ROLES-APPLY pending) |
| 3 | Window grant CP-03 | NOT READY |
| 4 | Host deploy lock free, at least 12 GiB free, measured the same day | NOT READY (UNVERIFIED) |
| 5 | Item 6 answer "covers" | NOT READY (needs the sitting) |
| 6 | Head SHA and `TF_VAR` inputs prepared by the coordinator (no values in repo) | NOT READY |
| 7 | P2 logging read command written | WRITTEN (section 4, Step 2b; command + expected output); the read itself NOT RUN — UNVERIFIED, needs the sitting |

Non-claims: nothing here is a MET claim; no plan, apply, window or reading has happened; the 14 / 14 counts are code-derived and unconfirmed by any plan.
