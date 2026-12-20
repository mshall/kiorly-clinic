# Kiorly Enterprise Launch V4 — Closure Register

**Mandate:** CURSOR MASTER IMPLEMENTATION PROMPT V4  
**Baseline:** 15 December 2026 (Asia/Dubai)  
**Scope:** Product / UX / commercial readiness / integration on AWS TEST  
**Out of scope:** Migration Hub repos & workflows (EXTERNAL_SCOPE) · AI · Control Center redesign

## Status taxonomy

`NOT_STARTED` · `IN_PROGRESS` · `BUILT` · `LOCALLY_PROVEN` · `MERGED` · `DEPLOYED_TEST` · `HOSTED_E2E` · `BLOCKED_EXTERNAL` · `VERIFIED` · `WONT_CLAIM`

Evidence lanes tracked separately: design · code · local_test · test_deploy · hosted_e2e · hardware · production_eligible.

## Baseline tips (discovered this run)

| Surface | Tip / probe | Note |
|---------|-------------|------|
| Clinic `main` | `dd3ad0ef` (#224) | AWS Deploy SUCCESS prior run `49436896420` |
| Account `main` | `f6794a3` (+ ROI #84 `fb8386c`) | kx-test Deploy SUCCESS |
| Workspace `main` | `7fbc2ed` | R11 register tip |
| Contracts `main` | `1dbf920` | |
| Marketplace | local clone present | open: Account #87 IdP |
| Hub | `cc2affd` | **EXTERNAL_SCOPE — no V4 edits** |
| `test.kiorly.com/ar/` | HTTP 200 | |
| `business.test.kiorly.com/ar/{,pricing,request-demo,try}/` | HTTP 200 | |
| `clinics.test.kiorly.com/health` | HTTP 200 | |
| pharmacy/lab/nurse TEST health | DNS/connect fail | BLOCKED_EXTERNAL host |
| dental/radiology TEST `/health` | HTTP 404 | host up, path/app TBD |

## Open PRs at kickoff (do not self-approve)

| PR | Topic | V4 action |
|----|-------|-----------|
| clinic#225 | V3 remain companions / obligation / isolation | Merge when CI green (feeds V4) |
| clinic#226 | MH façade thin | **Leave / MH track** — V4 must not expand MH |
| workspace#192 | Handoff V3/MH | Merge when CI green (docs) |
| account#87 | R11-04 Passport Activity | Preserve CC stream; consume contracts only |

## Register rows

Machine-readable SoT: `CLOSURE_REGISTER.json`. IDs below are stable; update JSON on every PR.

### P0 — Integrity, access, pricing, journeys

| ID | Item | Owner | Status | Next |
|----|------|-------|--------|------|
| V4-P0-FIN-01 | Recovery fold: 50k/30k/40k must not silent-clamp CONSISTENT | clinic | LOCALLY_PROVEN | OVER_REFUND refuse |
| V4-P0-FIN-02 | Reject collectedMinor=-200 for that event type | clinic | LOCALLY_PROVEN | NEGATIVE_MINOR |
| V4-P0-FIN-03 | Exact sum 9007199254740991+2 or refuse | clinic | LOCALLY_PROVEN | UNSAFE_INTEGER aggregate refuse |
| V4-P0-FIN-04 | Nonfinite / missing currency / equal-version / cross-currency / TZ midnight | clinic | LOCALLY_PROVEN | Re-verify after #224 tip |
| V4-P0-PRICE-01 | Refresh Egypt market scan (Zahw + first-party) | clinic | NOT_STARTED | Run egypt-market-scan |
| V4-P0-PRICE-02 | 80% undercut matrix all six products | clinic+ops | NOT_STARTED | Dry-run → publish path |
| V4-P0-PRICE-03 | Publish PlanPrice to TEST_EG cohort via maker/checker | ops/clinic | BLOCKED_EXTERNAL | Needs Ops token |
| V4-P0-ROI-01 | Radiology ROI 8.1h → 12150 / 8h → 12000 | account | DEPLOYED_TEST | Re-verify hosted |
| V4-P0-FLAG-01 | Reconcile 150-flag snapshot vs runtime | clinic+mp | NOT_STARTED | Export effective state |
| V4-P0-IDP-01 | Cognito default / Keycloak cutover OFF proof | account | NOT_STARTED | Probe + #85 lineage |
| V4-P0-J01-PRE | EG bookingOpen=false + launch notice AR/EN | marketplace | LOCALLY_PROVEN | Hosted recheck |
| V4-P0-J01-CRED | Passport / SMOKE_LOGIN / CLINIC_E2E secrets | ci | BLOCKED_EXTERNAL | Secret refs only |
| V4-P0-E01-20 | Executable E01–E20 matrix mapped to J01 | multi | NOT_STARTED | Scaffold harness |
| V4-P0-ISO-01 | Branch/tenant isolation predicates | clinic | LOCALLY_PROVEN | #225 |
| V4-P0-POS-01 | Device picker states vs hardware claims | clinic | LOCALLY_PROVEN / BLOCKED_EXTERNAL | Hardware lab |
| V4-P0-BRAND-01 | Kiorly→Kiorly user-facing sweep | multi | NOT_STARTED | Inventory + staged aliases |

### P1 — Sector depth, conversion, a11y

| ID | Item | Owner | Status |
|----|------|-------|--------|
| V4-P1-CONV-01 | Six product pages + try sandbox + onboarding FSM | account/biz | NOT_STARTED |
| V4-P1-CRM-01 | Attribution / SLA / UNKNOWN states | marketplace | NOT_STARTED |
| V4-P1-A11Y-01 | WCAG 2.2 AA spot + RTL/LTR widths | multi | NOT_STARTED |
| V4-P1-SECTOR-* | Clinic/Pharmacy/Lab/Rad/Dental/Nursing day scripts | verticals | NOT_STARTED |

### P2 — Enterprise distribution / partners / regional

| ID | Item | Status |
|----|------|--------|
| V4-P2-ERP-01 | Accounting export adapters | NOT_STARTED |
| V4-P2-REGION-01 | EG Huawei / AE AWS / SA TBD profiles (no apply) | NOT_STARTED |

## Safe rerun

```bash
# Companions (local L2)
bash scripts/j01/companion-journeys.sh
# Marketplace prelaunch
bash scripts/j01/journey.sh
# Egypt scan (apply=false)
bash scripts/egypt-market-scan.sh
# Financial integrity
cd apps/api && node --import tsx --test src/enterprise/financial-integrity*.node.test.ts src/ops-depth/recovery-queue.node.test.ts
```

## Decision board (fill at end — never invent GO)

| Claim | Decision | Blocker |
|-------|----------|---------|
| Demo | TBD | |
| Provider acquisition | TBD | |
| Clinic pilot | TBD | |
| Dental pilot | TBD | |
| Lab pilot | TBD | |
| Radiology pilot | TBD | |
| Pharmacy pilot | TBD | |
| Nursing pilot | TBD | |
| Marketplace public | NO-GO default | EG bookingOpen + founder launch |
| Real payments | NO-GO | Gate D |
| Egypt production | NO-GO | |