# G06: why admin health and readiness answered 502 while Marketplace was stopped (A0 task 1)

Date: 27 Dec 2026. Phase A0 of `_docs/separation/ADMIN_CONTROL_CENTER_SEPARATION_PROGRAMME_2026-12-27.md`. Read-only analysis; nothing stopped, restarted, deployed or written to any environment.
Labels: CODE-READ (read in source at the named revision), MEASURED (observed by an actual request or in recorded evidence), UNVERIFIED (inferred or not observable from here).
Revisions read: Marketplace `origin/main` 44fce9a2, platform library `kiorly-backend-components` pinned ref e1b680de (`libs.lock.json`), workspace `main` adeeffc5 (infra), evidence commit workspace 6bbeba2c.

## 1. Answer in one paragraph

Admin has no runtime of its own on TEST. The admin host's `/api/*` is forwarded by the edge to the single `platform-api` container, which runs with `KIORLY_SERVICE_ROLE=marketplace`. Admin health, readiness and almost every admin route are served by that Marketplace process. When it was stopped, Caddy had no upstream and answered 502 for every path that is not on the provider split list. The provider specialties and care types stayed 200 because their paths are on that split list and go to a different container, on the admin host and the api host alike. So 502 is decided by path, not by host, and it is not a dependency failure inside admin code: the process that answers admin health was the process under test. A health-endpoint change cannot fix this, because the endpoint lives in the stopped process.

## 2. Chain: edge, router, process, dependency

| # | Hop | What happens | Evidence | Label |
|---|---|---|---|---|
| 1 | Admin host, static part | The admin web bundle is a static site in object storage behind the CDN; the console calls `/api/v1/...` on its own origin (`baseUrl: window.location.origin`). The static page stayed available (HTTP 200, server `AmazonS3`) | `apps/ops/src/api/client.ts:69,109` (Marketplace); `infra/tofu/modules/static_site`; curl of the admin host root today | CODE-READ + MEASURED |
| 2 | Admin host, `/api/*` | Same distribution proxies `/api/*` to the origin host with headers `X-Origin-Secret` and `X-Kx-Service` (service id of the admin host). The id is a routing label only | `infra/tofu/modules/cdn_api_edge/aws/main.tf:96-103`; `envs/pilot/variables.tf:45` (`api_service`, admin host serves the admin service id) (workspace) | CODE-READ |
| 3 | Edge to router | Caddy `:80` router. Matcher `@platform` accepts the admin ids (`kiorex.admin`, `kiorly.admin`) together with the api and marketplace ids and sends everything to `import upstream platform-api:4000` | `Caddyfile:113-116` (workspace) | CODE-READ |
| 4 | Router rules ahead of it | `@provider_split` (flag `KX_PROVIDER_SPLIT=on` in the TEST override) sends the 85 provider path prefixes to `platform-provider:4020`, for the same admin ids too. `/api/v1/health/*` is not in that list. `@kernel_owner_route` (nine prefixes, default off) also points to `platform-api:4000` | `Caddyfile:51-71,103-110,53`; `compose/test/docker-compose.override.yml:39`; Marketplace `apps/api/boundaries/service-route-map.json` (`providerRules` 85, `kernelOwnerRules` 9) | CODE-READ |
| 5 | Router failure mode | `upstream` snippet is a plain `reverse_proxy` with no fallback and no second target. The file itself says there is no fallback to `platform-api` and an outage answers 502 | `Caddyfile:19-28,48` | CODE-READ |
| 6 | Process | `platform-api` is `KIORLY_SERVICE_ROLE: marketplace`, port 4000, `scale: ${KX_MARKETPLACE_SCALE:-1}` (one instance, `JOBS_ENABLED=false`), image `platform:${PLATFORM_TAG}`. There is no `admin` role, no admin container | `docker-compose.yml:45-64` (workspace); Marketplace `apps/api/src/service-bootstrap.ts:51-97` (the only service entry point: role type is `'marketplace'`) | CODE-READ |
| 7 | App composition | The Marketplace service module is `createServiceModule('marketplace', ...)` = marketplace-zone roots + SHARED platform roots + `ServiceHealthModule`. The admin API controllers are in these modules: about 42 controllers in Marketplace `apps/api/src` and about 48 in the platform library (control center, support, status, policy, reference catalogues, payments admin, messaging channels, and so on) with an `admin` controller prefix. Count is a literal `@Controller('admin...` grep and undercounts prefixed or dynamic controllers | `service-bootstrap.ts:63-65`; `git grep` on both repos | CODE-READ (counts approximate) |
| 8 | Health controllers | `HealthController` (`/health/live`, `/health/ready`) is a SHARED platform module, identical for any role. `ready` runs `SELECT 1` on the process's own database and returns `{status:'ready'}` publicly. `ServiceHealthController` (`/health/service`) reports the role and says explicitly that it never consults a peer | `kiorly-backend-components` `src/health/health.controller.ts:13-44`, `src/service-profile/service-health.ts:9-31` | CODE-READ |
| 9 | Real backend dependency | Admin health depends on exactly one thing: the Marketplace process being up (and its database). There is no admin-to-Marketplace remote call to fail. The admin host `health/service` answers `service: marketplace` | `https://<admin host>/api/v1/health/service` returned `{"status":"ok","service":"marketplace","independentReadiness":true}` on 27 Dec 2026 (non-destructive GET; same body on the api host) | MEASURED |
| 10 | The drill | The probe stopped the `platform-api` container (the Marketplace role). The recorded result: Marketplace health 502, specialties 200, care types 200, restore to 200. The admin 502 is recorded in the agent notes and mailbox for builds 7916e0de and 3799de55 ("admin.test health/ready 502 and api.test health/ready 502") and in the `notes` field of the 7284a705 evidence | workspace `_docs/separation-drills/evidence/G06-business-20261226T225153Z.json`; mailbox `20261223T1845Z...G06-business-rerun-7916e0de-PARTIAL`, `20261224T0045Z...G06-business-3799de55-PARTIAL` | MEASURED (as recorded by the drill agent) |

