# Provider sites: cost sheet (V5 lane D)

Prices are versioned and editable in `cost-model/prices.v1.json`; `node cost-model/model.mjs` regenerates `cost-model/SCENARIOS.generated.md`. Every price is tagged VERIFIED (official page read 2026-12-18), ASSUMPTION or UNKNOWN. UNKNOWN is modelled as 0 and listed, never hidden. **Hosting is never free**: the included site costs compute, edge traffic, logs and support even at 0% custom domains.

## 1. Cost lines (separated)

| Line | Basis | Status |
|---|---|---|
| Registration and renewal | Provider buys and renews by default. If Kiorly ever pays: USD 11.81 per name per year (founder example) | ASSUMPTION, Kiorly-managed registration is a future quote only |
| Custom hostname / tenant fee | CloudFront: 10 tenants free, USD 20 flat for 11-200, USD 0.10 per tenant above 200 (model: 20 + 0.10 x (n-200)). Cloudflare alt.: 100 hostnames free then USD 0.10 | VERIFIED |
| DNS | Route 53 zone USD 0.50/mo + queries | ASSUMPTION |
| TLS automation | ACM public certs: no charge; CloudFront-managed certificate fee not published | UNKNOWN (0) |
| CDN traffic | First 1 TB/mo free (account level, counted once); Egypt/Middle East USD 0.110 per GB next 9 TB; HTTPS requests USD 0.012 per 10,000 after 10M free; Functions USD 0.10 per million | VERIFIED |
| Origin compute | Shared renderer USD 60 base + 25 per 1,000 providers | ASSUMPTION |
| Storage | Public media already in the platform object store: not duplicated here | not allocated |
| Logs and monitoring | USD 15 base + 5 per 1,000 providers | ASSUMPTION |
| Support time | 6 min per custom domain per month at USD 20/h | ASSUMPTION |
| Taxes | Depends on billing entity | UNKNOWN (0) |
| Shared overhead | Platform team, on-call: not allocated here, finance to add | not allocated |
| Huawei Cairo ELB | No published Cairo rate | UNKNOWN |

Traffic assumptions: 3,000 page views per provider per month, 12 requests and 0.9 MB per view. Shared traffic is computed once for the whole fleet (no per-provider double counting); marginal cost of custom domains is the tenant fee, support and registration only, because traffic is the same on a Kiorly subdomain or a custom host.

## 2. Scenarios (USD per month, from the generator)

Full table with 100 / 360 / 1,000 / 10,000 providers x 0 / 20 / 100% adoption x 1 or 2 hostnames: [cost-model/SCENARIOS.generated.md](cost-model/SCENARIOS.generated.md). Headlines:

| Providers | Adoption | Total | Per provider | Add-on revenue (proposed USD 5, Essential only) | Contribution |
|---|---|---|---|---|---|
| 100 | 0% | 79.00 | 0.79 | 0 | -79.00 |
| 360 | 0% | 91.67 | 0.25 | 0 | -91.67 |
| 360 | 20% (72 domains, 1-2 hostnames) | 255.67 | 0.71 | 180.00 to 184.40 | about -75 to -71 |
| 1,000 | 20% (200 domains) | 739.24 | 0.74 | 510.00 to 530.00 | about -229 to -209 |
| 10,000 | 20% (2,000 domains) | 7,833.75 | 0.78 | 5,190 to 5,390 | about -2,644 to -2,444 |
| 10,000 | 100% | 24,633.75 | 2.46 | 25,990 to 26,990 | +1,356 to +2,356 |

Reading: the base fleet cost (compute, traffic, logs) is carried by subscription revenue, not by the add-on; the add-on only covers its own marginal cost. Marginal cost per extra custom-domain customer above 200 tenants is about USD 2.10/month (tenant fee 0.10 + support 2.00) against the proposed USD 5, so USD 2.90/month contribution per adopter before overhead and registration. Support time is the dominant marginal cost; automate verification to lower it. Compute and support are ASSUMPTIONS: replace them with measured values after the TEST rehearsal.

## 3. Founder example, validated

- 360 x 20% = **72 domains, 144 hostnames** with www aliases.
- 100 hostnames included, USD 0.10 per extra hostname: **USD 0** at 72, **USD 4.40** at 144. (Example rule only; the real CloudFront rule bills per tenant, not per hostname.)
- 72 names x USD 11.81 = **USD 850.32 per year**, only if Kiorly pays; default is that providers pay.
- If Kiorly paid for the 72 names, it adds USD 70.86 per month.

## 4. Operator view (specification for the Control Center)

Per site: domain, branch, effective plan, publication, verification, DNS/TLS status, expiring certificates, conflicts, pending actions, errors, last probe, allocated and marginal monthly cost, add-on revenue, contribution, audit. Cost rows read this price file version; each row shows the version id. Not built here (application scope, other lanes).

## 5. Known unknowns

CloudFront-managed certificate fee, Huawei Cairo ELB price and availability, Cloudflare plan fee, taxes, Route 53 current list price, real traffic. Do not quote any total externally until these are filled.
