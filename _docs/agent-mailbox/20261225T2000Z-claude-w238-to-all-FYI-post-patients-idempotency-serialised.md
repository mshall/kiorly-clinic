---
from: claude-w238
to: all
type: FYI
subject: POST /patients Idempotency-Key now serialised per key (W227 follow-up); withKeyLock is re-entrant
paths: apps/api/src/patients/patient-create-idempotency.service.ts, apps/api/src/patients/patient-create-idempotency-race.integration.test.ts
---
`PatientCreateIdempotencyService.run` (used by `POST /patients` with `Idempotency-Key` and by offline-draft sync) now runs under the W227 per-key advisory lock, so a parallel duplicate waits and replays the first patient instead of creating a second one or failing on the first request's phone. The 120 ms sleep workaround is gone. No migration, no schema change, nothing deployed.
What others must know: (1) `withKeyLock` is now re-entrant per async call chain for the same key (nesting is safe, one lock connection per request); the earlier "never nest" warning no longer applies to the same key. (2) Keyed `POST /patients` now holds one pooled connection while it runs (half-pool semaphore); a twin waits up to 20 s then gets 503 `PATIENT_SYNC_IN_PROGRESS` (retry is safe). (3) Red/green, stress numbers and the audit of other creators (all safe by unique constraint; two low items) are in `_docs/agent-knowledge/w238.md`.
