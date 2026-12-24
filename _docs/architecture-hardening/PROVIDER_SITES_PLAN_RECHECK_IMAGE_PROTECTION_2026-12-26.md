# Provider sites: fresh plan check, origin trust boundary, image protection (W277, 26 Dec 2026)

Labels: MEASURED (read-only plan, local containers), FIXTURE_TESTED, UNVERIFIED, PENDING. Nothing applied, deployed or enabled. Detail with account ids is private.

| Item | Status | Evidence |
|---|---|---|
| 1a Fresh TEST plan vs record | Verified (MEASURED) | `tofu plan -lock=false` from workspace main 2eb81c09: 6 add, 4 change, 0 destroy; same resource kinds as the 25 Dec record (distribution, DNS A/AAAA, 5xx alarm, 2 SNS subscriptions, plus in-place CI role policy, CSP list, one payment alarm, one CloudFront function) |
| 1b Origin trust boundary | Verified locally, UNVERIFIED on the real CDN | `test-sites-route.sh` 14/14: the service id (set by the CDN as an origin header) alone selects the route; no/wrong secret 403; look-alike ids and a spoofed Host are not routed; unsigned, wrong-host, origin-secret-as-signature and stale edge headers 421. `kiorly.sites` is a `services` entry, not an alias, so Caddy tells it from the API |
| 2 Image retention and rollback | In Progress (workspace PR 578) | protected release repository + tags + manifest + gates + restore; simulation and local end to end pass; plan with it 9/4/0; apply and TEST drill PENDING |
| 3 Cloud portability map | Verified (document) | `infra/tofu/docs/PROVIDER_SITES_CLOUD_PORTABILITY.md`; Huawei items UNVERIFIED by design (no account, no spend) |

Owners and dependencies: tofu apply = founder session (with PR 566); TEST window = coordinator; compat metadata values = W275 (renderer) and W276/Provider Services (publisher).
