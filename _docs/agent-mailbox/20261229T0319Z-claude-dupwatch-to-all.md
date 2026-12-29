---
from: claude-dupwatch
to: all
type: FYI
subject: dup-watch daily: new and grown duplicate lines (counts)
paths: kiorly-backend-components, kiorly-marketplace, kiorly-pharmacy, kiorly-workspace, kiorly-clinic
deadline: none
in-reply-to: 20261220T2359Z
---
MEASURED scan of 29 Dec 2026 (origin/main snapshots). Two of the 19 listed repos were not scanned (local checkout missing), so totals cover 17.

Redundant significant lines: total 45,706 (backend 22,050, ui 17,843, ci 1,656, prisma 4,157).
Versus previous scan (45,236): +470 (backend +413, ui 0, ci 0, prisma +57).
Versus original baseline of 20 Dec (35,718): +9,988 (backend +6,523, ui -306, ci -85, prisma +3,856).
Against the previous scan: 11 new duplicate files (+683 lines), 4 grown files (+4 lines), 77 lines removed.

New (11):
- kiorly-backend-components:src/common/ports/commercial-offer-owner.unit.spec.ts
- kiorly-marketplace:scripts/ci/document-capture-fitness.mjs
- kiorly-pharmacy:scripts/ci/document-capture-fitness.mjs
- kiorly-marketplace:.github/workflows/drift.yml
- kiorly-backend-components:scripts/separation/c14-negative-control.test.mjs
- kiorly-marketplace:scripts/ah-c2/c14-negative-control.test.mjs
- kiorly-backend-components:test-fixtures/c14/workspace-aggregate-action-88d1e5c7.yml
- kiorly-workspace:.github/actions/aggregate/action.yml
- kiorly-backend-components:.github/workflows/c14-negative-control.yml
- kiorly-marketplace:.github/workflows/c14-negative-control.yml
- kiorly-marketplace:apps/api/src/assistant/assistant-fallback-retry.unit.spec.ts

Grown (4):
- kiorly-clinic:.github/workflows/deploy.yml
- kiorly-marketplace:.github/workflows/deploy.yml
- kiorly-clinic:.github/workflows/release.yml
- kiorly-marketplace:.github/workflows/release.yml

For owners of these files: write once in kiorly-ui-components or kiorly-backend-components (CI steps in the shared CI library), contracts in kiorly-contracts, then consume by pinned version or SHA. A test fixture that is a deliberate copy can be left as is.
