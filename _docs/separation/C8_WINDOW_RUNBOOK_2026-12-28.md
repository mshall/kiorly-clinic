# C8 Reconciliation: tool identification, scratch proof, window runbook (28 Dec 2026)

Status: **DRAFT, INERT.** Docs only. Nothing here touched any real database, host, AWS account or environment, and **C8 is NOT MET** (`evidence: []`, `verifiers: []` in the manifest). The scratch run below is **FIXTURE_TESTED** (tooling proof) and by coordinator ruling A7 item 3 (`20261228T1030Z`) never counts as C8 evidence. The manifest is not edited by this file.

Row (manifest id 8): threshold `databases_checked == 3`, `bad_tables == 0`; `requiredEvidenceKinds` MEASURED; `allowedEnvironments` LOCAL, TEST; risk 3; verifiers 2 with at least 1 foreign family. Rulings applied: kernel database is `platform`; the three databases are `kiorly_provider`, `kiorly_marketplace`, `platform`; fewer than 3 is not C8 evidence.

## 1. Which tool (CODE-READ and measured on scratch)

| Tool | Where | What it does | Fit for C8 |
|---|---|---|---|
| `scripts/provider-group-sync.mjs verify` and `orphans` | **provider-services** repo (`mshall/kiorly-provider-services`, HEAD `c1063c65bc7c768447a2b4a626d62176a2cecfae`), not Clinic | SOURCE vs TARGET, per table row count plus order-independent digest, sequence position; exit 0 `VERIFIED`/`CLEAN`, 5 `MISMATCH`/`ORPHANS`, 4 refused, 2 usage. Group-parameterised: `--map model-databases.json --group PROVIDER\|MARKETPLACE\|PLATFORM --kernel` | **The C8 tool.** Its output carries `bad` (the `bad=[]` of the threshold text) |
| `scripts/separation/restore-verify.mjs` | Clinic | A dump file vs a restored scratch database (tables, COPY rows, FK, NOT VALID, invalid indexes, sequences) | C7 and C13 tool. Never prints `bad`. Proven on scratch below only to confirm it is a different check |

Confirmed: the manifest row 8 `evidenceSource` ("restore-verify.mjs per database") names the wrong tool (also `AH_C2_EVIDENCE_C06_C09_2026-12-27.md` F-E). Two more stale readings found:

- The `orphans` command **exists** in provider-services main (`provider-group-sync.mjs orphans`, header "T8-a"): read-only, one database, one count per FK from `pg_constraint`, exit 5 when the total is not 0. Readiness 8.5 ("no tool emits it") and C06/C09 "No orphan check" are stale.
- **No tool emits `databases_checked` or `bad_tables`.** Both metrics must be computed by an aggregator (readiness 8.6, still open). Section 5 defines them; until an emitter exists they are derived by hand from the JSON lines (this makes the record `MEASURED` only if the window owner pastes the raw outputs).

## 2. Definition of "reconciled" per database (platform definition is a PROPOSAL for coordinator confirmation, class A)

| DB | Checks (all must exit 0) | Why |
|---|---|---|
| `kiorly_provider` | `verify --group PROVIDER --kernel --mode equal` (platform to kiorly_provider) and `orphans --group PROVIDER --kernel` on it | the copy equals its source; no dangling FK in the group |
| `kiorly_marketplace` | `verify --group MARKETPLACE --kernel --mode equal` (platform to kiorly_marketplace) and `orphans --group MARKETPLACE --kernel` | same |
| `platform` | `orphans --group PLATFORM --kernel` on it, and `verify --mode covered` with SOURCE = each split database, TARGET = platform (rows of the split database exist in platform at the same or newer version: the rollback target is intact) | platform is the source, not a copy; "reconcile" = no orphans plus still covering what was copied (O-1 gap, readiness 8.4). After the switch use `--since <cutover ISO>` and `--exclude` for tables that exist only in the Provider (the three tables `ProviderAvailabilityAudit`, `ProviderAvailabilityPolicy`, `ProviderAvailabilityPolicySet`, per the rollback runbook) |

Group table counts measured from the committed ownership map (marketplace repo `apps/api/boundaries/generated/model-databases.json` @ `483f259850260da1b70b009c24bf36458e4c5fba`): PLATFORM 161, MARKETPLACE 308, PROVIDER 117, ALL 6 (kernel). With `--kernel`: platform 167, marketplace 314, provider 123 tables compared.

