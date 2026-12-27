# Admin Control Center ownership inventory (phase A0, task 2)

Date: 27 Dec 2026. Owner: claude-coordinator (programme), Claude A0 (this inventory). Status: `BUILT` (script, JSON and a node test), counts `MEASURED`, classes `CODE-READ` unless a row says `UNVERIFIED`. Revised after the independent review of PR 788 at `9639a98e` (defects B1 to B5 and non-blocking items fixed; test `scripts/admin-separation/inventory-ops.test.mjs` asserts each). No product code, flag, gate, deploy or data was touched. The private local-only product is out of scope and not named.

Machine-readable result: `_docs/admin-separation/ADMIN_OWNERSHIP_INVENTORY_2026-12-27.json` (2,540 components, one per line, plus a `rules` table with the one-line justification of every rule, the owner graph, the SPA to API mapping and the model decisions). Generator: `scripts/admin-separation/inventory-ops.mjs` with classification tables in `scripts/admin-separation/inventory-ops.rules.mjs` (offline, deterministic: two runs are byte-identical, `--check` exits 0 only when a fresh regeneration is byte-identical to the committed JSON and 0 components are unclassified, `--strict` exits 1 on any unclassified component; currently 0).

Inputs (recorded in the JSON `inputs`): Marketplace `origin/main` `6b92cf860b2e69a24a0caecd9fd573b0a1b85f81`; platform package `mshall/kiorly-backend-components` at the pinned ref `1d9651358e6407d4961306e86443350eceabb933` (0.64.0), because the Ops and Enterprise-Ops backend code lives in that package and Marketplace only mounts it (`apps/api/src/app.module.ts:25,30,87`). Rerun recipe is in the script header.

Refresh A0G-01 (27 Dec 2026): regenerated deterministically with `inventory-ops.mjs --strict` at Marketplace `6c72baccd045a14f01ce30e2bf900c54a5dca8f0` and platform pin `1d9651358e6407d4961306e86443350eceabb933` (`0.64.0`), including merged PR 800 `admin-runtime` rule; 0 unclassified components, class totals and table rebuilt from JSON `counts`. Prior prose details not derived from JSON fields left unchanged (see PR body for verified fields).

Refresh A0G-05 (27 Dec 2026): `ControlCenterJitGrant` reclassified from `ADMIN_OWNED` to the owner-port class `OWNER_PORT` (kernel owner `PLATFORM`, canonical DB `PLATFORM`, S1 signed read-only owner-read port `jit-grant-owner`, NOT an Admin table; N7 port-plan row in `_docs/separation/AH_C2_PHASE_B_PORT_PLAN_2026-12-27.md`; G1 design `_docs/separation/AH_C2_G1_JIT_GRANT_PORT_DESIGN_2026-12-27.md`, runtime code NOT_STARTED, A0G-06). Regenerated deterministically with `inventory-ops.mjs --check --strict` at Marketplace `6b92cf860b2e69a24a0caecd9fd573b0a1b85f81` and platform pin `1d9651358e6407d4961306e86443350eceabb933` (`0.64.0`), 0 unclassified components, class totals and table rebuilt from JSON `counts` (Marketplace main also moved from `6c72bacc`: +2 `TEMPORARY_COMPATIBILITY` semantic-corpus deploy files, components 2,540, total TEMP 164; no route-count change). Prior prose details not derived from JSON fields left unchanged.

Refresh A0G-03 (27 Dec 2026, K-2 one lane with A0G-05): the 10 `admin/internal/help*` routes reclassified from `ADMIN_OWNED` to kernel owner `PLATFORM_OWNED` (P12-08 `kernelOwnerRules` pattern `admin/internal/help`, `help-status.ts`); explicit route-inclusion scope rule `A0_ROUTE_INCLUSION_SCOPE_V1` (`routeScope` in the JSON): 1,105 admin route rows = 1,103 `ADMIN_SURFACE` + 2 `NOT_ADMIN_SURFACE` (`me/preferences/dashboards/*`), composed of 950 committed admin-route-inventory operations + 155 source-scan routes of admin-prefix controllers; 12 kernel owner rules cover 60 PLATFORM routes on the scanned Platform controllers: 51 are A0 route rows (all `PLATFORM_OWNED` after this change) and 9 non-admin public/feed/inbox routes (`reference/v1` 2, `status` 2, `support/guest-tickets` 2, `support/policy` 1, `webhooks/inbox` 2) are excluded and listed by exact count. Admin-surface share drops from 173 to 163 routes.

