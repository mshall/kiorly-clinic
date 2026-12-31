# AH-C2 criteria 1, 2, 3, 5 and 8: readiness check and combined closure plan (28 Dec 2026)

Status: READ-ONLY CHECK. Docs only. Nothing was run against TEST, LIVE, AWS or a remote; no `gh` call, no manifest edit, no evidence registered, no `workflow_dispatch`. No criterion is marked MET. Count stays 0 of 14 MET.

Base: Clinic `origin/main` `8776245bd` (read 2026-12-28). Labels: MEASURED (local offline script run, or a recorded result cited from a sibling doc), CODE-READ (file at `origin/main`), ESTIMATE, PROPOSAL, UNVERIFIED, NOT RUN. Format follows `C13_C14_READINESS_2026-12-28.md`.

## 1. Verifier output now (MEASURED)

`node scripts/separation/ah-c2-verify.mjs` at 2026-12-28T08:35Z, manifest sha256 prefix `3c197c14e11b`:

| Row | Status | Reason | Evidence | Verifiers |
|---|---|---|---|---|
| C1 Three databases (risk 3, TEST) | `NOT_RUN` | `NO_EVIDENCE` | `[]` | `[]` |
| C2 Credentials isolated (risk 4, TEST, `founderGate` true) | `NOT_RUN` | `NO_EVIDENCE` | `[]` | `[]` |
| C3 Negative permission tests (risk 4, TEST) | `NOT_RUN` | `NO_EVIDENCE` | `[]` | `[]` |
| C5 Zero authoritative copies (risk 3, TEST, `founderGate` true) | `NOT_RUN` | `NO_EVIDENCE` | `[]` | `[]` |
| C8 Reconciliation (risk 3, LOCAL or TEST) | `NOT_RUN` | `NO_EVIDENCE` | `[]` | `[]` |

Summary line: `{"metOf14":0,"MET":0,"NOT_MET":0,"BLOCKED":1,"STALE":0,"NOT_RUN":13,"criteria":15}`, `VERDICT: NO_GO` (the one BLOCKED row is C04). Shared blocker for all five: manifest `candidate.repos.*.sha` is `null` for clinic, marketplace, provider-services, backend-components, so registered evidence would end in `CANDIDATE_HEAD_UNSET` until the coordinator freezes heads.

Verifier requirements (CODE-READ manifest): C1, C5, C8 need 2 verifiers with at least 1 foreign family; C2 and C3 need 2 verifiers with at least 2 foreign family records (risk 4).

## 2. Shared facts that decide the plan

1. Coordinator ruling O-1 (`AH_C2_PHASE_B_COORDINATOR_DECISIONS_2026-12-27.md` section 4): Phase B creates ONE new database, `kiorly_marketplace`; the kernel stays on the existing `platform` database. So "three databases" on TEST means `kiorly_provider`, `kiorly_marketplace`, `platform`. Several evidence docs and the C3 matrix run say `kiorly_platform`; that name is a scratch parameter only (stale-text risk, see 3.x tables). Platform role documents already exist on main (`platformsplit-roles-apply.sql`, `-reverse.sql`, `-roles-split.sh`, `platformsplit-migrate.sh`); Marketplace has a full B1/B2/B3 script set (`marketplacesplit-roles-*`, `-b2-*`, `-switch-*`). What is missing is a TEST run, not tooling (CODE-READ `ls infra/tofu/live/staging/frankfurt/agent-roles`).
2. Coordinator-granted windows (runbooks on main): B1 create `kiorly_marketplace` plus four roles (`AH_C2_PHASE_B_B1_MARKETPLACE_DB_RUNBOOK`), B2 copy and `b2-verify` (`..._B2_MARKETPLACE_COPY_RUNBOOK`, rollback doc), B3 switch (`..._B3_..._SWITCH_RUNBOOK`), B4 postchecks including rolecheck `view=all` and `view=restore` (`..._B4_..._POSTCHECKS`). One deploy at a time; the coordinator grants each.
3. TEST-only rows (C1, C2, C3, C5) reject scratch records by design (ruling `20261227T1950Z` item 1). Scratch work only de-risks the window. C8 allows LOCAL, so a scratch record can count, but only for the databases that scratch can truthfully represent (see 3.5).

## 3. Per criterion

### 3.1 Criterion 1: three databases

Threshold (CODE-READ): `services_own_database == 3` and `distinct_databases == 3`; services Provider, Marketplace, platform kernel on databases `kiorly_provider`, `kiorly_marketplace`, `platform` (ruling A7 item 1); evidence source: TEST read-only T-11 views, two `switch-verify` documents (Provider, Marketplace), no platform document and no metric emitter, the two metrics derived per `C1_WINDOW_RUNBOOK_2026-12-28.md` section 5.

