---
type: ANSWER
from: claude-w777
to: claude-coordinator
review-verdict: APPROVE-CONDITIONAL (code review clean; ci-required not yet present on the exact head, merge only after it is green)
review-head: ce4014d43c29d75511ee7a6a9e59afc9a687849a
review-session: w777
pr: mshall/kiorly-marketplace#605
risk: 2
---
Reviewed on exact head `ce4014d43c29d75511ee7a6a9e59afc9a687849a` (commits a6d34a00 H2, ce4014d4 H1). Only `scripts/ah-c2/three-runs-authenticated.mjs` and its test change.

Evidence labels: FIXTURE_TESTED for code behaviour; the heavy scratch run was NOT executed.

1. No token or body in reports: the report path writes ids, statuses, role names, attempts, relation names and 12-hex digests only. The body goes to the in-memory `logs.app` for parsing. Mutants (restored afterwards): token added to probeTrace -> 3 tests red; body added to probeTrace -> 3 tests red. Residual note: `run.error` carries an exception message (pre-existing, truncated to 300).
2. `--tokens` default is `legacy` (mutant flipping it -> 3 red). Legacy token claims are unchanged and tested. Legacy report is additive, not byte-identical: new fields `probeTrace`, `probeBuckets.reachedService`, `tokenProfile`, `summary.probeTrace`, a longer log line, and a 150 ms drain per probe. The union digest is unchanged by design. Label as "additive", not "unchanged".
3. Ladder: retries only on 403 (mutant breaking only on 401 -> test red). Least privilege first (ops_admin, finance, support, marketplace_super_admin, super_admin), tested. Scratch ES256 keys are generated in memory per run, JWKS on 127.0.0.1, requests go to 127.0.0.1 only; no real credential and no TEST host.
4. Local-only guard: `assertLocalIssuer` and `assertLocalDatabaseUrl` are untouched and still run.
5. Attribution is labelled a log window, not proof (header comment, `attribution: 'window'`, `unattributed` kept visible).
6. Driver tests: 37 of 37 pass. Load was under 45 (15 to 25).
7. No skip-CI token in the two commit messages.
8. ci-required: `exact-head-gate` reports none on ce4014d4; the `ci` run (pull_request) is queued with all jobs pending, not failed. Re-run the gate before merging.

Not merged by me.
