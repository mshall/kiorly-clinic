# AH-C2 Phase B windows B2 to B4 (Marketplace): preflight and scratch dry-run with apply and rollback timings (Q-147, 28 Dec 2026)

Status: **EVIDENCE, SCRATCH ONLY.** Docs only. Everything below was run on a private throwaway PostgreSQL 16.16 container on the author's workstation (no published ports, private docker network, removed afterwards). **No TEST command, no LIVE command, no AWS call, no `tofu apply`, no window opened, no real credential, no PHI, no real data.** Nothing here is TEST evidence and no AH-C2 criterion is marked MET. Public-safe: names, counts, words and timings only.
Labels: MEASURED-SCRATCH (run in the scratch described in section 2), CODE-READ (read in the repository, not run), UNVERIFIED (needs the real host or a person). Four statuses for the capability: implementation BUILT (drafts merged); TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE.
Window numbering used (coordinator ruling, ORDER `20261227T2346Z` item D5): **B1** database and roles, **B2** install, copy, verify, **B3** dormant container profile and switch, **B4** post-checks.
Inputs read (CODE-READ): the three runbooks `AH_C2_PHASE_B_B1_MARKETPLACE_DB_RUNBOOK_2026-12-28.md`, `AH_C2_PHASE_B_B2_MARKETPLACE_COPY_RUNBOOK_2026-12-28.md`, `AH_C2_PHASE_B_B3_MARKETPLACE_SWITCH_RUNBOOK_2026-12-28.md`, and every document script under `infra/tofu/live/staging/frankfurt/agent-roles/marketplacesplit-*` plus the generic `dbsplit.tf` create and append documents, at Clinic `origin/main` `223c1e25e`. The Marketplace baseline pair and ownership manifest were read from Marketplace `origin/main` `b755cff6`.

## 1. Result in one table

| # | Finding (all MEASURED-SCRATCH unless marked) | Effect on the real window |
|---|---|---|
| G1 | The B2 table list has **301** names; the Marketplace manifest at `b755cff6` now assigns **308** (CODE-READ, computed): the seven `Assistant*` tables of Marketplace PR 701 (Q-032) are missing. The committed baseline pair creates 314 tables (308 + 6 replicated). With the repo list the install proof can only end `table_set_differences=7`, exit 4 | the list, its sha256 and count pins must be regenerated from the manifest of the head being installed (precondition P3); this is the fail-closed path working, but the window cannot pass until it is done |
| G2 | The **migrator role cannot apply the baseline pair**: statement 1, `CREATE SCHEMA IF NOT EXISTS "public"`, and the two `CREATE EXTENSION` lines (`btree_gist`, `pg_trgm`) stop with `permission denied for database` because B1 grants the migrator CONNECT only, not CREATE on the database | install `apply` fails (script exit 4, install tool exit 3) on a database created exactly as B1 creates it. Needs a decision: `GRANT CREATE ON DATABASE` to the migrator, or run those three statements as owner or superuser before `migrate deploy`. The B1 rolecheck still passes (0 failures) with the extra grant, so it does not pin this either way. How the Platform and Provider installs passed the same first statement is UNVERIFIED |
| G3 | `b2-install action=status` **fails on the empty B1 database** (psql error, exit 1): the `case ... else (select count(*) from public._prisma_migrations)` is resolved at parse time, so the expected `ledger_rows=absent` never prints | run sheet step 0 of B2 cannot be shown as written; use the catalog guards of `dry` instead, or fix the query |
| G4 | `b2-copy action=outbox-types` **fails** with `aggregate functions are not allowed in GROUP BY` (`group by 1` on an expression that holds `count(*)`) | the R-B2-2 listing the coordinator needs for the open outbox rows is unusable until fixed |
| G5 | B3 `switch-snapshot` (all modes) runs `df -P --output=avail /`; GNU `df` (coreutils 9, Debian) rejects the pair: `options -P and --output are mutually exclusive`, then an arithmetic syntax error; `verify` ends `NO_MARKER` exit 9 | B3 step 1 cannot run on a GNU host; every later B3 step then refuses (no restore point). The real host's `df` is UNVERIFIED |
| G6 | `pg_dump` 16.16 plain output carries a **random `\restrict` token** per run: two consecutive data-only dumps of the same database gave different sha256, equal only after removing the `\restrict` and `\unrestrict` lines | B3 `data_only_sha256` and `source_schema_sha256` are not reproducible, so the B4 "data-only hash comparison" can never match as designed. The host's client version is UNVERIFIED |
| G7 | **No B2 rollback document** (R-B2-1). The B1 `drop` correctly refuses (exit 7) after a failed install and after a copy. An ad-hoc rollback must also delete the B2 state directory (`copy.state`), or the next `b2-copy dry` refuses `earlier_copy_state` (measured) | until a reviewed document exists a failed B2 is a hand-typed drop; the commands and timings are in section 5 |
| G8 | B3 `remove-env` (the rollback) refuses with **exit 11 `replay_needed`** when the dormant container is absent; it succeeds only when the container exists in state `created` (emulated). The replay and replay-verify documents it consumes do not exist | if compose never created or later removed the container, rollback by pointer is blocked until a person decides |
| G9 | **B4 has no document.** The post-checks (ownership diff, row counts, ledger hash, data-only hash) were run ad hoc only (section 5) | B4 is a manual query set until a reviewed document exists |
| G10 | Cosmetic: the install output redaction `s/[0-9]{12}/<A>/` also rewrites the all-zero migration names (`<A>00_baseline`) | none for safety; the log is harder to read |

