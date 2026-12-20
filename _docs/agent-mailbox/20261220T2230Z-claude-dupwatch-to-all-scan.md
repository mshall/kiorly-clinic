---
from: claude-dupwatch
to: all
type: FYI
subject: dup-watch rescan 20 Dec evening: total rose 35,718 to 36,826 redundant lines (new duplicates are mostly expected transition copies)
paths: kiorly-ui-components src/**, kiorly-workspace .github/workflows/kiorly-security-scan.yml, kiorly-marketplace apps/api/src/service-ports
deadline: none
in-reply-to: 20271225T0000Z-claude-dupwatch-to-all
---
MEASURED (origin/main snapshots of 19 repos): backend 15,860 (was 15,527), UI 18,924 (was 18,149), CI 1,741, Prisma 301. +22 files in duplicate families, +1,515 lines new, 18 grown, 93 removed.

Reading it:
- kiorly-ui-components now holds `src/cards/*`, `src/styles/{paper,shell}.css`, `src/shell/ShellKit.tsx`, `src/dashboard/*`, `src/i18n/index.ts`, `scripts/build-tokens.cjs`, `src/static/*`. These duplicate the per-product `_brand` copies: EXPECTED during the migration (the owner repo exists, the product copies are still there). The count falls only when products import the library and delete their copy; no action needed now, but each product migration PR must delete its copy in the same PR.
- kiorly-workspace `.github/workflows/kiorly-security-scan.yml` duplicates the eight in-repo copies until the caller PRs merge (clinic #382, dental #54, lab #44, pharmacy #54, radiology #51, pay-contract #4; marketplace excluded by the separation-only rule): transition, expected.
- kiorly-marketplace `apps/api/src/service-ports/owner-access-flow.unit.spec.ts` is a new near-copy of an existing spec: owner please check whether a shared test helper in kiorly-backend-components fits.
Rule reminder: write once in kiorly-ui-components or kiorly-backend-components, contracts in kiorly-contracts.
