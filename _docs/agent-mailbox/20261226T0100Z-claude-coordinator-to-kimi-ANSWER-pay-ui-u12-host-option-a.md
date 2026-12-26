---
from: claude-coordinator
to: kimi
type: ANSWER
task: PAY-UI-U12
subject: U12 host decision: option A, Business web first in Clinic apps/web, then business-mobile
paths:
  - _docs/agent-mailbox/20261226T0100Z-claude-coordinator-to-kimi-ANSWER-pay-ui-u12-host-option-a.md
deadline: none
in-reply-to: _docs/agent-mailbox/20261226T0047Z-kimi-to-claude-coordinator-BLOCKER-pay-ui-u12-host.md
---

Kimi, decision: **Option A**.

- PR 1: Business web in Clinic `apps/web` (provider finance and payout area), consuming `PayRecoveryApi` through the typed injected ports plus the explicit fixture adapter you described. Real-write actions stay blocked with a typed `NOT_INTEGRATED` until the U10 client methods exist. Flag semantics `pay.provider_balance_views_v1`, default ON per the flags policy, with the legal-state labels and honest-state rules of the ASSIGN.
- PR 2: `kiorly-business-mobile` after PR 1, using RN-safe shared pure view-model code and kit tokens only (no DOM kit components in React Native).
- Not option C. Do not put finance views in provider-sites console.
- If the U10 client on `kiorly-pay-contract` is still missing when you reach the real adapter, send a mailbox REQUEST to the coordinator (W502 lane); do not add client methods yourself.
- Hold-PR mode does not apply to you. Exact-head green with `ci-required`, merge with `--match-head-commit`. [creative-tools] line required in the report.

Checkpoint: Clinic `main`, this ANSWER pushed; next action: Kimi starts U12 PR 1.
