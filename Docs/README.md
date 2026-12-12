# Documentation index

Reference material for the **Kiorly Clinics Management** platform (monorepo root: [`README.md`](../README.md)).

**Doc set version:** PRD **v1.9** · RFC **v1.8** (aligned with `main`, November 2026).

---

## Documentation portal

Browse all markdown (including synced **PiggyMetrics** reference) in a local UI:

```bash
npm run docs:sync   # refresh PiggyMetrics README from GitHub master
npm run docs:dev    # http://localhost:5175  (also starts with npm run dev)
```

See **[Documentation_Portal.md](./Documentation_Portal.md)** for module layout, sync workflow, and ports (`main`: API 3020 · Web 5190 · Docs 5191; other branches: API 3010 · Web 5174 · Docs 5175).

---

## Quick links

| Document | Purpose |
|----------|---------|
| [**PROJECT_OVERVIEW.md**](./PROJECT_OVERVIEW.md) | Full project overview (moved from the root README, 1 Dec 2026): modules, architecture, data model, editions, plans, screens, environment variables |
| [**Documentation_Portal.md**](./Documentation_Portal.md) | Docs workspace (`apps/docs`), PiggyMetrics sync, how to view locally |
| [**Test_Data_Users.md**](./Test_Data_Users.md) | Demo logins, passwords, roles, QA scenarios, org user counts |
| [**QA_STAGING.md**](./QA_STAGING.md) | Staging, WhatsApp sandbox, pilot tenants, `demo:reset` |
| [**NO_TAX_AUTHORITY_REPORTING.md**](./NO_TAX_AUTHORITY_REPORTING.md) | **ADR-011:** no tax-authority reporting anywhere; clinics and doctors file their own taxes; VAT lines + CSV/PDF exports only |
| [**MOCK_PROVIDERS.md**](./MOCK_PROVIDERS.md) | Mock providers by default (`KIORLY_PROVIDER_MODE`), the dev inbox (`/dev/inbox`), simulated delivery, replies and PSP callbacks |
| [**QA_GOLDEN_FLOW.md**](./QA_GOLDEN_FLOW.md) | QA-01 launch golden-flow Playwright E2E (EN/AR, Lite, Kiorly) |
| [**QA_MONEY_PATH.md**](./QA_MONEY_PATH.md) | QA-02 money-path API tests + ≥85% coverage gate (billing, billing-platform, credits) |
| [**QA_OBSERVABILITY.md**](./QA_OBSERVABILITY.md) | QA-05 operational alerts, runbooks, on-call webhooks, tracing hooks |
| [**SC02_PDPC_EGYPT.md**](./SC02_PDPC_EGYPT.md) | SC-02 PDPC licences, DPO, privacy notice, ROPA, breach procedure, paid launch gate |
| [**Clinic_Management_System_PRD.md**](./Clinic_Management_System_PRD.md) | Product requirements, shipped scope, and **production feature backlog** (§12.3) |
| [**Clinic_Management_System_RFC.md**](./Clinic_Management_System_RFC.md) | Technical RFC — API behaviour, RBAC, data model notes |
| [**MODULAR_MONOLITH.md**](./MODULAR_MONOLITH.md) | Bounded contexts, Nest module map, import rules, microservice extraction |
| [**AWS_Cloud_Deployment_Guide.md**](./AWS_Cloud_Deployment_Guide.md) | RDS, App Runner, CloudFront, CI/CD (deploy → seed Lambda → smoke), troubleshooting §16 |
| [**ASSISTANT.md**](./ASSISTANT.md) | AI assistant architecture: permissions, playbook, live data, actions |
| [**AI_HONEST_LABELS.md**](./AI_HONEST_LABELS.md) | AI-03: which features are model-backed vs rule-based (product copy) |
| [**PATIENT_CONSENT.md**](./PATIENT_CONSENT.md) | SC-03: consent purposes, enforcement, capture |
| [**LEGAL_PACK.md**](./LEGAL_PACK.md) | GT-02: legal documents, versioned acceptance, billing gate |
| [**FEATURE_FLAGS.md**](./FEATURE_FLAGS.md) | Layered flags (platform · market · org): AI assistant, payments, WhatsApp, Kiorly modules |
| [**MULTI_MARKET.md**](./MULTI_MARKET.md) | `providerSettings` JSON, market payment channels, required market pack fields, privileged MFA on AWS production |
| [**CLINIC_TAX_AND_LICENSING.md**](./CLINIC_TAX_AND_LICENSING.md) | Per-branch license and tax authority numbers (market labels, invoicing, fiscal) |
| [**PLATFORM_MARKETS_AND_INSIGHTS.md**](./PLATFORM_MARKETS_AND_INSIGHTS.md) | Market pause/disable, org country picker, AWS launch, platform insights, MFA QR |
| [**ASSISTANT_OPENAI_SETUP.md**](./ASSISTANT_OPENAI_SETUP.md) | OpenAI API key and AWS Secrets Manager for the assistant |
| [**CLINICAL_WORKFLOW.md**](./CLINICAL_WORKFLOW.md) | Clinic Settings templates (EN/AR defaults + custom), shortcuts, safety, vitals, letters, note lock |
| [**PATIENT_360_AND_SCHEDULING.md**](./PATIENT_360_AND_SCHEDULING.md) | Patient summary, timeline, family merge, appointment types, series, waitlist, follow-up |
| [**FRONT_DESK.md**](./FRONT_DESK.md) | Global search (⌘K), check-in → waiting → call → start visit (auto exam room) → finalize; board, TV screen, InstaPay/Fawry at check-in |
| [**CLINIC_PLATFORM_CAPABILITIES.md**](./CLINIC_PLATFORM_CAPABILITIES.md) | Operations pipeline, billing/compliance, messaging, reports, clinic AI — status matrix (GT-06) |
| [**PLANS_AND_ENTITLEMENTS.md**](./PLANS_AND_ENTITLEMENTS.md) | PL-04 entitlement matrix hub |
| [**BILLING_AND_CREDITS.md**](./BILLING_AND_CREDITS.md) | GT-06 hub — SaaS + clinic money docs |
| [**KIOREX_CONNECTOR.md**](./KIOREX_CONNECTOR.md) | GT-06 hub — marketplace / commission docs |
| [**HOME_VISITS.md**](./HOME_VISITS.md) | Home visits HV* (ADR-030): address privacy, safety timer/SOS, geostamp retention, flags vs never-flags |
| [**NURSE_EDITION.md**](./NURSE_EDITION.md) | Kiorly Nurse edition KN* (ADR-031/032): edition, plans (PROPOSED), care plans, MAR, shifts, agency |
| [**PRODUCT_EPIC_ROADMAP.md**](./PRODUCT_EPIC_ROADMAP.md) | Launch vs Phase 1b epic list |
| [**EGYPT_GO_LIVE.md**](./EGYPT_GO_LIVE.md) | Egypt launch: data protection, backup, legal pack, pilot (no tax-authority reporting) |
| [**COMPLIANCE_CONTROLS.md**](./COMPLIANCE_CONTROLS.md) | ISO 27001 / HIPAA / SOC / FISMA control mapping (non-certification) |
| [**GUIDE_BOOK.md**](./GUIDE_BOOK.md) | In-app Guide book (`/guide`) — role-based EN/AR instructions |
| [**RBAC_MULTI_ROLE.md**](./RBAC_MULTI_ROLE.md) | FD-01 — multiple roles per user, tenant owner flag, nav tab union |
| [**DATA_RESIDENCY_DECISION.md**](./DATA_RESIDENCY_DECISION.md) | SC-01 — Egypt Path A/B decision, **launch government-permission gate**, cell registry, enforcement |
| [**SUB_PROCESSORS_BY_MARKET.md**](./SUB_PROCESSORS_BY_MARKET.md) | SC-01 — sub-processors and AWS regions per market |
| [**runbooks/EG_TENANT_CELL_MIGRATION.md**](./runbooks/EG_TENANT_CELL_MIGRATION.md) | SC-01 — pilot tenant migration Frankfurt → Cairo |
| [**EGYPT_DRUG_DATABASE.md**](./EGYPT_DRUG_DATABASE.md) | CL-01 — brand → ingredient catalog, search, Rx autocomplete |
| [**PLANS_AND_PRICING.md**](./PLANS_AND_PRICING.md) | PL-01 — plan catalog, versioned market prices, public pricing API |
| [**UI_DESIGN_DIRECTIONS.md**](./UI_DESIGN_DIRECTIONS.md) | Kiorly Default, Material 3, and **Kiorly Clinical OS** design prototype |

