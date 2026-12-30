# B4 `b4-verify` document spec and run sheet (Marketplace, TEST) (31 Dec 2026)

Author: `claude`. **Docs only. DRAFT / SPEC / PROCEDURE.** Nothing run on TEST, LIVE, AWS or any database; no flag, MFA, secret. No AH-C2 criterion marked MET. Basis: Clinic `origin/main` `c500f7e43`. Closes the documentation part of R-B4-1 (readiness B4 row: "`b4-verify` document does not exist"). It does not build the executable document. Statuses: implementation DOCS ONLY; TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE.

## 1. Existence check

| Looked for | Result |
|---|---|
| `marketplacesplit-b4-*.sh` or `b4-verify` in `agent-roles/` or `scripts/separation` | **absent** |
| Procedure | `AH_C2_PHASE_B_B4_MARKETPLACE_POSTCHECKS_2026-12-28.md` (C1 to C11 shell shapes). This file does not repeat its tables; it adds the document spec, the ordered run sheet with DRY_RUN and WINDOW_ONLY flavours, and the evidence class mapping |

## 2. Purpose and preconditions

Read-only proof after B3 that the Marketplace runs on its own database and the shared copy is intact. Preconditions: B3 `switch-verify` PASS, `snapshot.ok` present, container healthy, Pay owner still remote, writers frozen for C8, window GRANT, host-role session, deploy lock free. Open and unfixed: R-B4-2 (no stored ledger md5, so C3 md5 is record-only), R-B4-5 (no per-table counts in `snapshot.ok`, so C4 after writes compares table count only).

## 3. Spec of the proposed document `kiorly-test-marketplace-split-b4-verify` (PROPOSAL)

| Item | Spec |
|---|---|
| Parameter | `view` in `catalog`, `ledger`, `hash`, `outbox`, `env`, `all` (`all` runs these; the restore check C9 is separate, as in `b2-verify`) |
| Library | reuse `marketplacesplit-switch-lib.sh` helpers (`pgq`, `strip_restrict`, `st_get`, `eff_db`, `ctr_status`); fail closed, probe failure exit 8, FAIL exit 1, unknown view exit 2 |
| Output | rows `b4_<check>=PASS|FAIL|INFO` with names, counts, hashes; never values, URLs or ids; last line `b4_verify=PASS|FAIL` |
| Writes | none (C9 stays in `b2-verify view=restore`) |
| Test | red-first on a real PostgreSQL scratch (`KX_TEST_PG_CONTAINER` pattern of the B1 docs test) with mutants: foreign owner on a table, changed row, extra table, altered shared schema |

## 4. Run sheet

### DRY_RUN (offline; no grant)

```
node --test scripts/separation/marketplacesplit-b3-docs.test.mjs
git grep -n "data_only_sha256\|source_schema_sha256\|replay-verify.pass" -- infra/tofu/live/staging/frankfurt/agent-roles   # confirm the state keys B4 reads exist
```

Also re-check the table count: the manifest MARKETPLACE rows of the head being verified against `marketplacesplit-b2-tables.txt` (P3). Record counts as read.

### WINDOW_ONLY (TEST, read only except C9; window GRANT by the coordinator; kimi reads, deepseek second reader is a PROPOSAL; founder none)

Ordered; stop on the first unexpected reading, mailbox note.

| Step | Command | Expected |
|---|---|---|
| 0 | `kiorly-test-marketplace-split-switch-verify` | `database=kiorly_marketplace role=kiorly_marketplace_runtime`, `marketplace_pay_owner_port_remote=true`, `marketplace_jobs_enabled=false`, ready 200 |
| 1 | C1 `kiorly-test-marketplace-split-b2-verify view=catalog` plus the owner count query of the B4 procedure | `installed_tables` and `table_set_differences=0`; all user tables owned by `kiorly_marketplace_migrator` |
| 2 | C2 `kiorly-test-marketplace-split-rolecheck view=all` | `failures=0`, `skipped_table_absent=0` |
| 3 | C3 ledger via `view=catalog` | `ledger_entries_ok=2`, `ledger_rows=2`; record the md5 as a first value only |
| 4 | C4 `b2-verify view=counts` **only before the first write on the new database** | `b2_verify_counts=PASS`; after writes record counts, claim nothing |
| 5 | C5 data-only hash with `sed -E '/^\\(un)?restrict( \|$)/d'` | equals `data_only_sha256` only before the first write; after writes it must differ |
| 6 | C6 schema-only hash of `platform` | equals `source_schema_sha256`; a difference stops everything |
| 7 | C7 `b2-verify view=fk` | 0 orphans, foreign keys checked greater than 0 |
| 8 | C8 open outbox ids on both databases (ids only) | recorded; the same id open on both is a defect for the R-B2-2 decision |
| 9 | C9 `b2-verify view=restore` (the one non-read-only step; scratch `kx_b2_restore_scratch`, 8 GiB free, deploy lock) | `b2_verify_restore=PASS`, scratch dropped; only with a quiet container |
| 10 | C10, C11 env database name only; other products unchanged | `kiorly_marketplace`; no other product on it |

Record `b4_postchecks=PASS` with UTC time and the numbers in the mailbox only if every row held; the ESTIMATE is about 40 s total plus the restore.

## 5. Abort and rollback

Read only except C9. C5 differs with no write known: stop, compare C4 and logs, owner decision. C6 differs: the shared copy was altered, stop everything, no pointer rollback until understood. Otherwise rollback is the B3 pointer (`switch-remove-env`, exit 11 until a replay is verified, see `B3_REPLAY_AND_REPLAY_VERIFY_PROCEDURE_2026-12-31.md`).

## 6. Evidence class

| Reading | Class |
|---|---|
| Container database and role names, env flags, ready 200 (steps 0, 10) | `TEST_RUNTIME_VERIFIED` |
| Catalog counts, ledger, hashes, orphans, restore (steps 1 to 9) | `TEST_VERIFIED` |

Register only at the frozen heads (`ah-c2-evidence-record.mjs check`, then `register`), otherwise `CANDIDATE_HEAD_UNSET`. B4 feeds C1, C3, C5 (diff input), C6, C8 and the C11/C12 preconditions; it marks none of them MET.

## 7. Open points

R-B4-1 (build the document per section 3), R-B4-2, R-B4-3 (host `pg_dump` and coreutils versions), R-B4-4 (target-side open-types query), R-B4-5 (per-table counts at snapshot).
