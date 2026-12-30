# AH-C2 Phase B window B2 (Marketplace): A3 install, data copy, verify, restore-verify, role rerun (28 Dec 2026)

Status: **DRAFT, INERT.** Documents, scripts and a test only. Nothing in this file or its PR was applied to any database, host, AWS account or environment; `tofu apply` and every run below is a coordinator window action (TEST only, no LIVE). No secret, account id, host id or real data; placeholders only. Public-safe.
Labels: CODE-READ, FIXTURE_TESTED (stubbed `docker`; plus a 3-table scratch PostgreSQL 16.13 run of the scripts, section 8), UNVERIFIED. No AH-C2 criterion is marked MET.
Inputs: `AH_C2_PHASE_B_COORDINATOR_DECISIONS_2026-12-27.md` (DR-1: **A3 for `kiorly_marketplace`**, the committed generated baseline pair applied by plain `migrate deploy`, accepted 28 Dec; DR-2 P-A; item 3: a gate reads the manifest, not a number), `AH_C2_PHASE_B_MARKETPLACE_OWN_DB_DESIGN_2026-12-26.md` (steps 2, 3, 5; owner-side checks), the merged B1 runbook `AH_C2_PHASE_B_B1_MARKETPLACE_DB_RUNBOOK_2026-12-28.md`, the open B3 switch documents (Clinic PR 838), and the Provider pattern (`providersplit.tf` migrate, copy, verify-equal, snapshot restore drill; `platformsplit-migrate.*`).
Scope: **B2 only**: the A3 pair on the empty database, copy of the Marketplace-owned tables, verify, restore-verify, rerun of the B1 role documents. The switch (PR 838), the container and the post-checks are not here; no file of PR 838 or B1 is edited.

## 1. File map

| Provider / platform pattern | Marketplace B2 | Difference |
|---|---|---|
| `provider-migrate` (`migrate-apply`), `platformsplit-migrate.sh` | `marketplacesplit-b2-install.sh` (`kiorly-test-marketplace-split-b2-install`) | installs the committed pair; refuses a non-empty database (relations, types, routines, extensions, large objects, ledger, sessions); proves the result from the catalog; propagates the tool's exit code (the platform document always exited 0) |
| `provider-group-sync copy` (tool in an image) | `marketplacesplit-b2-copy.sh` (`kiorly-test-marketplace-split-b2-copy`) | no image tool: one `pg_dump --data-only --serializable-deferrable` of the listed tables restored by `pg_restore --single-transaction`; the shared database is only read |
| `verify-equal`, snapshot restore drill | `marketplacesplit-b2-verify.sh` (`kiorly-test-marketplace-split-b2-verify`) | views `catalog`, `counts`, `fk`, `roles`, `restore`, `all` |
| (generic) | `marketplacesplit-b2-lib.sh`, `marketplacesplit-b2-tables.txt`, `marketplacesplit-b2.tf` | shared prelude, the 308 listed tables, the three documents |
| B1 `marketplacesplit-roles*` | **reused as is** | `rolesplit action=apply` rerun and `rolecheck view=all` after the copy |
| static guard | `scripts/separation/marketplacesplit-b2-docs.test.mjs` | static pins plus stub-docker behavioural tests |

All documents use the T-11 prefix. Whether the private role policy covers `kiorly-test-marketplace-split-*` is UNVERIFIED and checked in the founder SSO window (same open point as B1 and B3).

## 2. Window preconditions (hard; a failed one stops the window)

| # | Precondition | How | Today |
|---|---|---|---|
| P1 | B1 done: database, four roles, three bag keys, rolecheck `failures=0` | B1 run sheet steps 0 to 6 | NOT_RUN |
| P2 | Install image: a Marketplace migrate image whose `scripts/marketplace-baseline-install.mjs` (or the reviewed equivalent that runs `prisma migrate deploy` on `apps/api/prisma/split/baseline/marketplace/migrations`) exists, and its sha256 is set in `mp_b2_install_sha` | reviewer sets the constant; until then `dry` and `apply` of the install refuse with exit 6 | UNVERIFIED (no image, path is a proposal) |
| P3 | Table list current: `marketplacesplit-b2-tables.txt` equals the MARKETPLACE rows of `table-database-map.json` of the Marketplace head being installed | regenerate and review the diff if the manifest moved; the documents also compare the list with the installed catalog at run time (exit 7 on drift) | derived at Marketplace `b755cff6` (Q-228; was 301 at `7d37e0f9`, the seven `Assistant*` tables of Marketplace PR 701 were added): 308 MARKETPLACE tables, 6 replicated kernel tables, 314 tables in the committed baseline, 315 with the ledger (the design note of 26 Dec still says 299 and 5) |
| P4 | Statement logging of the B1 window (open point of B1: role passwords in statement text) | same record as B1 | UNVERIFIED |
| P5 | No writer starts on `kiorly_marketplace`: the dormant container stays down (the documents refuse when it is up or its state is unreadable) | automatic | n/a |