## 3. Scratch proof (FIXTURE_TESTED, measured 28 Dec 2026, host Darwin, PostgreSQL 16)

Container `docker run -d` throwaway, no volume mounted (`postgres:16`, label `kiorly.owner=claude kiorly.purpose=c8-tooling`, bound to 127.0.0.1 only, removed with `docker rm -fv`; verified 0 containers with the label afterwards). Three databases built from the real repo schemas, nothing invented:

| DB | Built from | Tables |
|---|---|---|
| `platform` (stand-in for the shared pre-split copy) | marketplace `apps/api/prisma/migrations` (235 migration.sql applied in order, no error) | 603 |
| `kiorly_marketplace` | marketplace `prisma/split/baseline/marketplace/migrations` (2 files) | 314 (314 identical to platform by column set and PK) |
| `kiorly_provider` | provider-services `apps/api/prisma/migrations` (all) | 297 (289 of the 290 shared with platform identical) |

Note: building `platform` from the Clinic chain (315 migrations, 425 tables) is wrong for this tool: only 6 and 5 tables overlap with provider and marketplace, `sourceAbsent` is 309, so the check is nearly empty. The shared database is the marketplace chain. Use that for any further scratch.

Synthetic rows: 25 rows per group, one row in each of 25 FK-free tables (scratch values only, no real data). Measured results:

| Step | Result |
|---|---|
| `verify PROVIDER` before copy | exit 5 `MISMATCH`, 25 tables `DIFFERENT` (expected) |
| `copy PROVIDER --apply --confirm-target kiorly_provider` | exit 0 `APPLIED`, 123 tables, written 25; second run `UP_TO_DATE`, written 0 (idempotent) |
| `verify PROVIDER equal` | exit 0 `VERIFIED`, 123 tables, bad 0 |
| `copy MARKETPLACE` then `verify MARKETPLACE equal` | exit 0 `APPLIED` written 25, then exit 0 `VERIFIED`, 314 tables, bad 0 |
| `orphans` on kiorly_provider / kiorly_marketplace / platform | exit 0 `CLEAN`; tables 123 / 314 / 167 (platform: 11 FKs checked) |
| `verify covered` kiorly_provider to platform; kiorly_marketplace to platform | exit 0 `VERIFIED` both |
| Negative: delete a copied row in target | `verify` exit 5 `MISMATCH` (`BookingIntent:DIFFERENT`); `copy` repairs; `verify` exit 0 |
| Negative: inject an orphan row in platform (`CmsContentVersion`, replica role) | `orphans` exit 5 `ORPHANS`, count 1; removed, exit 0 `CLEAN` |
| Negative: write without `--confirm-target` name / without `KX_ENV=test` / same database | exit 4 `WRITE_NOT_CONFIRMED` / `ENVIRONMENT_NOT_AUTHORISED` / `SAME_DATABASE` |
| `restore-verify.mjs` on a `pg_dump` of kiorly_provider restored to a second scratch DB | exit 0, 6 PASS (297 tables, 25 rows, 31 FKs); a different check, no `bad` |
| Earlier probe on the wrong shared-copy build (Clinic chain) | the tool fail-closed: `COLUMN_MISSING_IN_TARGET` (OutboxEvent, VerticalPlanAcceptance) and `PRIMARY_KEY_MISSING_OR_DIFFERENT` (ReferralCode): schema-shape differences are reported, never copied over |

Not proven by scratch: real data volume (25 rows only), the 308-table real install image, real roles and timestamps, `--as-of`/`--since` on real kernel tables, `MAX_ROWS` (2 000 000 per table) on the real data. All **UNVERIFIED**.

## 4. Window runbook (coordinator-granted TEST window; agents have no TEST access)

Who grants: **coordinator** (claims table, one deploy at a time, no overwrite). Founder-only items: none. B1 and B2 (databases and roles exist, copy done, `b2-verify` PASS) must already be done; C8 reuses their window or B4 (read-only views). Nothing here writes to any database: only `verify` and `orphans` (the source session is forced read only by the tool). **There is no apply step in C8, so no rollback of data is needed.** If any check prints a non-zero exit the window stops, nothing is repaired in this window, and the finding goes to the coordinator (the copy/replay runbooks own repairs: `AH_C2_PHASE_B_B2_MARKETPLACE_COPY_RUNBOOK_2026-12-28.md`, `AH_C2_TEST_SWITCH_ROLLBACK_RUNBOOK_2026-12-26.md`).

