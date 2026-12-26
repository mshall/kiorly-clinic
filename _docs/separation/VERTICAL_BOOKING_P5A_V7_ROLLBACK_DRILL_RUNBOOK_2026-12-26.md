# VerticalBooking P5a and the V7 rollback drill: runbook for a TEST window (W566B, 26 Dec 2026)

Status: **PREPARATION, NOT EXECUTED.** No TEST step ran. The P5a document `kiorly-test-provider-split-p5a` does not exist on TEST yet. Nothing here marks a P5-IVG check MET (V7 stays UNVERIFIED until a window records the evidence of section 6). P5b (the DROP) is never run by an agent and is not in this file. Labels: FIXTURE_TESTED (scratch PostgreSQL 18, synthetic rows), CODE-READ, UNVERIFIED. Public repo: no host, account id, principal, secret value, row value or connection string. Evidence-based gate (founder steer 26 Dec 2026): no waiting step anywhere; a step either prints its stated result or the sequence stops.

Related: readiness `VERTICAL_BOOKING_P5_READINESS_2026-12-25.md` (section 2.2 two stages, section 7a P5-IVG, V6, V7, V10), `AH_C2_TEST_DATABASE_SPLIT_PLAN_2026-12-25.md`, `AH_C2_TEST_SWITCH_ROLLBACK_RUNBOOK_2026-12-26.md` (the Provider revert path R1 to R7 used in step 9).

## 1. What the document is

`infra/tofu/live/staging/frankfurt/agent-roles/providersplit-p5a.sh` (SSM document `kiorly-test-provider-split-p5a`, inside the existing T-11 prefix, so no role or policy change). Parameters: `mode` = `plan|verify|apply|reverse|seed|unseed`, `confirmTarget` = `platform|none`, `rows` = 1 to 500. Its ONE structural statement is `ALTER TABLE public."VerticalBooking" RENAME TO "VerticalBooking_p5_retired"` (apply) and the exact opposite (reverse), each in one transaction that proves equal row count and row-content hash before the commit. It never drops, truncates or updates a business row; `unseed` is the only DELETE and is scoped to ids starting `p5a-drill-`. Notation below: `SSM p5a mode=<m> confirmTarget=<c> rows=<n>` means: assume T-11 with a `kx-psplit-<agent>` session, send the document to the TEST host, read the output.

| Mode | Writes | Refused when |
|---|---|---|
| `plan` | nothing | never (prints READY or NOT_READY and the SQL apply would run) |
| `verify` | nothing | never (read only) |
| `apply` | the rename | any check row FAIL (exit 3), table not ACTIVE, deploy lock held (exit 75), `confirmTarget` not `platform` (exit 2) |
| `reverse` | the rename back | table not QUARANTINED (exit 3), deploy lock held (75), no `confirmTarget` (2). NOT blocked by the topology or dependency rows (the way back is always open) |
| `seed` / `unseed` | synthetic rows in both databases / their removal | table not ACTIVE, deploy lock held, rows outside 1 to 500 |

FIXTURE_TESTED: `scripts/separation/p5a-quarantine.test.mjs` (32 tests against a scratch PostgreSQL 18 with the two TEST database names), mutation run recorded in the W566B mailbox report. Real TEST behaviour is UNVERIFIED.

## 2. Preconditions (record each in the mailbox before step 1)

| # | Precondition | Check | State today |
|---|---|---|---|
| Q1 | Coordinator granted the TEST window (one apply or deploy at a time; the documents take the host deploy lock and refuse with 75) | claims table and mailbox | NOT GRANTED |
| Q2 | The document exists on TEST: `tofu apply` of `providersplit-p5a.tf` (one `aws_ssm_document`, plan-time sha256 precondition equals the file) | saved plan shows 1 to add, 0 to change, 0 to destroy | NOT APPLIED |
| Q3 | Provider runs on its own database (AH-C2 switch done): `apply` refuses while the Provider runs on `platform` (row `provider_not_on_marketplace_db`, "the table would be the owner table") | `SSM p5a mode=plan` rows `provider_not_on_marketplace_db`, `provider_on_owner_database`, `marketplace_on_target_database` PASS | NOT MET (Provider still on `platform`) |
| Q4 | Owner table present in `kiorly_provider` (20 columns) | row `owner_table_present` PASS | UNVERIFIED |
| Q5 | Marketplace and Provider heads pinned for this run: Provider release tag (for the revert in step 9), backend-components 0.33.0 and Marketplace head of the P5 draft PRs (backend-components 177, marketplace 581; both stay DRAFT) | recorded SHAs | open |
| Q6 | Gate backup of the Marketplace database taken immediately before step 2 (V6): key, size, sha256 | `SSM kiorly-test-provider-split-snapshot` | open (V6 lane) |
| Q7 | Workstation load under 40, root disk over 5 GiB free | `SSM kiorly-test-provider-split-read view=host` | per window |

