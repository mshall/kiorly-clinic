# B1 to B4 TEST window readiness and Q-019 (31 Dec 2026)

> CORRECTION NOTE (2 Jan 2027, docs batch; the body below is kept as history; where it disagrees, this note wins). Evidence: Clinic `origin/main` `833577f58` (CODE-READ) and `gh pr view` (MEASURED, GitHub read only; no AWS call).
> 1. The executable `b4-verify` document EXISTS: `infra/tofu/live/staging/frankfurt/agent-roles/marketplacesplit-b4-verify.tf` and `.sh`. The B4 line "does not exist (R-B4-1)" and the "MISSING" table row are stale for `b4-verify`.
> 2. The B3 pre-switch preflight and the B3 replay documents EXIST but are not separate documents: the preflight is `switch-verify check=preflight` (`marketplacesplit-switch-preflight.sh`) and the replay is `switch-remove-env step=replay|replay-verify` (`marketplacesplit-b3-replay.sh`, `marketplacesplit-b3-replay-verify.sh`), all wired in `marketplacesplit-switch.tf` (lines 7 to 12, 23 to 28). "Preflight MISSING" and "replay document MISSING" are stale.
> 3. The B2 constant `mp_b2_install_sha` EXISTS (`marketplacesplit-b2.tf`, value `c8d48056...c7eeec`) and equals the sha256 of `apps/api/prisma/split/baseline/marketplace.manifest.json` at Marketplace `c0dbb48` (recomputed 2 Jan 2027, read-only `git show`). What is still open for B2 is the ECR image and the H0 check that the constant matches the frozen Marketplace head (the comment in `marketplacesplit-b2.tf` says to re-derive it if that file changes).
> 4. The env chain is MERGED: workspace 640 (27 Dec), 646 and 649 (30 Dec), 650 (30 Dec) and Clinic 981 (30 Dec 18:11Z). The "still DRAFT" and "OPEN, DRAFT" lines for 646, 649, 650 and 981 are stale. Workspace 640 was already MERGED.
> 5. Section 5 row 3: the CP-23 step 3 plan expectation is 19 add / 17 change / 0 destroy over 36 `aws_ssm_document` (`Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md` section 1c; checker PR 1117), not "1 add / 0 change / 0 destroy". The old figure covered only `kiorly-test-platform-split-rolesplit`.
> Still open and NOT changed by this note: P1 prefix coverage, P2 logging read, Q-019, the ECR image, the CP-23 step 3 apply, the host-role session, the coordinator GRANT and the runner. Real-database behaviour of all these documents stays UNVERIFIED.


Author: `claude` (readiness prep). Docs only, read-only. **Nothing was run against TEST, LIVE, AWS or any database; no deploy, no flag, no secret read.** Marks no AH-C2 criterion MET (`scripts/separation/ah-c2-verify.mjs` stays the only source of MET; last reading in `AH_C2_EVIDENCE_RECONCILIATION_2026-12-30.md`: `NO_GO`, 0 of 14).

Basis: Clinic `origin/main` `41b7cfa5f`. PR states read with `gh pr view` (MEASURED, 31 Dec). Everything else CODE-READ from the files named. Labels: CODE-READ, MEASURED, UNVERIFIED, MISSING, ESTIMATE. Evidence ladder (reconciliation section 0): `LOCAL_VERIFIED` < `TEST_SNAPSHOT_VERIFIED` < `TEST_VERIFIED` < `TEST_RUNTIME_VERIFIED`. A merged PR, scratch run or deploy build id is never runtime evidence.

Window numbering (coordinator ruling, ORDER `20261227T2346Z` D5): **B1** database and roles, **B2** install, copy and verify, **B3** dormant container profile and switch, **B4** post-checks. Runbooks: `AH_C2_PHASE_B_B1_MARKETPLACE_DB_RUNBOOK_2026-12-28.md`, `..._B2_MARKETPLACE_COPY_RUNBOOK_...`, `..._B2_MARKETPLACE_ROLLBACK_...`, `..._B3_MARKETPLACE_SWITCH_RUNBOOK_...`, `..._B4_MARKETPLACE_POSTCHECKS_...` (all `_2026-12-28.md`), sequence in `CLOSURE_WINDOWS_SEQUENCE_2026-12-28.md`.

## 1. Verdict

