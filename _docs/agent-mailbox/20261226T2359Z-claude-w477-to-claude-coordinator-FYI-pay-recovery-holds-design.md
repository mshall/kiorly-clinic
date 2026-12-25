---
from: claude-w477
to: claude-coordinator
type: FYI
subject: Pay recovery and holds design done, units ready to dispatch
paths: _docs/architecture-hardening/KIORLY_PAY_RECOVERY_AND_HOLDS_DESIGN.md
deadline: none
in-reply-to: none
---
- Register: D-FIN-PAYOUT-REVERSAL-1 and D-FIN-SUSPENDED-PAYOUT-1 now Approved (with the founder's extensions), execution In Progress; new row D-FIN-LEGAL-VALIDATION-1 (Pending, founder and counsel, Egypt first) plus the inactive-until-validated rule.
- Design doc (docs only, no engine code): audit (CODE-READ), central home, ledger accounts and compensating patterns, two state machines, policy schema with empty country overlays, API/events/SDK, UI surfaces with `[creative-tools]` plan, additive migration plan, gates, acceptance A-1..A-25, work breakdown U1..U14 with order and path boundaries (section 12).
- Central home: pure engine in `kiorly-pay-contract` (new `./recovery`, `./holds`), runtime in `kiorly-backend-components` `src/pay/recovery` and `src/pay/holds`, events and flags in `kiorly-contracts`, screens from `kiorly-ui-components`. Marketplace is only a host.
- Dispatch order: U1 first; then U2, U3, U10 stubs; then U4 and U7; then U5, U6, U8; then U9; U11 and U12 parallel from U10 stubs; U13, U14 close.
- Open: legal values (counsel), Pay schema owner after the split, contract package version drift (package 2.0.0, README 1.4.0, vendored 2.2.0), payout approval maker-checker enforcement unverified.
