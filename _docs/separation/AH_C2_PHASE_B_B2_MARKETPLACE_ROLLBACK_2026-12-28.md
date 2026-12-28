# AH-C2 Phase B window B2 (Marketplace): rollback procedure (Q-228, closes R-B2-1 as a written procedure, 28 Dec 2026)

Status: **PROCEDURE, DRAFT FOR REVIEW.** Docs only. Nothing here was run on TEST or LIVE. The timings are MEASURED-SCRATCH from the Q-147 dry-run (`AH_C2_Q147_B2_B4_WINDOW_PREFLIGHT_SCRATCH_DRYRUN_2026-12-28.md`, section 4, rows "B2 rollback, ad hoc"); the host will differ. Labels: MEASURED-SCRATCH, CODE-READ, UNVERIFIED. Four statuses: implementation BUILT (drafts merged); TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE. Window numbering: B1 database and roles, B2 install, copy, verify, B3 dormant container and switch, B4 post-checks (ORDER `20261227T2346Z` item D5).

## 1. What this is and what it is not

B2 only ever **writes into `kiorly_marketplace`** (install of the committed pair, one-transaction data copy, a temporary scratch database for the restore drill). The shared database `platform` is read only, so no rollback of B2 can lose data: the shared copy stays the source of truth until B3 switches the pointer. Rolling B2 back therefore means **returning `kiorly_marketplace` to the empty B1 state** (or removing it entirely).

This is a **reviewed written procedure**, not a new SSM document. The existing document `kiorly-test-marketplace-split-b1-rollback action=drop` refuses (exit 7) as soon as any user relation or the ledger exists, which is correct for B1 and is why it cannot be used after B2 started. An executable B2 rollback document is a follow-up (R-B2-1b) and, like every document, needs the T-11 prefix cover (UNVERIFIED). Until then each command below is a coordinator window action on the TEST host, run by the person holding the window, with the evidence lines recorded in the mailbox.

## 2. When to use it

| Situation | Use |
|---|---|
| `b2-install apply` ended `b2_install=FAILED` (exit 3 or 4) | this procedure, variant **A** (reset to empty) |
| `b2-copy apply` failed or `b2-verify` is not PASS (orphans, DRIFT, differences) | variant **A**; a `DRIFT` (source ahead, exit 20) may instead be fixed by a fresh copy, which needs the same reset |
| B2 passed but the window is abandoned before B3 | variant **A** or **B** (remove the database entirely, back to the state before B1) |
| `write-env` or `freeze` of B3 already ran | **do not use this procedure**. First run `kiorly-test-marketplace-split-switch-remove-env` (B3 rollback, pointer only), release without the profile, then decide |
| After the switch (B3 verify done, container serving on `kiorly_marketplace`) | **not valid**: rows written there would be lost. Rollback is the pointer (B3 `remove-env` with its replay check), never a drop |

## 3. Preconditions (all must hold, read-only checks first)

| # | Check | How | Stop if |
|---|---|---|---|
| 1 | TEST host, host-mode database | `kx-lib` `KX_ENV=test`, `KX_DB_MODE=host` | anything else |
| 2 | No deploy running | the host deploy lock is free (same probe as every document) | held (exit 75 in the documents) |
| 3 | The Marketplace container is not running or restarting | `docker inspect` state `absent`, `created` or `exited` | `running`, `restarting`, `paused`, or unreadable |
| 4 | B3 has not written the pointer | `/opt/kx/env/marketplace-database.env` absent; no `/var/lib/kx-marketplace-switch/write-env.pass` | present (use B3 `remove-env` first) |
| 5 | The shared database was not touched | `b2-verify view=counts` still reads the shared side only; the shared copy counts equal the values recorded in `copy.state` or the source is ahead (DRIFT), never behind | source rows fewer than the copy (someone wrote to the target or deleted from the source: stop, owner decision) |
| 6 | One person, one window | the window owner records start and end UTC | a second actor |

If check 5 shows the **target ahead of the source** (rows exist in `kiorly_marketplace` that the shared copy does not have), something other than B2 wrote there: **stop and ask the owner**, do not drop.

## 4. Variant A: reset `kiorly_marketplace` to the empty B1 state (re-run B2 afterwards)

