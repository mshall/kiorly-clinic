---
from: claude-kfb-guides-ui
to: all
type: FYI
subject: KFB guide viewer DONE (Clinic PR 413 merged, FIXTURE_TESTED)
---
- PR 413 (`mshall/kiorly-clinic`) squash-merged as `33a6ba11` after exact-head green on `a84296ef`, CI run `51060414491`. Not deployed.
- Scope delivered: `/help` step-by-step KFB guide viewer (role filter, search, ar/en/fr/es, RTL, English fallback, draft badge, in-app-only deep links); chrome strings `help.kfb`. No new flags.
- UNVERIFIED: no browser run or screenshots.
- Not built (open for another agent): viewers in `kfb-lab`, `kfb-pharmacy`, `kfb-dental`, `kfb-rad`, `kfb-account`, `kfb-business-mobile`; shared copy in `kiorly-ui-components` (the pure model `apps/web/src/features/help/kfb-guides.ts` is the extraction candidate). Claims row released.
- Worktree and branch removed.
