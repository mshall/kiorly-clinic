# Sales kit (GT-05)

| | |
|---|---|
| **Status** | **Done** |
| **Step** | 099 · GT-05 |
| **Depends on** | QA-06 pilots, ON-07 reps, CR-09 referrals |

## What shipped

- **Demo reset API:** `POST /api/v1/admin/platform/demo/reset` `{ tier?: "lite"|"pro"|"clinic"|"all" }` — wraps QA-06 pilot reset; acceptance test asserts **&lt; 60 s**.
- **CLI (unchanged):** `npm run demo:reset -- --tier=pro`
- **ROI calculator:** no-shows + admin time + Kiorly patients vs plan — `POST /api/v1/rep/roi` and `POST /api/v1/admin/platform/sales/roi`
- **Rep QR:** `GET /api/v1/rep/me` returns `signupUrl` (`/signup?rep=<salesRepCode>`) + `qrDataUrl` PNG; shown on the rep console.

## Tests

- `gt05-sales-kit.node.test.ts`
- `gt05-sales-kit.integration.test.ts` (reset &lt; 60s + QR)

## Kiorly Switch & business-growth CRM (pointers)

- **Kiorly Switch** (legacy migration product definition, EN+AR): [KIORLY_SWITCH.md](./KIORLY_SWITCH.md) — extends ON-05 `ImportJob` + ops-depth `OpsMigrationJob`; not a separate microservice.
- **Provider acquisition CRM / commercial ecosystem** (Phase 0 docs): [BUSINESS_GROWTH_CAPABILITY_MATRIX.md](./BUSINESS_GROWTH_CAPABILITY_MATRIX.md) · [BUSINESS_GROWTH_ARCHITECTURE.md](./BUSINESS_GROWTH_ARCHITECTURE.md) · flag target `clinic.business_growth_v1` (Commercial OFF).
- **Objection scripts (AR/EN):** [runbooks/BUSINESS_GROWTH_SALES_PLAYBOOK.md](./runbooks/BUSINESS_GROWTH_SALES_PLAYBOOK.md).
- Tracker: [`_docs/business-growth/IMPLEMENTATION_TRACKER.json`](../_docs/business-growth/IMPLEMENTATION_TRACKER.json).
