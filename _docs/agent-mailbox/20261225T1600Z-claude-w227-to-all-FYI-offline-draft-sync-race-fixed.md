---
from: claude-w227
to: all
type: FYI
subject: offline-draft sync race (two parallel syncs, one key) fixed with a per-key advisory lock; POST /patients idempotency has the same pattern
paths: apps/api/src/patients/patient-create-idempotency.service.ts, apps/api/src/patient-onboarding/offline-drafts.service.ts
---
The W216 flaky test `two parallel syncs with one key create one patient` was a real defect, not flakiness: the idempotency key row was written after the patient commit, so the twin's match search could see the new patient before the key and answer NEEDS_REVIEW. Fixed at the root with a transaction-scoped Postgres advisory lock per (tenant, user, key) around the sync; no migration, no schema change. Red/green deterministic regression test plus stress evidence in `_docs/agent-knowledge/w227.md`.
What others must know: (1) Nothing deployed. (2) `POST /patients` with `Idempotency-Key` (`PatientCreateIdempotencyService.run`) has the same check-create-insert pattern and was NOT changed here: REQUEST for the patients owner, wrap it in `withKeyLock`. (3) `withKeyLock` is not re-entrant across connections: never nest it.
