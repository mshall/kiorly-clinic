# Admin Control Center ownership inventory (phase A0, task 2)

Date: 27 Dec 2026. Owner: claude-coordinator (programme), Claude A0 (this inventory). Status: `BUILT` (script and JSON), counts `MEASURED`, classes `CODE-READ` unless a row says `UNVERIFIED`. No product code, flag, gate, deploy or data was touched. The private local-only product is out of scope and not named.

Machine-readable result: `_docs/admin-separation/ADMIN_OWNERSHIP_INVENTORY_2026-12-27.json` (2,535 components, one per line, plus a `rules` table with the one-line justification of every rule, the owner graph, the SPA to API mapping and the model decisions). Generator: `scripts/admin-separation/inventory-ops.mjs` with classification tables in `scripts/admin-separation/inventory-ops.rules.mjs` (offline, deterministic: two runs are byte-identical, `--strict` exits 1 on any unclassified component; currently 0).

Inputs (recorded in the JSON `inputs`): Marketplace `origin/main` `44fce9a2`; platform package `mshall/kiorly-backend-components` at the pinned ref `75e4728b` (0.44.1), because the Ops and Enterprise-Ops backend code lives in that package and Marketplace only mounts it (`apps/api/src/app.module.ts:25,30,87`). Rerun recipe is in the script header.

## 1. What the surface really is (MEASURED)

| Item | Count | Note |
| --- | --- | --- |
| Registry starting point (`ownership-registry.json`, dir `ops`) | 143 files, 39,123 LOC, 57 models, SHARED, `DUPLICATED_PENDING_REMOVAL` | Marketplace `src/ops` holds only 1 non-spec file (`inventory-zone.ts`) and 10 specs |
| `src/ops` in the platform package | 142 non-spec files, 35,987 code lines (blank and comment lines excluded, so lower than the registry), 75 spec files, 21 controllers in `OpsModule` | plus `enterprise-ops` (16 files) and 33 files of auth policy and cross-zone ports |
| Admin API operations | 1,103 in 110 controllers | 996 from the committed route inventory plus 107 routes under `ops/...` prefixes found only in source (12 controllers missing from `Docs/CONTROL_CENTER_ADMIN_ROUTE_INVENTORY.json`, drift) |
| SPA `apps/ops` (`@kiorly/admin-web`) | 164 routes, 144 page files, 680 files under `src`, 71 e2e files, 98 unit tests | 935 API call sites resolve to 522 distinct endpoints |
| Guide articles | 25 (ar, en, es, fr) | `Docs/help/articles` |
| Admin workers | 2 timers (`control-center-reporting.job.ts`, `control-center-cms-publish.job.ts`) | seat-apply runs at module init |

## 2. Counts per class (MEASURED, 2,535 components)

| Group | Total | ADMIN | MKT | PROV | PROD | PASSPORT | PAY | PLATFORM | SHARED_LIB | TEMP_COMPAT |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Admin API routes | 1,103 | 202 | 507 | 5 | 1 | 93 | 112 | 158 | 0 | 25 |
| Backend files (controllers, services, modules, logic, ports, workers, clients) | 277 | 139 | 53 | 0 | 0 | 7 | 10 | 19 | 15 | 34 |
| Backend tests | 119 | 108 | 3 | 0 | 0 | 0 | 0 | 3 | 0 | 5 |
| SPA routes | 164 | 164 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| SPA source files | 582 | 532 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 50 |
| SPA tests, e2e, config, scripts | 179 | 177 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2 |
| Prisma models | 64 | 35 | 1 | 1 | 0 | 9 | 9 | 9 | 0 | 0 |
| Guide articles | 25 | 25 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Deploy, infra, tooling | 19 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 5 | 11 |
| Contract artifacts | 3 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 2 |
| Total | 2,535 | 1,385 | 565 | 6 | 1 | 109 | 131 | 189 | 20 | 129 |

Headline: only 202 of 1,103 admin API routes (18 percent) are Admin-owned (ops 159, enterprise-ops 33, help 10). The rest are admin-facing routes of other owners that happen to be hosted in the Marketplace process: Marketplace growth, leads and Passport V2/V3 modules (507), Platform control plane, comms, reference data (158), Pay (112), Passport identity registry and EMPI (93), 25 `TEMPORARY_COMPATIBILITY` facade routes of `OpsController`. Of the 522 endpoints the SPA calls, 49 are Admin-owned, 229 Marketplace, 74 Provider (138 call sites matched by the frozen provider route rules in `service-route-map.json`), 80 Platform, 45 Pay, 4 Passport, 14 temporary, 16 unresolved (dynamic action segments), 11 public. Moving "the Ops module" is therefore not the same as moving the Admin: the extracted Admin owns the console, 202 routes and 35 tables; everything else stays with its owner and is reached through a contract.

