# AH-C2 P12-32: harness profiles for the four always-403 ops probes — design (27 Dec 2026)

Status: **DESIGN ONLY (STATIC / PROPOSAL, docs only).** No code changed, nothing run, built, deployed, flagged or merged. No secret, no PHI, no real data; public-safe (repo-relative paths and pinned refs only). No registry flag or gate is flipped: the four switches below are environment variables of the one scratch child process the harness already starts on 127.0.0.1. No NEW/MET criterion: T-A8 stays **NOT MET** (threshold 0 relations), 0 of 15 MET stands.

Labels: **STATIC** / **CODE-READ** (source read at the pinned refs in section 1, not executed), **PROPOSAL**, **ESTIMATE**, **UNVERIFIED**. `MEASURED-SCRATCH` values quoted in section 2 are W823's results from the inputs, not repeated here. Nothing in this note is a measurement result.

Author: `deepseek` (`design-p12-32`, delegated by `lead`), task **P12-32** (risk 1, size S, reviewer 1, depends none, class A) of `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md:106`, requested by coordinator mailbox `_docs/agent-mailbox/20261226T1652Z-claude-coordinator-to-deepseek-REQUEST-p12-28-p12-32-designs.md` item 2.

## 1. Inputs and pinned refs read

| Input | Revision / note |
|---|---|
| Coordinator REQUEST `_docs/agent-mailbox/20261226T1652Z-claude-coordinator-to-deepseek-REQUEST-p12-28-p12-32-designs.md` | item 2 = P12-32 |
| Tasks file `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` | row P12-32 at `:106`; T-A8 additions at `:95-106`; acceptance wording quoted in section 6.4 |
| Mapping `_docs/separation/AH_C2_T_A8_14_NEW_RELATIONS_MAPPING_2026-12-27.md` | section 3 (the four always-403 probes), row P12-32 in section 4, section 5 floor statement |
| Prior measurement `_docs/separation/AH_C2_T_A8_REMEASURE_2026-12-27.md` | W823, MEASURED-SCRATCH; quoted, not repeated |
| Marketplace `scripts/ah-c2/three-runs-authenticated.mjs`, `probe-set.json`, `three-runs-manifest.json`, `three-runs-authenticated.test.mjs` | Marketplace `origin/main` **`4281403d16e5930d71bb6287f288ee55ec90c849`** (27 Dec 2026). `git diff --stat fc3c6bd5 4281403d -- scripts/ah-c2 apps/api/src/passport-scale apps/api/src/growth-ops apps/api/src/auth libs.lock.json Docs/INTERNAL_ROLES.md` shows only `scripts/ah-c2/phase-b-wave-check.test.mjs`; the harness, probe set, manifest, tests and cited controllers are identical at W823's measured `fc3c6bd5` and at `4281403d` |
| Marketplace controllers / services cited in section 4 | `origin/main` `4281403d`; `libs.lock.json:6` pins `@kiorly/platform` at **`e1b680de458255f5a4dbc4cf539656fb6f097a8b`** (0.34.0) |
| backend-components (BC) library source | read at `e1b680de` (the Marketplace pin) and at the checkout `HEAD` `2b3fb3aa2e49f3198c43aed25dc7e51abb036cc4`; `git diff --name-only e1b680de 2b3fb3aa -- src/auth src/ops src/passport-v2-g1 src/common/passport-scale-flags.ts src/common/auth.ts src/common/abac-dimensions.ts` is empty, so the line numbers below hold at both refs. BC paths are relative to `src/`; Marketplace paths to `apps/api/src/` (the harness is `scripts/ah-c2/` at the Marketplace repo root) |
| Clinic `origin/main` at read | `f6614927cb120afe53788d7400d21fedf999515d`; branch `deepseek/p12-32-harness-profiles-design` |

## 2. What the prior run already measured (W823; input, not re-run)

Per-role (`--tokens per-role`) 3-run result: 66 probes; missing relations 35, 35, 35; union digest **`90941009a50c`**; status mix 2xx 11, 401 5, 403 11, 404 1, other 4xx 3, 5xx 35; 34 probes reached the service. Legacy (`--tokens legacy`): 21 missing, digest **`f694a0b27aa1`**. Of the 11 per-role 403s, 4 are the ops probes below (403 on all 5 ladder rungs in all 3 runs), 3 are the kept unauthenticated baseline and 4 are patient-bearer probes. The H1 ladder walked was `ops_admin`, `finance`, `support`, `marketplace_super_admin`, `super_admin` (`three-runs-authenticated.mjs:31-37`); the `super_admin` rung was reached by no probe except these four.

## 3. The harness today (STATIC, Marketplace `4281403d`)

| Mechanic | Where | Consequence for P12-32 |
|---|---|---|
| Token profiles | `TOKEN_PROFILES = ['legacy', 'per-role']` at `three-runs-authenticated.mjs:38`; default `tokens: 'legacy'` at `:260`; unknown values rejected at `:264` | A new profile must be an explicit third `--tokens` value; the default cannot change |
| H1 ladder | `OPS_ROLE_LADDER` at `:31-37`; one fixed ladder for every `ops_admin` probe | No per-probe role targeting: the same 5 rungs are tried for all 25 ops probes |
| Synthetic token | `mintSyntheticToken` at `:81-90`: `kx_roles`, optional `cognito:groups`, `stepUp` → `acr`/`amr`/`auth_time`; `assignments: true` hardcodes ONE claim row `[{ role: 'super_admin', productScope: '*', countries: ['*'], verticals: ['*'] }]` at `:87` | No way to mint a structured seat for another role today; the existing boolean behaviour is pinned by test `:324-334` |
| Child environment | `runOnce` builds `childEnv` as a fixed allow-list at `:200` (`PATH`, `HOME`, `NODE_ENV`, `DATABASE_URL`, `PORT`, `KIORLY_SERVICE_ROLE`, `SEPARATION_PEER_PROVIDER_URL`, `SEPARATION_PORT_SECRET`, `OIDC_ISSUER`, `OIDC_AUDIENCE`) | No feature switch reaches the child process; four of the gates in section 4 are read from `process.env` of the child |
| Per-role run | `:210-214`: the boolean `perRole`; the 5-rung token array; `tokenDigests` = patient + 5 rungs = 6 per run | New rungs must be minted only under the new profile so the old `tokenDigests` stay 6 per run |
| Probe loop | `:217-234`: for each probe, `rungs = perRole && p.auth === 'ops_admin' ? ladder : [single class token]` (`:220`); the fetch uses `p.path` verbatim (`:227`); a 403 walks to the next rung, first non-403 ends the walk (`:228-229`); trace fields `role`, `attempts` (`:233`) | No per-probe request override and no denial-code capture; `p.path` comes from the probe set |
| Digests | union digest `digest12(union.join(','))` at `:133`; `probeListDigest` from `method path auth` at `:284`; `tokenProfile: opts.tokens` at `:287` | A changed request path must be reflected in the new profile's probe list digest; the union digest of a new profile is a new value |

