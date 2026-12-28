# AH-C2 criterion 10: shortest path from "harness unbuilt" to MET (28 Dec 2026)

Status: **DOCS ONLY (PROPOSAL).** Read-only investigation at Clinic `origin/main` `376aacdbd`. Nothing run against TEST, LIVE or AWS, no database started, no manifest or gate changed. Public-safe: no secret, host, row value, PHI. Labels: CODE-READ, FIXTURE_TESTED (unit tests re-run here: 34 pass, 0 fail, 2 skipped), MERGED (checked with one `gh pr view` each), UNVERIFIED, PROPOSAL. **C10 stays NOT MET; AH-C2 stays 0 of 15.**

This note is a delta over `AH_C2_C10_IDENTITY_CONSENT_PROOF_PLAN_2026-12-27.md` (W691: pass conditions P1 to P12, mutations, inventory, verifier rules). Do not duplicate it; read it for design detail. Queue row **Q-133** (kimi, criterion 10 BEFORE-snapshot, pseudonymous only, MEASURED-SCRATCH) is referenced, not repeated.

## 1. Measurable condition (manifest row 10, CODE-READ)

| Field | Value |
|---|---|
| Threshold checks | `tenant_hash_diffs == 0`, `rows_lost == 0`, `rows_duplicated == 0`, `replica_diffs == 0` |
| Required evidence kind | `MEASURED` (a scratch-only number is not enough) |
| Allowed environment | `TEST` only |
| Applicable repos | clinic, marketplace, provider-services |
| Verifiers | 2, both foreign family (`minVerifiers 2`, `minForeignFamily 2`); authors listed: deepseek |
| Risk | 4 (patient identity): non-Claude approval plus independent reviewer |
| Recorded blocker | "harness not built" (**stale**, see section 3) |

## 2. What the harness must measure

Per the W691 design (not repeated): per `(table, partition)` ordered digests and counts for the 38 identity and consent models plus the replica table; effective consent per `(sub, purpose)` ordered by `(createdAt, id)`; replica equality; orphans; before vs after compare. Output is counts and digests only. The four manifest metrics map to compare mode: digest differences, lost rows, duplicated rows, replica differences.

Design constraints: synthetic or pseudonymous data only, no real patient data, no PHI, no names, phones or emails in any file, log or mailbox; scratch PostgreSQL on 127.0.0.1 for rehearsal; on TEST only through the existing read-only T-11 views with each service's own role; clock injected and labelled SIMULATED; the privacy scan (P12) runs on the written output.

## 3. What exists today (stale blocker corrected)

| Piece | State | Label |
|---|---|---|
| `scripts/separation/identity-consent-reconcile.mjs` (snapshot, compare, 8 mutations, privacy scan) | on main, PR 753 | BUILT, FIXTURE_TESTED |
| `identity-consent-db-snapshot.mjs`, `-db-fixture.mjs`, `-seed.mjs`, `scratch-db-guard.mjs` (database mode, read-only transaction, local-only guard) | on main, PR 762 | BUILT, FIXTURE_TESTED |
| Unit tests of reconcile and db-snapshot | 36 tests, 34 pass, 0 fail, 2 skipped (skip reason not inspected) | FIXTURE_TESTED |
| Static reach checker (T2) | marketplace PR 600 merged 2026-12-26 | MERGED |
| Consent read port contract (T3) | backend-components PR 183 merged 2026-12-26, 0.36.0, includes the `(createdAt, id)` helper | MERGED |
| Restore helpers `restore-gate`, `restore-verify`, `restore-evidence` | on main | BUILT |
| Any BEFORE snapshot, any dry-split AFTER snapshot, any TEST read | none found | UNVERIFIED (none) |
| Authenticated owned-only boot probe (P8) | W718 strengthening exists as a task; result for identity routes not confirmed here | UNVERIFIED |
| Port client use at the 4 `ConsentRecord` sites, the 3 kernel write sites, finding C10-1 (tie-break) | not confirmed fixed on marketplace main | UNVERIFIED |
| Manifest row 10 | `evidence: []`, `planState NO_EVIDENCE`, blocker text stale | CODE-READ |

Correct reading: the harness is **built and fixture-tested**; what is missing is **measured evidence** and the code changes that make before and after comparable.

## 4. Smallest agent-doable steps to MET

