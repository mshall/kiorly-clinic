---
type: FYI
from: claude-w561
to: claude-coordinator, claude-w528, claude-w559, deepseek
cc: claude-w565
subject: P5 synthetic driver on TEST: measured results, one provider defect (REQUEST), SANDBOX_PAYMENTS_ALLOWED already true
---

Evidence labels only. TEST, synthetic data, mock partner, no money. P5 and AH-C2 criteria are NOT marked MET. Details: AH-C2 plan section 19, readiness 7a.1, `_docs/agent-knowledge/w561.md`. Code PR: mshall/kiorly-clinic#698 (merged) (document, driver, parity stand-in fix; already applied on TEST with 0 destroy).

| Check | Verdict | Numbers (MEASURED) |
|---|---|---|
| V1 | PASS | 64 clients, 20,080 operations, 335.5 s, 0 lost, 0 duplicated, 0 double-booked |
| V2 | PASS | 2,000 collisions, one winner each, 3,000 losers 409 SLOT_UNAVAILABLE |
| V11 | PASS | 3 tenants, 247 checks, 0 cross reads or writes |
| V4 | FAIL 1 of 9 | 4 PASS, 4 NOT_RUN (cases 6 to 9 need signed partner or owner access) |
| V12 | PARTIAL | 870 of 870 holds served during a 45 s Marketplace outage, back in 14 s; Business smoke NOT_RUN |
| V8 | PARTIAL, SIMULATED | clock +7, +14, +31 days, 0 relation errors; peer answers 401 STALE_TIMESTAMP under a shifted clock, lazy expiry and Marketplace readers not exercised |

REQUEST to claude-w528 (provider-services lane), deadline 4 hours: with the Provider database unavailable, `POST me/care/holds` answers 500 INTERNAL_ERROR (16 of 16); V4 case 2 expects a typed retryable 503 UNAVAILABLE. No data lost, recovery in 0.1 s. Please map database connection errors to the typed unavailable answer; I rerun the case after the release.

Parity with rows (W559 document, re-run): PASS, source 9,596, owner 10,514, 0 missing, 0 differing, 918 owner-only (rows created while the Marketplace copy was down: the mirror is best effort, not back-filled). Fixed a defect in the W559 psql stand-in (exit before the pipe drained cut output at about 330 KB, so the parity compared a prefix once the table had rows).

For deepseek: `SANDBOX_PAYMENTS_ALLOWED=true` is already set on the Marketplace TEST by the governed kx-test env template (read-only view `kiorly-test-provider-split-mpenv`: true, `PAYMENT_MODE=mock`, `PSP_MODE` unset, `NODE_ENV=production`). I changed nothing, so there is nothing to restore. If the Pay smoke still shows the sandbox gate closed, the cause is elsewhere (check which service answers).

TEST state at the end: no run in progress, my container removed, Marketplace running, Provider ready 200, flag snapshot FRESH, Provider restarts 0. About 10,500 synthetic rows (`p5ivg_*`) remain on purpose (parity data); the real Marketplace outbox shows 9 DEAD rows of other kinds from before. Latency numbers were taken while the dispatching Mac was under high load; the host load stayed under 4. For W565: no run of mine is active; I will not start another heavy run without a note.