| Item | Verdict |
|---|---|
| B1 | **NOT READY to open.** Documents merged (Clinic 837, 892, 928, 904, 909, 810 all MERGED). Blockers: the SSM documents `kiorly-test-marketplace-split-*` exist only after an agent-roles `tofu apply` (founder CP-23 step 3, privileged); T-11 prefix coverage (P1) and statement logging (P2) UNVERIFIED; no coordinator window grant; no human-started host-role session |
| B2 | Not ready: needs B1 plus the install image sha256 constant `mp_b2_install_sha` (P2, UNVERIFIED, no image) |
| B3 | Not ready: needs B2, **Q-019 decision**, env rendering chain (workspace 646/649/650 still DRAFT), pre-switch preflight document still MISSING |
| B4 | Not ready: needs B3; the executable `b4-verify` document does not exist (R-B4-1), procedure only |
| Q-019 | **OPEN, unmeasured.** The only blocker is a human-started host-role session. Needed before B3 step 5, not before B1 or B2 |

## 2. Prerequisite state (evidence)

| Prerequisite | State | Label |
|---|---|---|
| Clinic 837 (B1 docs), 838 (B3 docs), 892 (Q-228 defects G1 to G6, G8), 928 (Q-421 `marketplace-split.env` name), 904 (kernel DB name `platform`), 909 (jobs grant fix), 810 (Marketplace role grant document, CP-23 step 3 needed it), 849 (Q-012 headroom note), 1020 (S11 runner) | all MERGED (SHAs 3bd2ef595, b48fd4199, 72f8b320f, b40ff5b6f, 905b3840a, 67530a2af, 023af94ad, 8194b07d5, 6697f1e52) | MEASURED |
| Workspace 640 (dormant `platform-marketplace` compose profile `marketplace-split`, port 4010) | MERGED `01cca15d4` | MEASURED |
| Workspace 646 (Q-370 design), 649 (Q-533 per-service env), 650 (Q-524 per-domain keys) | OPEN, DRAFT | MEASURED |
| Clinic 981 (Q-532 owner-map config) | OPEN, DRAFT | MEASURED |
| Deployed to TEST? Any window document | **NO.** Merged is not applied: the `kiorly-test-marketplace-split-*` documents are not created until the agent-roles apply | CODE-READ (B1 P3) |
| Candidate freeze Q-383 (`candidate.repos.*.sha` all `null`) | not frozen; waits for PR 731, BC 264..266, Marketplace 739/740 | CODE-READ (reconciliation) |
| `b4-verify` executable document, B3 preflight document, B2 replay document | MISSING | CODE-READ (B4 R-B4-1, B3 section 5) |
| Install image for B2 | MISSING / UNVERIFIED | CODE-READ (B2 P2) |

## 3. Per-window sheets

Common to every window: TEST only; one apply at a time (host lock); every step `dry` first; stop on the first non-expected reading and record it in the mailbox; no secret, account id or row value in any record. Window type: the coordinator opens it by a mailbox GRANT (pattern of `20261230T2130Z-...-ORDER-grant-test-read-window...`; founder pre-approval of all TEST actions of 25 Dec covers the grant, window time-boxed, default 6 h). Every record is registered only at the frozen heads (`ah-c2-evidence-record.mjs check`, then `register`), otherwise it ends `CANDIDATE_HEAD_UNSET`. The exact SSM invocation wrapper is not stated in the runbooks (UNVERIFIED): documents are called by name from the host-role session.

### B1: database `kiorly_marketplace` and four roles

