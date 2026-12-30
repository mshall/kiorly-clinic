# Q-382 loopback snapshot restore identity record — TEST snapshot, LOCAL_LOOPBACK execution

Row: `Q-382` (window opened by coordinator explicit ORDER `20261230T0722Z` for **Q-382 only**; closes when Q-382 is recorded or after 6 hours from window open). Evidence labels used: **MEASURED**, **CODE-READ**, **UNVERIFIED**, **BUILT**.

## Scope and environment labels

- **Source environment of the snapshot bytes:** `TEST` (the Q-381 30 Dec TEST `platform` backup object).
- **Actual execution environment of every measurement below:** `LOCAL_LOOPBACK` — a private disposable Docker Postgres container on the operator machine's loopback interface only. **Never described as AWS TEST runtime.** No AWS credential, role assumption, S3 call, cloud host access or secret read was used by the agent for this restore.
- **Q-384 and Q-385 are explicitly NOT covered and were NOT run.** No BEFORE ledger, tenant or scope measurement was taken. **C9 and C10 are NOT MET** by Q-382; the Q-504 tool's fixed `evidenceLabel` (`UNVERIFIED_UNTIL_RESTORE`) is part of its validated schema and no criterion label is changed.

## Snapshot identity (verified before starting the container)

| Field | Value | Basis / label |
|---|---|---|
| Snapshot object key | `dumps/test/platform/2026-12-29.sql.gz` | CODE-READ from Q-381 record and window ORDER `0722Z` |
| Snapshot LastModified | `2026-12-29T01:38:14Z` | CODE-READ from Q-381 30 Dec record |
| Object byte size | `10987026` bytes | MEASURED (`os.stat` size equals Q-381 record) |
| Object SHA-256 | `8a0d56eadc4db71a8ffbfeaa98505d517a361d1f745ee253c73938dd98ba0406` | MEASURED full-file sha256, equal to Q-381 30 Dec value |
| Input checksum identity label | `TEST_SNAPSHOT_VERIFIED` (input checksum matches Q-381 value — WQ Q-382 condition satisfied) | MEASURED sha256 and byte-size equality |

Only the single authorized `.sql.gz` file named in window ORDER `0722Z` was read. No parent directory listing was taken, and no other file in private storage was opened.

## Restore and tool execution facts (MEASURED)

- **Official identity writer used (never hand-rolled):** `scripts/separation/snapshot-identity-record.mjs` (Q-504, from merged tool PRs) with `write --input ... --evidence-dir evidence --require-ready` -> exit `0`, `restoreReady: true`; `validate` -> exit `0` (`valid: true`). Tool unit tests plus `scratch-db-guard` tests: 18 tests, 17 pass, 0 fail, 1 pre-existing skip (MEASURED).
- **Committed record file:** `evidence/snapshot-20261230T073346Z.json` — per-table integer row counts and digests/versions/prerequisite booleans ONLY; schema check confirms keys are exclusively tool schema fields, and no count value has 12 digits. File SHA-256: `370ece1720ade2be67f24f7dea679d535ef13a6b7b6476c09afe290adf2c18c2`.
- **Restore completion UTC (`capturedAtUtc`):** `2026-12-30T07:33:46.806Z` (stamp `20261230T073346Z`).
- **Image and engine-version transparency:** container image `postgres:16-alpine` (locally cached tag, no image pull performed); measured running server `SHOW server_version` = **`16.13`**, while the plain-SQL dump header records database and `pg_dump` version **`16.16`**. Q-504's `engine-version-pin` check verifies its pinned image tag string and dump header version token (`ok: true`). The server minor version difference (`16.13` runtime vs `16.16` dump header) is stated explicitly for downstream Q-384/Q-385 consumers.
- **Container isolation and labels:** unique name pattern `kiorly-q382-loopback-<utc-stamp>`; labels verified via `docker inspect` = `project=kiorly`, `owner=kimi`, `purpose=Q-382-loopback-restore`, `class=DISPOSABLE` (`labelsVerified: true`). Published port verified via `NetworkSettings.Ports` to bind to loopback host addresses only (`loopbackBindVerified: true`; ephemeral port number omitted here). Container password passed via mode-`600` env file in a mode-`700` temp dir outside every repo; never on argv.
- **Streaming restore with zero uncompressed host copy:** gzip decompressed stream piped directly into `docker exec -i` `psql -U postgres -d platform -X -q -v ON_ERROR_STOP=1` stdin -> `restoreExitCode: 0`. Pre-scan of the SQL stream counted **0** `OWNER TO`, **0** `GRANT`, **0** `REVOKE` and **0** `SET SESSION AUTHORIZATION` lines, so SQL was streamed unmodified and `no-owner-no-acl` with `blindlyAppliedOwnerOrGrantCount: 0` is literal fact.
- **Free-disk gate:** `194` GiB free before restore (`>= 100` GiB floor -> `free-disk-floor` `ok: true`).
- **`scratch-db-guard.mjs` active:** every measurement query ran via `runReadOnlyPsql` after `assertLocalUrl` — local host allowlist, no URL query params, no `~/.pgpass` and no inherited `PG*` env, one server-side `REPEATABLE READ READ ONLY` transaction per script. Table names came from `pg_tables` (`schemaname='public'`) and all row counts were computed inside Postgres as `count(*)` integers; only table names and integer counts left the database, and only counts/digests/versions entered the committed JSON.