## 1. What the surface really is (MEASURED)

| Item | Count | Note |
| --- | --- | --- |
| Registry starting point (`ownership-registry.json`, dir `ops`) | 143 files, 39,078 LOC, 57 models, SHARED, `DUPLICATED_PENDING_REMOVAL` | Marketplace `src/ops` holds only 1 non-spec file (`inventory-zone.ts`) and 10 specs |
| `src/ops` in the platform package | 142 non-spec files, 35,946 code lines (blank and comment lines excluded, so lower than the registry), 75 spec files, 21 controllers in `OpsModule` | plus `enterprise-ops` (16 files) and 33 files of auth policy and cross-zone ports |
| Admin API operations | 1,105 in 111 controllers (1,103 are admin surface; 2 are patient routes `me/preferences/dashboards/:dashboardId`, tagged `NOT_ADMIN_SURFACE`) | 996 from the committed route inventory plus 107 routes under `ops/...` prefixes found only in source (12 controllers missing from `Docs/CONTROL_CENTER_ADMIN_ROUTE_INVENTORY.json`, drift) |
| SPA `apps/ops` (`@kiorly/admin-web`) | 164 routes over 144 page files (224 page components in the JSON include shared sub-pages), 680 files under `src` as counted by the script (a plain file count on disk is 687), 71 e2e files, 98 unit tests | 935 API call sites resolve to 522 distinct endpoints |
| Guide articles | 25 (ar, en, es, fr) | `Docs/help/articles` |
| Admin workers | 2 timers (`control-center-reporting.job.ts`, `control-center-cms-publish.job.ts`) | seat-apply runs at module init |

## 2. Counts per class (MEASURED, 2,540 components)

| Group | Total | ADMIN | MKT | PROV | PROD | PASSPORT | PAY | PLATFORM | OWNER_PORT | SHARED_LIB | TEMP_COMPAT |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Admin API routes | 1,105 | 163 | 507 | 5 | 1 | 95 | 112 | 168 | 0 | 0 | 54 |
| Backend files (controllers, services, modules, logic, ports, workers, clients) | 278 | 137 | 53 | 0 | 0 | 7 | 10 | 19 | 0 | 15 | 37 |
| Backend tests | 119 | 107 | 3 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 6 |
| SPA routes | 164 | 164 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| SPA source files | 582 | 532 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 50 |
| SPA tests, e2e, config, scripts | 179 | 177 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2 |
| Prisma models | 64 | 34 | 0 | 1 | 0 | 9 | 10 | 9 | 1 | 0 | 0 |
| Guide articles | 25 | 25 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Deploy, infra, tooling | 21 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 5 | 13 |
| Contract artifacts | 3 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2 |
| Total | 2,540 | 1,342 | 564 | 6 | 1 | 111 | 132 | 199 | 1 | 20 | 164 |

Headline: only 163 of 1,103 admin-surface API operations (about 15 percent) are Admin-owned (ops 128, enterprise-ops 33, admin-runtime 2). The other 940 are admin-facing routes of other owners that happen to be hosted in the Marketplace process: Marketplace growth, leads and Passport V2/V3 modules (507), Platform control plane, comms, reference data (168), Pay (112), Passport identity registry and EMPI (93), 54 `TEMPORARY_COMPATIBILITY` facade routes (25 of `IdpProviderOpsController`, the Passport IdP projection, and 29 of Commercial Management, which owns no table and writes through six commerce-kernel handles), 5 Provider, 1 Product. `OpsController` itself has 21 routes over 4 owners (7 Marketplace, 5 Provider, 1 Product, 8 Platform). Of the 522 endpoints the SPA calls, 49 are Admin-owned, 229 Marketplace, 74 Provider (138 call sites matched by the frozen provider route rules in `service-route-map.json`), 80 Platform, 45 Pay, 4 Passport, 14 temporary, 16 unresolved (dynamic action segments), 11 public. Moving "the Ops module" is therefore not the same as moving the Admin: the extracted Admin owns the console, 163 routes and 34 ADMIN_OWNED tables (plus the owner-port `ControlCenterJitGrant`); everything else stays with its owner and is reached through a contract.

