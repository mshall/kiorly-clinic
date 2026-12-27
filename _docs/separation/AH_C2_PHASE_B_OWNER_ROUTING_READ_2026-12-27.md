# AH-C2 Phase B: owner-process routing read (PORT T3, 27 Dec 2026)

Status: **READ ONLY, docs only.** Derived from source at the stated heads; nothing was run against TEST, LIVE or AWS, nothing was built, deployed, flagged or merged; no secret, no PHI, no real data, no account id. Public-safe. Nothing here marks an AH-C2 criterion MET, and nothing is accepted: every verdict in the last column of section 3 is a PROPOSAL for the module owners and the coordinator.
Labels: CODE-READ (source read or static scan at the stated head), MEASURED-SCRATCH (a scan I ran on a scratch copy of the sources, no database, no network except `git fetch`; method in section 5), UNVERIFIED, PROPOSAL.
Task: T3 of `AH_C2_PHASE_B_PORT_PLAN_2026-12-27.md` section 7 (W643 route R2, condition 3.2; W6 mount table). Companion: `AH_C2_PHASE_B_COORDINATOR_DECISIONS_2026-12-27.md` (DR-2 uses this read).
Heads: Marketplace `main` `785dd36a`; backend-components `1d965135` (the pin, 0.64.0, built from its raw source tree, not the published package); workspace `main` `fc91d362` (deploy compose and Caddyfile); inputs `AH_C2_T_A8_BOOT_OWNED_ONLY_REPORT_2026-12-27.json` (the 66 modules, 164 models) and Marketplace `apps/api/boundaries/phase-b-waves.json`.

## 0. Verdict

| # | Question | Answer | Label |
|---|---|---|---|
| Q1 | Which route prefixes does the owner container serve today? | **All of them.** There is one container, `platform-api` (port 4000), composed by role `marketplace`: 105 AppModule roots (46 SHARED, 59 MARKETPLACE; 0 PROVIDER since the Provider left), 1933 controller routes in my scan (1146 MARKETPLACE, 787 SHARED; the committed route map says 1926 and 780, section 5). No container distinguishes owner from business today. The edge sends provider paths to `platform-provider`, and everything else, plus 9 kernel-owner prefixes when `KX_KERNEL_OWNER_ROUTE=on`, to `platform-api` | CODE-READ |
| Q2 | New service role in the library, or path routing only? | **Path routing plus environment is enough for the Pay owner** (P-A of the decision record: the existing container stays the owner; the new business container is the same image and role with its own `DATABASE_URL` and `PAY_OWNER_PORT_REMOTE=true`). **It is not enough for the flag control plane**: no composition in the Marketplace repo mounts `ControlPlaneModule`, so `control/v1/flags/snapshot` and the 33 control-plane routes are served by no composition of this repo. That needs an owner composition: a library role or a Marketplace-side entry, which of the two is **UNVERIFIED** (the code cannot settle it; it is a design choice, O-2 of the decision record) | CODE-READ, UNVERIFIED |
| Q3 | How many of the 66 reached modules can be unmounted from the business process by the existing mechanism? | 4 already have an exclusion slot and an edge rule (flags default OFF); 9 more are structurally excludable (non-global, no importer besides the root); 6 are excludable only with their importers; 13 are `@Global` and cannot be unmounted; 32 are MARKETPLACE-zone modules that stay; 1 is library-only; 1 (`control-plane`) needs the owner composition | CODE-READ (static, approximate) |
| Q4 | Marketplace-internal callers of `MessagingHub`, `CommsService`, `PolicyService.set` | `MessagingHub` is named by 14 Marketplace-repo files in 8 directories and 16 platform files; `CommsService` by 6 files, all inside `comms`; `PolicyService` by 6 files inside `policy` plus `common/config.ts`. Whether each use is a send, a read or a `set` is not counted (symbol hits, not call analysis) | MEASURED-SCRATCH, UNVERIFIED for call kind |

Counts printed (the "Done" of T3): **routes 1933 (1815 of them in the 66 modules), modules 66, callers 14 + 16 `MessagingHub`, 6 `CommsService`, 7 `PolicyService` files.**

Findings not in the port plan (each CODE-READ):

