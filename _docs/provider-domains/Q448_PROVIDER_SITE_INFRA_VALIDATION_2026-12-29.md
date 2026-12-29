# Q-448 provider-site TEST infrastructure: live-state validation and runbook corrections (29 Dec 2026)

Owner: deepseek (queue row Q-448, risk 4, V22.5-D9 S10 and D-AG). Labels: **MEASURED** = a read-only command was run and its output is recorded below; **CODE-READ** = read from a file at the stated head; **FIXTURE_TESTED** = a local test suite or fixture container was run; **UNVERIFIED** = not executed or not observable in this pass; **PENDING** = waits on a founder action or a coordinator window.

Base heads: `kiorly-clinic` `29dcd9b0f` (origin/main when Q-448 was claimed; the previous tip was `d6f3be95b`), `kiorly-workspace` `f061c9c5`, `kiorly-provider-sites` `3cb372d` (PR 37). TEST account `990597228737`; zone `test.kiorly.com` = `Z09450272NB6O70TDDFKF`.

## 1. What was done (and what was not)

Read-only validation of the provider-site TEST infrastructure against the live account, then corrections to the runbooks and status documents in the same three repositories. No infrastructure was applied, changed or destroyed. No secret was created or read back. No flag was changed. No workflow was dispatched, no image was pushed and no release was made. No route was turned on. No public launch was attempted.

| Area | Verdict | Evidence |
|---|---|---|
| Plans | **PASS with corrections**: the provider-sites stack plan on the state that actually exists is **11 add, 0 change, 0 destroy**; the workspace TEST plan has **0 add, 0 change, 0 destroy** resource changes (outputs-only refresh pending). The state bucket and client-side encryption in the old runbook are wrong: following it gives a **16-add plan on an empty state**, and `TF_ENCRYPTION` enforced on the real plaintext state fails to load it. Fixed in `FOUNDER_APPLY_COMMANDS.md`. | MEASURED §3 |
| DNS ownership | **PASS**: authoritative Route 53 zone `Z09450272NB6O70TDDFKF` (`test.kiorly.com`), NS delegation matches, no wildcard record exists, no distribution currently claims `*.test.kiorly.com`; the existing exact records, including `sites-origin.test.kiorly.com`, win over a future wildcard. The ACM validation CNAME already in the zone is the exact record the new wildcard certificate needs. Precondition: `www` and `mail` have no exact record today (see F6). | MEASURED §4 |
| TLS | **PASS with one alerting gap**: both wildcard certificates are ISSUED; the live `kiorly.sites` certificate chain verifies, negotiates TLS 1.3 and refuses TLS 1.1; the API edge is TLSv1.2_2021; the provider edge is HTTPS-only with TLS 1.2 to the origin. The three certificate-expiry alarms exist but publish to an SNS topic with **zero subscriptions** (F3). | MEASURED §5 |
| Routing | **PARTIAL**: `sites-origin.test.kiorly.com` → API edge `E4GM2GKS3SOMY` → Caddy → snapshot server is live and answers Caddy's 404 while `KX_SITES_ROUTE` is off; the tenant edge and wildcard DNS are not applied; the patient-journey path on a tenant host has no origin route (F4). | MEASURED + CODE-READ §6 |
| Tenant isolation | **PASS (FIXTURE_TESTED + CODE-READ)**: edge function tests 7/7, tofu mock tests 8/8, workspace tests 858/858, local image end to end 24/24 on a clean re-run; signed host only, client spoof headers overwritten, `Host`/`X-Forwarded-Host`/`Forwarded` never read, cache key = signed host + language, cookies not forwarded, unknown/suspended/tampered hosts all answer the same empty 404, unsigned ingress answers 421, and no secret fails closed. | FIXTURE_TESTED + CODE-READ §7 |
| Rollback | **PASS with corrections**: removing `kiorly.sites` from the workspace `services` map plans **0 add, 2 change, 4 destroy** (distribution, A, AAAA, alarm; CI invalidation + report-only CSP revert); `KX_SITES_ROUTE=off` is instant. The pinned `PLATFORM_SITES_TAG=3cb372dc-sites` no longer exists in `kx-test/platform`: the protected copy is in `kx-test/release` and must be restored before a rollback release (F5). The provider-edge rollback switch and order are code-read and documented. | MEASURED + CODE-READ §8 |