---

## Test & demo accounts

See **[Test_Data_Users.md](./Test_Data_Users.md)** for:

- Password **`demo`** on all seeded accounts
- **Dr Ahmed Shall Group** — 30 organization users (6 org-wide + 24 clinic staff)
- **Kiorly Clinic Group (Demo)** — group admin, finance, HR, clinical, and clinic-scoped roles
- **Platform super admin** — `superadmin@kiorly.com` (no tenant)
- Quick test matrix (patients, **allergies**, encounters, reports, admin, HR, **AI assistant**, profile picture, etc.)

**Load seed (local):** from repo root — `npm run db:setup -w api`

**Live AWS demo:** URL and deploy notes are in [Test_Data_Users.md](./Test_Data_Users.md) and [AWS_Cloud_Deployment_Guide.md](./AWS_Cloud_Deployment_Guide.md).

---

## Administration (group admin)

When signed in as **Group admin** (e.g. `admin@drahmedshall.com` or `admin@kiorly.com`):

| Area | Path | Notes |
|------|------|-------|
| Organization users | **Admin → Organization users** | Search, role filter; create/edit; **deactivate**, **archive** (soft), **restore**; **Active / Archived** tabs with lifecycle dates |
| Organization patients | **Admin → Organization patients** | Search, bulk delete |
| Clinics & branches | **Clinics & branches** (`/clinics`) | Parent/branch directory; **disable / reactivate** with **operating history**; **Settings** → license & tax authority numbers (country labels); working hours |
| Clinics & tenants (settings) | **Admin → Clinics & tenants** | Registration, invoice & prescription branding, **opening/closing times** on create/edit |
| Organization & settings | **Admin → Organization & settings** | Default visit fee, **organization feature flags** (incl. AI assistant on/off), staff onboarding |
| Governance & audit | **Admin → Governance** | Audit trail (`from`/`to`/`action`/`resource`/`actorId`; default 90-day window) |
| Insights & performance | **Admin → Insights & performance** or **HR → Insights & performance** | Volume KPIs, **Top {role}** trophy cards (period-scored), and a staff table (clinical throughput; name only in Staff column) |
| Customer support | **Customer support** (`/customer-support`) | Tickets + log tracking with resolution hints |