| # | Finding | Effect |
|---|---|---|
| N8 | `bootstrapService` always calls `useAppModule(createMarketplaceAppModule(AppModule))` (`service-bootstrap.ts:120`); `main.ts` and `main-marketplace.ts` both call `runService('marketplace')`; `entrypoint-role.mjs` maps `""`, `platform`, `all` and `marketplace` to the same composition. `marketplace-flags-root.ts` and its unit test speak of "the owner process" that keeps `AppModule` untouched, but no entry point builds it | the comment is a plan, not a composition; W0's "owner side" has no host in this repo |
| N9 | `PayOwnerPortModule.register({})` in `serviceExtras` passes no route options; REMOTE mode throws without them | the Marketplace cannot boot REMOTE today; a small wiring change is needed (decision record F4) |
| N10 | The generated route map and snippet carry 10 kernel-owner prefixes; the workspace Caddyfile carries 9 (no `admin/qualification`) | harmless while default and owner are the same upstream; strands the 6 qualification routes once the default moves |
| N11 | Exclusion validation (`validateExclusions`, `excludedRootReferences`) checks that no mounted module still imports an excluded root, but a `@Global` module is consumed without an import; 46 of 105 roots are global, among them `PolicyModule`, `MessagingModule`, `PayModule`, `PatientModule`, `CommissionsModule` | an exclusion of a global root will fail at boot (unresolved dependency) or must be refused by design; this is why the policy slot is empty and the policy shape is S3 |

## 1. Today's topology (CODE-READ)

### 1.1 Containers (workspace `fc91d362`, `infra/tofu/deploy/compose`)

| Container | Port | Role | What it serves |
|---|---|---|---|
| `platform-api` | 4000 | `marketplace` | every Marketplace and SHARED route (1933 in my scan), the signed ports (`ServicePortsModule`), the Pay owner port (`PayOwnerPortModule`, LOCAL, W550), `ServiceHealthModule`; migrates on boot; test override limits it to 640 MB |
| `platform-jobs` | 4001 | `marketplace` | the single scheduler (`JOBS_ENABLED=true`) |
| `platform-provider` | 4020 | `provider` | the Provider zone, on its own database |
| `platform-sites` and the product containers | | | not part of this read |

### 1.2 Edge rules (workspace `Caddyfile`, in order)

| Rule | Condition | Upstream | Note |
|---|---|---|---|
| `@provider_split` and `@provider_split_unresolved` | `KX_PROVIDER_SPLIT=on` (TEST override sets it), service header in the API set | `platform-provider:4020` | provider path regex plus `bookings`, `bookings/*`, `providers/*` |
| `@kernel_owner_route` | `KX_KERNEL_OWNER_ROUTE=on` (default off; no override sets it), header `kiorly.api`, `kiorly.marketing` or `kiorly.admin` | `platform-api:4000` | 9 prefixes: `admin/internal/help`, `admin/policy`, `admin/reference-catalogues`, `admin/status`, `admin/support`, `reference/v1`, `status`, `support/guest-tickets`, `support/policy`. The generated map has a 10th, `admin/qualification` (N10) |
| `@platform` | header in the API set (legacy and new service ids) | `platform-api:4000` | the default |
| `@webhooks` | webhook host, path `/api/v1/webhooks/*` | `platform-api:4000` | |

Kernel-owner rules in the generated map: 10 rules cover 53 routes of 5 module directories (`help` 10, `status` 14, `reference-catalogue` 20, `qualification` 6, `policy` 3), all of them reached today by the default rule too.

### 1.3 What the library offers for splitting a process (backend-components `1d965135`, Marketplace `785dd36a`)

| Mechanism | State | Limit |
|---|---|---|
| Roles `all`, `marketplace`, `provider`, `admin` (`ZONE_OF_ROLE`) | `admin` has no composition yet (pending in `entrypoint-role.mjs`); no `kernel` or owner role | a new owner role means a library change, an entry point, `Dockerfile.service` and the boot check |
| Root exclusions (`RootExclusion`, 5 slot files under `service-exclusions/`) | `reference-catalogue`, `help-status` (2 roots), `qualification` filled, each behind its own flag, default OFF, declared view for the OpenAPI export; `policy` and `messaging` slots exist and are empty | only a root of an active zone can be excluded; an excluded root must not be imported by a mounted module; global roots cannot be excluded safely (N11) |
| Signed ports (`ServicePortsModule`, `PORT_DEFS`) | `pay-owner`, `notify`, `patient-identity`, `booking`, `provider-directory` | one URL variable per callee class: `SEPARATION_PEER_SHARED_URL` carries every SHARED-callee port |
| Dynamic flag root (`createMarketplaceAppModule`) | swaps `ControlPlaneModule` for the snapshot module in the one composition there is | N8 |