**Not done here (founder-only or outside this row)**: apply of any plan; creation of `/kx/test/sites` (about 0.4 USD/month fixed, extra paid commitment); the provider-site-edge apply (11 resources); the `KX_SITES_ROUTE=on` release; the `PROVIDER_SITES_ENABLED` flag; the journey route. None of these was attempted.

## 2. What is live today (MEASURED, 29 Dec 2026 ~00:00–00:20 UTC)

### 2.1 Already applied

| Piece | Live evidence |
|---|---|
| S10 API edge `kiorly.sites` | CloudFront distribution `E4GM2GKS3SOMY` (comment `kx-test kiorly.sites`, alias `sites-origin.test.kiorly.com`, status `Deployed`, last modified `2026-12-24T23:55:16Z`); origin `ec2-52-29-237-77.eu-central-1.compute.amazonaws.com` HTTP-only; custom origin headers `X-Kx-Service: kiorly.sites` and `X-Origin-Secret` (value not recorded here); `Managed-CachingDisabled` + `Managed-AllViewer` + `kx-test-api-noindex`; all seven methods allowed at the edge; viewer `redirect-to-https`; certificate `52a002c3…`; minimum protocol `TLSv1.2_2021`. |
| `sites-origin` DNS | `sites-origin.test.kiorly.com` A + AAAA alias to `d1d69qiopplc0y.cloudfront.net` in `Z09450272NB6O70TDDFKF`; CloudTrail `ChangeResourceRecordSets` CREATE at `2026-12-25T03:58:15+04:00` by `kx-test-apply-w405-dt5`; live resolution returns CloudFront addresses. |
| `kiorly.sites` alarm | `kx-test-cdn-kiorly.sites-5xx` (5xxErrorRate > 5 for 3 × 300 s, `notBreaching`) → `kx-test-alerts-edge`. |
| S10 in-place updates | The `kx-test-ci` role policy invalidation list includes `E4GM2GKS3SOMY`; the report-only static-site CSP includes `https://sites-origin.test.kiorly.com` (both read from workspace state; CODE-READ of the state object). |
| Workspace state | `s3://kx-tofu-state-990597228737-eu-central-1/kiorly/test/terraform.tfstate`, serial 83, last modified `2026-12-25T22:53:37Z`; contains `aws_cloudfront_distribution.this["kiorly.sites"]` = `E4GM2GKS3SOMY`, the two `cdn` records for `kiorly.sites` (A and AAAA), the alarm, the CI policy and the report-only CSP. |
| Snapshot-server image | `kx-test/release` tags `candidate-platform-sites` and `deployed-platform-sites` on digest `sha256:80631e8e1438…` (pushed `2026-12-25T16:28:52+04:00`); deploy manifest `releases/manifests/test/latest.json` carries the `platform-sites` protectedRef + compat keys. The host `release.env` (`RELEASE_ID 20261228T212141Z-f8f28e10`) carries `PLATFORM_SITES_TAG=3cb372dc-sites` and `KX_ENV=test`. |
| Caddy route | Deployed `Caddyfile` is byte-identical to workspace main; `KX_SITES_ROUTE` is unset (off); `KX_PROVIDER_SPLIT=on` in the TEST override. |
| Provider-edge certificate + alarms | Clinic `provider-sites` state (serial 1, last modified `2026-12-18T16:55:05Z`): `aws_acm_certificate.wildcard` `*.test.kiorly.com` = `5a5444c7…` (ISSUED, NotAfter `2027-07-04T20:55:10+04:00`, InUseBy empty), `aws_sns_topic.cert_alerts`, and the three `cert_expiry` alarms (30/14/7 d). Created by `kiorly_clinics` on 18 Dec (CloudTrail `RequestCertificate` `2026-12-18T20:54:53+04:00`). |