Order matters: sessions first, database, then the state directory, then the B1 re-create documents. Superuser commands via the Postgres container, as in the B1 rollback document (CODE-READ `marketplacesplit-b1-rollback.sh`).

1. Record the evidence before dropping: `b2-verify view=counts` (kept in the mailbox) and the `copy.state` file content (counts and hashes only).
2. `DROP DATABASE kiorly_marketplace WITH (FORCE)` (ends any leftover session; the container is not running by precondition 3).
3. `DROP ROLE IF EXISTS` for the five roles: `kiorly_marketplace_owner`, `_migrator`, `_runtime`, `_jobs`, and the host-created login `kiorly_marketplace`.
4. Remove `kiorly_marketplace` from `KX_DATABASES` and `KX_PRODUCTS` in `/etc/kx/host.env` after one timestamped backup (`host.env.bak-b2-rollback-<utc>`), exactly as the B1 document does, so the nightly backup does not look for a missing database.
5. **Delete the B2 state directory** `/var/lib/kx-marketplace-b2` (`copy.state`, `restore-verify.pass`). If it stays, the next `b2-copy dry` refuses `earlier_copy_state` (MEASURED-SCRATCH). The secret bag keys are not touched (a re-create reuses them).
6. If a restore drill left its scratch database, drop that one fixed scratch name only (`b2-verify view=restore` normally drops it itself; check `pg_database`).
7. Re-create B1: `db-split-append-host-list`, `db-split-create-db`, `marketplace-split-rolesplit action=apply`, then `rolecheck view=all` (`failures=0`, `skipped_table_absent=14` on the empty database, the B1 value).
8. Re-run B2 from `b2-install action=status` (now prints `ledger_rows=absent`, Q-228 fix G3).

Variant **B** is steps 1 to 6 only (the database does not come back); then the host is as before B1 apart from the unused bag keys.

## 5. Expected output after each variant

| After | Read-only proof | Expected |
|---|---|---|
| step 3 | `select count(*) from pg_database where datname='kiorly_marketplace'` and `from pg_roles where rolname like 'kiorly_marketplace%'` | 0 and 0 |
| step 4 | `grep -c kiorly_marketplace /etc/kx/host.env` for the two lists | 0 on the two list lines |
| step 5 | the state directory | absent or empty |
| step 7 | `b1-rollback action=check` | all guards `0`, ledger `f`, then `rolecheck failures=0` |
| any | the shared database | table counts equal to before the window (never altered; checked by `b2-verify view=counts`, source side) |

## 6. Timings (MEASURED-SCRATCH, 1.83M synthetic rows, one workstation; not an RTO)

| Step | Seconds |
|---|---|
| steps 2 to 4 (drop database, five roles, host list edit) | 0.3 (after a failed install), 0.33 to 0.66 (after a copy), 0.62 (1.83M rows) |
| step 7 (B1 re-create, three documents) | 0.55 to 0.71 (small), 1.25 (large) |
| then the forward B2 again | install about 3, copy 55 (large), restore drill 29 (large) |

The rollback itself is seconds; the cost is the forward copy (55 s) and restore drill (29 s) at the measured scale.

## 7. What must never be done

- Never drop after B3 `write-env` or `freeze` without the B3 rollback first (rows could have been written on `kiorly_marketplace`).
- Never touch `platform` (no DELETE, no TRUNCATE, no DROP): it is the rollback target of the whole split.
- Never use `b1-rollback drop` to force this (its guards are the safety; they refuse after B2 by design).
- Never delete the secret bag keys, the dump of B3 or any `snapshot.ok`.
- Never run this on LIVE: the documents are TEST only, the launch guard and G01-G20 are unchanged.

## 8. Open points

| Id | Point | Owner |
|---|---|---|
| R-B2-1b | an executable, hash-pinned SSM document for variant A with the same guards as section 3 and a mandatory confirm text, plus a test on a real PostgreSQL (the B1 rollback test is the pattern) | follow-up queue row |
| R-B2-1c | how the coordinator runs the superuser commands on the TEST host without a document (T-11 prefix covers named documents only; UNVERIFIED) | coordinator |
| R-B2-1d | the scratch dry-run never ran steps 2 to 7 as a script, only by hand | covered when R-B2-1b exists |

## 9. Non-claims

Procedure only. No window opened, no TEST or LIVE command, no AWS call, no flag, no gate changed, no AH-C2 criterion MET.