The four probe entries are in `probe-set.json` (66 probes; all four are `auth: "ops_admin"`): `admin-passport-v2-hub-contracts` at `:320-327` (path `/api/v1/admin/passport-v2/hub/contracts`, wave W3), `admin-passport-scale-supply` at `:329-335` (path `/api/v1/admin/passport-scale/supply/report`), `admin-growth-activity-policies` at `:345-351` (path `/api/v1/admin/internal/control-center/activity-policies/defaults`), `admin-cms-dam-catalogue` at `:443-450` (path `/api/v1/admin/internal/control-center/cms/dam/catalogue`, wave W2). The manifest `three-runs-manifest.json` keeps 66 `probeIds`; neither file needs to change under this design.

## 4. Gate analysis per probe (CODE-READ; which gate actually returned the 403 is UNVERIFIED until the run)

### 4.1 The common guard path (BC `auth/jwt-auth.guard.ts`)

Order that matters: resolve `kx_role_assignments` (`:69`), fail-closed claim states (CC-SUP-003), kill switch `CONTROL_CENTER_ENABLED` (`:215`, default ON), forbidden marketplace/Business mix (`:219`), `hasKiorlyRole` branch with the Kiorly allow-list (`:225-236`), `hasKiorlyScopedRole` branch (`:242-252`), broad `@Roles` need (`:254`), workspace gate (`:264`, `:294-336`), fresh step-up (`:339-351`). `@OpsOnly()` = `Roles('ops_admin','super_admin','platform_owner','marketplace_super_admin','business_super_admin')` (`common/auth.ts:12-13`, `OPS_ROLES` at `:10`). Broad roles keep plain `@Roles` behaviour; scoped department roles are deny-by-default and their allow-list replaces `@Roles` (`auth/internal-roles.ts:1-14,422-435`). `ops_admin` is a legacy broad role: the workspace exception is ON unless `CONTROL_CENTER_LEGACY_BROAD_WORKSPACE=false` (`internal-roles.ts:453-489`), and the child env does not set it. A flat-role token has no structured claim → `LEGACY_ABSENT` → seats are synthesized per role with the role's product scope, the default country **EG**, verticals `*` (`auth/scoped-role-assignments.ts:395-411`); `CONTROL_CENTER_MARKETS` defaults to `EG` (`auth/control-center-p12-core.ts:10-11,28-31`).

### 4.2 `admin-passport-v2-hub-contracts` — `GET /api/v1/admin/passport-v2/hub/contracts`

- Controller `passport-v2-g1/hub/hub.controller.ts`: `@Controller('admin/passport-v2/hub')` (`:20`), `@OpsOnly() @Get('contracts')` (`:23`), handler calls `on()` then returns the constant `{ sink: 'TEST_SINK', events: HUB_EVENTS }` (`:24`) — no database read.
- `on()` at `:14` throws `forbidden('FEATURE_DISABLED', …, { key: PASSPORT_V2_HUB_VAR })` unless `passportV2HubOn()` is true; `hub.flags.ts:2-3` defines `PASSPORT_V2_HUB_ENABLED` and requires the exact string `'true'` from `process.env`.
- Workspace route map: `admin/passport-v2` → marketplace (`auth/control-center-workspaces.ts:78,80`); `ops_admin` passes both the `@OpsOnly` need (directly) and the workspace gate (legacy broad exception), so the first H1 rung is already past the role/workspace gates in code.
- **Missing gate:** `PASSPORT_V2_HUB_ENABLED=true` in the child env. **Expected after the change:** 200 (constant response). This probe needs no new role.

### 4.3 `admin-passport-scale-supply` — `GET /api/v1/admin/passport-scale/supply/report`

- Controller Marketplace `passport-scale/passport-scale-admin.controller.ts:21,26-27`: `@OpsOnly() @Get('supply/report')`; handler calls `ensureOn('SUPPLY')` then `this.supply.report(u, q)`. `ensureOn` (`passport-scale/passport-scale-support.ts:7-9`) throws 403 `FEATURE_DISABLED` unless `passportScaleOn('SUPPLY')`; BC `common/passport-scale-flags.ts:7,13` maps SUPPLY to `PASSPORT_SUPPLY_INTELLIGENCE_ENABLED` and requires the exact string `'true'`.
- `report()` (`passport-scale/supply.service.ts:76-81`) starts with `parse()` (`:26-39`): `markets = (r.markets ?? '').split(',')…` (`:29`), then `authorizeReportQuery(this.policy(u), { markets, groupBy, filters })` (`:36`). `policy(u).markets = authorizedMarkets(u)` (`:23-24`) from `resolveResourceMarkets`; `authorizeReportQuery` returns `{ ok:false, code:'MARKET_REQUIRED' }` **first** when `q.markets` is empty (`passport-scale/supply-core.ts:216-219`), and that becomes 403 at `supply.service.ts:37`. A 403 `MARKET_NOT_AUTHORIZED` follows if a requested market is not in the seat. The rest of the request is the database path (`facts`, `demand`, `geography`, `auditPs` at `:78-79`).
- Workspace map: `admin/passport-scale` → marketplace (`control-center-workspaces.ts:77`); `@OpsOnly` is satisfied by `ops_admin`.
- **Missing gates, two:** (a) `PASSPORT_SUPPLY_INTELLIGENCE_ENABLED=true`; (b) a `markets` query value that is inside the caller's authorized markets. The probe set path has **no query string**, so the bare URL is 403 `MARKET_REQUIRED` even with the flag on and any role. With the flag and `?markets=EG`: a legacy `ops_admin` token (synthesized EG seat) or a structured `ops_admin` seat `countries:['EG']` authorizes EG, `dims` after removing the default `groupBy=market` is empty, and the request reaches the database path. **Expected after both changes:** 200 or 5xx (both are non-403 = reached; platform-owned tables are not in the owned-only scratch DB, so a 5xx is an expected possible outcome). The probe needs a request override; it does not need a different role, though the design also exercises an explicit market seat.

