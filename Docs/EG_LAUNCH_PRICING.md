# Egypt launch SaaS pricing (2026-12-08)

Authoritative Clinic/Dental list prices live in `Plan` + versioned `PlanPrice` (market `EG`). Lab/Pharmacy amounts are product-owned and published only via Kiorly Ops maker-checker. Seed is idempotent and never overwrites operator-changed amounts.

## Final Egypt matrix

| Product | Plan (PlanKey / edition) | Monthly EGP | Annual EGP | Scope | Visibility |
|---------|--------------------------|------------:|-----------:|-------|------------|
| Clinic / Dental | Solo (`LITE`) | 699 | 6,990 | 1 doctor, 1 branch, 2 staff | **Public** |
| Clinic / Dental | Team (`PRO`) — highlighted | 1,599 | 15,990 | ≤5 doctors, 1 branch | **Public** |
| Clinic / Dental | Center (`CLINIC`) | 2,999 | 29,990 | ≤10 doctors, 2 branches | **Public** |
| Clinic / Dental | Enterprise | Quote | Quote | Custom | **Public quote-only** |
| Lab | Basic (`LITE`) | 499 | — | Per branch | **Internal draft** (no seeded PlanPrice) |
| Lab | Advanced (`PRO`) | 999 | — | Per branch | **Internal draft** |
| Pharmacy | Basic (`LITE`) | 599 | — | Per branch | **Internal draft** |
| Pharmacy | Advanced (`PRO`) | 999 | — | Per branch | **Internal draft** |
| Radiology | Standalone (`RADIOLOGY_PRO`) | 1,499 | — | Per centre | **Pilot** (Ops `setPlanPrice`) |
| Radiology | Internal Department | 799 | — | Facility add-on | **Pilot gap** — no dedicated SKU yet |
| Home Nursing | Agency (`NURSE_AGENCY`) | 999 | — | ≤10 active nurses | **Pilot** (Clinic PlanPrice + PILOT visibility) |
| Home Nursing | Agency Plus (`NURSE_PRO`) | 1,999 | — | ≤30 active nurses | **Pilot** |
| Kiorly Lite | Marketplace bookings | 0 | — | Kiorly-originated bookings only | Existing acquisition / commission flow (not the Solo card) |

Trial: EG `commercialConfig.trial.standardDays` → **30** for paid Clinic/Dental when still on the old 90-day default.

## Admin pricing editor

- **Route:** Kiorly Ops `/kiorly-plans`
- **Propose / draft:** `super_admin`, `ops_admin`, `kiorly_ops`, `kiorly_admin`, `marketing`, `kiorly_marketing`
- **Publish / approve / reject:** `super_admin` **or** `pricing_publisher` (delegated); maker-checker — proposer cannot approve own proposal
- Direct Clinic `POST …/prices` without preview requires `ALLOW_DIRECT_PLAN_PRICE_PUBLISH=1` (emergency only)

## Feature mismatches / gates

1. **Solo vs marketplace Lite:** Paid Solo (`LITE`) now has clinical modules ON. Free marketplace-only path remains acquisition/commission Lite (amount 0) — do not conflate with Solo cards.
2. **`pack_dental`:** Still `false` on Solo/Team/Center matrix. Dental is a separately selectable vertical/product; do **not** advertise dental charting/treatment plans on Clinic cards until `pack_dental` (or Dental SoR) is verified ON for that SKU.
3. **Lab/Pharmacy:** Product code forbids seeding PlanPrice; draft targets live in `eg-launch-draft-targets.ts`. Public site shows TO_BE_ANNOUNCED until Ops publishes.
4. **Radiology internal department 799:** No edition/add-on SKU yet — keep pilot quote / gated.
5. **Payments:** Existing sandbox + imaging payment gates unchanged. Direct Kiorly bookings 0% marketplace commission; Kiorly-sourced bookings keep marketplace policy.

## Competitor snapshot (checked 2026-12-08)

| Vendor | Source | Monthly / annual notes | First-year (solo / 5-doc / 10-doc) |
|--------|--------|------------------------|-----------------------------------|
| **Reayaty** | https://reayaty.care/ | Starter 299 / 2,990; Basic 699 / 6,990 (1 doctor, patient caps). Pro/Clinic “coming soon”. 30-day trial. | Solo ≈ 2,990–8,388 yr. Multi-doctor **not published**. |
| **Kashf w Roshetta** | https://kashfwroshetta.com/en | System 600; Booking 300; Full 800 /mo. 15-day trial. Multi-doctor → “center” (quote). | Solo Full ≈ 9,600/yr. 5/10-doctor **quote**. |
| **Docistra** | https://docistra.com/en/pricing | Annual-first: Solo 9,999/yr (~833/mo); Team 24,999 (~2,083); Clinic 54,999 (~4,583); Center from 89,999. Booking caps + overage. WhatsApp AI included. | Solo 9,999; 5-doc 24,999; 10-doc 54,999 (+overages). |
| **BioTech Lab** | https://biotech.my-sys.online/الأسعار | **350 EGP/branch/mo** (updated 23 Nov 2026). Unlimited users; WhatsApp/site/app/offline included; free migration claim. | 4,200/branch/yr. |
| **PharmaEdge** | https://www.pharmaedg.com/ar/pricing | Basic 1,000 / 10,200; Starter 2,000 / 20,400; Enterprise quote. 7-day trial. | Basic 10,200/yr. |
| **PharmaFlow** | https://pharmaflow.online/pricing | Promo 399 then 499/mo; annual 3,999 first year. Optional backup 150/mo. No setup fee. | ~3,999–5,988 first year. |
| Dental RIS / home-nursing EG | — | No reliable public list prices found same day | **Low confidence** — mark quote-only |

### First-year Kiorly vs peers (Clinic, annual list)

| Segment | Kiorly | Docistra | Reayaty | Kashf Full |
|---------|-------:|---------:|--------:|-----------:|
| Solo (1 doctor) | **6,990** | 9,999 | 6,990 (Basic) / 2,990 (Starter) | ~9,600 |
| Team (5 doctors) | **15,990** | 24,999 | n/a (coming soon) | quote |
| Center (10 docs / 2 branches) | **29,990** | 54,999 | n/a | quote |

Kiorly undercuts Docistra on list annuals while including broader clinical ops (records, invoices, seats). Reayaty Basic matches Solo monthly/annual but caps active patients and still ships 1-doctor only.

### Lab Basic 499 vs BioTech 350

Keep **499** as draft baseline: Kiorly Lab is platform-integrated (Kiorly bookings, shared identity/commerce, bilingual SaaS, future analyzer/home-collection on Advanced). BioTech is a mature standalone LIS at 350 with offline sync. Recommend Ops review toward **399–449** if win-rate lags; leave configurable — do not hard-code a cut in seed.

### Pharmacy Advanced 999 vs peers

PharmaFlow ~399–499 and PharmaEdge Basic 1,000 bracket Advanced at **999**. Justify with Kiorly order fulfilment + purchasing/forecast packaging on Advanced; Basic at **599** sits between PharmaFlow and PharmaEdge. No change recommended until draft prices are published and sold.

## Implementation pointers

- Clinic seed: `apps/api/prisma/plan-catalog-seed.ts`, `plans.seed.ts`
- Entitlements: `apps/api/src/entitlements/plans-matrix.ts`
- Migration: `20270408170000_eg_launch_plan_meta`
- Kiorly proposals: `kiorly-marketplace/.../plan-price-proposals.service.ts`
- Public Clinic API: `GET /api/v1/public/plans?market=EG`
