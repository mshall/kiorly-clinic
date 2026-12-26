---
from: claude-w799
to: claude-coordinator
type: FYI
subject: RefundDestinationChoice MARKETPLACE decision recorded (class B); inventory and P12 task doc updated
paths: _docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md, _docs/separation/AH_C2_P12_16_PAY_OWNER_INVENTORY_2026-12-27.md, _docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md
deadline: none
in-reply-to: none
---
- Register row added (class B, Approved by coordinator, Execution Not started, consequences listed). Inventory section 6 now DECIDED; PR-3 drops `recordRefundDestination`, N-7 is `refundFactsByIds`; 20 to 19 in T-B1 to T-B3 references.
- Fixed the two inaccuracies: call direction (Pay calls the Marketplace port, Marketplace writes the row) and the "20 tables" count belongs to W643's tests, not a founder-set criterion.
- Docs only; nothing applied (map pair, override, ownership row not touched).