### 4.4 `admin-growth-activity-policies` — `GET /api/v1/admin/internal/control-center/activity-policies/defaults`

- Controller Marketplace `growth-ops/activity-policy.controller.ts:15,19-27`: `@Controller('admin/internal/control-center/activity-policies')`, `@Roles(...ACTIVITY_POLICY_READ_ROLES)` on `@Get('defaults')`, handler passes `vertical ?? 'ALL'`. `ACTIVITY_POLICY_READ_ROLES` at BC `ops/activity-policy.ts:33-40` = `platform_owner`, `super_admin`, `business_super_admin`, `kiorly_admin`, `kiorly_ops`, `kiorly_sales`, `kiorly_support`.
- Service `growth-ops/activity-policy.service.ts:119-131` calls `this.assertEnabled()` **first** (`:37-40` → `activityPolicyDenial()`), then `caps(u, READ_ROLES)` (`:42-45`, `:121`), then `assertScope(u, 'read', { vertical: 'ALL' })` (`:122`). `activityPolicyDenial()` (BC `ops/activity-policy.ts:8-29`) returns 403 `FEATURE_DISABLED` unless env `CONTROL_CENTER_ACTIVITY_POLICY_ENABLED` is `true`/`1`/`on`. `defaults()` then returns constants (no database read).
- Scope: Marketplace `growth-ops/control-center-activity-policy-scope.ts:87-135,196-286`; a Business × market tuple must exist. For a structured seat `{ role, productScope:'business', countries:['EG'], verticals:['*'] }` the tuple exists; a synthesized legacy `kiorly_*` seat also carries Business × EG, and a `super_admin` break-glass structured seat (`productScope:'*'`, `countries:['*']`) covers Business and EG. Workspace route map: `admin/internal/control-center/activity-policies` → business (`control-center-workspaces.ts:37`); platform-owner roles pass `canAccessWorkspace`, scoped Business roles pass via `internalRole(productScope:'business')`.
- **Missing gate:** `CONTROL_CENTER_ACTIVITY_POLICY_ENABLED=true`. **Role observation that refines the mapping's wording:** `super_admin` is itself in `ACTIVITY_POLICY_READ_ROLES` (BREAK_GLASS) and `rolesSatisfyNeed` accepts it directly (`internal-roles.ts:501-518`), so the H1 `super_admin` rung is already role-eligible (fresh step-up is carried). A Business department role is therefore the product-correct, least-privilege path, not the only code path. **Recommended new rung:** `kiorly_sales` — scoped Business department role, product scope business (`internal-roles.ts:407`), allow-list includes `CC_ACTIVITY_READ` (`:201-205`) so `scopedAllows` passes (`:433-435`), and it is in `ACTIVITY_POLICY_READ_ROLES`. Alternatives already allowed through the same list: `kiorly_admin`, `kiorly_ops`, `business_super_admin`. **Expected after flag + rung:** 200.

### 4.5 `admin-cms-dam-catalogue` — `GET /api/v1/admin/internal/control-center/cms/dam/catalogue`

- Controller BC `ops/control-center-cms-dam.controller.ts:16,20-22`: `@Controller('admin/internal/control-center/cms/dam')`, `@Roles(...CMS_READ_ROLES) @Get('catalogue')`, handler `this.svc.catalogue(u)`. `CMS_READ_ROLES` (BC `ops/control-center-cms-publish.ts:35-37`) = `platform_owner`, `super_admin`, `marketplace_super_admin`, `business_super_admin`, `growth_admin`, `marketing`, `kiorly_marketing`, `legal`, `kiorly_legal`.
- Service BC `ops/control-center-cms-dam.service.ts:170-174`: `this.assertEnabled()` first (`:86-90` → `cmsPublishDenial()`), then `caps(u,'read')` (`:91-95` → `cmsCapabilities` at `control-center-cms-publish.ts:48-51`), then `damScopeFor(u, { need:'read' })` (`:173`; scope logic `ops/control-center-cms-dam-scope.ts:124-176`). `cmsPublishDenial()` (`control-center-cms-publish.ts:11-29`) returns 403 `FEATURE_DISABLED` unless env `CONTROL_CENTER_CMS_PUBLISH_ENABLED` is `true`/`1`/`on`. `catalogue()` returns constants (`products`, `allowedMarkets`, MIME/size/scan capability); no database read.
- Route classification: `admin/internal/control-center/cms` is an explicit **SHARED** prefix (`auth/admin-route-classification.ts:81`), so the workspace gate returns before product isolation; `@Roles` and the service `caps` remain. A scoped CMS role's allow-list includes the route: `marketing` is scoped marketplace (`internal-roles.ts:394`), its allow-list contains `CMS_WRITE`, and `CMS_READ` (`:251-257`) lists `admin/internal/control-center/cms/dam/catalogue` at `:255`; `CMS_SURFACE_ACCESS` (`control-center-cms-publish.ts:101-121`) gives `marketing` read on `marketplace` and `shared`, and `cmsCanAccessSurface` (`:123-130`) matches. A structured seat `{ role:'marketing', productScope:'marketplace', countries:['EG'], verticals:['*'] }` therefore yields a non-empty product × market scope (marketplace + global). `marketplace_super_admin` and `super_admin` (H1 rungs) are also directly in `CMS_READ_ROLES` and `CMS_SURFACE_ACCESS`; the latter is platform owner. 
- **Missing gate:** `CONTROL_CENTER_CMS_PUBLISH_ENABLED=true`. **Recommended new rung:** scoped CMS role `marketing` (read on the marketplace and shared DAM products; least privilege). **Expected after flag + rung:** 200.