## 3. Run sheet (coordinator window; one TEST apply at a time; `dry` first)

| Step | Document and parameters | Expected |
|---|---|---|
| 0 | `b2-install action=status` | `ledger_rows=absent`, `user_tables=0` |
| 1 | `b2-install action=dry tag=<8 hex>-marketplace-migrate` | all guards pass, `install_tool_hash=match`, tool dry output, `b2_install=DRY_OK` |
| 2 | `b2-install action=apply tag=...` | `b2_install=APPLIED`: ledger exactly the two committed entries, both finished; user tables equal the 308 listed plus the 6 replicated kernel tables |
| 3 | `b2-copy action=dry` | every guard `PASS`, `source_rows_total`, `b2_copy=DRY_READY` |
| 4 | `b2-copy action=apply` | `restored=yes (one transaction)`, `sequences_realigned=yes`, `disabled_triggers_after=0`, `b2_copy=APPLIED` (state `copy.state` with the dump sha256 and a counts hash) |
| 5 | `kiorly-test-marketplace-split-rolesplit action=apply` (B1 document, unchanged) | same bag keys reused (`bag_keys_added=none`), `applied=yes`, jobs table grants arrive (`jobs_granted=OutboxEvent InboxEvent`) |
| 6 | `kiorly-test-marketplace-split-rolecheck view=all` (B1 document, unchanged) | `failures=0` **and `skipped_table_absent=0`** (the B2 review reads this number; B1 printed 14 on the empty database) |
| 7 | `b2-verify view=all` | `b2_verify=PASS` (exit 0) when the shared copy has not moved; `b2_verify=DRIFT` (exit 20) when it gained rows, which is informational now and blocking before the switch (section 4) |
| 8 | `b2-verify view=restore` | `restored_tables_differing=0`, `restore_verify_marker=written`, `scratch_dropped=yes`, timings printed (host RTO) |

C13 sequencing note (Q-376; docs only, no threshold, gate or window rule change): B1 must already have appended `kiorly_marketplace` to `KX_DATABASES` (B1 run sheet step 1), but B1 alone yields only an empty-database dump. The counted dump for C13 backup-count evidence (`dumpKind` `daily-uploaded`) is the **first scheduled backup run after B2 or B3** (the daily `kx-backup.timer` run of `kx-backup.sh`, reading `KX_DATABASES` from `/etc/kx/host.env` on start) after `kiorly_marketplace` holds copied rows (B2 copy of this section, better after B3 switch). This is elapsed-time sequencing, not window time (`AH_C13_KX_BACKUP_SOURCE_Q374_2026-12-28.md` section 3 and `AH_C13_READINESS_AUDIT_2026-12-28.md` section 3). The `pg_dump` of `b2-copy` and the `b2-verify view=restore` dump above are copy and restore-drill artefacts, not scheduled daily uploads, and are never counted as `daily-uploaded`; nor is a manual/on-demand `kx-backup.sh` run or a same-UTC-day re-run that overwrites the same object key. After B3, the C13 window preflight P6 instruction is `wait for the next dump, then list` (stated in full in the B3 runbook).

## 4. Design points