## 3. Top 10 hard couplings (CODE-READ unless noted)

| # | Coupling | Evidence |
| --- | --- | --- |
| 1 | Synchronous cycle Admin and Marketplace: `GrowthOpsModule` imports `OpsModule` and the customer-success service in process (34 import statements in 18 Marketplace files, 22 in `growth-ops`), while the Ops customer-success service injects Marketplace-owned ports (`MarketplaceOwnedAccess`, provider acquisition and activity policy ports) | `marketplace:apps/api/src/growth-ops/growth-ops.module.ts:22`, `platform:src/ops/control-center-customer-success.service.ts:156`; `ownerGraph.prohibitedSynchronousCycles` |
| 2 | `OpsController` facade injects Catalog, Bookings, Trust, Clinic-circuit ports, `PayService`, `OutboxService`, `MessagingHub`, `EngagementService`, `FlagsService` in one constructor (score 28, top of the ranked couplings) and serves 21 routes of 4 owners (7 Marketplace, 5 Provider, 1 Product, 8 Platform) | `platform:src/ops/ops.controller.ts:41` |
| 3 | Admin has no runtime of its own: Marketplace mounts `OpsModule`, `OpsSafetyConsolePresenceModule` and `EnterpriseOpsModule` from `@kiorly/platform`; the registry says "embedded in both services" | `marketplace:apps/api/src/app.module.ts:25`, `:30`, `:87` |
| 4 | Shared PLATFORM database: 34 Admin-owned tables plus the owner-port `ControlCenterJitGrant` table sit next to identity, Pay and comms tables; 24 files of the scanned admin surface write `AuditLog` directly (27 platform backend files write it in total; `data-split-access` lists 23 owner modules); CMS publish runs 7 `$transaction` blocks; JIT inserts `OutboxEvent` directly | `platform:src/ops/control-center-cms-publish.service.ts:1`, `platform:src/ops/control-center-jit.service.ts:63`; `table-database-map.json` |
| 5 | Direct cross-owner table reads through `ZoneReads` (12 files): PatientProfile, PaymentIntent, SafetyAlert, AccountSanction (17 Passport, 13 Pay, 18 Platform, 3 Provider table reads in the owner graph) | `platform:src/enterprise-ops/patient-account-lookup.ts:26`, `:34` |
| 6 | In-process calls into other owners that earlier counts missed: Commercial Management injects six `ServiceHandles` (`SVC.sitePlans`, `planPriceProposals`, `productPlans`, `offers`, `planInputs`, `commercial`; coupling score 18, 29 routes, now `TEMPORARY_COMPATIBILITY`); enterprise appliers also inject `SVC.partnerOnboarding` (Provider), `OrganizationRegistryService`, `ReliabilityService` and `AuthSessionService` (score 15). Bindings of three handles were not found in the scanned source (UNVERIFIED owner: commerce kernel assumed) | `platform:src/ops/control-center-commercial-management.service.ts:66-71`, `platform:src/enterprise-ops/enterprise-appliers.service.ts:37` |
| 7 | Authorisation policy is duplicated by hand: route to workspace and role tables in the shared package, mirrored in the SPA (27 console roles, 3 workspaces, drift tests keep them in step) | `platform:src/auth/control-center-workspaces.ts:1`, `marketplace:apps/ops/src/lib/workspaces.ts:2` |
| 8 | One Marketplace-wide OpenAPI file (1,723 paths) is the only contract; the SPA client is generated from it | `marketplace:apps/ops/scripts/gen-api.mjs:8`, `apps/api/openapi/kiorly-api.v1.openapi.json` |
| 9 | Shared code reads an owner-port table on the hot path: `jwt-auth.guard.ts` (SHARED_LIBRARY, embedded in every service) reads `ControlCenterJitGrant` (owner-port class `OWNER_PORT`: kernel-owned `PLATFORM` data reached only through the signed S1 read-only port `jit-grant-owner`, G1 design `AH_C2_G1_JIT_GRANT_PORT_DESIGN_2026-12-27.md`) on every authenticated request, so the grant table is an enforcement source today; the patient service also deletes `DashboardLayout` rows by `sub` (mixed table) | `platform:src/auth/jwt-auth.guard.ts:96`, `:99`, `platform:src/patient/patient.service.ts:259` |
| 10 | Delivery coupling: the SPA is built and synced by the Marketplace deploy workflow, the host-edition logic still refuses by host family, and 71 SPA endpoints are routed to Provider Services by an edge path table | `marketplace:.github/workflows/deploy-kx-test.yml:114`, `scripts/build-frontends.sh:43`, `apps/ops/src/lib/edition.ts:1`, `infra/kx-test-services/Caddyfile.services.snippet:10` |