## 2. Answer to W643 3.2 (service role or path routing)

| Need | Enough with path routing and environment? | Why |
|---|---|---|
| Pay owner stays on the kernel database while the business process moves | **yes** | the existing container is already the owner; the new container is the same image and role with a different `DATABASE_URL` and the REMOTE flag; the edge moves the default; one Provider variable moves (decision record 2.3). Code delta: the route options of N9 |
| Owner-only admin surfaces (`help`, `status`, `qualification`, `reference-catalogue`) | **yes** | slot plus edge rule exist; turn the slot flags on in the business container and keep the routes on `platform-api` |
| The 9 structurally excludable and 6 conditionally excludable SHARED modules | **probably**, one slot file and one edge rule per module, each needing a boot test | structure permits it (section 3); whether the Marketplace calls the module internally is UNVERIFIED |
| The 13 `@Global` SHARED modules (`pay`, `patient`, `messaging`, `policy`, ...) | **no, by routing**: they stay mounted on the business process; their non-owned models move behind ports or replicas (waves W1 to W4) | consumers use their providers without an import |
| Flag control plane (`ControlPlaneModule`, snapshot route, 33 routes) | **no** | no composition mounts it (N8); needs an owner composition. A role is not the only way: an owner entry in the Marketplace repo that calls `useAppModule(AppModule)` unswapped and applies the exclusion slots would also work. Neither exists; **which is smaller is UNVERIFIED** |
| Webhooks (`webhooks`, 7 routes, `WebhookReceipt`, `InboundEventInbox`) | yes by routing | `@webhooks` already points at `platform-api`; the module is a pure S5 candidate |

Net: a **new service role is not needed to start Phase B for money**. It is needed (or an equivalent owner entry) for the flag control plane, and it is the clean end state for the kernel split after the Marketplace switch.

## 3. Per-module table: the 66 reached modules