The 502 itself is produced by Caddy when its upstream is unreachable (UNVERIFIED which exact Caddy error: connection refused or DNS miss for the stopped container; both give 502 with this config).

Two consequences that the programme should keep in view:

- The api host and the admin host behave the same for health because they share the router branch (step 3). Admin independence is not visible through the host name at all today: hostnames select UX only, routing is by path and by a service id the CDN adds.
- With the split flag on, admin-host requests for provider-owned admin paths (for example the `admin/provider-ops`, `admin/onboarding`, `admin/provider-success` families, 18 admin prefixes in the workspace copy of the rule at `Caddyfile:54`) already reach the Provider container and would have kept working. The drill did not probe them (UNVERIFIED). A repeat drill should, because they are the only admin paths that are runtime-independent today.

## 3. What the evidence did not show

- The structured `checks` array of the 7284a705 record contains only the Marketplace health row, not the admin rows; the admin 502 is only in the free-text notes and mailbox (MEASURED by the agent, not reproducible from the JSON). Treat as weak evidence until a drill records each probe as a row with URL, status and response headers.
- The first attempt of that run was interrupted by a deploy that replaced the containers (the evidence says so). The compose file explains why: a plain `docker stop` does not survive a release, `up -d` restarts it; the supported hold is `deploy.sh test --hold marketplace` (`docker-compose.yml:49-52`). A repeat must use the hold or a lease.
- TEST is one EC2 host with one Caddy and one database (Marketplace `Docs/SERVICE_SEPARATION_RUNTIME.md` section 3). The drill therefore tests container independence only, not host, router or database independence.
- Which process serves flag writes and the control plane in TEST is not visible: `marketplace-flags-root.ts` says Marketplace consumes a signed snapshot and the control plane exists only on an "owner process", yet `docker-compose.yml` defines no such service besides `platform-api` and `platform-jobs`, both role marketplace. UNVERIFIED. This decides whether admin flag toggles (a core admin function) work with Marketplace down, and must be answered in A0 inventory.
- Unauthenticated probes of admin-prefixed paths (404 or 401 observed today) cannot tell which upstream answered; use response headers and the Caddy access log (section 5).

## 4. Fix: minimal root-cause fix and the larger work it implies

Minimal root-cause fix (cannot be a health-only change):