## 3. Top 10 hard couplings (CODE-READ unless noted)

| # | Coupling | Evidence |
| --- | --- | --- |
| 1 | Synchronous cycle Admin and Marketplace: `GrowthOpsModule` imports `OpsModule` and the customer-success service in process (34 import statements in 18 Marketplace files, 22 in `growth-ops`), while the Ops customer-success service injects Marketplace-owned ports (`MarketplaceOwnedAccess`, provider acquisition and activity policy ports) | `marketplace:apps/api/src/growth-ops/growth-ops.module.ts:22`, `platform:src/ops/control-center-customer-success.service.ts:156`; `ownerGraph.prohibitedSynchronousCycles` |
| 2 | `OpsController` facade injects Catalog, Bookings, Trust, Clinic-circuit ports, `PayService`, `OutboxService`, `MessagingHub`, `EngagementService`, `FlagsService` in one constructor and serves 25 routes of 5 owners | `platform:src/ops/ops.controller.ts:41` |
| 3 | Admin has no runtime of its own: Marketplace mounts `OpsModule`, `OpsSafetyConsolePresenceModule` and `EnterpriseOpsModule` from `@kiorly/platform`; the registry says "embedded in both services" | `marketplace:apps/api/src/app.module.ts:25`, `:30`, `:87` |
| 4 | Shared PLATFORM database: 35 Admin tables sit next to identity, Pay and comms tables; 24 Admin files write `AuditLog` directly (23 owner modules write it); CMS publish runs 7 `$transaction` blocks; JIT inserts `OutboxEvent` directly | `platform:src/ops/control-center-cms-publish.service.ts:1`, `platform:src/ops/control-center-jit.service.ts:63`; `table-database-map.json` |
| 5 | Direct cross-owner table reads through `ZoneReads` (12 files): PatientProfile, PaymentIntent, SafetyAlert, AccountSanction (17 Passport, 13 Pay, 18 Platform, 3 Provider table reads in the owner graph) | `platform:src/enterprise-ops/patient-account-lookup.ts:26`, `:34` |
| 6 | Governed actions apply in process: `OrganizationRegistryService`, `ReliabilityService` and `AuthSessionService` are called and sanction and role state is written next to it | `platform:src/enterprise-ops/enterprise-appliers.service.ts:3`, `:29` |
| 7 | Authorisation policy is duplicated by hand: route to workspace and role tables in the shared package, mirrored in the SPA (27 console roles, 3 workspaces, drift tests keep them in step) | `platform:src/auth/control-center-workspaces.ts:1`, `marketplace:apps/ops/src/lib/workspaces.ts:2` |
| 8 | One Marketplace-wide OpenAPI file (1,723 paths) is the only contract; the SPA client is generated from it | `marketplace:apps/ops/scripts/gen-api.mjs:8`, `apps/api/openapi/kiorly-api.v1.openapi.json` |
| 9 | Inbound writers into tables in the Admin set: Help creates `ControlCenterSupportTicket` rows, patient service deletes `DashboardLayout` rows (mixed table) | `platform:src/help/help.service.ts:218`, `platform:src/patient/patient.service.ts:259` |
| 10 | Delivery coupling: the SPA is built and synced by the Marketplace deploy workflow, the host-edition logic still refuses by host family, and 71 SPA endpoints are routed to Provider Services by an edge path table | `marketplace:.github/workflows/deploy-kx-test.yml:114`, `scripts/build-frontends.sh:43`, `apps/ops/src/lib/edition.ts:1`, `infra/kx-test-services/Caddyfile.services.snippet:10` |

Directory-level import graph of the two backend roots has 0 cycles; the cycle in row 1 only exists across the package boundary and at owner level.

## 4. Models: 64 touched, not 57 Admin models

Of the 57 registry models: 32 ADMIN_OWNED, 9 PAY_OWNED (the `payLedger` set), 8 PLATFORM_OWNED, 6 PASSPORT_OWNED, 1 MARKETPLACE_OWNED, 1 PROVIDER_OWNED. Seven more are read or written by Ops code but are not in the registry list (for example `ControlCenterCustomRole`, `ControlCenterGovernedAction`, `ConductReport`, three `Identity*` tables). Every ADMIN_OWNED table is placed in the shared PLATFORM database today (basis `inferred`); one global placement decision (logical `kiorly_admin`, expand-contract, owner of the DDL) is recorded in `views.placementDecision` (`UNVERIFIED`).

Needing an owner decision (13, coordinator unless noted; `decisionType = OWNER_DECISION` in the JSON):

