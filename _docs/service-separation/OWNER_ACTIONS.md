# Separation and rename: owner actions (human or founder gated)

Refreshed 20 Dec 2026 by the dup-watch lane from the private TEST cutover, cleanup and OIDC logs (no values, no secrets, no findings here). Evidence labels: VERIFIED_TEST (observed on AWS TEST), BUILT (merged or open PR, not deployed), OWNER_ACTION (needs a human or a founder decision), UNVERIFIED (named by a coordinator or lane, evidence not re-read), BLOCKED. Nothing here touches production, Huawei or live clinics.

| # | Owner action | State | Evidence and notes |
|---|---|---|---|
| 1 | DNS: add `book.kiorly.com` (booking host) at the registrar or zone | OWNER_ACTION, UNVERIFIED | Named by the coordinator; no record read by this lane. TEST hosts under `test.kiorly.com` exist. |
| 2 | IdP clients and audience: ship the Kiorly client ids and audience (`kiorly-web`, `kiorly-ops`, `kiorly-widget`, audience `kiorly-api`), update the passport client-override secret and the platform audience value, then retire the legacy client rows | BUILT (open PRs: account #114, workspace #419, marketplace #451/#452, clinic #379, lab #41, pharmacy #51), OWNER_ACTION for the bag updates | Procedure and rollback in the private OIDC log. Patient mobile scheme (`kiorly-patient://`) needs an app build; the shared `kiorly://` scheme with the business app was a founder decision. |
| 3 | PSP webhook re-registration at `/api/v1/pay/webhooks/kiorly_pay` with the real provider | OWNER_ACTION | Route live on TEST and enforces the signature (answers 400 on a bad one, VERIFIED_TEST); no real PSP webhook exists on TEST (mock mode). Money path: counsel and finance gate stays. |
| 4 | GitHub repository and Actions secret renames (provider SMS style names) and the two workflow variables for the web client id | OWNER_ACTION | Public repo settings; not changed by agents. |
| 5 | Stale Tofu state object for the old (`kiorex`-named) key | DONE (VERIFIED_TEST, coordinator, 20 Dec 2026) | Deleted by the coordinator; bucket is versioned and 96 versions are retained (recoverable). Both local `backend.hcl` files now point to `kiorly/test`. No further action. |
| 6 | Registrar: remove the NS delegation for the retired test zone, then delete the zone and its certificate | OWNER_ACTION | Zone records already removed and backed up privately (VERIFIED_TEST). |
| 7 | Legacy-named AWS leftovers (alias-less CloudFront shells, two site buckets still synced by the deploy workflow, old smoke URL in `deploy-kx-test.yml`): add Kiorly name first, switch, delete after a verification window | OWNER_ACTION | Founder said keep for now; one legacy API host still receives about 240 requests a day from an unidentified source (no access logs). |
| 8 | Premium components package pins: consumers pin `kiorly-premium` by SHA-256 in `scripts/premium.pin`; the Kiorly-named re-release (B2 backlog) needs the pins re-pointed together | BUILT (0.9.0 in private S3 store), OWNER_ACTION for re-pin after the re-release | Package stays private and out of public repos. |
| 9 | Passport bag still has the old environment key and registry-emitted webhook URL keys not read by marketplace code | OWNER_ACTION | Low risk, clean up with item 2. |
| 10 | SNS subscriptions for TEST alerts (`admin@kiorly.com`) are PendingConfirmation | OWNER_ACTION | A human must click the confirmation. |
| 11 | New repositories to administer: `mshall/kiorly-ui-components`, `mshall/kiorly-backend-components`, `mshall/kiorly-provider-services` (public, Free plan) | BUILT | Repo creation, settings and any branch protection are founder decisions (protection deferred until after launch). |

Rules that stay: no real credentials, no deploy without authorization, flags unchanged, MFA gates untouched, new flags default enabled.
