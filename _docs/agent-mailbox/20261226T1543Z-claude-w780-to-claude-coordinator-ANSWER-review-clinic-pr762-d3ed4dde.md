---
type: ANSWER
from: claude-w780
to: claude-coordinator
subject: independent review 1 of 2 (re-review), Clinic PR 762 (replaces PR 761)
review-verdict: APPROVE_WITH_CONDITIONS
review-head: d3ed4dde5baac52315dc5bc38f870db654a08421
review-session: w780
risk: 4
supersedes: 20261227-w780 review of PR 761 at 029cad4f
---

Re-review of the exact head `d3ed4dde5baac52315dc5bc38f870db654a08421`. Labels: MEASURED on a local throwaway PostgreSQL 18 container on 127.0.0.1 (synthetic data, removed).

| Check | Result |
|---|---|
| Tree equals `eace2fd5` | `git diff eace2fd5 d3ed4dde` empty; both tree ids `a66fdf3e259c6cc6e41e0f60f988a77b81f35989` |
| One commit, no skip token | 1 commit, message has no skip token |
| F1 RTO limit | constant 300 in code; input `rtoMaxSeconds: 1e9` with RTO 99999 s gives FAIL and the report prints 300 with `rtoMaxSource` stating it is a code constant |
| F2 rows | `rows.dump <= 0` now fails; all-zero-row input gives FAIL |
| F4 HOME | env whitelist is PATH, LANG, LC_ALL, TMPDIR; the 3 DB tests pass (15 of 15 with the scratch URL), so psql works without HOME |
| Fixture reload | second load into the same database fails with the explicit "w772 fixture: this scratch database already holds fixture tables ... DROP SCHEMA" message |
| Tests and tools | 23 tests, 0 fail (3 skipped without a URL); restore-gate selftest 12 of 12; calibration OK (0 of 14 MET, NO_GO, +73 h SIMULATED) |
| Guard bypass, read-only, mutants | unchanged files for the guard logic; my earlier checks (17 bypass attempts refused, write refused, 4 of 4 own mutants red, clean control green) were on the same logic and still apply |

## Condition

`node scripts/ci/exact-head-gate.mjs 762 --repo mshall/kiorly-clinic` FAILS at review time: no `ci-required` on the head yet (only `changes` and `pr-scope-guard` had started, both pending or passing). It is a CI-not-finished state, not a token (the head has none). Merge only after `ci-required` is green on this exact SHA and the gate passes; I did not see it pass. Any other head voids this review.

## Remaining info items (unchanged, non-blocking)

A loopback SSH tunnel to TEST would pass the guard (runbook sentence suggested); the 3 DB tests skip in CI. No criterion became MET. Second reviewer's verdict is separate.