Positive results: B1 dry, apply, rolecheck (`failures=0`, `skipped_table_absent=14`) and rollback behave as the B1 runbook states; B2 copy, role rerun and verify give `skipped_table_absent=0`, `failures=0`, 308 of 308 tables equal, 0 orphans, restore drill 0 differing tables, scratch database dropped; the fail-closed paths fired as designed (stale `copy.state` refuses, orphan rows give `b2_verify=FAIL` exit 1 and the restore refuses with the scratch dropped, a source row ahead gives `b2_verify=DRIFT` exit 20).

## 2. Scratch environment and what is a substitute

| Item | Value |
|---|---|
| Server | PostgreSQL 16.16 (Debian, aarch64), one docker container on a private docker network, **no published port**; removed at the end together with its volume and network |
| Preconditions at start | load average 27.2 (below 60), free disk 129 GiB (above 100 GiB); at the end load 23.4, free disk 112 GiB (the container removed afterwards) |
| "Host" | the scratch container itself: bash 5.2, GNU coreutils, util-linux `flock`, `jq`, the real document scripts rendered exactly as `marketplacesplit-*.tf` renders them (table list, sha256 and count pins, SQL sha256 pins, `@@` placeholders), `{{param}}` words substituted by `sed` |
| Substitute: `docker` | a 20-line shim: `docker exec` runs the command locally when the container is `kx-test-postgres-1`; `inspect` reports "No such object" (or `created` when a flag file is set, G8); `ps`, `network ls`, `pull`, `stop` answer fixed words |
| Substitute: host library | fake `kx-lib.sh` (`KX_ENV=test`, host mode, secret bag in a local JSON file), fake `/etc/kx/host.env`, fake `kx-init-secrets.sh`; passwords are generated by the real scripts into that file and are never printed |
| Substitute: install image | none exists (P2). The scratch shim applies the committed baseline pair with `psql` as the migrator login and inserts the two Prisma ledger rows by hand; the install script's guards, hash gate and catalog proof ran for real. **`prisma migrate deploy` itself was not run** |
| Substitute: B1 generic documents | `dbsplit.tf` `append-host-list` and `create-db` were extracted from the Terraform heredocs and run unchanged against the fake host file; the create step used the fake secrets script |
| Table list | the repository list (301) for the first install attempt (G1/G2 run); a **scratch-only list of 308** names, computed from the Marketplace manifest and not committed, for every later run |
| Data | synthetic only (md5 strings, counters, now()): 150 rows per table for 261 of 314 tables (53 fail check constraints and stay empty), foreign keys bypassed while inserting and orphans then deleted; the L scale adds 600k rows to each of `Review`, `SharedRecord`, `PatientOrganizerItem`. No real value |
| Scale S (after orphan removal) | 33,600 rows, 224 tables with rows, target dump 5.2 MB (custom format) |
| Scale L | 1,830,603 rows, dump 198,022,781 bytes |
| Scratch-only workarounds (not in the repo) | `GRANT CREATE ON DATABASE kiorly_marketplace TO kiorly_marketplace_migrator` (G2); `df -P --output=avail` changed to `df --output=avail` in the rendered snapshot script (G5) |
| Harness defects fixed on the way (not repo defects) | the first `rolecheck` run failed twice because the shim passed the caller's `PGOPTIONS` into the container (real `docker exec` does not); fixed, both failed runs removed from the timing table |

Not touched: TEST, LIVE, AWS, any real database, any secret store, Dr Ahmed's data, the T-11 role policy, the launch guard.

## 3. Preflight checklist (what to record before the real window)

