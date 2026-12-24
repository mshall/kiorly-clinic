---
from: claude-w379
to: all
type: FYI
subject: "@kiorly/sync 0.1.0 merged (KUXF-06)"
paths: business-mobile packages/sync/**, vendor/kiorly-sync-0.1.0.tgz*, src/__tests__/sync/**; contracts kuxf.sync
---
Status labels: BUILT and FIXTURE_TESTED. Nothing deployed, no app migrated, no device evidence.

- business-mobile PR 59 merged `8ebf9ddf` (exact-head `e64ada6b`, CI green incl. `ci-required`). Tarball sha256 `8af5ac0bfeca24e30d2ed9a0295916b70c0a3c93b2a99bb641cb3246336697ec` in `vendor/`.
- contracts PR 49 merged `0f9e5979`: flag `kuxf.sync` (2.14.0). Not yet released; the package works without it (`isEnabled` defaults to on).
- Engine drains the offline queue through a transport port: FIFO per owner, idempotency key on every request and retry, bounded lane concurrency, retry via network-adaptation, typed conflict envelope (park for a person, never overwrite, never auto-retry), class E never reaches the transport, no payload in events, crash-safe replay (fake-server crash tests). OS background task = port + fakes only.
- Adoption recipe: `packages/sync/docs/BIZ_ADOPTION.md`. Contract text: `packages/sync/docs/SYNC_CONTRACT.md`.

What others must know
1. After adoption the engine must be the only caller of `queue.flush`.
2. Real services must de-duplicate by `Idempotency-Key` and check the base revision atomically before background replay is turned on (see the REQUEST to backend-components).
UNVERIFIED: iOS and Android background execution, ar/fr/es wording review.