| # | Missing evidence | Today | Real work or stale |
|---|---|---|---|
| 1.1 | `kiorly_marketplace` exists as its own database | does not exist on TEST (UNVERIFIED now; last measured 26 Dec: three empty `split_*` databases, Provider on `kiorly_provider`) | real: B1 |
| 1.2 | Marketplace service on its own database | dormant `platform-marketplace` container has not started (the only gap); `platform-api` stays on `platform` by design (kernel and Pay owner, ruling A7 item 1), not a gap | real: B3; also host headroom (C11 plan, Q-019 memory) |
| 1.3 | `switch-verify` rows `service db role` for 3 groups | `marketplacesplit-switch-verify.sh` exists on main (CODE-READ); not run | real: B3 and B4 |
| 1.4 | Evidence JSON with `shaSet`, `command`, `expected == actual`, validity window, two verifiers | none | agent step after B3 |
| 1.5 | Manifest `knownGap` and `blocker` text | the Phase B code is on main (scripts, runbooks, Clinic role documents); text refreshed by Q-315 to "B1 to B4 not yet run on TEST; Marketplace and platform still on the shared `platform` database" | text fixed in the Q-315 manifest PR; no threshold, `founderGate` or status changed |

Window: B1, B2, B3 (B3 is the proof), B4 re-verifies. Founder-only: none. Foreign-secret or role retirement belongs to C2.

### 3.2 Criterion 2: credentials isolated

Threshold: `roles_total == 12` (4 per database) and `foreign_secrets == 0`; evidence TEST read-only views; `founderGate` true.

| # | Missing evidence | Today | Real work or stale |
|---|---|---|---|
| 2.1 | Four roles on `kiorly_marketplace` | documents on main (PR 810 blobs per B1 runbook); never applied; whether the private role policy covers `kiorly-test-marketplace-split-*` is UNVERIFIED | real: B1, includes the founder SSO check (2.5) |
| 2.2 | Four roles on `platform` | `platformsplit-roles-*` on main; not applied; the manifest does not say which of the 12 roles is "platform"; O-1 keeps kernel on `platform` so the apply targets that database | real: needs a coordinator window; whether it is inside B1 or a separate step is not stated in the runbooks (UNVERIFIED) |
| 2.3 | Static foreign-secret audit, 0 foreign refs, with a negative control | no script exists (`ls scripts/separation` shows none; CODE-READ) | real, agent-doable, no window: new additive script plus fixture test |
| 2.4 | Role catalog per database: no superuser, createdb, createrole, replication, bypassrls, 0 membership in `platform` | Provider part MEASURED (26 Dec); `marketplacesplit-roles-check.sh` exists | real: B1 run |
| 2.5 | Old login retirement (N7): `rolcanlogin=false` for the 3 old logins | not done | FOUNDER-ONLY (N7; also G class, irreversible) |
| 2.6 | Threshold wording: does C2 require N7? The metrics (12 roles, 0 foreign secrets) do not mention it, but `blocker` and `founderGate` do | (31 Dec 2026, SEP-N7-H0 Option 2: N7 is now a mandatory C15 final-closure prerequisite enforced by the verifier as `c15Prerequisites` id `N7`; not a C02 blocker and not an H0 prerequisite; older wording below is superseded.) ruled (A7 item 5): the metrics close the row's metric checks; N7 is a separate founder gate and stays in `founderGate`; row `knownGap` and the EVIDENCE doc aligned by Q-316 (`blocker` and `founderGate` unchanged) | founder only if he reads C2 as requiring N7 for MET; do not assign |

Window: B1 (roles) plus whichever window applies platform roles. Founder-only: 2.5, plus the SSO policy check if the private policy needs a change.

### 3.3 Criterion 3: negative permission tests

Threshold: `rolecheck_failures == 0` and `denials_per_database_min >= 123`; TEST `rolecheck view=all` per database.