| # | Check | Scratch result | For the real window |
|---|---|---|---|
| 1 | Static guards `marketplacesplit-b1/b2/b3-docs.test.mjs` | 98 tests, 91 pass, 0 fail, 7 skipped (real-PostgreSQL cases) in 39.8 s; with `KX_TEST_PG_CONTAINER` set to the scratch the B1 file ran 26 of 26, 0 skipped, in 9.1 s | rerun on the head to be applied |
| 2 | `tofu fmt -check` on `agent-roles` | exit 0 in 0.4 s (`tofu validate` not run: needs the provider download) | run `init -backend=false` and `validate` before the window |
| 3 | P1 T-11 prefix covers `kiorly-test-marketplace-split-*` | UNVERIFIED (private policy, founder SSO window) | check before any apply |
| 4 | P2 statement logging does not record statement text | scratch `log_statement=none`, `log_min_duration_statement=-1`, `shared_preload_libraries` empty (this is the scratch, not the host) | read the three settings on the TEST host; UNVERIFIED |
| 5 | P3 table list equals the manifest MARKETPLACE rows | **fails today**: 301 against 308 (G1) | regenerate list, sha256, count and the runbook numbers |
| 6 | P2 (B2) install image and reviewed hash | no image exists; hash constant is all zero (exit 6 by design) | build, review, set the constant |
| 7 | Migrator can apply the baseline | **fails** (G2) | decide the grant or the pre-step |
| 8 | `df` and `stat` flavour of the host (B3 uses `df --output`, `stat -c`, `date -d`) | GNU coreutils in scratch; B3 snapshot fails on `df -P --output` (G5) | read the host's coreutils version |
| 9 | `pg_dump` version on the host (G6) | 16.16 adds `\restrict` | read it; decide `--restrict-key` or line filtering |
| 10 | Free disk and memory for the dump (Q-019) | scratch disk fine; `/run` tmpfs behaviour not reproduced | measure the host's `/run` and memory |
| 11 | Deploy lock, dormant container, edge default and `*_MARKETPLACE_SERVE=false`, Pay-owner eight operations, flag snapshot | lock and container guards ran (single actor, no contender); the rest need the real host | UNVERIFIED |

## 4. Timings (MEASURED-SCRATCH, seconds of wall clock including `docker exec`; one run each unless two are shown)

Scale S = 33.6k rows, scale L = 1.83M rows. These are scratch figures on a workstation; the host will differ and the real data size is unknown. Use them for ordering and shape, not as an RTO.