1. Give the admin host its own serving process: a service role `admin` (a third entry point beside `marketplace` and `provider`, composed from the admin-owned controller subset and SHARED roots only), its own compose service and port, its own image tag so it releases and rolls back alone, and no `depends_on` on `platform-api` (the Provider already does this, `docker-compose.yml:108-112`).
2. Route by path to it: add an admin branch in Caddy for the admin service ids ahead of `@platform`, listing the admin-owned prefixes plus `/api/v1/health/*` for that host. The default branch for the admin ids must not silently fall back to Marketplace once the owner of a path has moved (same rule as the Provider split, `Caddyfile:48`).
3. Health and readiness come from that process: `live` = process, `ready` = its own database and flag snapshot, as the shared controller already does; dependency health (Marketplace, Provider, Pay, Passport, Messaging) is a separate, labelled report (source, version, freshness, unknown vs unavailable) and never turns admin `ready` red. A static or edge-synthesised OK is forbidden by the programme.

Larger independence work this implies (mapped to programme phases):

| Work | Why | Phase |
|---|---|---|
| Ownership class per admin controller and per module (about 90 literal admin controllers across two repos, plus provider-owned admin paths already split) | A controller classed ADMIN_OWNED moves; MARKETPLACE_OWNED or PROVIDER_OWNED stay with the owner and are reached through a contract | A0 inventory, A1 |
| Contract seams for every admin screen that reads Marketplace data (projection with source, version, freshness, completeness; typed errors for zero, unknown, unavailable, partial, stale, unauthorized) | Admin must render something honest when Marketplace is down instead of a 502 page | A1, A4 |
| Control plane and flags owner: locate the real owner process and decide whether it becomes Admin-owned | Flag administration is the central admin function; today's snapshot design points at an owner process not visible in TEST | A0 then A3 |
| Admin-owned data (`kiorly_admin` candidate) and removal of shared-database reach from the admin process | Process separation on one database still couples failure and release | A4 |
| Edge: admin routing rules generated from a route map owned by the admin repo; no handwritten path copies in the workspace Caddyfile; CDN service id for admin independent from Marketplace ids | Today the path list is generated in Marketplace and copied into workspace by hand | A5 |
| Independent release and rollback of the admin image; contract N and N-1 skew test | Drills F-series | A3, A5 |
| Host-level isolation for the drill (second host or at minimum separate Caddy upstream health) | One host hides router and host failure | A5 rehearsal |

## 5. What a controlled repeat drill must observe

Before the run: a scoped, time-bounded TEST window lease (no concurrent deploy); the Marketplace hold used instead of `docker stop`; recorded initial artifact identities (image tag or digest of each container, Caddy config digest, build id) and the same again after restore; a pre-check that every probe is 200.

Probes, each recorded as its own row (URL, status, `via`/`x-cache` headers, body role, timestamp), run before, during and after, for the admin host and the api host:

| Probe | Expected today (Marketplace stopped) | Expected after the A5 cutover |
|---|---|---|
| `/` static bundle (admin host) | 200 | 200 |
| `/api/v1/health/live`, `/ready`, `/service` (admin host) | 502 (attributable to missing upstream) | 200, body `service: admin` |
| `/api/v1/health/*` (api host) | 502 | 502 (Marketplace still down) |
| Provider split paths (specialties, care types) on both hosts | 200 | 200 |
| One provider-owned admin path with a test admin token (for example under `admin/provider-ops`) on the admin host | expected 200 via Provider (UNVERIFIED, never probed) | 200 |
| One Marketplace-owned admin path with a test token | 502 | typed degraded answer from Admin (source Marketplace, unavailable), not 502 |
| A flag read and a flag toggle by a test admin | 502 or served by the unknown owner process (answer this) | works, audited |
| Reverse drill: Admin stopped, Marketplace up | n/a (no admin process) | api host health 200, Marketplace routes 200, admin host `/api/*` 502 only |

Also capture: Caddy access log lines with chosen upstream per request (proves the chain, not just the status), container state and restart counts, that platform-jobs and other products stayed unaffected, and the restore to 200 on every probe. Interruption by a deploy makes the run PARTIAL and the run is repeated, not reinterpreted. No real data, test credentials only, TEST only.

## 6. Not done here

No change to any code, infrastructure or environment. Inventory of controllers and their ownership classes (A0 deliverable 2) is separate; the counts above are only a literal-prefix grep for orientation.