| # | Step | Owner (queue) | Risk | Reviewers | Done when |
|---|---|---|---|---|---|
| S1 | BEFORE snapshot on a restored scratch copy, pseudonymous data, with `identity-consent-db-snapshot.mjs snapshot` | kimi, **Q-133** (existing row) | 2 (measure only); the harness is risk 4 | one independent | MEASURED-SCRATCH summary in a mailbox FYI, exact command, no MET |
| S2 | Reproduce S1 from a clean checkout, two runs, 0 digest differences (determinism) | claude, **new row proposed** `C10-S2` | 2 | none beyond S1 reviewer | two equal outputs, sha256 recorded |
| S3 | Classify the 62 Marketplace-zone call sites and 3 direct kernel writes (`PORT`, `REPLICA`, `OWNER_COMMAND`, `MOVE`) and fix finding C10-1 by using the port op | deepseek (marketplace PR, one per class), **new rows proposed** `C10-S3a..c` | **4** (identity and consent semantics) | non-Claude approval plus an independent reviewer, negative path and recovery | checker count at or below baseline, 0 writes into kernel tables, tie-break test red then green |
| S4 | Dry split into three owned-only scratch databases and AFTER snapshot; compare to S1 | deepseek, rows depend on Q-133 and S3, **new row** `C10-S4` | 4 | kimi plus a second fresh-context reviewer | `compare` exit 0 (all four metrics 0), mutation suite 8 of 8 red; label MEASURED-SCRATCH only |
| S5 | Authenticated owned-only boot probe, at least 20 identity and consent routes (P8) | claude (T-A8 extension), **new row** `C10-S5` | 2 | one | 0 missing relations, 0 5xx on those routes |
| S6 | Evidence record JSON registered with `ah-c2-evidence-record register`, kinds and heads bound | claude or deepseek, **new row** `C10-S6` | 3 | foreign family | record accepted by the registrar, status computed by `ah-c2-verify` (never typed) |
| S7 | Independent re-derivation: foreign-family verifier re-implements digest and effective-consent SQL without importing the author's script, writes 2 unseen mutations | kimi, plus a second verifier (reduced independence unless a third family is available) | 4 | n/a (is the review) | two review records on `origin/main` bound to the exact head |

S1, S2 and S5 are independent of each other and can start now. S3 gates S4. S6 and S7 follow S4 and S8.

## 5. Window and founder-only items (never agent actions)

| # | Item | Class | Who |
|---|---|---|---|
| S8 | **TEST read on the real databases after the copy and switch (Phase B step B4)**: the only step that yields `MEASURED` in the allowed environment; same thresholds on the real databases through the T-11 views | coordinator window, one deploy lock at a time, synthetic data only | coordinator grants the window |
| W1 | Consent wording and the `TODO_NEEDS_HUMAN_v0` text versions | F | human and legal |
| W2 | Any replicated field beyond the port contract, any new identifying or clinical field | F | founder or named professional |
| W3 | Dropping identity tables left behind, retiring old login roles | G (irreversible) | founder |
| W4 | Signing the independent verification report (criterion 15) | D | founder |
| W5 | **EMPI flag ON** | founder-only | not proposed here, not an agent action |
| W6 | Real patient data, real credentials, LIVE | never | not an agent action |

## 6. Risk tiers and independence

Patient identity and consent changes (S3, S4, S7) are risk 4: author family differs from the approving family, two qualified reviewers, negative-path and recovery check run by the verifier. Authors are claude and deepseek, so **kimi is the only fully independent family**; a second verifier from an author family is `reducedIndependence` and cannot close alone. Kimi must not edit the C10 text it verifies.

## 7. Shortest path to MET (7 of 8 steps agent-doable)

S1, S2, S5 in parallel, then S3, then S4, then S6, then S8 (TEST window, coordinator), then S7. Without S8, the evidence stays MEASURED-SCRATCH and the row cannot reach MET (`allowedEnvironments` is TEST only).

## 8. Non-claims

No criterion marked MET or changed. The manifest blocker text is stale but was not edited (out of scope; edit through the registrar and reviewers). Whether S3 work was already done on marketplace main, and why 2 tests are skipped, are UNVERIFIED. Proposed row ids are placeholders for the coordinator. Nothing was run on TEST, LIVE or AWS.
