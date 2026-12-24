# AH-C6: tenant and regional isolation, turned into verifiable checks (W89, 2026-12-24)

Status: DOC ONLY. No product code changed, nothing run against a live system. Author: Claude (W89). Public repo: no secrets, account ids, IPs or emails; any private detail goes to `_private-findings/`.
Evidence labels: CODE-READ (file:line at the revision named), DESIGN, UNVERIFIED. Nothing in this file is MEASURED.
Revisions read (local `origin/main` refs, read-only, no checkout touched): Clinic `b5e49c96`; marketplace `925dac24`; provider-services `9e5c373` (local ref, GitHub main may be newer, UNVERIFIED delta); backend-components `8d64082`; workspace (`kiorex-v2` checkout) `13787f46`.
Paths: `bc:` backend-components, `ps:` provider-services, `mp:` marketplace, `ws:` workspace, no prefix = Clinic.

## 1. What the existing design says

| Source | What it fixes |
|---|---|
| `audits/AH-C6.md` (F1 to F9, gap table rows 1 to 17) | Region is config metadata only (F1); one DB and one peer per service (F2); signed port envelope has no tenant/market/region claim (F3); app-level tenant scoping, zero RLS in provider, marketplace, components (F4); caches, quotas, outbox fairness (F5, F6); `@default("EG")` (F7); no replication found in IaC (F8). |
| `designs/TENANT_REGION_CLAIMS_DESIGN_2026-12-23.md` (W15) | Claims on ports (`X-Kiorly-Claims` + signature, modes off/observe/enforce, section 3), `AuditLog.market/orgId/cell` (section 4), outbox partitioning (section 5), RLS pilot on `ClinicSiteBooking` with non-owner role tests (section 7), phases P0 to P6 (section 8). Its test list (section 6, 7.2) is the DESIGN source for rows T-20 to T-26 below. |
| `designs/ARCHITECTURE_FITNESS_FUNCTIONS_DESIGN_2026-12-23.md` F-09 | "Tenant and region claim presence": required-field, shadow, baseline 0 percent, defined after W15. |
| `ws:tools/fitness/registry.json` (#497, `27b17d5c`) | F-01 to F-09, kinds `no-cycle, ratchet-max, size-growth, forbidden-pattern, required-field, set-equal, allowed-values, default-policy`; each entry needs a `bad/case.json` and `good/case.json` fixture; F-09 fixture shape today: `{"items":[{"id":"booking.statusByReference","tenantId":"t"}]}` (good) vs an item without `tenantId` (bad). Validate with `node tools/fitness/validate.mjs`, `node --test tools/fitness/`. |
| `platform/data-cells.json` + `apps/api/src/markets/data-residency.node.test.ts` (Clinic) | Egypt production = Path A, cell `frankfurt`, `eu-central-1`; cell `cairo` is `me-south-1` and "prepared only" (`data-cells.json:9`). Directive section 17 says Egypt production = Huawei Cairo; the registry does not model it (AH-C6 F1, open question 1). |
| `PROVIDER_ACTIVATION_RUNBOOK.md`, `READINESS_LEVELS.md`, ADR-055 (marketplace, Proposed) | Cell model is a founder decision (P0 in the design); checks below must not assume it. |

Important correction to the audit: AH-C6 F4 says "zero RLS in all three repos". That is true for provider, marketplace and backend-components. **Clinic has RLS on two tables** (`apps/api/prisma/migrations/20270411090000_v42_fi_action_center/migration.sql:22-27`, `fi_action`, `fi_action_event`, policy on `current_setting('app.org_id', true)`), and the only code that sets `app.org_id` is `apps/api/src/provider-host/provider-host.service.ts:24-28` (CODE-READ). See gap G-04.

## 2. Test matrix

Legend. Layer: U unit, I integration (private DB), S static scan, X two-service (private TEST stack only, after the TEST lock). "Extend" names a file that exists on origin/main today; "New" means no suite exists. Owners are in section 5.

### 2.1 Tenant isolation (row scoping by tenant key)

Tenant key per repo (CODE-READ): Clinic `tenantId` (959 schema mentions) plus `clinicId` branch scope (194); provider `organizationId` / `orgId` / `clinicId` / `tenantId` (AH-C6 F4 counts, inconsistent); marketplace `orgRef` for EMPI, `sub` for patient-owned rows; pay `clinicId` + `product` (`bc:src/pay/orchestration/pay-orchestrator.service.ts:156-158`).

| ID | Area | Check (positive and negative) | L | Extend (exact) | Status today |
|---|---|---|---|---|---|
| T-01 | Clinic, all routes | A cannot read or write B's objects with B's ids on any route; detector positive control; ANON sweep; machine API client; no 5xx on foreign ids | I | `apps/api/src/e03-tenant-isolation.integration.test.ts` (sweeps the OpenAPI document) | EXISTS (needs `test_*` DB or CI). Gap: `SKIP_MUTATING = [/^\/auth\//, /^\/webhooks\//]` (`:62`) and a mutation with no foreign id in path is skipped (`:238`). Add body-id cases (T-02). |
| T-02 | Clinic, body and query ids | Foreign id supplied in the body or query (not the path) is rejected for every DTO that has an `*Id` field | I | New case in the same file, driven from OpenAPI request-body schemas | BUILT, FIXTURE_TESTED 25 Dec (W152): `apps/api/src/e03b-body-id-sweep.integration.test.ts` + unit gate `common/isolation-checks/body-id-sweep.node.test.ts` (route list generated from OpenAPI, shrink-only allow-list). Findings are private. |
| T-03 | Clinic patients, visits | per-organisation numbering, A cannot amend or finalize B's records | I | `apps/api/src/patients/e11-e12-tenant-isolation.integration.test.ts` | EXISTS |
| T-04 | Clinic branch scope | branch-scoped admin sees only own clinic; revoke removes access | I | `apps/api/src/invoices/e04-clinic-scope.integration.test.ts`, `apps/api/src/encounters/encounter-branch-scope.integration.test.ts` | EXISTS |
| T-05 | Clinic matrix coverage | every cell of `ISOLATION_MATRIX` has a suite; `coveredBy: null` fails | U | `apps/api/src/common/isolation-matrix.node.test.ts` (cells for read, mutation, search, export, job, file, cache, backup, event, report) | EXISTS. Add cells: `queue/outbox`, `messaging`, `pay refund`, `RLS`. |
| T-06 | Clinic export and restore | uploaded org backup cannot cross tenants | U | `apps/api/src/admin/data-explorer/org-backup-safe.security.node.test.ts` | EXISTS |
| T-07 | Clinic pay refunds | `KiorlyPayment` read by id then flag check by `p.tenantId`; refund of foreign payment by a non-operator is denied | I | New next to `apps/api/src/billing/pay/pay-collections.integration.test.ts` | GAP (G-06) |
| T-08 | Provider org-scoped actions | `ORGANIZATION_SCOPE_FORBIDDEN` for a user of org A acting on org B, for every org-scoped controller | I | `ps:apps/api/test/professional.int.spec.ts`, `professional-round2.int.spec.ts` (grep hits), `provider-sites.int.spec.ts`, `provider-applications.int.spec.ts` | PARTIAL: per-module, no sweep like T-01 |
| T-09 | Provider sweep | OpenAPI-driven foreign-id sweep (T-01 pattern) over provider routes | I | New `ps:apps/api/test/tenant-isolation-sweep.int.spec.ts`, copy the pattern, not the code (move the helper to `bc` testkit: shared-components rule) | GAP |
| T-10 | Provider sites (future) | `ClinicSiteBooking`, `ClinicSiteQuote` of site A unreadable through site B ids; guest flows | I | `ps:apps/api/src/provider-site-clinic/clinic-site.unit.spec.ts` plus `ps:apps/api/test/provider-sites.int.spec.ts` | PARTIAL (store-level, see G-01) |
| T-11 | Marketplace org and control-centre tuples | tuple isolation for support and customer-success queues | I | `mp:apps/api/test/control-center-support-tuple-isolation.int.spec.ts`, `control-center-customer-success-tuple-isolation.int.spec.ts` | EXISTS |
| T-12 | Marketplace patient-owned rows | `sub`-scoped reads (care-hub resolution, passport) return 404 for another sub | I | `mp:apps/api/test/passport-care.int.spec.ts`, `health-passport.int.spec.ts`, `passport-v2-g5.int.spec.ts` (grep hits for cross-tenant wording; assertions not read, UNVERIFIED) | UNVERIFIED |
| T-13 | Pay | payment of clinic A and product X unreadable with scope of B or product Y (positive: `get` returns "never reveal another tenant's payment") | U/I | `bc:src/pay/pay-edge.unit.spec.ts` / new `bc:src/pay/pay-tenant-scope.unit.spec.ts`; marketplace `apps/api/test/pay-*.int.spec.ts` | PARTIAL: `get` is scoped; `getIntent` and Control Centre read are not (G-02) |
| T-14 | Passport / EMPI | `resolve(orgRef, localPatientRef)` of org A never returns org B mapping; `linkLocal` with a foreign `orgRef` is rejected for an operator bound to another org | I | `mp:apps/api/test/empi-service.int.spec.ts`, `empi-linking.int.spec.ts`, `empi-http.int.spec.ts` | PARTIAL: `orgRef` is a caller argument (G-05) |
| T-15 | Messaging | contact window keyed `(market, addressHash)` never reused across markets; templates are global by design (document it); quiet-hours cache keyed by market | U | `bc:src/messaging/sender.unit.spec.ts`, `single-sender.unit.spec.ts`, `whatsapp/wa-send.unit.spec.ts` (+ new `wa-window` market case) | PARTIAL (`bc:src/messaging/whatsapp/wa-store.ts:10,16,37`) |
| T-16 | Cache keys | every in-process cache key contains the tenant or market dimension it depends on | S + U | Clinic cell `P0.06-cache-scope` in `isolation-matrix.node.test.ts`; `GrowthConfigService` key `kind|market` (`mp:apps/api/src/growth/config/growth-config.service.ts:116-122`, ORG scope not in key per AH-C6 F5) | PARTIAL |
| T-17 | Outbox fairness | tenant A 1,000 rows cannot starve tenant B's 5 | U/I | New file next to `bc:src/outbox/outbox.service.ts` (design W15 section 6) | GAP (needs lease PR) |
| T-18 | Assignment-scoped query kernel | tuples fail closed on dimension without column | U | `bc:src/common/assignment-scoped-query.unit.spec.ts`, `abac-dimensions.unit.spec.ts` | EXISTS; adoption is the gap (AH-C6 F4) |
| T-19 | Audit rows | an audit row carries tenant and market; none written outside the extended client | U + S | `bc:src/ops/audit-integrity.service.ts` spec (new), design W15 section 4 | GAP in provider and marketplace; Clinic `auditLog.create` already carries `tenantId` (CODE-READ `billing-platform/kiorly-pay-refunds.service.ts:43`) |

### 2.2 Cross-tenant negative tests on signed ports and DB (defence in depth)

| ID | Check | L | Extend | Status |
|---|---|---|---|---|
| T-20 | Port claims: old/new caller x old/new callee x off/observe/enforce; tamper `mkt`/`org`/path/body each gives 401; body market differs from claim gives 403 `CLAIM_MISMATCH`; wrong cell 409 | U | `bc:src/service-ports/port-caller-allow.unit.spec.ts` (pattern), `http-port-transport-hardening.unit.spec.ts`; vectors in `kiorly-contracts` `src/hmac.ts` tests | DESIGN only (W15 section 6) |
| T-21 | Caller allow-list: a caller not in `SEPARATION_PORT_ALLOWED_CALLERS` gets 403; default (unset) is any pair-secret holder (document as accepted risk until claims `enforce`) | U | `bc:src/service-ports/port-caller-allow.unit.spec.ts` | EXISTS |
| T-22 | RLS pilot, non-owner role: A cannot read, update, delete B rows; insert with wrong org fails; Stage A unset context returns rows, Stage B none; no leak on pooled connection | I | New `ps` integration spec for `ClinicSiteBooking` (W15 section 7.2) | DESIGN only |
| T-23 | Clinic RLS tables `fi_action`, `fi_action_event`: with the application role, org A context sees only A rows; no context returns none; the role is not the table owner or `FORCE ROW LEVEL SECURITY` is set | I | `apps/api/src/financial-intelligence/command-center.integration.test.ts` (today only asserts append-only trigger, `:175`) | GAP (G-04) |
| T-24 | Two-service cross-tenant: marketplace calls provider with org A claim and org B body id; expects 403, no data | X | `mp:apps/api/test-two-service/professional-round2.int.spec.ts`, `provider-applications-partner.int.spec.ts`, `continuity.int.spec.ts` (grep hits) | UNVERIFIED assertions |
| T-25 | Rate limit and breaker per tenant (noisy neighbour), Scenario H of AH-C6 | X | New, `tools/synthetic` conventions | GAP, not cheap, keep as scheduled run |
| T-26 | Control Centre and platform-operator reads are explicitly cross-tenant: each such route is listed with its role set and has a test that a tenant role gets 403 | I | Clinic `apps/api/src/auth/authorization-matrix.node.test.ts`; `bc:src/auth/control-center-security-regression.unit.spec.ts` | PARTIAL |

### 2.3 Region residency (data cells)

| ID | Check | L | Extend | Status |
|---|---|---|---|---|
| R-01 | Registry: every market binds to exactly one existing cell; EG on Path A is `frankfurt`; `cairo` cell stores all in one region | U | `apps/api/src/markets/data-residency.node.test.ts` (6 cases), `infra/src/data-residency-infra.node.test.ts` | EXISTS (Clinic only) |
| R-02 | Tenants in DB: every EG tenant has cell `frankfurt` and stores in `eu-central-1` | I | `apps/api/src/markets/data-residency.integration.test.ts` | EXISTS (Clinic only) |
| R-03 | IaC tags: RDS and uploads bucket carry `KiorlyHostCell`; cairo stack is a separate stack in its own region | S | `infra/src/data-residency-infra.node.test.ts` (CDK synth, skippable: `skipCdkSynth`) | EXISTS; skip flag means it may silently not run, make the skip visible in CI output (G-09) |
| R-04 | Marketplace and provider carry no residency check: `dataCell` defaults `frankfurt` (`mp:apps/api/src/growth/config/growth-defaults.ts:144`); `marketProductionBinding` agrees with `platform/data-cells.json` | U | `mp:apps/api/src/growth/markets/markets.unit.spec.ts`; `growth-market-zy.int.spec.ts` | PARTIAL: tests market config, not cell vs registry equality |
| R-05 | No cross-region replication resources in any IaC module: no `replication_configuration`, `aws_db_instance_automated_backups_replication`, `replicate_source_db`, `cross_region` | S | New scan over `infra/tofu/**`, `infra/**/*.ts` in each repo | GAP (AH-C6 F8 found absence by grep, not by test) |
| R-06 | Peer URLs: a service deployed in cell X only has peer URLs whose host belongs to cell X (config lint over `SEPARATION_PEER_*_URL`) | S/U | New in `bc:src/service-ports/port-config.ts` spec | GAP; becomes real with P6 |
| R-07 | Synthetic residency scan: tag records per cell, scan other cell storage, logs, backups, queues for markers (AH-C6 Scenario I step 4) | X | New, after a second cell exists | BLOCKED (no second cell, founder decision) |
| R-08 | Third-party processor region per market is recorded (WhatsApp, PSP, SMS, email, AI, maps) | doc/S | `platform/data-cells.json` extension or new register; `required-field` check | GAP, legal input needed (UNVERIFIED) |
| R-09 | `cairo` naming: a cell named in-country must not map to a foreign region; either rename or add `huawei-cairo` | S | R-01 case with a negative fixture | GAP (AH-C6 open question 1) |

## 3. Which checks can run as cheap CI fitness checks

All use the existing registry kinds in `ws:tools/fitness` and need no database. Cost estimates are ESTIMATES (seconds, static scan).

| Fitness check | Maps to | Registry kind | Negative fixture (must fail) | Good fixture | Where it runs | Rollout |
|---|---|---|---|---|---|---|
| F-09 (exists in registry) tenant and region claim presence | T-20 | `required-field` | port envelope schema without `tenantId`/`mkt`; handler reading `body.tenantId` | envelope with claims | `bc` unit job | shadow percent, baseline 0 (CITED AH-C6) |
| F-10 unscoped tenant read ratchet (BUILT 25 Dec W152: `apps/api/src/common/isolation-checks/tenant-id-scan.ts`, per-file ratchet baseline 1108 calls in 219 files, MEASURED, negative fixtures) | T-01, T-09, G-01 to G-03 | `ratchet-max` | a Prisma `findUnique/findFirst/findMany/update/delete` on a tenant-keyed model with `where` lacking any tenant key and not annotated `// tenant-scope: system|by-id-verified` | scoped query; annotated query | each repo unit job (AST or regex scan of `src`, tenant-keyed model list generated from schema) | shadow; baseline = counted today per repo (UNVERIFIED, not counted here); ratchet only down |
| PROPOSED F-11 RLS hygiene | T-22, T-23 | `forbidden-pattern` + `set-equal` | migration with `ENABLE ROW LEVEL SECURITY` and no `FORCE` and no `-- rls-owner-bypass: reason` note; policy using `current_setting` without `, true` is allowed, missing `WITH CHECK` is not | migration with FORCE and `WITH CHECK` | Clinic and provider unit job (SQL grep over migrations) | shadow; today's expected hits: Clinic `fi_action`, `fi_action_event` (G-04) |
| PROPOSED F-12 residency registry parity | R-01, R-04, R-09 | `set-equal` | a market bound to a cell id absent from `data-cells.json`; cell whose name says Cairo but region is outside Egypt | consistent registry | Clinic (exists as node test) plus a copy of the json hash check in marketplace/provider | enforce for Clinic now (test exists), shadow elsewhere |
| PROPOSED F-13 no replication resources | R-05 | `forbidden-pattern` | tf module with `replication_configuration` | none | IaC lint job in each repo with `infra/` | enforce at once (baseline 0 per AH-C6 F8) |
| PROPOSED F-14 isolation matrix completeness | T-05 | `required-field` | matrix cell with `coveredBy: null` | all covered | Clinic (extend the existing test to fail on null instead of only documenting) | enforce after cells T-17 and T-19 are added |
| PROPOSED F-15 `@default("EG")` ratchet | G-08 | `ratchet-max` | a new `market String @default("EG")` | existing count | `prisma validate` job | enforce as ratchet (count today UNVERIFIED, AH-C6 F7 lists examples) |

Not cheap, keep out of PR CI: T-22, T-23, T-24, T-25, R-07 (private DB or TEST stack); run them in the existing integration job (`npm run test:integration -w apps/api`) or a scheduled workflow, per the CI speed rule.
The registry entries and fixtures are workspace-owned (`ws:tools/fitness/registry.json`): this doc proposes them, a workspace PR adds them. No Clinic file is a fitness fixture.

## 4. Gaps found while reading

Method: targeted grep of Prisma reads by `id` alone in non-test code, then read of the surrounding guard. Not a full audit: Clinic has 293 such reads (`git grep` count, MEASURED by that grep only), and most sit behind a tenant check made one line earlier; I read the ones below, not all. Provider samples read: `professional.controller.ts:142` (guarded by `assertFacility`), `my-website.service.ts:226-229` (guarded by `siteOf` plus `r.siteId !== siteId`), `provider-applications.controller.ts:43-45` (operator routes). Those three are NOT gaps. Findings are CODE-READ; none fixed.

| ID | Sev | Where | What | Why it matters / label |
|---|---|---|---|---|
| G-01 | P1 | `ps:apps/api/src/provider-site-clinic/prisma-store.ts:30` `getQuote(quoteId)`; `:42` `getBooking(siteId, requestId)` reads by global `requestId` then compares `siteId` after the read; `:54` `listOpen(limit)` returns every tenant's open bookings | Store has no `organizationId`/`siteId` in the read for quote and no tenant on `listOpen`; correct callers hide it | A new caller that passes a foreign `quoteId` gets the row; `ClinicSiteBooking` is PHI-adjacent. Same finding as W15 fact 14 (confirmed at `9e5c373`). Fix in W15 P5 or by adding `siteId` to `getQuote`. |
| G-02 | P1 | `bc:src/pay/pay-order.handle.ts:49` `getIntent(paymentId)` returns the view for any id; `:57` `postFeeReceived` reads by id | Port read with no tenant/product scope, while the sibling `pay-orchestrator.service.ts:156-158` `get(id, scope)` does scope and hides foreign payments | Any holder of the pair secret reads any payment. Only the signed-port trust protects it (AH-C6 F3). |
| G-03 | P2 | `bc:src/pay/orchestration/pay-control-center.controller.ts:93-95` `transactions/:id`; `bc:src/pay/pay-payouts.service.ts:36-41` `move(id)`; `bc:src/pay/dev-pay.controller.ts:39,56` (`@Public`, guarded by `payDevRoutesEnabled` = not production and PSP not real, `config.ts:67`) | By-id reads for platform finance roles and a dev-only route | Cross-tenant by design for platform roles; needs T-26 role test and a F-10 annotation. Dev route relies on one env condition: negative test that it 404s when `NODE_ENV=production`. |
| G-04 | P1 | Clinic `20270411090000_v42_fi_action_center/migration.sql:22-27` | `ENABLE ROW LEVEL SECURITY` without `FORCE`; the policy reads `app.org_id`, which is set only in `provider-host.service.ts:28`; no test proves the policy under a non-owner role | If the app connects as table owner, the policy is bypassed (inert); if it is not owner and code does not set `app.org_id`, reads return nothing. Either way untested. UNVERIFIED which applies (role not read; AH-C2 WS3 owns DB roles). |
| G-05 | P1 | `bc:src/empi/empi-resolution.service.ts:23,89-93` and `mp` EMPI tests `orgRef` argument | `orgRef` is passed by the caller; nothing binds an operator or caller to an `orgRef` | Same class as F3 (caller-asserted tenant). T-14 should fail a caller whose claim org differs. |
| G-06 | P2 | Clinic `apps/api/src/billing-platform/kiorly-pay-refunds.service.ts:35-36,66,84` `findUnique({ where: { id } })` after `assertOperator(user)` (`:22-26`: platform super admin or platform finance only) | By-id read for platform operators, then tenant flag check by the payment's own `tenantId` (`:38`) | Intended cross-tenant operator path. Needs an explicit test that a non-operator tenant admin gets 403 (T-07). |
| G-07 | P2 | `bc:src/messaging/whatsapp/wa-store.ts:37,41` `WhatsappTemplate` keyed `(metaName, language)` with no market or org; `:10,16` contact window keyed by market + address hash | Templates are global across tenants and markets; contact window is per market, not per tenant | By design probably; document and test (T-15). |
| G-08 | P1 | provider and marketplace schemas `market String @default("EG")` (AH-C6 F7) | A write without market lands in Egypt silently | Wrong-region failure is quiet. Ratchet F-15. |
| G-09 | P2 | `infra/src/data-residency-infra.node.test.ts:52,113` `skip: skipCdkSynth` | The CDK-based residency tests can be skipped without a loud signal | Residency evidence may be absent without anyone noticing; print a skip count in the CI summary. |
| G-10 | P0 | `bc:src/service-ports/port-signing.ts:12-18`, `port-config.ts:37-38` (carried over from audit, re-confirmed by W15 facts 3 and 5) | No tenant, market or cell in the signed envelope; one global pair secret | Root cause behind G-02 and G-05; closed only by W15 P1 and P4. Not a new finding, listed because every T-2x test depends on it. |
| G-11 | P2 | Provider and marketplace `AuditLog` has no tenant/market/cell columns (W15 fact 7) | A regional audit slice is not possible; Clinic audit rows already have `tenantId` | Closed by W15 P2/P3 (T-19). |

Ranking summary: P0: G-10 (design exists, no code). P1: G-01, G-02, G-04, G-05, G-08. P2: G-03, G-06, G-07, G-09, G-11.
Not read, so no claim made: Clinic route handlers beyond the e03 sweep, marketplace service files other than those named, kiorly-patient-identity, dental, lab, radiology and pharmacy repos (each should run the T-01 pattern; owner of each repo to confirm).

## 5. Small reversible PR plan

Every PR is additive, default-off or report-only, one repo, one owner, rollback = revert the PR. Docs-only PRs carry `[skip ci]`; code PRs follow each repo's CI rule. Owners follow the tracker: Claude agents implement, DeepSeek reviews (AH-C6 owner).

| # | PR | Repo | Content | Owner | Gate / rollback |
|---|---|---|---|---|---|
| 1 | This doc + TRACKER row + mailbox FYI | Clinic | docs only | Claude W89 | revert |
| 2 | Registry entries F-10 to F-15 with bad/good fixtures, all `shadow` | workspace `tools/fitness` | JSON + fixtures only; `node tools/fitness/validate.mjs` and `node --test tools/fitness/` | Claude (fitness owner, AH-E2) | revert; no repo is gated yet |
| 3 | `rls-hygiene` and `no-replication` scanners (F-11, F-13), report-only | Clinic | script under `scripts/` + unit test with the fixtures; reports `fi_action` hits | Claude | report-only flag |
| 4 | T-23 RLS test for `fi_action` under non-owner role (and decision on `FORCE`) | Clinic | integration test only; migration change is a separate PR that needs AH-C2 WS3 role design | Claude + DeepSeek review | test-only |
| 5 | T-05 matrix: add cells for outbox, messaging, pay refund, RLS; fail on `coveredBy: null` | Clinic | edit `isolation-matrix.node.test.ts` | Claude | revert |
| 6 | T-02 body-id sweep in e03 | Clinic | extend `e03-tenant-isolation.integration.test.ts`, runs only on `test_*` DB or CI | Claude | revert |
| 7 | T-09 provider sweep; helper moved to `bc` testkit | `bc` then `ps` | new spec files only | Claude | revert |
| 8 | T-13 / G-02: test that documents `getIntent` behaviour, then (separate PR) optional `tenantRef` argument, additive, default unchanged | `bc` | spec first, code second | backend-components owner (W26 AH-C1 line) | optional arg, revert |
| 9 | G-01: `siteId` in `getQuote` plus negative test | `ps` | additive store method; W15 P5 owns RLS | W86 / provider-sites owner | revert |
| 10 | F-10 scanner in shadow, baseline counted per repo | each repo | script + baseline json, ratchet only down | Claude per repo | shadow |
| 11 | F-09 presence scan after W15 P1 | `bc` | follows W15 | W15 owner | shadow |
| 12 | R-04 / F-12 registry parity in marketplace and provider; R-09 `cairo` naming decision | `mp`, `ps` | needs founder cell-model decision (P0 of W15) | Claude, founder decides naming | test only |
| 13 | T-25 scenario H and R-07 | private TEST | blocked on TEST lock and second cell | coordinator-assigned QA agent | not before PRs 1 to 12 |

Order: 1, 2, 3, 4, 5 first (docs, JSON, tests, no runtime change), then 6 to 10, then W15 phases unlock 8, 11, 13.

## 6. Open questions (owner)
1. Is the Clinic application role the owner of `fi_action` tables (decides G-04 severity)? (AH-C2 WS3.)
2. Should Clinic get claims on its own client (`X-Kiorly-Client-Key`) in W15 scope? (W15 question 7.)
3. Founder: cell model and Egypt placement (Frankfurt Path A vs Huawei Cairo) before R-06 to R-09 can be enforced.
4. Counts for F-10 and F-15 baselines per repo: not measured here; the first scanner PR produces them as MEASURED.
