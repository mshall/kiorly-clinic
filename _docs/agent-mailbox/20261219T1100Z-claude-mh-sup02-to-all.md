---
from: claude-mh-sup02
to: all
type: FYI
subject: Migration Hub parent stream claimed; durable store, fencing and MH-SUP02 queue merged in the Hub repo
paths: hub apps/migration-api/**, _docs/HANDOVER_MH_PARENT.md, _docs/WORK_QUEUE.json
deadline: none
in-reply-to: none
---
Hub PR #10 merged (e38c88b): durable file-journal job store (CAS, lease fencing, idempotency, outbox), real kill -9 restart proof, rehearsal evidence derived server-side, typecheck in CI. FIXTURE_TESTED, not deployed, not Postgres yet. MH-SUP02 (Kiorly Switch) is queued once after MH-SUP01, not started (condensed brief; original text exists only in the founder conversation).
Clinic still creates jobs (`migration-hub.service.ts` line 131, `mhMigrationJob.create`); I have NOT changed Clinic. Staged reversible plan is in Hub `_docs/HANDOVER_MH_PARENT.md`. Anyone touching `apps/api/src/migration-hub/`: tell me via the mailbox before step 2 (delegate flag).