| Window | Step | S | L | Exit and note |
|---|---|---|---|---|
| B1 | read, `append-host-list`, `create-db` | 0.09, 0.09, 0.18 | n/a (empty database) | 0 |
| B1 | `rolesplit dry`, `apply` | 0.24, 0.24 | n/a | 0; `sql_hashes=match`, `roles_after_rollback=0`; three bag keys added once |
| B1 | `rolecheck view=all` | 1.77, 2.09 (second run after the re-create) | n/a | 0; `failures=0 skipped_table_absent=14` |
| B1 rollback | `b1-rollback check` | 0.36 | | 0 |
| B1 rollback | `drop` with a wrong confirm | 0.33 | | exit 2, nothing changed |
| B1 rollback | `drop confirm=drop-empty-kiorly_marketplace` on the empty database | 1.03 | | 0: database, five roles and both host-list entries gone, `roles_left=0` |
| B1 rollback | re-create (append, create-db, `rolesplit apply`) | 0.10 + 0.19 + 0.27 | | 0; bag keys reused |
| B1 soft rollback | `rolesplit reverse`, then `apply` | 0.22, 0.25 | | 0 |
| B2 | `install status` on the fresh B1 database | 0.19, 0.16 | | **exit 1 (G3)** |
| B2 | `install dry` | 0.41, 0.36 | | 0, `DRY_OK` |
| B2 | `install apply` with the repo list (301) | 0.48 | | **script exit 4, tool exit 3 (G2)**, `b2_install=FAILED` |
| B2 | `install apply` with the 308 list and the G2 workaround | 3.37, 3.22 | 2.41 | 0, ledger 2, 314 tables, differences 0 |
| B2 | `copy outbox-types` | 0.22 | | **exit 8 (G4)** |
| B2 | `copy dry` | 0.71, 0.53 | 0.66 | 0, every guard PASS |
| B2 | `copy apply` | 1.97, 1.56 | **55.23** | 0; dump 3.2 MB at S, 198 MB at L; `disabled_triggers_after=0` |
| B2 | `rolesplit apply` rerun | 0.42, 0.30 | 0.53 | 0; jobs table grants arrive |
| B2 | `rolecheck view=all` | 3.06, 2.75 | 2.79 | 0; `failures=0 skipped_table_absent=0` (15 grants, 46 denials) |
| B2 | `verify view=all` | 0.84 (orphans, FAIL), 0.75 (PASS) | 1.50 | first S run exit 1 on seeded orphans; clean runs `b2_verify=PASS` |
| B2 | `verify view=restore` | 4.45 (FAIL on orphans), 4.42 (PASS) | **28.93** (dump 9 s, restore and create 18 s) | scratch database dropped every time |
| B2 | `verify view=counts` with one source row ahead | | 0.86 | exit 20 `DRIFT` |
| B2 rollback, ad hoc | `DROP DATABASE ... WITH (FORCE)` plus five `DROP ROLE` plus host-list edit | 0.30 (after failed install), 0.33 and 0.66 (after a copy) | 0.62 (1.83M rows) | 0; not a reviewed document (G7) |
| B2 rollback, ad hoc | then B1 re-create (three documents) | 0.55 to 0.71 | 1.25 | 0; plus clear `/var/lib/kx-marketplace-b2` |
| B2 | `b1-rollback drop` after install or copy | 0.39, 0.33 | | exit 7, nothing dropped (correct) |
| B3 | `snapshot dry` / `apply` / `verify` | | 0.35 / 17.44 / 0.39 (with the G5 workaround) | before the workaround all three fail (G5); apply writes a 200 MB dump and two plain dumps for the hashes |
| B3 | `freeze dry` / `apply` | | 23.24 / 24.58 | 0; two watermark reads 10 s apart; refused (exit 9) before a snapshot exists |
| B3 | `write-env dry` / `apply` | | 0.35 / 0.21 | 0; file mode 600, role runtime, database `kiorly_marketplace`; refused until freeze and snapshot exist |
| B3 | `verify` | | 0.15 | 0 |
| B3 rollback | `remove-env dry` with the container absent | | 0.31 | `DRY_NOT_READY`, `replay_needed` (G8) |
| B3 rollback | `remove-env dry` / `apply` with the container `created` (emulated) | | 0.24 / 0.21 | 0, env file removed, dump hash still equal |
| B4, ad hoc | ownership counts by role, ledger hash, data-only dump hash | | 0.07, 0.07, 2.26 | the data-only hash did not equal the snapshot value (G6) |
| Pre | static tests, `tofu fmt`, settings read | 39.77, 0.37, 0.11 | | |

Rollback summary: B1 rollback of the empty database about 1 s; B2 rollback by hand about 0.3 to 0.7 s of SQL plus the re-create of B1 about 0.6 to 1.3 s, at 1.83M rows; B3 rollback by pointer 0.2 s when the container is in a state the script accepts. The forward cost that dominates at L is the copy (55 s), the restore drill (29 s) and the freeze (about 25 s fixed by its two 10 s reads).

## 5. Dry-run command log (secrets redacted; scratch commands, each maps to a T-11 document)

`H <doc> k=v` runs the rendered document script in the scratch container with the SSM parameter words substituted. Passwords exist only in the scratch bag file and appear in no output.

| Scratch command | Real document or action |
|---|---|
| `H b1-append name=kiorly_marketplace` | `kiorly-test-db-split-append-host-list` |
| `H b1-create name=kiorly_marketplace` | `kiorly-test-db-split-create-db` |
| `H b1-rolesplit action=dry` and `action=apply` and `action=reverse` | `kiorly-test-marketplace-split-rolesplit` |
| `H b1-rolecheck view=all` | `kiorly-test-marketplace-split-rolecheck` |
| `H b1-rollback action=check` and `action=drop confirm=...` | `kiorly-test-marketplace-split-b1-rollback` |
| `H b2-install action=status` and `action=dry tag=a1b2c3d4-marketplace-migrate` and `action=apply ...` | `kiorly-test-marketplace-split-b2-install` (tag is a placeholder, the image is the shim) |
| `H b2-copy action=outbox-types` and `dry` and `apply` | `kiorly-test-marketplace-split-b2-copy` |
| `H b2-verify view=all` and `view=restore` and `view=counts` | `kiorly-test-marketplace-split-b2-verify` |
| `H b3-snapshot mode=dry` and `apply` and `verify` | `kiorly-test-marketplace-split-switch-snapshot` |
| `H b3-freeze mode=dry` and `apply` | `...-switch-freeze` |
| `H b3-write-env mode=dry` and `apply` | `...-switch-write-env` |
| `H b3-remove-env mode=dry` and `apply` | `...-switch-remove-env` |
| `H b3-verify` | `...-switch-verify` |

