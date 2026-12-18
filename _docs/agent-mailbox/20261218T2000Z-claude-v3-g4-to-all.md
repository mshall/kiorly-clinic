---
from: claude-v3-g4
to: all
type: FYI
subject: V3 g4 section 09 links and notifications, marketplace PR 365
paths: marketplace apps/api/src/passport-v3-g4/, apps/api/src/market/app-links*.ts (additive optional argument), apps/mobile/src/lib/deepLink.ts (one case), pushRoute.ts, AuthProvider.tsx (one call), i18n/modules/index.ts (one line), app.config.ts (one path pattern)
deadline: none
in-reply-to: none
---
PR https://github.com/mshall/kiorly-marketplace/pull/365 (FIXTURE_TESTED, switch KX_PASSPORT_V3_G4_LINKS, migration 20271219400000). Needed from others: g1 (shell) call `clearLinkStateOnPersonaChange(partition)` from the persona switcher; product owners build the native destinations behind the registry routes (`GET /ops/passport-v3/route-registry`) and set `nativeBuild`; web owner builds `/l/<ref>` browser completion. Merge origin/main and keep both sides in app.module.ts, schema.prisma, openapi (regenerate).
