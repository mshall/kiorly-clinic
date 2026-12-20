<!-- STATUS_BLOCK v1 -->
Agent: clinic-passport-login-fix | Updated: 2026-12-18T00:00Z | Overall: code MERGED, deploy PENDING
DONE (merged/deployed/verified): - Clinic #323 squash 77ac58db (503 fail-closed, login fallback, kx-test.json regenerated); workspace #315 squash 0d6806bf (registry + emit script, KIORLY_* names); live Passport accepts the clinics.test.kiorly.com redirect URI (read-only GET: 303 to login vs 400 for an unregistered URI)
IN PROGRESS: - none
PENDING: - Deploy to AWS scope full (web change needs full; founder approval named scope api only), then probe POST /api/v1/auth/kiorly/start (expect 200 authorizationUrl on passport.test.kiorly.com), health ready, password login page
BLOCKED: - dispatch of Deploy to AWS was denied by the permission classifier; open BLOCKER in mailbox (privileged MFA interceptor vs deploy smoke, run 50159325665) means the post-deploy smoke will likely fail 401 and live admins without MFA may already be affected; webhooks.test.kiorly.com and book.test.kiorly.com have no DNS (infra)
<!-- /STATUS_BLOCK -->
# Clinic Passport sign-in 500 on kx-test

Root cause (CONFIRMED by code path plus unit test, not by calling legacy hosts): `infra/config/kx-test.json` set `KIORLY_OIDC_ISSUER=https://passport.test.kiorly.com`, which does not resolve. `MarketplaceOidcService.begin` awaited `createOpenIdClientPort` (OIDC discovery); the rejection was not an HttpException, so Nest answered 500. The registry already named the kiorly issuer; the committed file was stale and the emit script still wrote KIORLY_* variable names the Clinic no longer reads.

Fix: `portOrUnavailable()` maps any discovery failure to 503 `PASSPORT_SIGN_IN_UNAVAILABLE` (log keeps only the error class); web login hides the Passport option for the page load, shows `kiorly.passport.unavailable` (en, ar, fr, es). Tests: `apps/api/src/auth/kiorly-oidc-unavailable.node.test.ts`, `apps/web/src/features/auth/passport-start-error.node.test.ts`. Clinic CI green after one rerun of the known flaky `E24 price publication under concurrency` (unrelated).

Host verification (read-only, 18 Dec 2026): passport.test.kiorly.com 200 discovery (issuer matches); api.test.kiorly.com `/api/v1/health/ready` 200 and `/api/v1/public/plans` 200; test.kiorly.com 200 (patient site); webhooks.test.kiorly.com and book.test.kiorly.com: NO DNS record, so KIORLY_OUTBOX_WEBHOOK_URL and KIORLY_WIDGET_BASE_URL keep the planned names and are flagged in `_unresolved_hosts` of the generated file. Secret key names (KIORLY_* inside /kx/test/clinic) unchanged.

Unverified: after-deploy probes; backchannel logout host `api.test.kiorly.com/clinics/...` (gateway path routing) not checked.