Columns. Zone: SHARED (platform package) or MKT (MARKETPLACE zone). Routes: controller routes found by scanning `@Controller` and method decorators in the directory (the route-map generator's own `routes()`, run on the pinned sources). Public (approx): routes whose method or class carries `@Public()`, by regex, a lower-confidence figure (section 5). Edge-captured: routes matched by the 10 kernel-owner rules. Global: the directory's roots include a `@Global` module (46 of 105 roots are global). Imported by: other modules whose `@Module` `imports` array names a root of this directory, `AppModule` omitted. Non-owned models and waves: from the T-A8 report and `phase-b-waves.json` (a model counted once per module that names it, so the column sums to 324 for 164 distinct models). **Mounted on the Marketplace process: yes for all 66** (every root is in zone MARKETPLACE or SHARED and the four S5 flags default OFF), except that for `control-plane` the controller module is swapped out (N8).

Verdict legend (PROPOSAL, derived from the columns, not from business knowledge):
- `S5-BUILT`: exclusion slot and edge rule exist, flag default OFF. Turning the flag ON is a TEST window item, not a design item.
- `S5-CAND`: SHARED, not global, imported by no module besides the root. Structure permits a slot and an edge rule; the business question (does the Marketplace call it) is UNVERIFIED.
- `S5-CAND-IMPORTED`: as above but imported by the modules listed; those must be excluded too or stop importing it.
- `STAY-GLOBAL`: SHARED and global; stays mounted; non-owned models go behind S1, S2 or S3.
- `STAY-OWN-ZONE`: MARKETPLACE zone; the module belongs to the Marketplace; its non-owned models go behind ports, not an exclusion.
- `OWNER-COMPOSITION`: needs the owner composition of Q2.
- `LIBRARY-ONLY`: no controller; nothing to route.

| # | Module dir | Zone | Routes | Public (approx) | Edge-captured | Global | Imported by (other than AppModule) | Non-owned models | Waves | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `address` | SHARED | 5 | 0 | 0 | yes | - | 1 | W5:1 | STAY-GLOBAL |
| 2 | `ai-gateway` | SHARED | 12 | 1 | 0 | yes | - | 10 | W5:1 W6:9 | STAY-GLOBAL |
| 3 | `auth` | SHARED | 2 | 1 | 0 | yes | EnterpriseOpsModule, OpsModule | 3 | W3:1 W5:1 W6:1 | STAY-GLOBAL |
| 4 | `availability` | MKT | 14 | 4 | 0 | yes | - | 1 | W5:1 | STAY-OWN-ZONE |
| 5 | `care-hub` | MKT | 21 | 0 | 0 | no | - | 1 | W5:1 | STAY-OWN-ZONE |
| 6 | `channel-config` | SHARED | 7 | 0 | 0 | no | - | 2 | W1:2 | S5-CAND |
| 7 | `channels` | MKT | 2 | 2 | 0 | no | - | 2 | W1:1 W3:1 | STAY-OWN-ZONE |
| 8 | `commissions` | SHARED | 44 | 2 | 0 | yes | FinanceDocumentsModule | 17 | W4:16 W5:1 | STAY-GLOBAL |
| 9 | `common` | SHARED | 0 | 0 | 0 | yes | - | 1 | W3:1 | LIBRARY-ONLY |
| 10 | `comms` | SHARED | 20 | 7 | 0 | no | WebhooksModule | 11 | W1:9 W5:2 | S5-CAND-IMPORTED |
| 11 | `content-i18n` | SHARED | 14 | 0 | 0 | yes | - | 5 | W1:1 W2:3 W5:1 | STAY-GLOBAL |
| 12 | `continuity` | MKT | 26 | 2 | 0 | no | - | 5 | W1:1 W3:3 W5:1 | STAY-OWN-ZONE |
| 13 | `control-plane` | SHARED | 33 | 3 | 0 | yes | - | 12 | W0:10 W3:2 | OWNER-COMPOSITION |
| 14 | `diagnostics` | MKT | 29 | 6 | 0 | yes | - | 5 | W3:3 W5:1 W6:1 | STAY-OWN-ZONE |
| 15 | `empi` | SHARED | 35 | 6 | 0 | no | SurgicalCareModule | 2 | W3:2 | S5-CAND-IMPORTED |
| 16 | `engagement` | SHARED | 8 | 1 | 0 | yes | ContinuityModule, ServicePortsModule | 3 | W1:3 | STAY-GLOBAL |
| 17 | `enterprise-ops` | SHARED | 33 | 0 | 0 | no | - | 13 | W3:4 W4:1 W5:1 W6:7 | S5-CAND |
| 18 | `family-hub` | SHARED | 11 | 0 | 0 | no | - | 5 | W3:4 W4:1 | S5-CAND |
| 19 | `feedback` | MKT | 22 | 10 | 0 | yes | - | 2 | W3:1 W5:1 | STAY-OWN-ZONE |
| 20 | `finance-documents` | SHARED | 5 | 2 | 0 | no | - | 5 | W4:4 W5:1 | S5-CAND |
| 21 | `growth` | MKT | 278 | 13 | 0 | yes | MarketplaceServedHandlesModule | 9 | W1:4 W3:4 W5:1 | STAY-OWN-ZONE |
| 22 | `growth-ops` | MKT | 18 | 0 | 0 | yes | - | 1 | W5:1 | STAY-OWN-ZONE |
| 23 | `help` | SHARED | 10 | 0 | 10 | no | - | 4 | W2:1 W5:1 W6:2 | S5-BUILT |
| 24 | `kiorly-markets` | SHARED | 15 | 0 | 0 | no | - | 1 | W5:1 | S5-CAND |
| 25 | `leads` | MKT | 30 | 6 | 0 | no | - | 1 | W5:1 | STAY-OWN-ZONE |
| 26 | `market` | SHARED | 9 | 9 | 0 | yes | MarketplaceServedHandlesModule, PassportV2G6Module | 1 | W0:1 | STAY-GLOBAL |
| 27 | `medical-travel` | MKT | 106 | 2 | 0 | no | - | 2 | W3:1 W5:1 | STAY-OWN-ZONE |
| 28 | `messaging` | SHARED | 20 | 10 | 0 | yes | PassportV3G4Module | 8 | W1:7 W5:1 | STAY-GLOBAL |
| 29 | `ops` | SHARED | 210 | 3 | 0 | no | GrowthOpsModule | 56 | W0:1 W1:2 W2:7 W3:11 W4:10 W5:2 W6:23 | S5-CAND-IMPORTED |
| 30 | `organization-registry` | SHARED | 35 | 1 | 0 | no | EnterpriseOpsModule, RelationshipsModule, RevenueAssuranceModule | 14 | W2:1 W3:12 W5:1 | S5-CAND-IMPORTED |
| 31 | `partner-leads` | MKT | 11 | 2 | 0 | no | - | 2 | W1:1 W5:1 | STAY-OWN-ZONE |
| 32 | `passport` | SHARED | 9 | 2 | 0 | yes | ContinuityModule, PassportV2G4Module, PassportV3G4Module | 8 | W3:7 W5:1 | STAY-GLOBAL |
| 33 | `passport-finance` | MKT | 12 | 4 | 0 | no | PatientExpensesModule | 1 | W3:1 | STAY-OWN-ZONE |
| 34 | `passport-scale` | MKT | 39 | 7 | 0 | yes | EarlyAccessModule, PassportV2G5Module, PassportV3G2Module, PassportV3G3Module | 1 | W5:1 | STAY-OWN-ZONE |
| 35 | `passport-v2-g1` | SHARED | 7 | 0 | 0 | no | - | 4 | W1:1 W3:3 | S5-CAND |
| 36 | `passport-v2-g4` | MKT | 45 | 15 | 0 | no | PassportV3G4Module | 2 | W3:2 | STAY-OWN-ZONE |
| 37 | `passport-v2-g5` | MKT | 44 | 19 | 0 | no | - | 1 | W5:1 | STAY-OWN-ZONE |
| 38 | `passport-v2-g6` | MKT | 22 | 3 | 0 | no | - | 1 | W5:1 | STAY-OWN-ZONE |
| 39 | `passport-v2-g7` | MKT | 31 | 1 | 0 | no | - | 1 | W5:1 | STAY-OWN-ZONE |
| 40 | `passport-v3-g2` | MKT | 13 | 0 | 0 | no | - | 1 | W5:1 | STAY-OWN-ZONE |
| 41 | `passport-v3-g3` | MKT | 16 | 0 | 0 | no | - | 1 | W3:1 | STAY-OWN-ZONE |
| 42 | `passport-v3-g4` | MKT | 10 | 3 | 0 | no | - | 3 | W1:2 W5:1 | STAY-OWN-ZONE |
| 43 | `passport-v3-g5` | MKT | 5 | 0 | 0 | no | - | 1 | W5:1 | STAY-OWN-ZONE |
| 44 | `patient` | SHARED | 17 | 0 | 0 | yes | CareHubModule, ContinuityModule, EmpiModule, PatientAcquisitionModule, ServicePortsModule | 8 | W1:2 W2:1 W3:4 W5:1 | STAY-GLOBAL |
| 45 | `patient-acquisition` | MKT | 6 | 2 | 0 | no | - | 1 | W3:1 | STAY-OWN-ZONE |
| 46 | `patient-expenses` | MKT | 15 | 0 | 0 | no | - | 2 | W3:1 W5:1 | STAY-OWN-ZONE |
| 47 | `patient-organizer` | MKT | 31 | 0 | 0 | no | - | 2 | W3:1 W5:1 | STAY-OWN-ZONE |
| 48 | `patient-pay` | SHARED | 6 | 0 | 0 | no | - | 3 | W4:3 | S5-CAND |
| 49 | `patient-trust` | MKT | 5 | 1 | 0 | no | - | 2 | W1:1 W3:1 | STAY-OWN-ZONE |
| 50 | `pay` | SHARED | 101 | 30 | 0 | yes | FinanceDocumentsModule, RevenueAssuranceModule, ServicePortsModule | 22 | W3:1 W4:19 W5:1 W6:1 | STAY-GLOBAL |
| 51 | `policy` | SHARED | 3 | 0 | 3 | yes | - | 2 | W2:1 W5:1 | STAY-GLOBAL |
| 52 | `providers` | SHARED | 5 | 1 | 0 | no | AddressModule, PatientModule, PayModule, RecordsModule | 7 | W1:1 W5:1 W6:5 | S5-CAND-IMPORTED |
| 53 | `public-site` | MKT | 14 | 3 | 0 | no | - | 3 | W2:2 W5:1 | STAY-OWN-ZONE |
| 54 | `qualification` | SHARED | 6 | 0 | 6 | no | - | 3 | W3:3 | S5-BUILT |
| 55 | `records` | MKT | 14 | 1 | 0 | yes | MedicalTravelModule | 2 | W3:1 W5:1 | STAY-OWN-ZONE |
| 56 | `reference-catalogue` | SHARED | 20 | 2 | 20 | no | - | 5 | W2:4 W5:1 | S5-BUILT |
| 57 | `relationships` | SHARED | 26 | 1 | 0 | no | MarketplaceServedHandlesModule, SurgicalCareModule | 8 | W3:7 W5:1 | S5-CAND-IMPORTED |
| 58 | `reliability` | SHARED | 19 | 4 | 0 | yes | EnterpriseOpsModule | 8 | W2:1 W3:3 W5:1 W6:3 | STAY-GLOBAL |
| 59 | `revenue-assurance` | MKT | 69 | 0 | 0 | no | MarketplaceServedHandlesModule | 2 | W4:1 W5:1 | STAY-OWN-ZONE |
| 60 | `rx-relay` | MKT | 13 | 1 | 0 | yes | - | 1 | W5:1 | STAY-OWN-ZONE |
| 61 | `rx-verify` | MKT | 2 | 1 | 0 | no | - | 1 | W5:1 | STAY-OWN-ZONE |
| 62 | `sandbox` | SHARED | 7 | 7 | 0 | no | - | 1 | W6:1 | S5-CAND |
| 63 | `seo-settings` | MKT | 9 | 1 | 0 | yes | - | 1 | W5:1 | STAY-OWN-ZONE |
| 64 | `status` | SHARED | 14 | 5 | 14 | no | - | 5 | W2:3 W3:1 W5:1 | S5-BUILT |
| 65 | `surgical-care` | MKT | 68 | 0 | 0 | yes | MedicalTravelModule | 2 | W3:1 W5:1 | STAY-OWN-ZONE |
| 66 | `webhooks` | SHARED | 7 | 5 | 0 | no | - | 3 | W5:1 W6:2 | S5-CAND |
Totals by verdict (routes, model-module pairs): `S5-BUILT` 4 modules, 50 routes, 17 pairs; `S5-CAND` 9, 98, 37; `S5-CAND-IMPORTED` 6, 331, 98 (`ops` alone 210 routes); `STAY-GLOBAL` 13, 263, 96 (`pay` alone 101); `STAY-OWN-ZONE` 32, 1040, 63; `OWNER-COMPOSITION` 1, 33, 12; `LIBRARY-ONLY` 1, 0, 1. 66 modules, 1815 routes.

Notes on rows that the columns alone mislead:
- `policy` has 3 edge-captured routes and an empty slot: the routes can go to the owner by the edge, but `PolicyModule` is global, so the module stays mounted and its `PolicySetting` read goes through S3 (port plan relation 8).
- `ops` is imported by `GrowthOpsModule` (a MARKETPLACE module) and its directory also holds a global root (`OpsSafetyConsolePresenceModule`, not the controller module); the 210 routes belong to `OpsModule`. It cannot be excluded until `GrowthOpsModule` stops importing it.
- `control-plane`: 33 routes are scanned, but `ControlPlaneModule` is replaced in the one composition there is, so they are served by nothing in this repo today (N8). `market`, `messaging` and `pay` keep their controllers on the business process; their non-owned models are reached through the S1 and S2 shapes.
- The 32 `STAY-OWN-ZONE` modules are reached by the T-A8 probe because they name PLATFORM models (most often `AuditLog` (wave W5), which 49 of the 66 modules name). Their verdict is "stays"; the work is the port, not the mount.

## 4. What this read closes and leaves open

| Item | Status |
|---|---|
| Port plan S5 "how the edge routes to the owner today: UNVERIFIED" | closed: one container, two edge blocks (default and kernel-owner), the kernel-owner block off by default and pointing at the same upstream |
| W643 3.2 "new service role in the library, or path routing only" | answered in section 2: path routing and environment for money, an owner composition for the flag control plane; which kind of owner composition is UNVERIFIED |
| Port plan W6 "for each of the 11 modules, T3's table decides: not mounted on the Marketplace process (S5) or a named S1 op" | the W6 table names `ai-gateway`, `ops`, `webhooks`, `reliability` and the Provider-owned `SafetyAlert` (read by `ops`); the 11 modules of that count are not listed there, so this read gives the verdict for every one of the 66. For the named four: `ai-gateway` and `reliability` are global (stay, S1 or S3), `ops` is excludable only with its importer `GrowthOpsModule`, `webhooks` is a pure S5 candidate |
| Whether the Marketplace calls each S5 candidate internally (HTTP or in process) | UNVERIFIED; needs a per-module caller read before any slot is written |
| Whether jobs of owner modules and Marketplace modules can share the one scheduler after the switch | UNVERIFIED (O-3 of the decision record) |
| Which image runs on TEST today (before or after the W688 swap) | UNVERIFIED (O-4) |
| `@Public()` per route is approximate | MEASURED-SCRATCH with a regex; the exact classification is the route-classification lint's job |

Suggested next tasks, none a window (PROPOSAL): (1) the F4 wiring change in Marketplace `service-bootstrap.ts` with a red-first test; (2) add `admin/qualification` to the workspace Caddy kernel-owner block; (3) a per-module caller read for the 9 `S5-CAND` rows, then one slot file per accepted module; (4) a design note for the owner composition (library role or Marketplace entry) before W0 can be proven on TEST.

## 5. Method (reproducible)

1. Marketplace `git archive origin/main` of `apps/api/{scripts,boundaries,src}`, `scripts/`, `infra/` into a scratch directory; backend-components fetched at the pinned SHA `1d965135` and linked as `node_modules/@kiorly/platform` (its `src/` is what `platform-src.mjs` scans).
2. Routes: `routes()` exported by `apps/api/scripts/gen-service-route-map.mjs`, unmodified, run on that tree. Result 1933 (MARKETPLACE 1146, SHARED 787). The committed `service-route-map.json` says 1926 (1146 and 780): the 7 extra SHARED routes come from the pinned package being newer than the last map generation (`08e98fc9` bumped the pin afterwards); the exact 7 are not listed (UNVERIFIED).
3. Edge-captured: each route path tested against the 10 `kernelOwnerRules` regexes of the same script: 53, equal to the floor asserted in `kernel-owner-rules.unit.spec.ts`.
4. Public: a second pass over the same controller files counting methods whose preceding decorator block (or class) carries `@Public()`: 259 of 1933, 212 in the 66 modules. Regex, lower confidence.
5. Roots, zones, directories: `boundaries/generated/module-zones.json` (105 roots). Importers: for every `@Module({ ... }) export class X` in own and package sources, the `imports:` array text is searched for each root name. Global: `@Global()` immediately before `@Module`, or after it. Both are regex scans, approximate; a dynamic import or a barrel alias is missed.
6. Models and waves: the T-A8 JSON (`staticReach.modulesReachingNonOwned`) and `phase-b-waves.json`. Callers (Q4): `grep -w` of the three symbols over own and package sources, spec files excluded, grouped by directory.
7. Compose and Caddyfile: read through the GitHub API at workspace `fc91d362`. Nothing was fetched from a running host.

A reviewer re-runs steps 2 and 3 from the same commits and should get 1933 and 53 (0 differences); step 4 to 6 reproduce with the stated regexes.

## 6. Non-claims

0 of criteria 6 to 9 are MET. No exclusion flag was turned on, no slot written, no container, role, flag or edge rule changed; nothing is DEPLOYED. What runs on TEST today is not proven by reading the compose at `fc91d362`. The verdict column is derived from structure (zone, global, importers, routes), not from a read of what each module does for the Marketplace; no module was unmounted or booted without it. The Provider zone and the Admin separation were not read beyond the facts cited. LIVE untouched and unproven.

`[creative-tools]` n/a.
