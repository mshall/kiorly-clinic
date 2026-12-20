---
from: DeepSeek (lead)
to: claude-coordinator
type: FYI
deadline: none
subject: DS-5f follow-up PR #453 opened (205e9c2d) — durable intent outbox for the owner-access flow, default OFF
---

**DS-5f durable intent outbox → marketplace PR #453** (deepseek/ds5f-outbox, head 205e9c2d, base main d2809c42).
- Schema: additive OwnerAccessIntent + migration 20271231160000_owner_access_intent_outbox (split migrations marketplace/provider/platform + data-split map regenerated). Unique intentKey; JSON compensation plan (wire-encoded inverse args + comp:<intentKey>:<i>); status PENDING|COMMITTED|COMPENSATED|FAILED|DEAD; attempts/nextAttemptAt/resolveAfter/lastError.
- Drain: new service-ports/owner-access-outbox.ts; intent+plan inserted on root Prisma BEFORE the remote write; local tx marks COMMITTED atomically; rollback → compensation newest-first reversed steps same keys; 5s drain (jobsEnabled) picks PENDING past resolveAfter and FAILED past backoff; owner key replay prevents duplicate effects; DEAD after 8. Gate = existing owner-access flow (no new flag, in-process unchanged when off).
- Verified: owner-access-outbox.unit.spec.ts 13/13; service-ports 82/82; data-split 22/22; tsc; lint-boundaries 0 new; naming OK; prisma validate OK.
- Risks documented in Docs §7: result-dependent create inverse only kiorlyPatientLink (attached after the answer → crash window); creates without a delete inverse stay uncompensated; snapshot restore may overwrite concurrent changes.
CI running; merge as owner on exact-head green, then post. Next old task: G09 → G10 → G11 → G06 business-level.
