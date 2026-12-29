# Provider sites on TEST (gate G15): host preparation, nothing applied (W268, 25 Dec 2026)

> **Status update 29 Dec 2026 (Q-448, read-only validation; the 25 Dec record below is kept as written).** Live state now: the S10 workspace delta is **applied** — CloudFront `kiorly.sites` (`E4GM2GKS3SOMY`), `sites-origin.test.kiorly.com` A/AAAA, the 5xx alarm, the CI invalidation list and the report-only CSP (workspace state serial 83, last modified 25 Dec 22:53Z; Route 53 CREATE 2026-12-24T23:58Z by `kx-test-apply-w405-dt5`). The `platform-sites` image is released with the route off (`PLATFORM_SITES_TAG=3cb372dc-sites` in `release.env`; the tag has expired from `kx-test/platform`, protected copy in `kx-test/release`). The Clinic `provider-sites` stack is **partially applied**: wildcard certificate `5a5444c7…`, SNS topic and three expiry alarms (state serial 1, 18 Dec); the remaining plan is **11 add, 0 change, 0 destroy** (not 16 add). Not applied: tenant distribution, connection group, KVS/function, wildcard DNS, `/kx/test/sites` secret, `KX_SITES_ROUTE=on`, `PROVIDER_SITES_ENABLED`. The runbook's state bucket and encryption were corrected (F1). The certificate alarms currently have no SNS subscriber (F3). Journey behaviours are created by the plan but the current origin chain has no journey route (F4). Evidence: [`../provider-domains/Q448_PROVIDER_SITE_INFRA_VALIDATION_2026-12-29.md`](../provider-domains/Q448_PROVIDER_SITE_INFRA_VALIDATION_2026-12-29.md).

Labels: BUILT, FIXTURE_TESTED (private containers), MEASURED (read-only `tofu plan`), CODE-READ, UNVERIFIED (anything hosted). Nothing is deployed, applied, enabled or merged into a flag. `PROVIDER_SITES_ENABLED` is off. No provider-site host exists on TEST.

## 1. What was prepared (all additive, one concern per PR)
| Piece | Where | State |
|---|---|---|
| Guard target `kx-test:provider-sites` (repo and resources pinned, negative tests) | Clinic PR 560 | see section 6 |
| Fixture directory store (`SNAPSHOT_FIXTURE_DIR`, off unless set, refused when `KX_ENV` is `prod` or `pilot`) and `npm run e2e:local` (real image, private port) | provider-sites PR 22 | see section 6 |
| Manual `Deploy to kx-test` workflow: default builds the image and runs the end to end on that exact image (no AWS); `push` adds the ECR push; `release` (needs `push`) calls the shared release workflow; guard first | provider-sites PR (section 6) | see section 6 |
| Compose service `platform-sites` (profile `sites`), Caddy `@sites` route behind `KX_SITES_ROUTE` (off), tag in `deploy.sh` (TEST only), profile in `kx-deploy.sh`, optional `sites.env`, registry service `kiorly.sites`, tfvars `services` entry, route test | workspace PR 575, `tofu plan` attached | see section 6 |

## 2. Corrections to the 24 Dec origin design (`provider-domains/RENDERER_ORIGIN_DESIGN.md`)
That design targeted the Provider Services renderer (`platform-sites:4310`). The authoritative renderer is the snapshot data plane (W248), so:
- Service: `platform-sites`, port 4320, image `kiorly-provider-sites/apps/snapshot-server`. No call to Provider Services at request time, no database, no journey proxy.
- Registry/tofu: the origin host must be a `services` entry (type `api`), not an `api_host_aliases` entry. An alias reuses its backend's `X-Kx-Service` header, so Caddy could not tell the sites origin from the API. (`tofu plan` confirmed a clean 4-resource add.)
- Secret: the ingress secret reaches the container through an optional `sites.env` rendered from a founder-created secret `sites`; the host role already reads every secret under its prefix (no IAM change). No tofu change for the secret itself.
- Unchanged: Option A (an extra API-edge distribution in front of the host, no TLS on the host, no security-group change), the `X-Forwarded-For` handling (the visitor is the entry before the last one), and `TRUSTED_PROXY_HOPS` reasoning.