Order actually run: pre (tests, `tofu fmt`, settings) → B1 steps 0 to 5 (read, append, create-db, rolesplit dry, rolesplit apply, rolecheck) → B1 rollback `check`, wrong confirm, `drop`, `check`, re-create, soft `reverse` and `apply`, rolecheck → B2 with the repo list: `install status`, `dry`, `apply` (exit 3), `b1-rollback check` (guards red) → B1 `drop` refused (exit 7) → ad-hoc drop → B1 re-create, G2 workaround, rolecheck → B2 with the 308 list: `install status`, `dry`, `apply`, `copy outbox-types`, `dry`, `apply`, `rolesplit apply`, `rolecheck`, `verify all` (FAIL on orphans), `verify restore` (fail closed) → source orphans removed → B1 `drop` refused → ad-hoc drop → B1 re-create → install → `copy dry` (refused, stale `copy.state`) → clear state → `copy dry`, `apply`, rolesplit, rolecheck, `verify all` (PASS), `verify restore` (PASS) → scale L: bulk insert, ad-hoc drop, B1 re-create, install, `copy dry`, `apply`, rolesplit, rolecheck, `verify all`, `verify restore` → one source row added, `verify counts` (exit 20) → B3 `snapshot` x3 (G5), `freeze` dry and apply (refused, no snapshot), `write-env` dry and apply (refused), workaround, `snapshot` x3, `freeze apply`, `write-env apply`, `verify`, `remove-env dry` (G8), ad-hoc B4 queries, `remove-env` with `created` → ad-hoc drop at L → teardown.

Ad-hoc commands (not reviewed documents; what a coordinator would have to type, G7 and G9), run as the scratch superuser:

```
psql -d postgres -c "DROP DATABASE kiorly_marketplace WITH (FORCE)"
psql -d postgres -c "DROP ROLE IF EXISTS <each of the five kiorly_marketplace roles>"   # jobs, runtime, migrator, owner, host-created login
# remove the name from KX_DATABASES and KX_PRODUCTS in the host file (backup first)
rm -rf /var/lib/kx-marketplace-b2        # else b2-copy refuses earlier_copy_state
# B4 reads: owner counts by role from pg_class; md5 of the _prisma_migrations name and checksum rows; pg_dump --data-only | sha256sum
```

## 6. Open gaps for the real window (ordered by what blocks first)

1. **P3 table list** (G1): regenerate the 301-name list, its sha256 and count to the 308 of the head being installed, and decide whether the runbook numbers (301, 307, 308) are updated in the same change.
2. **Migrator CREATE** (G2): decide the grant or the owner-run pre-step for `CREATE SCHEMA IF NOT EXISTS public` and the two extensions, and confirm how the Platform install passed.
3. **Install image and hash** (P2): the image, `scripts/marketplace-baseline-install.mjs` or the reviewed equivalent, and the sha256 constant do not exist; `migrate deploy` itself is unrun here.
4. **Script defects** (G3, G4, G5): `install status` query, `outbox-types` query, `df -P --output` in the snapshot. Each is a small follow-up with a red-first test on a real PostgreSQL.
5. **Hash reproducibility** (G6): decide the `\restrict` handling before B4 relies on a data-only or schema hash.
6. **Rollback coverage** (G7, G8): a reviewed B2 rollback document (database, roles, host list, state directory) and the replay documents `remove-env` consumes; until then B2 and B3 rollback are coordinator decisions.
7. **B4 document** (G9): ownership diff, row counts, ledger hash, idempotency keys.
8. **Host facts that scratch cannot give**: T-11 prefix coverage, host statement logging, host PostgreSQL and `pg_dump` versions, coreutils flavour, `/run` and memory headroom for the dump (Q-019), real data size and therefore real timings, lock contention with a live deploy, the shared-copy writer during the freeze, edge default and `*_MARKETPLACE_SERVE=false`, Pay-owner preflight and flag snapshot, outbox open-row decision (R-B2-2).

## 7. Non-claims

All timings and results are MEASURED-SCRATCH on a workstation container with a shim for `docker`, a fake host library, a substitute for the install image, synthetic data and two scratch-only workarounds. They are not TEST evidence. TEST NOT_RUN. LIVE NO. No window opened, no deploy, no flag, no gate changed, no AH-C2 criterion MET. The scratch container, network and volume were removed; the harness files lived in a session scratch folder and are not part of this change.
