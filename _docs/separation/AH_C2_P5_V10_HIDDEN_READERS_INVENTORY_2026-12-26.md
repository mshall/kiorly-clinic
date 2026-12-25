# P5-V10 — hidden readers of Marketplace VerticalBooking tables outside the owner (inventory, 26 Dec 2026)

Status: CODE-READ inventory (provider 1893cae0, marketplace aa3a4ac7), query list to be MEASURED on TEST.
Scope: every reader of the Marketplace-owned `VerticalBooking` rows that is not the Marketplace owner service.

## Readers found in provider-services (outside the owner)

| # | site | query | when |
|---|---|---|---|
| 1 | apps/api/src/verticals/vertical-booking-store.ts:45 `private own(): VerticalBookingDelegate { return this.prisma.verticalBooking as unknown as VerticalBookingDelegate; }` via `vb()` (line 55) | Provider Prisma delegate on `verticalBooking` (any method called through `vb()`) | when `owned()` (flag `OWNED_STORE_FLAG`) is false |
| 2 | apps/api/src/onboarding-kpis/onboarding-kpis.service.ts:36 | `this.prisma.verticalBooking.groupBy(vbArgs)` | when `!(await this.vertical.owned())`; else `this.marketOwned.verticalBooking.groupBy(vbArgs)` (owner path) |
| 3 | apps/api/src/verticals/verticals-zone-reads.ts:10 | `this.reads.provide('VerticalBooking', this.prisma.verticalBooking)` — registers the direct delegate for zone reads | provider zone reads |

Callers of the store: `verticals.service.ts`, `vertical-events.service.ts`, `onboarding-kpis.service.ts` (all ride the same `vb()` delegate).

## Readers in marketplace (the owner — allowed)

| # | site | query |
|---|---|---|
| O1 | apps/api/src/care-hub/care-visits.ts:48 | `zoneReads.of('VerticalBooking').findMany({ where: { sub, startsAt: range, status: { in: ['HELD','CONFIRMED'] } }, orderBy: { startsAt: 'asc' } })` |
| O2 | apps/api/src/growth-ops/provider-followup-facts.ts:104 | field only (`firstVerticalBookingAt`), not a query |

No `verticalBooking.` Prisma readers found in kiorly-clinics-management (grep, origin/main).

## Next steps (measured)

- Run each site's query under a synthetic tenant on TEST and record: SQL (pg_stat_statements / Prisma query log), row count, whether the query can be served by the pay-owner/port owner path.
- Confirm whether `OWNED_STORE_FLAG` is on for TEST after the switch; if off → sites 1–3 are the hidden readers to close before Phase B.
- Decide per site: owner port handle / delete / keep until Phase B (W566, P5 gate).