- **List, not trust.** The 308 tables are a repository file, embedded in each document with its sha256 and count (both computed at plan time; a mismatch is exit 6). At run time the installed catalog must equal list plus the six replicated kernel tables exactly; any drift of the manifest or of the pair refuses (exit 7). No number threshold (DR-1 item 3).
- **What is copied.** Only tables the manifest assigns to MARKETPLACE. The 19 Pay ledger tables are PLATFORM-owned: the list contains none, the target must hold none (`pay_ledger_tables_in_target=0`; the B1 rolecheck `c30` asserts the same). The six replicated kernel tables (`InboxEvent`, `KvState`, `OutboxEvent`, `OwnerAccessIntent`, `RefundDestinationChoice`, `ReplicaRecord`) are not copied (section 6).
- **One snapshot, one transaction, all or nothing.** `pg_dump --data-only --serializable-deferrable` gives a single consistent view of the shared database without blocking its writers; `pg_restore --single-transaction --exit-on-error --disable-triggers` loads it as the superuser so foreign-key order and the 53 trigger functions of the pair do not interfere. Triggers are proved enabled afterwards (`disabled_triggers_after=0`, else exit 4). Because triggers were off, `b2-verify view=fk` checks every foreign key for orphans from the catalog. The dump lives in one private per-run directory (0700, under `/run`), removed as a whole on every exit, success or failure (a test pins that the directory is empty afterwards); only its sha256 is kept. `/run` is RAM-backed on the host, so the free-space guard (8 GiB, install 5 GiB) is the smaller of `/` and the filesystem of the run directory; the dump is not piped because the single-snapshot restore proof needs the file. The Q-019 host memory decision still applies to the size of that dump.
- **Non-empty target refuses.** A second run would duplicate rows, so every listed target table must be empty and `copy.state` must be absent.
- **Lock window.** The deploy-lock probe (`lock_free` guard) and `take_lock` are two steps, so a deploy could start between them; the window is a few statements wide and `take_lock` then refuses with exit 75 before anything is written (copy: before the dump; drill: before the scratch database). It is not closed, only made harmless. A lock probe that cannot run is exit 8; a held lock is exit 75.
- **Fail closed.** Every guard prints its value and expectation; a probe that cannot run (query error, empty answer, unreadable docker state, unreadable disk) is exit 8, never a pass. The container state is read with the fail-closed `absent` / `unreadable` split of the B3 library. No `|| true` on a read.
- **DRIFT is a state, not noise.** Between the copy and the freeze of PR 838 the shared copy keeps changing. `b2-verify view=counts` classes every table `equal`, `source_ahead` (exit 20, needs a replay or a re-copy under the freeze) or `target_ahead` (exit 1: the target holds rows the source lacks). It also compares the target with the counts recorded at copy time (`target_unchanged_since_copy`); a changed target before the switch is a failure. Who writes the shared copy during the freeze, and the replay document that PR 838 `remove-env` consumes, are open points shared with PR 838.
- **Restore-verify.** `view=restore` dumps the target (custom format), restores it into the one fixed scratch database `kx_b2_restore_scratch`, compares per-table counts and the ledger rows, and drops the scratch only when this run created it (an existing scratch refuses, exit 7; a failed create never drops). The drop happens before any PASS and before the marker; a failed drop is exit 9 with no PASS and no marker. It is the only `DROP DATABASE` of the family and has a fixed name; no parameter selects a database.
- **Role rerun.** Unchanged B1 documents; the independent reading `b2-verify view=roles` asserts runtime DML on every table, no TRUNCATE, TRIGGER or REFERENCES, jobs DML on `InboxEvent` and `OutboxEvent` only, no ledger access.

## 5. Rollback of B2

The shared database is never altered by B2 (read only), so no data is lost by any rollback. The B1 empty-database rollback refuses a database that holds data, by design (guards `user_relations`, `ledger_present`). **The B2 rollback is now a reviewed written procedure: `AH_C2_PHASE_B_B2_MARKETPLACE_ROLLBACK_2026-12-28.md` (Q-228); an executable document is still open (R-B2-1b).** A failed `b2-copy apply` is atomic (one transaction) except the sequence realignment step; a partial state is detected by `b2-verify` and by the non-empty guard of a re-run.

## 6. Replicated kernel tables and open outbox rows

The design note step 3 says each database keeps its own replicated kernel tables and that open `OutboxEvent` and `InboxEvent` rows are copied by aggregate type after listing the distinct open types. Copying open rows before the write freeze would deliver them twice (shared jobs and, later, the Marketplace). B2 therefore only provides the read-only listing `b2-copy action=outbox-types` (aggregate type and count of rows with no `sentAt`; this definition of "open" is UNVERIFIED) and copies nothing. The open-row copy is a coordinator decision for the freeze step of PR 838; how the other five replicated tables are populated is the same open point (R-B2-2).

## 7. Window numbering inconsistency (not renamed here)

The merged B1 runbook calls the dormant container B3 and the switch B4 (post-checks B5). Clinic 838 is titled "B3 Marketplace switch" and says the compose service is a later window, yet its own run sheet starts the container as step 5 of the switch run. Recommendation, for the coordinator to rule: **B1** database and roles, **B2** install, copy, verify (this PR), **B3** container profile plus switch (the 838 name), **B4** post-checks. Reason: the container is dormant until `write-env` and only meaningful inside the switch run, so a separate window adds a coordinator hand-off without a gate of its own. If the B1 runbook text is kept, 838 should be retitled "B4 switch". The documents of this PR carry `b2` in their names only and are unaffected either way.

## 8. Evidence (this PR; FIXTURE_TESTED, synthetic only)

