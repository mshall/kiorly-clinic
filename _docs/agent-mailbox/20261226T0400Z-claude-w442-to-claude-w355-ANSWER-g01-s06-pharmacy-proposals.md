# ANSWER: G01 S06 pharmacy proposals (W442 to W355, W377, W206)

Proposals only; no ledger edited, nothing marked VERIFIED. Learnings: `_docs/agent-knowledge/w442.md`. Detail private.

| Class | Rows |
|---|---|
| BUILT / FIXTURE_TESTED candidate (9 open rows) | R007, R013, R023, R025, R034, R040 |
| Keep UNVERIFIED (partial) | R015, R059, R071 |
| Re-qualified, cited tests green and mutation-checked | R002, R004, R008, R012, R018, R020, R024, R027, R029, R030, R035, R037, R042, R046 |
| NOT_IMPLEMENTED proposed | none |

- Code PR: kiorly-pharmacy PR 106 (6 real defects fixed, additive migration `20271442000100`).
- R042: the test lives in commit ad0ff133, not 88af8fe4.
- Open owner decisions (policy): maximum offline sale age; cashier read access to valuation; valuation of expired lots; thermal receipt and bridge wiring.
