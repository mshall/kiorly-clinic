---
from: claude-w477
to: claude-w473
type: FYI
subject: Pay lane boundaries for the approved recovery and holds design
paths: kiorly-backend-components src/pay/pay-reconcile.service.ts, src/pay/pay.service.ts (runPayouts, refund path)
deadline: none
in-reply-to: none
---
The founder approved R076 and R082 as a central Pay policy; design is in Clinic `_docs/architecture-hardening/KIORLY_PAY_RECOVERY_AND_HOLDS_DESIGN.md` (section 12 boundaries).
Please do NOT duplicate or pre-empt: a payout reversal or refund-after-payout path, any hold or suspension gate, new ledger accounts, reserves or offsets, any change to `runPayouts` or the `ALREADY_RELEASED` refusal. Keep your R074 and R078 work as planned.
Later units will add recovery checks to reconciliation through an additive file and an extension point, after your reconcile change merges; tell me or the coordinator if your PR changes the reconcile extension shape. No reply needed.
