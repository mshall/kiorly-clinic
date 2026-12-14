# Kiorly for Business — production readiness (14 Dec 2026)

Evidence labels only. Flag `clinic.business_growth_v1` defaults **OFF**.

## What existed before

- Field sales reps (`SalesRep`, `/rep`), ON-05 `ImportJob`, ops-depth `OpsMigrationJob`, PA-05 growth analytics, CR-09 clinic referrals, B2B company lead submission, trials/plans/commercial config, sales ROI, demo reset, marketing/pricing pages.

## What this change adds (BUILT + FIXTURE_TESTED)

| Area | Evidence |
|------|----------|
| Provider acquisition CRM models + API | Prisma `Bg*` models; `apps/api/src/business-growth`; migration `20271215120000_business_growth_v1` |
| Lead scoring / commission / referral / CS health / Switch assessment / connectors / ROI | Pure cores + `*.node.test.ts` (16 tests FIXTURE_TESTED) |
| Public Kiorly Switch landing | `/switch` + `GET/POST /api/v1/public/business-growth/*` |
| Sales CRM UI | `/rep/crm` (gated writes need flag ON) |
| Docs | Capability matrix, architecture, Switch, sales playbook, tracker, FEATURE_FLAGS row |

## Intentionally incomplete / next increments

- Full visual mapping UI for every legacy vendor; live DB connectors beyond assessment registry
- Partner portal SPA depth; ambassador content CMS; academy LMS
- Outbox events for platform CRM (OutboxEvent still requires Tenant FK — BgAuditEvent used)
- Contracts catalogue key for `clinic.business_growth_v1` (PENDING_CONTRACT_FLAG_KEYS)
- Parallel GAP-09 migration UI work — Switch links ImportJob/OpsMigrationJob ids; do not fork importers

## Security / compliance

- CRM operators: platform super admin or `SALES_REP` only; no patient PHI surfaces
- Marketplace remains optional; public Switch form rejects patient DB uploads by design
- Migration success blocked while critical validation failures remain
- Live payouts / outbound marketing / production migrations still require founder + legal gates

## Scorecard (honest, this PR)

| Domain | Score | Note |
|--------|------:|------|
| Product depth (foundation) | 7.5 | Core engines + CRM/Switch/channels scaffolded |
| Enterprise readiness | 6.5 | Flag OFF; contracts pending; ops playbooks started |
| Migration integrity | 7.0 | Assessment + connector registry + success gate; execution reuses ON-05/ops-depth |
| UI/UX | 7.0 | Switch landing + CRM console; not full enterprise dashboards |
| Test coverage (new cores) | 8.5 | Pure cores covered; Nest integration pending enablement |
| Commercial effectiveness | 6.0 | Configurable templates only — not live offers |

**Not production-enabled.** Do not claim 9.5 maturity until flag enablement, contracts pin, integration/E2E, and legal review of commercial programs.
