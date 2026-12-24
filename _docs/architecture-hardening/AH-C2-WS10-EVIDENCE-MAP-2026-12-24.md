# AH-C2 WS10 — evidence map for the 15 acceptance criteria (24 Dec 2026)

Status: snapshot. Evidence labels only. G02 stays NOT PROVEN until all 15 hold.

| # | Criterion | State | Evidence |
|---|---|---|---|
| 1 | three independent DBs on TEST | NOT MET | design + WS3 catalog evidence only (7 DBs exist; three target DBs not created) |
| 2 | runtime credentials isolated | NOT MET | WS3 P0: one login role per DB == owner |
| 3 | negative permission tests pass | NOT MET | WS3 role design v2 (draft) |
| 4 | all non-owned models accounted for | PARTIAL | WS1 matrix 274=116+5+112+41; classification 3 contract + 150 transitional |
| 5 | zero unauthorized authoritative copies | NOT MET | no-copies main-only 4 (3 sql + migration_lock.toml) |
| 6 | one active ledger per DB | NOT MET | WS2: platform ledger 230 rows; split_* one-row copies |
| 7 | fresh install and upgrade pass | NOT MET | WS7 cutover design outline |
| 8 | data reconciliation passes | NOT MET | WS4 restore plan |
| 9 | payment ledger integrity | NOT MET | — |
| 10 | identity and consent integrity | NOT MET | — |
| 11 | independent deployment demonstrated | PARTIAL | D01/D12/AH-C3 slice1 merged; D10/open |
| 12 | Marketplace-disabled Business E2E passes | PARTIAL | G06 business-level PARTIAL (re-run on 3 builds); G07–G11 blocked |
| 13 | backup restore and rollback rehearsed | NOT MET | WS4 plan |
| 14 | CI passes without unjustified bypasses | PARTIAL | #73/#95/#107 CI green; no-copies red 4 |
| 15 | Claude independently verifies | PENDING | verification plan W77 |

Next: reuse this map as the WS10 index for each phase report; fill evidence links as they land.