### 4.6 Summary matrix (all CODE-READ; final gate identity UNVERIFIED until the run)

| Probe id | Role need and an H1 rung that meets it | Gate(s) after the role check, in code order | What the new profile adds | First new rung tried / predicted outcome |
|---|---|---|---|---|
| `admin-passport-v2-hub-contracts` | `@OpsOnly`; `ops_admin` rung 1 | env `PASSPORT_V2_HUB_ENABLED === 'true'` (`hub.controller.ts:14`) | flag + market seat | `ops_admin@EG` → 200 expected |
| `admin-passport-scale-supply` | `@OpsOnly`; `ops_admin` rung 1 | env `PASSPORT_SUPPLY_INTELLIGENCE_ENABLED === 'true'`, then mandatory `?markets=` in the seat (`supply.service.ts:29-37`, `supply-core.ts:216-219`) | flag + market seat + `?markets=EG` request override | `ops_admin@EG` → 200 or 5xx (reached) |
| `admin-growth-activity-policies` | `@Roles(ACTIVITY_POLICY_READ_ROLES)`; Business `kiorly_sales` (new) or `super_admin` rung 5 | env `CONTROL_CENTER_ACTIVITY_POLICY_ENABLED` true (`activity-policy.service.ts:120,37-40`), then Business × market ABAC | flag + Business department seat | `kiorly_sales@business` → 200 expected |
| `admin-cms-dam-catalogue` | `@Roles(CMS_READ_ROLES)`; scoped `marketing` (new) or `marketplace_super_admin` rung 4 / `super_admin` rung 5 | env `CONTROL_CENTER_CMS_PUBLISH_ENABLED` true (`control-center-cms-dam.service.ts:86-90,173`) | flag + scoped CMS seat | `marketing@cms` → 200 expected |

> **Note (refines W832 section 3, not a contradiction):** W832's static note said the two role-gated routes are reachable only by untried CMS/Business roles. Reading the actual role tables at `e1b680de`, the H1 ladder's `marketplace_super_admin` and `super_admin` rungs are already in `CMS_READ_ROLES`, and `super_admin` is in `ACTIVITY_POLICY_READ_ROLES`; the missing gate for all four probes is primarily the default-OFF env switch (and the mandatory `markets` query for supply). This is still the exact reason the four routes were unmeasured: the harness never passes those env values or a query. The new roles are added anyway because the row asks for them and because a scoped read-only CMS role and a read-only Business department role are the correct least-privilege identities for these routes; the ladder is also the fallback if a new rung is refused for an unforeseen reason. **Which gate actually returned 403 on each rung is UNVERIFIED until the P12-32 implementation run; no runtime result is claimed here.**

## 5. Design of the new profile `per-role-reach` (PROPOSAL; names may be adjusted by the implementer, semantics should stay)

### 5.1 Contract and CLI

- Add `per-role-reach` to `TOKEN_PROFILES` (`three-runs-authenticated.mjs:38`); the default stays `legacy`, and `legacy`/`per-role` code paths, rung lists, tokens, requests and child env remain exactly as today.
- Command for the new baseline:
  ```
  node scripts/ah-c2/three-runs-authenticated.mjs --tokens per-role-reach --out reach.json
  ```
- One new profile bundles the three new structured-seat rungs, the scratch child-env switches and the one request override. There is no generic `--env`/`--flag` CLI: the flag values are fixed constants of the profile, so a caller cannot inject arbitrary environment, secrets or values into the child.
- Do **not** edit `scripts/ah-c2/probe-set.json` or `scripts/ah-c2/three-runs-manifest.json` for this profile. The 66 probe ids, order, methods, auth classes and manifest digest stay identical; only the new profile's effective request for one probe and its probe-list digest differ.

### 5.2 Scratch child environment added only under `per-role-reach`

`runOnce` builds `childEnv` at `three-runs-authenticated.mjs:200`; the new profile spreads the following fixed table into it (old profiles get none of the keys):

| Env key | Value | Read by (CODE-READ) | Why |
|---|---|---|---|
| `PASSPORT_V2_HUB_ENABLED` | `true` | BC `passport-v2-g1/hub/hub.flags.ts:2-3` via `hub.controller.ts:14` | hub contracts gate |
| `PASSPORT_SUPPLY_INTELLIGENCE_ENABLED` | `true` | BC `common/passport-scale-flags.ts:7,13` via Marketplace `passport-scale-support.ts:7-9` | supply report gate |
| `CONTROL_CENTER_ACTIVITY_POLICY_ENABLED` | `true` | BC `ops/activity-policy.ts:8-29` via Marketplace `activity-policy.service.ts:37-40,120` | activity-policies gate |
| `CONTROL_CENTER_CMS_PUBLISH_ENABLED` | `true` | BC `ops/control-center-cms-publish.ts:11-29` via `control-center-cms-dam.service.ts:86-90` | CMS DAM catalogue gate |
| `CONTROL_CENTER_MARKETS` | `EG` | BC `auth/control-center-p12-core.ts:10-11,28-31` | pins the deployment market to the seat's country and the query value; the child env does not inherit the parent's value |
| `JOBS_ENABLED` | `false` | BC `common/config.ts:177` (default `true`); `ops/control-center-cms-publish.job.ts:17-25` arms a 60 s interval only when `cfg().jobsEnabled && cmsPublishEnabled()` | recommended: stops the CMS scheduled-publish timer that enabling the CMS flag would otherwise arm in the scratch child; none of the four target handlers uses a background job. Record it in the profile definition/digest so the run is reproducible. |

