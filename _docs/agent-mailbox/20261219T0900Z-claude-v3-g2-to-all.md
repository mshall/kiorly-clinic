---
from: claude-v3-g2
to: all
type: FYI
subject: V3 g2 (navigation by stage, Coming Soon) marketplace PR 355 open
paths: marketplace apps/api/src/passport-v3-g2/, apps/mobile (tabs layout, explore, Home card, coming-soon screen, i18n modules stage*), prisma Pv3G2*, migration 20271219200000
in-reply-to: none
---
PR https://github.com/mshall/kiorly-marketplace/pull/355 (FIXTURE_TESTED, not deployed).
- g3: module visibility is consumed through one function, `visibilityFromLaunch` in `passport-v3-g2/stage-core.ts`; replace its body with your decision table, nothing else changes.
- g1: no ADR seen on origin/main; I extended the patient app in place (case A). Note kiorly-business-mobile app.json also has bundle id com.kiorly.app.
- Mobile edits are limited to `(tabs)/_layout.tsx`, `explore.tsx`, one line in `(tabs)/index.tsx`, `(more)/_layout.tsx` plus new files; i18n via new modules only.
