# Provider sites: TLS, edge and regional contract (V5 lane D, section 05)

Status labels: BUILT (IaC written), FIXTURE_TESTED (`tofu validate`, `tofu test` with mock providers), BLOCKED (needs a founder action or a real zone), UNVERIFIED (no live check). No production DNS, no registrar purchase, no real customer domain.

> **Live state update 29 Dec 2026 (Q-448, read-only validation).** The statements below were written before any apply. MEASURED now: the wildcard certificate `5a5444c7…` and the 30/14/7 expiry alarms are applied (18 Dec, state serial 1); the separate S10 API edge `kiorly.sites` (`E4GM2GKS3SOMY`) and `sites-origin.test.kiorly.com` are applied (25 Dec, workspace state serial 83), with the Caddy route off; the tenant edge (11 resources: validation wait, KVS/key, function, cache and origin-request policies, multi-tenant distribution, connection group, wildcard tenant, wildcard DNS) and the `/kx/test/sites` secret are **not** applied — plan **11 add, 0 change, 0 destroy** on the real state. Zone `test.kiorly.com` exists (`Z09450272NB6O70TDDFKF`). The certificate alarms publish to a topic with no subscriptions. Full evidence: [`Q448_PROVIDER_SITE_INFRA_VALIDATION_2026-12-29.md`](Q448_PROVIDER_SITE_INFRA_VALIDATION_2026-12-29.md).

## 1. Decision

| Option | Verdict | Why |
|---|---|---|
| **CloudFront SaaS Manager + ACM (AWS TEST)** | **Chosen for TEST** | Reuses the existing AWS TEST account and CloudFront code. One shared multi-tenant distribution, one wildcard certificate, one tenant per verified external hostname set. The AWS provider ships `aws_cloudfront_multitenant_distribution` and `aws_cloudfront_distribution_tenant`. |
| Cloudflare for SaaS | Documented alternative only | $0.10 per extra hostname after 100 included (verified, see cost sheet). Requires proxying public content through a third party: needs a data-processing review (public content only). Not built, to avoid a redundant stack. |
| Portable ACME ingress on Huawei Cairo | **Contract only** | Production for Egypt stays planned on Huawei Cairo. Dedicated ELB availability and price in AF-Cairo are UNKNOWN (docs publish no Cairo rate). Contract in section 5. |

The same provider-neutral contract (section 3) is implemented once (AWS TEST) and documented for the others. UAE AWS and Saudi provider stay configurable through the same contract. No provider switch and no live provisioning.

## 2. What the IaC builds (`infra/tofu/modules/aws/provider-site-edge`, stack `live/staging/frankfurt/provider-sites`)

- Wildcard ACM certificate `*.test.kiorly.com` in us-east-1, DNS validated in an existing dedicated TEST zone (module refuses a zone that is not a test zone). `create_before_destroy` keeps a valid certificate during rotation.
- Expiry alarms on `AWS/CertificateManager DaysToExpiry` at 30/14/7 days (configurable list), missing data counts as breaching, alarm actions go to a TEST sink topic.
- One shared multi-tenant CloudFront distribution, HTTPS only (`viewer_protocol_policy = https-only`, TLS 1.2 to origin), HTTP/2 and HTTP/3. One origin: the single shared site renderer.
- Trusted ingress (contract v1, same as `kiorly-provider-services` `docs/PROVIDER_DOMAINS_REGISTRY_CONTRACT.md` section 4): a CloudFront Function sets `x-kiorly-edge-host` (viewer host, lower case, no trailing dot), `x-kiorly-edge-id`, `x-kiorly-edge-ts` and `x-kiorly-edge-sig` = base64url HMAC-SHA256(key, `v1|<host>|<edge-id>|<ts>`), overwriting anything the client sent. The key is read from a CloudFront KeyValueStore; it is not in the function code and is never sent as a header. The KVS key value is stored in the OpenTofu state. MEASURED 29 Dec 2026 (Q-448 F9): this stack's state is plaintext JSON in an SSE-S3 bucket with public access blocked (no client-side KMS encryption), unlike the Clinic stack; the 11-add apply will write the signing key into that state. Decide whether to migrate this stack to the KMS-encrypted backend before the edge apply (or accept SSE-S3 with bucket access controls).
- Cache partitioning: the signed host and `accept-language` are in the cache key, cookies never are, all query strings are. `id`, `ts` and `sig` go to the origin through an origin request policy only, so they do not fragment the cache.
- Origin trust: the resolver accepts a host only with a valid signature no older or newer than 120 s. Unknown, pending, suspended or draft hosts are answered with a neutral refusal (never a default tenant); that logic is application scope. A public page renderer does not exist yet.
- Patient journey (the only writes): `/api/v1/public/provider-sites/journey` (GET, HEAD, OPTIONS) and `.../journey/*` (also POST) are separate behaviours with the managed no-cache policy. Their origin request policy forwards only the four signed headers, `x-kiorly-guest-session`, `idempotency-key` and `content-type`; no cookies, no query strings. CloudFront only offers POST together with PUT, PATCH and DELETE, so the edge function answers 405 to those three. It also drops a client `X-Forwarded-For` (CloudFront then adds the viewer address). Every other path stays GET, HEAD, OPTIONS. No access or real-time logging is configured and the function logs nothing, so bodies, sessions and keys are not written by the edge.
- Wildcard tenant for `*.test.kiorly.com` bound to the ACM certificate, in a connection group whose routing endpoint is the DNS target. It does not depend on who owns the validation CNAME. Wildcard DNS is OFF by default in the module and ON in the TEST stack.
- External hostnames: `custom_tenants` map, one distribution tenant per verified set of exact hostnames (wildcards refused by validation). A tenant is added only after DNS control proof; there is no on-demand issuance for arbitrary hosts. Certificate is either supplied or a CloudFront-managed request (needs routing in place first).
- Tracked for the operator view (read from AWS, not stored by this module): certificate ARN, SAN, chain, SNI binding, `NotAfter`, last renewal. The application registry owns the per-host state machine.

