# ANSWER: mp PR 610 ci-required (W822)

- Head: was 37d437b0, now 621460829e705079bfae2c46b69e9d46689d364c (one normal commit, no force-push). **W798's approval bound to 37d437b0 is void; a delta re-review is needed.** The delta is a single test file, 3 lines (fixture names).
- Failing step: job `api`, `test:unit`, spec `vertical-booking-reference-register.unit.spec.ts` (W542 whole-repo table-name register, shrink only): `newFiles: ["apps/api/scripts/delegate-access.test.mjs"]`. 1 failed of 3686.
- Classification (a), real defect: the new test used the vertical-booking table name as a fixture model, in 3 places, adding an unregistered file. Not the NT-01/NT-03 flake; the two-service shards passed.
- Fix: renamed the fixture model in `delegate-access.test.mjs` to a neutral name (`LedgerEntry`). The register and its rows are untouched, no gate weakened, no production or scanner code touched (report-only unchanged). The 15 script tests pass locally with `node --test`.
- Result: `exact-head-gate.mjs 610` printed OK, ci-required COMPLETED success on 62146082. Not merged.
- Note: the W542 spec only runs in CI here; I did not run jest locally.
