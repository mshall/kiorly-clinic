<div align="center">

<img src="Docs/assets/clinic-lockup.svg" alt="Kiorly Clinic by Kiorly" height="84">

# Kiorly Clinic

**The clinic management platform of the Kiorly suite, built Arabic-first.**
Multi-clinic tenants, front desk and queues, encounters and prescriptions, HR, billing and reports, home visits, and the Nurse edition. It works on its own; with Kiorly switched on it is also the system of record for marketplace appointments.

![NestJS](https://img.shields.io/badge/NestJS-12-0D9488?logo=nestjs&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7-3730A3?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%2B-0369A1?logo=postgresql&logoColor=white)
![React](https://img.shields.io/badge/React-19%20%2B%20Vite%208-0D9488?logo=react&logoColor=white)
![Providers](https://img.shields.io/badge/providers-mocked-E8735E)
![Tax authority](https://img.shields.io/badge/tax--authority%20reporting-never-E8735E)

</div>

> **Synthetic data only** in this repository. Demo logins: [Docs/TEST_DATA.md](Docs/TEST_DATA.md) (DEV ONLY). Repository: [github.com/mshall/clinics-management](https://github.com/mshall/clinics-management).
> **Branch rule:** every change goes to BOTH `kiorly` and `main`. A push to `main` deploys to AWS unless the commit message carries `[skip ci]`; never change ports, CI workflows or infra files in a content commit.

## Status (1 Dec 2026)

| Area | Status |
|---|---|
| Deployment | **Live on AWS** at commit `aa197ff5` for one real pilot organisation (do not touch its data). Smoke test passed; migrations additive. |
| eRx signing, notices, retention hold | **BUILT**, **OFF** (`ERX_SIGNER=off`); tested with fake KMS clients; no key exists. Not described as integrated or legally valid. |
| eRx validity and trust settings | **BUILT** (`/admin/erx-settings`, default 14 days) |
| Electronic lab orders (ADR-094) | **BUILT**; lab side **SIMULATED** or **FIXTURE_TESTED** |
| Radiology referrals (contracts 1.19.0) | **BUILT**, flag `clinic.radiology_referral_handoff`, prescriber gate fail closed |
| Patient identity (match, QR self-registration, passport scan, kiosk) | **BUILT**; real invite, OCR and speech providers **UNVERIFIED** |
| Tests (last reported 30 Nov) | API unit 1795, integration 825, web unit 277; re-run before relying on them |
| Phase 0 engine integration | Tests: tenant isolation (E03), ledger invariants (E31), consent and role parity (E19, E02). Built: inbound dead-letter and replay (E46, `INBOUND_DLQ_ENABLED`, ON only while the PHI cipher key is set), audit tamper-evidence check (E48, `AUDIT_INTEGRITY_ENABLED`) and SLO burn-rate endpoint (E50, `SLO_STATS_ENABLED`) are ON by default since 26 Dec 2026 (`false` turns each off). Not deployed, not verified on kx-test; see [Docs/PHASE0_ENGINES.md](Docs/PHASE0_ENGINES.md). |
| Phase 0 verdict | **NO-GO** for an unconditional baseline (gates F and G not passed); see the workspace handbook |

Labels: **BUILT** (code and tests pushed), **FIXTURE_TESTED** (local mocks only), **SIMULATED** (built-in simulator), **OFF** (flag keeps it disabled), **UNVERIFIED** (needs a human, vendor, regulator or counsel).

## Quick start

Prerequisites: Node 26 (see `.nvmrc`), npm 11+, PostgreSQL (workspace cluster on `:5433` or Docker Compose on `:5432`).

```bash
npm install
cp apps/api/.env.example apps/api/.env   # set DATABASE_URL; never commit .env
npm run db:setup                         # migrate + full demo seed
npm run dev                              # API, web, docs portal
npm run test:unit                        # integration suites need a PRIVATE database, never the .env database
```

## Documentation

| Start here | |
|---|---|
| [Docs/README.md](Docs/README.md) | **Index of every document in this repository** (grouped by topic) |
| [Docs/PROJECT_OVERVIEW.md](Docs/PROJECT_OVERVIEW.md) | Full overview: modules, architecture, data model, Nurse edition, home visits, Kiorly integration, plans, screens, environment variables, security notes |
| [Docs/AWS_Cloud_Deployment_Guide.md](Docs/AWS_Cloud_Deployment_Guide.md) | AWS deployment (read by the deploy workflows) |
| [Docs/FEATURE_FLAGS.md](Docs/FEATURE_FLAGS.md) | Layered flags, launch-locked features |
| [Docs/KIORLY_NEEDS_HUMAN.md](Docs/KIORLY_NEEDS_HUMAN.md) | Open items that need a human |
| [Docs/runbooks/](Docs/runbooks) | Operational runbooks |
| [IP exposure local preflight](_docs/ip-governance/IP_EXPOSURE_LOCAL_PREFLIGHT_RUNBOOK.md) | Layer 1 author-side preflight and direct-main-push hook (Q-431 P3; held for H0/R10 scheduling) |
| [IP exposure trusted pre-merge verification](_docs/ip-governance/IP_EXPOSURE_PREMERGE_RUNBOOK.md) | Layer 2 trusted workflow, evidence binding and merge gate (Q-431 P4; held for H0/R10 scheduling) |
| [IP exposure post-merge verification](_docs/ip-governance/IP_EXPOSURE_POSTMERGE_RUNBOOK.md) | Layer 3 schedule, base-state check, landed-tree verification and incident runbook (Q-431 P5; held for H0/R10 scheduling) |
| [IP exposure pilot measurement and rollout plan](_docs/ip-governance/IP_EXPOSURE_PILOT_MEASUREMENT_PLAN.md) | Q-431 P6 measurements, Clinic pilot report template and per-repo rollout checklist (not started; needs H0/R10 scheduling) |
| [DEMO_DATA.md](DEMO_DATA.md) | Demo personas and click-path scripts (DEV ONLY) |

Ecosystem documentation (handbook with diagrams, five PDFs, architecture, launch map, Phase 0 verdict) lives in the workspace repository: [github.com/mshall/kiorly-workspace](https://github.com/mshall/kiorly-workspace) under `_docs/`.

Brand: Kiorly by Kiorly (indigo `#3730A3`, ocean `#0369A1`, coral `#E8735E` for highlights only).