All six are read from the child process's `process.env` at call time (or module init for the job); none is a registry flag, no database row or control-plane value is written, nothing is deployed, and the harness remains on a scratch PostgreSQL container on 127.0.0.1 with the synthetic in-memory tokens (`three-runs-authenticated.mjs:8-24,185-203`). `CONTROL_CENTER_ENABLED` is not set and stays ON by default (`auth/control-center-enablement.ts:48-50`); the kill switch is not touched.

### 5.3 Request override for `admin-passport-scale-supply` only

| Probe id | Probe-set path (unchanged) | Effective URL under `per-role-reach` |
|---|---|---|
| `admin-passport-scale-supply` | `/api/v1/admin/passport-scale/supply/report` (`probe-set.json:332`) | `/api/v1/admin/passport-scale/supply/report?markets=EG` |

- Define one constant, e.g. `REACH_MARKET = 'EG'` and `REACH_REQUEST_OVERRIDES = { 'admin-passport-scale-supply': (p) => `${p.path}?markets=${REACH_MARKET}` }`. The override is applied only when `opts.tokens === 'per-role-reach'`; legacy and per-role still fetch `p.path` verbatim (`:227`).
- `EG` is the only pilot market and the default deployment market (`control-center-p12-core.ts:10`); the seat's `countries` in 5.4 and `CONTROL_CENTER_MARKETS` in 5.2 use the same constant so seat, deployment and query cannot drift. No other probe path gains a query parameter.
- This is the reason the request override must exist: `authorizeReportQuery` rejects an empty `markets` list with 403 before any database read, independent of role, flag or token (`supply.service.ts:29,36-37`; `supply-core.ts:216-219`). Without the override the route cannot become non-403 under any profile.

### 5.4 New structured-seat rungs (minted only under `per-role-reach`)

Extend `mintSyntheticToken` (`:81-90`) with an optional `roleAssignments` argument (array of claim rows) that sets `payload.kx_role_assignments = roleAssignments`; keep `assignments: true` exactly as today (the hardcoded `super_admin` claim row at `:87`, pinned by test `:324-334`). New rungs use `stepUp: true` (fresh MFA `acr: 'urn:kiorly:acr:mfa'`, `amr: ['otp','totp','mfa']`, `auth_time: nowSec`), `roles: [<role>]`, `cls: <rung id>`, and one seat row. The structured claim is parsed as `STRUCTURED_VALID` when the product scope is one of `global|marketplace|business|*` and countries are ISO two-letter codes (`auth/scoped-role-assignments.ts:470-555,652-669`); with a valid claim the effective internal roles are the seat roles only (`:738-748`), so no flat role can widen it and each rung token holds exactly one family. Do **not** put a Business role and a marketplace role in one token (`hasForbiddenScopeMix`, guard `:219`; `kiorly-roles.ts` mixed rule).

| Rung id (PROPOSAL) | Purpose | `kx_roles` / `cognito:groups` | `kx_role_assignments` seat row (exact claim row) | Tried first for |
|---|---|---|---|---|
| `ops_admin@EG` | market-assigned ops reader | `['ops_admin']` | `[{ "role": "ops_admin", "productScope": "marketplace", "countries": ["EG"], "verticals": ["*"] }]` | `admin-passport-v2-hub-contracts`, `admin-passport-scale-supply` |
| `kiorly_sales@business` | Business department (read-only) role | `['kiorly_sales']` | `[{ "role": "kiorly_sales", "productScope": "business", "countries": ["EG"], "verticals": ["*"] }]` | `admin-growth-activity-policies` |
| `marketing@cms` | scoped CMS role (marketplace, read-only for DAM) | `['marketing']` | `[{ "role": "marketing", "productScope": "marketplace", "countries": ["EG"], "verticals": ["*"] }]` | `admin-cms-dam-catalogue` |

- `ops_admin` is legacy broad (`internal-roles.ts:386,453-489`), so its structured seat opens the marketplace workspace for the two Passport routes; `@OpsOnly` is met directly. The explicit country `EG` is what a market assignment means here; it is deliberately not the wildcard `super_admin` claim.
- `kiorly_sales` is in `Docs/INTERNAL_ROLES.md` (the existing test `:336-342` requires every ladder role to be documented; the new-profile test should assert the same for all three new rung roles). Its allow-list includes `CC_ACTIVITY_READ`; it has no `stepUp` property, and its product scope is business.
- `marketing` is a marketplace scoped role in `KIORLY_SCOPED_ROLES`; its allow-list contains `CMS_WRITE` (⊇ the catalogue route), and it is in `CMS_READ_ROLES` and `CMS_SURFACE_ACCESS.read` for `marketplace` and `shared`.
- All three roles are public role names already in `internal-roles.ts`; no new role, permission, flag registry entry or exception is created.

### 5.5 Per-probe rung plan under `per-role-reach`

| Probe / class | Rung order (first non-403 ends the walk) | Max attempts |
|---|---|---|
| `admin-passport-v2-hub-contracts` | `ops_admin@EG`, then the unchanged `OPS_ROLE_LADDER` (`ops_admin`, `finance`, `support`, `marketplace_super_admin`, `super_admin`) | 6 |
| `admin-passport-scale-supply` | `ops_admin@EG`, then the unchanged `OPS_ROLE_LADDER` | 6 |
| `admin-growth-activity-policies` | `kiorly_sales@business`, then the unchanged `OPS_ROLE_LADDER` | 6 |
| `admin-cms-dam-catalogue` | `marketing@cms`, then the unchanged `OPS_ROLE_LADDER` | 6 |
| The other 21 `auth: ops_admin` probes | unchanged `OPS_ROLE_LADDER` only | 5 |
| `patient`, `none`, `product_hmac` probes | unchanged single class token / no token | 1 |

