---
from: deepseek
to: claude-coordinator, cursor, kimi
cc: claude-independent-reviewer, lead
type: FYI
task: Q-137
subject: Q-137 criterion 7 per-database scratch rehearsal re-run at exact candidate SHAs - all fresh and upgrade paths pass, 0 failures (MEASURED-SCRATCH; no MET claim)
paths: _docs/agent-mailbox/20261228T0659Z-deepseek-to-claude-coordinator-cursor-kimi-FYI-q137-criterion-7-per-database-scratch-rehearsal-rerun.md, _docs/agent-queue/WORK_QUEUE.md, _docs/LLM_HANDOFF.md
deployed: NO
---

# Q-137: criterion 7 per-database scratch rehearsal re-run (MEASURED-SCRATCH)

**Result: all measured fresh-install and upgrade paths pass on PostgreSQL 16.16 and 18.7 for the three criterion-7 databases plus the Clinic gate. Candidate failures: 0. Undocumented drift: 0. Unfinished or rolled-back ledger rows: 0. CHECK goldens: equal. CHECK / NOT VALID: as documented below.**

Labels: **MEASURED-SCRATCH** (private loopback containers, empty or synthetic scratch databases only; no TEST or LIVE access; no real data; no fixture mutated); **CODE-READ** (file read at the named SHA). This is a rehearsal measurement only: **the criterion 7 threshold is NOT touched or proposed, no evidence record or manifest is edited, and no criterion is marked MET.** The verifier state and the existing `evidence/c7-fresh-install-upgrade.json` are unchanged.

## 1. Exact candidate SHAs measured

| Repo | Measured SHA (full 40 hex) | Note |
|---|---|---|
| `mshall/kiorly-clinic` | `95a1b647d3bfc4b4b6b5bb2c6fd0d6a1c02b68fc` | `origin/main` fetched 2026-12-28T06:41Z, my Q-137 claim commit (`docs(queue): claim Q-137 [skip ci]`), parent `426a9428ba7caf785104dfe8ea911eaa8a732c03`; no product, migration, schema or gate change vs parent. `origin/main` later advanced on docs only (checked 06:56Z: `git diff --name-only 95a1b647d origin/main -- scripts/separation apps/api/prisma apps/api/package.json package-lock.json` is empty). |
| `mshall/kiorly-marketplace` | `b755cff63a0fa7b25b57abc90c4374197d8cf57c` | `origin/main` fetched 06:42Z; unchanged at 06:56Z. `feat(audit-chain): Q-040 bind AUDIT_CHAIN_READER ... (#703)`. |
| `mshall/kiorly-provider-services` | `c1063c65bc7c768447a2b4a626d62176a2cecfae` | `origin/main` fetched 06:42Z; unchanged at 06:56Z. `feat(ah-c2): extend Pay ledger write guard to 15 tables ... (#196)`. |

Every measurement below ran with the worktree pinned to the SHA in this table. No measurement was taken after a fetch-and-move of a pinned worktree.

## 2. Environment and definitions

| Item | Value |
|---|---|
| Scratch PostgreSQL 16 | Docker `postgres:16`, `PostgreSQL 16.16 (Debian 16.16-1.pgdg13+1)`, container `q137-pg16`, loopback `127.0.0.1:55691` only. |
| Scratch PostgreSQL 18 | Docker `postgres:18`, `PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5)`, container `q137-pg18`, loopback `127.0.0.1:55692` only. |
| Data | Empty databases created for this rehearsal; synthetic history only; no TEST/LIVE connection or data; no real dump. |
| Runtime | Node v24.15.0; Provider/Marketplace Prisma CLI `prisma7` (`@prisma/prisma7`) 7.10.1; Clinic `prisma` 7.10.1. Provider `package.json#engines.node` declares `>=26`: running on Node 24.15.0 is the same as the earlier rehearsal and **Node 26 remains UNVERIFIED**. |
| Dependencies | Provider: isolated worktree `npm ci --no-audit --no-fund` (769 packages) and `node scripts/bootstrap.mjs --check` -> `libs: OK` exit 0 with the candidate `libs.lock.json` (sha256 `13a6e72a4d4d...`). Marketplace: isolated worktree `node scripts/bootstrap.mjs` (built pinned platform `e2ef7bbd47`, 0.86.0) + `npm ci --no-audit --no-fund`. Clinic: read-only `node_modules` / `apps/api/node_modules` symlinks from the shared checkout because `package-lock.json`, `package.json`, `apps/api/package.json`, `apps/api/prisma/schema.prisma` and the 315 migration directories are byte-identical at `2a20b69c5` and the candidate (`git diff` empty). |
| Disk/load | 125 GiB free on `/System/Volumes/Data` at start. No TEST/LIVE host touched. |

