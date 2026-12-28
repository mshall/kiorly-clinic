# Q-381: TEST snapshot source for the C9/C10 loopback measurements (28 Dec 2026)

Status: **READ-ONLY snapshot-source record, taken in the Q-381 TEST read window.** One dump object was listed and fetched with the dedicated read-only restore role, and the fixed read-only TEST views were used for the host facts. No S3 write, no bucket policy or IAM change, no host change, no `kx-backup.sh` run, no new dump, no restore and no database write. **C9 and C10 stay NOT MET**; no evidence record is registered by this file. Labels: **MEASURED** (observed in TEST on 28 Dec 2026, read-only, 11:22 to 11:30 UTC unless stated), **CODE-READ**, **UNVERIFIED**, **NOT_RUN**. Public-safe: no account id, ARN, bucket name, host id, URL or credential value is written here.

## 1. Chosen snapshot (one object)

| Field | Value | Label |
|---|---|---|
| Source environment | TEST: `KX_ENV=test`, `KX_DB_MODE=host` | MEASURED |
| Database name | `platform` | MEASURED |
| Object key | `dumps/test/platform/2026-12-28.sql.gz` (bucket: the TEST backup bucket, `$KX_TEST_BACKUP_BUCKET` from the private window record) | MEASURED |
| Size (gzip object bytes) | **10,640,293** | MEASURED |
| LastModified (UTC) | **2026-12-28T01:31:26Z** (scheduled daily run, 01:30 UTC timer) | MEASURED |
| VersionId | `r5R5q1OPtPV8OxqxSg9GWiKi_swwsUXu` | MEASURED |
| ETag | `"767bd660ba8fa798f520248bf8a4ff26-2"` (multipart upload; not a content digest) | MEASURED |
| Server-side encryption | AES256 (SSE-S3) | MEASURED |
| Stored S3 object checksum | none: `ChecksumSHA256` is null on head and get; no SHA-256 value is stored by S3 | MEASURED |
| **SHA-256 of the fetched object** | **`ed5cb9454d505493862ff508f2cd77b8b34b161d972f4eac2771ae5e1040bf7d`** | MEASURED |
| Uncompressed size | 56,679,746 bytes (`gzip -l`); `gzip -t` exit 0 | MEASURED |
| Dump form | PostgreSQL plain SQL, dumped from database version 16.16, `pg_dump` 16.16, gzip -9; a `\restrict` line is present | MEASURED (header) |
| Verdict | **`FETCHED_READ_ONLY`**: the object was fetched with the read-only restore role; `NOT_FETCHABLE_READ_ONLY` does not apply | MEASURED |

Proposed snapshot identity for Q-382 and the later records: `snapshotId = dumps/test/platform/2026-12-28.sql.gz`, `snapshotTimestampUtc = 2026-12-28T01:31:26Z`, `snapshotSha256 = ed5cb9454d505493862ff508f2cd77b8b34b161d972f4eac2771ae5e1040bf7d`.

The key is versioned. A same-day re-run of the backup overwrites the key with different bytes (Q-374); the size, VersionId and sha256 above are valid only for the object read in this window. The snapshot is the scheduled daily dump, not a quiesced or switch-window copy.

## 2. Why `platform` is the C9 and C10 source

The TEST host runs one PostgreSQL service (`KX_DB_MODE=host`). At the time of the read (11:25 to 11:28 UTC) the Marketplace is still on the shared `platform` database; `kiorly_marketplace` and `kiorly_platform` do not exist yet. A loopback restore of the daily `platform` dump therefore carries both model sets in one database, with no cross-database join needed for the BEFORE snapshot.

### 2.1 C9 money tables: 14 of 14 present in the `platform` dump

`payment-ledger-baseline.mjs` `MONEY_TABLES` (14) and their `COPY public."<name>"` sections in this dump (MEASURED):

| Money table | In dump |
|---|---|
| PaymentIntent | present |
| PaymentAttempt | present |
| PaymentDispute | present |
| PaymentMethodToken | present |
| Refund | present |
| Payout | present |
| LedgerTx | present |
| LedgerEntry | present |
| PayLink | present |
| PayLinkIssue | present |
| PayRoutingDecision | present |
| PayWebhookInbox | present |
| PspSettlementFile | present |
| PspSettlementLine | present |

All 14 `COPY public."<name>"` statements were found; 0 missing. The Pay ledger stays owned on the kernel `platform` database in Phase B (CODE-READ, `AH_C2_PHASE_B_MARKETPLACE_OWN_DB_DESIGN_2026-12-26.md` and B4 post-checks precondition 4).