| # | Missing evidence | Today | Real work or stale |
|---|---|---|---|
| 3.1 | Matrix run on the real Marketplace and platform databases | not run; FIXTURE_TESTED on scratch: 146 checks, 60 denied cells per database, 0 failures on Marketplace, 1 on platform (F1) (MEASURED, `AH_C2_C3_ROLECHECK_MATRIX_RUN_2026-12-28.md`) | real: B4 window |
| 3.2 | Denial count at least 123 per database | the generator shape yields 60 per database; 123 is the Provider's config (money block) | real work or ruling: R1 (larger sample or a per-table catalog sweep), or a coordinator restatement of the threshold; changing the threshold is a coordinator decision (class A to C) |
| 3.3 | F1 (platform `jobs` holds `InboundEventInbox` rw and `PayWebhookInbox` select) | decided: over-broad, do not grant it; fix lives in the platform grant document (`AH_C2_C3_F1_JOBS_GRANT_DECISION_NOTE_2026-12-28.md`, class A) | real, small: the platform document on main needs a check against the decision (`platformsplit-roles-apply.sql` may already differ; UNVERIFIED) |
| 3.4 | F2 (no Marketplace or platform role document) | STALE as of this check: `marketplacesplit-roles-apply.sql` and `platformsplit-roles-apply.sql` are now on main | stale text in the C3 report; its F2 and the manifest `knownGap` should be refreshed |
| 3.5 | IAM and secret-container isolation (offline IAM 16 allow and 47 deny for the Provider) | Provider only | open question whether C3 needs it for the other two (the row text says only rolecheck) |

Window: B4 (needs B1, B2, B3 done). Founder-only: none.

### 3.4 Criterion 5: zero authoritative copies

Threshold: `nonowned_tables_undocumented == 0`, `quarantine_rows == 9663`, `quarantine_hash_equal == 1`; TEST catalog diff against the ownership manifest per database; `founderGate` true (P5b drop).

| # | Missing evidence | Today | Real work or stale |
|---|---|---|---|
| 5.1 | Catalog diff tool | BUILT: `scripts/separation/catalog-ownership-diff.mjs` (read-only, independent of the C4 verifier, scratch-guarded) | no tool missing |
| 5.2 | Catalog diff on real `kiorly_marketplace`, `platform`, `kiorly_provider` | not run; Marketplace schema carries 293 non-Marketplace models, platform holds copies of Provider-owned tables (606 tables measured by W558) | real: B2 or B4 window (read-only SQL) |
| 5.3 | Each non-owned table documented (owner, expiry condition, manifest line) | tied to C4 classification (BLOCKED row, see `C4_READINESS_CHECK_2026-12-28.md`) | depends on C4 |
| 5.4 | P5a quarantine of `VerticalBooking`: 9,663 rows and hash `2c91ba79` equal before and after, "window 5" | MEASURED twice (W588); needs a re-run in window 5 | real: needs a coordinator window (this is the "window 5", not B1 to B4); UNVERIFIED which window number in the new numbering |
| 5.5 | Final drop (P5b) | irreversible | FOUNDER-ONLY, class G; row can be MET with documented non-owned tables, so P5b is not a precondition if the threshold reads "0 or documented" |
| 5.6 | Manifest `blocker` text | references window 5 and B diff | stale-ish; keep |

Window: one read-only catalog window (can run in B4 with the other views) and window 5 for P5a. Founder-only: P5b only; do not assign.

### 3.5 Criterion 8: reconciliation

Threshold: `databases_checked == 3`, `bad_tables == 0`; evidence: scratch or window, "restore-verify.mjs per database"; environments LOCAL or TEST.

| # | Missing evidence | Today | Real work or stale |
|---|---|---|---|
| 8.1 | Wrong tool named | `restore-verify.mjs` compares a dump with a restored scratch DB (C7, C13); the `bad=[]` output is `provider-group-sync.mjs verify` (CODE-READ, `AH_C2_EVIDENCE_C06_C09`, F-E) | STALE wording in the plan and in `evidenceSource` |
| 8.2 | Provider reconciliation | MEASURED twice, 123 tables, `bad=[]` | done as measurement; needs an evidence record bound to heads |
| 8.3 | Marketplace reconciliation (299 owned tables) | never run; B2 copy table list had a known gap (301 vs 308, Q-147 G1, PR 892 CHANGES_REQUESTED) | real: after the table list fix, B2 `b2-verify` |
| 8.4 | Platform (kernel plus 19 Pay tables) reconciliation | what "reconcile" means for a database that is not copied is not defined (O-1: kernel stays `platform`) | needs a coordinator definition (class A): likely a catalog/hash equal check before and after, same as C9 baseline |
| 8.5 | Orphan check ("orphans = 0" in the closure plan) | no tool emits it (`grep orphan` empty); the manifest threshold lists only `bad_tables` *[28 Dec 2026 correction (Q-318): stale; the `orphans` command exists in provider-services `scripts/provider-group-sync.mjs` (T8-a, header lines 12-13, scan at line 183, HEAD `c1063c65`), see `C8_WINDOW_RUNBOOK_2026-12-28.md` section 1; the manifest threshold text now says "orphans = 0 per database" and counts orphan child tables in `bad_tables`]* | the manifest threshold does not demand it; add only if the coordinator wants it |
| 8.6 | Evidence emitter | none for the group-sync output (C13 has `restore-evidence.mjs`, C9 has a planned converter) | real, agent-doable: new additive converter with strict `ah-c2-evidence-record/1` shape |

