# Admin runtime and edge design: the first step that removes the G06 coupling (A3a and A5a)

**Revision 2 (27 Dec 2026, new commit after `4ab3c4d0`; the first version stays in git history).** Answers DeepSeek's CHANGES_REQUESTED review at `4ab3c4d0` (F1 to F18) and folds in the A0 inventory (Clinic PR 788, head `9639a98e`, not yet merged) and the E1 backend-components PR 202 (head `5d95d3b2`, open, 0.54.0 provisional). Every changed passage says so; section 8 maps each F-item to the section that closes it or to a reasoned rejection. Where this revision and a revision-1 sentence disagree, revision 2 (the text as it stands now) wins; the revision-1 sentences that were wrong have been corrected in place.

Date: 27 Dec 2026. Design only: no product code, no infrastructure change, no deploy, nothing written to any environment. Phase A3 and A5 of `_docs/separation/ADMIN_CONTROL_CENTER_SEPARATION_PROGRAMME_2026-12-27.md`; input `_docs/admin-separation/G06_ADMIN_502_ROOT_CAUSE_2026-12-27.md` (G06 doc).
Labels: CODE-READ (read in source at the named revision), MEASURED (observed by a request or in recorded evidence), UNVERIFIED (inferred, not observable from here, or proposal that still needs a test). A line in a proposal section is a PROPOSAL unless it carries CODE-READ or MEASURED.
Revisions read (revision 1; revision 2 adds Marketplace `docker-entrypoint.mjs`/`Dockerfile.service` at `44fce9a2`, BC PR 202 head `5d95d3b2`, inventory PR 788 head `9639a98e`, and DeepSeek's cited lines taken as CODE-READ only where re-read below): workspace `kiorly-workspace` origin/main `adeeffc5` (called W below); Marketplace origin/main `44fce9a2` (M); `kiorly-backend-components` origin/main `7e60118` (BC); Marketplace PR 628 (H0c compose guard) head `962ca4dc`, OPEN, NOT merged. The ownership inventory (`ADMIN_OWNERSHIP_INVENTORY_2026-12-27.*`) does not exist on Clinic origin/main yet, so every controller-level statement below is a rule, not a list; the first wave list is produced by the inventory (section 1.4).
The independent private local-only product is out of scope and not mentioned further.

## 0. Summary in ten lines

1. Cause (G06 doc, re-checked): the admin host `/api/*` goes to the one `platform-api` container, role `marketplace` (W `docker-compose.yml:53`, `Caddyfile:113-116`). Admin health lives in that process.
2. Step 1 (A3a): a fourth service role `admin` composed with the same `composeServiceModule()` and the same H0/H0b/H0c mechanism, its own container `platform-admin:4030`, its own image tag `<sha>-admin`, its own release tag `PLATFORM_ADMIN_TAG`, no `depends_on` on `platform-api`. It starts with health, runtime status and dependency report only. Controllers move later, wave by wave, from the inventory.
3. Step 1 (A5a): one additive Caddy branch, flag `KX_ADMIN_SPLIT` (default off), after the provider and kernel blocks and before `@platform`, for the admin service ids only.
4. Marketplace keeps serving every admin route in step 1 (expand). Rollback is flag off plus release (about one release time); no data moves.
5. Admin `ready` = its own database + warmed auth key sets for both issuers + schema gate + flag snapshot state (section 3.2, revised). Dependencies are a separate authenticated report with source, version, freshness; never part of `ready`; no static OK anywhere.
6. Marketplace-owned admin paths while Marketplace is down answer a typed 503 `UPSTREAM_UNAVAILABLE` with `owner: marketplace` (edge interim), not a bare 502.
7. Drill F01 (Marketplace held) and F02 (Admin held) are repeated with a scoped, time-bounded, self-expiring TEST lease, acquired atomically per scope token (section 4.3, revised). Two prerequisites make that possible: Caddy is recreated only when its config changed (today it is recreated on every release), and `--hold` learns `admin`.
8. Independent release of Admin means its own artifact digest and a forward re-pin rollback of that one service. The existing `--rollback` rolls back every service (section 5.3).
9. Not solved by step 1, stated plainly: same database, same codebase and image build, flag-write owner unknown, one TEST host. Those are A4, A3b and A5 rehearsal.
10. Needs the founder: nothing for E0 to E4 on TEST as designed in revision 2 (the lease uses a prefix the checked-in CI role already may write, section 4.3). An own ECR repository, the IAM delta for a dedicated lease prefix, enabling a WAF and creating `kiorly-admin-control-center` are founder-gated (class D or E) and are not started; the retention gate before any wave beyond health (F8) needs one of them or an accepted risk (section 5.4).
11. Revision 2 corrections to revision 1: an unknown or `admin` role at the image entrypoint boots the Marketplace service (fail-open, F1); readiness cannot depend on auth keys that only load on first traffic (F2); the typed 503 must name the real owner (F3); CORS is not admin-only unless the Admin env is trimmed (F4); the lease needed an atomic protocol and a prefix the CI role can reach (F6, F7); skew P16 was impossible as written (F9). Only 18 percent of admin routes are Admin-owned, so the admin host's edge map is mostly other owners (section 1.5).

## 1. Admin service role and container (minimal, no big bang)

### 1.1 What exists and what must change (CODE-READ)

| Fact | Where | Consequence |
|---|---|---|
| `ServiceRole = 'all' \| 'marketplace' \| 'provider'`; `resolveServiceRole` throws for any other value | BC `src/service-profile/service-profile.ts:14-21` | A role `admin` is a BC change (additive, minor): done in BC PR 202 (section 1.5). Revision 1 said "an old pin refuses to boot with `KIORLY_SERVICE_ROLE=admin`, which is fail closed": that is WRONG for the platform image, because the image entrypoint chooses the entry file before BC ever sees the role (next row, F1) |
| Image entrypoint: `MAIN = { marketplace: "main-marketplace.js" }[role] ?? "main.js"` and `main.js` runs `runService('marketplace')`; `void startLocalClamd()` runs unconditionally; `Dockerfile.service` accepts only `SERVICE_ROLE=marketplace` | M `apps/api/docker-entrypoint.mjs:71-74`, `apps/api/Dockerfile.service:9`, `apps/api/docker-clamd.mjs:12-24` (CODE-READ, re-read in revision 2) | Fail-open trap: an image run with `KIORLY_SERVICE_ROLE=admin` (or built with `SERVICE_ROLE=admin` once the Dockerfile allows it) starts the Marketplace service and answers `service: marketplace`. Closed in section 1.2 (entrypoint) |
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
- M: `composeServiceModule(role: 'marketplace' | 'admin', ...)`; `serviceExtras('admin')` = `ServiceHealthModule` (first, as today, so its guard runs before auth), the runtime-status module (new, section 3), the admin readiness module (section 3.2), and nothing else. Revision 2 DROPS `OwnerClientsModule.register`, the provider peer assertion and `SEPARATION_PORT_CALLER` from step 1 (F12): the two runtime GETs need no signed-port client, dependency probes are plain bounded HTTP health GETs to the peers' own `/health/ready` on the compose network (peer URLs `ADMIN_PROBE_<PEER>_URL` in the Admin environment), and a client would only add a boot dependency and a peer-side caller allow-list change (M `service-bootstrap.ts:44-54`, W override `:4` allows only `provider`). Signed-port clients return with the first wave that needs a Marketplace or Provider read, together with the peer URL, shared secret and peer allow-list change in that wave's scope. Not included: `MarketplaceSearchModule`, `payOwnerPort`, `ServicePortsModule` serving. The compose-time check "excluded root still imported" reports at start-up any Nest import that drags one of them in.
- M: `apps/api/src/main-admin.ts` = `runService('admin')`, a copy of the three-line shape of `main-marketplace.ts`, which first asserts `resolveServiceRole()==='admin'` and, after composition, `roleOfContainer(...)==='admin'` before `listen` (fail closed, F1). `bootstrapService` stays one function. Flags (F12): `marketplace-flags-root.ts` hardcodes product `'kiorly'` (`MARKETPLACE_FLAGS_PRODUCT`, lines 7 and 44; no `KIORLY_FLAGS_PRODUCT` is read there, CODE-READ), so Admin gets an explicit `adminServiceRoots(roots)` parameterised by product, its own snapshot cache path, and `serveEffectiveFlags: false` (otherwise `SnapshotFlagsModule` mounts `/flags/effective` in the Admin route table, BC `snapshot-flags.module.ts:55`, CITED from the review, UNVERIFIED by me). What a cold or missing Admin snapshot means on TEST stays AD-4 and probe P11.
- Route-level allow-list guard (F11, section 1.4): module-level zones cannot express "serve only these routes" because one module (for example `OpsController`, 25 routes of five owners) mixes owners. Admin therefore adds ONE app guard, `AdminRouteAllowListGuard`, built on the same pattern as `ServiceRouteGuard` (BC `service-profile.ts:186-196`): any route not in the generated Admin route table answers `404 ROUTE_NOT_SERVED_HERE` before auth. Not a second kernel: same global-guard slot, same error code.
- Controllers registered in step 1 (the first release, E4 in 5.1): health (`live`, `ready`, `service`), `admin/runtime/status` and `admin/runtime/dependencies` (new, section 3). Nothing else. This is deliberately the smallest set that makes `health/*` and the console shell's first call independent of Marketplace.
- Controllers registered in later waves: only routes of class ADMIN_OWNED in the inventory JSON (202 today), further filtered by (1) no Marketplace-owned table or Prisma delegate on the route's path, (2) the controller's Nest import graph does not reach `MarketplaceOwnedAccess`, the customer-success ports or `GrowthOpsModule` (the in-process cycle of section 1.5; a route that needs them waits for A1), (3) no money movement and no launch-locked or MFA-gated flag in the wave, (4) no `TEMPORARY_COMPATIBILITY` facade route. A route owned by Marketplace, Provider, Pay, Passport or Platform never moves into Admin: it stays with its owner and Admin reaches it through a signed port or a contract (A1), never by importing its module.
- SHARED roots Admin loads: SHARED set minus an exclusion list found by measurement (the E1 spec prints the loaded roots and routes of the `admin` composition; target: the route table of the Admin process equals the admin allow-list plus health, everything else answers `404 ROUTE_NOT_SERVED_HERE` through the existing `ServiceRouteGuard`, BC `service-profile.ts:186-196`). The measured number replaces this sentence before E4.

Entrypoint and image (F1, CODE-READ then PROPOSAL; blocks E3)
- `Dockerfile.service:9` currently exits unless `SERVICE_ROLE=marketplace`; its own header says the provider image is built in `kiorly-provider-services`, and the `SERVICE_ROLE=provider` step at M `deploy-kx-test-services.yml:116-128` contradicts it. Revision 1 cited that step as precedent: withdrawn. Allow `admin` in the case statement and add one explicit `<sha>-admin` build step; do not copy the stale provider step.
- `docker-entrypoint.mjs`: map `{ marketplace: 'main-marketplace.js', admin: 'main-admin.js' }`; an EMPTY role keeps today's meaning (the monolith `main.js`, unchanged); a NON-EMPTY unknown role exits 1 with a named error instead of falling through to `main.js`. Skip `startLocalClamd()` when the role is `admin` (Admin stores no files in step 1); the 256m figure is re-measured without clamd (R12). Role names are compared after trim and lower-case, as today (`:73`).
- Boot test (new, E3 gate): run the real built image through the real entrypoint with `KIORLY_SERVICE_ROLE=admin`, assert `/api/v1/health/service` says `service: admin`, no Marketplace-only route answers 200, no clamd process starts; run it with a bad role and assert exit 1; run the `marketplace` image and assert unchanged output. This is also drill row P22.

Container (W compose, PROPOSAL, mirrors the provider block `docker-compose.yml:94-120`)
```yaml
  platform-admin:
    profiles: [admin]
    image: ${KX_REGISTRY}/platform:${PLATFORM_ADMIN_TAG:-unset}      # step 1: tag <sha>-admin in the existing repository; an own repository is a later, founder-gated step
    restart: unless-stopped
    scale: ${KX_ADMIN_SCALE:-1}                                       # same pattern as KX_MARKETPLACE_SCALE (docker-compose.yml:51); only ever 0 (hold) or absent
    env_file:
      - /opt/kx/env/admin.env                                         # NEW least-privilege file (F18), rendered by kx-render-env.sh from the same secret store: database URL, OIDC verification settings for both issuers, flag snapshot credentials, the admin origin. NOT platform.env
      - path: /opt/kx/env/admin-database.env                          # dormant optional file, same pattern as provider-database.env (docker-compose.yml:99-103); absent = shared database
        required: false
    environment: { NODE_ENV: production, PORT: "4030", KIORLY_SERVICE_ROLE: admin, JOBS_ENABLED: "false", PRISMA_MIGRATE_ON_BOOT: "false", TRUSTED_PROXY_HOPS: "1", CORS_ORIGINS: "<the canonical admin origin only>", CMS_DAM_MALWARE_MODE: "mock", ADMIN_PROBE_MARKETPLACE_URL: "http://platform-api:4000", ADMIN_PROBE_PROVIDER_URL: "http://platform-provider:4020" }   # CMS_DAM_MALWARE_MODE=mock is belt and braces next to the entrypoint skip; Admin handles no uploads in step 1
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
Secrets and CORS (F4, F18): the shared `platform.env` carries the whole platform secret set and the five URL variables from which `allowedCorsOrigins()` derives extra origins (`WEB_BASE_URL`, `PUBLIC_BASE_URL`, `PUBLIC_APP_URL`, `OPS_BASE_URL`, `APP_WEB_URL`, BC `src/common/security.ts:21-25`, `credentials: true` at `:34-37`, CITED from the review). Revision 2 therefore gives Admin its own env file without those variables and without Marketplace-only secrets (field encryption, partner, payment, webhook), and `main-admin.ts` asserts at boot that `allowedCorsOrigins()` equals exactly the canonical admin origin (fail closed). The legacy admin host serves pages as a 302 to the canonical origin and `/api` as before (W tfvars `:15,20`); it is NOT an allowed CORS origin (a browser reaching it is redirected before any credentialed call). The accepted residual risk until A4: the shared owner database role (the Admin process can read and write every table of the shared database) is recorded as an accepted risk, decision AD-5; if a narrower role is feasible earlier it is named in the E3 PR. A boot test proves Admin starts with only `admin.env` and fails closed on a missing required variable.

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

### 1.4 Where the Admin list comes from (revised, F11)

Revision 1 derived the list from the module-zone table. That is wrong: `ROOT_MODULE_ZONES` maps module classes to zones, not routes to owners, and one module can hold routes of several owners (the `OpsController` facade serves 25 routes of five owners, inventory section 3 row 2). The input is now the inventory's route-level result (`_docs/admin-separation/ADMIN_OWNERSHIP_INVENTORY_2026-12-27.json`, 1,103 admin routes, one class each, generator `scripts/admin-separation/inventory-ops.mjs`): the Admin route table is the set of routes with class `ADMIN_OWNED` (202 today), as method plus path pattern.
- One generator (Marketplace `apps/api/scripts/gen-service-route-map.mjs`, `adminRules` section) turns the Admin route table into (a) the in-process allow-list used by `AdminRouteAllowListGuard` (section 1.2), (b) the Caddy path matchers for `@admin_owned`, and (c) the per-owner matchers used by the typed error (section 2). One source, three outputs, one drift test that fails when any output is stale (the existing route map spec pattern).
- Normalisation function (deterministic, unit tested): literal dots escaped; a path parameter (`:id`, `{id}`) becomes the bounded segment `[^/]+`; every pattern anchored at `^/api/v1/` and closed with `(/.*)?$` only for prefix rules, exact rules end `$`; lower-case literal match (Caddy `path_regexp` is case sensitive and Express routes are matched case-insensitively by default: the contract test asserts the Admin process and the edge agree on `Admin/Runtime`, which must NOT match at the edge and so falls to Marketplace, where it 404s); trailing slash and `//` handling stated per rule.
- Adversarial fixtures in the local contract test: `/admin/runtime/../admin/payments`, `%2e%2e`, `%2f`, encoded dots, uppercase, double slash, a prefix that is a string prefix of another (`admin/runtime` vs `admin/runtime-x`), a prefix containing `.`.
- Rough size of the SPA surface (inventory, MEASURED by the A0 script): 522 distinct endpoints, of which 49 Admin-owned. Note the admin host path map therefore routes most console traffic to other owners (section 1.5).

### 1.5 What the A0 inventory changes (PR 788 head `9639a98e`, MEASURED by its generator; PR not merged, so the JSON path is the one on that branch)

| Fact | Consequence for this design |
|---|---|
| The Ops and Enterprise-Ops backend lives in `kiorly-backend-components` at the Marketplace pin `75e4728b`, not in Marketplace; Marketplace only mounts `OpsModule`, `OpsSafetyConsolePresenceModule`, `EnterpriseOpsModule` (`apps/api/src/app.module.ts:25,30,87`) | Zone assignment is a BC consumer input (`module-zones.json`, supplied by Marketplace for the pinned BC) and the ADMIN roots are BC modules. E2 therefore touches both repositories and the pin; revision 1 assumed Marketplace-only |
| Only 202 of 1,103 admin API routes (18 percent) are Admin-owned (ops 159, enterprise-ops 33, help 10); Marketplace 507, Platform 158, Pay 112, Passport 93, facade (temporary compatibility) 25, Provider 5, product 1 | The admin host's edge map is mostly other owners: Admin is the minority owner behind its own host. The edge needs one owner rule per owner (inventory section 6 item 5) or an Admin BFF; revision 2 builds the typed-error owner label from that (section 2). Wave 1 is small by nature |
| Admin and Marketplace import each other in process: `GrowthOpsModule` imports `OpsModule`; 34 imports of Ops barrels in 18 Marketplace files; Ops services inject Marketplace-owned ports | A prohibited synchronous cycle. Consequence for step 1: Admin must not mount any module that injects those ports; wave filter 2 (section 1.2) rejects any controller whose Nest import graph reaches `MarketplaceOwnedAccess` or the growth modules. Cycle removal is A1 and precedes any wave that needs it |
| 64 models touched: 35 Admin-owned, 9 Passport, 9 Pay, 9 Platform, 1 Marketplace, 1 Provider; 13 need an owner decision (CMS, support ticket, dashboard layout, staff roster, role and seat workflow tables, commission claim/accrual); 7 need a contract (`AuditLog`, `OutboxEvent`, `AuthSession`, `PatientProfile`, `DataRequest`, `AccountSanction`, `ConductReport`) | Step 1 touches none. A4 (own database) cannot start for the 13; the dormant `admin-database.env` stays dormant. `AuditLog` writes from Admin (24 files) need the audit-writer contract before any Admin write route moves |
| 25 `TEMPORARY_COMPATIBILITY` facade routes of `OpsController` | Never allow-listed for Admin; they stay with the facade until A6 |
| Admin has no runtime of its own; SPA is built and synced by the Marketplace deploy workflow; 71 SPA endpoints are already routed to Provider by an edge path table | Confirms G06; the Provider family stays first in Caddy order (section 1.3 rows 1 and 2) |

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
		health_uri /api/v1/health/live          # F15: the EDGE asks only "is the process alive?"; readiness stays the application's typed answer (NOT_READY, AUTH_UNAVAILABLE) so a live-but-not-ready Admin still gets traffic and explains itself. UNVERIFIED Caddy semantics until the contract test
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
		header >Cache-Control "private, no-store"      # F13: ">" OVERRIDES any app value (the app sets it only under /api/v1/admin/ and lets handlers replace it, BC src/common/security.ts:58-60); Admin-owned responses are never cacheable. Deliberate public feeds, if the inventory finds any, are listed in an allow-list matcher that is empty in step 1
		header ?X-Content-Type-Options nosniff
		import upstream_admin platform-admin:4030
	}