Checks run: `tofu fmt -check`, `tofu validate` (module and stack), `tofu test` (8 mock-provider runs: 30/14/7 alarms, non-test zone refused, external wildcard refused, wildcard DNS off by default, signed-ingress wiring, weak key refused, writes only on the journey path, tenant and DNS with an externally owned validation record), `node --test tests/edge-function.test.mjs` (runs the function code with a stand-in key store; run by hand, not in CI). Result: FIXTURE_TESTED. Re-run 29 Dec 2026 (Q-448): `tofu test` 8/8, `node --test` 7/7, `tofu fmt -check` clean. A local-state `plan` with placeholder inputs against the TEST account (23 Dec 2026) showed 16 to add; on 29 Dec 2026 the plan on the *current* state (certificate, SNS topic and three alarms already applied on 18 Dec) is **11 add, 0 change, 0 destroy**. A plan on an empty state (wrong state bucket) still shows 16 adds; the runbook now fixes the bucket. The tenant edge is **not applied**; the S10 API edge is applied with the route off (see the live-state note above).

## 3. Provider-neutral contract (what any region must provide)

1. **Single-label wildcard**: one certificate for `*.<zone>` per environment, automated issuance and renewal, expiry visible to the operator.
2. **External host binding**: per hostname, a verified binding record -> certificate -> serving rule, created only by the registry after proof of control; removed on detach.
3. **Trusted host metadata**: the edge sets the canonical host and signs it (ingress contract v1); the origin trusts it only with a valid, fresh signature. Cache key = canonical host + path + query + locale.
4. **No HTTP fallback**: HTTPS only. When an external host cannot serve valid TLS the owner is told to use the still-valid Kiorly URL; the system never promises an HTTPS redirect without a valid certificate.
5. **Bounded retries and issuer limits**: back off per host, cap attempts per day, staging issuer for rehearsals, alert at 30/14/7.
6. **Logs**: edge access logs without cookies or tokens; retained 30 days in TEST (configurable).
7. **Exit**: bindings, tenants and certificates are listed from the registry, so moving to another edge means re-pointing CNAME targets and re-issuing; no customer-side change if they use a CNAME to a Kiorly-owned name.

## 4. Per-region matrix