| Model | Question |
| --- | --- |
| `CmsContentDocument`, `CmsContentVersion`, `CmsPublishStaging`, `CmsDamAsset` | Admin writes, public-site reads: pick the published-content contract (event or snapshot) and who serves `public/cms-dam` before moving |
| `ControlCenterSupportTicket` | Written by Admin and by Help: Admin ticket write API called by Help, or Help moves into Admin |
| `DashboardLayout` | Mixed Admin and patient layouts in one table: split by audience |
| `InternalStaffMember` | Staff roster: Admin record or Passport read |
| `ControlCenterCustomRole`, `ControlCenterRoleDelegation`, `ControlCenterJitGrant`, `ControlCenterSeatAssignment` | Keep only as workflow or projection records; enforcement stays Passport. Founder only if it changes an authorisation control (classes D to G) |
| `CommissionClaim`, `MarketplaceCommissionAccrual` | Pay or Marketplace owns claims and accrual; founder only if it moves a financial control |

Needing a contract, not a decision (7, `CONTRACT_REQUIRED`): `AuditLog` (platform audit writer API), `OutboxEvent` (own copy through the outbox library), `AuthSession` (session revoke contract), `PatientProfile` (masked owner reads), `DataRequest`, `AccountSanction`, `ConductReport` (reliability owner API).

## 5. Proposed repository structure (`kiorly-admin-control-center`, DESIGN, not built)

| Path | From | Size today |
| --- | --- | --- |
| `apps/web` | `apps/ops` | 144 pages, 164 routes, 25 articles, 71 e2e |
| `apps/api` | ADMIN_OWNED files of `ops`, `enterprise-ops`, `help` and the 202 routes | 139 backend files, 25 services |
| `apps/worker` | the two timer jobs, seat apply, exception sweeps | 2 workers |
| `prisma/` | the 35 ADMIN_OWNED models, own migration prefix | after the placement decision |
| `contracts/` | Admin OpenAPI, consumer contracts for owner admin APIs and product billing reads, route classification | replaces the Marketplace-wide file |
| `infra/` | hosting for one origin per environment, three workspaces | 11 deploy and infra references today |

Not in the repository: the 905 admin-facing routes of other owners (they stay in their repositories behind owner contracts), the identity, Pay, comms and audit tables.

## 6. Phase order adjustments (A1 to A6)

1. A1 first target is the in-process cycle: replace `ops-public` and `ops-growth-public` (34 inbound imports) and the 6 Marketplace-owned ports Admin injects with contracts, decide where provider follow-up and the customer-success read model live, then add the Admin OpenAPI and owner contracts (Pay, Passport session revoke and org registry, reliability, audit writer, outbox). Exit criterion: zero in-process edges in `ownerGraph` for the cycle pair.
2. A2 (frontend) can start in parallel with A1 against the current API because the SPA is already HTTP-only; it must also remove the host-edition logic, local UI primitives and brand copies, and regenerate its client from the Admin contract. It cannot cut over before A1.
3. Split A3 into A3a (Admin runtime for the 202 routes and 2 workers) and A3b (owners expose admin APIs the console calls: Pay 112, Platform 158, Passport 93, Marketplace 507, Provider 5 plus the 71 endpoints already served by Provider Services). Do not move controllers that belong to other owners.
4. A4 depends on the 13 owner decisions; start with the 22 ADMIN_OWNED tables that have no external writer and no decision flag (cost, exception, report, defect, customer success, compliance, incident), and leave CMS, support ticket, layout and role tables until decided.
5. A5 routing: the edge needs one rule table per owner for the 522 endpoints (or an Admin BFF); today the Provider rules live in a Caddy snippet.
6. A6 retires 129 `TEMPORARY_COMPATIBILITY` components (list in the JSON by `class`), the 11 Marketplace `ops` files and the registry entry; no deletion without the existing approvals.

## 7. Limits

- `UNVERIFIED`: dir-level owner classes for platform directories (identity, kernel, finance documents, commissions) rest on directory names and the registry zone; each is labelled in the `rules` table. The Provider Services repository was not read, so 138 SPA call sites are classed PROVIDER by the frozen route rules only.
- Reads through ports or by string name (not by a Prisma delegate in source) are not counted; regex extraction is used for events, flags and schedulers, so `views.events` shows 2 producers and no consumers (handlers may register through the outbox library).
- The route inventory join uses the committed `CONTROL_CENTER_ADMIN_ROUTE_INVENTORY.json`; 107 source-only routes are added from source and flagged `source: source-scan`.
- Admin health, G06 502 root cause and the failure drills are other A0 tasks and are not covered here.