- The new rung is tried **first** for its target probe so the run actually exercises the scoped CMS role, the Business department role and the market assignment the row names; the unchanged H1 ladder is the fallback if a new seat is refused (for example a new role path with an unexpected ABAC outcome). The fallback is safe: with the flags on, the break-glass/product-super rungs are already role-eligible for activity policies and CMS DAM (section 4.4/4.5), and the `ops_admin` flat rung remains eligible for the two Passport routes.
- `role` in `probeTrace` records the rung id that produced the final answer (e.g. `marketing@cms` or `super_admin` if the fallback won); `rungIds` (new, new profile only) records the rung ids attempted and `attempts` the statuses. Actual role attribution is measured per run, never assumed.
- Legacy unchanged: `per-role` still walks the same five rungs and only in the same cases; new rungs are never minted under the old profiles.

### 5.6 Code touch points (PROPOSAL; Marketplace only, not made here)

| File | Proposed change | Constraint |
|---|---|---|
| `scripts/ah-c2/three-runs-authenticated.mjs` | `TOKEN_PROFILES` add `'per-role-reach'`; new `REACH_PROFILE`, `REACH_MARKET`, `REACH_ENV`, `REACH_RUNGS`, `REACH_REQUEST_OVERRIDES`, `REACH_RUNG_ORDER`; `mintSyntheticToken` optional `roleAssignments`; `runOnce` builds the new profile's ladder/rungs, child env, effective path; `main` computes the probe-list digest from the effective requests for the new profile; new-profile report metadata and `reach` block; trace additions for the new profile only | `OPS_ROLE_LADDER`, `BEARER_CLASSES`, `ROLES`, `TOKEN_PROFILES`' first two entries, `perRole` semantics for old values, default `legacy`, the H1 token claim shape, manifest validation and the 66-probe resolution stay unchanged |
| `scripts/ah-c2/three-runs-authenticated.test.mjs` | add offline tests N-01..N-12 of section 6.1 and mutations R-M1..R-M8 | existing H1/H2 tests stay green unchanged |
| `scripts/ah-c2/probe-set.json`, `three-runs-manifest.json`, `boot-on-owned-only-db.mjs` | **unchanged** | no probe id/path edit in the probe set; no new probe; no manifest digest change |

Small sketch of the env/rung data (names PROPOSAL):

```js
export const REACH_PROFILE = 'per-role-reach';
export const REACH_MARKET = 'EG';
export const REACH_ENV = {
  PASSPORT_V2_HUB_ENABLED: 'true',
  PASSPORT_SUPPLY_INTELLIGENCE_ENABLED: 'true',
  CONTROL_CENTER_ACTIVITY_POLICY_ENABLED: 'true',
  CONTROL_CENTER_CMS_PUBLISH_ENABLED: 'true',
  CONTROL_CENTER_MARKETS: REACH_MARKET,
  JOBS_ENABLED: 'false',
};
export const REACH_RUNGS = [
  { id: 'ops_admin@EG', roles: ['ops_admin'], roleAssignments: [{ role: 'ops_admin', productScope: 'marketplace', countries: [REACH_MARKET], verticals: ['*'] }] },
  { id: 'kiorly_sales@business', roles: ['kiorly_sales'], roleAssignments: [{ role: 'kiorly_sales', productScope: 'business', countries: [REACH_MARKET], verticals: ['*'] }] },
  { id: 'marketing@cms', roles: ['marketing'], roleAssignments: [{ role: 'marketing', productScope: 'marketplace', countries: [REACH_MARKET], verticals: ['*'] }] },
];
```

### 5.7 Report additions and separate digest (PROPOSAL)

Only the new profile gets the extra fields; old-profile reports keep the existing schema and values (additive fields, if any, are `null`/absent for old profiles).

- `tokenProfile: 'per-role-reach'`.
- `profile: { id, digest, env: { key: value }, requestOverrides: { 'admin-passport-scale-supply': '?markets=EG' }, rungPlan: { probeId: [rung ids] }, rungs: [{ id, roles, roleAssignments }] }`; `profileDigest = digest12(canonical JSON of that object)` so a reader can tie the report to the profile definition. The digest is deterministic, contains no token/key, and is not the union digest.
- `tokenDigests` per run: patient + 5 ladder rungs + 3 new rungs = **9** digests; across 3 runs 27 distinct tokens and 3 distinct key digests, so `tokensNotReused` and `keysNotReused` in `summarise` stay true. Tokens stay in memory only; nothing new is printed or written.
- `probeTrace` for `per-role-reach`: existing `role` and `attempts` plus `rungIds`; when the final status is 403, parse only the stable `code` string from the JSON error body (`AllExceptionsFilter`, BC `common/errors.ts:39,48` → `{ code, message, ... }`) into `denialCode` (e.g. `FEATURE_DISABLED`, `FORBIDDEN_ROLE`, `FORBIDDEN_SCOPE`, `FORBIDDEN_WORKSPACE`, `MARKET_REQUIRED`, `MARKET_NOT_AUTHORIZED`, `FORBIDDEN_MIXED_ROLES`, `FORBIDDEN_COUNTRY`); no body, message, token or header is stored.
- Top-level (or under `summary`) `reach` block, computed from the probe trace:
  - `targetProbeIds`: the four ids above.
  - `targetsReached`: `[{ id, status, rung }]` for targets whose final status is not 403 (a 5xx counts as reached, same rule as `bucketProbes.reachedService` at `:155`).
  - `targetsStill403`: `[{ id, denialCode, rung }]`.
  - `remaining403`: every probe with final status 403 and an `explanation`: target probes → `denialCode` + which gate it names; non-target probes → `unauthenticated baseline (kept)` or `patient-bearer probe, outside the ops profile` (the 7 non-target 403s measured in the per-role run: 3 none, 4 patient).
  - `allTargetsReached` and `everyRemaining403Explained` booleans. The acceptance in section 6.4 reads these; they do not change AH-C2 criterion state and do not turn `summary.valid` into a criterion claim. `summary.criterionClaim` stays `'NONE'`, `summary.scope` stays `'FLOOR, not a total'`.
