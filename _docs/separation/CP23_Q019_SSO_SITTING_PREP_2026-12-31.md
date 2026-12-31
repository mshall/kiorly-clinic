# CP-23 steps 2 and 3 and Q-019: preparation for the one founder SSO sitting (31 Dec 2026)

> NAMING NOTE (31 Dec 2026 final reconciliation, REG-IDENTITY-CENTER-NAMING): in the Identity Center / G-2 decision the letters are fixed as **Option B = narrow temporary founder permission set (preferred)** and **Option A (fallback) = the existing Founder SSO profile with independently verified compensating controls G-3 to G-7 (formerly referred to as Option C)**. Earlier "Option C" wording in this file for the founder-authenticated apply means that same fallback; the substantive authorization is authoritative, the letter is not. Decision closed; do not reopen without materially new security or technical facts. The founder authenticates personally; never collect credentials.

Status of the sitting: **NOT READY**. Docs only. No AWS call, no MFA, no apply, no credential was used or is written here. Evidence labels: CODE-READ (repo at `origin/main`), MEASURED-EARLIER (cited, not re-measured), UNVERIFIED. Sources: `AH_C2_MATRIX_2026-12-31.md` section 3 item 4, `FOUNDER_ACTION_CHECKLIST_2026-12-30.md` items 6 and 7, `B1_B4_WINDOW_READINESS_2026-12-31.md` sections 2 and 4, Q-019, Q-436, Q-732 rows, mailbox BLOCKER `20261230T0336Z` and ruling `20261230T0338Z`, and `infra/tofu/live/staging/frankfurt/agent-roles/*.tf`.

## 1. What the apply must show (CODE-DERIVED)

Basis: the agent-roles state object was last written 26 Dec 2026 10:16Z (MEASURED-EARLIER by deepseek in Q-732). Every document file added, and every embedded script, SQL file or pinned library changed after that time, is pending. No `.tf` file other than documents was touched after it (`main.tf` unchanged, so no IAM role or policy change is expected).

**Expected plan (A7 re-derivation, 31 Dec 2026, supersedes every earlier figure): 19 add, 17 change (in place), 0 destroy, 36 documents, all type `aws_ssm_document`.** Nothing else. (Re-derived at this head: PR 1056, merged 30 Dec 13:03Z, added the B4 verify document `marketplace_split_b4_verify` in `marketplacesplit-b4-verify.tf` after the earlier 14 / 14 / 28 derivation; the checker in that PR was updated to 15 / 14 / 29. Clinic PR 1099 then added `platform_split_rolecheck` in `platformsplit-roles.tf`, giving 16 / 14 / 30 at the current checker. Any 14 add / 28 document or 15 add / 29 document figure elsewhere is stale. A5 (Clinic PR 1115, merged `0dff6093a`) then added the 3 platform switch documents in `platformsplit-switch.tf`, giving 19 / 14 / 33; review round 1 of A7 (reviewer 304, DeepSeek) then showed that A4 (`5fdaa3e25`) had also changed `provider_split_run`, `_delta` and `_replay`, giving the final 19 / 17 / 36; A6 (Clinic PR 1116, merged `0015370b2`) added 2 N7 documents that are deliberately NOT in the sitting, see 1e. The 16 / 14 / 30 and 19 / 14 / 33 figures in earlier versions of this doc and in other docs under `_docs/separation/` (for example the Q-732 procedure and the consolidated checklist) are stale where they differ.)

**How the counts were derived: STATICALLY, not from a plan output.** No plan was produced (no AWS call, no state read, no credential). Method: (1) counted every `resource "aws_ssm_document"` in `infra/tofu/live/staging/frankfurt/agent-roles/*.tf` at Clinic `origin/main` `a08f412f6`: 58 documents; (2) fingerprinted every document from the `.tf` sources (its resource block, the `local.*` entries it uses and the bytes of every file it reads) at the baseline `d9004ccba` (last stack commit before the 26 Dec 10:16Z state write) and at head (`scripts/separation/agent-roles-doc-hash.mjs`, recorded in `scripts/separation/fixtures/agent-roles-doc-hashes.json`; the unit test recomputes the head hashes and fails on any difference or mis-classification): absent at baseline = add (21, of which 2 are the deferred N7 documents), different = change (17), identical = unchanged (20); 21 + 17 + 20 = 58. The fingerprint is textual (a comment-only edit would count as a change), so a clean offline number, not a plan. **The checker contract is unchanged: exact match against the saved plan the founder sitting produces (19 / 17 / 0). If the real plan differs, it is a STOP and this table is re-derived, never overridden.**

