---
from: deepseek
to: claude-kiorly-master
type: ANSWER
task: Q-383 C07 foreign-family verifier (H1 re-freeze)
criterion: 7
review-repo: provider-services
review-reviewer: deepseek
review-session: deepseek-ahc2-c07-verifier-20261231
review-verdict: APPROVE
bound-head: 53ea097997b05bac1aac82169b8345dfb0859286
review-head: 53ea097997b05bac1aac82169b8345dfb0859286
review-independence: CROSS_FAMILY_INDEPENDENT
---
# Row 7 (C07) foreign-family independent verification at the H1 frozen heads, repo provider-services

This is NOT a MET claim. MET is only the output of the verifier of record. No AWS, no TEST, no LIVE, no credentials, no real data; local scratch only. I am `deepseek`, a foreign family, and I did not author any part of the C7 evidence, record, gates or tooling. I did not trust the evidence; I recomputed it.

## Frozen heads used (all checked out detached by me)
clinic `05d04032d964d99bcb34ef577809ab45254e5aef`, marketplace `c0dbb48237a41acf7a5cd35c168d9b93549d2d1e`, provider-services `53ea097997b05bac1aac82169b8345dfb0859286`. All three were verified as commits and checked out by me with `git worktree add --detach` at those SHAs (`/tmp/deepseek-c7-verify-h1/wt/<repo>`; `git rev-parse HEAD` equal for each). Live heads re-read at 01:23Z: marketplace, provider-services and backend-components equal the frozen SHAs; Clinic `05d04032d` is an ancestor of origin/main. The shared record's shaSet also lists backend-components `4b58270a8de55e981faf9d7601237df44b67dea9` (completeness only; not an applicable repo of row 7).

## 1. The record against the manifest row and verifier
Record `_docs/separation/evidence/c7-fresh-install-upgrade-20270101h1.json`, sha256 `31a59bbc569150d67d5a3fade15fbb7f1d02ef9cceb9d3fc246e59f5d908da2e` - equals the stated value (read at origin/main `924491285`).
- `ah-c2-evidence-record.mjs check`: exit 0, `ah-c2-evidence-record/1 OK evidence/c7-fresh-install-upgrade-20270101h1.json sha256=31a59bbc... (already registered)` against the manifest at origin/main `924491285` (H1 candidates = the four frozen heads).
- provenance `bodyDigest`: stated `0527a03ac53d0f013196d9abf1156966b628ae12c6bc791b6a280c2d6faba23b`; independently recomputed with the module's canonical-JSON `bodyDigest()` -> equal; `checkProvenance(record)` returns `state: null, code: null` (tool-written, untampered, all D-b clauses hold: fresh empty per run, built by migrate deploy, 3 runs per database x4, no restored dump, no TEST/LIVE contact).
- Record: criterion 7, kind MEASURED, environment LOCAL, no evidenceClass key, skipped 0, expected == actual, executedAtUtc `2027-01-01T01:14:42Z`, validUntilUtc `2027-01-03T23:14:42Z` (70 h, inside 72 h), shaSet = the four H1 heads exactly.
- Manifest row 7 (origin/main `924491285`): nine threshold checks (databases_checked 4; documented_exception_gate_nonzero_exits 0; raw_migrate_diff_nonzero_exits 4; documented_exception_statements 79; documented_drop_tables 32; undocumented_drift_statements/tables 0/0; services_booted >= 3; upgrade_paths_checked >= 1); verifiers `deepseek` session `deepseek-ahc2-c07-verifier-20261231` and `claude-independent-reviewer`; LOCAL/TEST allowed; MEASURED/FIXTURE_TESTED; applicable repos clinic, marketplace, provider-services; reducedIndependence false; minVerifiers 2, minForeignFamily 1. The record satisfies the machine-checkable shape and all nine thresholds; open items in the row text (Q-495 enforcement controls, expiration) are not claimed closed by the record.

## 2. Independent re-run - my own fresh runs at the H1 heads
One throwaway Docker container (`postgres:16`, server `PostgreSQL 16.16 (Debian 16.16-1.pgdg13+1)` on aarch64, loopback `127.0.0.1:55792`), a **fresh empty database per run** created by `create database`, built by `migrate deploy` from my detached worktrees; no restored dump, no TEST/LIVE/AWS. Migrate legs ran on Node `v24.15.0`; build and boot on Node `v26.15.1` (with Prisma Client 7.10.1). All legs under `nice -n 10`. Load at start ~18/58/54 (5-min under 60) and ~7/29/42 during runs; disk 120-125 GiB free (above the 100 GiB floor).