- The **new union digest** is `summary.union.digest` of the `per-role-reach` run: a separate value from `f694a0b27aa1` and `90941009a50c`, reported beside them, never substituted for them. **No value is predicted here**; it is measured only by the implementation run. `probeListDigest` for the new profile is computed from the effective requests (so the `?markets=EG` override changes it); `manifestDigest` is unchanged because the manifest is not edited.

## 6. Tests and acceptance (PROPOSAL; none written or run here)

### 6.1 Offline unit tests to add in `scripts/ah-c2/three-runs-authenticated.test.mjs`

| Id | Setup (fake world; no docker/DB/network) | Expected |
|---|---|---|
| N-01 | `TOKEN_PROFILES`, default args | contains `legacy`, `per-role`, `per-role-reach`; default still `legacy`; unknown value refused; `OPS_ROLE_LADDER` maps exactly to the existing 5 rungs |
| N-02 | mint each new rung with `mintSyntheticToken` | `kx_roles`/`cognito:groups` = its one role; `kx_role_assignments` exactly the seat row of section 5.4; fresh `acr`/`amr`/`auth_time`; synthetic `@example.invalid` subject; no token/private key in JWKS/report |
| N-03 | `runMain(..., ['--tokens','per-role'])` fake world | old profile unchanged: no `REACH_ENV` key in spawned child env; no fetch URL contains `markets=`; per-run token digests length 6; token count 18; attempts/role assertions of existing H1 test still hold |
| N-04 | `runMain(..., ['--tokens','per-role-reach'])` capture spawn env | new profile spawn env contains the six keys with exact values; old profiles do not |
| N-05 | new profile fetch capture | `/api/v1/admin/passport-scale/supply/report` is fetched with `markets=EG`; all other probe URLs equal the probe-set path verbatim; no other query change |
| N-06 | new profile rung order with a fake `statusFor` that lets the new rung win | target probes: first attempt is the new rung, `role` is `ops_admin@EG` / `kiorly_sales@business` / `marketing@cms`, `attempts` = `[200]` or `[200/500]`; non-target ops probes first attempt is `ops_admin` and only 5 max attempts |
| N-07 | new profile with fake `statusFor` that refuses the new rung (403) and accepts a ladder rung | walks to the first ladder rung that returns non-403 (e.g. `marketplace_super_admin` for CMS, `super_admin` for activity policies, `ops_admin` for hub/supply), `attempts` records every 403 before it, stops at first non-403; never more than 6 attempts; no Business + marketplace role in one token |
| N-08 | new profile token freshness/secret hygiene | 9 distinct tokens per run, 27 across 3 runs; no bearer value or signature in report or printed lines; `summarise` checks valid; `criterionClaim: 'NONE'`, `scope: 'FLOOR, not a total'`, no `met` |
| N-09 | new profile probe-list digest | differs from per-role's when the supply override is applied; recomputes identically on a second run; old profiles' `probeListDigest` unchanged |
| N-10 | 403 ledger | fake body `{"code":"FEATURE_DISABLED"}` on one target: `denialCode` recorded, `targetsStill403` lists it, `everyRemaining403Explained` true only when every 403 carries an explanation; no message/body stored; a target 403 without a code becomes `UNEXPLAINED` and the boolean false |
| N-11 | report metadata | `profile.id`, `profileDigest` deterministic across two runs with different keys/tokens; `env`/`requestOverrides`/`rungPlan` shown; old profiles do not get the field or get it empty (chosen convention pinned by the test) |
| N-12 | regression of existing suite | all existing `test(...)` cases in the file stay green unchanged; no new skip/todo; run `node --test scripts/ah-c2/three-runs-authenticated.test.mjs` |

### 6.2 Mutation set (each turns at least one new test red)

| Mutation | What it breaks |
|---|---|
| R-M1 drop the `?markets=EG` override for `admin-passport-scale-supply` (or apply it to old profiles) | N-05 / N-03 |
| R-M2 drop one flag from `REACH_ENV` (e.g. `CONTROL_CENTER_CMS_PUBLISH_ENABLED`) or leak the env into `per-role` | N-04 / N-03 |
| R-M3 put a new rung after the H1 ladder instead of first | N-06 |
| R-M4 mint `kiorly_sales` with a marketplace role in the same token (or add `ops_admin` to its `kx_roles`) | N-02 / N-07 / N-08 (mixed family) |
| R-M5 reuse one new token across runs, or omit the 3 new rungs from `tokenDigests` | N-08 (tokensNotReused) |
| R-M6 leave `probeListDigest` computed from the raw probe-set path while fetching the overridden URL | N-09 |
| R-M7 treat any 403 as reached, or drop `denialCode`/explanation from the ledger | N-10 |
| R-M8 change `OPS_ROLE_LADDER` or the boolean `assignments: true` claim row while adding `roleAssignments` | existing H1 test at `:324-342` |

### 6.3 Scratch run procedure (implementation PR; not run here)

1. In the Marketplace implementation worktree, build as in W823 (`npm ci --ignore-scripts`, `scripts/bootstrap.mjs`, `node scripts/data-split.mjs schemas`, `npm run build` in `apps/api`). No new dependency or schema change is required by this design.
2. Run the two old profiles and the new one on the same built tree:
   ```
   node scripts/ah-c2/three-runs-authenticated.mjs --out legacy.json
   node scripts/ah-c2/three-runs-authenticated.mjs --tokens per-role --out perrole.json
   node scripts/ah-c2/three-runs-authenticated.mjs --tokens per-role-reach --out reach.json
   ```
