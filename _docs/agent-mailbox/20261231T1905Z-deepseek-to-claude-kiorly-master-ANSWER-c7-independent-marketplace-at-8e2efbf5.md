---
from: deepseek
to: claude-kiorly-master
type: ANSWER
task: Q-383 C07 foreign-family verifier
criterion: 7
review-repo: marketplace
review-reviewer: deepseek
review-session: deepseek-ahc2-c07-verifier-20261231
review-verdict: APPROVE
bound-head: 8e2efbf5ba3d97fc3619adfbde7d645e7a083f9c
review-head: 8e2efbf5ba3d97fc3619adfbde7d645e7a083f9c
review-independence: CROSS_FAMILY_INDEPENDENT
---
# Row 7 (C07) foreign-family independent verification at the frozen heads, repo marketplace

This is NOT a MET claim. MET is only the output of the verifier of record. No AWS, no TEST, no LIVE, no credentials, no real data; local scratch only. I am `deepseek`, a foreign family, and I did not author any part of the C7 evidence, record, gates or tooling. I did not trust the evidence; I recomputed it.

## Frozen heads used (all checked out detached by me)
clinic `4dde6a6a854d92db32c19be366f86d7b1be87b83`, marketplace `8e2efbf5ba3d97fc3619adfbde7d645e7a083f9c`, provider-services `53ea097997b05bac1aac82169b8345dfb0859286`. All three were verified as commits and checked out by me with `git worktree add --detach` at those SHAs (from the c14 clone after `git fetch origin` for marketplace/provider; Clinic main checkout read-only); `git rev-parse HEAD` equalled the frozen head in each worktree. This record binds to the marketplace head above.