### 1a. Add (19), new files after the state write
| Document name | Resource | File |
|---|---|---|
| `kiorly-test-marketplace-split-rolesplit` | `marketplace_split_rolesplit` | `marketplacesplit-roles.tf` |
| `kiorly-test-marketplace-split-rolecheck` | `marketplace_split_rolecheck` | `marketplacesplit-roles.tf` |
| `kiorly-test-marketplace-split-b1-rollback` | `marketplace_split_b1_rollback` | `marketplacesplit-b1-rollback.tf` |
| `kiorly-test-marketplace-split-b2-install` | `marketplace_split_b2_install` | `marketplacesplit-b2.tf` |
| `kiorly-test-marketplace-split-b2-copy` | `marketplace_split_b2_copy` | `marketplacesplit-b2.tf` |
| `kiorly-test-marketplace-split-b2-verify` | `marketplace_split_b2_verify` | `marketplacesplit-b2.tf` |
| `kiorly-test-marketplace-split-b4-verify` | `marketplace_split_b4_verify` | `marketplacesplit-b4-verify.tf` |
| `kiorly-test-marketplace-split-switch-snapshot` | `marketplace_split_switch_snapshot` | `marketplacesplit-switch.tf` |
| `kiorly-test-marketplace-split-switch-freeze` | `marketplace_split_switch_freeze` | `marketplacesplit-switch.tf` |
| `kiorly-test-marketplace-split-switch-write-env` | `marketplace_split_switch_write_env` | `marketplacesplit-switch.tf` |
| `kiorly-test-marketplace-split-switch-remove-env` | `marketplace_split_switch_remove_env` | `marketplacesplit-switch.tf` |
| `kiorly-test-marketplace-split-switch-verify` | `marketplace_split_switch_verify` | `marketplacesplit-switch.tf` |
| `kiorly-test-marketplace-split-restore-drill` | `marketplace_split_restore_drill` | `marketplacesplit-drill.tf` |
| `kiorly-test-platform-split-rolesplit` | `platform_split_rolesplit` | `platformsplit-roles.tf` |
| `kiorly-test-platform-split-rolecheck` | `platform_split_rolecheck` | `platformsplit-roles.tf` |
| `kiorly-test-platform-split-migrate` | `platform_split_migrate` | `platformsplit-migrate.tf` |
| `kiorly-test-platform-split-switch-write-env` | `platform_split_switch_write_env` | `platformsplit-switch.tf` (A5, PR 1115) |
| `kiorly-test-platform-split-switch-remove-env` | `platform_split_switch_remove_env` | `platformsplit-switch.tf` (A5, PR 1115) |
| `kiorly-test-platform-split-switch-verify` | `platform_split_switch_verify` | `platformsplit-switch.tf` (A5, PR 1115) |

13 Marketplace plus 6 platform documents.

