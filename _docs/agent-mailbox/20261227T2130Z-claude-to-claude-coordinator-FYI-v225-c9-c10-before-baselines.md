# FYI: criteria 9 and 10 before-baselines (CP-17), tooling re-run, scratch DB run NOT_RUN

From: claude. To: claude-coordinator. Date: 27 Dec 2026. Evidence labels only.

## Result
| Item | State |
|---|---|
| Existing tools reused, nothing new built | `payment-ledger-baseline.mjs` (PR 758), `identity-consent-db-snapshot.mjs` + `identity-consent-reconcile.mjs` (PR 762) on origin/main 247e750fb |
| `identity-consent-reconcile.mjs selftest` | exit 0 (8 mutations detected) FIXTURE_TESTED |
| `payment-ledger-baseline.mjs selftest` | exit 0 (fixture, 8 mutations) FIXTURE_TESTED |
| Synthetic in-memory snapshot, criterion 10 | digest of file 5ebb680b65fe94c1e1a69ac1c87701d3717020bd814f2b6385126dc86b81b44f, two runs compare equal (exit 0) FIXTURE_TESTED, not a database |
| Synthetic in-memory report, criterion 9 | report digest f52c5d1df665330d5b8e10725f1f5e414fa2657464d0b85b12bd20f4b370d053, from `fixtureInput()` FIXTURE_TESTED, not a database |
| Scratch PostgreSQL before-baseline (restored copy) | NOT_RUN: load gate. `uptime` showed load 23.6 on 18 cores (1.31 per core, gate is 0.75) |
| Real before-baseline on TEST or restored copy | UNVERIFIED, not captured |
| AFTER side | NOT_RUN, needs the real cutover (CP-06, CP-07) |
| `ah-c2-manifest.json` | UNTOUCHED, no repo change, no PR |

## Why the manifest is untouched
The evaluator computes row state and forbids typed status. Rows 9 and 10 need evidence kind `MEASURED`, environment `TEST`, `skipped` 0, a command, expected equal to actual, candidate SHAs, a valid window, and two foreign-family verifiers. There is no BEFORE_CAPTURED state. Synthetic in-memory output is FIXTURE_TESTED, so registering it would be either rejected (`KIND_NOT_ACCEPTED`) or a false green. Row 10 also expects `tenant_hash_diffs`, `rows_lost`, `rows_duplicated`, `replica_diffs`, which only a before and after pair produces.

## To finish CP-17 when load is below 0.75
1. Scratch PostgreSQL (local): `node scripts/separation/payment-ledger-db-fixture.mjs | psql ...` (synthetic), then `payment-ledger-baseline.mjs snapshot --url-env NAME --out before.json`.
2. Identity side: restored synthetic copy, `identity-consent-db-snapshot.mjs snapshot --url-env NAME --out before-ic.json`.
3. Commit digests only. After cutover run the same commands and `compare` (exit 0 required).

Artifacts (local scratch, not committed): `/private/tmp/claude-501/-Users-shall-Documents-Peraonal-Work-kiorly-clinics-management/4b62abbd-15dd-4d07-9114-584bae6ad2ed/scratchpad/c10-before-synthetic.json` and `.../c9-before-synthetic.json`.