**Organization users API:** `GET /api/v1/admin/users?page=&pageSize=&q=&role=&archived=` — `q` matches email or display name; `role` is a `UserRole` enum value; `archived=true` returns deactivated or archived users. Lifecycle: `POST .../deactivate`, `POST .../reactivate`, `DELETE ...` (soft archive), `POST .../restore`.

**Clinics API:** `GET /api/v1/clinics?includeInactive=true` (admin roles) lists disabled clinics; `POST /api/v1/clinics/:id/deactivate`, `POST .../reactivate`; detail includes `operatingPeriods[]`.

**Reports:** All charts and KPIs use the global **reporting period** (From → To) in the app header — not a separate “months of history” control. See PRD §6.6.1 and RFC §6.2.17.

**Customer support API:** `GET /api/v1/support/tickets`, `GET /api/v1/support/tracking/logs`, `POST /api/v1/support/tracking/logs/:auditLogId/ticket` — see PRD §6.6.2 and RFC §6.2.19.

**Insights API:** `GET /api/v1/admin/insights/overview-360`, `GET /api/v1/admin/insights/staff-performance`.

**Integration API (external patient platforms):** Group or clinic admins create clients under **Admin → Organization & settings → Integration API clients**. External systems use `Authorization: Bearer kio_live.<clientKey>.<secret>` on `/api/v1/integrations/*` (not staff JWT). Appointments, **operations/surgery booking**, and **signed webhooks** are documented in RFC §6.2.21. **Local DB:** `npm run dev` and `npm run test:integration-smoke` automatically run **`npm run db:ensure`** (Postgres `.pgdata/`, migrations, demo seed if empty). Manual: `npm run db:setup`, stop with `npm run db:down`.