## 3. Drill (V7), numbered, run in one window

`T0` = the UTC time of step 1. Every step prints the facts of section 4; copy them into the evidence file of section 6. A step that does not print its expected result is a STOP (section 5).

| # | Command | Expected result |
|---|---|---|
| 1 | `SSM p5a mode=plan` | `p5a_plan=READY rows=<n> failed=0`; `table_state ... ACTIVE (VerticalBooking)`; every `dep_*` row PASS; `host_deploy_lock_free PASS`; the `would_run_apply` line holds exactly one `ALTER TABLE`. Record `rows`, `hash`, `catalog`, `grants`, `counters` from the `facts` line |
| 2 | Start of run parity: `vertical-booking-p5-parity.mjs --env test` (source = Marketplace `platform`, target = `kiorly_provider`) | exit 0, counts and digest recorded |
| 3 | If the table is empty and the drill must be non-vacuous: `SSM p5a mode=seed confirmTarget=platform rows=100` | `p5a_seed=PASS`, `seeded_rows_equal_in_both PASS rows=100`. Skip when real TEST rows exist |
| 4 | **Apply:** `SSM p5a mode=apply confirmTarget=platform` | `rename_transaction PASS seconds=<s>`, `state_after PASS QUARANTINED`, `equal_count_and_hash_after PASS`, `equal_catalog_after PASS`, `equal_grants_after PASS`, `RESULT apply_seconds=<s>`, `p5a_apply=PASS`. Record `apply_seconds` |
| 5 | `SSM p5a mode=verify` | `p5a_verify=PASS`, `equal_to_recorded_baseline PASS`, `catalog_equal_to_baseline PASS`, `db_log_relation_missing PASS` (0 lines naming the missing relation since apply) |
| 6 | **V7 forward check, hidden readers:** run the Marketplace smoke, the care-hub calendar read and the Provider hold, confirm, release journey (the V1 driver at a small size is enough); then `SSM p5a mode=verify` again | no error naming `VerticalBooking`; `db_log_relation_missing PASS`. A FAIL line count is the hidden-reader evidence for V10: STOP, go to step 7 |
| 7 | **Reverse (rename back):** `SSM p5a mode=reverse confirmTarget=platform` | `p5a_reverse=PASS`, `state_after PASS ACTIVE`, `equal_to_recorded_baseline PASS`, `RESULT reverse_seconds=<s> ... relation_missing_lines=<n>`. Record `reverse_seconds` and `relation_missing_lines` |
| 8 | Parity after rename back: `vertical-booking-p5-parity.mjs --env test`, then `SSM p5a mode=plan` | parity exit 0 and equal to step 2; plan prints the same `rows`, `hash`, `catalog`, `grants` as step 1 (the original name is back with the same rows, indexes, grants, owner) |
| 9 | **Provider-first image revert and re-release** (the second half of V7): follow `AH_C2_TEST_SWITCH_ROLLBACK_RUNBOOK_2026-12-26.md` section 3b (R1 to R7) to the previous pinned Provider image, `gh workflow run deploy-kx-test.yml` with the previous tag, health 200 on both services, then release the current pinned tag again; parity after each of the two releases; time each | health `GET /api/v1/health/ready` 200 on Provider and Marketplace after each release; parity exit 0 after each; seconds recorded |
| 10 | **Forward again** (the "and forward again" of V7): `SSM p5a mode=apply confirmTarget=platform`, then `mode=verify`, then `mode=reverse confirmTarget=platform`, then `mode=plan` | the same PASS lines as steps 4, 5, 7, 8; both seconds recorded a second time (two full cycles) |
| 11 | If step 3 seeded: `SSM p5a mode=unseed confirmTarget=platform` | `restored_to_pre_seed_hash PASS`, `no_drill_rows_left PASS marketplace=0 owner=0` |
| 12 | End state check: `SSM p5a mode=plan` and `SSM kiorly-test-provider-split-read view=host` | `table_state ACTIVE`, same `hash` and `catalog` as step 1, no `p5a-drill-` rows, no Provider container left stopped |

