# Q-381 re-run: TEST snapshot source for the C9/C10 loopback measurements (30 Dec 2026 window)

Status: **READ-ONLY snapshot-source identity record, taken in the TEST read window granted by ORDER `20261230T2130Z-claude-to-kimi-deepseek-ORDER-grant-test-read-window-q377-q381-start-ahc2-evidence-track.md`.** One dump object (`platform`) was listed, head-ed and fetched with the dedicated read-only restore role `kiorly-test-backup-restore-read`; the bucket prefix was listed read-only. **No S3 write, no bucket policy or IAM change, no host change, no `kx-backup.sh` run, no new dump, no restore, no database write.** **C9 and C10 stay NOT MET**; no evidence label beyond the identity record is claimed. Run at **2026-12-29T20:44Z** (30 Dec 00:44 GST); scope: TEST only, never the Dr Ahmed pilot or other protected provider datasets.

This document **supersedes `_docs/separation/AH_C9_C10_TEST_SNAPSHOT_SOURCE_Q381_2026-12-28.md` as the current snapshot identity** for Q-382 and the later C9/C10 BEFORE records. The 28 Dec record stays as history. Any other object, day or version needs a fresh Q-381 re-run.

## 1. Chosen snapshot (one object)

| Field | Value | Label |
|---|---|---|
| Source environment | **TEST** (read-only TEST restore role; bucket prefix `dumps/test/`) | MEASURED |
| Execution environment | **LOCAL_LOOPBACK** (fetched to a private directory on the workstation; not restored yet) | MEASURED |
| Database name | **`platform`** (the Clinic/kernel database; see section 2) | MEASURED / CODE-READ |
| Object key | **`dumps/test/platform/2026-12-29.sql.gz`** | MEASURED |
| Size (gzip object bytes) | **10,987,026** | MEASURED |
| LastModified (UTC) | **2026-12-29T01:38:14Z** (scheduled daily run, 01:30 UTC timer) | MEASURED |
| VersionId | `B2khEQJ._CxttkeIXlDHXlE1aId0ILvP` | MEASURED |
| ETag | `"e4f47e6b05946cf07db6fd1e9c325e21-2"` (multipart upload; not a content digest) | MEASURED |
| Server-side encryption | AES256 (SSE-S3) | MEASURED |
| Stored S3 object checksum | none (`ChecksumSHA256` is null on head and get; S3 stores no SHA-256 for this object) | MEASURED |
| **SHA-256 of the fetched object** | **`8a0d56eadc4db71a8ffbfeaa98505d517a361d1f745ee253c73938dd98ba0406`** | MEASURED |
| Second independent read | fresh read-only session, same VersionId/ETag, byte-identical (`cmp`) and same SHA-256 | MEASURED |
| Uncompressed size | 58,385,115 bytes (`gzip -l`); `gzip -t` exit 0 | MEASURED |
| Dump form | PostgreSQL plain SQL from database version 16.16, `pg_dump` 16.16, gzip -9 (a `\restrict` line is present) | MEASURED (header) |
| **Verdict** | **`FETCHED_READ_ONLY`** — one object fetched with the read-only restore role; `NOT_FETCHABLE_READ_ONLY` does not apply | MEASURED |

**Proposed snapshot identity for Q-382 and later records:**

- `snapshotId = dumps/test/platform/2026-12-29.sql.gz`
- `snapshotTimestampUtc = 2026-12-29T01:38:14Z`
- `snapshotSha256 = 8a0d56eadc4db71a8ffbfeaa98505d517a361d1f745ee253c73938dd98ba0406`

The key is versioned. A same-day re-run of the backup overwrites the key with different bytes (Q-374: `kx-backup.sh`); the size, VersionId and SHA-256 above are valid only for the object read in this window. The snapshot is the scheduled daily dump, not a quiesced or switch-window copy.

## 2. Database names and why `platform` is the C9/C10 source

Read-only prefix listing under `dumps/test/` returned **190 objects** across these database prefixes:

| Database | Objects | Role for C9/C10 |
|---|---:|---|
| `platform` | 31 | **CHOSEN**: Clinic/kernel database; all 14 money tables, all 38 identity/consent models + `ReplicaRecord`, and the Clinic tables are in this dump (section 5) |
| `kiorly_provider` | 4 | Provider container's database; metadata only in this window (section 4), **NOT fetched / NOT read** |
| `passport` | 31 | separate product database; not fetched |
| `pharmacy` | 31 | separate product database; not fetched |
| `lab` | 31 | separate product database; not fetched |
| `radiology` | 26 | separate product database; not fetched |
| `dental` | 26 | separate product database; not fetched |
| `_cutover-snapshots` | 8 | on-demand drill snapshots; not daily dumps, not fetched |

**"The Clinic database" is `platform`.** The TEST compose stack runs Clinic as the kernel service `platform-api`, whose env file is `/opt/kx/env/platform.env` and whose product database name is `platform` (workspace `infra/tofu/deploy/compose/docker-compose.yml`; `infra/tofu/deploy/host/kx-render-env.sh` builds `DATABASE_URL=…/<product>` from `KX_PRODUCTS`/`KX_DATABASES`). **There is no `clinic` or `kiorly_clinic` database or bucket prefix** (MEASURED: prefix listing above; the 28 Dec `dbs` view listed `dental`, `kiorly_provider`, `lab`, `passport`, `pharmacy`, `platform`, `postgres`, `radiology`, `split_*`). The planned `kiorly_marketplace` and `kiorly_platform` databases are **absent** from both the listing and the prior `dbs`/`KX_DATABASES` read; the Marketplace is still on the shared `platform` database at this snapshot.

This window used the read-only restore role and the bucket listing only. The SSM read views (`kiorly-test-db-split-read`) were **not** invoked under this window; the `KX_DATABASES`/`dbs` facts are the 28 Dec window read (CODE-READ of the 28 Dec Q-381 record) and are consistent with the MEASURED prefix listing today (same seven backed-up databases).

## 3. Listing: newest daily object per database (MEASURED, read-only)

Listing command (placeholders from the private window record; no URL, no credential in this file):

```bash
aws s3api list-objects-v2 --bucket "$KX_TEST_BACKUP_BUCKET" --prefix "dumps/test/" --delimiter / \
  --query 'CommonPrefixes[].Prefix' --output text
aws s3api list-objects-v2 --bucket "$KX_TEST_BACKUP_BUCKET" --prefix "dumps/test/<db>/" \
  --query 'reverse(sort_by(Contents,&LastModified))[:1].[Key,Size,LastModified]' --output text
```

| Database | Newest daily object key | Bytes | LastModified (UTC) | Read in this window? |
|---|---|---:|---|---|
| `platform` | `dumps/test/platform/2026-12-29.sql.gz` | 10,987,026 | 2026-12-29T01:38:14Z | **FETCHED + SHA-256** (section 1) |
| `kiorly_provider` | `dumps/test/kiorly_provider/2026-12-29.sql.gz` | 1,673,988 | 2026-12-29T01:38:26Z | **metadata only, NOT fetched** (section 4) |
| `passport` | `dumps/test/passport/2026-12-29.sql.gz` | 605,027 | 2026-12-29T01:38:16Z | listing only |
| `pharmacy` | `dumps/test/pharmacy/2026-12-29.sql.gz` | 283,283 | 2026-12-29T01:38:18Z | listing only |
| `lab` | `dumps/test/lab/2026-12-29.sql.gz` | 1,414,239 | 2026-12-29T01:38:21Z | listing only |
| `radiology` | `dumps/test/radiology/2026-12-29.sql.gz` | 26,856 | 2026-12-29T01:38:22Z | listing only |
| `dental` | `dumps/test/dental/2026-12-29.sql.gz` | 19,792 | 2026-12-29T01:38:24Z | listing only |

All seven daily objects for 2026-12-29 were written between 01:38:14Z and 01:38:26Z; the timer is working. The newest `platform` dumps behind the chosen object are `2026-12-28.sql.gz` (10,640,293 B, 2026-12-28T01:31:26Z) and `2026-12-27.sql.gz` (10,268,414 B, 2026-12-27T01:30:45Z).