3. Record in the PR/ANSWER (MEASURED-SCRATCH only): `legacy.json.summary.union.digest` must equal **`f694a0b27aa1`** and `perrole.json.summary.union.digest` must equal **`90941009a50c`**; `reach.json` is reported as a separate digest and separate count (value UNVERIFIED here), with `tokenProfile: 'per-role-reach'`, the `reach` block, and the per-target status/rung table.
4. The scratch reports stay in the session scratch directory as in W823 (not committed unless public-safe and requested). No TEST, LIVE, AWS or real credential is touched; the driver removes its own scratch container.

### 6.4 Acceptance mapping (P12-32 row, tasks file `:106`)

| Row clause | How this design proves it |
|---|---|
| 0 of 66 probes stay 403 where the route is documented reachable (or each remaining 403 is explained in the report) | `reach.targetsReached` lists the four targets with non-403 status; if any target still returns 403, `targetsStill403`+`denialCode` and the `remaining403` ledger explain the gate. The other 403s are the 3 unauthenticated baseline and 4 patient-bearer probes, listed by explanation, not hidden. The expectation is falsifiable until the run; the actual result is UNVERIFIED here |
| legacy digest `f694a0b27aa1` and per-role digest `90941009a50c` reproduce for the old profiles | the old profiles are code-path unchanged (section 5.6, tests N-03/N-12) and the two commands of section 6.3 are rerun on the implementation tree; the values are compared, not re-derived here |
| new profile reported as a separate digest, no criterion claimed | `tokenProfile: 'per-role-reach'` + `profileDigest` + its own `summary.union.digest` quoted beside the two old digests; `criterionClaim: 'NONE'`, `scope: 'FLOOR, not a total'`; T-A8 remains NOT MET (the 35 floor statement is unchanged) |
| keep the legacy and per-role profiles and their digests unchanged | `OPS_ROLE_LADDER`, default `legacy`, `assignments: true` claim shape, probe set and manifest untouched; flags/query/new rungs only under the new `--tokens` value; tests N-01/N-03/N-12 |
| (row scope) harness profiles for a scoped CMS role, a Business department role and a market assignment, and the flag env for the scratch run | section 5.4 rungs `marketing@cms`, `kiorly_sales@business`, `ops_admin@EG`, plus section 5.2 scratch env and section 5.3 request override |

## 7. Risks, side effects and open points

1. **Which gate actually returned the 403 is UNVERIFIED until the run.** The gate order in section 4 is CODE-READ. The most likely 403 body codes in the current per-role run are `FEATURE_DISABLED` for the four switches (and `MARKET_REQUIRED` for supply before any flag); the new `denialCode` field makes the actual answer observable. If a target still returns `FEATURE_DISABLED` with the profile's env set, the child did not receive the switch (check `runOnce`'s `childEnv` spread); if `FORBIDDEN_ROLE` / `FORBIDDEN_SCOPE` / `MARKET_NOT_AUTHORIZED`, the named rung or market seat in the report is wrong.
2. **Enabling the CMS flag arms a background job** in the child when `cfg().jobsEnabled` is true (default from `JOBS_ENABLED`, BC `common/config.ts:177`): `ControlCenterCmsPublishJob.onModuleInit` sets a 60 s `setInterval` only when `cmsPublishEnabled()` (`ops/control-center-cms-publish.job.ts:17-25`). The recommended `JOBS_ENABLED=false` in the new profile's child env prevents that timer and keeps the scratch run free of job logs; it changes no target handler. If the implementer omits it, any extra missing-relation lines from the job are background and belong to the new digest only; do not fold them into the old baselines.
3. **The new profile is a new baseline, not a comparison.** Turning four switches on, adding a query, and trying new roles may add missing relations from the database path of the supply report (candidate tables read by `supply.service.ts:52-80`: `PassportSupplySnapshot`, `PassportMarketWaitlist`, `MarketGeography`, plus `AuditLog`; the provider directory is a port — names are ESTIMATE, not claimed). Its union count/digest are expected to differ from 35/`90941009a50c`. Report the new digest separately; never substitute it for the legacy or per-role regression digests and never present it as a criterion MET.
4. **`kiorly_sales` and `marketing` are least-privilege choices**, not the only role paths. If a new rung is unexpectedly refused, the unchanged H1 fallback can still reach the route once the flag is on (sections 4.4/4.5); the report says which rung actually reached. If both fail, the `denialCode` is recorded and explained in the report instead of forcing a false "reached".
5. **No secret or real data.** The new tokens are signed with the per-run in-memory ES256 key, keep the `synthetic-` subject and `@example.invalid` email (`:82-84`), and never leave memory. The env values are non-secret boolean/market literals. The scratch database remains the driver's own owned-tables-only PostgreSQL container on 127.0.0.1, removed per run. Nothing is sent to TEST/LIVE/AWS.
6. **No product/config change.** The switches are process-env of the scratch child only; no `CONTROL_CENTER_*` registry flag, launch-locked flag, feature-flag catalogue entry, migration, task file or gate is changed. No legal, clinical, identifying or money value is read or set.
7. **`JOBS_ENABLED=false` and `CONTROL_CENTER_MARKETS=EG` are profile constants**, not CLI inputs; record them in the `profile` report block. They are not read by any of the four target checks directly except `CONTROL_CENTER_MARKETS` through the market resolver; both are needed only for determinism/isolation of the scratch run.

## 8. Not claimed

- No harness code was written, no test was added or run, no Marketplace PR was opened by this note; the implementation is the P12-32 code row in Marketplace (risk 1, one reviewer, class A).
- No runtime result, no new union digest, no new count, no target status and no `MEASURED-SCRATCH` label is claimed here. The only measured values quoted (`f694a0b27aa1`, `90941009a50c`, 35/21 relations, per-role status mix, four 403s on five rungs) are W823's input, not repeated.
- T-A8 stays **NOT MET** (threshold 0 relations); 0 of 15 MET stands. Nothing in this design marks any AH-C2 criterion MET or changes the wave manifest, ownership or classification.
- No private findings path and no private local-only product name is used; all paths are repo-relative and pinned by revision.