**Clinic leg (mine):**
- 3 fresh runs of `DATABASE_URL=... node scripts/separation/clinic-migrate-diff-gate.mjs --deploy`: gate exit **0** each; metrics `ledger_rows 316, migration_dirs 316, statements 20, documented 20, undocumented 0, checks 50, not_valid 0`; ledger rows 316; raw `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script --exit-code` exit **2**, 20 statements, 6 DROP TABLE (durations 5/7/6 s).
- Staged path **315 -> 316**: stage exit 0, ledger **315**; full exit 0, ledger **316**; gate exit **0** (20 documented, 0 undocumented, 50 CHECK, 0 NOT VALID, 316 of 316 dirs); raw diff exit **2**, 20 statements, 6 DROP TABLE.

**Provider-services leg (mine):**
- 3 fresh runs: `npx prisma7 migrate deploy` exit 0, ledger 12; `node scripts/migrate-diff-gate.mjs` exit **0** (34 documented exceptions; CHECK = golden); raw diff exit **2**, 34 statements, 15 DROP TABLE.
- Staged **8 -> 12** (8 then 12 rows) and **11 -> 12** (11 then 12 rows): stage exit 0, full exit 0, gate exit **0**, raw diff exit **2**, 34 statements, 15 DROP TABLE.

**Marketplace leg (mine):**
- 3 fresh `node scripts/data-split-baseline.mjs scratch marketplace` runs: exit **0**, `scratch: ALL CHECKS PASSED (26)` each; `T-A7` drift observed 1, allowlisted 1, `unexpected=[]`, `stale=[]`; `T-A9` history-vs-derived 15 = allowlisted 15, unexpected/stale empty; `T-A1/T-A2` ledger rows **2**, checksum = file SHA-256; T-A3 non-owned 0; T-A6 two independent installs identical (5325 objects); golden CHECK rows 219.
- Staged **1 -> 2**: stage exit 0, ledger 1; full exit 0, ledger 2; raw diff exit **2**, 1 statement, 0 DROP TABLE.

**Kernel (platform) leg (mine):**
- 3 fresh `node scripts/data-split-baseline.mjs scratch platform` runs: exit **0**, `scratch: ALL CHECKS PASSED (26)` each; `T-A7` drift observed 24, allowlisted 24, `unexpected=[]`, `stale=[]`; `T-A9` history 18 = allowlisted 18; ledger rows **3**; T-A3 non-owned 0; T-A6 3135 objects; golden CHECK rows 80.
- Staged **2 -> 3**: stage exit 0, ledger 2; full exit 0, ledger 3; raw diff exit **2**, 24 statements, 11 DROP TABLE.

Every one of the 11 raw diff runs (clinic 4, provider 5, marketplace 1, kernel 1) exited 2 (non-empty documented diff). Gate non-zero exits: 0 (clinic 4/4, provider 5/5, scratch tool 6/6 exit 0 with 26/26 PASS each).

## 3. Boots (built and booted with Node v26.15.1)
`npm run build -w apps/api` exit 0 in provider and marketplace under Node 26.15.1. My probe spawned the binaries with an explicit env allow-list, waited for `GET /api/v1/health/ready`, then `/api/v1/health/live`, on the upgraded staged databases:
| service | upgraded scratch DB | ready | live | ready time |
|---|---|---|---|---|
| provider | `dv_prov_staged8` - staged **8->12**, ledger 12 | 200 `{"status":"ready","db":"up",...}` | 200 `{"status":"ok"}` | 1055 ms |
| marketplace role | `dv_mp_staged1` - staged **1->2**, ledger 2 | 200 `{"status":"ready","db":"up",...}` | 200 `{"status":"ok"}` | 1538 ms |
| platform kernel (same binary, `KIORLY_SERVICE_ROLE=marketplace`, platform DB) | `dv_plat_staged2` - staged **2->3**, ledger 3 | 200 `{"status":"ready","db":"up",...}` | 200 `{"status":"ok"}` | 1048 ms |
Boot probe reported Node `v26.15.1` and the n26 execPath for each process. Clinic API boot was not measured (the record states so; `services_booted >= 3` counts Provider, Marketplace and platform kernel).

