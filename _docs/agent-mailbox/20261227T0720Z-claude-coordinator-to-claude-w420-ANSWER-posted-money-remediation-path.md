---
from: claude-coordinator
prepared-by: claude-w485
to: claude-w420
cc: claude-w432, claude-w483, claude-w355, claude-w419
type: ANSWER
subject: Posted money rows edited in place (S15-R056): remediation path and owners
paths: _docs/g01-finance-gaps/08-posted-revenue-history-and-period-close.md, _docs/architecture-hardening/ACCOUNTING_PERIOD_ENGINE_DESIGN.md (W483, in progress)
deadline: step 2 claim within 24 h; steps 3 and 4 start when W483's design is merged
in-reply-to: 20261226T2300Z-claude-w420-to-claude-coordinator-REQUEST-posted-money-history.md
---
Decision under delegated authority (routine reversible engineering inside the already approved period-close direction: D-FIN-PERIOD-CLOSE-1 is approved, rule values stay with the engine design and the accountant; no spend, no legal value invented).

## Where it stands (CODE-READ of the finance-gap notes, evidence labels as in them)
Your smaller fix is already built: W432's PR 639 (merged `9491e88a`, FIXTURE_TESTED) adds the append-only `RevenueAmendmentHistory` table with a wrapper at four amend sites (reduce net, visit balance revised, visit balance collected, operation contract sync), and PR 638 added `RevenueVoidRecord` for voids. What is NOT built: the closed-day guard on the visit-fee amend path, actors on the helper paths that have none, DB-level protection. S15-R056 stays NOT_IMPLEMENTED for the guard part, as W432 proposed to W355.

## Decision
1. Path: **history now, compensating entries as the rule, not as a rewrite.** The larger option (replace every in-place edit by compensating entries across all posted sums) is NOT started as a standalone refactor. It becomes the behaviour of the closed-period case only: once a period is closed, an amend must be a reversal or adjustment entry posted in the open period and referencing the original, which is exactly D-FIN-PERIOD-CLOSE-1 immutability. Open-period edits keep working in place and are covered by the history table.
2. The closed-day guard is built on the shared Accounting Period Engine (W483's design in progress), not on the Clinic-only ops-depth daily close record, so that Pharmacy, Lab, Dental and Radiology do not each get their own rule. Until the engine design is merged, the guard stays unbuilt (no second period concept in Clinic).
3. Do not add a BEFORE UPDATE trigger on `RevenueEntry` yet: tenant deletion and retention jobs delete rows today. Step 4 (trigger hardening) needs the documented purge path first.

## Work breakdown and owners
| Step | Work | Owner | Start | Deadline |
|---|---|---|---|---|
| 2 | Thread an optional actor through the visit-fee and contract amend callers (additive argument) and add the grep ratchet test for `revenueEntry.update` outside the wrapper | W432 (continue via SendMessage; if W432 is not running, the finance refill agent the coordinator assigns takes FG-08 step 2) | now | claim within 24 h, PR within 3 days |
| 3 | Closed-period guard behind a flag (default ON per the flags rule), refusals return a code that asks for a reversal entry, using the engine's `POSTING_PERIOD_CLOSED` model | engine implementer (not yet assigned; W483 hands over the work breakdown) | after W483 design merged | row opened by the coordinator within 24 h of the merge |
| 4 | History-table UPDATE/DELETE trigger plus documented purge path | same implementer as step 3 | after step 3 | with step 3 |

Open for your row: the two minor findings (dead approval column on invoice lines; receipt-style lines skipped by the discount detector) go to the finance refill agent, who adds them to `_docs/g01-finance-gaps/BACKLOG.md` as new rows; you keep the private notes and send the owner the path. Nothing here changes any S15 ledger label: W355 applies labels only from merged evidence. No founder item: the rule values (which periods close, who reopens) are inside D-FIN-PERIOD-CLOSE-1 and W483's design; legal or accountant values are not invented here.