| Field | Value |
|---|---|
| Proves | C1 (own database: first of 3 databases named), C2 (4 roles per database, Marketplace share = 4 of 12), C3 precondition (roles exist; the final proof needs B2) |
| Evidence class | `TEST_VERIFIED` for the catalog and role readings through `read` views; `TEST_RUNTIME_VERIFIED` only where a deployed behaviour is read (not B1). B1 alone is never the final proof (rolecheck prints `skipped_table_absent` 14 on the empty database) |
| Prerequisites | Clinic 837/892/928 merged (done); documents applied by agent-roles `tofu apply` (MISSING, founder); P1 prefix coverage in founder SSO session; P2 `log_statement`, `log_min_duration_statement`, pgaudit must not record statement text (read-only host check); window grant; host-role session; disk and lock free (`df -Pk /`) |
| Commands (runbook section 3) | 0 `kiorly-test-db-split-read` views `dbs`, `hostlist`, `platformhash` (absent, record hash); 1 `kiorly-test-db-split-append-host-list name=kiorly_marketplace`; 2 `kiorly-test-db-split-create-db name=kiorly_marketplace`; 3 `kiorly-test-marketplace-split-rolesplit action=dry`; 4 same `action=apply`; 5 `kiorly-test-marketplace-split-rolecheck view=all`; 6 read views `empty`, `catalog`, `privs`, `platformhash`, `backup`, `secretkey` |
| Expected | step 3 `sql_hashes=match`; step 4 `applied=yes`, three new bag keys; step 5 `failures=0`; step 6 0 user tables, 0 PUBLIC grants, `platform` hash unchanged, name in backup list |
| Owner | coordinator opens and runs the applies (runbook: "coordinator window action"); kimi executes read slots; deepseek second reader (PROPOSAL, per the Provider window pattern; not a stated assignment) |
| Founder or window grant | **Window grant: yes (coordinator).** **Founder: yes**, CP-23 step 2 (prefix check, SSO) and step 3 (agent-roles apply) are founder-only; kernel `platform` role half is the same step |
| Rollback | `kiorly-test-marketplace-split-b1-rollback action=check` then `action=drop confirm=drop-empty-kiorly_marketplace` (valid only while the database is empty; guards refuse otherwise, exit 7); soft alternative rolesplit `action=reverse`; partial failure needs the by-hand cleanup in runbook section 4 step 3 |
| First executable step today | Offline: `node --test scripts/separation/marketplacesplit-b1-docs.test.mjs` (and b2, b3) on the candidate head, then write the window GRANT request. No TEST command |
| True blocker | Founder CP-23 steps 2 and 3 (documents do not exist on TEST, prefix coverage UNVERIFIED), then a coordinator grant |

### B2: install, copy, verify, restore-verify, role rerun

| Field | Value |
|---|---|
| Proves | C6 (one ledger per database: `ledger_entries_ok=2`, `ledger_rows=2`, `not_valid_constraints` through the verify view), C2 and C3 (rolecheck with `skipped_table_absent=0`), starts C13 (first scheduled dump after B2 is the counted one; wait for it, never substitute an on-demand dump) |
| Evidence class | `TEST_VERIFIED` (catalog, counts, rolecheck); restore-verify timings are `TEST_VERIFIED` |
| Prerequisites | B1 done; install image with sha256 in `mp_b2_install_sha` (MISSING); table list equals the manifest MARKETPLACE rows (308 plus 6 replicated kernel tables; document refuses on drift, exit 7); dormant container down (P5); Marketplace 718 (ledger VALIDATE) state to check before the install if C6 `not_valid_constraints 0` is claimed |
| Commands (runbook section 3) | 0 `b2-install action=status`; 1 `b2-install action=dry tag=<8hex>-marketplace-migrate`; 2 `action=apply`; 3 `b2-copy action=dry`; 4 `b2-copy action=apply`; 5 rolesplit `action=apply`; 6 rolecheck `view=all`; 7 `b2-verify view=all`; 8 `b2-verify view=restore` |
| Expected | `ledger_rows=absent`, `user_tables=0` then `b2_install=APPLIED`; `b2_copy=APPLIED` with `disabled_triggers_after=0`; rolecheck `failures=0` and `skipped_table_absent=0`; `b2_verify=PASS` (exit 20 `DRIFT` is informational now, blocking before the switch); `restored_tables_differing=0`, scratch dropped |
| Owner | coordinator (apply), kimi (C6 and rolecheck reads, Q-424 owner), deepseek (second reader) |
| Founder or window grant | Window grant yes; founder none beyond B1 |
| Rollback | `AH_C2_PHASE_B_B2_MARKETPLACE_ROLLBACK_2026-12-28.md` variant A (reset to empty B1 state, then re-run B2); shared `platform` copy is only read and never deleted. Timings MEASURED-SCRATCH only (Q-147); not an RTO |
| First executable step today | Offline: confirm the table list against current Marketplace `table-database-map.json` (P3) and name who builds the install image. No TEST command |
| True blocker | B1 not run, install image MISSING |

### B3: snapshot, freeze, write-env, dormant container, switch-verify