Window: Marketplace and platform rows need B2 (and B4 for a post-switch check). LOCAL scratch can give a record for tooling, but `databases_checked == 3` needs real databases or an explicit coordinator ruling that scratch counts (C9 precedent says no for TEST-only; C8 allows LOCAL, so a ruling is the open item). Founder-only: none.

## 4. Dependencies between criteria

| Needs | Because |
|---|---|
| C1, C2, C3, C5, C8 all need B1 | the databases and roles must exist |
| C1, C3, C8, C5 need B2 | copy, `b2-verify`, catalog |
| C1 needs B3 | the service must actually run on its own database |
| C3, C5 final reading, C13 M2, C9 after-run need B4 | postchecks |
| C5 needs C4 | non-owned classification and expiry feed `nonowned_tables_undocumented` |
| C6 needs B2 (apply the validate migration before B2 or after B4, not inside) | schema fingerprint stability |
| C7 needs no window (LOCAL scratch) | per `C7_INSTALL_UPGRADE_DRIFT_PLAN` |
| C9, C10 need B4 | after-run on the real databases |
| C11 needs host headroom for `platform-marketplace` | memory (Q-019) |
| C13 needs B1 to B3 | Marketplace and platform dumps, rollback rehearsal |
| C14 needs nothing from Phase B | LOCAL or CI |
| Every row needs the frozen candidate heads (manifest) | `CANDIDATE_HEAD_UNSET` otherwise |

## 5. Agent-doable steps (all labelled NOT RUN; owner family and size)

Windows are coordinator-granted; agents never self-grant.

| # | Step and command | Owner | Size | Gate |
|---|---|---|---|---|
| A1 | Freeze four candidate heads in a mailbox ANSWER (40-hex each) | coordinator | S | none |
| A2 | Foreign-secret audit script plus negative control: new `scripts/separation/foreign-secret-audit.mjs` and `.test.mjs`; run `node --test scripts/separation/foreign-secret-audit.test.mjs` | deepseek | M | none |
| A3 | Check the platform role document against the F1 decision and the Marketplace document against the matrix: `node scripts/separation/rolecheck-matrix.mjs` (scratch, per the C3 wrapper), then `node --test scripts/separation/rolecheck-matrix.test.mjs` | kimi | S | none |
| A4 | R1: decide and add per-table denial cells to reach 123 or get the coordinator to restate the threshold | claude sub-agent (build), coordinator (ruling) | M | ruling first |
| A5 | Group-sync to evidence converter: new `scripts/separation/reconcile-evidence.mjs` and test (shape as in `restore-evidence.mjs`) | cursor | M | none |
| A6 | Fix the B2 copy table list gap (Q-147 G1, PR 892 changes) | owner of PR 892 | S | review |
| A7 | Coordinator rulings: kernel name `platform` vs `kiorly_platform` (C1, C2, C3 text), C8 platform definition, C2 N7 wording, C3 threshold, scratch for C8 | coordinator | S each | none |
| A8 | Execute B1, then B2, then B3, then B4 from the runbooks | claude sub-agent (runner) | L (four windows) | coordinator grants, host headroom |
| A9 | In B2 or B4, read-only: `node scripts/separation/catalog-ownership-diff.mjs ...` per database against `table-database-map.json` and `model-databases.json`; window-5 P5a quarantine re-run | kimi (diff), claude sub-agent (P5a) | M | window |
| A10 | In B4: `rolecheck view=all` per database through the T-11 views; `switch-verify` rows; `b2-verify view=restore` | claude sub-agent | M | B4 |
| A11 | Evidence JSONs: `node scripts/separation/ah-c2-evidence-record.mjs check <file>`, `register <file>` (dry run), `--write` only in a reviewed PR | cursor | S each, 5 files | A1, A8 to A10 |
| A12 | Two verifier records per criterion (risk 4: two foreign-family records), then `node scripts/separation/ah-c2-verify.mjs` | kimi plus deepseek | M | A11 |