If the drill is run inside a longer P5-IVG run, V7 sits after V8 and V10 (readiness section 7a order); leave the table QUARANTINED between steps 4 and 6 only for as long as those steps need, and rename back (step 7) before any step that needs the Marketplace table.

## 4. Fields to capture (value-free; counts, 8-hex hashes, words, seconds)

| Field | Source line | Used for |
|---|---|---|
| `rows`, `hash` (8 hex), `catalog` (8 hex), `grants` | `row facts` in plan, apply, reverse | equality before apply, after apply, after reverse (three equal triples) |
| `counters` `[seq idx ins upd del]` of the relation | `row facts` | V10: unchanged across the run (a rename keeps the counters; any change means a writer or reader used the table) |
| `apply_seconds`, `reverse_seconds` (two cycles) | `RESULT` lines | V7 timing; compare with the lock timeout 5 s and statement timeout 60 s |
| `relation_missing_lines`, `db_log_relation_missing` | reverse RESULT, verify | V10 hidden readers; must be 0 |
| `provider_database`, `marketplace_database` | `provider_not_on_marketplace_db` | Q3 topology evidence |
| parity result and digest at steps 2, 8, 9 (twice), 10 | parity script | V3 and V7 "parity PASS after each" |
| Release run ids, tags, seconds from stop to `health ready 200` | step 9 | V7 provider-first revert timing |
| Head SHAs: Clinic, Marketplace, Provider, backend-components, the p5a document sha256 | the evidence file | evidence is bound to the heads |
| Verdict words and exit codes | `p5a_*` lines | the run is pass or fail by words, not by reading rows |

## 5. Expected restore and stop conditions

Expected restore of the original name (the pass criterion of V7): after step 7 and again after step 10, `to_regclass('public."VerticalBooking"')` exists, `VerticalBooking_p5_retired` does not, the row count, row-content hash, catalog fingerprint (columns, index and constraint definitions, owner, grants, options) and grants hash equal the baseline recorded at apply, the four indexes are present under their original names (the rename does not rename them), and `p5a_reverse=PASS`.

STOP (do not continue; go to the stated action; nothing is retried without new evidence):

| Condition | Action |
|---|---|
| Any step 1 row FAIL, `p5a_plan=NOT_READY` | read the failed row names; fix the cause (topology, a dependent object, the owner table); re-run step 1. Do not run apply |
| `p5a_apply=REFUSED` (exit 3) or `p5a_apply=FAIL` | nothing changed (refusal) or the transaction rolled back (FAIL; the `rename_transaction FAIL` row says why, for example the 5 s lock timeout because a session holds the table). Read `plan`; stop the drill |
| Exit 75 | a deploy holds the host lock; wait for it to finish (no apply or release meanwhile) and retry once |
| Step 5 or 6 `db_log_relation_missing FAIL` (lines > 0) | a hidden reader exists: **reverse at once (step 7)**, record the count and the first log line time as V10 evidence, fix the reader, restart the drill |
| Step 7 `p5a_reverse` not PASS, or state `BOTH`, `NONE` or `UNKNOWN` after any step | STOP. Read `table_state` and the state file `p5a.state` (names and words only). Never create, drop or rename a table by hand and never run P5b. Escalate to the coordinator with the output; `BOTH` or `NONE` is an incident |
| `equal_to_recorded_baseline FAIL` after reverse | rows changed while quarantined: a writer reached the table. Record `hash` and `counters`; the V6 gate backup and `vertical-booking-replay.mjs` are the data path (readiness section 2.2); coordinator decides |
| A release in step 9 does not reach `health ready 200` | follow R1 to R7 of the switch rollback runbook to the previous pinned image; the table is rename-back first (step 7) |
| Any other unexpected output | stop; no new commands until the output is read |

Never in this drill: P5b, `DROP`, `TRUNCATE`, `CASCADE`, an `UPDATE`, a hand-run SQL on either database, a change to a flag, or a step outside the granted window.

## 6. Evidence record (what turns V7 from UNVERIFIED into evidence)

One JSON per check, recorded by its owner (readiness section 7a): `check=V7`, environment `test`, the heads of section 4, the table of steps 1 to 12 with verdict word, seconds and the equal triples, SIMULATED=false, and the list of NOT_RUN steps. V7 is reported PASS only when steps 4, 7, 9 and 10 all print their expected lines in the same run; PARTIAL when only the rename pair ran (steps 1 to 8). It is never MET by this file or by any fixture result.
