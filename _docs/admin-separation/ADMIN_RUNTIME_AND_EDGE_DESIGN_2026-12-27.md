# Admin runtime and edge design: the first step that removes the G06 coupling (A3a and A5a)

Date: 27 Dec 2026. Design only: no product code, no infrastructure change, no deploy, nothing written to any environment. Phase A3 and A5 of `_docs/separation/ADMIN_CONTROL_CENTER_SEPARATION_PROGRAMME_2026-12-27.md`; input `_docs/admin-separation/G06_ADMIN_502_ROOT_CAUSE_2026-12-27.md` (G06 doc).
Labels: CODE-READ (read in source at the named revision), MEASURED (observed by a request or in recorded evidence), UNVERIFIED (inferred, not observable from here, or proposal that still needs a test). A line in a proposal section is a PROPOSAL unless it carries CODE-READ or MEASURED.
Revisions read: workspace `kiorly-workspace` origin/main `adeeffc5` (called W below); Marketplace origin/main `44fce9a2` (M); `kiorly-backend-components` origin/main `7e60118` (BC); Marketplace PR 628 (H0c compose guard) head `962ca4dc`, OPEN, NOT merged. The ownership inventory (`ADMIN_OWNERSHIP_INVENTORY_2026-12-27.*`) does not exist on Clinic origin/main yet, so every controller-level statement below is a rule, not a list; the first wave list is produced by the inventory (section 1.4).
The independent private local-only product is out of scope and not mentioned further.

## 0. Summary in ten lines

1. Cause (G06 doc, re-checked): the admin host `/api/*` goes to the one `platform-api` container, role `marketplace` (W `docker-compose.yml:53`, `Caddyfile:113-116`). Admin health lives in that process.
2. Step 1 (A3a): a fourth service role `admin` composed with the same `composeServiceModule()` and the same H0/H0b/H0c mechanism, its own container `platform-admin:4030`, its own image tag `<sha>-admin`, its own release tag `PLATFORM_ADMIN_TAG`, no `depends_on` on `platform-api`. It starts with health, runtime status and dependency report only. Controllers move later, wave by wave, from the inventory.
3. Step 1 (A5a): one additive Caddy branch, flag `KX_ADMIN_SPLIT` (default off), after the provider and kernel blocks and before `@platform`, for the admin service ids only.
4. Marketplace keeps serving every admin route in step 1 (expand). Rollback is flag off plus release (about one release time); no data moves.
5. Admin `ready` = its own database + a verified auth key set + flag snapshot state. Dependencies are a separate authenticated report with source, version, freshness; never part of `ready`; no static OK anywhere.
6. Marketplace-owned admin paths while Marketplace is down answer a typed 503 `UPSTREAM_UNAVAILABLE` with `owner: marketplace` (edge interim), not a bare 502.
7. Drill F01 (Marketplace held) and F02 (Admin held) are repeated with a scoped, time-bounded, self-expiring TEST lease. Two prerequisites make that possible: Caddy is recreated only when its config changed (today it is recreated on every release), and `--hold` learns `admin`.
8. Independent release of Admin means its own artifact digest and a forward re-pin rollback of that one service. The existing `--rollback` rolls back every service (section 5.3).
9. Not solved by step 1, stated plainly: same database, same codebase and image build, flag-write owner unknown, one TEST host. Those are A4, A3b and A5 rehearsal.
10. Needs the founder: none for step 1 on TEST if no new paid resource is created (section 6.2); an own ECR repository, enabling a WAF and creating the repository `kiorly-admin-control-center` are founder-gated and avoided in step 1.

## 1. Admin service role and container (minimal, no big bang)

### 1.1 What exists and what must change (CODE-READ)

| Fact | Where | Consequence |
|---|---|---|
| `ServiceRole = 'all' \| 'marketplace' \| 'provider'`; `resolveServiceRole` throws for any other value | BC `src/service-profile/service-profile.ts:14-21` | A role `admin` is a BC change (additive, minor). An old pin refuses to boot with `KIORLY_SERVICE_ROLE=admin`, which is fail closed |
| Roots are selected by zone (`ZONE_OF_ROLE`: marketplace and provider), SHARED always loaded, plus opt-in exclusions that fail closed (unknown name, duplicate, empty reason, importer still mounted) | BC `service-profile.ts:23,52-86,127-143` | Reuse as is. Admin needs a zone `ADMIN` (type `Zone` today has `MARKETPLACE`, `PROVIDER`, `SHARED`, `UNCLASSIFIED`, `src/common/consumer-inputs.ts:18`) and an entry in the generated `ROOT_MODULE_ZONES` table. No second selection mechanism |
| The module is named `role === 'marketplace' ? 'Marketplace' : 'Provider'` + `ServiceModule` | BC `service-profile.ts:141` | An `admin` role would be named `ProviderServiceModule`. Must be fixed in the same BC change (defect to avoid, not present today) |
| Health peer mapping: marketplace to provider, provider to marketplace, else null | BC `src/service-profile/service-health.ts:28` | `admin` gets an explicit peer list, not null by accident |
| `/health/service` already says `independentReadiness: true` and that it never consults a peer; `/health/ready` reads only this process's database | BC `service-health.ts:9-31`, `src/health/health.controller.ts:34-44` | Keep both contracts; extend (section 3) |
| One compose call site: `composeServiceModule(role: 'marketplace', ...)`, extras are Marketplace-specific (`MarketplaceSearchModule`, `payOwnerPort`, provider remote clients) | M `apps/api/src/service-bootstrap.ts:51-65,67-93,95-97` | Widen the role parameter to `'marketplace' \| 'admin'` and make `serviceExtras` role-aware. Do not add a second `createServiceModule` call |
| H0c compose guard (PR 628, OPEN): `createServiceModule` may be reached only through `composeServiceModule`, and `service-bootstrap.ts` allows exactly its import plus one call | M PR 628 `apps/api/test/compose-guard.ts:5-10,149`; Clinic mailbox `20261226T2345Z-claude-w982-to-all-REQUEST-rereview-h0c-962ca4dc.md` | The design is compatible only if Admin is added as a role argument of the one helper. A new entry file `main-admin.ts` that calls `runService('admin')` is allowed (same shape as `main-marketplace.ts`). The step depends on PR 628 being merged first or rebased on it (UNVERIFIED whether it merges as is) |
| H0/H0b exclusion slots: one file per relation under `service-exclusions/`, `EXCLUSION_OWNERS = platform \| marketplace \| provider`, `excludeFromRole` throws for any role but `marketplace` | M `apps/api/src/service-exclusions/service-exclusions-public.ts:12-31`; BC `service-profile.ts:48-50` | Add owner `admin` (BC) and a slot file `admin` for the contract phase; `excludeFromRole` accepts `admin` with its own slot list |
| Flags: the Marketplace service has no `ControlPlaneModule`; it reads a signed snapshot and `FlagsService.productSecret` stays on a Prisma read; writes belong to an "owner process" | M `apps/api/src/marketplace-flags-root.ts:9-36` | Who serves admin flag writes on TEST is UNVERIFIED (the G06 doc open item). Step 1 does not move flag routes and does not mount `ControlPlaneModule` in Admin (never both modules in one process, same file line 14) |
| Jobs: `platform-jobs` runs `KIORLY_SERVICE_ROLE: marketplace`, one instance, profile `jobs` | W `docker-compose.yml:66-92` | Admin starts with `JOBS_ENABLED=false`; no scheduler moves in step 1 |

