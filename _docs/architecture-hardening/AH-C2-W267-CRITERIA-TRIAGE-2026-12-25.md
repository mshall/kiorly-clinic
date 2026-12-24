# AH-C2: 15 acceptance criteria triage (W267, 25 Dec 2026)

Status: triage, not a signature. Baseline: `AH-C2-WS10-EVIDENCE-MAP-2026-12-24.md` (0 of 15 MET) and the check definitions in `AH-C2_INDEPENDENT_VERIFICATION_PLAN_2026-12-23.md` section 1. "Proposed state" is a suggestion to the coordinator; no map, tracker, gate or registry was edited. Labels: MEASURED, BUILT, FIXTURE_TESTED, CODE-READ, UNVERIFIED. Result: **still 0 of 15 MET.** W267 moved one criterion from NOT MET to PARTIAL (13) and added reproducible tooling for 8 and 13.

Legend for "agent-doable now": YES = an agent can finish it without a TEST window and without a design decision; PREP = an agent can prepare it, the decision or window is someone else's; NO = needs a TEST window (lock held by the coordinator), a decision, or a human.

| # | Criterion | Map state | Proposed state | Agent-doable now? | What W267 did / evidence | Blocked by, owner |
|---|---|---|---|---|---|---|
| 1 | Three DBs on TEST | NOT MET | NOT MET | NO | none | WS3 role design review, then DB creation under a TEST window (coordinator lock); DeepSeek |
| 2 | Runtime credentials isolated | NOT MET | NOT MET | PREP | none | WS3 role design v2 review (coordinator); DeepSeek |
| 3 | Negative permission tests | NOT MET | NOT MET | PREP | none. A scratch-container run of the WS3 SQL template and the matrix is possible but belongs to DeepSeek's WS3 next step (avoid overlap) | WS3 verdict; DeepSeek |
| 4 | All non-owned models accounted for | PARTIAL | PARTIAL | **YES** (verifier role) | not started here. Independent recompute by a script that does not reuse DeepSeek's derive script | none; assign to a Claude verifier |
| 5 | Zero unauthorized copies | NOT MET | NOT MET | PREP | none | `no-copies` is 4 until the WS2 baseline is decided or the 4 are classified immutable history (#108) |
| 6 | One active ledger per DB | NOT MET | NOT MET | PREP | none | WS2 baseline recommendation review (coordinator) |
| 7 | Fresh install and upgrade | NOT MET | NOT MET | PREP | none. Restoring the pre-cutover dump into PG 18 works (rehearsal 2); the ledger replay half needs the WS2 baseline | WS2 verdict; DeepSeek |
| 8 | Data reconciliation | NOT MET | NOT MET (tooling BUILT) | **YES for tooling, NO for the criterion** | BUILT and FIXTURE_TESTED: `scripts/separation/restore-verify.mjs` (+3 node tests incl. negative controls); MEASURED on six real dumps: counts, FKs, sequences all match the dump contents. The criterion itself compares the pre-cutover copy with the NEW three DBs, which do not exist | criterion 1 (three DBs); DeepSeek |
| 9 | Payment ledger integrity | NOT MET | NOT MET | PREP | none. A before-baseline (sums by currency, tenant, status; double-entry balance; idempotency key uniqueness) can be scripted against the restored platform copy now; "after" needs the split | criterion 1; W-payments owner |
| 10 | Identity and consent integrity | NOT MET | NOT MET | PREP | same pattern as 9 (ordered hash of subject, pseudonymous id, consent rows per tenant on the restored copy) | criterion 1 |
| 11 | Independent deployment demonstrated | PARTIAL | PARTIAL | NO | none | TEST window; release train owns TEST (W231) |
| 12 | Marketplace-disabled Business E2E | PARTIAL | PARTIAL | NO | none | TEST window; separation QA |
| 13 | Backup restore and rollback rehearsed | NOT MET | **PARTIAL** | restore half done; rollback half NO | MEASURED: latest 24 Dec dumps of all six TEST databases restore into PostgreSQL 18.7 with zero errors, counts and constraints equal to the dump contents, repeated twice with identical results; read-only diagnosis of the host 403 and a reviewed role PR (573). NOT done: rollback with post-cutover writes, RTO within a window on the real host, comparison with live TEST | rollback mechanism (WS7) review, three DBs, TEST window |
| 14 | CI passes without unjustified bypasses | PARTIAL | PARTIAL | PREP | none | `no-copies` 4 (criterion 5) and the WS6 guards plan (negative fixtures are agent work once WS2/WS3 are decided) |
| 15 | Independent verification | PENDING | PENDING | NO | none | needs criteria 1 to 14 PASS first |

## Agent-doable PRs prepared by W267
| PR | Repo | What | State |
|---|---|---|---|
| 573 | `mshall/kiorly-workspace` | Optional read-only backup restore role (tofu, plan attached, NOT applied) | open |
| this PR | `mshall/kiorly-clinic` | `scripts/separation/restore-verify.mjs` + tests, rehearsal 2 record, this triage, Pending row D-AF, knowledge and mailbox | see PR |

Candidate next PRs (not started, none needs a decision): (a) criterion 4 independent recompute script; (b) criteria 9 and 10 before-baseline scripts on the restored copy; (c) a scratch-only `restore-rehearsal` runner wrapping download, restore, verify, drop for any dump set (pre-creating app roles found in the dump's GRANTs).

## What the coordinator must review (exact list)
| # | Item | Where | Decision needed |
|---|---|---|---|
| R1 (owner W344 since 24 Dec 2026; review done: `AH-C2-R1-REVIEW-2026-12-24.md`, Option B in `AH-C2-G02-OPTION-B-2026-12-24.md`) | WS2 ledger baseline | `AH-C2-WS2-BASELINE-RECOMMENDATION-2026-12-24.md`, "Open for the design review" | Confirm (1) the two-directory 8-migration fresh ledger for `kiorly_provider`, (2) no platform-name mapping on the new DB, (3) `provider-migrate` reads both directories. Unblocks criteria 5, 6, 7, 14 and the `no-copies` 4 |
| R2 | WS3 role design v2 and SQL template | `AH-C2-WS3-ROLE-DESIGN-2026-12-23.md` (v2) and `AH-C2-WS3-ROLE-SQL-TEMPLATE-2026-12-24.sql` | APPROVE, CHANGES or REJECT per the verification plan section 6 gate 1. Add: roles must exist before a data restore (finding 1 of the rehearsal record: Radiology and Dental dumps GRANT to `rm_app` / `kd_app`) |
| R3 | WS7 rollback mechanism with post-cutover writes | `AH-C2-WS7-CUTOVER-ROLLBACK-DESIGN-2026-12-24.md`, verification plan section 5 | Choose one mechanism against the section 5 criteria; criterion 13 cannot be rehearsed before this |
| R4 | Restore read path (PR 573) | workspace PR 573, row D-AF | Review the role (read-only, prefix-scoped, MFA, 1 h); who may assume it is a founder choice; apply is the founder's gate (D-T pattern) |
| R5 | WS4 runbook change | rehearsal record section 3 | Accept that every restore runbook step 1 is "create roles named in the dump's GRANTs", or require a roles file per backup |

G17 note: this work covers the restore part only. Load and accessibility runs were not part of this task. G17 stays IMPLEMENTED in the evaluator; no gate was set.