## Schema, migration and count summary (MEASURED on `LOCAL_LOOPBACK`)

| Metric | Value |
|---|---|
| `database` | `platform` (cluster non-template databases: `platform, postgres` — target DB plus bootstrap admin DB) |
| `schemaVersion` (SHA-256 of sorted public-schema `table\|column\|type\|notnull` tuples; tuples only hashed in memory) | `b3ff8fc85a9a365a27c13cac40f365103fe0a14d79e1122c18387e8d2a5e3242` |
| Migration table present | `true` |
| `migrationCount` (applied: `finished_at` not null and `rolled_back_at` null) | `237` |
| `migrationVersion` (lexicographic max applied timestamp-prefixed `migration_name`) | `20271231430000_growth_config_version_validate_approver_check` |
| `tableCount` (public tables counted) | `608` (matches Q-381's 608-table count) |
| `totalRows` (sum of per-table counts, aggregate integer) | `240292` |
| `tablesDigest` (canonical SHA-256 of sorted per-table count map) | `d3b4fa1eb1f941f189702c7cda87fe97e7919d9301c1e79ea11c1c2943f4308e` |
| Q-504 `restoreReady` (`role-ownership-handling`, `free-disk-floor`, `engine-version-pin` all `ok: true`) | `true` |

Full per-table integer counts are committed in `evidence/snapshot-20261230T073346Z.json` on this PR.

## Cleanup and removal proof (MEASURED after measurement)

- Executed `docker rm -fv` on only our single unique named container. Verified afterwards: `docker container inspect` exit non-zero (absent), and `docker ps -aq` filtered to the exact container name and to `kiorly-q382` both empty -> `leftoverQ382ContainersNamesEmpty: true`, `dockerRmFvExitAndInspectAbsentVerified: true`.
- No pre-existing container, network, volume or image was removed, stopped or altered (`docker run` created one new container, `docker exec` ran only against that container, `docker rm -fv` removed only that container). `-fv` removed container volumes; no named volumes were created.
- Private `0700` temp directory (env file, restore log, measurement script, intermediate JSON) was deleted and confirmed absent (`privateTempDirDeleted: true`). No uncompressed dump copy exists anywhere.

## Four statuses

- **Implementation:** BUILT / MEASURED — Q-382 loopback restore, identity record (`evidence/snapshot-20261230T073346Z.json`) and this note committed on branch `kimi/q382-snapshot-restore` (PR to coordinator for merge).
- **TEST:** AWS TEST runtime **UNVERIFIED / NOT RUN** (measurements are `LOCAL_LOOPBACK` from the TEST snapshot, by design).
- **LIVE:** NOT_TOUCHED.
- **Activation:** NOT_ACTIVE (no flag, launch guard or criterion gate changed; C9/C10 remain NOT MET).