| Region | Edge / TLS | Status | Notes |
|---|---|---|---|
| AWS TEST (eu-central-1 stack, us-east-1 edge resources) | CloudFront SaaS Manager + ACM | BUILT, FIXTURE_TESTED; **partial hosted apply**: wildcard certificate + 30/14/7 alarms applied 18 Dec 2026; S10 `kiorly.sites` API edge + `sites-origin` DNS + 5xx alarm applied 25 Dec 2026; **tenant edge + wildcard DNS NOT applied** (11 add, 0 change, 0 destroy), `/kx/test/sites` secret not created, `KX_SITES_ROUTE` off | Zone `test.kiorly.com` exists (`Z09450272NB6O70TDDFKF`, MEASURED 29 Dec 2026). Certificate alarms currently publish to an SNS topic with zero subscriptions. Journey behaviour exists on the edge but the current origin chain has no journey route (Q-448 F4). |
| Egypt production plan | Huawei Cloud Cairo: portable ACME ingress (ACME client + Dedicated ELB or equivalent) | Contract only, UNVERIFIED | Dedicated ELB price in AF-Cairo UNKNOWN; availability must be confirmed in the console. Huawei docs say prices vary by region and are shown in the console; ELB billing is LCU-based plus EIP and bandwidth. |
| UAE | AWS (same module, different account/region) | Configurable, not built | Reuse module with a UAE zone. CloudFront is global. |
| Saudi | Provider configurable | Not decided | Same contract; data-residency review before choosing. |

Limits to keep in mind (verify before go-live): CloudFront tenant counts, ACM certificates per account, SANs per certificate, Route 53 record limits, CloudFront Function size. These are UNVERIFIED here; quotas are founder-side checks.

## 5. Huawei Cairo contract (documented only)

- ACME client (HTTP-01 or DNS-01 via the DNS provider API) on a managed host or container, certificates in the platform secret store, never on disk in logs.
- Dedicated ELB (or Cairo equivalent) terminates TLS with SNI; one certificate per external host plus the wildcard.
- Same signed ingress contract v1 as AWS; same cache partition rule.
- Failover: DNS-level failover to the AWS edge by CNAME change on Kiorly-owned names only; external customer hosts keep pointing to the Kiorly-owned target so failover needs no customer action.
- Data processing: public content only crosses any third-party edge; no authenticated, health, payment or session traffic.

## 6. Inventory before enabling the wildcard (founder/operator step)

TEST, 24 Dec 2026 (read-only): no wildcard record, no distribution with a wildcard alias, every platform name in `test.kiorly.com` has its own A and AAAA record. Repeat the check before applying.

TEST, 29 Dec 2026 re-measured (Q-448, read-only): zone `Z09450272NB6O70TDDFKF`, NS delegation matches, 37 record sets / 19 names, **no wildcard record**, 21 distributions and none with alias `*.test.kiorly.com`. `sites-origin.test.kiorly.com` A/AAAA exist (S10). The ACM validation CNAME the new wildcard certificate needs is present and matches (`_5fbd4a8a1abbe1ccbce7009a03a5ccb3.test.kiorly.com`, status SUCCESS). **Not met:** `www.test.kiorly.com` and `mail.test.kiorly.com` have no exact record (Q-448 F6); provider-services reserves those slugs (`RESERVED_SLUGS`) and the snapshot server answers an unknown host with 404, but adding the exact records or recording the acceptance remains a precondition for `create_wildcard_dns = true`.

Before `create_wildcard_dns = true`: list all exact records in the TEST zone and any existing wildcard (`aws route53 list-resource-record-sets`), confirm reserved names (api, app, www, admin, mail, test endpoints and every current platform name) have exact records, since an exact record always wins over the wildcard. The renderer must also reject reserved names. The certificate and tenant can exist without DNS.

## 7. Privacy and separation

Authentication, Passport, health files and payments stay on controlled approved Kiorly origins. Customer domains are never added to OAuth redirect or PSP webhook registries. Cookies on public sites are host-only (application scope). This module forwards no cookies.

## 8. Dated sources (read 2026-12-18)

- CloudFront pay-as-you-go pricing: https://aws.amazon.com/cloudfront/pricing/pay-as-you-go/ (tenants 10 free, 11-200 USD 20, over 200 USD 0.10 per tenant; egress and request rates for Egypt and Europe).
- CloudFront flat-rate plans: https://aws.amazon.com/cloudfront/pricing/ (USD 0/15/200/1000 per distribution; one apex domain per plan, so not used for multi-tenant).
- Cloudflare for SaaS plans: https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/plans/ (100 hostnames included, USD 0.10 per extra, up to 50,000).
- Huawei ELB billing: https://support.huaweicloud.com/intl/en-us/price-elb/elb_billing_0003.html (no Cairo rate published).
- Search results gave conflicting SaaS Manager figures; the official pricing page above was used.