## 3. Local end to end (FIXTURE_TESTED, private containers, synthetic data)
`npm run e2e:local` in provider-sites: 14/14. Real `sealSnapshot` publish, edge-signed requests, real image run read-only without capabilities on a random loopback port, container and store deleted afterwards.
| Area | Proven |
|---|---|
| Trust | unsigned, wrongly signed and stale requests: empty 421; a visitor `Host` or `X-Forwarded-Host` never selects the site |
| Render | English (ltr) and Arabic (rtl) sites from the snapshot locale; canonical link; CSP `default-src 'none'`, `style-src 'self'`; revalidate-always cache policy |
| Theme | catalogue ids reach `data-kx-*`; one shared hashed sheet with the rule blocks, immutable cache, no tenant text in CSS, sheet only answered to a trusted edge |
| Structured data | every JSON-LD fact visible (name, telephone, address parts, localised country, hours rows and times); emitted keys are exactly the displayed set; a site without business details emits none |
| Serve decision | strong ETag; 304 only after host, snapshot and revocation checks (a held validator never beats a suspension) |
| Denials | unknown host, SUSPENDED entry, tampered object, unknown path: empty 404, `no-store` |
| Revocation | consent withdrawal removes the image on the next request; a site suspension denies the next request; other sites unaffected |
Mutation check: hiding the visible phone number made both parity checks fail while the image-build tests still passed. Routing: `test-sites-route.sh` (workspace) 6/6 with the real Caddyfile in front of the real image: no secret 403, route off 404, route on unsigned 421, unknown service id 404, signed unknown host 404 from the snapshot server.

## 4. Rollout order (W248, unchanged and now enforced by the docs)
1. Renderer and snapshot server with `theme` and `business` (provider-sites PR 21, merged 2391fbb5) before any publisher writes those fields: the snapshot schema is closed, so a consumer built earlier refuses a snapshot that carries them (MEASURED: the validator built from the commit before PR 21 accepts a plain snapshot and refuses the same snapshot with a `theme`; the current one accepts both).
2. Image on TEST through the new workflow (build only, then push, then release) with the route and flag off. A release today starts, passes `/healthz`, reports not ready and serves nothing.
3. Store and revocation adapters, publisher (Provider Services P4), registry writer of host entries.
4. Founder gates (section 5), then journeys on real TEST screens.

## 5. What is NOT done, and who owns it (honest G15 position)
G15 stays NOT_RUN. Even with the founder gates opened today nothing would be served, because these do not exist: (a) the production snapshot store adapter (object storage) and the signed revocation feed for the snapshot server; (b) the publisher write path and host-entry writer (Provider Services P4); (c) a provider-site journey on a real TEST screen. Owners: provider-sites lane (a), Provider Services owner (b), the G15 journey runner after (a) and (b). Also open: the shared ECR repository `kx-test/platform` keeps only the newest 15 images of any tag, so a pushed `<sha8>-sites` tag can expire (W210; the fix is the founder-apply row D-T, after which the workflow should push to the dedicated repository).

## 6. PRs (all merged on exact-head green; nothing deployed or applied)
| Repo | PR | Merge SHA | CI |
|---|---|---|---|
| kiorly-clinic | 560 guard target `kx-test:provider-sites` (squash title carries the skip token) | b5ff3022 | green on exact head 16b151c7 |
| kiorly-provider-sites | 22 fixture directory store and `e2e:local` | 26852c6 | green on exact head 0f0c24d0 |
| kiorly-workspace | 575 compose service, Caddy route (off), tag (TEST only), registry host, tfvars entry, route test, runbook | 23c6d721 | green on exact head 9a401173 after merging main (an unrelated R2 allowlist fix from W269 had turned the first run red; not rerun) |
| kiorly-provider-sites | 23 `Deploy to kx-test` workflow and `docs/DEPLOY.md` | 04d5298 | green on exact head a4f55088 |

`tofu plan` (read only, `-lock=false`, TEST): baseline 2 add, 2 change, 0 destroy (existing drift); with the change 6 add, 4 change, 0 destroy. Delta: CloudFront distribution `kiorly.sites`, its Route 53 A and AAAA records, one 5xx alarm, plus two in-place updates that follow from a new `services` entry (the CI role policy gains the distribution in its invalidation list; the report-only CSP source list of the static sites gains `https://sites-origin.test.kiorly.com`). Full output with account ids: private findings folder `provider-sites-g15/`.

NOT run: the new workflow itself (a dispatch would hold the shared `deploy-kx-test-platform` concurrency group during the release train and needs a coordinator TEST window; the same steps were run locally: image build, e2e 14/14, guard exit 0). Its first run is UNVERIFIED.

## 7. Founder row
D-AG in `FOUNDER_PENDING_DECISIONS.md` (no earlier row covered the TEST host, DNS, TLS, CORS or the flag): exact ordered steps and rollback.