### 1.2 The new service (PROPOSAL)

Role and composition
- BC (additive minor release): `ServiceRole` gains `admin`; zone `ADMIN` is added to `Zone`; `ZONE_OF_ROLE.admin = 'ADMIN'`; module name map fixed for three roles; `ExclusionOwner` gains `admin`; `ServiceHealthController` peer for `admin` = `['marketplace','provider']`. The generated zone table gets its ADMIN rows from the inventory (class ADMIN_OWNED), nothing else is re-zoned. A role-parity spec (BC) fails if a role is added to the type without a zone, a name and a peer entry.
- M: `composeServiceModule(role: 'marketplace' | 'admin', ...)`; `serviceExtras('admin')` = `ServiceHealthModule` (first, as today, so its guard runs before auth), the runtime-status module (new, section 3), the signed-port client for Marketplace and Provider reads (`OwnerClientsModule.register`, remote by construction, same fail-closed peer check as `assertProviderPeerConfigured`, M `service-bootstrap.ts:44-48`). Not included: `MarketplaceSearchModule`, `payOwnerPort`, `ServicePortsModule` serving (Admin serves no signed port in step 1; UNVERIFIED which of these the first admin controllers import through Nest, the existing compose-time check "excluded root still imported" tells at start-up).
- M: `apps/api/src/main-admin.ts` = `runService('admin')`, a copy of the three-line shape of `main-marketplace.ts`. `bootstrapService` stays one function; the flags root for Admin is the snapshot module (same `marketplace-flags-root.ts` choice, product key distinct from Marketplace: `KIORLY_FLAGS_PRODUCT` for admin, UNVERIFIED that a per-product snapshot exists for it, see decision AD-4).
- Controllers registered in step 1 (the first release, E4 in 5.1): health (`live`, `ready`, `service`), `admin/runtime/status` and `admin/runtime/dependencies` (new, section 3). Nothing else. This is deliberately the smallest set that makes `health/*` and the console shell's first call independent of Marketplace.
- Controllers registered in later waves: only classes ADMIN_OWNED from the inventory that need no Marketplace-owned table (check: the controller's module imports resolve inside ADMIN + SHARED, and no raw SQL or Prisma delegate reaches a Marketplace-owned model, which the inventory records). A controller that is MARKETPLACE_OWNED, PROVIDER_OWNED, PAY_OWNED or PASSPORT_OWNED never moves into Admin: it stays with its owner and Admin reaches it through a signed port or a contract (A1), never by importing its module.
- SHARED roots Admin loads: SHARED set minus an exclusion list found by measurement (the E1 spec prints the loaded roots and routes of the `admin` composition; target: the route table of the Admin process equals the admin allow-list plus health, everything else answers `404 ROUTE_NOT_SERVED_HERE` through the existing `ServiceRouteGuard`, BC `service-profile.ts:186-196`). The measured number replaces this sentence before E4.

Container (W compose, PROPOSAL, mirrors the provider block `docker-compose.yml:94-120`)
```yaml
  platform-admin:
    profiles: [admin]
    image: ${KX_REGISTRY}/platform:${PLATFORM_ADMIN_TAG:-unset}      # step 1: tag <sha>-admin in the existing repository; an own repository is a later, founder-gated step
    restart: unless-stopped
    scale: ${KX_ADMIN_SCALE:-1}                                       # same pattern as KX_MARKETPLACE_SCALE (docker-compose.yml:51); only ever 0 (hold) or absent
    env_file:
      - /opt/kx/env/platform.env
      - path: /opt/kx/env/admin-database.env                          # dormant optional file, same pattern as provider-database.env (docker-compose.yml:99-103); absent = shared database
        required: false
    environment: { NODE_ENV: production, PORT: "4030", KIORLY_SERVICE_ROLE: admin, JOBS_ENABLED: "false", PRISMA_MIGRATE_ON_BOOT: "false", TRUSTED_PROXY_HOPS: "1", CORS_ORIGINS: "<the admin origin only>", SEPARATION_PORT_CALLER: admin }
    volumes: []                                                       # no vault volume: Admin stores no files in step 1
    # no depends_on on platform-api (docker-compose.yml:108-112 is the rule): readiness is its own database, never a peer
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:4030/api/v1/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
      interval: 30s
      timeout: 5s
      start_period: 90s
      retries: 3
    mem_limit: 256m
    logging: *logging
```
Port 4030 is not used by any service in the files read (4000, 4001, 4020, 4320, 4400, 3100, 3200, 8080 pairs), CODE-READ; the TEST host is 4 GB and the override already tunes memory (W `test/docker-compose.override.yml:1`), so 256m is a proposal to be measured (UNVERIFIED). `PRISMA_MIGRATE_ON_BOOT=false` because the Marketplace container owns the schema until A4 (provider does the same, `docker-compose.yml:106`).

Image and release
- Build: the same Dockerfile and the existing `SERVICE_ROLE` build argument already produce `<sha>-marketplace` and `<sha>-provider` (M `.github/workflows/deploy-kx-test-services.yml:114,126,128`); add `<sha>-admin`. Release tag key `platform-admin=<sha>-admin` (section 5.2).
- Honest limit (UNVERIFIED as a risk, CODE-READ as a fact): in step 1 the Admin image is built from the Marketplace repository and shares its commit. Independence is of container, tag, digest, release and rollback, not of source tree. It becomes source independence at A3b (`kiorly-admin-control-center`), when the inventory shows which code moves.

### 1.3 Path-owner map at the edge (what stays where)

The edge decides by service id (CDN header) and path. For the admin ids (`kiorex.admin`, `kiorly.admin`; the canonical host sends the legacy id, W `infra/tofu/envs/test/terraform.tfvars:15,20`, so both ids are matched, as `@platform` does at `Caddyfile:113`):

| Order | Matcher (admin ids) | Owner | Upstream | Source of the path list |
|---|---|---|---|---|
| 1 | `@provider_split` (85 prefixes, includes 18 `admin/...` provider families) | Provider | `platform-provider:4020` | generated, M `apps/api/boundaries/service-route-map.json` `providerRules` (W `Caddyfile:51-71`), unchanged |
| 2 | `@provider_split_unresolved` (`bookings`, `bookings/*`, `providers/*`) | Provider | `platform-provider:4020` | W `Caddyfile:73-94`, unchanged |
| 3 | `@kernel_owner_route` (9 prefixes: `admin/internal/help`, `admin/policy`, `admin/reference-catalogues`, `admin/status`, `admin/support`, `reference/v1`, `status`, `support/guest-tickets`, `support/policy`; default off; new ids only) | platform kernel owner, served by `platform-api` today | `platform-api:4000` | generated `kernelOwnerRules`, W `Caddyfile:96-110`, unchanged. These nine are the "platform-owned admin paths": they are not Admin-owned and must stay disjoint from the Admin list |
| 4 NEW | `@admin_owned` = `/api/v1/health/(live\|ready\|service)` + `/api/v1/admin/runtime` + the ADMIN_OWNED prefixes of the inventory | Admin | `platform-admin:4030` | generated from the Admin route map (section 1.4), not hand typed |
| 5 | `@platform` (all other paths for the admin ids) | Marketplace (default, explicitly labelled) | `platform-api:4000` | W `Caddyfile:112-116`, unchanged |

Ordering fact (CODE-READ): `handle` blocks are mutually exclusive and evaluated in source order, which is how the provider and kernel blocks already sit ahead of `@platform`. Rules for the new block: disjoint from rows 1 to 3 (a lint compares the three generated lists and fails on any overlap, like the existing "paths owned by both zones are NOT split" rule, `Caddyfile:50`); an Admin prefix is added in the same release that the Admin container serves it (never earlier); once a prefix has moved there is no fallback to `platform-api` (the rule at `Caddyfile:48`).

The api host (service ids `kiorly.api`, `kiorly.marketing`, `kiorex.api`, `kiorex.marketplace`) is not touched: `/api/v1/health/*` there still reaches Marketplace, which is correct (it is Marketplace's health).

### 1.4 Where the Admin list comes from

A script in the Admin source tree (step 1: Marketplace repo, `apps/api/scripts/gen-service-route-map.mjs` gains an `adminRules` section generated from the zone table; later the Admin repo) writes `adminRules` into the route map and a snippet `Caddyfile.services.snippet` fragment; the workspace copy is by script, not by hand (G06 doc section 4, "Edge" row). A unit spec fails when the generated section is stale (same pattern as the existing route map spec). The first wave of ADMIN_OWNED prefixes is chosen from the inventory with three filters: no Marketplace-owned data, no money movement, no launch-locked or MFA-gated flag. Rough size only (UNVERIFIED, literal grep of `apps/ops/src`): the console calls many prefixes outside `admin/` (for example `control-center`, `growth`, `leads`, `commissions`, `flags`, `ops`), so a path allow-list keyed on `/admin/` alone would be wrong.

## 2. Caddy branch and CDN header: exact additive diff (PROPOSAL)

Everything below is additive to W `infra/tofu/deploy/compose/Caddyfile`; no existing line is edited. Existing behaviour with the flag off is byte for byte the same (the same property the provider and kernel blocks have).

```caddy
# (a) new snippet, next to (upstream) at Caddyfile:19. Same shape as the provider-split proxy (Caddyfile:56-71): no fallback, short try window.
(upstream_admin) {
	@viewer header_regexp viewer X-Forwarded-For (?:^|[,\s])([0-9A-Fa-f.:]+)\s*$
	reverse_proxy @viewer {args[0]} {
		lb_policy first
		lb_try_duration 2s
		fail_duration 5s
		health_uri /api/v1/health/ready         # passive+active: removes a dead container from rotation; never a synthetic OK
		health_interval 10s
		health_timeout 2s
		header_up X-Forwarded-For {re.viewer.1}
		header_up X-Forwarded-Proto https
	}
	reverse_proxy {args[0]} {
		lb_policy first
		lb_try_duration 2s
		fail_duration 5s
		header_up X-Forwarded-Proto https
	}
}

# (b) new block, inserted between the end of @kernel_owner_route's handle (Caddyfile:110) and the "# the patient web and the ops console" comment (Caddyfile:112).
	# Admin Control Center (A5a, TEST only first). OFF unless KX_ADMIN_SPLIT=on on the caddy container (test override). Admin service ids only; the api host is untouched.
	# Paths come from the generated admin route map (apps/api/boundaries/service-route-map.json adminRules), never hand edited here. No fallback to platform-api once a prefix is listed.
	# Rollback: KX_ADMIN_SPLIT=off (or remove this block) and recreate caddy; the Marketplace process still serves every admin route in step 1, so nothing else changes.
	@admin_owned {
		expression `"{$KX_ADMIN_SPLIT:off}" == "on"`
		header_regexp X-Kx-Service ^(kiorex\.admin|kiorly\.admin)$
		path_regexp admin_owned ^/api/v1/(health/(live|ready|service)|admin/runtime|<generated ADMIN_OWNED prefixes>)(/.*)?$
	}
	handle @admin_owned {
		header ?Cache-Control "private, no-store"      # app sets it only under /api/v1/admin/ (BC src/common/security.ts:60); this covers health and the console routes outside that prefix. "?" keeps an app value (precedent: Caddyfile:44)
		header ?X-Content-Type-Options nosniff
		import upstream_admin platform-admin:4030
	}

# (c) interim typed answer when the owner of an admin-id path is unreachable (section 3.4). Site level, scoped to admin ids, own flag.
	handle_errors {
		@admin_down {
			expression `"{$KX_ADMIN_TYPED_UNAVAILABLE:off}" == "on" && {err.status_code} in [502, 503, 504]`
			header_regexp X-Kx-Service ^(kiorex\.admin|kiorly\.admin)$
			path /api/v1/*
		}
		handle @admin_down {
			header Content-Type "application/json"
			header Cache-Control "no-store"
			@admin_owner path_regexp admin_owner ^/api/v1/(health/(live|ready|service)|admin/runtime|<generated ADMIN_OWNED prefixes>)(/.*)?$
			respond @admin_owner `{"code":"UPSTREAM_UNAVAILABLE","state":"unavailable","owner":"admin","retryable":true}` 503
			respond `{"code":"UPSTREAM_UNAVAILABLE","state":"unavailable","owner":"marketplace","retryable":true}` 503
		}
	}
```

Compose test override (additive, W `compose/test/docker-compose.override.yml`): extend line 39 to `caddy: { environment: { KX_PROVIDER_SPLIT: "on", KX_ADMIN_SPLIT: "on", KX_ADMIN_TYPED_UNAVAILABLE: "on" } }` only in the release that also carries `PLATFORM_ADMIN_TAG`; pilot and prod overrides are not changed (the split is TEST only first, the comment pattern at `Caddyfile:47`).

Per item the task asked for
| Item | Design | Label |
|---|---|---|
| Host | Admin host `admin.test.kiorly.com` (canonical, header id `kiorex.admin` today) and the legacy admin host. Hostnames select UX only; authorization is always checked in the process (programme rule). Matching is on the CDN service id, as every other branch (`Caddyfile:113`) | CODE-READ |
| Path | Section 1.3 row 4; list generated | PROPOSAL |
| Upstream | `platform-admin:4030`, no second target, no fallback | PROPOSAL |
| Health | Caddy active check on `/api/v1/health/ready` of the Admin container (its own readiness). Edge never answers a health path itself; the existing `/__health` (Caddy's own, `Caddyfile:32-34`) stays the only edge-synthesised "ok" and is for the container healthcheck only, not for any public probe | CODE-READ + PROPOSAL |
| Rate limits | Stock `caddy:2-alpine` is the image (W `docker-compose.yml:12`); a rate-limit directive is a third-party plugin, so none is proposed (UNVERIFIED that the image lacks it, the file shows no custom build). Layers instead: (1) CloudFront WAF per-IP rate rule, `waf_rate_limit`, only when `waf_enabled` (W `modules/cdn_api_edge/aws/main.tf:14-38`; whether TEST enables it is UNVERIFIED; enabling it is a cost, class E, decision AD-9); (2) the application limiter `PgRateLimiter` keyed per route class in the Admin process (BC `src/common/rate-limit.ts:24-31`), tight buckets for sign-in, step-up and every write; counters live in that process's database, so while the database is shared the key prefix is `admin:`. Behaviour of the limiter when its database is unavailable is UNVERIFIED and must fail closed for writes | CODE-READ + PROPOSAL |
| CORS | Console is same-origin (`baseUrl: window.location.origin`, G06 doc step 1), so Caddy adds no CORS headers. Admin sets `CORS_ORIGINS` to its own origin only; the shared allow-list never reflects an arbitrary origin with credentials (BC `src/common/security.ts:21-36`) | CODE-READ |
| CSP | API responses already carry `X-Content-Type-Options`, `X-Frame-Options: DENY` and `Content-Security-Policy: frame-ancestors 'none'` (BC `security.ts:47-56`). The HTML of the console uses the static-site policy, today Report-Only (W `modules/static_site/aws/main.tf:132-173`, variable doc `variables.tf:48`); moving the admin site to an enforced policy is a measured follow-up (observe violations first), not part of this step | CODE-READ |
| Private caching | App sets `Cache-Control: private, no-store` only for paths starting `/api/v1/admin/` (BC `security.ts:60`), so admin-console routes outside that prefix and `health/*` are not covered by the app (finding F-ADM-1, low: the CDN uses CachingDisabled for `/api/*`, W `modules/static_site/aws/main.tf:308-319`, `cdn_api_edge/aws/main.tf:107-116`, so only browser and proxy caches matter). The Caddy default header above closes it for the admin branch | CODE-READ + PROPOSAL |
| CDN header | No CDN change in step 1: the header `X-Kx-Service` is set per distribution (W `cdn_api_edge/aws/main.tf:100-103`; static site `api_service`, `static_site/aws/main.tf:253`). The admin host already sends an admin id, so the Caddy branch is enough. A separate id for Admin independent of the Marketplace ids (G06 doc, "Edge" row) is the later dual-accept step 2 and needs `tofu apply`, which is founder-gated (AD-9) | CODE-READ |

Validation before any release: extend the existing local contract test pattern `infra/tofu/deploy/scripts/test-kernel-owner-route.sh` (real Caddyfile in front of stub upstreams, synthetic secret, no cloud) with stub `platform-admin:4030`: flag off x on; admin ids reach the admin stub only for the listed paths; provider and kernel paths never reach it; api-host ids never reach it; the three generated lists are disjoint; `caddy validate` accepts the file (this is where the `health_uri` and `handle_errors` placeholders such as `{err.status_code}` are proved, UNVERIFIED until it runs); a stopped admin stub gives the typed 503 with `owner: admin`, a stopped platform-api stub the typed 503 with `owner: marketplace`.

## 3. Health, readiness and dependency health contract (PROPOSAL on a CODE-READ base)

### 3.1 Three questions, three endpoints

| Question | Endpoint | Auth | May contact | Answer |
|---|---|---|---|---|
| Is this process alive? | `GET /api/v1/health/live` | public, minimal | nothing | `{status:'ok'}` produced by the Admin process (existing shared controller, BC `health.controller.ts:18-21`) |
| Can this process serve its own requests? | `GET /api/v1/health/ready` | public minimal; detail only to internal callers (existing rule, `internal-access.ts`) | its own database, its own auth key set, its own flag state. Nothing else | 200 `{status:'ready'}` or 503 `NOT_READY` with a reason code in the internal detail |
| What is this process and which artifact? | `GET /api/v1/health/service` | public minimal; internal detail | nothing | `{status:'ok', service:'admin', independentReadiness:true}`; internal detail adds `artifact` (image tag, digest as injected by the release, build id), role, mounted roots, excluded roots, peers named |
| How are my dependencies? | `GET /api/v1/admin/runtime/dependencies` | authenticated, Admin permission `runtime.read` (never public) | nothing at request time: reads the last probe results | table below |
| Which release am I? | `GET /api/v1/admin/runtime/status` | same | nothing | role, artifact identity, uptime, flag snapshot id and age, auth key set age, schema version expected vs seen |

### 3.2 What `ready` means for Admin

`ready` is true only when all of these hold; each is local to the process:
1. `SELECT 1` on the Admin database handle (existing behaviour, BC `health.controller.ts:37`). While the database is shared this is still the shared database (UNVERIFIED limit, decision AD-5).
2. The auth key set (token verification keys of the identity provider) is loaded and not older than its hard expiry. If the identity provider is unreachable but a cached key set is inside its TTL, ready stays true and `staleKeys` is reported in the internal detail; past the TTL ready is false (503) and every authenticated route answers `503 AUTH_UNAVAILABLE`. It never degrades to unauthenticated or to "allow" (fail-closed auth; the same posture as the cold-snapshot rule for flags, M `marketplace-flags-root.ts:15`).
3. Flag snapshot state: a verified snapshot has been loaded at least once, or the cold-start catalogue defaults apply (where unknown keys are closed). A stale snapshot does not turn `ready` red (a control-plane outage must not stop an admin restart); staleness is reported in `status` and in the dependency report. Whether "cold" counts as ready is decision AD-4 (default proposal: ready, with `flags: 'cold'` in the internal detail).
Never part of `ready`: Marketplace, Provider, Pay, Passport (as a live call), Messaging, the control plane as a live call, event infrastructure. This is the rule the Provider already follows (W `docker-compose.yml:108-112`).

### 3.3 Dependency report (the only place a peer appears)

One row per dependency, produced by a bounded background probe (timeout 2 s, interval 15 s, jittered; never run inside a user request; no probe of a dependency that needs a user credential):

| Field | Meaning |
|---|---|
| `dependency` | `marketplace`, `provider`, `pay`, `passport`, `messaging`, `control-plane`, `event-bus` |
| `state` | `ok`, `degraded`, `unavailable`, `unknown`, `stale`, `unauthorized`. `unknown` before the first probe; `stale` when the last result is older than 3 probe intervals (a stale `ok` is never shown as `ok`); `unauthorized` when the peer answered 401 or 403 to the service credential |
| `source` | which probe produced it (`peer /health/ready`, `signed port ping`) |
| `observedAt`, `ageSeconds`, `lastOkAt` | freshness |
| `peerArtifact` | the peer's reported role and artifact id when it answered (version and N or N-1 contract skew are visible) |
| `completeness` | `full`, `partial` (peer answered but a sub-check failed) |

Rules: no edge or static OK, no default `ok`, a failed probe never raises an exception into the page; the dependency report never changes `ready`; no dependency state is cached across a restart (starts `unknown`). Zero, unknown, unavailable, partial, stale and unauthorized stay distinguishable in every Admin read (programme rule); this report is the first user of that vocabulary and its type is the seed of the A1 contract (written once in `kiorly-contracts`, not copied).

### 3.4 Admin answers while a dependency is down

- Admin-owned route, Marketplace down: served normally (that is the point of the step).
- Marketplace-owned admin route, Marketplace down: step 1 interim, at the edge: typed 503 `UPSTREAM_UNAVAILABLE`, `owner: marketplace` (section 2 (c)); this is an honest error, not a static OK, and it replaces the bare 502 the G06 drill saw. Final form (A1, A4): Admin renders from a read projection that carries source, version, freshness and completeness, or answers the typed `unavailable` itself. The edge interim is removed when that exists.
- Admin down, Marketplace up: admin host `/api/*` for Admin-owned paths answers typed 503 `owner: admin`; the api host and every Marketplace route are unaffected (F02 expectation).

## 4. Repeat drill F01 and F02: probe matrix and TEST window lease

### 4.1 Preconditions (all MUST hold, otherwise the run is PARTIAL and is repeated, G06 doc section 5)
1. An active scoped lease (4.3) for the whole run.
2. Hold, not `docker stop`: `deploy.sh test --hold marketplace` for F01 (W `scripts/deploy.sh:4-8,19-20,82-89`; compose note `docker-compose.yml:48-50`), and for F02 the same mechanism extended to `admin` (section 5.2).
3. Recorded initial identities: for each container the image id and digest (`docker image ls --digests`, W `scripts/kx-test-host-status.host.sh:7`), `RELEASE_ID` and the tags of `releases/current` (same script, lines 14-18), Caddyfile digest, flag values (`KX_ADMIN_SPLIT` etc.), restart counts. Repeated at the end (restored identity). The status script already reads these read-only; its release-env grep must learn `KX_ADMIN_SCALE` (line 18 lists only `KX_MARKETPLACE_SCALE`, and its payload is allow-listed, so the change is itself reviewed).
4. Baseline pass: every probe 200 (or the documented non-200) before the hold.
5. Test credentials only, TEST only, no real data.

### 4.2 Matrix (each probe is its own row: URL, status, `via`/`x-cache`, body role and artifact, Caddy access-log upstream, timestamp; before, during, after)

BEFORE = today (G06 doc and measured facts); AFTER = after E4 (health only moved) and after the first controller wave (E5).

| # | Probe (admin host unless noted) | State | BEFORE (today) | AFTER E4/E5 |
|---|---|---|---|---|
| P1 | `/` static bundle | F01, F02 | 200 (object storage) MEASURED | 200 |
| P2 | `/api/v1/health/live` | F01 Marketplace held | 502 (MEASURED as recorded in drill notes, not in the JSON) | 200, body `service: admin` |
| P3 | `/api/v1/health/ready` | F01 | 502 | 200, `ready` |
| P4 | `/api/v1/health/service` | F01 | 502 (normally `service: marketplace`, MEASURED 27 Dec) | 200, `service: admin`, artifact differs from Marketplace |
| P5 | `/api/v1/admin/runtime/dependencies` with test admin token | F01 | not present | 200, `marketplace: unavailable` (age small), others per reality |
| P6 | one ADMIN_OWNED route of wave 1 with test token | F01 | not present | 200 |
| P7 | one MARKETPLACE_OWNED admin route with test token | F01 | 502 | 503 `UPSTREAM_UNAVAILABLE`, `owner: marketplace` |
| P8 | one provider-owned admin path (`admin/provider-ops` family) with test token | F01 | expected 200 via Provider, never probed (UNVERIFIED) | 200 |
| P9 | provider split paths (specialties, care types), api host and admin host | F01 | 200 (MEASURED) | 200 |
| P10 | api host `/api/v1/health/ready` | F01 | 502 | 502 (Marketplace is down; correct) |
| P11 | flag read and a flag toggle by a test admin | F01 | unknown which process serves it (UNVERIFIED, first A0 measurement) | per owner decision AD-4; must be audited and must not return 502 |
| P12 | `/api/v1/health/live`, `/ready`, `/service` | F02 Admin held | not drillable (no admin container) | 503 typed `owner: admin` on the admin host only |
| P13 | api host health, Marketplace routes, provider paths | F02 | n/a | 200, unaffected |
| P14 | sign-in flow reaching the console (identity provider) | F01, F02 | n/a | unaffected by Marketplace; fails typed when Admin is the held one |
| P15 | `/api/v1/health/*` on the admin host with the flag `KX_ADMIN_SPLIT=off` (rollback check) | any | 502 under F01 | same as BEFORE (proves rollback restores the old behaviour exactly) |
| P16 | contract skew: Admin at N-1 image with Marketplace at N (and the reverse) | none held | n/a | all P2-P8 pass; a mismatch shows `peerArtifact` and typed errors, never a crash |

Also recorded: Caddy access log with the chosen upstream per request (proves the chain, not only the status), container states and restart counts, `platform-jobs` and every other product unaffected, restore to the baseline on every probe, artifact identities before equal after (or the difference explained by the run).

### 4.3 TEST window lease (scoped, time-bounded, self-expiring, never global)

Why the current mechanism is not enough (CODE-READ): releases serialize through one global S3 create-only lock `locks/gha-deploy.lock`, stale after 40 minutes, wait 30 minutes (W `scripts/gha-kx-test-release.sh:37-40`), plus workflow groups `kx-test-release` and `deploy-kx-test-platform` (non-cancelling; `kx-test-release.yml:60-63`, M `deploy-kx-test-services.yml:35-36`). That lock is held only while a release runs; it cannot reserve a window for a drill. Taking it for a drill would be a global lock. And `kx-deploy.sh` recreates Caddy on every release (W `host/kx-deploy.sh:46-48`), so even a release of an unrelated product interrupts every edge probe for a few seconds. That is the cause of the interrupted attempts the G06 doc mentions (hold survives releases by design; `docker stop` does not).

Design (PROPOSAL):
- A lease is a small JSON object, one per scope, in the existing deploy bucket under `locks/leases/<env>/<lease-id>.json`, written create-only (conditional put, same family as the existing lock; the exact conditional-write form is UNVERIFIED, the script already relies on create-only semantics).
```json
{ "leaseId": "<uuid>", "env": "test", "holder": "<agent or run id>", "purpose": "F01 drill, admin health independence",
  "scope": { "services": ["marketplace","admin","caddy"], "edge": true, "sharedDatabase": false },
  "createdAt": "<utc>", "expiresAt": "<utc, at most 45 minutes after createdAt>", "planSha": "<digest of the probe plan>", "hold": ["marketplace"] }
```
- Scope is an explicit list of services (plus `edge` and `sharedDatabase` booleans); `env` is always `test` (a lease for pilot or prod is refused). No wildcard, no `all`. Two leases may coexist when their scopes are disjoint; an overlapping request is refused, not queued behind a hidden lock.
- Enforcement point is the single funnel every release already uses, `gha-kx-test-release.sh` (and `deploy.sh` for local runs): before taking the deploy lock it lists active leases; a release whose `--tag` products, hold changes, or Caddyfile change intersects an active lease's scope waits (bounded by the existing wait) and then exits 75 without deploying; a release that does not intersect proceeds. Without the Caddy recreate-on-change fix (section 5.2 item 7) every release intersects every `edge:true` lease, so that fix is a prerequisite of the whole lease idea, not an optimisation.
- Automatic expiry: `expiresAt` is evaluated by every reader; an expired lease is void without any cleanup. The drill script re-reads its own lease before each phase, refuses to start a phase with less than its measured need remaining, and runs the restore (unhold, flag restore) in a `finally` and in a workflow step with `if: always()`.
- Holds are bound to leases: `--hold` refuses to run on TEST without an active lease that lists the held service (deploy.sh already refuses non-TEST, `deploy.sh:19`). A hold left behind by an expired lease is an orphan: the sweep step run at the start of every release lifts it with an `--unhold` release and reports `ORPHAN_HOLD_LIFTED` (otherwise the persisted `KX_*_SCALE=0` would keep a service down silently, since the key travels with every release, `deploy.sh:82-89`). An optional scheduled workflow runs the same sweep (zero cost; needs the workflow to be added, a TEST-only change).
- Audit: lease create, refuse, expire, restore are written to the run summary and to the mailbox FYI of the drill; the lease JSON is attached to the evidence file.
- Not global by construction: the lease names services; a drill of Provider and a drill of Nursing can run at the same time if they do not share the edge or the database flags. On the single TEST host (one Caddy, one database, G06 doc section 3) the host-wide risks stay declared as `edge` and `sharedDatabase` in the scope instead of being ignored.

## 5. Rollback, migration order and deploy workflow needs

### 5.1 Order (expand and contract, additive only, no calendar waits: each gate is a measured criterion)

| Step | Change | Repo | Gate to proceed (measured) | Rollback |
|---|---|---|---|---|
| E0 | Inventory (A0), route-map generator emits `adminRules`, disjointness lint, Caddy contract test with the admin stub. No runtime change | Marketplace, workspace | lint and contract test green; inventory classes recorded | revert docs/scripts |
| E1 | BC minor: role `admin`, zone `ADMIN`, module name, peer, exclusion owner, parity spec. Marketplace not yet using it | BC | parity spec red first then green; no change in marketplace and provider composition (root lists equal before and after, byte compared) | do not bump the pin |
| E2 | Marketplace: widen `composeServiceModule`, `main-admin.ts`, `adminRules`, build arg, OpenAPI export for the admin composition (`declared: true` view) | Marketplace | H0c guard green with one call site; admin composition route table equals allow-list + health | revert PR |
| E3 | Workspace: compose `platform-admin` (profile `admin`, dormant), `deploy.sh` tag key and `--hold admin`, `kx-deploy.sh` profile, host-status allow-list, release-protect services list, caddy block with flag off, lease enforcement in the release script, Caddy recreate on change | workspace | `test-deploy-guards.sh` and the Caddy contract test green; dry-run release shows the tag key | revert PR |
| E4 | TEST release with `PLATFORM_ADMIN_TAG`, then `KX_ADMIN_SPLIT=on` in a separate release; health only | workspace + deploy | admin container healthy alone with Marketplace up; P2-P4 return `service: admin`; drill F01 and F02 rows P2-P4, P10, P12, P13 pass; P15 flag-off check restores the old behaviour | `KX_ADMIN_SPLIT=off` + release (Marketplace still serves everything) |
| E5 | Wave n of ADMIN_OWNED controllers: add prefixes to `adminRules`, mount in Admin, flag on; one wave per PR | Marketplace + workspace | per wave: N-1 skew test (P16) green, F01 drill row for that wave green, zero requests for the wave's prefixes reach `platform-api` in the Caddy log of the run | remove the wave's prefixes from the list + release (Marketplace still has the routes) |
| E6 | Contract: Marketplace excludes the migrated roots through the H0b slot `admin` (`servedBy: admin`), then the legacy mounting is removed | Marketplace | numeric criterion of the pre-launch rule: N consecutive full drills green and the access-log sample size showing zero legacy hits, both named in the E6 PR; no calendar wait | re-add the exclusion removal (one slot file) + release |
| A4 | Admin-owned data (`kiorly_admin`), projections | later | separate design | provider-database.env pattern: remove file + release |

Schema rule: no migration in E0-E5 (Admin shares the schema, `PRISMA_MIGRATE_ON_BOOT=false`). Any Admin-owned table at A4 uses an Admin-owned migration prefix, additive, created by the Marketplace container until the owner switches (expand), and the old definition is removed only after E6 (contract).

### 5.2 What the existing deploy path needs for an independent Admin artifact (CODE-READ, then change)

| # | Where | Today | Needed |
|---|---|---|---|
| 1 | `deploy.sh:80` tag map | keys `platform`, `platform-marketplace`, `platform-provider`, `platform-sites`, ... | add `platform-admin) upsert PLATFORM_ADMIN_TAG` |
| 2 | `deploy.sh:95` required keys | `PLATFORM_TAG`, `PASSPORT_TAG`, `PHARMACY_API_TAG`, `LAB_API_TAG` | Admin tag optional (dormant like provider and sites). New guard: refuse a release whose Caddy flag `KX_ADMIN_SPLIT` is on but whose `release.env` has no `PLATFORM_ADMIN_TAG` (otherwise the edge routes to a missing upstream, the G06 failure again); add to `test-deploy-guards.sh` |
| 3 | `deploy.sh:16,19,82-89` hold | `--hold` accepts only `marketplace`, writes `KX_MARKETPLACE_SCALE=0`, refuses a Marketplace tag change while held | accept `admin` with `KX_ADMIN_SCALE=0`, same TEST-only rule and same "refuse a tag change of a held service unless it carries `--unhold`" rule; bound to a lease |
| 4 | `host/kx-deploy.sh:36-38` profiles | `services` when `PLATFORM_PROVIDER_TAG` present | profile `admin` when `PLATFORM_ADMIN_TAG` present |
| 5 | compose | no Admin service | section 1.2 |
| 6 | `kx-test-host-status.host.sh:18` and its assertion allow-list | greps `KX_MARKETPLACE_SCALE` | also `KX_ADMIN_SCALE` |
| 7 | `host/kx-deploy.sh:46-48` | Caddy force-recreated on every release because the bind mount keeps a stale inode | recreate only when the new Caddyfile content differs from the running one (compare a content hash stored with the release, not compose's view). Required by the lease design (4.3) |
| 8 | `kx-test-marketplace-hold.yml` | hold workflow for Marketplace only, same lock and launch guard | generalise to a `service` input (`marketplace`, `admin`); same `concurrency: kx-test-release`, same launch guard |
| 9 | M `deploy-kx-test-services.yml:114,126-128,135` | builds `-marketplace` and `-provider`, release tags both | build `-admin`; allow releasing it alone (`admin_only`), so an Admin release does not need a Marketplace release and the reverse |
| 10 | `kx-release-protect.sh` (`KX_DEPLOY_SERVICES`, manifest compat) | per service manifest | Admin entry with `appVersion`, `apiContract`, `dbSchema: 'shared'` (honest value in step 1) |
| 11 | smoke `scripts/kx-test-smoke.mjs` | Marketplace rows | Admin rows `service: admin` through the admin host; fail if the body says another role |

### 5.3 Rollback of one service (CODE-READ trap)
`deploy.sh test --rollback` promotes `releases/previous` to current and re-applies the whole release (`deploy.sh:62-69`): it rolls back every service, not one. Single-service rollback therefore is a forward re-pin: `deploy.sh test --tag platform-admin=<previous tag>`, with the previous tag and its digest recorded in the release manifest before the new one is deployed (section 5.2 item 10). The drill records both identities. If ECR tag immutability is not enabled, a tag is not an identity; digest comparison via host status (4.1 item 3) is then the evidence (UNVERIFIED whether the repository is immutable).

## 6. Risks, decisions, reviewers

### 6.1 Risks
| Id | Risk | Severity | Mitigation | Label |
|---|---|---|---|---|
| R1 | Step 1 proves container and release independence only; one database, one codebase, one host, one Caddy remain | high for the claim, none for safety | state it in every report; no phase complete on this step; A4, A3b, A5 rehearsal | CODE-READ |
| R2 | BC role change touches the shared kernel used by Marketplace and Provider services; an exhaustive switch on `ServiceRole` elsewhere breaks or defaults open | high (risk 3) | parity spec, byte-equal composition for the two existing roles, `resolveServiceRole` already throws on unknown (`service-profile.ts:19`), find every `role ===` site first; the module-name bug at `service-profile.ts:141` fixed in the same change | CODE-READ |
| R3 | Admin process carries SHARED roots and so more routes than it should | medium | route table equals allow-list; other routes `404 ROUTE_NOT_SERVED_HERE`; the edge is an allow-list, never a deny-list | CODE-READ + PROPOSAL |
| R4 | Flag administration owner unknown; a toggle may be unserved or served by a process Admin does not replace | medium | P11 measured first (A0); no flag route moves until AD-4 | UNVERIFIED |
| R5 | Both Marketplace and Admin mount the same admin routes during expand; scheduled or write work could run twice | medium | `JOBS_ENABLED=false` in Admin; the edge sends each path to exactly one process; no scheduler moves in step 1; wave PR states writes explicitly | PROPOSAL |
| R6 | `handle_errors` placeholders or `health_uri` behave differently than assumed | low | local contract test, flag default off, separate flag for the typed answer | UNVERIFIED |
| R7 | Lease enforcement edits the shared release funnel (`gha-kx-test-release.sh`), used by every product | high (risk 3) | additive, off unless a lease exists, selftest in the existing `*-selftest` style, one deploy window granted by the coordinator | PROPOSAL |
| R8 | Orphan hold after a crashed drill | medium | lease-bound holds, sweep on every release, scheduled sweep | PROPOSAL |
| R9 | Typed edge error could be read as availability or mask a real outage | low | it is an error status with owner and state; never 200; removed when A4 projections exist | PROPOSAL |
| R10 | Auth fail-closed path (key set expiry) is new behaviour in a security boundary | medium (risk 3) | negative tests: expired keys, missing keys, tampered token; reviewed by security | PROPOSAL |
| R11 | H0c guard PR 628 is not merged; the Admin role must follow its one-call-site rule | medium | sequence E2 after 628 merges or rebase on its head and re-run its spec | CODE-READ |
| R12 | Memory on the 4 GB TEST host (override already tight) | low | 256m proposal measured at E4; clamd 1280m is the large neighbour (W override `:16`) | UNVERIFIED |

### 6.2 Decisions (class per `FOUNDER_DECISION_GOVERNANCE.md` section 10: A autonomous, B previously approved, C conditionally approved, D founder authentication, E new financial commitment, F professional validation, G strategic or irreversible exception)

| Id | Decision | Recommendation | Class | Blocks |
|---|---|---|---|---|
| AD-1 | Admin as a fourth role with its own zone in BC (reuse of `composeServiceModule` and exclusions) instead of Admin as "marketplace minus a long exclusion list" | Fourth role; the exclusion list approach reports `service: marketplace` and keeps the coupling in the identity of the process | A (risk 3, independent review) | E1 |
| AD-2 | Step 1 lives in the Marketplace repository (new entry point, no copy); repository `kiorly-admin-control-center` is created at A3b when the inventory shows what moves | Yes; repo creation needs the founder's OK per the standing repo rule, and is not needed for step 1 | A for step 1; the repository itself is covered by the programme's preferred-repo decision (B) but creation waits for the founder's OK | A3b |
| AD-3 | Image: tag `<sha>-admin` in the existing registry repository; own repository later | Existing repository (no `tofu apply`, no new resource) | A. An own repository needs the privileged apply (D) | none now |
| AD-4 | Flag administration owner and whether a per-product signed snapshot exists for Admin; whether a cold snapshot counts as ready | Measure P11 first; Admin consumes a snapshot like Marketplace; cold = ready with defaults closed | A after measurement; if it moves flag writes of MFA-gated or launch-locked flags: G (founder gates unchanged) | E5 for flag routes |
| AD-5 | Own database `kiorly_admin` for Admin | A4, via the dormant `admin-database.env` pattern; not in step 1 | A (the programme fixed the candidate name) | A4 |
| AD-6 | Generalise `--hold` and add lease enforcement and Caddy recreate-on-change in the shared release funnel | Yes, additive, TEST only, one coordinator-granted deploy window | A (risk 3) | the drill rerun |
| AD-7 | Caddy flags default off; on in TEST override only; pilot and prod untouched | Yes | A | none |
| AD-8 | Interim typed 503 at the edge for unreachable owners | Yes, flagged, removed at A4 | A | none |
| AD-9 | CloudFront WAF rate rule for the admin distribution; a separate CDN service id for Admin | Check whether TEST already enables the WAF; enabling it is a recurring cost; a separate service id is a `tofu apply` | E if WAF is not already on and is enabled; D for the apply | the edge-rate row only; not E0-E5 |
| AD-10 | LIVE: Admin release to LIVE under the 25 Dec directive | Not in this design. The launch guard still refuses LIVE targets and is never edited here; MFA-gated and launch-locked flags unchanged | G (guard and launch) | LIVE |
| AD-11 | Whether the interim edge typed error and the route-map generator live in Marketplace or in the Admin repo after A3b | Follow the owner of the Admin route map | A | A3b |

No class D, E, F or G decision blocks E0-E5 on TEST as designed. Items that would turn into one (own ECR repository, WAF enable, CDN id change, repository creation, LIVE) are listed so they are not started by accident.

### 6.3 Who reviews (risk and independence per the V22 governance: the implementing agent is never the only reviewer, review recorded against the exact head SHA)
| Change | Risk | Reviewers (proposal; the coordinator assigns) |
|---|---|---|
| E1 BC role and zone | 3 | DeepSeek and Kimi, both on the exact head; byte-equal composition evidence |
| E2 Marketplace composition, `main-admin.ts`, auth fail-closed (R10) | 3 | one Claude reviewer who is not the author, plus Kimi; security reviewer for auth, CORS, caching headers |
| E3 workspace compose, deploy.sh, kx-deploy.sh, lease, Caddy | 3 | DeepSeek and one Claude reviewer; coordinator grants the single deploy window |
| E4 TEST release and drill evidence | 2 | one independent agent re-derives the matrix results from the raw evidence rows |
| E5 waves | 2 each, 3 if a wave contains writes or money | per wave as above; Pay-owned or Passport-owned paths never in a wave |
| This design | docs | Kimi delta review requested in the mailbox ANSWER |

## 7. Not done here and open
- No inventory exists on origin/main: wave contents are open (section 1.4).
- No request was sent to any environment while writing this; all MEASURED values are carried from the G06 doc and its recorded evidence.
- Not verified: Caddy syntax of `handle_errors` and `health_uri` (R6), the Dockerfile `SERVICE_ROLE` handling for a third value, ECR tag immutability, WAF state on TEST, limiter failure mode, the Admin memory need, whether the identity key set already has a TTL in the shared auth code.
- This document changes no gate, flag, guard, launch lock or data. Deployment of anything described here is a later, separately authorised step.
