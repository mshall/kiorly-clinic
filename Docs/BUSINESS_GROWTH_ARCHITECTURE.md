# Business Growth architecture (Kiorly for Business)

Status: **Documentation** (Phase 0). No Nest module yet. Flag target: `clinic.business_growth_v1` (Commercial, default **OFF**).

Related: [BUSINESS_GROWTH_CAPABILITY_MATRIX.md](./BUSINESS_GROWTH_CAPABILITY_MATRIX.md) · [KIORLY_SWITCH.md](./KIORLY_SWITCH.md) · [_docs/business-growth/IMPLEMENTATION_TRACKER.json](../_docs/business-growth/IMPLEMENTATION_TRACKER.json)

---

## 1. Goal

Add an **organization-context** commercial domain for provider acquisition, partnerships, Switch migration orchestration, and customer success — without new microservices, without duplicating engines, and without giving sales CRM roles PHI.

---

## 2. Domain ownership

| Domain | Nest module (planned / existing) | Owns | Does **not** own |
|--------|-----------------------------------|------|------------------|
| **Business growth (new)** | `apps/api/src/business-growth/` | Provider leads, opportunities, territories, partner/ambassador accounts, B2B campaigns, CS health scores, acquisition attribution joins, commercial playbook configs | Patient charts, encounters, invoices, marketplace booking commission ledger |
| **Sales reps (extend)** | `apps/api/src/sales-reps/` | Rep identity, `/rep` portal, assisted signup, retained SaaS commission reports, ROI entry | Full CRM pipeline (delegates to business-growth) |
| **Onboarding / imports (extend)** | `apps/api/src/onboarding/` (+ `imports/`) | `OnboardingProgress`, clinician invite flows, `ImportJob` CSV/XLSX (ON-05) | Enterprise Switch lifecycle UI/state machine |
| **Ops depth (extend)** | `apps/api/src/ops-depth/` | `OpsMigrationJob`, recovery/referral ops depth, daily close | Public Switch product branding; connector registry product surface |
| **Growth (provider marketing)** | `apps/api/src/growth/` | Provider links, social templates, CR-09 clinic referral, `ProviderB2BReferral` | Provider **acquisition** CRM (sales pipeline) |
| **Markets / commercial** | `apps/api/src/markets/` | `Market.commercialConfig` (PA-02), plan/trial/dunning parameters | Per-lead CRM records |
| **Platform admin analytics** | `apps/api/src/admin/` (`platform-growth.service.ts`) | PA-05 funnel / cohorts / MRR | Territory ops |
| **Marketplace (optional)** | `apps/api/src/kiorly/` + marketplace controllers | Listings, commissions, connect | Standalone Business usage must not require Marketplace |

**Rule:** Marketplace connectivity remains independently configurable. Providers must never be forced to activate Marketplace to use Kiorly for Business.

---

## 3. Module boundary: `business-growth`

- **Context:** organization / platform sales (not patient).
- **Module key (proposed):** `clinic.business_growth` for nav grants once UI ships.
- **Feature flag:** `clinic.business_growth_v1` — class **Commercial**, default **OFF**, not launch-locked initially (commercial enablement still requires founder + legal review for regulated channels).
- **Imports:** compose existing services from `sales-reps`, `onboarding/imports`, `ops-depth`, `growth` (referral/B2B), `markets`, `outbox` — do not copy their tables.
- **Exports:** lead/opportunity APIs, Switch project orchestration façade, CS health read models.
- **Platform fitness:** register under organization/commercial context in `module-contexts` / module-boundary tests when code lands (same pattern as other Nest modules).

---

## 4. Kiorly Switch placement

Switch is a **product façade** over:

1. `ImportJob` (ON-05) — structured file import, preview, commit, undo of untouched rows.
2. `OpsMigrationJob` (ops-depth) — migration center jobs, rollback hooks, vertical-scoped materialisation.
3. Future connector registry + lifecycle state machine owned by `business-growth` (or a nested `switch/` package under it), calling into (1) and (2).

See [KIORLY_SWITCH.md](./KIORLY_SWITCH.md). Do **not** invent a third parallel importer.

---

## 5. Security and PHI

| Rule | Detail |
|------|--------|
| CRM never grants PHI | Sales / partner / ambassador roles see org commercial metadata only (clinic name, specialty, territory, stage, non-PHI contacts for **prospects**). They must not receive patient charts, clinical notes, or imported PHI through CRM APIs. |
| Migration isolation | Switch extraction/storage is tenant-isolated, encrypted, retention-limited; never shared demo tenants. |
| Lawful access | Connectors use customer-authorized exports/APIs only — no reverse engineering or auth bypass ([KIORLY_SWITCH.md](./KIORLY_SWITCH.md)). |
| Audit | State changes affecting money, access, commissions, or migration cutover write `AuditLog`. |
| Data residency | Follow [DATA_RESIDENCY_DECISION.md](./DATA_RESIDENCY_DECISION.md); EG production cross-border needs legal gate. |

---

## 6. Events

- Tenant-scoped external effects go through **`OutboxEvent`** (transactional outbox) — never direct HTTP inside the request path. Platform CRM/Switch events that have no Tenant yet use **`BgAuditEvent`** until a non-tenant outbox lane exists (do not invent a fake tenant).
- Reuse existing events where possible (`CorporateLeadReferred`, signup/activation audits). Add Switch/CS events only when contracts require them.
- No new message-bus microservice.

---

## 7. Non-goals (architecture)

- No new microservices or separate deployables for CRM / Switch / CS.
- No Kiorly branding on new product names (use **Kiorly**, **Kiorly for Business**, **Kiorly Switch**).
- No fabricated Trust Center certifications.
- Do not conflate `clinic.patient_crm_v1` (patient segments) with provider acquisition CRM.

---

## 8. Implementation posture

| Phase | Architecture outcome |
|-------|----------------------|
| 0 (this doc) | Ownership + flags documented |
| 1 | Scaffold `BusinessGrowthModule` + lead/opportunity models behind flag OFF |
| 2 | Switch façade + extend ImportJob / OpsMigrationJob |
| 3+ | Channels, PLG, CS, public pages, hardening |

Tracker: [`_docs/business-growth/IMPLEMENTATION_TRACKER.json`](../_docs/business-growth/IMPLEMENTATION_TRACKER.json).

## Migration Hub
Durable orchestration lives in Nest module `migration-hub` (links ImportJob / OpsMigrationJob / BgSwitchProject). ADR-210.
