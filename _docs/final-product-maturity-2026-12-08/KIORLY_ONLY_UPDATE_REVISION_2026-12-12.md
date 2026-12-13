# Kiorly-only update revision

**Date:** 12 December 2026  
**Founder scope:** Stick to **Kiorly** provider products. **Kiorex marketplace / patient OS / Surgical Care on platform are out of active execution** for this programme track.  
**Evidence labels only** — SHAs below are tip at revision time; fetch before trusting.

---

## Active products (in scope)

| Product | Repo | Tip (12 Dec) | Notes |
|---|---|---|---|
| Clinic (+ Nurse edition) | `clinics-management` | `9b389b58` | Live AWS deploy path; use `[skip ci]` unless deploy authorized |
| Pharmacy | `kiorly-pharmacy` | `1ed748d` | kx-test via Actions |
| Laboratory | `kiorly-lab` | `4f1a730` | kx-test via Actions |
| Dental | `kiorly-dental` | `d4f2948` | kx-test via Actions |
| Radiology | `kiorly-radiology` | `a5cf010` | kx-test via Actions |
| Staff app | `kiorly` | `137e021` | Mobile field workflows |
| Shared identity (library) | `kiorex-patient-identity` | `ca0ef10` (**0.3.1+**) | Used by Kiorly products; not marketplace |

Nurse remains an **edition of Clinic**, not a separate repo.

---

## Explicitly out of this track (do not continue as primary work)

- Kiorex marketplace / patient web / Health Passport product UI depth  
- Platform Surgical Care & Medical Travel enablement  
- Marketplace commissions / patient acquisition live invites  
- Cross-product xp harness as a **launch gate** for Kiorly standalone  
- Kiorex ops growth / marketplace Control Center as P0 for Kiorly ship  

Shared packages (`@kiorly/engines`, contracts, patient-identity, pay-contract, KVF) remain **allowed dependencies** for Kiorly products. “Exclude Kiorex” means exclude **marketplace product delivery**, not delete shared libraries.

---

## What actually landed on Kiorly (8–12 Dec 2026)

### Shared foundations used by Kiorly

- **patient-identity 0.2.x → 0.3.x:** linking gates, assurance expiry, Mode G pharmacy-only, EmpiRegistry contracts, registration field catalogue / policy resolve, matching review for mistyped given names.  
- **Financial Intelligence + Business Action Center** patterns adopted inside each vertical (engines consumers), with org currency, briefing/what-if, detector thresholds, cut-over month (unset by default).  
- **Manual insurance / claims desk** work queues (submit → payer → approvals → denied → short paid → overdue) + appeals in Pharmacy, Lab, Radiology.  
- **ADR-113** derived journal / two-person refunds where wired (Dental complete on delivery rule; Pharmacy/Lab/Rad posting maps off until cut-over).  
- **Unified Kiorly brand** (Unified Brand Identity V1.0, paper surfaces, primary `#3730A3`).  
- **Registration policy:** dependent / international / temporary modes through shared policy (Pharmacy, Lab, Radiology); phone not required for imaging registration.

### Clinic (+ Nurse)

- patient-identity **0.3.2** vendored; registration link tamper tests.  
- Brand / rename: user-facing “Kiorly”; marketplace code identifiers renamed without changing published operationIds.  
- Professional calendar / earnings reporting; booking path confirmations.  
- Nurse depth: replacement ranking + recall queue (pure/tested, not fully wired).  
- Health Twin brain module ON in Clinic build (founder 12 Dec; one-line off switch).  
- Agency medical-travel visit requests UI behind `clinic.agency_requests` **OFF** (local Clinic feature — not platform Surgical Care programme).

### Pharmacy

- Identity: shared name requirement on Rx intake; no dispense to unnamed order patient; Mode G / registration modes from 0.2.3+.  
- Dependent / international / temporary registration.  
- FI: margin after returns, stock loss by reason, category margin, settlement termination tests, injected-problem detection.  
- Purchasing: supplier credit notes vs returns.  
- Claims desk + appeals; AI daily token cap reserved in DB.  
- Operational command center (role-scoped; safety items cannot be hidden).

### Laboratory

- Dependent / international / temporary registration; optional complete-record rule for counter orders.  
- Command center: orders by stage, silent analyzer gateways, specimens / reorder / failed analyzer messages.  
- FI: package / branch / payer profitability; repeat-test cost; six-month simulation; settlement termination.  
- Claims desk + appeals; two-person refunds when accounting cut-over applies.

### Radiology

- **P0:** `confirmPatientKey` required before PHONE_NAME_DOB reuse (wrong-patient imaging gate) — `9c1dc71` lineage retained on tip.  
- Registration policy at intake; dependent / international; phone optional.  
- Command center: referrals to book, today’s exams, screening, reporting queue, archive failures.  
- FI: utilisation + downtime, reading fee / equipment cost, branch/payer profitability, six-month simulation.  
- Claims desk + appeals.

### Dental

- Clinical command center on home; chairside / quotations / material traceability (V4.2).  
- Shared FI + Action Center on engines **0.22.0**.  
- ADR-113: completion = approved revenue delivery; accrual posting map; two-person refunds/write-offs.  
- Clinic-day / clinic-time reporting; DOB precision; paper UI.

### Staff app

- Security: minimatch/glob/css-what audit overrides (**CI green** on tip lineage).  
- Paper UI; offline queue encryption; unsent clinical writes kept on session expiry.  
- Health ID scan, registration link, home arrangement sync with Clinic account.  
- Crash recovery; icon/date fixes.

---

## Maturity programme (v4.0) — Kiorly remapping

| Original workstream | Kiorex-heavy parts | Kiorly retention |
|---|---|---|
| WS01 CI / audit | Platform CI, marketplace | Staff audit green; vertical CI; Radiology confirm gate |
| WS02 EMPI / registration | Passport / marketplace QR depth | Shared library + vertical registration policies; local matching safety |
| WS03–08 vertical excellence | Connected marketplace journeys | Standalone Clinic/Pharmacy/Lab/Dental/Radiology/Nurse depth (in progress / largely built per tips above) |
| WS09 Kiorex patient OS | **DEFER / OUT** | — |
| WS10 Surgical Care (platform) | **DEFER / OUT** | Clinic agency requests only if founder keeps local flag OFF |
| WS11 Insurance | Live partner APIs | Manual claims desks + appeals in verticals |
| WS12–13 FI / Action Center | Platform executive surfaces | Vertical finance UIs + shared engines |
| WS14 Pay / monetization | Marketplace commission | Kiorly Pay client paths in verticals; Gate D still external |
| WS15–22 pilot / RC | 18-provider + marketplace | **Kiorly provider pilot only** when authorized |

Status for this track: **ENGINEERING CONTINUES ON KIORLY STANDALONE** — not “Kiorex launch ready”.

---

## Next executable (Kiorly-only)

1. Finish any unwired Clinic Nurse depth (replacement ranking / recall) only if product wants it wired.  
2. Keep vertical FI / insurance / registration gaps closed with regression on GitHub Actions.  
3. Shared registration UX kit adoption where still shallow (Clinic reception surfaces).  
4. Do **not** prioritize platform marketplace, Surgical Care enablement, or patient OS.  
5. Clinic live deploy only with explicit authorization (no casual `main` push without `[skip ci]`).

---

## What this document is not

- Not a claim that Kiorex code was deleted.  
- Not permission to turn flags ON or go live on Pay/messaging.  
- Not a maturity score of 90/100 — report per-product L-levels only with fresh evidence.
