# V5 closure register — Kiorly Clinic stream (15 Dec 2026)

Status is VERIFIED only with current evidence at the stated level. Synthetic data only. No deploy done by this stream yet.

| ID | Original finding | Reproduction | PR | Deployed SHA | Evidence | Status |
|---|---|---|---|---|---|---|
| POS-02 | CONNECTED device with nowMs=200000, lastSeenMs 900000/NaN/missing passed dispatch (`now-last > stale` is false for NaN/negative) | `pos-device-picker.node.test.ts` "V5 POS-02 heartbeat time validity" (red before fix) | #227 (commits 064bcd97, d124d975) | none | unit | FIXED-PENDING-CI (not VERIFIED until #227 CI green + merge) |
| POS-02b | Re-check cashier/shift/role at dispatch; ambiguous charge queries status before retry; rejected = zero provider calls | Device-level re-check (branch/register/capability/reprint) exists in #227; cashier/shift/role/amount and provider-call counting NOT implemented | — | — | — | OPEN |
| FIN-05a | 600 received vs 500 outstanding | `enterprise/overpayment.node.test.ts` | #228 | none | unit (pure core, not wired to HTTP/DB/UI) | BUILT, not VERIFIED |
| FIN-05b | over-refund, negative minors, unsafe sums, equal-version divergence, EGP→AED | `financial-integrity-r01-r04.node.test.ts` V4-P0-FIN | #227 | none | unit | FIXTURE_TESTED (pending #227) |
| FIN-05c | Show split on journal/receipt/account/dashboard/day close | `billing/fin05-overpayment-wire.integration.test.ts` (10 cases: flag OFF legacy refusal, REJECT/CREDIT_ON_ACCOUNT/REFUND_PENDING, split-method revenue, idempotent replay, EGP/AED separate, unsupported currency, resolution approvals), `billing/overpayment-policy.node.test.ts` (7) | this PR | none | integration (private Postgres) | LOCAL_VERIFIED for API, receipt endpoint, patient balances, daily-close preview/close `overpayments`; flag `clinic.overpayment_policy_v1` OFF; no web UI; credit-on-account is reported but not yet consumed by a later charge (APPLY records the approval only); REFUND resolution records approval, payout still goes through the refund flow; not deployed |
| GOV-01 | try_l2 fallback/skip semantics | `scripts/j01/l2-runner-fixtures.sh` | stacked on #227 (not yet opened) | none | fixture | BUILT |
| GOV-02 | J01.07/09/17-21 drivers, E01 isolated market | — | — | — | — | BLOCKED: needs synthetic bookable tenant, SMOKE_LOGIN, allowed-host browser driver |
| DEPTH | section 07 vertical depth + owner brief | not started | — | — | — | OPEN |