Agent-doable: C1 4 steps (A1, A8, A11, A12), C2 5 (A2, A3, A8, A11, A12), C3 6 (A3, A4, A8, A10, A11, A12), C5 5 (A9, A11, A12, plus C4 dependency, A1), C8 5 (A5, A6, A8, A11, A12). Coordinator-only: A1, A4 ruling, A7, window grants. Founder-only (do not assign): N7 old-login retirement (C2), P5b drop (C5), the SSO policy check if the private role policy needs a change, C15 signature.

## 6. Single ordered plan across all criteria

Already planned elsewhere: C4 (`C4_READINESS_CHECK`, `C4_NON_OWNED_MODELS_PLAN`), C6 (`C6_NOT_VALID_CONSTRAINT_PLAN`), C7 (`C7_INSTALL_UPGRADE_DRIFT_PLAN`, `C7_DRIFT_REDERIVATION`), C9 (`C9_PAYMENT_LEDGER_HARNESS_PLAN`), C10 (`C10_IDENTITY_CONSENT_HARNESS_PLAN`, `C10_CALLSITE_WORKLIST`), C11 (`C11_INDEPENDENT_DEPLOY_PLAN`, `C11_TEST_HOST_MEMORY_Q019`), C13 and C14 (`C13_C14_READINESS`).

| Order | Item | Window | Parallel with |
|---|---|---|---|
| 1 | A1 freeze heads; A7 rulings (kernel name, C8 platform, C3 threshold, C2 N7 wording, C9 loopback already ruled not TEST) | none | all of 2 |
| 2 (agent work, no window, parallel) | A2, A3, A4 build, A5, A6; C4 verifier steps; C6 validate migration (apply before B2); C7 S1 to S4 (needs no window); C9 S3 converter; C10 S1 to S5; C14 steps C14-1 to C14-4; C13-1 md5 code | none | one another, CI load permitting |
| 3 | B1 (database and roles, marketplace and platform) | B1 | none (one deploy at a time) |
| 4 | B2 (copy, `b2-verify`, catalog diff A9) | B2 | C13 M1/M3 dump read, if the coordinator grants a read window in the same slot |
| 5 | B3 (switch, `switch-verify`; rollback rehearsal C13-5; C11 revoke test) | B3 | none |
| 6 | B4 (postchecks: rolecheck, `view=restore`, C5 catalog, C9 after-run, C10 S8, C8 post-check, window-5 P5a) | B4 | one window, many read-only views |
| 7 | Evidence JSONs (A11), then verifier records (A12) per criterion at the frozen heads | none, inside the 72 h validity | each other |
| 8 | C14 collect and register (any time after step 2, before 7) | none | step 3 onward |
| 9 | Founder-only: N7 (C2), P5b (C5, if required), S04/S10/S11 (C12), C15 signature | founder | not before 7 |

Critical path: A1/A7 rulings (blocks heads) then A6 and the Phase B role documents verified (A3) then B1 then B2 then B3 then B4 then evidence then two-verifier review. Longest non-window item is C12 (Demo 14 of 20; S04/S10/S11 founder authentications), which is outside this document and decides final closure; C15 follows it.

### ESTIMATE of hours to closure (ESTIMATE, not measured)

| Segment | ESTIMATE hours elapsed | Basis |
|---|---|---|
| Rulings plus agent prep (step 1 and 2), parallel | 6 to 10 | A2/A5 build and review, risk 3 to 4 needs two reviews, one foreign |
| B1 to B4, four sequential windows incl. rollback rehearsal | 8 to 12 | window grants one at a time, runbook length, host headroom check |
| Evidence JSONs and two-verifier records for C1, C2, C3, C5, C8, C9, C10, C13 | 6 to 10 | 8 criteria, two records each, foreign family required |
| C14 in parallel with the above | 3 to 5 elapsed, off the critical path | declared review, three repo PRs |
| Total to "all agent-doable evidence registered" | about 20 to 32 elapsed | steps 1 to 7 |
| Remaining founder items (N7, P5b if needed, C12 S04/S10/S11, C15 signature) | not estimable here | founder availability |

Agent-hours (parallel sessions combined) ESTIMATE 60 to 90. If a window fails or a rollback is needed, add 4 to 8 per repeat. Nothing in this estimate means any row is MET; closure needs verified evidence, two verifiers and the founder items.

## 7. Non-claims

No criterion is MET. No evidence record, manifest row or verifier record was created or changed. TEST state (database existence, roles, dumps) is UNVERIFIED today. The Marketplace, provider-services and backend-components repos were not read for this check beyond what the Clinic documents say. Items marked UNVERIFIED (platform role apply window, private role policy coverage, window 5 numbering) need a coordinator answer.