### 2.2 Not applied (still open)

| Piece | State |
|---|---|
| Provider-edge distribution, KVS, function, policies, connection group, wildcard tenant, wildcard DNS | **Not applied**. Plan on the real state is 11 add, 0 change, 0 destroy (§3). |
| `/kx/test/sites` secret (JSON `PROVIDER_SITE_INGRESS_SECRETS`) | **Not created** (Secrets Manager list has no `sites` entry); the snapshot-server container runs without `sites.env` and refuses every request (421 fail closed). |
| `KX_SITES_ROUTE=on` | **Off**; live `sites-origin` returns Caddy's `not found` 404. |
| `PROVIDER_SITES_ENABLED` | **Off** (not touched). |
| Wildcard DNS `*.test.kiorly.com` | **Absent**; no distribution claims the wildcard alias. |
| Journey route on a tenant host | **Not wired** (F4). |

## 3. Plan validation (read-only)

All plans were run with `-lock=false` in a private worktree; the state objects were checked before and after and were byte-identical (no lock file, no state write).

| Subject | Command (read-only) | Result |
|---|---|---|
| Workspace TEST stack | `tofu validate` + `tofu plan -lock=false` in `infra/tofu/envs/test`, with the two rewrite-file inputs supplied | `validate` success (two pre-existing object-attribute warnings); **0 add, 0 change, 0 destroy** resource changes. Outputs-only delta: `hosts` gains `kiorly.sites = sites-origin.test.kiorly.com` and `deploy.secret_names` gains `kiorly_provider` — the state outputs are stale while the resources are in sync (F7). With the current `kiorly-account` main rewrite file the plan additionally shows an unrelated in-place change to `aws_cloudfront_function.directory` (the deployed code carries the i18n branches #98/#101); supplying the state-matching rewrite file removes it. |
| Provider-sites stack, correct state | `tofu init` with `bucket=kx-tofu-state-990597228737-eu-central-1`, key `staging/frankfurt/provider-sites/terraform.tfstate`, region `eu-central-1`; `TF_ENCRYPTION` **unset**; `tofu plan -lock=false -var wildcard_zone_id=Z09450272NB6O70TDDFKF -var origin_domain=sites-origin.test.kiorly.com -var origin_edge_secret=<placeholder>` | `tofu validate` success; **Plan: 11 to add, 0 to change, 0 to destroy**: `aws_acm_certificate_validation.wildcard`, `aws_cloudfront_key_value_store.ingress`, `aws_cloudfrontkeyvaluestore_key.ingress_secret`, `aws_cloudfront_function.host_header`, `aws_cloudfront_cache_policy.per_host`, `aws_cloudfront_origin_request_policy.ingress_signature`, `aws_cloudfront_origin_request_policy.journey`, `aws_cloudfront_multitenant_distribution.sites`, `aws_cloudfront_connection_group.sites`, `aws_cloudfront_distribution_tenant.wildcard`, `aws_route53_record.wildcard`. |
| Provider-sites stack, state bucket the old runbook derived | Same plan with `bucket=kiorex-tofu-state-staging-euc1` (read from `kiorly-clinic/backend.tf`) and the old `TF_ENCRYPTION` block | **16 to add, 0 to change, 0 to destroy** — an empty state: it would try to create a second wildcard certificate, a duplicate SNS topic name and duplicate alarms. `staging/frankfurt/provider-sites/terraform.tfstate` does not exist in that bucket; it exists only in `kx-tofu-state-990597228737-eu-central-1` (the TEST OpenTofu state bucket). |
| Provider-sites stack, correct bucket + old encryption | Same plan with the correct bucket and the old `TF_ENCRYPTION` (`state { enforced = true }`) | **Fails before planning**: `Error: error loading state: encountered unencrypted payload without unencrypted method configured`. The state is plaintext with SSE-S3 bucket encryption; there is no client-side OpenTofu encryption on this stack. |

The old runbook (`FOUNDER_APPLY_COMMANDS.md`) both derived the wrong bucket and enforced client-side state encryption; both are corrected in this PR. The expected first-apply count is no longer 16: five instances (certificate, SNS topic, three alarms) are already in state.

## 4. DNS ownership (MEASURED)

- Authoritative zone: `test.kiorly.com.` = `/hostedzone/Z09450272NB6O70TDDFKF`; public NS from the parent zone (`ns-135.awsdns-16.com`, `ns-1151.awsdns-15.org`, `ns-639.awsdns-15.net`, `ns-1880.awsdns-43.co.uk`) equals the zone's NS record set.
- 37 record sets, 19 distinct names: 3 ACM validation CNAMEs, 16 host names with A + AAAA, plus NS and SOA. No `*` record of any type.
- `sites-origin.test.kiorly.com` A/AAAA → `d1d69qiopplc0y.cloudfront.net` (distribution `E4GM2GKS3SOMY`), same IPs live resolution returns.
- No distribution in the account has an alias `*.test.kiorly.com`; the only wildcard alias target in a future apply is the new `aws_cloudfront_connection_group.sites` routing endpoint.
- ACM validation reuse: certificate `5a5444c7…` (`*.test.kiorly.com`) reports DNS validation `SUCCESS` with `_5fbd4a8a1abbe1ccbce7009a03a5ccb3.test.kiorly.com` → `_d7fb2a56c1c1f8f400d1553bacc01a27.wzccmgtwzk.acm-validations.aws.`, which is exactly the CNAME already in the zone. `create_validation_records = false` is therefore safe and must stay: the record is owned by another stack and must not be taken over.
- Wildcard safety: an exact record always wins over `*.test.kiorly.com`, so every current platform host (`api`, `app`, `admin`, `book`, `business`, `clinics`, `dental`, `labs`, `marketplace.admin`, `business.admin`, `passport`, `pharmacies`, `radiology`, `sites-origin`, `test`, `webhooks`) keeps its current target. Unknown names would reach the provider edge and are refused by the snapshot server (uniform empty 404, no-store).
- Precondition (F6): `www.test.kiorly.com` and `mail.test.kiorly.com` have no exact record today. The provider-services host policy reserves those slugs (`RESERVED_SLUGS` includes `www`, `mail`, `sites-origin`, `api`, `admin`, …) and `PROVIDER_SITE_RESERVED_HOSTS` is the extra exact-host list, so a provider cannot register them; still, the TLS contract section 6's "reserved names have exact records" check is not met for `www`/`mail`. Decide before the wildcard apply whether to add exact records or record the acceptance (unknown-host 404).

## 5. TLS (MEASURED)

| Item | Evidence |
|---|---|
| Live `sites-origin` chain | `curl` ssl verify = 0; `openssl`: subject `CN=test.kiorly.com`, issuer `Amazon RSA 2048 S21`, negotiated TLSv1.3; TLS 1.1 attempt refused with alert 70 (protocol version). |
| API edge | `E4GM2GKS3SOMY` uses certificate `52a002c3…` (`test.kiorly.com` + `*.test.kiorly.com`), SNI-only, `TLSv1.2_2021`, viewer `redirect-to-https`. That certificate is in use by 14 distributions. |
| Provider-edge wildcard certificate | `5a5444c7…`, `*.test.kiorly.com` only, ISSUED, NotAfter `2027-07-04`, currently not in use (waits for the tenant). No conflict with `52a002c3…`: different certificate, same wildcard name is allowed, and validation reuses the one shared CNAME. |
| Provider edge origin TLS | Module code: `origin_protocol_policy = "https-only"` with `TLSv1.2` to the origin; viewer `https-only`, HTTP/2 + HTTP/3; no on-demand issuance for unknown hosts. CODE-READ (not applied). |
| Expiry alarms | Three alarms `kiorly-provider-sites-test-wildcard-cert-expires-in-{7,14,30}d` exist and are wired to `kiorly-provider-sites-test-cert-alerts`; that SNS topic has **zero subscriptions** (the stack was applied without `alarm_topic_arn`; the monitored TEST sink `kx-test-alerts-edge` has the `admin@kiorly.com` email subscription). The alarms fire and nobody receives them (F3). |
| Cert details | `describe-certificate`: both certs ISSUED, auto-renewal eligibility not separately checked (UNVERIFIED). |

## 6. Routing (MEASURED + CODE-READ)

Path as applied: `visitor → provider edge (NOT applied) → API edge kiorly.sites (E4GM2GKS3SOMY, adds X-Kx-Service + X-Origin-Secret) → host :80 Caddy @sites (off while KX_SITES_ROUTE is unset) → platform-sites:4320 snapshot server`. The API edge connects HTTP to the host, which is admitted only from the CloudFront origin prefix list and checks the origin secret.

- Live probe of `https://sites-origin.test.kiorly.com/`: HTTP/2 404, `server: Caddy`, `x-cache: Error from cloudfront`, body `not found`, `x-robots-tag: noindex, nofollow`. That is the Caddy `handle { respond "not found" 404 }` fallthrough while `KX_SITES_ROUTE=off` — the S10 distribution, DNS, origin secret and Caddy route block are in place and the route switch is the only thing off.
- With the route on and no secret: the snapshot server answers 421 to unsigned requests and 404 to a signed unknown host (fixture-tested). With the route on and secret present, a valid signed request is served; unknown hosts still 404. The route is off on TEST today.
- **Journey gap (F4)**: the provider-edge module has two uncached journey behaviours (`/api/v1/public/provider-sites/journey` and `.../journey/*`) and `FOUNDER_APPLY_COMMANDS.md` has curl checks for them, but the only origin (`sites-origin`) leads through Caddy `@sites` to the snapshot server, which implements pages and the shared stylesheet only — it has no journey handler. The journey API lives in `kiorly-provider-services` (`ProviderSiteJourneyModule`, route `/api/v1/public/provider-sites/journey`); Caddy's `@provider_split` sends `public/provider-sites` to `platform-provider:4020` only for the API service ids (`kiorex.api`, `kiorly.api`, …), never for `X-Kx-Service: kiorly.sites`, and `platform-provider` loads `platform.env`, which does not carry `PROVIDER_SITE_INGRESS_SECRETS`. Until a journey route and the ingress secret are wired, the journey checks in the runbook will return the snapshot server's uniform 404, not `403 FEATURE_DISABLED` / 200. The playbook warning is added in this PR; the route is a follow-up row, not changed here.
- `TRUSTED_PROXY_HOPS`: Caddy `@sites` hands the second-to-last `X-Forwarded-For` entry (the visitor) to `platform-sites`; the snapshot server does not trust the header for routing (it reads only the signed `x-kiorly-edge-host`). In a future journey route the provider-services process keeps `TRUSTED_PROXY_HOPS=1` and receives the same single visitor hop.

## 7. Tenant isolation (FIXTURE_TESTED + CODE-READ)

- Edge signer (`host-header.js.tftpl`): lower-cases the viewer host, strips a trailing dot; refuses PUT/PATCH/DELETE with 405 `no-store`; drops a client `X-Forwarded-For`; overwrites client-supplied `x-kiorly-edge-*`; signs `v1|host|edge-id|ts` with HMAC-SHA256 from a CloudFront KeyValueStore (the key is not in the function code and is not sent as a static header); no logging. `node --test tests/edge-function.test.mjs`: **7/7 pass**. `tofu test` (mock providers): **8/8 pass**, including cache key = `x-kiorly-edge-host` + `accept-language`, signature headers excluded from the cache key, POST only below the journey path, no cookies/query on journey, wildcard DNS opt-in and additive.
- Ingress verifier (`apps/snapshot-server/src/ingress.ts`): only `x-kiorly-edge-*` decides the host; `Host`, `X-Forwarded-Host` and `Forwarded` are never read; duplicate headers refused; timestamp skew ≤ 120 s; timing-safe compare over the configured secret list; normalised punycode host; all doubts return null → empty 404. The handler checks the verified host against the host entry, the snapshot's `canonicalHost`, the publication version and the binding epoch; then revocations; content is revalidated on every use, a 304 is only answered after those checks. Missing secret or bad signature → empty 421. Unknown, suspended, tampered or cross-tenant host/object → the same empty 404 `no-store`. Direct requests to `sites-origin` carry no valid signature and cannot serve.
- Workspace/provider-sites suites: `npm test` after `npm run build`: **52 test files, 858 tests passed** (all workspaces). `npm run e2e:local` builds the real image and exercises the signed path on a private loopback port: **24/24 checks passed** on a clean re-run (container and store removed). One earlier run under concurrent host load reported 22/24 — the scoped-suspension and key-rotation timing checks failed and passed on re-run; recorded as a load/timing flake, not a product defect (F8). No test asserts a weakened bound.
- Cache isolation: viewer-request function runs before the cache lookup and overwrites the signed host; the cache key includes `x-kiorly-edge-host`, path, all query strings and `accept-language`; cookies are never in the key and not forwarded; signature headers (`id/ts/sig`) are forwarded by an origin request policy only. The API edge in front has caching disabled, so there is no second cache to poison.

## 8. Rollback (plan-validated; nothing executed)

Ordered, from instant to full revert. All steps are founder/coordinator actions; none was run.

1. **Instant stop of site serving**: set `KX_SITES_ROUTE=off` on the caddy container in the TEST override and recreate caddy (release). Only the route is removed; the snapshot server and API edge stay. This is the rollback for the route-on step.
2. **Provider-edge (tenant) rollback, when applied**:
   - Preferred single switch: set `enable_edge = false` in the provider-sites `terraform.tfvars` and apply; this removes the shared distribution, KVS/key, function, cache/origin request policies, journey policy, connection group, wildcard tenant, custom tenants and the wildcard DNS record, while the certificate, validation and 30/14/7 alarms stay. Re-plan and expect destroys for exactly those addresses, 0 add, 0 change to the certificate.
   - Or targeted, in this order: `tofu destroy -target=module.provider_site_edge.aws_route53_record.wildcard`, then custom tenants, then `aws_cloudfront_distribution_tenant.wildcard`, then `aws_cloudfront_connection_group.sites` and `aws_cloudfront_multitenant_distribution.sites`, then the KVS/function/policies; keep the certificate and alarms last. Removing the wildcard record first stops new tenant resolution; the certificate must not be destroyed before the validation record is no longer needed by any other stack.
3. **S10 API edge rollback**: remove `"kiorly.sites"` from `services` in `kiorly-workspace` `infra/tofu/envs/test/terraform.tfvars` and apply. MEASURED plan (read-only, 29 Dec): **0 add, 2 change, 4 destroy** — destroys `aws_cloudfront_distribution.this["kiorly.sites"]`, the A and AAAA `cdn["kiorly.sites/*"]` records, the `cdn_5xx["kiorly.sites"]` alarm; updates the CI role invalidation list and the report-only CSP back. The DNS records are removed before the distribution (dependency order). This is the validated alternative to an unqualified "targeted `tofu destroy`", and it is the wording used in the corrected runbooks.
4. **Image**: stop the service by releasing without `PLATFORM_SITES_TAG`, or release an older protected image. **Current pin is not pullable**: `PLATFORM_SITES_TAG=3cb372dc-sites` is gone from `kx-test/platform` (ImageNotFoundException; ECR retention keeps the newest 15, and the tag is older than that). The protected copy is `kx-test/release@sha256:80631e8e1438…` (`deployed-platform-sites` / `candidate-platform-sites`). Before a rollback release or a host rebuild, run the protected-image flow: `infra/tofu/deploy/scripts/ecr-protect.sh restore --manifest <previous>` (re-creates the build tag from the protected copy), then `deploy.sh test --rollback`; see `infra/tofu/docs/IMAGE_RETENTION_ROLLBACK.md`. On the current host the container still runs from the cached image; a fresh host would fail to pull the pinned tag (CODE-READ: `kx-deploy.sh` runs `docker compose pull` without aborting on failure, then `up -d --wait`).
5. **Secret**: delete `/kx/test/sites` if it was created; without it both the snapshot server and the future journey route fail closed (421). Deleting it is part of the full revert, not of the instant stop.
6. **Flag**: `PROVIDER_SITES_ENABLED` stays off; turning it off/on is human-only and not touched.

No data is involved in any of these steps.

## 9. Defects and follow-ups

| Id | Severity | Finding | Disposition |
|---|---|---|---|
| F1 | High | The runbook's state bucket (`kiorex-tofu-state-staging-euc1`, derived from the Clinic stack backend) has no provider-sites state; an apply would target an empty state (16 adds, duplicate certificate/SNS/alarms). Its `TF_ENCRYPTION` enforced on the real state fails to load (`encountered unencrypted payload`). | **Fixed in this PR** (`FOUNDER_APPLY_COMMANDS.md`): correct bucket/key, no `TF_ENCRYPTION`, state-location note. |
| F2 | Medium | Many 25–28 Dec documents still say "nothing applied / UNVERIFIED" for S10/D-AG although the API edge, DNS, alarm, CI/CSP updates and the `platform-sites` image release are applied; the remaining provider-edge plan is 11 adds, not 16. | **Corrected** in the runbook, TLS contract, G15 prep banner, workspace origin doc and provider-sites docs in this PR. Register rows D-AG/S10 and the 28 Dec founder MFA list are owned by Q-449/coordinator; evidence sent by mailbox, not edited here. |
| F3 | Medium | Provider-edge certificate expiry alarms publish to the stack-created SNS topic `kiorly-provider-sites-test-cert-alerts`, which has **zero subscriptions** (`alarm_topic_arn` was not passed; the monitored sink is `kx-test-alerts-edge`). | **Follow-up row** proposed: pass `alarm_topic_arn = arn:aws:sns:us-east-1:990597228737:kx-test-alerts-edge` in the provider-sites tfvars; measured plan would become 11 add, 3 change (alarm actions), 1 destroy (the empty topic). Because that adds a destroy to the next plan it is left for coordinator/founder, not applied or switched in this row. |
| F4 | Medium | Journey behaviours are created on the tenant edge but the only origin chain (`sites-origin` → Caddy `@sites` → snapshot server) has no journey handler; provider-services' journey API is not routed for `kiorly.sites` and does not receive `PROVIDER_SITE_INGRESS_SECRETS`. Journey checks in the runbook will 404. | **Follow-up row** proposed: (a) Caddy `@sites` sub-route for `/api/v1/public/provider-sites/journey*` to `platform-provider:4020` with the visitor XFF handling, behind `KX_SITES_ROUTE`; (b) optional `sites.env` on `platform-provider` (or the ingress secret in its bag) so the verifier has the same key; (c) extend `test-sites-route.sh`; (d) only then mark the journey curl checks. Not changed here (route off; B12 scope). |
| F5 | Medium | The deployed `PLATFORM_SITES_TAG=3cb372dc-sites` tag is no longer in `kx-test/platform`; rollback/rebuild relies on the protected copy in `kx-test/release`. The provider-sites and workspace docs said only "release an older tag" / "drop the tag". | **Documented** in `docs/DEPLOY.md` and `PROVIDER_SITES_ORIGIN.md`: `ecr-protect.sh restore` then rollback; protected digest and tags recorded. Follow-up row proposed to make protected refs the deploy/rollback source for `platform-sites`. |
| F6 | Low | `www.test.kiorly.com` and `mail.test.kiorly.com` have no exact record; a wildcard CNAME would resolve them to the provider edge. Provider-services reserves the slugs and the snapshot server returns 404 for unknown hosts, but the TLS contract's "reserved names have exact records" precondition is not met for those two. | Precondition recorded in §4 and the TLS contract; decide (add exact records or accept) before `create_wildcard_dns` is applied. No change made (DNS ownership belongs to the founder apply). |
| F7 | Low | Workspace state outputs lag the resources (`hosts` has no `kiorly.sites`, `deploy.secret_names` has no `kiorly_provider`): the plan is 0/0/0 resource changes and an outputs-only refresh. | Recorded; no apply made. A normal apply (or `-refresh-only` with approval) updates outputs; nothing consumes them for serving. |
| F8 | Info | `e2e:local` run 1 (under concurrent host load) 22/24: scoped suspension and key rotation timing checks failed; run 2 (clean) 24/24. | Recorded as load/timing flake; not a product defect claim. No threshold changed. |

## 10. Evidence inventory

| Evidence | Label | Where |
|---|---|---|
| Live CloudFront distribution, DNS, ACM, SNS, ECR, Secrets Manager, S3, CloudTrail reads | MEASURED | This pass, 29 Dec 2026; commands are the standard `aws … list/get/describe/head-object`, `curl`, `dig`, `openssl` |
| Provider-sites stack plan 11/0/0; documented-bucket plan 16/0/0; encrypted-state load failure | MEASURED (read-only plan) | `/tmp/q448-ps-plan.txt`, `/tmp/q448-ps-doc-plan.txt`, `/tmp/q448-ps-enc-plan.txt` (private scratch, not committed) |
| Workspace plan 0/0/0 (outputs-only); S10 rollback plan 0/2/4 | MEASURED (read-only plan) | `/tmp/q448-ws-plan2.txt`, `/tmp/q448-ws-rollback-plan.txt` (private scratch) |
| `tofu validate`, `tofu fmt -check`, `tofu test` module 8/8 | FIXTURE_TESTED | `kiorly-clinic` module `infra/tofu/modules/aws/provider-site-edge` |
| Edge function tests 7/7 | FIXTURE_TESTED | `node --test infra/tofu/modules/aws/provider-site-edge/tests/edge-function.test.mjs` |
| Provider-sites workspace tests 52 files / 858 tests | FIXTURE_TESTED | `npm run build && npm test` at `3cb372d` |
| Provider-sites local image end to end 24/24 (one loaded run 22/24) | FIXTURE_TESTED | `npm run e2e:local` at `3cb372d`; container and store removed |
| No apply / no secret / no flag / no route-on / no launch | MEASURED | No mutating command was run; state objects unchanged before/after (`LastModified` 2026-12-18T16:55:05Z and 2026-12-25T22:53:37Z; no `.tflock` objects); ECR/Secrets/Flags untouched |

## 11. What remains UNVERIFIED (needs a founder apply or a window)

- Any apply of either stack; the 11 remaining provider-edge resources; the server-side validation of the tenant distribution, connection group, KVS and function on AWS.
- Wildcard DNS delegation and per-tenant TLS on `*.test.kiorly.com` (certificate and tenant must be applied).
- `KX_SITES_ROUTE=on` behaviour on TEST: 421 for unsigned, 404 for unknown/suspended, 200 for a published synthetic snapshot; the route-off probe is the only live behaviour measured here.
- Secret rendering to `sites.env`, rotation, and the journey route.
- The protected-image `restore` against real ECR (FIXTURE_TESTED offline only, per `IMAGE_RETENTION_ROLLBACK.md`).
- CloudFront / ACM / Route 53 quota and renewal state; the live e2e was local (private loopback port), not TEST.