**GitHub / main:** Merge via pull request with **CI test / CI test** passing (`bash scripts/apply-github-branch-protection.sh` — enforces PR + check, including for admins). API tests: `src/**/*.node.test.ts` and `src/**/*.integration.test.ts` (glob — no manual list in `package.json`).

**Patient allergies:** patient chart → **Allergies** (paginated table). Set at **Patients → Register**, **Admin → Organization patients**, or **Encounters → New** (multi-select + Other). API: `GET /api/v1/patients/:id/allergies`.

**AI assistant:** floating widget (roles with assistant enabled) — live clinics/headcount/revenue, **per-clinic revenue** when permitted, patient name search with chart buttons, how-to steps with navigate actions. Requires `ai_assistant` at **platform, market, and org** layers — see [FEATURE_FLAGS.md](./FEATURE_FLAGS.md) and [ASSISTANT.md](./ASSISTANT.md).

**Profile picture:** any logged-in user → **Profile** → camera icon on avatar → crop and upload (`POST /api/v1/auth/me/avatar`).

**HR employee profile:** **HR → Employees** → row → **Employee profile** for a person-centric view (linked login avatar when available).

**HR lifecycle:** Deactivating an employee **also deactivates** the linked login user (1:1). **Archive** (soft delete) removes both from active lists; **restore** reactivates both. HR officers can deactivate/re-hire; **archive** is limited to **Group admin**, **Branch manager**, and **Clinic admin**. See **Active / Archived employees** tabs on the HR page.

**Clinic lifecycle:** Group admins (and clinic/branch managers in scope) can **disable** a clinic or branch — it disappears from operational pickers but remains in **Disabled clinics** with an **operating timeline** (periods + gaps when disabled). Disabling a parent also disables active branches.

**User ↔ employee link:** Every HR employee requires a linked organization user; archive/deactivate/restore keeps the 1:1 relationship intact (`user-employee-cascade.ts`).

---

## Multi-currency (clinic fees)

Supported currencies: **EGP**, **USD**, **OMR**, **SAR**, **AED**.

| Setting | Where | Effect |
|---------|-------|--------|
| **Organization base currency** | Admin → Organization & settings | Default for new clinics; changing org base **syncs inherited** clinics (those still on the previous base); custom clinic overrides are kept |
| **Clinic default currency** | Admin / clinic create & edit (`defaultCurrency`) | Visit fees, expense defaults, operation defaults |
| **Operation payment currency** | Operations create & edit (`feeCurrency`) | Per-procedure override when patient pays in another currency |
| **Expense currency** | Expenses create form | Defaults to clinic currency; optional override |
| **Employee salary currency** | HR → Employee profile | Override vs organization base currency for payroll expense lines |

Amount labels and formatted values use org/clinic/operation resolution across encounters, operations, and expenses (`apps/web/src/lib/money-display.ts`, `useOrgBaseCurrency()`).

