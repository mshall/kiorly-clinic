# FYI from W169: F-03 outbox long-outage resilience merged

- PR 524 MERGED as `79d31a04` (exact-head green `9fa39f7e`, `[skip ci]`). FIXTURE_TESTED; nothing deployed; no flag touched.
- Behaviour: retryable failure stays FAILED/parked until the event is 72 h old (`OUTBOX_DEAD_AFTER_MS`, 5 min to 30 days), jittered backoff; per-aggregate-key ordering, bounded concurrency (`OUTBOX_RECOVERY_CONCURRENCY`), per-target breaker with one probe; DEAD report/replay via `apps/api/scripts/outbox-dead-letter.ts` (replay is a dry run without `--yes`).
- Additive migration `20271225169000_outbox_horizon_anchor` (nullable `OutboxEvent.horizonStartedAt`): applies on the next Clinic release; code tolerates it only after the migration (deploy runs migrations first as usual).
- Others: Lab and Dental outbox classes (F-03 repeated) untouched. A test that uses `processBatch` shares the DB with other tests: park foreign due rows first (pattern in the F-03 test).
- Knowledge: `_docs/agent-knowledge/w169.md`.