Directory-level import graph of the two backend roots has 0 cycles; the cycle in row 1 only exists across the package boundary and at owner level.

## 4. Models: 64 touched, not 57 Admin models

Of the 57 registry models: 31 ADMIN_OWNED, 1 OWNER_PORT (`ControlCenterJitGrant`, kernel owner `PLATFORM`, S1 port `jit-grant-owner`, not an Admin table; N7/G1 design `AH_C2_G1_JIT_GRANT_PORT_DESIGN_2026-12-27.md`), 10 PAY_OWNED (8 are in `table-database-map.json` `payLedger.models`, plus `CommissionClaim` and `MarketplaceCommissionAccrual`, which the map leaves `SHARED` and outside `payLedger`; both `UNVERIFIED`), 8 PLATFORM_OWNED, 6 PASSPORT_OWNED, 1 PROVIDER_OWNED. Seven more are read or written by Ops code but are not in the registry list (for example `ControlCenterCustomRole`, `ControlCenterGovernedAction`, `ConductReport`, three `Identity*` tables). Reader and writer tests no longer count shared-library files (auth guard, ports) as Admin, and Help counts as Admin (internal staff only); shared-library readers are listed per model in `sharedLibraryReaders`. Every ADMIN_OWNED table is placed in the shared PLATFORM database today (basis `inferred`); one global placement decision (logical `kiorly_admin`, expand-contract, owner of the DDL) is recorded in `views.placementDecision` (`UNVERIFIED`). Adopted `A0G-04` owner decision table (`_docs/admin-separation/ADMIN_A0G04_MODEL_OWNER_DECISION_TABLE_2026-12-27.md`, merged PR 814; coordinator ANSWER `20261227T1640Z`): `declaredOwner` is recorded for 34 of the 35 models it covers — 32 `ADMIN` (ADMIN_OWNED), 1 `SPLIT` (`DashboardLayout`), 1 `PLATFORM` (`ControlCenterJitGrant`, owner-port class `OWNER_PORT`) — and `ControlCenterAccessReviewCampaign` stays `null` (PROVISIONAL, no `declaredOwner` until the writer pass, owner table row 7 and reviewer N2); the physical database stays `PLATFORM` for all.

### 4a. Coordinator decisions of 27 Dec 2026 (13 models, class A or B, no founder item)

JSON `counts.models`: 36 `decisionType: DECIDED` (13 with `coordinatorDecision` in this table + 23 adopted from the A0G-04 owner table with `declaredOwner: ADMIN`), 7 `CONTRACT_REQUIRED`, 0 pending owner decision, and 1 ADMIN_OWNED model with no decision flag (`ControlCenterAccessReviewCampaign`, PROVISIONAL).

Accepted from the independent reviewer proposal. "Move" means to the future `kiorly_admin` logical database, expand-contract, only after the named contract exists. Recorded per model in the JSON (`coordinatorDecision`).