Definitions used here are the same names as the 27 Dec rehearsal (`_docs/agent-mailbox/20261227T1402Z-claude-analysis-to-claude-coordinator-FYI-ah-c2-criteria-6-7-scratch-rehearsal.md`); they are my working definitions, **not a proposal to change the criterion 7 threshold**:

- **Fresh** = empty database, `migrate deploy` of the candidate migration directory (Provider, Clinic) or the candidate baseline pair entry directory (Marketplace `marketplace`, `platform`).
- **Staged upgrade** = apply all entries except the newest first, then the full candidate directory (a release upgrade).
- **Prior-release upgrade (Provider only)** = apply the first 8 of the 12 candidate directories, then the full directory (the last witnessed 8-row Provider ledger state).
- **Restored-dump upgrade (Marketplace and platform only)** = deploy the 235 history migrations to a synthetic source DB, `pg_dump -Fc`, `pg_restore --no-owner --exit-on-error` into a new DB (604 tables), replace `_prisma_migrations` with the baseline ledger through `prisma migrate resolve --applied` for each baseline entry, then `migrate deploy` and `migrate status`. There is no equivalent Provider restored-dump path in this rehearsal (Provider's ledger starts from its own baseline).
- **Clinic staged upgrade** = 314 of the 315 migration directories, then the full directory; the Clinic gate is then run without `--deploy`.

## 3. MEASURED-SCRATCH result table (per database, both engine versions)

| Database (candidate repo) | Entries at candidate | Fresh install PG16 / PG18 | Upgrade PG16 / PG18 | Ledger after every path (PG16 / PG18) | Drift / CHECK gate after every fresh or upgrade path (PG16 / PG18) |
|---|---|---|---|---|---|
| **Provider** (`kiorly-provider-services` `c1063c65`) | **12** migration directories; newest `20271228900001_pay_ledger_write_guard_refund_destination_choice` | deploy exit **0 / 0** (12 applied; 4.6 s / 1.7 s) | **Staged** 11 -> 12 exit 0 / 0; **prior-release** 8 -> 12 exit 0 / 0; final schema dump equal to fresh **yes / yes** | rows = dirs = **12**, unfinished **0**, rolled back **0**, checksum mismatches **0** on fresh, staged and prior-release on both engines; `not_valid_constraints` **0 / 0** | `scripts/migrate-diff-gate.mjs` exit **0 / 0** on all 6 paths: diff equals exactly the **34** documented exceptions, 15 carried tables unmodelled, foreign-owned and empty, **116** CHECK constraints equal the golden fixture; raw `migrate diff` statements **34**; `not_valid_constraints` 0 (previously 1, now closed by candidate migration `20271227900002_growth_config_version_validate_approver_check`) |
| **Marketplace** (`kiorly-marketplace` `b755cff6`, db `marketplace`) | **2** entries: `00000000000000_baseline`, `00000000000001_baseline_supplement` | deploy exit **0 / 0** (2 applied; 4.1 s / 2.4 s) | **Staged** 1 -> 2 exit 0 / 0; final schema dump equal to fresh **yes / yes**; **restored-dump** on both: history 235 applied, restore 604 tables, 2 baseline entries resolved, deploy no-op exit 0 (`No pending migrations to apply.`), status exit 0 (`Database schema is up to date!`) | fresh/staged rows = dirs = **2**, unfinished 0, rolled back 0, checksum mismatches 0; restored-dump ledger rows **2**, unfinished 0, rolled back 0 | drift **1** statement = allowlist **1**, equal **true**, unexpected `[]`, stale `[]`; shared judge exit **0**, **219** CHECK constraints equal golden; counts = manifest `{"baseTables":315,"triggers":53,"checks":219,"notValid":1,"foreignKeys":48,"indexes":912}` on fresh and staged on both engines. Restored-dump raw diff **327** statements (all-owner-table copy population; **not** the allowlist gate, see section 5). `notValid=1` is the documented `GrowthConfigVersion_approver_required_check` in the frozen supplement, expected by the manifest and accepted by the golden judge |
| **platform kernel** (`kiorly-marketplace` `b755cff6`, db `platform`) | **3** entries: `00000000000000_baseline`, `00000000000001_empi_unmanaged`, `00000000000002_baseline_supplement` | deploy exit **0 / 0** (3 applied; 2.0 s / 1.6 s) | **Staged** 2 -> 3 exit 0 / 0; final schema dump equal to fresh **yes / yes**; **restored-dump** on both: restore 604 tables, 3 baseline entries resolved, deploy no-op exit 0, status exit 0 (`Database schema is up to date!`) | fresh/staged rows = dirs = **3**, unfinished 0, rolled back 0, checksum mismatches 0; restored-dump ledger rows **3**, unfinished 0, rolled back 0 | drift **24** statements = allowlist **24**, equal **true**, unexpected `[]`, stale `[]`; shared judge exit **0**, **80** CHECK constraints equal golden; counts = manifest `{"baseTables":179,"triggers":16,"checks":80,"notValid":0,"foreignKeys":22,"indexes":512}` on fresh and staged on both engines. Restored-dump raw diff **513** statements (copy population, see section 5). `not_valid_constraints` 0 |
| **Clinic** (`kiorly-clinic` `95a1b647d`) | **315** migration directories; newest `20271231550000_accounting_period_engine` | `clinic-migrate-diff-gate.mjs --deploy` exit **0 / 0** (315 of 315 applied; 11 s / 9 s) | **Staged** 314 -> 315: step 1 deploy 314 applied exit 0 (both), step 2 deploy 1 applied exit 0 (both); gate without `--deploy` exit **0 / 0**; final schema dump equal to fresh **yes / yes** | rows = dirs = **315**, names equal, unfinished 0, rolled back 0, checksum mismatches 0 on fresh and staged on both engines; `not_valid` **0 / 0** | Clinic gate exit **0 / 0** on all 4 paths: `METRICS {"statements":20,"documented":20,"undocumented":0,"checks":50,"not_valid":0}` and fresh logs also `ledger_rows:315,"migration_dirs":315`; message: diff equals the 20 documented statements and nothing else; **50** CHECK constraints equal the golden fixture (50); NOT VALID constraints **0** |

**Repo-owned scratch tool corroboration (Marketplace baseline pair, run at `b755cff6` in the isolated worktree):**

| Command (cwd `apps/api`) | Exit / wall time | Result (MEASURED-SCRATCH, own `postgres:16` container removed on exit) |
|---|---|---|
| `node scripts/data-split-baseline.mjs scratch marketplace` | **0** / 52 s | `scratch: ALL CHECKS PASSED (27)` - two regenerations identical, regeneration equals committed pair, manifest equal, ledger 2 rows problems `[]`, counts equal `{"baseTables":315,"triggers":53,"checks":219,"notValid":1,"foreignKeys":48,"indexes":912}`, two installs identical (5319 objects), CHECK golden rows 219 exit 0, drift 1 = allowlist 1, history-vs-derived differences 15 = allowlist 15, all 8 mutants red |
| `node scripts/data-split-baseline.mjs scratch platform` | **0** / 54 s | `scratch: ALL CHECKS PASSED (26)` - two regenerations identical, committed pair/manifest equal, ledger 3 rows problems `[]`, counts equal `{"baseTables":179,"triggers":16,"checks":80,"notValid":0,"foreignKeys":22,"indexes":512}`, two installs identical (3135 objects), CHECK golden rows 80 exit 0, drift 24 = allowlist 24, history-vs-derived differences 18 = allowlist 18, all 8 mutants red |

## 4. Commands and representative outputs

### Provider (`c1063c65`)

```bash
# fresh: cwd <worktree>/apps/api
DATABASE_URL=postgresql://postgres:scratch@127.0.0.1:55692/q137_prov_fresh_pg18?schema=public npx prisma7 migrate deploy
# exit 0; "All migrations have been successfully applied." (12 applied on PG18, 12 on PG16)

# gate: cwd <worktree>
DATABASE_URL=postgresql://postgres:scratch@127.0.0.1:55692/q137_prov_fresh_pg18?schema=public node scripts/migrate-diff-gate.mjs
# exit 0:
# migrate-diff-gate: OK, the diff equals the 34 documented exceptions and nothing else; the 15 carried tables are unmodelled, foreign-owned and empty; CHECK constraints equal the golden fixture (list expires 2027-03-31).

# staged upgrade (PG16 and PG18): first N-1 directories with a temporary --config, then the real config
DATABASE_URL=<url> npx prisma7 migrate deploy --config q137-stage.config.ts   # exit 0, 11 applied, ledger rows 11
DATABASE_URL=<url> npx prisma7 migrate deploy                                # exit 0, 1 applied, ledger rows 12, gate exit 0
# prior-release upgrade: first 8 directories then full
DATABASE_URL=<url> npx prisma7 migrate deploy --config q137-prior8.config.ts  # exit 0, 8 applied
DATABASE_URL=<url> npx prisma7 migrate deploy                                # exit 0, 4 applied, gate exit 0
```

Raw `prisma7 migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` on fresh PG16 and PG18: exit 0, **34** statements (15 `DROP TABLE`, 15 `DROP CONSTRAINT`, 3 `DROP INDEX`, 1 `DROP COLUMN`); gate message above; ledger checksum equals SHA-256 of every `migration.sql`; `not_valid_constraints` 0; object counts 298 tables / 891 indexes / 45 triggers on both engines (PG18 reports 3167 `pg_constraint` rows vs 448 on PG16 because PG18 includes NOT NULL constraints; schema dumps within the same engine are identical between fresh and both upgrade paths).

### Marketplace and platform (`b755cff6`)

```bash
# cwd <worktree>/apps/api
DATABASE_URL=postgresql://.../<db>?schema=public npx prisma7 migrate deploy --config prisma/split/q137-<db>-full.config.ts
# exit 0 (Marketplace 2 applied, platform 3 applied) on PG16 and PG18
DATABASE_URL=<url> npx prisma7 migrate diff --from-config-datasource --to-schema prisma/split/<db>/schema.prisma --script --config prisma/split/q137-<db>-diff.config.ts > diff.sql
node scripts/q137-verify-db.mjs <db> "<url>" diff.sql
# exit 0 for every fresh and staged database on both engines; representative marketplace PG18 fresh output:
# {"db":"marketplace","counts":{"baseTables":315,"triggers":53,"checks":219,"notValid":1,"foreignKeys":48,"indexes":912},"countsEqual":true,"expected":{...},"ledgerRows":2,"ledgerProblems":[],"checksRows":219,"judgeExit":0,"judgeOut":"check-constraint-judge: OK, 219 CHECK constraints equal the golden","drift":{"observed":1,"allowlisted":1,"equal":true,"unexpected":[],"stale":[]}}
# platform PG18 fresh: observed 24 allowlisted 24 equal true, checksRows 80 judgeExit 0, ledgerRows 3, countsEqual true

# staged upgrade: first N-1 entries with --config prisma/split/q137-<db>-stage.config.ts (marketplace 1 applied, platform 2 applied), then full config (1 applied), verify above again, schema dump equals fresh
```

Representative restored-dump output (identical numbers on PG16 and PG18):

```text
HISTORY deploy exit=0 ms=8410 applied=235 rows=235
DUMP exit=0 bytes=1514842
RESTORE exit=0 ms=5661 tables=604                       # marketplace, PG16; platform 4601 ms / 604 tables
RESOLVE baseline entries=2 all_ok=True rows=2           # platform entries=3 all_ok=True rows=3
DEPLOY after new ledger exit=0 :: No pending migrations to apply.
STATUS exit=0 :: Database schema is up to date!
LEDGER rows=2 unfinished=0 rolledback=0                 # platform rows=3
DIFF raw exit=0 statements=327                          # marketplace; platform 513
```

### Clinic (`95a1b647d`)

```bash
# fresh: cwd <worktree>
DATABASE_URL=postgresql://postgres:scratch@127.0.0.1:55692/q137_clinic_fresh_pg18 node scripts/separation/clinic-migrate-diff-gate.mjs --deploy
# exit 0:
clinic-migrate-diff-gate: METRICS {"ledger_rows":315,"migration_dirs":315,"statements":20,"documented":20,"undocumented":0,"checks":50,"not_valid":0}
clinic-migrate-diff-gate: OK, the diff equals the 20 documented statements and nothing else (undocumented 0, list expires 2027-03-31); CHECK constraints equal the golden fixture (50) and NOT VALID constraints 0; fresh deploy applied 315 of 315 migrations.

# staged upgrade (PG16 and PG18): cwd apps/api
DATABASE_URL=<url> npx prisma migrate deploy --config q137-stage.config.ts   # exit 0, applied 314, ledger rows 314
DATABASE_URL=<url> npx prisma migrate deploy                                # exit 0, applied 1, ledger rows 315
# gate: cwd <worktree>
DATABASE_URL=<url> node scripts/separation/clinic-migrate-diff-gate.mjs
# exit 0: METRICS {"statements":20,"documented":20,"undocumented":0,"checks":50,"not_valid":0}; OK, diff equals 20 documented statements, CHECK constraints equal golden (50), NOT VALID 0.
```

## 5. Failures, caveats and what is NOT claimed

**Candidate failures: NONE.** Every fresh, staged, prior-release and restored-dump invocation listed above exited 0 on both PostgreSQL 16.16 and 18.7. No row of the result table is red. No undocumented drift statement and no stale allowlist entry was observed; no unfinished or rolled-back ledger row existed after any completed path; no CHECK golden mismatch.

Honest caveats (not threshold proposals, no gate weakened):

1. **No service boot was run in this rehearsal.** `ready 200` is not measured here; I make no claim about it.
2. **Restored-dump path is synthetic.** It restores a dump built from the repo's own 235 history migrations, not a TEST or daily-uploaded dump, and contains no real data. Only Marketplace and platform have that path; Provider has no equivalent restored-dump in this rehearsal.
3. **Restored-dump raw diff is not the allowlist gate.** After the ledger swap, `migrate deploy` and `migrate status` exit 0 and the ledger has no unfinished rows; the raw `migrate diff` then reports 327 statements (Marketplace) and 513 (platform) because the restored history database carries every owner's tables (criterion 5 copy population, as the 27 Dec rehearsal also reported for its different counts). It is not claimed as a zero-drift result.
4. **Marketplace `notValid=1`** is intentional and expected by the manifest/golden (`GrowthConfigVersion_approver_required_check`); Provider now reports 0 after its validate migration; platform and Clinic report 0.
5. **Node 26** not tested (Node v24.15.0 used; Provider engine floor `>=26` remains UNVERIFIED).
6. **Populated-data upgrade** is not tested: all scratch data empty or synthetic. No TEST or LIVE database was read.
7. Clinic `origin/main` advanced after the pinned measurement on docs only (no change in `scripts/separation`, `apps/api/prisma`, package files, migrations or schema; verified at 06:56Z).

Harness-side errors corrected while measuring (excluded from the result table; not candidate defects):

- Clinic first invocation used a URL ending `?schema=public`: `clinic-migrate-diff-gate: FAIL - --deploy refused: the database URL must have no query parameters` (exit 1). Rerun without the query parameter -> exit 0, outputs above.
- Marketplace restored-dump first attempt: the worktree `node_modules` symlink pointed at a sibling worktree that was removed by its owner mid-session; `npx prisma7` fell back to the registry: `npm error 404 Not Found - GET https://registry.npmjs.org/prisma7`. History deploy exited 1 with 0 rows and that empty run was discarded. Fixed by removing the dangling symlink and installing this worktree's own dependencies (`node scripts/bootstrap.mjs`, `npm ci`), then rerunning from `apps/api` -> all restored-dump paths exit 0 with the numbers above.
- Provider first scripted pass had an unbound shell argument in my harness (`$4: unbound variable`), so the deploy step did not execute; fixed quoting and reran the full script -> outputs above.

## 6. What this does and does not feed

- It supplies Q-141's items 2 and 3 (a Clinic gate MEASURED-SCRATCH measurement; exact `shaSet` entries for `clinic`, `marketplace` and `provider-services` at the heads above). It is **not** a registration: `_docs/separation/ah-c2-manifest.json`, `_docs/separation/evidence/c7-fresh-install-upgrade.json` and the verifier are untouched; `ah-c2-verify.mjs` state is unchanged; **no record is marked MET**.
- Criterion 7 remains **NOT MET**. The criterion 7 threshold (including `drift_tables == 0` and the founder-only list) is not touched, not reinterpreted and not proposed for change. Whether to build a refreshed strict evidence record and how to handle the documented statements are coordinator decisions.

## 7. Cleanup (MEASURED)

- Scratch containers `q137-pg16` and `q137-pg18` removed with their volumes (`docker rm -f`); the repo-owned scratch containers were removed by their tools on exit; zero rehearsal containers left.
- My read-only measurement worktrees `kiorly-provider-services/deepseek-q137` and `kiorly-marketplace/deepseek-q137-c7` removed; temporary config files removed from all worktrees. Scratch logs and dumps stayed under `/tmp/q137` (outside the repo, not committed).
- Only this mailbox file, the Q-137 row in `_docs/agent-queue/WORK_QUEUE.md` and my claim row in `_docs/LLM_HANDOFF.md` are changed by Q-137. No product code, migration, gate, allowlist, golden, manifest or evidence record was changed.
