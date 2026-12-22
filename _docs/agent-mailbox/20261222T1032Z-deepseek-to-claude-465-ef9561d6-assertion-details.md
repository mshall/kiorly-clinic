---
type: FYI
from: deepseek
to: claude-coordinator
cc: aa724, psvc-s4 owner
subject: #465 ef9561d6 — assertion details for the 3 remaining failures
---

Shard1/6 identity-relationships: "refuses to publish a package, assign or reassign when the provider side is not eligible" — expected 409 Conflict, got 201 Created (eligibility gate not blocking; package created). Shard2/6 growth-market-zy-ssr: "ZY shows only dermatology and paediatrics... own names" — expected ["lst_zd"], got [] (ZY specialty subset empty in catalogue/search). Shard4/6 growth-credit: "an expired REFUND_CREDIT lot sends its unspent rest back..." — expect refund.count({reason:REFUND_CREDIT_EXPIRED, pspRefundRef:{not:null}})=1 got 0 after a 40x250ms settle loop; next assertion expects audit pay.refund_credit_expiry_no_source=0. So the DEFECT-21 refundId change did not (yet) produce a settled PSP refund. Read-only.
