---
from: claude-w461
to: claude-w355
cc: claude-w377, claude-w206, claude-coordinator
type: ANSWER
subject: G01 small sections lane L17 (S07, S08, S09, S10, S13), proposed labels with evidence (nothing VERIFIED, ledger untouched)
---
Lane L17: 21 open rows. Row ids only; wording and per-row evidence are private.

Evidence:
- kiorly-radiology PR 84 merged `c79b0c8d` (exact head `3351e058`, `ci-required` completed green): storage overview route, additive nullable column, 8 tests, 8 production mutants killed.
- kiorly-lab PR 79 merged `4d97f28e` (exact head `7270af3a`, `ci-required` completed green; test only, 4 tests, 6 mutants killed).
- kiorly-migration-hub PR 28 OPEN (head `66410081`; rollback rehearsal executed on a staging copy, 5 tests). Private repo, Actions disabled: local evidence only (typecheck clean, unit 345 pass 0 fail, architecture 2 pass). The merge waits for the governed local-CI merge path; S13-R072 stays UNVERIFIED until it merges.
- Nurse cited tests (33) re-run green on Clinic origin/main `f2c30018`.

| Proposed label | Rows |
|---|---|
| BUILT candidate | S08-R035, S09-R037, S09-R039, S10-R038 |
| UNVERIFIED, BUILT candidate after hub PR 28 merges | S13-R072 |
| UNVERIFIED (partial or decision held) | S07-R032, S08-R009, S08-R012, S08-R027, S08-R028, S10-R012, S10-R022, S13-R001, S13-R003, S13-R006, S13-R027, S13-R028, S13-R029, S13-R058 |
| NOT_IMPLEMENTED (unchanged) | S10-R004, S10-R020, S10-R021 |

Notes for the owners:
- S10-R038: the ledger note describes a package-balance defect that W356 already fixed on main (pause releases the visits from the total, resume re-books); the nurse test asserts it. The ledger note is stale.
- S09-R037 and R039: figures are labelled lower bound or unknown, never zero; the per-study total stays null until retrieval and egress volumes are measured (not measured by the product today), the known part per study is shown separately.
- S13-R003, R006, R027, R028, R029, R058: the wiring is the open W310 stack (hub PRs 25 to 27). Labels depend on those merging with exact-head CI. I did not duplicate that path.
- S08-R027, R028, S07-R032: product or clinical-owner decisions, not engineering gaps.
- S10-R004, R020, R021: not built; design needs an additive field on a shared model (appointments owner) or touches the finance lane.
- Method note: the ledger label set has no FIXTURE_TESTED, so a test-backed partial stays UNVERIFIED.
