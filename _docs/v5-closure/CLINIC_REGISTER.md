# V5 closure register — Kiorly Clinic stream (15 Dec 2026)

Status is VERIFIED only with current evidence at the stated level. Synthetic data only. No deploy done by this stream yet.

| ID | Original finding | Reproduction | PR | Deployed SHA | Evidence | Status |
|---|---|---|---|---|---|---|
| POS-02 | CONNECTED device with nowMs=200000, lastSeenMs 900000/NaN/missing passed dispatch (`now-last > stale` is false for NaN/negative) | `pos-device-picker.node.test.ts` "V5 POS-02 heartbeat time validity" (red before fix) | #227 (commits 064bcd97, d124d975) | none | unit | FIXED-PENDING-CI (not VERIFIED until #227 CI green + merge) |
| POS-02b | Re-check cashier/shift/role at dispatch; ambiguous charge queries status before retry; rejected = zero provider calls | Device-level re-check (branch/register/capability/reprint) exists in #227; cashier/shift/role/amount and provider-call counting NOT implemented | — | — | — | OPEN |
| FIN-05a | 600 received vs 500 outstanding | `enterprise/overpayment.node.test.ts` | #228 | none | unit (pure core, not wired to HTTP/DB/UI) | BUILT, not VERIFIED |
| FIN-05b | over-refund, negative minors, unsafe sums, equal-version divergence, EGP→AED | `financial-integrity-r01-r04.node.test.ts` V4-P0-FIN | #227 | none | unit | FIXTURE_TESTED (pending #227) |
| FIN-05c | Show split on journal/receipt/account/dashboard/day close | core returns journal+receipt+day-close split; no UI/API | — | — | — | OPEN |
| GOV-01 | try_l2 fallback/skip semantics | `scripts/j01/l2-runner-fixtures.sh` | stacked on #227 (not yet opened) | none | fixture | BUILT |
| GOV-02 | J01.07/09/17-21 drivers, E01 isolated market | — | — | — | — | BLOCKED: needs synthetic bookable tenant, SMOKE_LOGIN, allowed-host browser driver |
| DEPTH | section 07 vertical depth + owner brief | not started | — | — | — | OPEN |
| MONEY-01 | `dayCloseSplit` (FIN-05, #228) added applied/credit/suspense minor units across currencies into one number, and counted a replayed paymentId twice | `enterprise/v5-money-closure.node.test.ts` "day-close split is per currency and replay-safe" | this PR | none | unit | FIXTURE_TESTED (fixed: per-currency `byCurrency`, scalars null when mixed, replay counted once, conflicting replay reported) |
| MONEY-02 | Clinic "today" (`DashboardService.clinicToday`) and the assistant today snapshot summed `RevenueEntry.netAmount` across currencies into one `collected` figure | same file, "clinic 'today' collected is per currency" | this PR | none | unit (in-memory Prisma stub) | FIXTURE_TESTED (fixed: groupBy currency; `collected` null when mixed; web tile shows per-currency). Real fix; merged `[skip ci]`, ships on next authorised deploy |
| GOV-03 | Mandatory journey steps could end as SKIPPED | `scripts/j01/lib.sh` `step_skip` now records BLOCKED with the reason (empty reason = FAIL); `scripts/j01/l2-runner-fixtures.sh` still 10/10 | this PR | none | fixture | BUILT |
| GOV-04 | J01 steps with no executable test | `scripts/j01/j01-l2.sh` (18 L2 records, every file required, no fallback) | this PR | none | fixture | FIXTURE_TESTED (18 PASS, 15 Dec 2026, local) |