| Model | Decision | Class | Move |
| --- | --- | --- | --- |
| `CmsContentDocument`, `CmsContentVersion` | Admin is the sole writer; publish emits one signed, versioned `cms.content.published` event into a Marketplace-owned read table; platform content-i18n also reads through that contract (it reads the tables today, `content-i18n.service.ts:98,100`) | A | after the event contract and consumer table exist |
| `CmsPublishStaging` | Admin writes at publish; public-site serves from its own read table, never a synchronous call to Admin | A | same |
| `CmsDamAsset` | Admin owns metadata and lifecycle; only CLEAN and published assets are projected; a revoke event removes withdrawn assets (fail closed); binary delivery stays on the CDN path | A | after event and consumer list exist |
| `ControlCenterSupportTicket` | Admin; Help is an Admin module so both writers are Admin | A | first A4 batch |
| `DashboardLayout` | split by audience: console layouts to Admin; patient rows stay with the patient owner; erase-by-`sub` must filter by prefix | A | console rows only, after the split |
| `InternalStaffMember` | Admin owns the roster workflow; Passport stays authority for identity and role claims; offboarding calls a Passport contract | A | after `actor-directory` reads an Admin directory contract |
| `ControlCenterCustomRole`, `ControlCenterRoleDelegation` | Admin owns the workflow; Passport stays authority for role claims; consumers fail closed on a missing definition | A | after a read-only role-definition snapshot exists |
| `ControlCenterJitGrant` | Kernel-owned owner-port model (N7/G1): `PLATFORM` owns the JIT elevation grant in canonical DB `PLATFORM`; reached only through the signed read-only S1 owner-read port `jit-grant-owner` (TTL <= 30 s; typed 503 on owner failure that grants nothing). Admin keeps request, approval and revoke workflow only through the owner port, never an Admin table; not in batch 1 and never moved to `kiorly_admin`. N7 port-plan row: `_docs/separation/AH_C2_PHASE_B_PORT_PLAN_2026-12-27.md`; G1 design: `_docs/separation/AH_C2_G1_JIT_GRANT_PORT_DESIGN_2026-12-27.md` (runtime NOT_STARTED, A0G-06); relocating enforcement is a privileged-access change (class G, founder only, not asked) | A | not in batch 1; stays `PLATFORM` via the S1 port after G1 lands |
| `ControlCenterSeatAssignment` | Admin apply worker owns the projection; Passport MAPR is the source of truth; add a reconcile job | A | after the role snapshot contract |
| `CommissionClaim`, `MarketplaceCommissionAccrual` | Pay owns them; never moved or duplicated into Admin; Admin consumes a Pay admin API or read model; flagged for the Pay owner together with the rest of the commission family | B | never in `kiorly_admin` |

Needing a contract, not a decision (7, `CONTRACT_REQUIRED`): `AuditLog` (platform audit writer API), `OutboxEvent` (own copy through the outbox library), `AuthSession` (session revoke contract), `PatientProfile` (masked owner reads), `DataRequest`, `AccountSanction`, `ConductReport` (reliability owner API).

Open for the Pay owner (not decided here): add the commission family (`CommissionRun`, `CommissionAttempt`, `CommissionTimeline`, `CommissionPolicy`, rate tables and the two models above) to the Pay data-ownership map and publish the admin read API; no data move.

## 5. Proposed repository structure (`kiorly-admin-control-center`, DESIGN, not built)

| Path | From | Size today |
| --- | --- | --- |
| `apps/web` | `apps/ops` | 144 pages, 164 routes, 25 articles, 71 e2e |
| `apps/api` | ADMIN_OWNED files of `ops`, `enterprise-ops`, `help` and the 171 routes | 136 backend files |
| `apps/worker` | the two timer jobs, seat apply, exception sweeps | 2 workers |
| `prisma/` | the 34 ADMIN_OWNED models, own migration prefix; `ControlCenterJitGrant` is `OWNER_PORT` (`PLATFORM`, S1 port `jit-grant-owner`) and is not an Admin table | after the placement decision; `declaredOwner` from the A0G-04 owner table: 32 ADMIN, 1 SPLIT (`DashboardLayout`), 1 PLATFORM (`ControlCenterJitGrant`); `ControlCenterAccessReviewCampaign` provisional with no `declaredOwner` |
| `contracts/` | Admin OpenAPI, consumer contracts for owner admin APIs and product billing reads, route classification | replaces the Marketplace-wide file |
| `infra/` | hosting for one origin per environment, three workspaces | 11 deploy and infra references today |