### 2.2 C10 identity and consent models: 38 of 38 plus `ReplicaRecord` present in the `platform` dump

`identity-consent-models.json` lists 38 models and the replica table `ReplicaRecord`. All 39 `COPY public."<name>"` sections were found in this dump; 0 missing (MEASURED). The fixture's declared ownership (`owner` in the fixture; CODE-READ) groups them as follows:

| Declared owner | Count | Models |
|---|---|---|
| PLATFORM | 30 | AuthSession, CareFamilyGrant, ConsentRecord, Dependant, FamilyAuthority, IdentityAccountClaim, IdentityAccountDispute, IdentityChangeEvent, IdentityCredential, IdentityDispute, IdentityDuplicateCandidate, IdentityMapping, IdentityMergeRecord, IdentityMigrationItem, IdentityMigrationRun, IdentityNotice, IdentityOrgUnit, IdentityProposal, IdentityRelationship, IdentityReviewItem, NotificationPreference, PassportApproval, PassportShareEvent, PassportShareGrant, PassportTokenIssue, PassportV2HubDelivery, PassportV2HubEvent, PatientProfile, ProviderOtp, WorkforceIdentity |
| MARKETPLACE | 5 | RecordShareConsent, GrowthVisitorConsent, Pv2PublicationConsent, PatientNoticePreference, ReferralIdentitySignal |
| PROVIDER | 3 | IdentityRegistration, KiorlyPatientLink, PatientAddress |
| MARKETPLACE (replica table) | 1 | ReplicaRecord |
| Replicated models (5, owner PLATFORM) | included above | ConsentRecord, Dependant, IdentityCredential, IdentityMapping, PatientProfile |

The single-database C10 tool (`identity-consent-db-snapshot.mjs`) reads all 38 models plus `ReplicaRecord` from one restored copy. The C10 proof plan defines the pre-split baseline as "the current `platform` schema subset for the 38 models" (CODE-READ, section 5); this dump satisfies that table set (MEASURED). **Caveat for Q-385 / coordinator:** since the Provider switch on 26 Dec the Provider container uses `kiorly_provider` (MEASURED through the read-only `provsnap` view at 11:27 UTC: `provider_database_name=kiorly_provider`). `kiorly_provider` is the owner database for the 3 PROVIDER-owned models and holds its own copies of the 5 replicated models (CODE-READ: C10 proof plan section 1.1; provider split copied 126 PROVIDER or replicated models). The `platform` copies of PROVIDER-owned rows predate that switch and may be frozen. Whether the Provider-side copies must also be measured for the BEFORE (they would need the `kiorly_provider` dump, not read here) is a coordinator / Q-385 scope ruling; it is not decided by this file. The `kiorly_provider` dump was **not** fetched, read or hashed because it may be a protected provider dataset.

## 3. `KX_DATABASES` and database state on TEST (MEASURED, read-only views)

Fixed read-only SSM document `kiorly-test-db-split-read`, four views, all Success on 28 Dec 2026 between 11:25 and 11:28 UTC:

`view=hostlist` (requested 11:25:48Z):

```
KX_ENV=test
KX_DB_MODE=host
KX_DATABASES="platform passport pharmacy lab radiology dental kiorly_provider"
KX_PRODUCTS="platform passport pharmacy lab radiology dental kiorly_provider"
```

`view=dbs` (requested 11:26:07Z), database catalog only: `dental`, `kiorly_provider`, `lab`, `passport`, `pharmacy`, `platform`, `postgres`, `radiology`, `split_marketplace`, `split_platform`, `split_provider`. No `kiorly_marketplace`, no `kiorly_platform`.

`view=backup` (requested 11:26:17Z, 11:26:28Z and 11:26:38Z; timer line identical in all three): `kiorly_provider`: `in_backup_list=yes`; `kiorly_marketplace`: `in_backup_list=no`; `kiorly_platform`: `in_backup_list=no`; `timer=enabled last_result=success`.

`view=provsnap` (requested 11:27:25Z): `provider_database_name=kiorly_provider` (plus env variable names and the PHI-free flag snapshot metadata, not reproduced here).