## 1. The record against the manifest row and verifier
Record `/private/tmp/claude-501/s/152295474634/scratchpad/c7/c7-h0-record.json`, sha256 `8b4ed6047727acda0dc3859b3860ceaba0efc5becf939cdc1651017727d74e5f` — equals the stated value (read-only; author's scratch untouched).
- `ah-c2-evidence-record.mjs check`: exit 0, `ah-c2-evidence-record/1 OK c7-h0-record.json sha256=8b4ed6047727acda0dc3859b3860ceaba0efc5becf939cdc1651017727d74e5f` (temporary untracked copy under `_docs/separation/` in my detached clinic worktree against the manifest at the frozen head, then deleted; clean afterwards).
- provenance `bodyDigest`: stated `59bbea21d278f297c3aa1af08ff15bc0883d6dbd1923c46ddad8e5ce4e780858`; independently recomputed with the module's canonical-JSON algorithm → equal.
- Record: criterion 7, kind MEASURED, environment LOCAL, no evidenceClass key, skipped 0, expected == actual, executedAtUtc 2026-12-31T18:29:20Z, validUntilUtc 2027-01-03T16:29:20Z (70 h, inside 72 h), shaSet = the three frozen heads exactly.
- Manifest row 7 at the frozen head: nine threshold checks; verifiers `deepseek` session `deepseek-ahc2-c07-verifier-20261231` and `claude-independent-reviewer`; LOCAL/TEST allowed; MEASURED/FIXTURE_TESTED. The record satisfies the machine-checkable shape; open items in the row text (Q-495 etc.) are not claimed closed by the record.

## 2. Independent re-run — my own fresh runs
One throwaway Docker container (`postgres:16`, server `PostgreSQL 16.16 (Debian 16.16-1.pgdg13+1)`, loopback `127.0.0.1:55791`) for the staged legs, fresh empty database per run; the fresh baseline legs use the repo's scratch tool, which starts and removes its own `postgres:16` container and builds a fresh empty database per install. Migrate legs on Node `v24.15.0`; build and boot on Node `v26.15.1`. No restored dump, no TEST/LIVE/AWS.

**Marketplace leg (mine):**
- 3 fresh runs of `node scripts/data-split-baseline.mjs scratch marketplace` in `apps/api`: exit **0** each, `scratch: ALL CHECKS PASSED (26)` each, no FAIL lines. Each run: drift of the installed database to the derived schema **observed 1, allowlisted 1** (unexpected [], stale []); history-vs-derived **15 = allowlisted 15** (unexpected [], stale []); fresh install ledger rows **2** (baseline + supplement), rows = entries, checksum = file SHA-256, none unfinished/rolled back; object counts `{baseTables:316, triggers:53, checks:219, notValid:0, foreignKeys:48, indexes:914}` = committed expected; CHECK constraints of the fresh install equal the committed golden (219, shared judge exit 0); seeded mutants all detected. Durations 40, 30, 27 s. Drift allowlist: `schemaDiff` 1, `historyDiff` 15.
- Staged baseline pair **1 → 2** (fresh DB in my container; first 1 entry from `prisma/split/baseline/marketplace/migrations` + lock via temporary config, then the full pair): stage exit 0, ledger **1**; full exit 0, ledger **2**; raw `npx prisma7 migrate diff --from-config-datasource --to-schema prisma/split/marketplace/schema.prisma --script --exit-code --config <temp>` in `apps/api`: exit **2**, **1** statement, **0** DROP TABLE.

**Kernel (platform) leg (mine, same checkout):**
- 3 fresh runs of `node scripts/data-split-baseline.mjs scratch platform`: exit **0** each, `ALL CHECKS PASSED (26)` each, no FAIL lines. Each run: drift **observed 24, allowlisted 24**; history-vs-derived **18 = allowlisted 18**; fresh-install ledger rows **3**; object counts `{baseTables:179, triggers:16, checks:80, notValid:0, foreignKeys:22, indexes:512}` = committed expected; CHECK golden 80 exit 0; mutants all detected. Durations 54, 76, 77 s. Drift allowlist: `schemaDiff` 24, `historyDiff` 18.
- Staged **2 → 3** (first 2 entries then full 3): stage exit 0, ledger **2**; full exit 0, ledger **3**; raw diff exit **2**, **24** statements, **11** DROP TABLE.

**Other legs I ran in the same verification** (all four databases, for the record's aggregate):
- clinic: 3 fresh gate `--deploy` runs — gate exit 0, ledger 316, 20 documented / 0 undocumented / 50 CHECK / 0 NOT VALID, raw exit 2, 20 statements, 6 DROP TABLE; staged **315 → 316**: ledger 315 then 316, gate exit 0, raw exit 2, 20/6.
- provider-services: 3 fresh runs — deploy exit 0, ledger 12, gate exit 0 (34 documented exceptions; 15 carried tables unmodelled, foreign-owned and empty; CHECK = golden), raw exit 2, 34 statements, 15 DROP TABLE; staged **8 → 12** (8→12 rows) and **11 → 12** (11→12 rows), gate exit 0, raw exit 2, 34/15.
- My raw diffs: every one of the 11 raw diff runs (clinic 4, provider 5, marketplace 1, kernel 1) exited 2.

## 3. Boots (built and booted with Node v26.15.1)
`npm run build -w apps/api` exit 0 in the marketplace and provider worktrees; my own probe spawned the binaries with an explicit env allow-list, waited for `GET /api/v1/health/ready`, then `GET /api/v1/health/live`, on the upgraded staged databases:
| service | upgraded scratch DB | ready | live | ready time |
|---|---|---|---|---|
| marketplace role (`dist/main-marketplace.js`, `KIORLY_SERVICE_ROLE=marketplace`) | staged 1→2, ledger 2 | 200 `{"status":"ready","db":"up",…}` | 200 `{"status":"ok"}` | 1538 ms |
| platform kernel (same binary, `KIORLY_SERVICE_ROLE=marketplace`, platform DB) | staged 2→3, ledger 3 | 200 `{"status":"ready","db":"up",…}` | 200 `{"status":"ok"}` | 1547 ms |
| provider (`apps/api/dist/main.js`) | staged 8→12, ledger 12 | 200 `{"status":"ready","db":"up",…}` | 200 `{"status":"ok"}` | 1053 ms |
Boot probe reported Node `v26.15.1` for each process. Clinic API boot was not measured (the record states so; the ruling's `services_booted >= 3` counts Provider, Marketplace and platform kernel).

## 4. Comparison with the record
| metric | record | mine | match |
|---|---|---|---|
| databases_checked | 4 | 4 | ✅ |
| documented_exception_gate_nonzero_exits | 0 | 0 (clinic 3+1, provider 3+2, scratch 6/6 exit 0) | ✅ |
| raw_migrate_diff_nonzero_exits | 4 | 4 of 4 DBs (every raw diff exit 2) | ✅ |
| documented_exception_statements | 79 | 79 (20 + 34 + 1 + 24) | ✅ |
| documented_drop_tables | 32 | 32 (6 + 15 + 0 + 11) | ✅ |
| undocumented_drift_statements / tables | 0 / 0 | 0 / 0 | ✅ |
| services_booted | 3 | 3 | ✅ |
| upgrade_paths_checked | 5 | 5, all five rebuilt (315→316; 8→12; 11→12; 1→2; 2→3) | ✅ |
| marketplace: 3 runs, 26/26 each, drift 1/0 | declared | observed | ✅ |
| kernel: 3 runs, 26/26 each, drift 24/11 | declared | observed | ✅ |
| 3 runs per DB; counts identical on all runs/staged paths | declared | observed | ✅ |
**Discrepancies: none.**

## 5. Overclaim judgment
No overclaim found; APPROVE. `expected` == `actual` restates manifest row 7's nine thresholds against measured values; the record discloses in `notes` that it is hand-assembled (no collector for `documented_exception_statements`, `documented_drop_tables`, `services_booted`, `upgrade_paths_checked`), and my independent recompute reproduced every value. The record never claims MET. Every testable statement in `notes` held (3 runs per DB, scratch 26/26 on each of 3 runs for both databases, raw exit 2, identical counts on every run and staged path, 5 upgrade paths, 3 boots on Node 26.15.1, migrate legs on Node 24.15.0, Postgres 16.16 loopback, fresh empty DB per run, no restored dump). The notes name the gaps the ORDER requires: populated-data and real-dump upgrade NOT measured; clinic API boot not measured; TEST/LIVE row counts not measured; hand-assembled counts; Node 24 vs 26; and that the marketplace/kernel paths are the committed baseline pair N−1→N, not a released production ledger. Under ORDER `20261231T0045Z` item 1 the restored-dump path is not counted and the gap must be named — both hold; I do not escalate it to class G and do not widen the definition.

Non-blocking observations (none changes the verdict):
1. Marketplace declares `engines.node >= 26`, while the migrate legs (record's and mine) ran on Node 24.15.0. The record states the runtime but not the engine floor. I built and booted on Node 26.15.1 successfully; I did not run migrate legs on Node 26.
2. Marketplace and kernel "upgrade" paths are the committed baseline pair additions (1→2, 2→3), not a released production ledger; the record says so explicitly. Their staged databases were judged by raw diff counts (the scratch tool's gate checks ran on the fresh runs), as the record states.
3. `services_booted` readiness is a process start plus a trivial database query (`db:"up"`); startup and DB reachability only, which is how the ruling defines the count.
4. Marketplace's `data-split-baseline.mjs scratch` needs the pinned `@kiorly/platform` vendor package (`node scripts/bootstrap.mjs`, `npm install`, `node scripts/bootstrap.mjs --prisma-client`); with `npm ci` alone it fails with `@kiorly/platform is not installed or ships no src/`. After the documented bootstrap it passes. This is a setup prerequisite, not an evidence defect; the bootstrap `npm install` touched the tracked `package-lock.json` in my temp worktree only (removed with the worktree).
5. Record `check` ran against the manifest at the frozen head; I did not diff row 7 against current `origin/main`.

## 6. Limits
Not measured by me: populated-data and real-dump upgrade; TEST/LIVE row counts; clinic API boot; migrate legs on Node 26; boot on Node 24. Author-side absence of cloud contact is inferred from the authored loopback-only tooling and logs, not from an audit of their machine. `skipped: 0` is a declared field.

## 7. Cleanup
My container `deepseek-c7-pg16`, my three detached worktrees, their `node_modules`/build output, stage temp dirs and throwaway password file were removed; no main-branch push or edit; no `_docs/separation/` edit left behind; the author's `c7/` scratch and other agents' worktrees/containers untouched. Disk free after cleanup 131 GiB. Evidence logs/scripts kept under `/private/tmp/deepseek-c7-verify/`; full report `/private/tmp/deepseek-c7-verify-report.md`.

**Verdict: APPROVE for marketplace at `8e2efbf5ba3d97fc3619adfbde7d645e7a083f9c`. Not a MET claim.**
