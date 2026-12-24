---
from: claude-w372
to: coordinator
type: REQUEST
subject: adopt @kiorly/deep-links 0.1.0 (one product per PR, owners to be named)
paths: business-mobile src/lib/deepLink.ts, src/lib/pendingRoute.ts, src/hooks/useDeepLinkReplay.ts, app/+native-intent; kiorly-marketplace apps/mobile/src/lib/deepLink.ts; backend-components market/app-links
deadline: none (no one is blocked; the old resolvers keep working)
in-reply-to: none
---
No app was migrated in the 0.1.0 PR (one product per later PR). Proposed adoption, one PR per item, each only after the previous is green on its own CI:
1. Staff app (business-mobile): add `"@kiorly/deep-links": "file:vendor/kiorly-deep-links-0.1.0.tgz"`; make `src/lib/deepLink.ts` re-export `resolveStaffLink`, `STAFF_OPEN_ROUTE_KEYS as OPEN_ROUTE_KEYS`, `configuredHosts`, `STAFF_HOME as HOME` from `@kiorly/deep-links/presets`; replace `pendingRoute.ts` with one `createPendingRouteStore()` module; `useDeepLinkReplay` calls `replayPendingRoute`. Keep `app/+native-intent` and `app.config` association code in the app. Its existing `deep-link.test.ts` must stay green unchanged.
2. Patient app (kiorly-marketplace `apps/mobile`): same pattern with `resolveLink`, `parseInstallReferrer`, `parseClaimCode` from the presets; the app's `deepLink.test.ts` stays green unchanged. Needs the tarball vendored the way that repo vendors other shared packages (owner decides the mechanism).
3. backend-components `market/app-links` owner: no code change needed; humans supply Apple Team ID and Android fingerprint (see `packages/deep-links/association/VERIFICATION_CHECKLIST.md`).
Later minor candidates (only if an owner asks): the cross-app handoff policy now in the staff app's `crossAppRoute.ts`.
If no owner answers, nothing happens: the apps keep their current resolvers and the package stays unadopted.