Not in the repository: the 930 admin-facing routes of other owners (they stay in their repositories behind owner contracts), the identity, Pay, comms and audit tables.

## 6. Phase order adjustments (A1 to A6)

1. A1 first target is the in-process cycle: replace `ops-public` and `ops-growth-public` (34 inbound imports) and the 6 Marketplace-owned ports Admin injects with contracts, decide where provider follow-up and the customer-success read model live, then add the Admin OpenAPI and owner contracts (Pay, Passport session revoke and org registry, reliability, audit writer, outbox). Also bring the `ServiceHandles` edges (Commercial Management, partner onboarding) into the same graph and replace them with owner contracts. Exit criterion: zero in-process edges (injection, import, direct table access, handle) in `ownerGraph` between Admin and any other owner; the current graph has one prohibited synchronous cycle (Admin and Marketplace).
2. A2 (frontend) can start in parallel with A1 against the current API because the SPA is already HTTP-only; it must also remove the host-edition logic, local UI primitives and brand copies, and regenerate its client from the Admin contract. It cannot cut over before A1.
3. Split A3 into A3a (Admin runtime for the 171 Admin-owned routes and 2 workers) and A3b (owners expose admin APIs the console calls: Pay 112, Platform 158, Passport 93 plus 2 patient routes that move out of the admin surface, Marketplace 507, Provider 5, 54 facade routes that follow their owner contracts, plus the 71 endpoints already served by Provider Services). Do not move controllers that belong to other owners.
4. A4 batches follow the adopted A0G-04 owner decision table (`ADMIN_A0G04_MODEL_OWNER_DECISION_TABLE_2026-12-27.md`): 34 ADMIN_OWNED models carry a decided owner (32 declaredOwner ADMIN; `DashboardLayout` SPLIT by audience) and only `ControlCenterAccessReviewCampaign` stays ADMIN_OWNED without a decision flag (PROVISIONAL until the writer pass); `ControlCenterSupportTicket` is ADMIN_OWNED. Not in batch 1: CMS tables (after the `cms.content.published` contract), console `DashboardLayout` rows (after the audience split), `InternalStaffMember`, custom role, role delegation and seat assignment (shared code reads or enforces them), `ControlCenterJitGrant` is not an Admin table (owner-port class `OWNER_PORT`: kernel-owned `PLATFORM` data reached through the signed S1 read-only port `jit-grant-owner` per the N7 port-plan row and G1 design `AH_C2_G1_JIT_GRANT_PORT_DESIGN_2026-12-27.md`, never moved to `kiorly_admin`); the shared auth guard is its reader today. Commission tables never move.
5. A5 routing: the edge needs one rule table per owner for the 522 endpoints (or an Admin BFF); today the Provider rules live in a Caddy snippet.
6. A6 retires 164 `TEMPORARY_COMPATIBILITY` components (list in the JSON by `class`), the 11 Marketplace `ops` files and the registry entry; no deletion without the existing approvals.

## 7. Limits

- `UNVERIFIED`: owner of the `SVC.sitePlans`, `planPriceProposals` and `offers` handles (bindings not found in the scanned source; commerce kernel assumed), owner of the writers of `SafetyAlert` (none found), `--strict` failing path (only the passing path was run), and dir-level owner classes for platform directories (identity, kernel, finance documents, commissions) rest on directory names and the registry zone; each is labelled in the `rules` table. The Provider Services repository was not read, so 138 SPA call sites are classed PROVIDER by the frozen route rules only.
- Reads through ports or by string name (not by a Prisma delegate in source) are not counted; regex extraction is used for events, flags and schedulers, so `views.events` shows 2 producers and no consumers (handlers may register through the outbox library).
- The route inventory join uses the committed `CONTROL_CENTER_ADMIN_ROUTE_INVENTORY.json`; 107 source-only routes are added from source and flagged `source: source-scan`.
- Admin health, G06 502 root cause and the failure drills are other A0 tasks and are not covered here.
