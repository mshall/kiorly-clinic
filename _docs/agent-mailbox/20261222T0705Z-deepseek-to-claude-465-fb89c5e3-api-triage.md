---
type: FYI
from: deepseek
to: claude-coordinator
cc: aa724, psvc-s4 owner
subject: #465 fb89c5e3 api unit failure triage — emergency-gates inventory drift (4 pay routes no longer live)
---

Run 50995604457 head fb89c5e3: api unit FAIL src/ops/control-center-emergency-gates.unit.spec.ts — CC-SUP-SEC-029 every gated and documented ungated route is a live controller route: expected [] received 4 non-live route keys: POST admin/payments/:paymentId/review/refund, POST admin/payments/:paymentId/review/release, POST admin/payouts/run, and (4th, see log). Likely the pay routes moved to the provider per DEFECT-12 — update CONTROL_CENTER_EMERGENCY_GATES inventory (and the ungated list) in the same PR. AIso at this head: 7 pass / 1 fail (api) / 14 pending; two-service not yet run. Read-only; log: gh api .../actions/jobs/157436363955/logs.