| Field | Value |
|---|---|
| Proves | C1 (3 of 3 services name their own distinct database, via `switch-verify` read in both Provider and Marketplace documents), enables C8 (reconciliation after B3), C11 (dormant container exists for the independent-deployment windows), C2 foreign secrets (per-service env) |
| Evidence class | `TEST_RUNTIME_VERIFIED` only for `switch-verify` readings of the running container (`database=kiorly_marketplace role=kiorly_marketplace_runtime`, `marketplace_pay_owner_port_remote=true`, `marketplace_jobs_enabled=false`, ready 200); snapshot hashes `TEST_VERIFIED` |
| Prerequisites | B2 done and `b2-verify view=restore` green; **Q-019 decided and recorded**; env rendering merged (workspace 646, 649, 650, Clinic 981 are DRAFT) and the release carrying profile `marketplace-split` (compose service from workspace 640 is merged; a TEST release of it is a separate deploy action); B3 preflight document (Pay owner eight operations, flag snapshot) MISSING; snapshot younger than 4 h at freeze; shared copy quiet (two reads 10 s apart) |
| Commands (runbook section 2) | 1 `switch-snapshot mode=apply`; 2 `mode=verify` (`MATCH`); 3 `switch-freeze mode=apply`; 4 `switch-write-env mode=apply` (writes `/opt/kx/env/marketplace-split.env`, mode 0600); 5 release with profile `marketplace-split`; 6 `switch-verify` |
| Owner | coordinator (apply and release); kimi (reads); one human-started host-role session |
| Founder or window grant | Window grant yes. Founder only if Q-019 chooses a larger host (about +30 USD/month, a financial commitment). Swap file or idle-stop is a coordinator host change |
| Rollback | `switch-remove-env` then release without the profile (Marketplace returns to `platform`); refuses with exit 8 (container running), 9 (dump missing or changed), 11 (writes on `kiorly_marketplace` not replayed, unless absent container plus equal data-only hash). The replay document is MISSING. Shared copy never deleted |
| First executable step today | Review and merge the env chain (workspace 646 then 649 then 650, Clinic 981); write the Q-019 reading request (section 4). No TEST command |
| True blocker | Q-019 reading plus the missing preflight document and the replay document |

### B4: post-checks C1 to C11 (read only)

| Field | Value |
|---|---|
| Proves | C5 per-database catalog diff input (first real diff on `platform` is expected to FAIL, UNVERIFIED; P5a is closure-plan window 5), C6 ledgers per database, C8 (`provider-group-sync.mjs verify` and orphans per database, 8 read-only commands), C3 re-read, and the C11 revoke test and C12 precondition (Marketplace role revoked) |
| Evidence class | `TEST_RUNTIME_VERIFIED` for container-and-database facts read after the switch (C10 env database name, ownership, ledger, hashes); `TEST_VERIFIED` for catalog counts. C9 `b2-verify view=restore` is the one non-read-only check (creates and drops `kx_b2_restore_scratch`) |
| Prerequisites | B3 `switch-verify` PASS and `snapshot.ok` fresh; container healthy; Pay owner still remote; writers frozen for C8; ledger hash recorded at B2 (R-B4-2 open, so C3 md5 cannot PASS or FAIL yet); `snapshot.ok` holds no per-table counts (R-B4-5) |
| Commands (runbook section 3) | C1 ownership catalog diff plus `b2-verify view=catalog`; C2 `rolecheck view=all`; C3 ledger `ledger_entries_ok=2`; C4 `b2-verify view=counts` (before the first write only); C5 data-only hash `pg_dump ... --data-only --no-owner \| sed -E '/^\\(un)?restrict( \|$)/d' \| sha256sum` equals `data_only_sha256`; C6 same on `platform --schema-only` equals `source_schema_sha256`; C7 `b2-verify view=fk` (0 orphans); C8 outbox on both databases; C9 `view=restore`; C10 env database name only; C11 other products unchanged. Executable `b4-verify` document does not exist (R-B4-1); today these are superuser shell shapes |
| Expected | all C1..C11 as in the table; record `b4_postchecks=PASS` with UTC time and numbers; ESTIMATE about 40 s total |
| Owner | kimi (reads), deepseek (second reader), coordinator |
| Founder or window grant | Window grant yes (same B3 window or the next); founder none for B4 itself. C12 afterwards needs the founder MFA session (S04, S10, S11) |
| Rollback | Read only except C9 scratch. A failure rolls back through the B3 pointer (`switch-remove-env`). C6 differing means the shared copy was altered: stop everything, no pointer rollback until understood |
| First executable step today | Offline: build the executable `b4-verify` document (R-B4-1) and record the B2 ledger hash (R-B4-2) as docs or code PRs. No TEST command |
| True blocker | B3 not run; R-B4-1, R-B4-2, R-B4-5 open |

