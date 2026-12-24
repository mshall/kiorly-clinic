# G01 ledger application, group A-products (W355, 25 Dec 2026)

Counts only. Row ids, titles and the per-row before/after diff stay private (`_private-findings/w355-g01-ledger-application/`, mode 600). The ledger itself is a private file (`passport-queue/requirements-ledger.json`), so this PR carries a receipt, not the ledger. No gate, checker, manifest, G20, owner, critical flag or counting rule was edited; G01 is not set by this document and still FAILS.

Scope: Products: Lab, Radiology, Dental, Nursing, Pharmacy costing. Source: lane proposal files in `g01-lanes-2026-12-25/results/` (private).

## Result (MEASURED on the private ledger)

| Lane | Proposals | Applied as BUILT | Applied as UNVERIFIED (as proposed) | Proposed BUILT, downgraded to UNVERIFIED by review | Label unchanged, note recorded | Rejected |
|---|---|---|---|---|---|---|
| product-lab | 28 | 23 | 1 | 4 | 0 | 0 |
| product-radiology | 21 | 19 | 2 | 0 | 0 | 0 |
| product-dental | 25 | 24 | 1 | 0 | 0 | 0 |
| product-nursing | 21 | 15 | 2 | 1 | 3 | 0 |
| pharmacy costing (S06 subset) | 5 | 3 | 0 | 2 | 0 | 0 |
| **Total** | 100 | 84 | 6 | 7 | 3 | 0 |

Critical open (floor, recomputed from rows as critical and not BUILT, same rule the ledger already used): 728 before this group, 644 after.

## How each proposal was validated (evidence labels)

1. MEASURED, mechanical: every BUILT proposal names a commit that resolves on the repo `origin/main` (ancestor check) and a test file that exists on `origin/main`; PR number taken from the squash subject where the proposal had none; a docs-only or unrelated commit was re-pointed to the commit that added the first cited test file (original recorded in the row note).
2. CODE-READ, independent: a separate reviewer read the cited tests and the code path they hit against the row text (kind-specific rules: scenario needs an executed test, prohibition needs an enforcing guard, metric needs a measured value with method, no invented clinical thresholds, hardware stays simulated). Verdicts ACCEPT, DOWNGRADE to UNVERIFIED, REJECT. A downgraded row keeps its evidence links and gets a dated next action.
3. `launch-gates/tools/validate-row-proposals.mjs` run on the resulting rows against the pre-application ledger: 0 errors (shared evidence across rows carries a written justification).
4. Never applied: a label that is not BUILT/UNVERIFIED/NOT_IMPLEMENTED, a change to owner or critical, a row that is already BUILT, a malformed id (a range or description instead of one row), an UNVERIFIED proposal that cites no merged commit, test, evidence file or guard class (kept NOT_IMPLEMENTED, note only).

Ceiling: BUILT means implementation merged on the repo main with tests on synthetic data. Nothing here is TEST- or LIVE-verified, deployed or activated; four statuses: implementation merged (per row, see private diff), TEST deployment not part of this work, LIVE deployment none, activation n/a.

## Review
The ledger change is reviewable privately: `applied-A-products.json` (every change, before and after) and `ledger.before-A-products.json` in the private folder above. A reviewer with access can re-run the validator and `launch-gates/tools/check-traceability.mjs --private-dir <private>`.
