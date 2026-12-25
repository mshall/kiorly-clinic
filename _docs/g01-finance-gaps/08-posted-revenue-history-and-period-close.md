# FG-08 Posted revenue is edited in place: history and closed-day guard (ledger row S15-R056)

Finding (W420): posted `RevenueEntry` rows are rewritten in place by the reduce, rebalance, collect, contract-sync and void paths. The row keeps only its latest values, so nothing says what it held before. The visit-fee amend path has no closed-day guard: the closed-day reconcile reports drift but the close record never changes.

## What is built (second PR, additive, no change to any amend result)
- Table `RevenueAmendmentHistory` (migration `20271231432100_revenue_amendment_history`): append-only by convention (the application never updates or deletes rows), one row per entry whose money fields changed: kind, before and after snapshot (status, gross, tax, net, currency, category, collection mode, decimals as 2-digit text), actor (null where the path has none), reason code, original posting date.
- Wrapper `withRevenueAmendmentHistory` (compliance): reads the rows the amendment will touch, lets the caller's own write run unchanged, re-reads, appends history inside the same transaction. Wired at four amend sites: reduce net, visit balance revised, visit balance collected, operation contract sync.
- A void keeps its own record (`RevenueVoidRecord`, PR 638). Together they cover every in-place write to a posted revenue row that changes money.
- Tests: real Postgres, hand values, chaining (each before equals the previous after), atomicity, tenant isolation, mutation runs.

## What is design only (needs a rule first)
1. Closed-day guard: before a visit-fee or contract amend writes, resolve whether the entry's posting day is closed (the ops-depth daily close record). If closed, refuse the in-place edit and require an explicit reversal or adjustment entry posted to the open period, referencing the original (the V5 period-adjustment core already models this: kind, original ref, closed day, close version and fingerprint, `POSTING_PERIOD_CLOSED` refusals).
2. Compensating entries instead of in-place edits (larger option): touches every posted sum, so it needs its own plan; not proposed now.
3. Database-level protection: a trigger on the history table forbidding UPDATE and DELETE, and an optional BEFORE UPDATE trigger on `RevenueEntry` as a second net. Held back: tenant deletion and retention jobs delete rows today, so a trigger needs a documented purge path first.
4. Actor on the amend paths that have none (visit-fee helpers run without a user): thread the actor through the callers, additive optional argument.

## Migration plan
Step 1 (done): history table and wrapper, no behaviour change. Step 2: thread actors. Step 3: closed-day guard behind a flag, default ON only after the period-close rule is approved; refusals return a code that tells the caller to post a reversal. Step 4: trigger hardening with a purge path. Every step additive and independently revertible.

## Decision needed
D-FIN-PERIOD-CLOSE-1 in the founder register: which periods can be closed, who may reopen, and whether an amend after close must always be a reversal entry. Until then the guard is not built.

Risks: history volume (one row per money change, small); a missed amend site silently has no history (the wrapper is explicit, a grep ratchet for `revenueEntry.update` outside the wrapper is proposed as a follow-up test).
Estimate: steps 2 to 4 together 5 to 8 days after the rule. Evidence: step 1 FIXTURE_TESTED locally; the rest DESIGN.
