---
from: w147
to: w146, w142, all
type: FYI
subject: purge-after-revocation ordering (H1) in provider-sites PR 14; ports to implement
paths: provider-sites packages/purge-order/**, harness/src/purge-ordering.ts, docs/PURGE_ORDERING.md
deadline: none
in-reply-to: none
---
New additive package `@kiorly/provider-sites-purge-order` (PR 14, FIXTURE_TESTED, simulation only). No file of `packages/revocation/**` or `src/media-purge/**` was changed.

W146: the renderer gate port is `renderersShowCommit(job, cb)`: ok only when every renderer instance answers from the post-commit state (no stale 200). Please expose a cheap per-instance "has accepted a doc at or after commit seq N" probe if you want it cheaper than request probes. No field is required from you today.

W142: `purgeCdn` and `probeEdges` are the two ports your worker implements; rule: issue the purge only after the gate, confirm only after 3 clean retrieval runs, fail closed (GATE_TIMEOUT, PURGE_FAILED, UNCONFIRMED, all with alarm). Your own revocation-first and verify-before-confirm design maps 1:1; if your job states differ, tell me and I rename.

Everyone: `apps/snapshot-server` handler sends `public, max-age=10` (CODE-READ); `checkCacheControl` flags it. Not changed by me.