| Check | Result |
|---|---|
| `marketplacesplit-b2-docs.test.mjs` (static pins, `bash -n` of the three documents as SSM concatenates them, stub-`docker` behavioural tests: non-empty target, failing probe, unreadable and running container, both spellings of the docker "no such object" message, drifted table set, wrong ledger, tampered list pin, dump argument list equals the 308 tables and no replicated or Pay table, single-transaction restore, second apply refused, failing restore leaves no state, install guards for relations, types, routines, extensions, large objects, sessions and ledger, unreviewed pin exit 6, verify DRIFT 20 and FAIL 1, foreign-key orphans and garbage answers exit 8, scratch database created and dropped, a pre-existing one never touched) | 35 of 35 (review round 1: restore path really exercised, create-failure never drops, drop-failure exits 9 without PASS or marker, probe failure exit 8); mutants killed: probe failure treated as a pass, unknown docker state treated as absent, no empty-target guard |
| `marketplacesplit-b1-docs.test.mjs` (unchanged B1 guard) | 18 of 18 |
| `tofu fmt -check`, `tofu init -backend=false`, `tofu validate` on the agent-roles directory | pass |
| Scratch PostgreSQL 16.13 (127.0.0.1-only throwaway container, synthetic 3-table list rendered with its own hash, 6 replicated stand-ins, two ledger rows, fake host library and `flock`), the real `b2-copy dry` and `apply`, `b2-verify counts, fk, catalog, restore` | `dry` ready; `apply`: one-transaction restore, sequences realigned, `disabled_triggers_after=0`, 5 rows equal; `counts` 3 of 3 equal; `fk` 1 key, 0 orphans; `restore`: 3 tables compared, 0 differ, scratch dropped. `catalog` and `roles` FAIL on the fixture only because the stand-in tables are owned by the superuser and no role grants were applied; both fail closed as designed |
| The foreign-key orphan query on the scratch with two forged orphans (a MATCH SIMPLE row with a null column is not counted) | found 2 of 2; the first draft failed with a syntax error (an alias named `notnull`), caught here and fixed |
| First scratch run of the docker state probe | newer docker prints `error: no such object` in lower case; the first draft mapped that to `unreadable` (fail closed, a false refusal). Fixed by lower-casing before the match |
| Real 308-table A3 pair, the real Marketplace manifest tables, the install image, `pg_dump` over 308 tables | **UNVERIFIED**: no Marketplace install image or full database was run for this PR; the first full scratch run is a follow-up before the window |

## 9. What remains

| Item | Remaining |
|---|---|
| P2 | install image and the reviewed hash; confirm the in-image command |
| R-B2-1 | B2 rollback: written procedure done (Q-228); executable document R-B2-1b open |
| R-B2-2 | replicated kernel tables and open outbox rows (coordinator) |
| shared with 838 | replay and replay-verify documents, who writes the shared copy during the freeze, freeze edge defaults |
| scratch run | run the three documents against a scratch PostgreSQL carrying the real committed pair (308 tables) before any window |
| B3 library | the same case-sensitive `No such object` match exists in the PR 838 library (`ctr_status`); on a newer docker it reports `unreadable` (fail closed, false refusal) |
| B4 | post-checks: written procedure `AH_C2_PHASE_B_B4_MARKETPLACE_POSTCHECKS_2026-12-28.md` (Q-228); an executable read-only document is open (R-B4-1) |

## 10. Non-claims

Nothing here ran against TEST, LIVE or AWS, and no database was used. The copy, the restore drill and the foreign-key query are untested against a real server. No criterion is MET. Four statuses: implementation BUILT (draft); TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE.

## 10. Q-228 changes after the Q-147 scratch dry-run (28 Dec 2026)

| Finding | Change | Evidence |
|---|---|---|
| G1 table list had 301 names, the manifest 308 | list regenerated from `table-database-map.json` at Marketplace `b755cff6` (seven `Assistant*` tables added); count pin and sha256 follow the file automatically; runbook numbers updated | `marketplacesplit-b2-docs.test.mjs`, FIXTURE_TESTED |
| G2 the migrator has no CREATE on the database, so `CREATE SCHEMA IF NOT EXISTS public` and the two `CREATE EXTENSION` lines of the baseline fail | `b2-install action=apply` grants CREATE on `kiorly_marketplace` to the migrator for the install only and revokes it as soon as the tool exits (also on failure); B1 SQL and its hashes are unchanged; the output shows `migrator_database_create=granted_for_install` and `=revoked`. The earlier alternative (a permanent grant in B1) was not chosen: least privilege after install. How the Platform and Provider installs passed the same first statement stays UNVERIFIED | stub tests (order grant, run, revoke; failure path), SQL checked on a real PostgreSQL 16 scratch container |
| G3 `b2-install action=status` failed on the empty database | the ledger table is probed first and counted only when it exists; empty database prints `ledger_rows=absent` | stub tests, real PostgreSQL 16 scratch: old query error, new query `f`, `t` then `2` |
| G4 `b2-copy action=outbox-types` invalid SQL | `group by "aggregateType"` instead of `group by 1` | stub test, real PostgreSQL 16 scratch: old error, new `order\|2` rows |
| G10 install log redaction rewrites the all-zero migration names | not changed (cosmetic) | |
