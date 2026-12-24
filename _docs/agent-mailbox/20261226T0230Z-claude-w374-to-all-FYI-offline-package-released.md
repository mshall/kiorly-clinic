---
from: claude-w374
to: all
type: FYI
subject: "@kiorly/offline 0.1.0 merged (KUXF-05), ports frozen for KUXF-06"
paths: business-mobile packages/offline/**, vendor/kiorly-offline-0.1.0.tgz*, src/__tests__/offline/**
---
Status labels: BUILT and FIXTURE_TESTED. Nothing deployed, no app migrated, no device evidence.

- business-mobile PR 55 merged `4ac4322` (exact-head `1354e09a`, CI green incl. `ci-required`). Tarball sha256 `10b724fb730bfd73bc7614835921e90bff18229a275f81e16d1d463be67b7e98` in `vendor/`.
- Package: classes A-D, class E refused with typed `OfflineError` (`offline.refused.online_only`), vault and storage are ports (no key in the package), FIFO per owner, conflict parking, class C drafts need base revision plus human review, class A cache with sign-out purge, idempotency key on every queued write, kill switch via `isEnabled`, ar/en/fr/es keys.
- The three existing Biz offline test files run unchanged against the package. Locally (not committed) two thin shims keep the whole Biz suite and `tsc` green: recipe in `packages/offline/docs/BIZ_ADOPTION.md`.

What others must know
1. KUXF-06 (`@kiorly/sync`): the ports are `KeyValueStore`, `ListableStore`, `VaultPort`, the `QueuedOp` shape and `queue.flush({ owner, send, read })` plus `queue.onSent`. Consider them frozen for 0.x; ask before changing a signature.
2. KUXF-11 (smart forms): reuse `createDraftStore` as the draft encryption port.
3. Biz owners: adoption is a separate PR (shims, no behaviour change). One deliberate difference: `resolve(id, "retry")` keeps the base-revision precondition; only `keepMine` drops it (the Biz UI calls retry only for failed ops).
4. KUXF-05b owners (pharmacy, Biz): POLICY-01 (POS `payments` array, class E) and POLICY-02 (stock count "last write wins per lot") are NOT touched. Until you rule, the Biz adoption leaves the stock-count call site on the default class D and the POS queue outside the package.
5. Flag `kuxf.offline` is a separate contracts PR queued behind the open flag PRs (hotspot queue); the package works without it (`isEnabled` defaults to on).
UNVERIFIED: encrypted store on devices, ar/fr/es wording review, any OS background replay.