Preconditions (stop if any fails):

| # | Precondition | Evidence |
|---|---|---|
| R1 | All three databases exist: `platform`, `kiorly_provider`, `kiorly_marketplace` | `b2-verify view=catalog` PASS |
| R2 | Writers frozen or the final delta known (a moving source makes `equal` fail forever on kernel tables with `updatedAt`: use `--as-of <freeze ISO>` for `verify equal`) | freeze time recorded |
| R3 | The provider-services script and `pg` are present on the window host from the reviewed image (`<tag>-provider-migrate`); the two script hashes match the reviewed constants | host/image wrapper is **UNVERIFIED** here; the coordinator names it |
| R4 | The ownership map file for `--map` is the one at the recorded marketplace SHA | sha256 recorded |
| R5 | Read-only connection strings for each database are set only in the process environment, never printed or written to the evidence | `SYNC_SOURCE_URL`, `SYNC_TARGET_URL` |
| R6 | Disk floor 100 GiB on the executing host; nothing is installed on a shared host (host OS stays whichever the coordinator names) | Run `df -Pk /` (POSIX; header line then one data line; column 4 of line 2 is the available space in 1024-byte KB blocks; apply `awk 'NR==2{print $4}'` to read it). Gate: available KB >= 104857600 (100 GiB); otherwise stop. Record the host's actual available KB (and the raw line) as R6 evidence |

Commands (M = the `--map` file; run from the provider-services checkout; `KX_ENV` is not needed because nothing writes):

```
# provider
SYNC_SOURCE_URL=<platform>  SYNC_TARGET_URL=<kiorly_provider>    node scripts/provider-group-sync.mjs verify  --map $M --group PROVIDER    --kernel --mode equal [--as-of <freeze ISO>]
SYNC_TARGET_URL=<kiorly_provider>                                 node scripts/provider-group-sync.mjs orphans --map $M --group PROVIDER    --kernel
# marketplace
SYNC_SOURCE_URL=<platform>  SYNC_TARGET_URL=<kiorly_marketplace> node scripts/provider-group-sync.mjs verify  --map $M --group MARKETPLACE --kernel --mode equal [--as-of <freeze ISO>]
SYNC_TARGET_URL=<kiorly_marketplace>                              node scripts/provider-group-sync.mjs orphans --map $M --group MARKETPLACE --kernel
# platform
SYNC_TARGET_URL=<platform>                                        node scripts/provider-group-sync.mjs orphans --map $M --group PLATFORM    --kernel
SYNC_SOURCE_URL=<kiorly_provider>    SYNC_TARGET_URL=<platform>   node scripts/provider-group-sync.mjs verify  --map $M --group PROVIDER    --kernel --mode covered [--since <cutover ISO>] --exclude ProviderAvailabilityAudit,ProviderAvailabilityPolicy,ProviderAvailabilityPolicySet
SYNC_SOURCE_URL=<kiorly_marketplace> SYNC_TARGET_URL=<platform>   node scripts/provider-group-sync.mjs verify  --map $M --group MARKETPLACE --kernel --mode covered [--since <cutover ISO>]
```

The provider→platform `covered` verify names the three Provider-only tables that have no table in `platform`: `ProviderAvailabilityAudit`, `ProviderAvailabilityPolicy`, `ProviderAvailabilityPolicySet`. `--exclude` takes a comma-separated exact-name list and no wildcard. This runbook's map `M` is the **Marketplace ownership map** (section 2, precondition R4): those three tables are absent from that map, so they are never selected and `--exclude` is a harmless safeguard here (it does not change the selected set). The exit-4 `TARGET_TABLE_MISSING` refusal would only arise with a map that selects them, such as the `@kiorly/platform/model-databases.json` package map used by `providersplit-switch.tf` (measured by the reviewer: 126 provider tables without `--exclude`, 123 with it; Marketplace map: 123 either way). This runbook does not use that package map. The rollback runbook names the same three tables.

