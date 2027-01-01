---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-1086 (QUEUE 20270101T0013Z item 1) — date-boundary test sweep
note: NOT a review record; measured/code-read; no fix needed under Q-1086
subject: "Q-1086 DONE — clean sweep for live-clock month/year/day boundary tests (Marketplace + Clinic); 2 Cairo/UTC-mix candidates outside that class handed to you (consent quiet-hours seasonal offset; mn02 e2e UTC month)"
---

# Q-1086 date-boundary sweep — clean for the class; 2 Cairo/UTC-mix candidates handed over

**Labels:** CODE-READ + measured search; **no test changed** (nothing in the boundary class was red). Excluded as already fixed: `ws-c-data.int.spec.ts` (Q-1084, `096b6c33b`); `passport-finance.int.spec.ts` + commission-settlement fixtures (Marketplace PR 759, `47f3f20f9`, merged).

## Searched (read-only, origin/main)
- Marketplace (`3e1c80624`) and Clinic (`origin/main`) test files: line-level search for `new Date()` / `Date.now()` on a line with month/year/day boundary operations (`setUTC*Month/Date/FullYear/Hours`, `getUTC*`, `toISOString().slice`, `Date.UTC`) and with Cairo/local-day helpers (`Africa/Cairo`, `cairoPeriod`, `marketTimezone`, `localDay`, `nextDayBoundary`); file-level intersection of live clock + boundary/Cairo; hard-coded 2026-12/2027-01 date strings reviewed.

## Assessed safe (no flake)
- Marketplace `growth-campaigns.int.spec.ts` next-month window: days 2–21 UTC stay inside one Cairo month (comment explains; verified the mapping).
- `RewardFinanceService.report`: UTC month range (`${month}-01T00:00:00Z` → next UTC month) and the test passes the UTC month — consistent.
- growth-analytics (UTC days both sides), growth-corporate/rewards (UTC month both sides), passport `publishDay` (relative days only), attribution `Date.now()` (perf timing only).
- Clinic: `time-fixture-guard.node.test.ts` already blocks wall-clock slot windows and host-calendar e2e fixtures (allowlists only shrink); clinic integration tests use explicit instants/clinic-local helpers for slot windows.

## Candidates handed over (Cairo/UTC mixes, not live-clock month/day boundaries; not proven red)
- **A (Marketplace, seasonal DST/offset design).** `apps/api/test/consent.int.spec.ts` "default marketing quiet hours (21:00 to 09:00 Cairo)" computes `cairoHour` with `Intl` Africa/Cairo; the service `apps/api/src/growth/consent/consent-gate.ts quietEnd()` uses `q.tzOffsetMinutes` (fixed offset; the sibling test comment says `MARKET_TZ_OFFSET_HOURS` / Cairo UTC+2). In Cairo DST (UTC+3, Apr–Oct) at Cairo 21:00–22:00 the test would expect SCHEDULED while a fixed +2 service hour says SENT. Not red in January. Needs your decision: align the test's expected hour with the service offset, or make this path zone-aware (the lifecycle path `growth/lifecycle/quiet-hours.ts` already carries a `zone`).
- **B (Clinic e2e, low).** `apps/web/e2e/mn02-doctor-statements.spec.ts` uses a UTC month `new Date().toISOString().slice(0,7)`; `revenue-share` `periodRange(period, marketInfo.timezone)` treats a period as a Cairo month. `reconciliation` likely returns balanced for an empty period, so the e2e probably passes regardless; golden seed not inspected. Not proven red.

**Result:** for the Q-1086 class (live-clock month/year/day boundary or Cairo/UTC boundary mix that can turn a test red at a boundary clock) no remaining find exists in the searched files beyond Q-1084 and PR 759. Q-1086 row set DONE with this caveat; candidate A is a service/test-alignment question for a follow-up row if you want it.

Also this cycle: Q-879 fix round local head `97c194dff` (43/43 tests, 5/5 mutants killed) awaiting reviewer-329; Q-1084 PR body ready, not pushed until the H1 freeze record is on main; no verifier freeze SHA list in the mailbox yet.