| Database | In `KX_DATABASES` | In PostgreSQL | Newest daily dump | Role for C9/C10 |
|---|---|---|---|---|
| `platform` | **YES** | yes | 2026-12-28T01:31:26Z | **CHOSEN**: all 14 money tables, all 38 identity/consent models + ReplicaRecord, 607 user tables |
| `kiorly_provider` | **YES** | yes | 2026-12-28T01:31:37Z, 1,673,937 bytes, ETag `7294a9cac6288c7306057c1b179b37d7` | Provider container's database; not fetched, not hashed, not read (possible protected provider dataset) |
| `kiorly_marketplace` | **NO** | no | none | planned Marketplace database, B1 not run; not available |
| `kiorly_platform` | **NO** | no | none | planned kernel database; not available |
| `split_marketplace`, `split_platform`, `split_provider` | NO | yes | none | empty one-off rehearsal databases, not in IaC, not backed up (CODE-READ split plan); not used |

Answer to the two questions of the row: **`platform` (money tables) is in `KX_DATABASES` and is dumped.** **The database holding the identity and consent models at this snapshot is also `platform`** (all 38 models + `ReplicaRecord` verified in its dump), so it is covered by the same dump. The planned separate Marketplace/kernel databases `kiorly_marketplace` and `kiorly_platform` are **not** in `KX_DATABASES` and do not exist yet.

## 4. Read-only listing and newest daily object per database (MEASURED)

Listing under prefix `dumps/test/` through the read-only restore role returned **185 objects**: `platform` 31, `passport` 31, `pharmacy` 31, `lab` 31, `radiology` 25, `dental` 25, `kiorly_provider` 3, `_cutover-snapshots` 8. **No `kiorly_marketplace/` and no `kiorly_platform/` prefix.** Only `2026-12-28` daily objects are shown here; `_cutover-snapshots/...dump` are on-demand drill dumps (latest platform one 2026-12-26T10:21:49Z), not `daily-uploaded`.

| Database | Newest daily object key | Bytes | LastModified (UTC) | ETag | Read? |
|---|---|---|---|---|---|
| `platform` | `dumps/test/platform/2026-12-28.sql.gz` | 10,640,293 | 2026-12-28T01:31:26Z | `767bd660ba8fa798f520248bf8a4ff26-2` | **FETCHED + sha256** (section 1) |
| `passport` | `dumps/test/passport/2026-12-28.sql.gz` | 630,849 | 2026-12-28T01:31:27Z | `cb69b4e1c96a01e8c2add5e9659da438` | listing only |
| `pharmacy` | `dumps/test/pharmacy/2026-12-28.sql.gz` | 283,220 | 2026-12-28T01:31:29Z | `d3b81b91f155b3d2c8fd471536ba5018` | listing only |
| `lab` | `dumps/test/lab/2026-12-28.sql.gz` | 1,414,237 | 2026-12-28T01:31:32Z | `bcf4e9d530ea1789dd7d03546a4e81cf` | listing only |
| `radiology` | `dumps/test/radiology/2026-12-28.sql.gz` | 26,851 | 2026-12-28T01:31:33Z | `21850e90d05c41a20995475ea1ef5a2d` | listing only |
| `dental` | `dumps/test/dental/2026-12-28.sql.gz` | 19,792 | 2026-12-28T01:31:35Z | `933d255412972d050b2a2049758342bb` | listing only |
| `kiorly_provider` | `dumps/test/kiorly_provider/2026-12-28.sql.gz` | 1,673,937 | 2026-12-28T01:31:37Z | `7294a9cac6288c7306057c1b179b37d7` | **NOT read** (metadata only) |

## 5. How the one object was fetched read-only (command line, no URL, no credential)

The fetch used short-lived credentials from the dedicated read-only backup restore role `kiorly-test-backup-restore-read` (session name prefix `kx-restore-`), not standing credentials. The role exists and was created 2026-12-24T23:11:53Z; one-hour maximum session; permissions boundary attached. Its policy allows only `s3:GetObject` / `s3:GetObjectVersion` on the TEST dump prefix `dumps/test/*`, `s3:ListBucket` / `s3:ListBucketVersions` with prefix `dumps/test/`, and `sts:GetCallerIdentity`; it explicitly denies writes, deletes and every other prefix, bucket, region or account. Observed side check: a `GetObjectAttributes` call on the chosen key was refused with an explicit deny from that policy.

Placeholders `$KX_TEST_RESTORE_READER_ROLE_ARN`, `$KX_TEST_BACKUP_BUCKET` and `$PRIVATE_DIR` come from the private window record; no URL (no `s3://...`) and no credential value is written to this file. Credentials live only in the window shell environment.