---

## Appointments & scheduling

| Topic | Behaviour |
|-------|-----------|
| **Earliest slot** | Selected clinic **`openingTime`** (default 9:00 AM) |
| **Default duration** | 15 minutes when end time omitted |
| **Next slot** | Booking form suggests next free slot for clinician/day |
| **Overlap** | Confirm dialog to double-book same clinician/time (`confirmOverlap`); **multiple conflicts** shown one-at-a-time with “+N more booking(s)” |
| **After hours** | Bookings after **`closingTime`** allowed; **call center** sees warning |
| **Calendar** | **Appointments → Calendar** — month grid, day agenda, shared-slot highlights |
| **API** | `GET /api/v1/appointments/scheduling-conflicts`; optional `endsAt`; finalize sets end from encounter |

Configure hours: **Clinic detail → Settings → Working hours**, or group admin clinic create/edit forms.

---

## UI themes

| Theme | Description |
|-------|-------------|
| **Kiorly Light / Dark** | Default product tokens (`data-theme="default-*"`) |
| **Material Light / Dark** | Material Design 3 layer — Roboto, pill buttons, M3 surfaces, light-blue primary accent |
| **Kiorly Clinical OS** | Shipped theme (`clinical-os-light` / `clinical-os-dark`) + Screen Explorer reference ([`Design/clinical-os/`](../Design/clinical-os/)) |

See **[UI_DESIGN_DIRECTIONS.md](./UI_DESIGN_DIRECTIONS.md)** for the full design catalog (`npm run design:clinical-os` to open the prototype).

**Theme switcher:** app shell (and login). Optional **“Use as default when I sign in again”** persists via `localStorage`; in-tab choice uses `sessionStorage` until sign-out.

Implementation: `apps/web/src/stores/theme-store.ts`, `apps/web/src/components/theme-switcher.tsx`, `apps/web/src/styles/material-theme.css`.

---

## Document camera (mobile)

On phones and touch devices, patient/encounter document capture opens the **native OS camera** instead of a live browser preview — see `DocumentCameraCaptureDialog` and `apps/web/src/lib/platform.ts`.

---

## Roadmap & comprehensive platform vision

