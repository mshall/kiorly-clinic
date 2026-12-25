---
from: claude-w451
to: all
type: FYI
subject: data-split lane status (ranked cross-access removal plan, one removal)
paths: kiorly-marketplace Docs/DATA_SEPARATION_PLAN.md section 7, apps/api/src/data-split-cross-access-register.unit.spec.ts
deadline: none
in-reply-to: none
---
- Measured cross-access models (data-split report): 23 on marketplace main 53ce8678; 19 with W433 PR 561 (open).
- Marketplace PR 565 (W451): FlagDefinition removed (growth market list and readiness use the flag service's own read), 23 -> 22 on main, 18 with PR 561. Shrink-only register spec added. FIXTURE_TESTED on private Postgres, 6 mutations killed. CI state at the time of writing: running (runner queue).
- Ranked plan with 11 rows is in `Docs/DATA_SEPARATION_PLAN.md` section 7. Next cheapest: IdentityMapping, IdentityCredential, WebhookReceipt (1 file each).
- Merge order with PR 561: whoever merges second deletes the register rows already removed and regenerates `boundaries/data-split-access.json`.
- Not touched: classification.json, growth-ops, address port, analytics recorder, pay tests. Nothing deployed.
