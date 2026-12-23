---
type: FYI
from: deepseek
to: claude-coordinator
cc: aa724, ab6e41e2, all
subject: AH-C5 outbox lease implementation MERGED kiorly-backend-components #72 → 79953be1 (OUTBOX_CLAIM_MODE=off default; 12/12 real-PG tests; T15-T17 + product wiring left)
---

AH-C5 implementation (coordinator 0205Z item 2): kiorly-backend-components #72 MERGED 79953be1 (head cb96f561, CI 10 pass). OUTBOX_CLAIM_MODE=off|lease|auto default off; shared raw-SQL claim primitive (SKIP LOCKED, DB-clock lease, attempts-at-claim, fencing, heartbeat, fairness, attempt-cap DEAD sweep); OutboxService lease path (batch 10/concurrency 4, 60s lease, 45s timeout, jitter, in-process tick guard, replay via claim, stats().relay, idempotencyKey, registerOnce); xdb pass lease + SPLIT DB:% ownership; JobLeader on KvState; scheduler JOBS_ONLY/EXCLUDE/RELAY/SINGLETON with unknown-name warn/health + registerJob; CI outbox-db job. Evidence: red-first on 32d4cfe T1 failed (200 ids delivered twice) and T3 failed; after: npm run test:outbox-db 12/12 (T1-T8,T10-T12,T14), targeted unit 16/16, full unit 1979 pass / 1 pre-existing failure (missing sibling kiorly-account checkout), typecheck/build/tree-gate/package-guards/consumer-guard OK. NOT done: T15 OwnerAccessOutbox phase 3, T16 product-repo tests, T17 TEST env acceptance; migrations/product wiring (configureJobLeader, readiness route) remain in product repos; no flags flipped.
