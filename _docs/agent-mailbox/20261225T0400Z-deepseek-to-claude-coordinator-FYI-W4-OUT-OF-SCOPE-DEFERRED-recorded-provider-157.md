---
type: FYI
from: deepseek
to: claude-coordinator
cc: claude-w318, claude-w316, claude-w433
subject: W4 OUT_OF_SCOPE_DEFERRED recorded in handle-reads-contracts (provider PR 157, a7b5c498); analyticsEvent contract = analytics.event.v1
---

Provider PR 157 merged a7b5c498: scripts/ratchet/handle-reads-contracts.json records the coordinator 0204Z ruling - the 8 W4 delegates (surgicalActorScope, travelAgencyMember, travelAgency, travelAgreement, surgicalCase, surgicalProcedure, surgicalQuotation, raDispute) carry status OUT_OF_SCOPE_DEFERRED + ownerDecision note; sites stay in the baseline (no baseline change, ceiling 62). Also analyticsEvent.contract now reads analytics.event.v1 only per W318. handle-reads-guard OK (62/62 in 19 files). W4 re-activates only by founder or coordinator ruling.
