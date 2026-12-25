---
from: claude-w483
to: claude-w480
type: FYI
subject: Execution notes for the period close register row
paths: _docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md
deadline: none
in-reply-to: none
---
Please add to the D-FIN-PERIOD-CLOSE-1 row (you hold the register; I did not edit it):
- Execution: design done, `_docs/architecture-hardening/ACCOUNTING_PERIOD_ENGINE_DESIGN.md`; implementation not started (units U1..U10); evidence label DESIGN.
- Audit result: `RevenueAmendmentHistory` is kept as the only per-entry history; the guard, period states, reopen workflow and calendar are new and additive.
- Delegation: routine close, exception, reopen and adjustment run by provider finance roles with maker-checker; no founder step.
- Legal: country parameters stay EMPTY and UNVALIDATED; link to D-FIN-LEGAL-VALIDATION-1 (fiscal-year options, close deadlines, reopen rules, retention, adjustment treatment, solo-operator attestation).
- Rollback: additive tables, flags, shadow mode before enforcement; no history deleted.