### 1b. Change in place (17), embedded content changed after the state write
| Resource | Why it changes |
|---|---|
| `db_split_read` | Q-360 `tables`, `growthcheck`, Q-375 `uploads`, Q-751 `specialtycounts` and `specialtycolumns` views, `platform` name allowlist |
| `provider_split_rolesplit`, `provider_split_rolecheck` | Q-436 revoke (apply.sql, reverse.sql, check.sh `j09` 42501 and `r27`), D1/D2 grants |
| `provider_split_parity`, `provider_split_restart`, `provider_split_logs_outbox` | shared `sw2_lib` changed (Q-029), parity script re-pinned (Q-361 error path) |
| `provider_split_p5`, `provider_split_mpenv` | `sw2_lib` and `p5-run.sh` changed (W602, W689 pin) |
| `provider_split_p5a` | p5a script and `.tf` changed (Q-322, Q-410) |
| `provider_split_switch_preflight`, `_freeze`, `_write_env`, `_remove_env`, `_verify` | `sw2_lib` changed (Q-029, #843) |
| `provider_split_run`, `provider_split_delta`, `provider_split_replay` | A4 (`5fdaa3e25`, 31 Dec): Provider rollback and cutover documents use independent logins (content changed after the state write) |

The Q-732 "only 2 in-place updates" expectation is a subset of this list. The `ExpiresReview` default tag follows `TF_VAR_review_date`: a changed date alters tags on every managed resource, so an untargeted plan shows IAM changes. Use the targeted plan below and the checker; reuse the previous review date if the founder knows it.

### 1c. Stale expectations to retire
- "1 add / 0 change / 0 destroy" (MFA readiness pack, checklist correction 5, `B1_B4_WINDOW_READINESS` section 5 row 3) covers only `platform_split_rolesplit`. Use 19 / 17 / 0 (36 documents). The 14 / 14 / 0 (28 documents), 16 / 14 / 0 (30) and 19 / 14 / 0 (33) figures written before PR 1056 (13:03Z) are stale (the first omits `marketplace_split_b4_verify`, the later ones omit the three A4 changes).
- Two documents are fail-closed by zero pins (`mp_b2_install_sha`, `pk_migrate_sha`): they are created now, inert, and need a later in-place update after the real pins exist (B2 install image). Not part of this plan.

UNVERIFIED: the split into add and change assumes the live state matches the 26 Dec state write. The plan is the only authority; any other count is a STOP and this table is re-derived, never overridden.
### 1e. N7 legacy-login documents: NOT part of the H0 sitting (A6, Clinic PR 1116)
- `kiorly-test-n7-legacy-login-retire` and `kiorly-test-n7-legacy-login-restore` (`n7-legacy-login.tf`, resources `n7_legacy_login_retire` and `n7_legacy_login_restore`) are **excluded** from the sitting set, from `--print-targets` and from the G-2 permission-set document list. The checker treats either one appearing in a saved plan as STOP (`OUTSIDE_SET`), even with `--loose-counts`. Had they been included the totals would be 21 / 17 / 38; they are not.
- **N7 apply is a C15 prerequisite, executed only by the founder, after H0, and never as part of the H0 sitting.** It needs its own targeted plan, checker contract and review at that time; nothing in this document authorises it.
- **IAM precondition (private, founder-gated; this repo does not hold or edit the policy JSON):** the `kiorly-test-n7-*` prefix is NOT covered by the existing T-11 / T-08 document prefixes (`db-split`, `host-triage`, `pay-owner-port`, `provider-split`) nor by the two sitting patterns (`marketplace-split-*`, `platform-split-*`) (reviewer 303 note on PR 1116). Before any N7 apply, a reviewed private-policy change must let a founder-controlled TEST role create and run the two N7 documents, founder-only.
- **The N7 documents do not authenticate the caller.** Founder-only execution is enforced only by that policy: until it exists and is reviewed, no one may run them, and after it exists the grant must not be widened to any agent or CI role.

### 1d. Document-name prefixes (gap 2; CODE-READ at this head)

Every `name` attribute of the 36 pending documents was read from the `.tf` files in `infra/tofu/live/staging/frankfurt/agent-roles/`:

- **19 new documents match the two T-11 patterns** checked in item 6: 13 `kiorly-test-marketplace-split-*` (`kiorly-test-marketplace-split-rolesplit`, `-rolecheck`, `-b1-rollback`, `-b2-install`, `-b2-copy`, `-b2-verify`, `-b4-verify`, `-switch-snapshot`, `-switch-freeze`, `-switch-write-env`, `-switch-remove-env`, `-switch-verify`, `-restore-drill`) and 6 `kiorly-test-platform-split-*` (`kiorly-test-platform-split-rolesplit`, `kiorly-test-platform-split-rolecheck`, `kiorly-test-platform-split-migrate`, `kiorly-test-platform-split-switch-write-env`, `-switch-remove-env`, `-switch-verify`).
- **17 existing documents do NOT match those two patterns** (by design): 16 `kiorly-test-provider-split-*` (`-rolesplit`, `-rolecheck`, `-parity`, `-restart`, `-logs-outbox`, `-p5`, `-mpenv`, `-p5a`, `-run`, `-delta`, `-replay`, `-switch-preflight`, `-switch-freeze`, `-switch-write-env`, `-switch-remove-env`, `-switch-verify`) and 1 `kiorly-test-db-split-read`.

So the item-6 prefix answer only gates the 19 new documents: T-11 already runs the provider-split documents under its existing `kiorly-test-provider-split-*` prefix, and `kiorly-test-db-split-read` belongs to T-08 (`kiorly-test-db-split-*`). The "28 of 28 match one of the two prefixes" wording in ORDER `20261230T0940Z` is inaccurate: **19 of 36 match, 17 of 36 are outside the two patterns by design.** No code change is requested by this check.


## 2. Saved-plan checker (b)

`scripts/separation/agent-roles-plan-check.mjs` plus test (its tests pass offline; 31 tests at this PR), **merged as PR 1037 on 30 Dec 11:07:57Z** (independent non-Claude review; risk 3). It follows `provider-edge-plan-check.mjs` (Q-736). Reads only `tofu show -json` output and the plan file sha256; prints names, actions and key names, never values. **The checker expectation is 19 add / 17 change / 36 documents and `--print-targets` prints 36 flags (PR 1056 added `marketplace_split_b4_verify`, PR 1099 added `platform_split_rolecheck`, A7 added the 3 platform switch documents of PR 1115 and the 3 A4 `provider_split_run`, `_delta`, `_replay` changes); the sitting must use a checkout at or after the A7 merge.**

STOP (exit 1) on: any delete or replace; any create or update outside the 36 names (this includes the 2 N7 documents, which are never in the sitting); any non-document change (IAM, KMS, bucket policy, SNS, association: labelled `POLICY_CHANGE` or `OUTSIDE_SET`); import or moved state; errored, incomplete or deferred plan; add or change count not 19 / 17 (an empty plan is also a STOP, also with `--loose-counts`). PASS (exit 0) prints `19 add, 17 change (in place), 0 destroy, only aws_ssm_document`. `--loose-counts` relaxes only the count. `--print-targets` prints the 36 `-target=` flags.

PR 1037 is merged; the 16 / 14 / 30 expectation reached main with PR 1099 and the 19 / 17 / 36 expectation lands with A7. The sitting must use a checkout at or after the A7 merge: an older checker would refuse the 36-document plan with `COUNT_MISMATCH` (a STOP, not a pass), and a pre-1056 checker would have passed a 14 / 14 / 28 plan that never creates `b4-verify`.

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
1. PR 1037 merged (checker, 30 Dec 11:07:57Z) **and this PR merged** (A7 updates the checker to 19 add / 17 change / 36 documents). 2. Coordinator ruling: founder applies (Q-732 option C). 3. Window grant CP-03 recorded in the mailbox. 4. Host deploy lock free and at least 12 GiB free (checklist predicate). 5. A checkout of Clinic `origin/main` at the head SHA the coordinator names in the grant.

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
Expected: the call succeeds and prints JSON with `ContentLength`, `LastModified` (and `VersionId` if the bucket is versioned); `head-object` does not print the text "HTTP 200". Also confirm no lock object exists (`Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md` section 1d step 1): `aws s3api head-object --bucket kiorex-tofu-state-staging-euc1 --key staging/frankfurt/agent-roles/terraform.tfstate.tflock` must fail with NotFound / 404 (a non-zero CLI exit); any other result is a STOP (a plan or apply is running, or a stale lock must be cleared by the coordinator first). The plan step below proves state read + KMS decrypt + plan-file encryption (`tofu init`; the saved plan is KMS-encrypted per `versions.tf` `plan { enforced }`, so `tofu plan` also exercises `kms:GenerateDataKey` — MEASURED-EARLIER: `tofu plan` was denied on `GenerateDataKey` in BLOCKER `20261230T0336Z`) and lock access; expected `init` exit 0 and `plan` exit 0 producing the saved plan, then the checker PASS 19 add / 17 change / 0 destroy. **Stop rule: any AccessDenied or other error before the plan completes = STOP, change nothing.** Never retry with the agent apply role (`kiorly-test-tofu-apply`) or the admin/default profile. Writing the state is proven only by the apply: if the apply is denied on write, stop and report — Terraform fails at the first refused call, and no partial write is claimed. Record: the `head-object` values, the lock-object result, `init` exit code, plan exit code and checker line.

**Step 2 (item 6), prefix check: read only.** Open the private T-11 policy files in `<private-policy-folder>` (the files for T-11 / W547; the same folder is exported as `TF_VAR_policy_dir` in step 3). Answer in chat one line: `prefix covers` or `prefix does not cover`, for BOTH `kiorly-test-platform-split-*` and `kiorly-test-marketplace-split-*`. (These two patterns cover the 19 new documents listed in section 1d; the other 17 pending documents are existing provider-split and db-split documents outside these patterns.) Evidence: that line, recorded by the coordinator. If "does not cover": stop here, nothing else runs, B1 stays closed.

**Step 2b (P2 statement-logging read; read only; NEW; run before the apply).** T-11 cannot run `AWS-RunShellScript` (its policy is confined to its own documents; N4 of `Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md`), so run this with the founder's own SSO identity in the same session. It reads only `pg_settings`, `pg_extension` and `pg_db_role_setting`; no setting is changed. **It runs in the `postgres` database** (`-d postgres`), because at this sitting `kiorly_marketplace` does not exist yet (B1 runbook step 0 expects it absent; it is created later by `kiorly-test-db-split-create-db`). The `pg_db_role_setting` query prints **every** database/role override row, so any `ALTER DATABASE … SET` or `ALTER ROLE … IN DATABASE … SET` that could affect the later `kiorly_marketplace` session (`kiorly_marketplace` is `-d "$DB"` in `marketplacesplit-roles-split.sh`, `DB=kiorly_marketplace`) is still visible. **A second P2 read against `kiorly_marketplace` is required after create-db and before any password-setting apply** (see "Second P2 read" below).
```
export TEST_HOST_ID=<TEST-HOST-INSTANCE-ID>
Q="select name||'|'||setting||'|'||source from pg_settings where name in ('log_connections','log_destination','log_directory','log_disconnections','log_duration','log_min_duration_sample','log_min_duration_statement','log_min_error_statement','log_statement','log_transaction_sample_rate','logging_collector','shared_preload_libraries') order by name"
P="select 'pgaudit_extension|'||count(*) from pg_extension where extname='pgaudit'"
G="select 'pgaudit_setting|'||count(*) from pg_settings where name like 'pgaudit%'"
D="select coalesce(d.datname,'*')||'|'||coalesce(r.rolname,'*')||'|'||coalesce((select string_agg(split_part(x,'=',1),' ' order by x) from unnest(s.setconfig) x),'') from pg_db_role_setting s left join pg_database d on d.oid=s.setdatabase left join pg_roles r on r.oid=s.setrole order by 1,2"
CMD="docker exec -i kx-test-postgres-1 psql -U postgres -d postgres -X -A -t -F '|' -c 'show server_version' -c \"$Q\" -c \"$P\" -c \"$G\" -c \"$D\""
CID=$(aws ssm send-command --region eu-central-1 --document-name AWS-RunShellScript --instance-ids "$TEST_HOST_ID" --parameters "$(jq -cn --arg c "$CMD" '{commands: [$c]}')" --query 'Command.CommandId' --output text)
aws ssm wait command-executed --region eu-central-1 --command-id "$CID" --instance-id "$TEST_HOST_ID" || true
aws ssm get-command-invocation --region eu-central-1 --command-id "$CID" --instance-id "$TEST_HOST_ID" --query '[Status,StandardOutputContent,StandardErrorContent]' --output text
```
The `aws ssm wait command-executed` call is required: `get-command-invocation` immediately after `send-command` can return `InvocationDoesNotExist` or `InProgress`, which would look like an error and STOP the sitting (the Q-019 step below now waits too). If the wait errors or times out, still run the `get-command-invocation` read and treat any `Status` other than `Success` as STOP.

Expected: `Status=Success`; the first stdout line is the server version (for example `16.x`); then the **12 `pg_settings` rows ordered by name** (`source` may read `default`, `configuration file` or `command line`):
```
log_connections|off|default
log_destination|stderr|default
log_directory|log|default
log_disconnections|off|default
log_duration|off|default
log_min_duration_sample|-1|default
log_min_duration_statement|500|command line
log_min_error_statement|error|default
log_statement|none|default
log_transaction_sample_rate|0|default
logging_collector|off|default
shared_preload_libraries||default
```
then the two self-labelled pgaudit count lines emitted by their own `-c` queries (they are NOT `pg_settings` names and never appear in the `Q` list; `pg_extension` and `pg_settings where name like 'pgaudit%'` are what they count):
```
pgaudit_extension|0
pgaudit_setting|0
```
and **no `pg_db_role_setting` rows** (the `D` query emits zero lines when there are none, so the output ends after the two pgaudit lines; `D` lists every database/role override row in the cluster and prints `database|role|name1 name2…` — setting NAMES only, never values: each `setconfig` element is cut at `=` with `split_part(x,'=',1)`). **Any `D` row that names any of `log_statement`, `log_min_duration_statement`, `log_min_duration_sample`, `log_transaction_sample_rate`, `log_min_error_statement`, `log_duration`, or any `pgaudit` setting — for ANY database or role — is a STOP** (fail closed cluster-wide; this includes `kiorly_platform` and `provider` databases/roles, not only `kiorly_marketplace` or `postgres`). Rows naming only other settings (for example `search_path`) are reported and do not by themselves stop the sitting.

How the expectations were derived (CODE-READ at this head): `infra/tofu/deploy/compose/docker-compose.yml` (workspace repo path, not in this repo) in workspace main `4ccea5df` starts postgres with `command: ["postgres", "-c", "shared_buffers=256MB", "-c", "max_connections=120", "-c", "log_min_duration_statement=500", "-c", "password_encryption=scram-sha-256"]`; the TEST override changes only `mem_limit` for postgres. `log_statement` and the other settings stay at PostgreSQL defaults; pgaudit is neither preloaded nor installed. The TEST host's PostgreSQL major version is UNVERIFIED here: the deploy compose still names `postgres:16-alpine` and the 16 → 18 upgrade (`infra/tofu/docs/POSTGRES_MAJOR_UPGRADE.md`, workspace repo path, not in this repo) is PREPARED, NOT EXECUTED. Match the `log_connections` row to the version line printed first: on PostgreSQL 16 it is `off|default`; on 18 `log_connections` is a list setting whose empty default prints `log_connections||default`. If the host was started without the compose `-c log_min_duration_statement=500` flag, that row reads `-1|default`; otherwise expect `500|command line`.

**Decision rule (B1 runbook P2; hard):** for the `postgres` session read here and for the required second read in `kiorly_marketplace`, `log_statement` must be `none`, `log_min_duration_statement` must be `-1`, `log_min_duration_sample` must be `-1`, `log_transaction_sample_rate` must be `0`, `pgaudit_extension` must be `0`, `pgaudit_setting` must be `0`, and `shared_preload_libraries` must not contain `pgaudit` (any pgaudit setting present is a STOP even when the extension row is absent). **On the current workspace compose command the read is expected to print `log_min_duration_statement|500|command line`; that means P2 is NOT met: a statement taking over 500 ms is logged with its text, and the B1 `ALTER ROLE … PASSWORD` statements carry passwords.** Coordinator ruling `20261230T1621Z` settles what may proceed: (a) the **inert CP-23 step 3 apply (30 SSM documents, sends no password) MAY proceed with P2 recorded NOT MET**, once Step 2b is fixed and re-reviewed; (b) **no password-setting document runs with `action=apply` until postgres is started with `log_min_duration_statement=-1` and the P2 reads are repeated and pass** — this covers B1/B2 `marketplace-split-rolesplit`, `platform-split-rolesplit` and `provider-split-rolesplit` (Q-732 step E); dropping the compose flag is a separate reviewed workspace change; (c) `log_min_error_statement=error` logs only failing statements, so if any password-setting apply ever fails, assume the failing `ALTER ROLE … PASSWORD` text may have been logged and rotate the generated passwords. Do not assume PostgreSQL masks password literals in its logs; the hard `log_min_duration_statement=-1` P2 policy applies unchanged. If the command is denied (AccessDenied on `ssm:SendCommand` / `AWS-RunShellScript`) or errors: STOP and report — do not widen any policy inside the sitting, do not use T-11 for this read. Record: the version line, all setting lines, the `pg_db_role_setting` output and the UTC time. UNVERIFIED: the exact `--parameters` JSON shape and `jq` availability in the founder's shell — if AWS CLI rejects it, use `aws ssm send-command --cli-input-json` with the same single command; the SQL and expected output do not change.

**Second P2 read (required by coordinator ruling `20261230T1621Z`).** After `kiorly-test-db-split-create-db` creates `kiorly_marketplace`, and **before any password-setting document runs with `action=apply`** (`marketplace-split-rolesplit`, `platform-split-rolesplit`, `provider-split-rolesplit` Q-732 step E, or a B2 rerun of rolesplit), run this self-contained read in the new database (it redefines `Q`, `P`, `G`, `D` and requires `TEST_HOST_ID`, so it works standalone in a fresh shell; `D` prints names only):
```bash
: "${TEST_HOST_ID:?set TEST_HOST_ID=<TEST-HOST-INSTANCE-ID> (same value as Step 2b)}"
Q="select name||'|'||setting||'|'||source from pg_settings where name in ('log_connections','log_destination','log_directory','log_disconnections','log_duration','log_min_duration_sample','log_min_duration_statement','log_min_error_statement','log_statement','log_transaction_sample_rate','logging_collector','shared_preload_libraries') order by name"
P="select 'pgaudit_extension|'||count(*) from pg_extension where extname='pgaudit'"
G="select 'pgaudit_setting|'||count(*) from pg_settings where name like 'pgaudit%'"
D="select coalesce(d.datname,'*')||'|'||coalesce(r.rolname,'*')||'|'||coalesce((select string_agg(split_part(x,'=',1),' ' order by x) from unnest(s.setconfig) x),'') from pg_db_role_setting s left join pg_database d on d.oid=s.setdatabase left join pg_roles r on r.oid=s.setrole order by 1,2"
CMD="docker exec -i kx-test-postgres-1 psql -U postgres -d kiorly_marketplace -X -A -t -F '|' -c 'show server_version' -c \"$Q\" -c \"$P\" -c \"$G\" -c \"$D\""
CID=$(aws ssm send-command --region eu-central-1 --document-name AWS-RunShellScript --instance-ids "$TEST_HOST_ID" --parameters "$(jq -cn --arg c "$CMD" '{commands: [$c]}')" --query 'Command.CommandId' --output text)
aws ssm wait command-executed --region eu-central-1 --command-id "$CID" --instance-id "$TEST_HOST_ID" || true
aws ssm get-command-invocation --region eu-central-1 --command-id "$CID" --instance-id "$TEST_HOST_ID" --query '[Status,StandardOutputContent,StandardErrorContent]' --output text
```
Expected: `Status=Success` (any other `Status` is a STOP), then the same safe set as Step 2b (12 `pg_settings` rows, then the two pgaudit count lines, then no `pg_db_role_setting` rows; `log_min_duration_statement` must now be `-1`); the same cluster-wide `D` STOP rule applies (any logging/pgaudit setting name in any row, for any database or role, is a STOP). If it prints `500|command line` (or any other unsafe value), **no password-setting document runs**; record the reading, report names only, and wait for the coordinator's separate workspace change to start postgres with `-1` and a repeated read. This second read is an additional gate for B1/B2; it does not delay the inert step 3 apply.

**Step 3 (item 7), plan, check, review, apply** (only if step 2 says covers)
```
cd <clinic-checkout>/infra/tofu/live/staging/frankfurt/agent-roles
export TF_VAR_aws_account_id=<test-account-id> TF_VAR_principal_arn=<named-principal-arn> TF_VAR_policy_dir=<private-policy-folder> TF_VAR_review_date=<YYYY-MM-DD>
tofu init -input=false -backend-config="bucket=kiorex-tofu-state-staging-euc1"
# The stack directory is six levels below the repository root; the checker lives at <root>/scripts/separation/.
# zsh (macOS default) does NOT word-split an unquoted scalar, so keep the flags in an array (36 entries):
TARGETS=("${(@f)$(node ../../../../../../scripts/separation/agent-roles-plan-check.mjs --print-targets)}")
# bash alternative: mapfile -t TARGETS < <(node ../../../../../../scripts/separation/agent-roles-plan-check.mjs --print-targets)
echo "targets=${#TARGETS}"    # must print 36; anything else is a STOP
tofu plan -input=false -lock-timeout=60s -out=agent-roles.tfplan "${TARGETS[@]}"
shasum -a 256 agent-roles.tfplan
tofu show -json agent-roles.tfplan > agent-roles.plan.json
node ../../../../../../scripts/separation/agent-roles-plan-check.mjs --plan-json agent-roles.plan.json --plan-file agent-roles.tfplan
```
Expected last line: `PASS agent-roles plan: 19 add, 17 change (in place), 0 destroy, only aws_ssm_document; plan-sha256=<64 hex>`. If it prints `STOP` or `INVALID`, or a PASS with any other count, do **not** apply: send the output (it holds names only) to the coordinator and re-derive.

**Review gate before apply (`Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md` section 1d step 4; mandatory; NEW).** With the checker PASS line and its `plan-sha256`, the founder sends the coordinator the names-only checker output, the plan sha256 and the `targets=${#TARGETS}` count (plus the sanitized plan JSON if the reviewer asks; see Option C section 5). An independent reviewer of the saved plan (non-author, non-Claude — kimi or cursor) records a mailbox ANSWER bound to `HEAD_SHA` and the exact `plan-sha256` with `review-verdict: APPROVE` and what was not checked (`Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md` section 5), and the coordinator posts the go. **Only on checker PASS plus a matching reviewer APPROVE for that exact plan-sha256 (and the coordinator's go in chat):**
```
tofu apply -input=false agent-roles.tfplan
echo "apply exit=$?"
```
Expected: `apply exit=0`, `Apply complete! Resources: 19 added, 17 changed, 0 destroyed.`

**Post-apply no-change plan (`Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md` section 1d step 6; mandatory; NEW).** In the same session run the same plan command with the same `TARGETS` and inputs (for example `-out=agent-roles-after.tfplan`); expected exit 0 and output ending `No changes.` Any change is a STOP: report the plan (names, actions, counts and plan sha256; not values) to the coordinator before anything else.

Then list the created documents:
```
aws ssm list-documents --filters Key=Owner,Values=Self --query "DocumentIdentifiers[?starts_with(Name,'kiorly-test-marketplace-split-') || starts_with(Name,'kiorly-test-platform-split-')].Name" --output text | tr '\t' '\n' | sort
```
Expected: the 19 add names of section 1a appear in the listing (the `provider-split` and `db-split` documents are not in this filter). Save and send: plan sha256, the PASS line, the reviewer APPROVE reference, the apply summary line, the `No changes.` line and the sorted name list. Do not paste plan or state content. The listing syntax is UNVERIFIED; if it errors, any read-only `aws ssm list-documents` giving the 19 names is acceptable.

**Step Q-019, host read** (same session)
```
aws ssm send-command --document-name kiorly-test-provider-split-read --parameters view=host --instance-ids <TEST-HOST-INSTANCE-ID> --query Command.CommandId --output text
aws ssm wait command-executed --command-id <CommandId> --instance-id <TEST-HOST-INSTANCE-ID>
aws ssm get-command-invocation --command-id <CommandId> --instance-id <TEST-HOST-INSTANCE-ID> --query "[Status,StandardOutputContent]" --output text
```
Expected: `Success` and lines `root free_gib=...`, `load=...`, `mem_total_mb=... mem_available_mb=...`. The `wait` call is required here too (same race as step 2b): if it errors or times out, re-read `get-command-invocation` and treat any status other than `Success` as STOP. Send the `mem_available_mb` number, the `root free_gib` and the UTC time. (If your SSO profile may not run SSM, assume T-11 for 1 h via the same assume helper pattern as the other TEST roles and run the same three commands.)

**Rollback**
- Step 2 and Q-019 change nothing.
- Step 3 before apply: delete `agent-roles.tfplan`; nothing changed.
- After apply: the 19 new documents are inert until the coordinator invokes them (never run any with `action=apply` as a test); leaving them is the rollback. The 17 in-place updates create new document versions: to return, check out the previous Clinic commit and run the same flow (the checker will report the reverse counts and must be re-derived first). Any destroy of a document is a separate founder decision and the checker will refuse it.
- Plan or apply denied, or the post-apply plan shows any change: stop and write the names-only output to the coordinator; change nothing else.
- Stop on the first unexpected reading and write it to the coordinator.

**After the sitting (agents):** coordinator posts the mailbox ANSWER with the head SHA and READY evidence for items 6, 7, Q-019, P2, the reviewer APPROVE for the exact plan sha256 and the post-apply `No changes.` line, then the CP-03 GRANT opens B1. The P2 statement-logging read command is Step 2b above (updated by deepseek in this revision: target database, `pg_db_role_setting`, wait, extra settings); the read itself is NOT RUN and still needs the founder SSO sitting / the same-day window in which B1's apply runs. If Step 2b reads `log_min_duration_statement|500|command line` (expected from the current compose command), P2 stays NOT MET and no password-setting B1 apply may run until the coordinator opens a separate change to start postgres with `-1`.

## 5. READY predicates (the sitting stays NOT READY until each has evidence)

| # | Predicate | State today |
|---|---|---|
| 1 | Checker merged after independent review, at the 19 / 17 / 36 expectation | READY for PR 1037 (merged 30 Dec 11:07:57Z); the 19 / 17 / 36 update lands with A7 (the 16 / 14 / 30 one was PR 1099) — the sitting needs a checkout at or after the A7 merge |
| 2 | Coordinator ruling: founder applies (Q-732 option C = the founder-authenticated apply) | NOT READY (REG-Q732-AGENT-ROLES-APPLY pending) |
| 3 | Window grant CP-03 | NOT READY |
| 4 | Host deploy lock free, at least 12 GiB free and no state lock object, measured the same day | NOT READY (UNVERIFIED) |
| 5 | Item 6 answer "covers" | NOT READY (needs the sitting) |
| 6 | Head SHA and `TF_VAR` inputs prepared by the coordinator (no values in repo) | NOT READY |
| 7 | P2 logging read command written | WRITTEN (section 4, Step 2b + standalone "Second P2 read"; updated: `-d postgres` then `-d kiorly_marketplace` after create-db, names-only `pg_db_role_setting` audit with a cluster-wide fail-closed STOP, wait, extra settings); the read itself NOT RUN — UNVERIFIED, needs the sitting. Expected P2 outcome from the current compose command (`log_min_duration_statement=500`) is NOT MET → STOP for password-setting applies until the coordinator opens a change to `-1` |
| 8 | Independent reviewer named for the saved plan and in-sitting APPROVE bound to the exact plan sha256 and HEAD_SHA, plus post-apply `No changes.` | WRITTEN (`Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md` section 5; reviewer non-author, non-Claude — kimi or cursor); NOT READY (not assigned yet) |

Non-claims: nothing here is a MET claim; no plan, apply, window or reading has happened; the 19 / 17 / 36 counts are statically derived from the `.tf` sources, not from a plan output, and unconfirmed by any plan.