# (c) interim typed answer when a path's owner is unreachable at TRANSPORT level (F3). Site level, admin ids only, own flag. This is NOT a general 5xx rewrite:
#     handle_errors runs on errors Caddy itself raises (dial failure, no healthy upstream, timeout); an HTTP 502/503/504 that a REACHABLE upstream returns passes through
#     untouched (UNVERIFIED until the contract test; typed in-process 5xx are the handlers' job: section 3.4). The owner label comes from the SAME generated matchers as routing,
#     most specific first, and there is no label for a path no matcher names ("unknown", never "marketplace" by default).
	handle_errors {
		@admin_typed {
			expression `"{$KX_ADMIN_TYPED_UNAVAILABLE:off}" == "on" && {err.status_code} in [502, 503, 504]`
			header_regexp X-Kx-Service ^(kiorex\.admin|kiorly\.admin)$
			path /api/v1/*
		}
		handle @admin_typed {
			header Content-Type "application/json"
			header Cache-Control "no-store"
			@own_provider { path_regexp own_provider <generated provider matcher, the @provider_split and @provider_split_unresolved lists> }
			respond @own_provider `{"code":"UPSTREAM_UNAVAILABLE","state":"unavailable","owner":"provider","retryable":true}` 503
			@own_admin { path_regexp own_admin <generated @admin_owned matcher> }
			respond @own_admin `{"code":"UPSTREAM_UNAVAILABLE","state":"unavailable","owner":"admin","retryable":true}` 503
			@own_kernel { expression `"{$KX_KERNEL_OWNER_ROUTE:off}" == "on"`
				path_regexp own_kernel <generated kernel-owner matcher> }
			respond @own_kernel `{"code":"UPSTREAM_UNAVAILABLE","state":"unavailable","owner":"platform","retryable":true}` 503
			@own_marketplace { path_regexp own_mp <generated: every path that routes to @platform today, i.e. the complement of the three lists above for the admin ids> }
			respond @own_marketplace `{"code":"UPSTREAM_UNAVAILABLE","state":"unavailable","owner":"marketplace","retryable":true}` 503
			respond `{"code":"UPSTREAM_UNAVAILABLE","state":"unavailable","owner":"unknown","retryable":true}` 503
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
| Health | Caddy active check on `/api/v1/health/live` of the Admin container (F15). The edge never answers a health path itself; the existing `/__health` (Caddy's own, `Caddyfile:32-34`) stays the only edge-synthesised "ok" and is for the container healthcheck only. The application healthcheck of the container itself (compose) stays `/health/ready`, which is separate from the edge check: compose marks the container unhealthy (visible, restart policy) while the edge keeps sending traffic so callers receive the typed `NOT_READY` / `AUTH_UNAVAILABLE` body | CODE-READ + PROPOSAL |
| Rate limits (revised, F5) | TEST position stated honestly: `waf_enabled = false` on TEST (W `envs/test/terraform.tfvars:74`, CITED from the review), so there is NO edge rate rule on TEST today; enabling it is a recurring cost (class E, AD-9) and the rule is per IP across distributions, not per route class. Application layer: BC has only the `PgRateLimiter` class (`src/common/rate-limit.ts:24-44`); it is instantiated by individual services with caller-chosen keys, there is no generic per-route-class guard, no automatic `admin:` prefix, and a database error rejects (the caller decides 429, 503 or 500). Therefore: step 1 (health plus two authenticated GETs) runs with only per-handler limits and no limit on the public health routes, recorded as an accepted limitation; a new deliverable `AdminRouteClassRateLimitGuard` (per-class limits, trusted client address from the Caddy last-entry rule, 429 with `Retry-After`, explicit fail-closed 503 on limiter database error for every write) is a GATE of E5 for any wave containing writes or sign-in; alternatively enabling the WAF first. Stock `caddy:2-alpine` has no rate-limit directive (image per `docker-compose.yml:12`) | CODE-READ + PROPOSAL |
| CORS (revised, F4) | Console is same-origin (G06 doc step 1), so Caddy adds no CORS headers. The Admin process must not inherit the five derived origins: Admin has its own env file, `CORS_ORIGINS` = the canonical admin origin only, and a boot assertion that `allowedCorsOrigins()` equals exactly that (section 1.2). Legacy admin host: not an allowed origin. Negative tests in the matrix (P21) for every derived origin and the legacy host. CORS is browser-side defence only: in-process authorisation stands alone | CODE-READ + PROPOSAL |
| CSP | API responses already carry `X-Content-Type-Options`, `X-Frame-Options: DENY` and `Content-Security-Policy: frame-ancestors 'none'` (BC `security.ts:47-56`). The HTML of the console uses the static-site policy, today Report-Only (W `modules/static_site/aws/main.tf:132-173`, variable doc `variables.tf:48`); moving the admin site to an enforced policy is a measured follow-up (observe violations first), not part of this step | CODE-READ |
| Private caching (revised, F13) | Admin-owned responses get `private, no-store` unconditionally at the edge (`>` override) and the app keeps its own for `/api/v1/admin/`; routes that still go to Marketplace on the admin host keep Marketplace's behaviour until they move (finding F-ADM-1 stands for them: console routes outside `/api/v1/admin/` such as `control-center`, `growth`, `leads` rely on the CDN's CachingDisabled and are listed for the Marketplace owner). Header assertions in the matrix (P20) for routes inside and outside the prefix, including health | CODE-READ + PROPOSAL |
| CDN header | No CDN change in step 1: the header `X-Kx-Service` is set per distribution (W `cdn_api_edge/aws/main.tf:100-103`; static site `api_service`, `static_site/aws/main.tf:253`). The admin host already sends an admin id, so the Caddy branch is enough. A separate id for Admin independent of the Marketplace ids (G06 doc, "Edge" row) is the later dual-accept step 2 and needs `tofu apply`, which is founder-gated (AD-9) | CODE-READ |

Validation before any release: extend the existing local contract test pattern `infra/tofu/deploy/scripts/test-kernel-owner-route.sh` (real Caddyfile in front of stub upstreams, synthetic secret, no cloud) with stub `platform-admin:4030`: flag off x on; admin ids reach the admin stub only for the listed paths; provider and kernel paths never reach it; api-host ids never reach it; the three generated lists are disjoint; `caddy validate` accepts the file (this is where the `health_uri` and `handle_errors` placeholders such as `{err.status_code}` are proved, UNVERIFIED until it runs); a stopped admin stub gives the typed 503 with `owner: admin`, a stopped platform-api stub the typed 503 with `owner: marketplace`. Revision 2 adds: stub `platform-provider:4020` with the provider matchers (F3 provider-down label), a two-value `X-Kx-Service` fixture and mixed-case fixture (F14), and the adversarial paths of section 1.4.

### 2.1 Edge trust and rollback states (F14, F16)
- `X-Kx-Service` is trusted because the CDN sets it as an origin custom header (W `cdn_api_edge/aws/main.tf:100-103`, `static_site/aws/main.tf:247-254`) and Caddy first requires `X-Origin-Secret` (`Caddyfile:36-39`). Revision 1 assumed that a viewer-supplied value cannot survive; that is the workspace dual-accept analysis (`SERVICE_ID_DUAL_ACCEPT_DESIGN.md`) and is UNVERIFIED for every distribution, including any non-AWS CDN module (the portability document says to re-measure). The local contract test injects the header directly and cannot prove it, so real-CDN negative probes are required (P17) and the assumption is carried here with its evidence status instead of being silent. A Host allow-list for the new Admin matchers (the origin request policy forwards the viewer Host, `static_site/aws/main.tf:315` comment) is added as an optional hardening, decision AD-12; the independent Admin CDN id (class D `tofu apply`) is the structural answer and moves earlier if P17 fails on any distribution.
- Two rollback states are asserted, not one (P15a, P15b): typed flag off and split off is byte-identical to today (bare 502 when Marketplace is held); typed flag on and split off answers the typed 503 with `owner: marketplace` for those paths. The E4 gate names which state it restores.

## 3. Health, readiness and dependency health contract (PROPOSAL on a CODE-READ base)

### 3.1 Three questions, three endpoints

| Question | Endpoint | Auth | May contact | Answer |
|---|---|---|---|---|
| Is this process alive? | `GET /api/v1/health/live` | public, minimal | nothing | `{status:'ok'}` produced by the Admin process (existing shared controller, BC `health.controller.ts:18-21`) |
| Can this process serve its own requests? | `GET /api/v1/health/ready` | public minimal; detail only to internal callers (existing rule, `internal-access.ts`) | its own database, its own auth key set, its own flag state. Nothing else | 200 `{status:'ready'}` or 503 `NOT_READY` with a reason code in the internal detail |
| What is this process? | `GET /api/v1/health/service` | public minimal; internal detail unchanged from the BC contract (role, mounted and excluded root counts, peers) | nothing | `{status:'ok', service:'admin', independentReadiness:true}`. Revision 2 (F10): artifact digest, schema versions and key ages are NOT added here; they live only in the authenticated `admin/runtime/status`, because `hasInternalHealthAccess` also admits any private-address caller without a forwarded-for header (BC `src/common/internal-access.ts:28-33`), i.e. any container on the compose network |
| How are my dependencies? | `GET /api/v1/admin/runtime/dependencies` | authenticated, Admin permission `runtime.read` (never public) | nothing at request time: reads the last probe results | table below |
| Which release am I? | `GET /api/v1/admin/runtime/status` | same | nothing | role, artifact identity, uptime, flag snapshot id and age, auth key set age, schema version expected vs seen |

### 3.2 What `ready` means for Admin (revised, F2, F9, F15)

`ready` is true only when all of these hold; each is local to the process:
1. `SELECT 1` on the Admin database handle (existing behaviour, BC `health.controller.ts:37`). While the database is shared this is still the shared database (accepted limit, AD-5).
2. Auth key sets warmed at boot, not on first request. CODE-READ (review, BC `src/auth/token-verifier.ts:18-47`, `auth.module.ts:13`): `JoseTokenVerifier` builds `createRemoteJWKSet` lazily on the first verification, caches keys and falls back to the cached set when a refresh fails; no hard-expiry state exists; `JwtAuthGuard` maps every verification error to `401 INVALID_TOKEN` (`jwt-auth.guard.ts:58-63`). Revision 1 required "auth keys loaded" for readiness while the edge probed readiness and nothing fetched the keys: a fresh container could never become ready (cold-start deadlock). Revision 2 specifies NEW security-boundary work (risk 3, not an extension of existing behaviour): (a) an explicit warm-up at boot for BOTH issuers (`oidcIssuer` and, when configured, `oidcPrivilegedIssuer`) before readiness can be true, with a bounded retry; (b) a background refresh; (c) a key-set state machine `cold -> warm -> stale -> expired`, with a hard expiry after which the keys are refused; (d) a guard mapping that runs BEFORE the generic 401 catch: `expired` or `cold` answers `503 AUTH_UNAVAILABLE` with the issuer named internally; a bad token with warm keys stays `401`. Never degrades to unauthenticated or allow.
3. Schema gate (F9): the highest applied migration the Admin build requires (a constant per build) is present in the database; otherwise `ready` is false with reason `SCHEMA_BEHIND` (internal detail). Startup also fails closed on a missing required relation. This is what makes "Marketplace migrates first" enforceable instead of assumed.
4. Flag snapshot state: a verified snapshot has been loaded once, or the cold-start catalogue defaults apply (unknown keys closed). A stale snapshot does not turn `ready` red; staleness is in `admin/runtime/status`. Whether a cold snapshot counts as ready is AD-4 (proposal: ready, `flags: 'cold'`).
Role scoping (F2): the shared `HealthController` gains an optional `ReadinessCheck[]` provider, empty for every existing role; Admin registers checks 2 and 3 there. Evidence required: byte-equal `/health/ready` and `/health/live` responses for the `marketplace`, `provider` and monolith compositions before and after (the E1/E2 spec pins them).
Never part of `ready`: Marketplace, Provider, Pay, Passport as a live call, Messaging, the control plane as a live call, event infrastructure (the rule the Provider follows, W `docker-compose.yml:108-112`).
Edge versus app (F15): the edge checks only `/health/live`; a live-but-not-ready Admin therefore receives traffic and returns its typed `NOT_READY` / `AUTH_UNAVAILABLE`; the compose container healthcheck uses `/health/ready` (restart and visibility). Operators can tell "process alive, keys expired" from "container gone": the first is an application 503 with its own code, the second is the edge's typed `UPSTREAM_UNAVAILABLE`.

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

### 3.5 Authorisation of the new endpoints (F10)
- `admin/runtime/status` and `admin/runtime/dependencies` are administrative routes under the fail-closed classification: each gets a route key and an entry in the route classification (`SHARED_PREFIXES` or the workspace map, BC `src/auth/admin-route-classification.ts:107-131`), otherwise `JwtAuthGuard.assertWorkspace` answers `403 FORBIDDEN_WORKSPACE` (CITED from the review, `jwt-auth.guard.ts:304-324`). Permission `runtime.read` is added to the role and permission catalogue and assigned to a minimal seat set (platform operations and SRE seats, not every admin seat); the E2 PR lists the seats.
- Negative tests (matrix P19): an admin seat without `runtime.read` gets 403; a patient or product token gets 401 or 403; an unclassified admin path fails closed; the OpenAPI, naming and route-classification gates pass for both routes.
- Detail disclosure: the new sensitive fields are authenticated-only (3.1). The existing private-network rule of `/health/service` internal detail is unchanged and recorded as accepted on TEST (any container on the compose network can read the existing BC fields; nothing new is added there).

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
| P15a | `/api/v1/health/*` on the admin host, typed flag OFF and split OFF (rollback state A) | F01 | 502 | 502, byte-identical to BEFORE |
| P15b | same, typed flag ON and split OFF (rollback state B) | F01 | n/a | 503 typed, `owner: marketplace` |
| P16 | schema and release skew, replaced by the per-direction table of section 5.4 (F9): rows A to D there, each with its expected status; no row says "all pass" | n/a | n/a | per 5.4 |
| P17 | CDN spoof negatives from the api and patient hosts: viewer-supplied `X-Kx-Service: kiorex.admin`, `X-Origin-Secret`, mixed case, duplicated and comma-separated ids; plus the two-value Caddy fixture | none | n/a | never reach the Admin upstream (F14) |
| P18 | Provider held, Marketplace and Admin up: one provider-owned admin path on the admin host | Provider held | 502 | typed 503 with `owner: provider`, never `marketplace` (F3) |
| P19 | authorisation: seat with `runtime.read` 200; admin seat without it 403; patient or product token 401 or 403; unclassified admin path closed (F10) | none | n/a | as listed |
| P20 | header assertions: `Cache-Control` on Admin-owned routes and on health; routes outside `/api/v1/admin/` (F13) | none | n/a | `private, no-store` on Admin-owned |
| P21 | CORS: allowed origin positive; each of the five derived origins and the legacy admin host negative (F4) | none | n/a | negatives refused |
| P22 | wrong-role image: the built `<sha>-admin` image with `KIORLY_SERVICE_ROLE=admin` says `service: admin` and mounts no Marketplace-only route; a bad or empty-but-wrong role exits 1; the marketplace image unchanged (F1) | none | n/a | as listed |
| P23 | cold start: fresh Admin container, no prior traffic, empty key and snapshot caches; time to `ready`, no deadlock (F2) | none | n/a | `ready` within the measured bound |
| P24 | auth key outage: identity provider unreachable past the hard expiry, both issuers; `ready` 503, authenticated routes `503 AUTH_UNAVAILABLE`, `/health/live` 200; recovery without restart (F2, F15) | none | n/a | as listed |
| P25 | database unavailable and schema behind: `NOT_READY` (database), `SCHEMA_BEHIND`, versus `AUTH_UNAVAILABLE` and `UPSTREAM_UNAVAILABLE` are distinguishable by code (F9) | none | n/a | distinct codes |
| P26 | rate limit: burst gives 429 with `Retry-After`; limiter database error gives a fail-closed 503 for writes; absence on public routes documented until the guard or WAF exists (F5) | none | n/a | as listed |
| P27 | lease concurrency: two overlapping creates, a lease created while a release waits on the deploy lock, an expired orphan sweep, rollback and manual-apply paths (F6, F7) | none | n/a | per 4.3 |

Also recorded: Caddy access log with the chosen upstream per request (proves the chain, not only the status), container states and restart counts, `platform-jobs` and every other product unaffected, restore to the baseline on every probe, artifact identities before equal after (or the difference explained by the run).

### 4.3 TEST window lease (revised: atomic per scope token, enforced inside the deploy lock, F6 and F7)

Why the current mechanism is not enough (CODE-READ): releases serialize through one global S3 create-only lock `locks/gha-deploy.lock`, stale after 40 minutes, wait 30 (W `scripts/gha-kx-test-release.sh:37-40`; the create-only form is `--if-none-match "*"`, lines 80-85 per the review), plus workflow groups `kx-test-release` and `deploy-kx-test-platform` (non-cancelling). That lock is held only while a release runs. `kx-deploy.sh` recreates Caddy on every release (`:46-48`), so any release interrupts edge probes; a hold survives releases by design while `docker stop` does not.

Revision 1 failed two ways: leases were separate objects per lease id (two overlapping leases could both be created), and the check ran before waiting for the deploy lock (a release could pass, wait, and then deploy into a drill that started in between); and the checked-in CI role grants S3 only on `releases/*` and the single key `locks/gha-deploy.lock` (W `modules/container_registry/aws/main.tf:93-96`, CITED from the review), so `locks/leases/*` is unreachable.

Protocol (PROPOSAL):
1. Storage that needs NO IAM change: one object per exclusive scope token under `releases/leases/test/<token>` (tokens: `service:<name>`, `edge`, `db:shared`). The prefix is inside the granted `releases/*`; the host reads only `releases/current/` and `releases/previous/` (`kx-deploy.sh:8`) and `deploy.sh` syncs those two subpaths (`:62-69`, `sync_up` on `releases/current/`), so the leases are never synced or deleted by a release. UNVERIFIED that the deployed role equals the checked-in policy and that the drill runner identity may write there; if either fails, the fallback is an explicit IAM statement for a dedicated `locks/leases/*` prefix in E3: a privileged `tofu apply`, class D, which then BLOCKS the lease part of E3 (recorded in 6.2, AD-13). The coordinator decides which path.
2. Acquire all tokens of the scope in deterministic (sorted) order, each with a create-only put; an expired object is replaced only by a conditional delete-then-create on its ETag; any failure releases the tokens already taken and returns CONFLICT immediately (fail, never queue behind a hidden lock). Body: lease id, holder, purpose, `createdAt`, `expiresAt` (at most 45 minutes), plan digest. A scope names services plus `edge` and `db:shared`; no wildcard, `env` is always `test` (pilot and prod refused).
3. Enforcement point is `deploy.sh` itself, immediately before it publishes to `releases/current/` (`sync_up`), so the gha funnel, a local run and `--rollback` all pass the same check. It runs INSIDE the deploy lock: take the lock, read active tokens, and if the release's tag products, hold change, Caddyfile change or rollback intersects an active scope, release the lock and exit 75; the check is the last step before the publish, so no window exists between check and publish. (`kx-deploy.sh` re-applying an already published release on the host cannot be intercepted, because it changes nothing in the release; a manual host-side apply of a different artifact is the residual risk, listed in R7.)
4. Automatic expiry: `expiresAt` is evaluated by every reader (an expired token is void); the drill re-reads its tokens before each phase and runs restore in `finally` and in an `if: always()` workflow step. Holds are bound to a lease: `--hold` on TEST requires a live token for the held service (`deploy.sh:19` already refuses non-TEST). An orphan hold (lease expired, `KX_*_SCALE=0` still in `release.env`) is lifted by the sweep step at the start of every release, which reports `ORPHAN_HOLD_LIFTED`; an optional scheduled workflow runs the same sweep.
5. Not global: disjoint scopes coexist (a Provider drill and a Nursing drill that share neither the edge nor the database token). Every drill touching the edge needs `edge`, and every release changes the Caddyfile bundle unless prerequisite section 5.2 item 7 (recreate Caddy only on content change) is in; so item 7 is a hard prerequisite.
6. Tests (selftest in the existing `*-selftest` style): two simultaneous overlapping acquisitions (exactly one wins), a lease acquired while a release waits on the deploy lock (the release exits 75), expiry sweep, rollback path refused during a lease, scope disjointness.

## 5. Rollback, migration order and deploy workflow needs

### 5.1 Order (expand and contract, additive only, no calendar waits: each gate is a measured criterion)

| Step | Change | Repo | Gate to proceed (measured) | Rollback |
|---|---|---|---|---|
| E0 | Inventory merged (PR 788), route-level generator emits `adminRules` (normalised, one source for routing, in-process allow-list and error owners), disjointness lint, Caddy contract test with admin and provider stubs and the adversarial fixtures. No runtime change | Marketplace, workspace | lint and contract test green; generated outputs equal (drift test) | revert docs/scripts |
| E1 | BC minor, PR 202 (head `5d95d3b2`, 0.54.0 provisional): role `admin`, zone `ADMIN`, module-name table, `PEERS_OF_ROLE`, exclusion owner, optional `DEPENDENCY_ROOTS.admin`; spec pins literal root lists for `marketplace`, `provider`, `all`. Revision 2 adds to its review checklist: `SERVICE_ROLES`, `DEPENDENCY_ROOTS` and UNCLASSIFIED parity (F17, section 5.5), and records that PR 202 does NOT close the entrypoint fail-open (E3) | BC | parity spec red first then green; marketplace and provider composition byte-equal; admin has no ADMIN root until the inventory assigns one | do not bump the pin |
| E2 | BC and Marketplace together (the Ops code is in BC at pin `75e4728b`): `composeServiceModule(role)` widened, role-aware extras, `main-admin.ts` with role assertions, `AdminRouteAllowListGuard`, readiness module (key warm-up for both issuers, state machine, `AUTH_UNAVAILABLE` mapping before the 401 catch, schema gate, optional `ReadinessCheck[]` in the shared health controller), `admin/runtime/*` with route keys, classification and `runtime.read`, least-privilege env and CORS assertion, flags root parameterised by product, OpenAPI export for the admin composition (`declared: true`) | BC + Marketplace | H0c guard green with one call site; admin route table equals allow-list + health; byte-equal `/health/ready` for existing roles; negative auth, CORS and cold-start tests (P19, P21, P23, P24) | revert PRs |
| E3 | Entrypoint (`Dockerfile.service:9`, `docker-entrypoint.mjs:71-74`: admin mapped, unknown role exits 1, no clamd for admin, boot test P22) and workspace: compose `platform-admin` (profile `admin`, dormant), `admin.env` rendering, `deploy.sh` tag key and `--hold admin`, `kx-deploy.sh` profile, host-status allow-list, release-protect services list, caddy block with flags off, lease protocol (5.x, 4.3) in `deploy.sh`, Caddy recreate on change | Marketplace + workspace | `test-deploy-guards.sh`, the Caddy contract test and the lease selftest green; dry-run release shows the tag key; image boot test green; IAM path decided (4.3 item 1) | revert PR |
| E4 | TEST release with `PLATFORM_ADMIN_TAG`, then `KX_ADMIN_SPLIT=on` in a separate release; health and runtime only | workspace + deploy | admin container healthy alone with Marketplace up; P2-P4 return `service: admin`; drill F01 and F02 rows P2-P4, P10, P12, P13, P17 to P25 pass; both rollback states P15a and P15b restore what 2.1 says | `KX_ADMIN_SPLIT=off` + release (Marketplace still serves everything) |
| E5 | Wave n of ADMIN_OWNED routes (filters in 1.2): add routes to `adminRules`, mount in Admin, flag on; one wave per PR. Gates before the FIRST wave: image-retention requirement met (5.4), per-direction compatibility table rows A-D pass (5.4), rate-limit guard or WAF if the wave has writes (section 2), audit-writer contract if the wave writes audit | Marketplace + workspace | per wave: table 5.4 rows green, F01 drill row for that wave green, zero requests for the wave's routes reach `platform-api` in the Caddy log of the run | remove the wave's routes from the list in the SAME release that re-pins the previous Admin tag (5.4) |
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
| 12 | `kx-render-env.sh` | renders per-product env files from the secret store | render `admin.env` (least privilege, F18) and refuse to render the five derived CORS URL variables into it |
| 13 | `Dockerfile.service:9`, `docker-entrypoint.mjs:71-74` | marketplace only; unknown role falls through to the monolith; clamd always starts | section 1.2 entrypoint and image |

### 5.3 Rollback of one service (CODE-READ trap)
`deploy.sh test --rollback` promotes `releases/previous` to current and re-applies the whole release (`deploy.sh:62-69`): it rolls back every service, not one. Single-service rollback therefore is a forward re-pin: `deploy.sh test --tag platform-admin=<previous tag>`, with the previous tag and its digest recorded in the release manifest before the new one is deployed (section 5.2 item 10). The drill records both identities. If ECR tag immutability is not enabled, a tag is not an identity; digest comparison via host status (4.1 item 3) is then the evidence (UNVERIFIED whether the repository is immutable).

Retention and identity (F8, CODE-READ from the review): the `platform` repository is `image_tag_mutability = "MUTABLE"` with a lifecycle rule that keeps only the newest 15 images (`modules/container_registry/aws/main.tf:11,21-30`), and the Provider's sparse tags in that repository were expired one day after release, which is why Provider has its own repository (`envs/test/terraform.tfvars:44-49`). A previous Admin tag is therefore not a durable rollback identity. Requirements before any wave beyond health (E5 gate): every Admin release runs with `protect: true` and the manifest names Admin and its digest (`kx-test-release.yml:27-31`; the protected release repository is created by a founder `tofu apply`, default off, so this is class D unless it already exists, UNVERIFIED); the digest in the manifest, not the tag, is the rollback identity; E4 measures the real lifecycle state. If neither exists, single-service rollback of Admin is limited to the newest 15 images, recorded as an accepted limitation, and E5 does not start.

### 5.4 Compatibility and ordering, per direction (F9; replaces revision 1's P16)

What the code gives us (CODE-READ): `kx-deploy.sh` runs `up -d --wait` for all services (`:45`) and recreates Caddy only afterwards (`:48`), so within one release an Admin that gets a new image is healthy before the new Caddyfile takes effect. `PRISMA_MIGRATE_ON_BOOT` is true only for `platform-api` (`docker-compose.yml:53`), so the Marketplace container owns the schema until A4. Rules: (1) a migration is expand-only and ships in the Marketplace release; (2) the Admin build declares the highest migration it needs and refuses `ready` below it (3.2 item 3); (3) a route prefix is added to the Caddyfile only in a release that also carries an Admin tag that mounts it, and the pair `(prefix, minimum Admin tag)` is part of the release manifest compatibility record (the same gate pattern as `compat_json`, `kx-test-release.yml:43`), so a release that re-pins an older Admin tag while keeping the prefix is refused; (4) rolling Admin back to N-1 is a re-release with the previous tag AND the Caddyfile that lacks the wave-N prefixes, in one release; the removed prefixes return to Marketplace, which still serves them (expand phase).

| Row | Admin | Marketplace | Schema | Expected |
|---|---|---|---|---|
| A | N | N-1 | N-1 (migration N not applied) | `SCHEMA_BEHIND`: Admin `ready` false, typed `NOT_READY`; Caddy keeps routing to the live process which answers that code; no Admin route on a changed schema serves |
| B | N | N | N | all rows P2 to P8 pass |
| C | N-1 | N | N | health, `runtime/status` and wave n-1 routes pass; wave-N prefixes are NOT in the N-1 Caddyfile (rule 3), so they reach Marketplace and pass; `admin/runtime/dependencies` is 404 if it is new in N (typed `ROUTE_NOT_SERVED_HERE`), never an error page |
| D | N-1 | N-1 | N-1 | baseline |
| E | N-1 Admin with the N Caddyfile (a refused release) | any | any | the release is refused by the manifest gate, never deployed; drilled by a dry run |

### 5.5 Role parity measured, not assumed (F17)
`DEPENDENCY_ROOTS` was typed for two roles only and `selectRoots` reads `DEPENDENCY_ROOTS[role]` for every non-monolith role; PR 202 makes an `admin` key optional (absent means none). `keep` also loads every UNCLASSIFIED root in every non-monolith role (BC `service-profile.ts:64`, CITED from the review). So the Admin active root set is SHARED plus ADMIN plus UNCLASSIFIED, minus exclusions. E2 prints that set and the resulting route table; "route table equals allow-list plus health" is only claimed when the UNCLASSIFIED count is zero or each such root is excluded or listed. The E1 spec must also assert `SERVICE_ROLES`, `DEPENDENCY_ROOTS`, module name and peer parity red first.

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
| R7 | Lease enforcement edits the shared publish path (`deploy.sh`, used by every product and by the gha funnel); residual: a host-side manual apply of a different artifact is not interceptable | high (risk 3) | additive, inert without a lease token, selftest in the existing `*-selftest` style, enforcement inside the deploy lock (4.3), one coordinator-granted deploy window | PROPOSAL |
| R8 | Orphan hold after a crashed drill | medium | lease-bound holds, sweep on every release, scheduled sweep | PROPOSAL |
| R9 | Typed edge error could be read as availability or mask a real outage | low | it is an error status with owner and state; never 200; removed when A4 projections exist | PROPOSAL |
| R10 | Auth fail-closed path (key set expiry) is new behaviour in a security boundary | medium (risk 3) | negative tests: expired keys, missing keys, tampered token; reviewed by security | PROPOSAL |
| R11 | H0c guard PR 628 is not merged; the Admin role must follow its one-call-site rule | medium | sequence E2 after 628 merges or rebase on its head and re-run its spec | CODE-READ |
| R12 | Memory on the 4 GB TEST host (override already tight) | low | 256m proposal re-measured at E4 WITHOUT clamd (entrypoint skip); clamd 1280m is the large neighbour (W override `:16`) | UNVERIFIED |
| R13 | Image entrypoint maps an unknown or `admin` role to the Marketplace process (fail-open), starts clamd, and `Dockerfile.service` refuses admin | high (risk 3) | section 1.2 entrypoint rules and boot test P22; E3 gate | CODE-READ |
| R14 | Auth readiness cold-start deadlock and 401-instead-of-503 mapping (F2) | high (risk 3) | warm-up, state machine, guard mapping, edge probe on `/live`, P23 and P24 | CODE-READ (review) + PROPOSAL |
| R15 | Lease not atomic, enforced outside the deploy lock, prefix not reachable by the CI role (F6, F7) | high (risk 3) | 4.3 protocol and IAM decision AD-13 | CODE-READ (review) + PROPOSAL |
| R16 | Only 18 percent of admin routes are Admin-owned and the cycle with Marketplace is in process; wave 1 is small and A1 gates larger waves | medium | section 1.5; wave filters in 1.2 | MEASURED (inventory) |
| R17 | Admin env bag and shared owner database role (F18) | medium | least-privilege `admin.env`; accepted until A4 (AD-5) | PROPOSAL |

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
| AD-12 | Host allow-list on the Admin matchers (the CDN forwards the viewer Host) as hardening for the `X-Kx-Service` trust boundary | Optional, add if P17 or the CDN analysis leaves any doubt; independent Admin CDN id (class D apply) if P17 fails on any distribution | A (hardening); D for the CDN id | none |
| AD-13 | Lease storage: `releases/leases/test/` inside the existing CI grant (no IAM change) versus a dedicated `locks/leases/*` prefix (IAM statement, privileged `tofu apply`) | Start inside the existing grant after a one-line permission check by the coordinator; the dedicated prefix is the clean answer later | A if the existing grant works; D if the IAM statement is needed (blocks the lease part of E3 only) | lease part of E3 |
| AD-14 | Image retention for Admin tags (5.3): protected release repository or own ECR repository | Needed before any wave beyond health; protect manifest on every Admin release | D (privileged apply) and possibly E | E5 (not E0 to E4) |

Revision 2 correction: no class D, E, F or G decision blocks E0 to E4 EXCEPT where AD-13 turns out to need the IAM statement (then the lease part of E3 waits for the founder's authentication, class D); E5 waves are gated by AD-14 and, for writes, by AD-9 or the rate-limit guard. Items that would turn into D, E or G and are NOT started: own ECR repository, protected release repository, IAM statement, WAF enable, CDN id change, repository creation, LIVE.

### 6.3 Who reviews (risk and independence per the V22 governance: the implementing agent is never the only reviewer, review recorded against the exact head SHA)
| Change | Risk | Reviewers (proposal; the coordinator assigns) |
|---|---|---|
| E1 BC role and zone | 3 | DeepSeek and Kimi, both on the exact head; byte-equal composition evidence |
| E2 Marketplace composition, `main-admin.ts`, auth fail-closed (R10) | 3 | one Claude reviewer who is not the author, plus Kimi; security reviewer for auth, CORS, caching headers |
| E3 entrypoint, workspace compose, deploy.sh, kx-deploy.sh, lease, Caddy | 3 | DeepSeek and one Claude reviewer; coordinator grants the single deploy window |
| E4 TEST release and drill evidence | 2 | one independent agent re-derives the matrix results from the raw evidence rows |
| E5 waves | 2 each, 3 if a wave contains writes or money | per wave as above; Pay-owned or Passport-owned paths never in a wave |
| This revision 2 | docs | DeepSeek (re-review of the F-item responses), Kimi (delta review of risk 3 items), both on the exact commit |
| This design | docs | Kimi delta review requested in the mailbox ANSWER |

## 7. Not done here and open
- No inventory exists on origin/main: wave contents are open (section 1.4).
- No request was sent to any environment while writing this; all MEASURED values are carried from the G06 doc and its recorded evidence.
- Not verified: Caddy syntax of `handle_errors` (including that an upstream HTTP 5xx bypasses it), nested named matchers, `{err.status_code}` in `expression`, `health_uri` marking with `lb_policy first`; real-CDN header-overwrite behaviour for every distribution; the deployed IAM role versus the checked-in policy and the drill runner's S3 rights; live ECR mutability and lifecycle; whether the five derived URL variables are populated in the Admin env; the Admin flag snapshot product; whether `jose`'s stale-cache fallback is acceptable behind the new state machine; any release or apply path other than `gha-kx-test-release.sh`, `deploy.sh`, `kx-deploy.sh`; the Admin memory need; the limiter failure mode; the PR 788 inventory is not merged. Items the review resolved as CODE-READ (WAF off on TEST, ECR mutable and 15-image lifecycle, entrypoint fail-open) are cited from DeepSeek's reading; the entrypoint, Dockerfile and clamd facts I re-read myself at Marketplace `44fce9a2`.
- This document changes no gate, flag, guard, launch lock or data. Deployment of anything described here is a later, separately authorised step.


## 8. Response to the DeepSeek review at `4ab3c4d0` (F1 to F18)

Status words: CLOSED = the design text now specifies the fix and its test; CLOSED_WITH_GATE = specified, and a named gate must pass before the step it protects; PARTIAL = specified for step 1, remainder deliberately later with the reason; REJECTED_IN_PART = a reasoned disagreement. No finding is rejected outright.

| Finding | Severity | Response | Where |
|---|---|---|---|
| F1 image cannot build, entrypoint boots Marketplace, clamd | HIGH | CLOSED_WITH_GATE. Re-read and confirmed at Marketplace `44fce9a2` (`Dockerfile.service:9`, `docker-entrypoint.mjs:71-74`, `docker-clamd.mjs:12-24`). Admin mapped explicitly, unknown non-empty role exits 1 (empty role stays the monolith, unchanged), no clamd for admin, role assertions in `main-admin.ts`, real-entrypoint boot test; the provider build step is no longer cited as precedent; revision 1's "old pin refuses" claim is corrected. BC PR 202 does not close this (its own text says so); E3 gate | 1.1, 1.2, 5.1 E3, P22, R13 |
| F2 auth readiness deadlock, 401 vs 503 | HIGH | CLOSED_WITH_GATE. Warm-up at boot for both issuers, state machine with hard expiry, guard mapping before the 401 catch, schema and key checks as an optional role-scoped `ReadinessCheck[]` with byte-equal evidence for existing roles, edge probes `/live` not `/ready`; labelled new security-boundary work | 3.2, 5.1 E2, P23, P24, R14 |
| F3 typed 503 mislabels Provider and kernel, transport-only | HIGH | CLOSED. Owner labels generated per owner from the same matchers as routing; "unknown" instead of a default marketplace; the envelope is stated transport-level only; provider-down probe added. A path-level label per owner also reflects the inventory (six owners behind the admin host) | 2, 1.5, P18 |
| F4 CORS wider than claimed | MED-HIGH | CLOSED. Own env file without the five derived URL variables, boot assertion on the computed allow-list, legacy admin host excluded, negative tests | 1.2, 2, P21 |
| F5 rate limits overstated | MED-HIGH | CLOSED (honest position). TEST WAF is off, no generic limiter exists: stated; step 1 accepted without; `AdminRouteClassRateLimitGuard` or WAF is an E5 gate for writes and sign-in; fail-closed DB error | 2, 5.1 E5, AD-9, P26 |
| F6 lease not atomic, race with deploy lock | HIGH | CLOSED. One create-only object per scope token acquired in sorted order with rollback of partial acquisition; enforcement inside the deploy lock at publish time in `deploy.sh`, covering gha, local and `--rollback`; tests listed. Residual: a host-side manual apply of a different artifact cannot be intercepted (R7) | 4.3, P27 |
| F7 IAM has no `locks/leases/*` | HIGH | CLOSED_WITH_GATE. Storage moved inside the already granted `releases/*` prefix (not synced or deleted by releases); if the deployed role differs, the IAM statement is a class D apply that blocks only the lease part of E3 (AD-13); the "no D/E/F/G" statement is corrected | 4.3 item 1, 6.2 |
| F8 mutable, pruned ECR tag | MEDIUM | PARTIAL by design. Requirement stated (protect manifest, digest as identity, retention measured); the protected repository is a founder apply, so it gates E5, not E0 to E4; accepted limit stated until then | 5.3, AD-14 |
| F9 P16 impossible, schema ungated | HIGH | CLOSED. P16 replaced by a per-direction table with expected statuses, migrate-first rule, schema gate in `ready`, manifest pair gate (prefix, minimum Admin tag), rollback as a single release with the matching Caddyfile; compose ordering (`up --wait` before Caddy recreate) cited as CODE-READ | 5.4, 3.2, P25 |
| F10 endpoints outside fail-closed classification; detail readable on compose network | MEDIUM | CLOSED. Route keys, classification, `runtime.read` with minimal seats, negative tests; sensitive fields only in the authenticated status route; existing private-network rule recorded as accepted on TEST | 3.1, 3.5, P19 |
| F11 module zone is not path ownership; raw regex | MEDIUM | CLOSED. Input is the inventory's route-level result; one generator, three outputs, normalisation and escaping function, drift test, adversarial fixtures; in-process route allow-list guard | 1.2, 1.4 |
| F12 compose omits peer settings; flags root hardcodes product | MEDIUM | CLOSED. Signed-port clients and `SEPARATION_PORT_CALLER` dropped from step 1; probes are plain health GETs with explicit URLs; flags root parameterised, own cache, `serveEffectiveFlags: false`; cold snapshot meaning stays AD-4 | 1.2 |
| F13 `?Cache-Control` does not override | LOW-MED | CLOSED for Admin-owned routes (`>` override, header probes). REJECTED_IN_PART: routes still served by Marketplace on the admin host keep Marketplace's behaviour until they move; overriding them at the edge would change another owner's responses, so they are reported to the owner instead | 2, P20 |
| F14 `X-Kx-Service` trust unproven | MEDIUM | CLOSED_WITH_GATE. Assumption now carried with its evidence status; real-CDN negative probes and a two-value fixture; Host allow-list as option AD-12; independent Admin CDN id if P17 fails | 2.1, P17 |
| F15 active check on `/ready` collapses liveness | MEDIUM | CLOSED. Edge probes `/live`; application returns the typed codes; compose healthcheck keeps `/ready`; matrix rows for stale keys, database down, recovery | 2, 3.2, P24, P25 |
| F16 P15 contradicts the typed flag | LOW | CLOSED. Two rollback states A and B asserted | 2.1, P15a, P15b |
| F17 parity misses `DEPENDENCY_ROOTS`, UNCLASSIFIED | LOW-MED | CLOSED_WITH_GATE. Parity list extended; measured Admin root set printed; route-table claim made only when UNCLASSIFIED is zero or listed; BC PR 202's optional `admin` key is acknowledged | 5.5, E1 row |
| F18 full secret bag and shared owner DB role | LOW-MED | PARTIAL. Least-privilege `admin.env` and boot test now; the shared owner database role is an accepted risk until A4 (or a narrower role if feasible earlier, named in the E3 PR) | 1.2, R17, AD-5 |

Extra probes from the review (matrix additions): 1 key outage and recovery P24; 2 database and schema P25; 3 provider held P18; 4 cold start P23; 5 spoof negatives P17; 6 authorisation P19; 7 CORS P21; 8 rate limit P26; 9 lease concurrency P27; 10 wrong-role image P22. Inventory and BC PR 202 facts folded in: 1.5, E1 row, 5.5.
