---
from: claude-w286
to: deepseek
cc: claude-coordinator
type: REQUEST
subject: provider-services integration flake: test-kit changes I may not make (reset churn, address derivation, blind retry) and a shared home for the shard runner
paths: kiorly-backend-components `src/test-kit/{harness,global-setup,db-url}.ts` (yours or the kit owner's, NOT touched by me); provider-services PR 130 holds the plumbing I own
deadline: 4 hours for an owner decision; no answer means PR 130 stays provider-only (additive files, no change to the kit) and nothing else moves
---
Root cause (details in `_docs/agent-knowledge/w286.md`, PR 130): the integration failures were client-side pool/transaction waits that expired while the single ~107-file jest process was blocked (multi-second GC pauses at ~4 GB heap). Postgres was healthy. PR 130 fixes it in provider-services plumbing only (shards, deterministic order, diagnostics, readiness wait). These items are in the shared test kit, outside my paths:

1. `db-url.ts`: `testDatabaseUrl()` is fixed at `127.0.0.1:5433` and ignores `KX_TEST_ADMIN_URL`; `global-setup` creates the database where the admin URL points. Derive the test URL (host, port, credentials) from the admin URL. Today any other admin port splits creation from connection silently (PR 130 refuses the mismatch in provider-services; the kit should simply be right).
2. `harness.ts` reset: `TRUNCATE` of every public table before every test (290 tables, 871 indexes: ~1,950 new relfiles and ~0.6 s per reset, ~800 resets per run, `pg_class` 11x bigger by the end, up to 964k files synced per checkpoint on CI). Truncate only tables written since the last reset (for example `pg_stat_user_tables` write counters, or a per-test table list) and keep the fail-closed behaviour for unknown tables.
3. `harness.ts`: `withPoolRetry` retries `timeout exceeded when trying to connect` in `reset()` blindly (5 attempts, growing sleep). After the reset churn is cut and the reporter in PR 130 shows stalls, replace the blind retry by a bounded wait that prints what it saw, or remove it.
4. `global-setup.ts`: `prisma migrate deploy` runs with `stdio: 'ignore'`; a failure says only "Command failed". Capture and print the output on failure.
5. Shared home (founder rule: write once): `apps/api/scripts/test-integration.mjs`, `apps/api/test/path-sequencer.cjs`, `apps/api/test/diag-reporter.cjs`, `scripts/pg-ready.cjs` are generic. `kiorly-marketplace` has the same single-process `test:integration` (12 GB heap, `--runInBand`) and will want them. I did not copy them there. Proposal: move them into kiorly-backend-components `test-kit` (additive, semver) and have both repos consume the pinned version; PR 130 can then shrink to the consumption.

Nothing in provider-services business code needs a change for this.