## 4. `kiorly_provider` — newest daily object (Q-377 cross-reference; metadata only, NOT read)

| Field | Value | Label |
|---|---|---|
| Keys under `dumps/test/kiorly_provider/` | 4: `2026-12-26`, `2026-12-27`, `2026-12-28`, `2026-12-29` | MEASURED (listing) |
| Newest key | `dumps/test/kiorly_provider/2026-12-29.sql.gz` | MEASURED (listing/head) |
| Size | 1,673,988 bytes | MEASURED |
| LastModified (UTC) | 2026-12-29T01:38:26Z | MEASURED |
| VersionId | `N0goO93ERwrvXf59AzVnDylObltz12f4` | MEASURED |
| ETag | `"d8b1692dce2c60442677edda512b4f2c"` | MEASURED |
| Stored SHA-256 | **none** (`ChecksumSHA256` null on head; no SHA-256 stored by S3) | MEASURED |
| Contents | **NOT fetched, NOT decompressed, NOT read** — possible protected provider dataset; metadata only. Its SHA-256 is therefore UNVERIFIED. | MEASURED / deliberate non-action |

Q-377 asks for the newest `kiorly_provider` key and SHA-256 if stored: the key/size/time above answer the first part; **no SHA-256 is stored**, so none can be quoted without fetching, which this window does not do. This metadata listing is offered as the Q-377 cross-reference; Q-377's own ANSWER remains with its owner.

## 5. Fetch and integrity commands (no URL, no credential)

Short-lived credentials came from the dedicated read-only restore role `kiorly-test-backup-restore-read` (role ARN in the private window record; session names `kx-restore-q381-20261229*`; 1 h maximum). No standing key and no `s3://` URL is written here; credentials lived only in a `0600` session file outside the repo and the file was removed at the end.

```bash
# 1. assume the read-only restore role (role ARN from the private record)
read -r KID KSEC KTOK < <(aws sts assume-role \
  --role-arn "$KX_TEST_RESTORE_READER_ROLE_ARN" \
  --role-session-name kx-restore-q381-20261229 \
  --query 'Credentials.[AccessKeyId,SecretAccessKey,SessionToken]' --output text)
export AWS_ACCESS_KEY_ID="$KID" AWS_SECRET_ACCESS_KEY="$KSEC" AWS_SESSION_TOKEN="$KTOK"

# 2. prove the read-only identity (observed: assumed-role/kiorly-test-backup-restore-read/kx-restore-q381-20261229)
aws sts get-caller-identity --query Arn --output text

# 3. list, head and fetch the one chosen object into a 0700 private directory outside every repo
aws s3api list-objects-v2 --bucket "$KX_TEST_BACKUP_BUCKET" --prefix "dumps/test/platform/" \
  --query 'reverse(sort_by(Contents,&LastModified))[:3].[Key,Size,LastModified,VersionId]' --output text
aws s3api head-object --bucket "$KX_TEST_BACKUP_BUCKET" --key "dumps/test/platform/2026-12-29.sql.gz"
aws s3api get-object --bucket "$KX_TEST_BACKUP_BUCKET" --key "dumps/test/platform/2026-12-29.sql.gz" \
  "$PRIVATE_DIR/2026-12-29.sql.gz"

# 4. checksum and integrity of the fetched bytes (second independent read repeats step 3 in a fresh session)
shasum -a 256 "$PRIVATE_DIR/2026-12-29.sql.gz"
gzip -t "$PRIVATE_DIR/2026-12-29.sql.gz"
```

Observed: `get-object` returned 10,987,026 bytes, ETag `"e4f47e6b05946cf07db6fd1e9c325e21-2"`, VersionId `B2khEQJ._CxttkeIXlDHXlE1aId0ILvP`, SSE AES256; local file mode 0600. `shasum -a 256` = `8a0d56eadc4db71a8ffbfeaa98505d517a361d1f745ee253c73938dd98ba0406`; `gzip -t` exit 0; `gzip -l` uncompressed 58,385,115 bytes. A second read in a fresh read-only session returned the same VersionId/ETag and byte-identical content.

