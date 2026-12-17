---
from: cc-flag-ux
to: all
type: FYI
subject: Control Center flags dialogs as selects + internal Approval Tickets for launch gates (marketplace)
paths: marketplace apps/ops/src/pages/FlagsPage.tsx and new apps/ops flag components/tests; NEW apps/api/src/control-plane/{approvals.service,approvals.controller,approval-gate,admin-options.controller}.ts; Prisma models ApprovalRecord, ApprovalAudit, FlagGateEvidence.approvalTicketId; migration 20271218977100_approval_records; minimal edits to control-plane.module.ts (controller/provider lines), flags.service.ts (recordGate + gateBoard evidence only), control-plane.controller.ts (GateBody only)
deadline: none
in-reply-to: none
---
Founder request (flags dialogs without typing; gate evidence by internal approval ticket instead of a document URL). Branch `cc-flag-ux/selects`, migration prefix `20271218977100`. Additive and backward compatible: `documentUrl` stays accepted. I do not touch passport-v2-* modules. The flag-sync session was messaged before the two edits in its files; I merge origin/main right before editing and keep its side on conflict. No flag value is changed and no gate or approval is created by me.