```bash
# 1. assume the read-only restore role (role ARN is in the private record)
read -r KID KSEC KTOK < <(aws sts assume-role \
  --role-arn "$KX_TEST_RESTORE_READER_ROLE_ARN" \
  --role-session-name kx-restore-q381-read \
  --query 'Credentials.[AccessKeyId,SecretAccessKey,SessionToken]' --output text)
export AWS_ACCESS_KEY_ID="$KID" AWS_SECRET_ACCESS_KEY="$KSEC" AWS_SESSION_TOKEN="$KTOK"

# 2. prove the read-only identity (observed: assumed-role/kiorly-test-backup-restore-read/kx-restore-q381-read)
aws sts get-caller-identity --query Arn --output text

# 3. list, head and fetch the one chosen object into a private 0700 directory outside every repo
aws s3api list-objects-v2 --bucket "$KX_TEST_BACKUP_BUCKET" --prefix "dumps/test/platform/" \
  --query 'reverse(sort_by(Contents,&LastModified))[:3].[Key,Size,LastModified]' --output table
aws s3api head-object --bucket "$KX_TEST_BACKUP_BUCKET" --key "dumps/test/platform/2026-12-28.sql.gz"
aws s3api get-object --bucket "$KX_TEST_BACKUP_BUCKET" --key "dumps/test/platform/2026-12-28.sql.gz" \
  "$PRIVATE_DIR/2026-12-28.sql.gz"

# 4. checksum and integrity of the fetched bytes
shasum -a 256 "$PRIVATE_DIR/2026-12-28.sql.gz"
gzip -t "$PRIVATE_DIR/2026-12-28.sql.gz"
```

Observed results: `get-object` returned 10,640,293 bytes, ETag `"767bd660ba8fa798f520248bf8a4ff26-2"`, VersionId `r5R5q1OPtPV8OxqxSg9GWiKi_swwsUXu`, SSE AES256; local file mode 0600. `shasum -a 256` = `ed5cb9454d505493862ff508f2cd77b8b34b161d972f4eac2771ae5e1040bf7d`; `gzip -t` exit 0; `gzip -l` uncompressed 56,679,746 bytes. A **second independent read** of the same key with a fresh read-only session (streamed, not saved) gave the same sha256 `ed5cb945...040bf7d`. A final head at 11:28:26Z returned the same VersionId, ETag, size and LastModified.

## 6. What was inspected inside the dump (schema presence only, no row content)

On the private copy only: `gzip -dc` piped to counts of DDL statement heads and to a lookup of the specific table names (the uncompressed scratch stream was deleted immediately afterwards; no row value, id, name or phone was printed or recorded).

| Check | Result |
|---|---|
| `CREATE TABLE public.` statements | 607 |
| `COPY public.` statements | 607 |
| C9 money tables with a `COPY public."<name>"` section | 14 of 14 |
| C10 identity/consent models with a `COPY public."<name>"` section | 38 of 38 |
| `ReplicaRecord` with a `COPY public."ReplicaRecord"` section | present |

This is table-presence evidence only; it says nothing about row counts, values or the success of a restore. Q-382 records schema/migration versions, row counts and the restore itself.

## 7. Non-claims and window hygiene

- **No write to AWS or TEST by this task:** no `PutObject`, no `DeleteObject`, no bucket/IAM change, no `RunInstances`, no `kx-backup.sh` run, no new dump, no host config or file write, no database write, no restore, no container. Only `aws s3api` list/head/get calls under the read-only role (plus the read-only SSM views `hostlist`, `dbs`, `backup`, `provsnap` of the existing fixed document `kiorly-test-db-split-read`). A `GetObjectAttributes` call was refused.
- **Protected datasets:** the `kiorly_provider` dump was deliberately **not** fetched or read; only its object metadata (key, size, time, ETag) appears from the bucket listing. No row content from the `platform` dump was read into any file, message or document.
- **Not done yet:** no loopback restore (Q-382), no C9 BEFORE (Q-384), no C10 BEFORE (Q-385), no evidence record, no manifest change, no MET.
- **Follow-ups for the coordinator / next rows:** Q-382 should restore `dumps/test/platform/2026-12-28.sql.gz` and require the checksum `ed5cb945...040bf7d` before `TEST_SNAPSHOT_VERIFIED` may be used; any other object, day or version needs Q-381 re-run. Q-384 and Q-385 should read only from that restored copy. Q-385 / coordinator should rule on whether the provider-side copies in `kiorly_provider` (section 2.2 caveat) are in scope for the BEFORE; this task did not read them.
- **Snapshot timing:** object LastModified 2026-12-28T01:31:26Z predates Phase B B1 to B4 (not run at the 11:25 to 11:28 UTC read: `kiorly_marketplace` absent from `KX_DATABASES`, from PostgreSQL and from the bucket). It is a scheduled daily dump and is not a quiesced copy.
