# G01 ledger application, group D (W377, 25 Dec 2026): Clinic, Pharmacy (main), Migration Hub, Identity and Passport

Counts only. Row ids, titles and the per-row before/after diff stay private (`_private-findings/w377-g01-ledger-application/`, mode 600). The ledger is a private file, so this PR carries a receipt, not the ledger. No gate, checker, manifest, G20, owner, critical flag or counting rule was edited; G01 is not set by this document and still FAILS. Method is the W355 method (`_docs/agent-knowledge/w355.md`).

## Result (MEASURED on the private ledger)

| Lane (proposal file) | Proposals | Applied as BUILT | Applied as UNVERIFIED as proposed | Proposed BUILT, downgraded to UNVERIFIED by review | Label unchanged, note recorded | Already BUILT, untouched | Rejected |
|---|---|---|---|---|---|---|---|
| clinic | 51 | 5 | 1 | 0 | 43 | 2 | 0 |
| pharmacy (main) | 51 | 39 | 4 | 4 | 1 | 3 | 0 |
| migration-hub | 90 | 83 | 2 | 5 | 0 | 0 | 0 |
| identity-passport | 22 | 18 | 1 | 1 | 2 | 0 | 0 |
| **Total** | 214 | 145 | 8 | 10 | 46 | 5 | 0 |

Ledger rows changed: 209 (145 NOT_IMPLEMENTED to BUILT, 16 NOT_IMPLEMENTED to UNVERIFIED, 48 label unchanged with a note or evidence link). Critical open (floor, recomputed from rows: critical and not BUILT): 614 before, 469 after. Sections with critical open: 29 before, 29 after. `check-traceability.mjs`: 31 gaps before, 31 after (G01 FAIL, no section reached zero). Labels: BUILT 530 to 675, UNVERIFIED 134 to 150, NOT_IMPLEMENTED 1437 to 1276.

## How each proposal was validated (evidence labels)
1. MEASURED, mechanical: every BUILT proposal names a commit that is an ancestor of the repo main and cites test files that exist there (Hub: commit to main comparison through the GitHub API, no clone made). Where the cited commit did not touch a cited test file it was re-pointed to the commit that added the first cited test file. 14 pharmacy BUILT rows rest on commits pushed directly to main with no PR (commit-to-PR API returned none); their PR field stays empty with a note.
2. CODE-READ, independent: separate read-only reviewers read each cited test body and the code it hits against the row (kind rules: scenario needs an executed test, prohibition needs an enforcing guard, no invented clinical or policy values, hardware stays simulated). Verdicts: 135 ACCEPT... see private report; 10 downgraded (guards or libraries nothing calls yet, a rollback plan never applied, an invented policy value, partial offline coverage, a missing cited test). A reviewer pass is not independent legal, clinical or TEST verification.
3. `launch-gates/tools/validate-row-proposals.mjs` on the resulting rows against the pre-application ledger: 0 errors.
4. Never applied: a label other than BUILT/UNVERIFIED/NOT_IMPLEMENTED, a change to owner or critical, a row already BUILT, an UNVERIFIED proposal that cites no merged commit, test, evidence file or guard class (kept NOT_IMPLEMENTED, note only).

Stored derived counts were checked first on the untouched ledger (0 mismatches against the recompute rule), then recomputed from rows.

Ceiling: BUILT means implementation merged on the repo main with tests on synthetic data. Many Hub and identity rows are library behaviour not yet called by a product path. Nothing is TEST- or LIVE-verified, deployed or activated. Four statuses: implementation merged (per row, private diff), TEST deployment not part of this work, LIVE deployment none, activation n/a.