## 6. What was inspected inside the dump (schema presence only, no row content)

On the private copy only: `gzip -dc` piped to counts and table-name lookups; the uncompressed scratch stream was deleted immediately afterwards; **no row value, id, name, phone or other personal data was printed or recorded** (only table names and counts).

| Check | Result | Label |
|---|---|---|
| `CREATE TABLE public.` statements | 608 | MEASURED |
| `COPY public.` statements | 608 | MEASURED |
| Tables in the public schema | **608** (607 application tables + `_prisma_migrations`) | MEASURED |
| C9 money tables (`payment-ledger-baseline.mjs` `MONEY_TABLES`, 14) | **14 of 14 present** | MEASURED |
| C10 identity/consent models (`scripts/separation/fixtures/identity-consent-models.json`, 38) | **38 of 38 present** | MEASURED |
| `ReplicaRecord` (C10 replica table) | present | MEASURED |
| Clinic tables (sample) | `PatientProfile`, `BookingIntent`, `ClinicSiteBooking`, `ClinicSiteQuote`, `PatientLifecycle` present | MEASURED |

This is table-presence evidence only; it says nothing about row counts, values or the success of a restore. Q-382 records schema/migration versions, row counts and the restore itself.

## 7. Snapshot identity record for Q-382 (no patient data)

```json
{
  "task": "Q-381 re-run (TEST read window, ORDER 20261230T2130Z)",
  "sourceEnvironment": "TEST",
  "executionEnvironment": "LOCAL_LOOPBACK",
  "snapshotId": "dumps/test/platform/2026-12-29.sql.gz",
  "snapshotTimestampUtc": "2026-12-29T01:38:14Z",
  "snapshotBytes": 10987026,
  "snapshotVersionId": "B2khEQJ._CxttkeIXlDHXlE1aId0ILvP",
  "snapshotSha256": "8a0d56eadc4db71a8ffbfeaa98505d517a361d1f745ee253c73938dd98ba0406",
  "fetchedAtUtc": "2026-12-29T20:44Z",
  "readOnlyRole": "kiorly-test-backup-restore-read",
  "verdict": "FETCHED_READ_ONLY"
}
```

Q-382 must restore this object and require `snapshotSha256` `8a0d56eadc4db71a8ffbfeaa98505d517a361d1f745ee253c73938dd98ba0406` before the label `TEST_SNAPSHOT_VERIFIED` may be used. The fetched object is kept in a private directory outside every repo (mode 0700); Q-382 remains blocked on the coordinator's window for the restore (ORDER `1420Z`), and the candidate freeze Q-383 is not set by this record.

## 8. Non-claims and window hygiene

- **No write to AWS or TEST by this task:** only `aws s3api` list/head/get under the read-only restore role plus `aws sts assume-role`/`get-caller-identity`; no PutObject/DeleteObject, no bucket/IAM change, no `RunInstances`, no `kx-backup.sh` run, no new dump, no host change, no database write, no restore, no container.
- **Protected datasets:** `kiorly_provider` was deliberately **not** fetched or read; only object metadata (key, size, time, VersionId, ETag, null checksum) appears in this record. No row content from the `platform` dump entered any file, message or document.
- **Not done yet:** no loopback restore (Q-382), no C9 BEFORE (Q-384), no C10 BEFORE (Q-385), no evidence record, no manifest change, no criterion MET.
- **Window hygiene:** the `~/.kx-sessions/restore.env` session file was removed at the end of the window; role sessions expire within 1 h; the private dump and evidence bundle stay mode 0600/0700 outside every repo.
- **Supersedes:** `AH_C9_C10_TEST_SNAPSHOT_SOURCE_Q381_2026-12-28.md` for the current snapshot identity (28 Dec object `ed5cb945…` is no longer the chosen snapshot). Any other object, day or version needs a fresh Q-381 re-run.
