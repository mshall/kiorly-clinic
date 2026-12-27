# Admin Control Center separation programme (founder addendum, 27 Dec 2026)

Status: DESIGN_READY (discovery starting). Supplements, never replaces, earlier directives. Evidence labels only. The independent private local-only product stays out of scope: no change, no extraction, no deploy, no flag.

## Mission
One unified Kiorly ecosystem: Marketplace, Provider Services, Admin Control Center, Nursing, Physiotherapy and the existing products each independently deployable, rollback-able and failure-isolated, with one authoritative owner per record. Repository separation alone is not independence; only runtime evidence counts.

## Tracks (one DAG, one critical path)
A Marketplace and Provider Services (current critical path, do not restart) | B Platform data and kernel (P12, H0/H0b/H0c) | C Admin Control Center | D Nursing (V21, first) | E Physiotherapy (V21, second) | F shared components, contracts, fitness | G CI/CD and independent release | H security, clinical, financial qualification | I authenticated E2E and failure drills.

## Admin decisions already fixed by the founder
- Preferred repo `kiorly-admin-control-center` (one repo: web, api, workers, contracts/sdk, migrations, tests, infra). Search existing repos and worktrees first (2026-12-27 search of mshall repos: none with this responsibility; Marketplace `apps/ops` and `@kiorly/admin-web` hold it today).
- One origin per environment (`admin.kiorly.com`, `admin.test.kiorly.com`), three workspaces `/global` `/marketplace` `/business`, hostnames select UX only and never grant authorization.
- Management plane only: it orchestrates, domain owners execute and authorize. No second ledger, identity, entitlement or clinical engine.
- Admin-owned data only where the ownership inventory proves it (candidate logical name `kiorly_admin`); PaymentIntent, Refund, Payout, Ledger*, PatientProfile, clinical, consent, credentials, billing state, bookings, entitlements and domain audit stay with their owners. Read projections carry source, version, freshness, completeness; distinguish zero, unknown, unavailable, partial, stale, unauthorized.
- Admin health and readiness are served by the Admin runtime itself; dependency health reported separately; no static OK.

## Phases (strangler, no big bang)
A0 discovery (inventory, reproduce G06 admin 502, ownership per component) | A1 contract seams | A2 independent frontend | A3 independent backend | A4 data ownership and projections | A5 routing and runtime cutover, outage and rollback rehearsal | A6 legacy retirement. No phase is complete on compilation or repo creation.

## A0 deliverables (machine-readable, in this repo under `_docs/admin-separation/`)
1. G06 root cause: precise reason admin health/readiness returned 502 while Marketplace was down (edge routing, admin API routing, health endpoints, app composition, process ownership, discovery, infra config, real backend dependency). Do not assume a health-endpoint fix proves independence.
2. Inventory of `apps/ops` and `@kiorly/admin-web`: frontend routes, admin API routes, controllers, modules, providers and injections, services, workers, schedulers, models and delegates, raw SQL, transactions, shared libs, events in and out, flags, roles and permissions, audit and approval needs, integrations, UI packages, generated clients, OpenAPI, guide articles, deploy scripts, infra, tests. Classes: ADMIN_OWNED, MARKETPLACE_OWNED, PROVIDER_OWNED, PRODUCT_OWNED, PASSPORT_OWNED, PAY_OWNED, PLATFORM_OWNED, SHARED_LIBRARY, TEMPORARY_COMPATIBILITY. The 57 referenced models are NOT 57 admin models.
3. Dependency DAG with prohibited synchronous cycles flagged.

## Nursing and Physiotherapy (V21, predecessor conditions P1-P5 unchanged)
Canonical ownership matrix (owned, mixed vertical, shared Business, inbound/outbound readers, writers, transactions, cross-owner financial/clinical/consent/scheduling refs, migration deps). Re-measure routes (baseline 172 nursing, 43 physio). `assertNoShiftOverlap` and every shared scheduling transaction need an authoritative hold/confirm/release protocol (idempotent, bounded expiry, concurrency-safe, timezone-correct), never a remote check followed by an unprotected write. Fail closed for allergy, consent and medication safety. Keep the 7 launch-locked flags locked. Keep clinic-internal nursing in Clinic.

## Failure drills to qualify (F01-F16 in the directive)
Marketplace, Admin, Clinic, Nursing, Physiotherapy, Provider Services, Passport, Pay, Messaging, control plane, DB owner, event infra, provider websites down; Admin and product independent release; contract N and N-1 skew. Each drill records initial and restored artifact identities and attributes the dependency correctly; an experiment interrupted by a concurrent deploy is PARTIAL and must be repeated (scoped, time-bounded TEST window leases, never a global lock).

## Standing constraints
Write-once and no-copies; extended fitness rules with negative fixtures (handle-based and aliased data access); no permanent dual write or legacy mirror; no destructive legacy deletion without existing approvals; deploy qualified core releases to TEST and LIVE under the existing policy, deployment is not activation; launch-locked, MFA-gated and payment-rail flags unchanged; no real data; additive migrations with owned prefixes; independent review of every risk 3-4 change by exact head, implementing agent never sole reviewer.

Owner: claude-coordinator. Register of findings: one consolidated defect register (id, severity, repo, owner, root cause, PR, SHA, deployment, evidence, status).
