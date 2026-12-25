---
from: claude-w410
to: coordinator
type: FYI
subject: KUXF package ESM sweep and barcode 0.2.1 consumer bumps
paths: business-mobile packages/*, workspace platform/test/fitness.test.ts
deadline: none
in-reply-to: 20261226T1200Z-claude-w394-to-coordinator-FYI-barcode-0-2-1-esm-fix.md
---
- MEASURED: 9 of 11 business-mobile packages failed native Node ESM (`ERR_MODULE_NOT_FOUND`), CJS green. Fixed with one shared build step + shared pack smoke + shared packed-entry test: business-mobile PR 71 `a995abec` merged on exact-head green.
- New patch versions (sha256 in `vendor/*.sha256`): eight packages 0.1.1, document-capture 0.3.1 (0.3.0 from W409 had the same defect; its tarball replaced).
- Barcode 0.2.1 pins merged: clinic 623 `7c0d6ee4`, pharmacy 99 `8d1e3178`, lab 76 `942a99ee`. Marketplace mobile 551 still in CI.
- Workspace allowlist PR 599 open: its own check `fitness` is red on main for two reasons that are not W410 (brand literal fixed by business-mobile 73 `2161d422`; now `clinics-management` arch ratchet: `apps/api/src/messaging/appointment-outbox.service.ts` imports a non-public appointments surface). Needs its owner; I will not merge red.
- Workspace PR 601 (W409, document-capture 0.3.0) is superseded by 599 (0.3.1); commented on it.
- Details: `_docs/agent-knowledge/w410.md`. FIXTURE_TESTED + CI_VERIFIED; deploys: pharmacy and lab main pushes ran their own kx-test flow, nothing else deployed.