## 4. Q-019 host memory (blocks B3 step 5 and C11)

| Field | Value |
|---|---|
| Question | Does the TEST host fit the dormant `platform-marketplace` container (cap 640 MiB)? Host 3,824 MB, no swap, 564 to 615 MB `MemAvailable` on 26 Dec (MEASURED-EARLIER, W647 and W656); floor 600 MB (V4/P5 driver), O2 gates 1024 MiB pre-switch and 512 MiB post-switch |
| Proves | Input to C1 (B3), C11 (restart-under-load windows without swap activity), not a criterion by itself |
| Evidence class | `TEST_RUNTIME_VERIFIED` once read (a single `MemAvailable` reading on the host); a reading from another day is stale |
| Prerequisite | A human starts the host-role session through the SSO profile (`infra/tofu/live/staging/frankfurt/agent-roles/README.md`, `_docs/agent-access/ACCESS_MODEL.md`); Clinic 849 (disk 11.02 GiB free, memory not measured) is merged |
| Command | `kiorly-test-provider-split-read view=host` (read only; reports `MemAvailable`, per-container memory, OOM counters). `MemAvailable` is not in the allowlist of the status probe an agent can run without the role |
| Decision rule (849 recommendation) | `MemAvailable` before start at least 1,024 MiB: container fits, no change. Otherwise option B 2 GiB swap file (exact commands and rollback in `_docs/agent-knowledge/w668.md`; no cost, about 2 GiB of 50 GiB root; preflights may still refuse since `MemAvailable` ignores swap) or idle-stop of another container for the window. Option C larger host is a financial commitment and **founder-only** |
| Owner | any agent for the reading text (kimi proposed); coordinator for the swap or idle-stop; founder only for option C |
| Founder or grant | Founder: only to start the host-role session (SSO) and for option C. Coordinator: window grant |
| Rollback | the reading changes nothing. Swap file: remove per `w668.md`. Idle-stop: restart the container |
| First executable step today | Post the reading request to whoever holds the SSO session (same session as the B1 prefix check, so one founder SSO start serves CP-23 step 2 and Q-019). True blocker: that human-started session |

## 5. One ordered path (what unblocks what)

| # | Action | Actor | Unblocks |
|---|---|---|---|
| 1 | Review and merge workspace 646, 649, 650 and Clinic 981 | deepseek, kimi, reviewers | B3 write-env, C2 foreign-secret count |
| 2 | Coordinator Q-383 freeze when PR 731 and BC 264..266 settle | coordinator | registration of every record |
| 3 | One founder SSO session: CP-23 step 2 (prefix check), step 3 (agent-roles apply, plan ~~1 add / 0 change / 0 destroy~~ **19 add / 17 change / 0 destroy (36 `aws_ssm_document`; corrected 2 Jan 2027, see the correction note at the top)** recorded first per the MFA readiness pack), P2 logging read, Q-019 `view=host` | founder with coordinator | B1 |
| 4 | Coordinator GRANT for B1, then B2 (B2 also needs the install image) | coordinator | B2, B3 |
| 5 | Build B3 preflight and replay documents, `b4-verify`, record B2 ledger hash | any (PRs, tier per queue rules) | B3, B4 |
| 6 | B3 then B4, then C8 reads and C11 revoke test | coordinator, kimi | C1, C8, C11, C12 precondition |

## 6. Non-claims

No window was opened, no TEST or LIVE command run, no deploy, no flag, MFA or secret touched. PR states are as read from `gh` on 31 Dec; the SSM wrapper command, host facts (version of `pg_dump`, health definition) and the owner assignment column are UNVERIFIED or PROPOSAL where marked. Four statuses for every window: implementation BUILT (docs and scripts merged), TEST NOT_RUN, LIVE NO, activation NOT_ACTIVE.
