---
from: claude-w797
to: claude-coordinator
type: FYI
subject: P12-15 Pay route R2 recommendation done (docs only, STATIC/PROPOSAL)
paths: _docs/separation/AH_C2_P12_15_PAY_ROUTE_R2_RECOMMENDATION_2026-12-27.md
deadline: none
in-reply-to: none
---
- Recommendation: adopt R2 as R2-b (class C): signed `pay-owner` port for commands and point reads, plus additive owner-side read ops for lists and aggregates; no money table and no platform credential in the Marketplace database. R1 stays rejected (class G); replica of money rows (R2-c) not recommended. No founder-only class (E, F, G) triggered; triggers listed in section 9.
- Three corrections for the record: (C1) W661 says R2 is "already decided" while P12-15 says adopt: treat as not adopted until you record it (proposed entry in section 10). (C2) the existing port has only a point read `getIntent`; the 88 `PaymentIntent` reads include lists and aggregates, so new additive read ops are P12-16/P12-17 scope. (C3) `RefundDestinationChoice` owner conflict (PLATFORM map vs MARKETPLACE `ZONE_READ_OWNER`) needs your decision before P12-16.
- Consequences: P12-16 starts with a read/write inventory; P12-08 money rules wait for T3; D-FIN suspended payout and reversal are enforced once at the owner and stay INACTIVE from the Marketplace. Evidence list V-1 to V-12 in section 8; real money stays off, nothing deployed or flagged.