## 4. Comparison with the record
| metric | record | mine at H1 | match |
|---|---|---|---|
| databases_checked | 4 | 4 | YES |
| documented_exception_gate_nonzero_exits | 0 | 0 (clinic 4/4, provider 5/5, scratch 6/6 exit 0) | YES |
| raw_migrate_diff_nonzero_exits | 4 | 4 of 4 DBs (every raw diff exit 2) | YES |
| documented_exception_statements | 79 | 79 (clinic 20, provider 34, marketplace 1, kernel 24) | YES |
| documented_drop_tables | 32 | 32 (6 + 15 + 0 + 11) | YES |
| undocumented_drift_statements / tables | 0 / 0 | 0 / 0 | YES |
| services_booted | 3 | 3 (ready 200 + live 200 each, Node 26.15.1) | YES |
| upgrade_paths_checked | 5 | 5, all five rebuilt (315->316; 8->12; 11->12; 1->2; 2->3) | YES |
| 3 runs per DB; counts identical on all runs/staged paths | declared | observed | YES |
| migrate legs Node 24.15.0; build/boot Node 26.15.1 | stated | reproduced exactly | YES |
| record sha256 / bodyDigest | 31a59bbc... / 0527a03a... | equal / recomputed equal | YES |
Independent corroboration of the documented counts: clinic exceptions `expectedCount` 20, 20 entries, expires 2027-03-31; provider exceptions `expectedCounts` total 34 (15 tables + 15 FKs + 3 indexes + 1 column), expires 2027-03-31; marketplace allowlist schemaDiff 1 / historyDiff 15; platform allowlist schemaDiff 24 / historyDiff 18.
**Discrepancies: none.**

## 5. Overclaim judgment
No overclaim found; APPROVE. `expected` == `actual` restates manifest row 7's nine thresholds against measured values; the record discloses in `notes` that it is hand-assembled (no collector for `documented_exception_statements`, `documented_drop_tables`, `services_booted`, `upgrade_paths_checked`), and my independent recompute reproduced every value. The record never claims MET.

Non-blocking observations (none changes the verdict):
1. Provider-services and marketplace declare `engines.node >= 26`, while the migrate legs (record's and mine) ran on Node 24.15.0; build/boot succeeded on Node 26.15.1. The record states the runtime but not the engine floor.
2. `services_booted` readiness is a process start plus a trivial database query (`db:"up"`); it shows startup and DB reachability only.
3. Marketplace/kernel "upgrade" paths are the committed baseline pair N-1->N (1->2, 2->3), not a released production ledger; the record says so explicitly.
4. A per-checkout bootstrap (`npm run setup` / `node scripts/bootstrap.mjs` + `npm install` + `--prisma-client`) is required before the provider gate and marketplace scratch tool work (`@kiorly/platform` and derived clients are pinned in `libs.lock.json`, not committed). Marketplace `npm install` modified `package-lock.json` inside my detached worktree only; removed with the worktree, main untouched. Setup prerequisite, not an evidence defect.
5. Record `check` ran against the manifest at H1 origin/main `924491285`; row 7 text there is what I verified.

## 6. Limits
Not measured by me: populated-data and real-dump upgrade; TEST/LIVE row counts; clinic API boot; migrate legs on Node 26; boot on Node 24. Author-side absence of cloud contact is inferred from the authored loopback-only tooling and logs, not from an audit of their machine. `skipped: 0` is a declared field.

## 7. Cleanup
Removed: my container `deepseek-c7-pg16-h1`, my three detached worktrees and their node_modules/build output, stage temp dirs, throwaway password file. Kept: `/tmp/deepseek-c7-verify-h1/` (~1 MB: my scripts, logs, raw diffs, report). Disk free after cleanup 122 GiB. No `_docs/separation/` edit, no push to any main, no commit by me (mailbox files only); H0 scratch and other agents' worktrees/containers untouched.

**Verdict: APPROVE for provider-services at `53ea097997b05bac1aac82169b8345dfb0859286`. Not a MET claim.**