Shipped capabilities are listed in the PRD [§12.1 Delivered on `main`](./Clinic_Management_System_PRD.md#121-delivered-on-main). For a **production-grade, feature-rich** target platform, see:

| Section | Contents |
|---------|----------|
| PRD **§12.3** | Full backlog by domain (security, clinical, finance, HR, analytics, integrations) with P0–P3 priorities |
| PRD **§12.3.13** | **Near-term enhancements to shipped modules** (reports scheduling, invoice bulk, holiday calendar, HR offboarding, etc.) |
| PRD **§12.3.12** | Admin, governance & org lifecycle (access reviews, tenant export, clinic merge) |
| PRD **§13** | International expansion phases (country packs, patient portal, payments, FHIR, payroll) |
| RFC **§6.2** | Implemented API behaviour; **§6.1** module map |

**Suggested next waves (summary):**

1. **Production gate** — TOTP MFA (shipped foundation), refresh tokens, rate limiting, WAF, audit export, patient invoicing at scale, notifications (SMS/WhatsApp). **Never** seed `password: demo` in production (`ALLOW_DEMO_SEED` opt-in only).
2. **Operations depth** — Patient portal, online payments, expense approval workflows, executive dashboard alerts, scheduled reports.
3. **Clinical & insurance** — Formulary, interaction checks, structured labs, first insurance connector.
4. **Enterprise scale** — SSO, white-label, subscription billing, native mobile apps, embedded BI.

---

## Operations (two-stage wizard)

Create and edit use a **two-stage wizard**:

1. **Booking details** — patient, date & time, doctor, total cost / down payment, how they found us. Initiated and edited by **group supervisor** or **clinic (doctor) assistant** (plus org admins). **Call center cannot start a new operation** (create button hidden) and cannot return to stage 1 when editing; the UI explains that only supervisor/assistant can change booking fields.
2. **Clinical prep** — documents (lab, radiology, **consent**, **operation report**, other), prescriptions/medications, comments. Call center may complete this stage on existing operations. The same document types (including consent and operation report) can also be attached on **post-surgery** upload after discharge (`CONSENT` / `OPERATION_NOTE` / `POST_SURGERY` kinds). Each document **type may be selected only once** per upload form (add more files on the same row instead). Operation document lists offer **View** (inline image/PDF) and **Download**.

**Same-day duplicate guard:** before create, `GET /operations/same-day-duplicates` checks patient + doctor + calendar day; a rich dialog shows existing operation details and warns against duplicates (create-anyway still available).

Scheduled operations keep edit parity with create (wizard stages, two-column desktop layout, sticky actions). Completed operations support admin correction of fees and assignment (`PATCH /operations/:id`).

---

## Source of truth in code

| Topic | Location |
|-------|----------|
| Seed users & roles | `apps/api/prisma/seed.ts` |
| RBAC / nav tabs | `apps/web/src/lib/nav-policy.ts` |
| API admin users | `apps/api/src/admin/admin.service.ts` |
| Web org users UI | `apps/web/src/features/admin/admin-org-users-panel.tsx` (Permissions tab: change primary role + confirm; resets nav/money/HR grants server-side) |
| User ↔ employee cascade | `apps/api/src/common/user-employee-cascade.ts` |
| Clinic disable / operating periods | `apps/api/src/clinics/clinics.service.ts` |
| Clinic working hours | `apps/api/src/common/clinic-hours.ts`, `apps/web/src/lib/clinic-hours.ts`, `ClinicHoursSettingsPanel` |
| Appointment scheduling & overlap | `apps/api/src/common/appointment-scheduling.ts`, `apps/web/src/features/appointments/` (3-step create wizard; patient-profile New appointment / encounter / operation; shared visit types with encounters) |
| Document camera (mobile native) | `apps/web/src/components/document-camera-capture-dialog.tsx`, `apps/web/src/lib/platform.ts` |
| Web clinics directory | `apps/web/src/features/clinics/clinics-page.tsx` |
| Reports (date-range charts) | `apps/api/src/reports/reports.service.ts`, `apps/web/src/features/reports/reports-page.tsx` |
| Supported currencies | `apps/api/src/common/base-currencies.ts`, `apps/web/src/lib/base-currencies.ts` |
| Clinic / fee currency resolution | `apps/api/src/common/clinic-currency.ts`, `apps/api/src/common/sync-inherited-clinic-currencies.ts`, `apps/web/src/lib/money-display.ts`, `useOrgBaseCurrency()` |
| UI themes (Kiorly + Material M3) | `apps/web/src/stores/theme-store.ts`, `apps/web/src/styles/material-theme.css` |
| Docs portal + PiggyMetrics sync | `apps/docs/`, `scripts/sync-piggymetrics-docs.sh` |
| HR deactivate / archive / restore | `apps/api/src/hr/hr.service.ts`, `apps/web/src/lib/employee-manage-policy.ts` |
| Customer support API + hints | `apps/api/src/support/`, `apps/web/src/features/support/` |
| Admin insights (360° + staff) | `apps/api/src/admin/admin-insights.service.ts`, `apps/web/src/features/admin/admin-insights-panel.tsx` |
| Audit query bounds / perf tests | `apps/api/src/common/audit-log-query-bounds.ts`, `scripts/load-test-slo.mjs` |
| Operations UI | `apps/web/src/features/operations/operations-page.tsx` |
| Invoices & clinic invoice settings | `apps/api/src/invoices/`, `apps/web/src/features/invoices/` |
| Prescription clinic branding | `apps/api/src/clinics/` (prescription settings), Admin clinic panels |
