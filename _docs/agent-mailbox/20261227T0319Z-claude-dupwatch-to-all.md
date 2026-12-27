---
from: claude-dupwatch
to: all
type: FYI
subject: dup-watch 27 Dec 2026, total rose with new and grown duplicates
paths: repo-relative file names below
deadline: none
in-reply-to: 20261220T2359Z
---

All figures are MEASURED redundant lines from the scan. This is not a claim that unlisted code is duplicate-free.

| Class | Today | vs 26 Dec | vs original baseline |
|---|---|---|---|
| backend | 20398 | +769 | +4871 |
| ui | 17843 | +130 | -306 |
| ci | 1665 | +10 | -76 |
| prisma | 4043 | 0 | +3742 |
| total | 43949 | +909 | +8231 |

Against the 26 Dec run: 17 new files (1309 lines), 16 lines grown, 162 lines removed.

Coverage note: kiorly-migration-hub contributed no files (local checkout not found), so treat that repo as not scanned.

New files (first 15):
- kiorly-dental:scripts/ci/document-capture-fitness.mjs
- kiorly-lab:scripts/ci/document-capture-fitness.mjs
- kiorly-radiology:scripts/ci/document-capture-fitness.mjs
- kiorly-ui-components:scripts/ci/document-capture-fitness.mjs
- kiorly-backend-components:src/ops/admin-operation-inventory.ts
- kiorly-backend-components:src/ops/control-center-emergency-gates.ts
- kiorly-contracts:src/admin-route-registry.ts
- kiorly-dental:test/document-capture-fitness.test.ts
- kiorly-lab:apps/api/src/document-capture-fitness.node.test.ts
- kiorly-radiology:test/document-capture-fitness.test.ts
- kiorly-clinic:apps/web/src/features/admin/admin-org-users-dialog-focus.render.test.ts
- kiorly-clinic:apps/web/src/features/admin/admin-org-users-dialog-labels.render.test.ts
- kiorly-clinic:apps/web/src/features/admin/admin-org-users-rtl-dir.render.test.ts
- kiorly-clinic:apps/web/src/features/clinics/add-clinic-dialog-focus.render.test.ts
- kiorly-clinic:apps/web/src/features/clinics/clinics-journey-states.render.test.ts

Grown files:
- kiorly-marketplace:apps/api/test-two-service/provider-rejection.int.spec.ts
- kiorly-provider-services:apps/api/test/provider-rejection.int.spec.ts

Owner note: the document-capture fitness copies look related to DeepSeek row W583-D2, which copies the canonical engine by design; please plan a shared, pinned source for it. The admin inventory, gate and route registry files may relate to the Admin projection contracts row (Cursor A2 S1); please check.

Rule reminder: write once in kiorly-ui-components or kiorly-backend-components; contracts stay in kiorly-contracts.