Expected (each line, 7 commands: 4 verify + 3 orphans): exit 0; JSON `status` is `VERIFIED` (verify) or `CLEAN` (orphans); `bad` is `[]` and `orphans` is 0. Expected table counts if the map is unchanged: provider 123, marketplace 314, platform 167 for orphans. Any `COLUMN_MISSING_IN_TARGET`, `SAME_VERSION_DIFFERENT`, `PRIMARY_KEY_MISSING_OR_DIFFERENT` or `TARGET_TABLE_MISSING` is a finding, not noise.

## 5. Metrics and evidence file

- `databases_checked` = number of the three databases (`kiorly_provider`, `kiorly_marketplace`, `platform`) for which **every** check in section 2 ran and exited 0. Must be exactly 3.
- `bad_tables` = number of distinct table names in any `bad[]` plus distinct FK child tables with `count > 0` in any `orphans` output. Must be 0.
- Record shape: `ah-c2-evidence-record/1` (`scripts/separation/ah-c2-evidence-record.mjs check <file>` before registering; the manifest is changed only by the coordinator with `register --write`). The record file must sit inside `_docs/separation`, the manifest directory: `check` and `register` take its path relative to that directory and refuse an absolute path or one that leaves it. Keys: `criterion` 8, `kind` MEASURED, `environment` TEST, `mockOnly` false, `skipped` 0, `command` (the 7 command lines without URLs), `expected` and `actual` (the per-line status and exit codes plus the three metrics, as single strings), where **`expected` and `actual` must be the same string byte for byte**: the tool compares `expected === actual` with no normalisation (no trimming, case folding, whitespace or line-ending change), and any difference is refused as `actual differs from expected`. Write `expected` before the window in one fixed canonical format and build `actual` in exactly that format from the outputs; the raw tool outputs go in `notes` or in attachment files referenced from `notes`, never into `expected` or `actual`. `measured` `{ databases_checked: 3, bad_tables: 0, verify_runs: 4, orphan_runs: 3, tables_provider: 123, tables_marketplace: 314, tables_platform: 167 }`, `shaSet` (40-hex: `clinic`, `provider-services`, `marketplace` heads at the run), `executedAtUtc`, `validUntilUtc`, `runId`, `notes` (tablesDigest values of the verify lines). No connection strings, no row values, no ids.
- A converter from the tool output to this record does not exist (readiness 8.6): additive follow-up, a code PR with class pr admission and kimi plus deepseek review. Until it exists the record is assembled by hand and the two verifiers recompute the metrics from the raw outputs in `notes` or the attachments.
- Two verifiers, at least one foreign family, record the verdict; this file never marks C8 MET.

## 6. Text fixes needed in the C8 row (manifest not edited here)

| # | Field | Today | Needed |
|---|---|---|---|
| 1 | `evidenceSource` | "scratch or window: restore-verify.mjs per database" | "window: provider-group-sync.mjs verify (equal per copied pair, covered into platform) and orphans per database (provider-services repo); restore-verify.mjs belongs to C7 and C13" |
| 2 | `threshold.text` | "bad=[] per database" | add "and orphans = 0 per database"; state that `databases_checked` and `bad_tables` are derived (no tool emits them) |
| 3 | `knownGap` and `blocker` | "Marketplace (299 tables)" | measured ownership map says MARKETPLACE 308 plus 6 kernel (314 compared); 299 matches no measured number (reconcile with the B2 table-list gap 301 vs 308, Q-147 G1) |
| 4 | `allowedEnvironments` | LOCAL, TEST | ruling A7 item 3 says scratch does not satisfy C8; set to TEST (or coordinator confirms LOCAL is accepted only for non-3-database records) |
| 5 | readiness 8.5 and C06/C09 "No orphan check" | no tool emits it | `provider-group-sync.mjs orphans` exists |
| 6 | closure plan / proof status line | "restore-verify.mjs ... bad=[]" | the `bad=[]` output is `provider-group-sync.mjs` |

## 7. Evidence labels

| Claim | Label |
|---|---|
| Tool identification | CODE-READ plus FIXTURE_TESTED (scratch, section 3) |
| Scratch results | FIXTURE_TESTED (not C8 evidence, ruling A7 item 3) |
| Real databases reconciled, `databases_checked == 3` | **UNVERIFIED** (needs the window) |
| Window host or image wrapper, platform definition, `--as-of` freeze, real row volumes | UNVERIFIED |
| C8 | NOT MET |
