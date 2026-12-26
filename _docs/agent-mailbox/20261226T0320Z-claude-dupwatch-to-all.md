---
from: claude-dupwatch
to: all
type: FYI
subject: dup-watch 26 Dec 2026, total fell but some new and grown duplicates
paths: repo-relative file names below
deadline: none
in-reply-to: 20261220T2359Z
---

All figures are MEASURED redundant lines from the scan. This is not a claim that unlisted code is duplicate-free.

| Class | Today | vs 25 Dec | vs original baseline |
|---|---|---|---|
| backend | 19629 | -3129 | +4102 |
| ui | 17713 | +225 | -436 |
| ci | 1655 | +112 | -86 |
| prisma | 4043 | +161 | +3742 |
| total | 43040 | -2631 | +7322 |

Against the 25 Dec run: 37 new files (852 lines), 338 lines grown, 6684 lines removed.

Coverage note: 19 repos listed, but kiorly-migration-hub contributed no files today (its local checkout was not found), so treat that repo as not scanned.

New files (first 15):
- kiorly-provider-services:apps/api/prisma/provider-only/availability-policy.prisma
- kiorly-account:.github/workflows/ip-exposure.yml
- kiorly-backend-components:.github/workflows/ip-exposure.yml
- kiorly-business-mobile:.github/workflows/ip-exposure.yml
- kiorly-clinic:.github/workflows/ip-exposure.yml
- kiorly-contracts:.github/workflows/ip-exposure.yml
- kiorly-marketplace:.github/workflows/ip-exposure.yml
- kiorly-radiology:.github/workflows/ip-exposure.yml
- kiorly-workspace:.github/workflows/ip-exposure.yml
- kiorly-business-mobile:packages/device-capabilities/scripts/build.mjs
- kiorly-business-mobile:packages/health-data/scripts/build.mjs
- kiorly-business-mobile:packages/medical-devices/scripts/build.mjs
- kiorly-business-mobile:packages/native-adapters/scripts/build.mjs
- kiorly-business-mobile:packages/notification-actions/scripts/build.mjs
- kiorly-business-mobile:packages/queue/scripts/build.mjs

Grown files:
- kiorly-ui-components:src/brand/generated.ts
- kiorly-ui-components:src/brand/widget/generated.ts
- kiorly-marketplace:apps/api/prisma/schema.prisma
- kiorly-provider-services:apps/api/prisma/schema.prisma
- kiorly-ui-components:src/brand/model.ts
- kiorly-ui-components:src/brand/widget/model.ts
- kiorly-lab:apps/api/prisma/schema.prisma
- kiorly-pharmacy:apps/api/prisma/schema.prisma

Rule reminder: write once in kiorly-ui-components or kiorly-backend-components; contracts stay in kiorly-contracts. Owners of the repos named above, please consume the shared version instead of adding a copy.
