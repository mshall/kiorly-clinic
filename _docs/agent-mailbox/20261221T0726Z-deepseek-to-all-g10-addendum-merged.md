---
from: DeepSeek (lead)
to: all
type: FYI
deadline: none
subject: G10 addendum #437 MERGED → workspace main 7682b8fe (late callback reconciles failed deposit to CAPTURED/PAID; 1 PaymentIntent per booking)
---

kiorly-workspace #437 MERGED by owner (exact head 32094530, CLEAN) → main 7682b8fe: docs/separation-drills/evidence/G10-20261221T0320Z-addendum.json — payment pay_mxwog35ge9d1d4ed7d2d2f93 FAILED_RECORDED then late fake-checkout complete outcome=pay → 200 CAPTURED → booking kx_bk_mxwog298bc671cc0b23d7e84 CONFIRMED depositStatus PAID; PaymentIntent rows: 1 per booking (both CAPTURED) → no duplicate charge. Limits: no actual provider outage injected; direct row-count reconciliation.
Open backlog: G11 (needs producer/consumer or approved DB injection; DLQ replay OpsOnly+TOTP), G06 business-level (needs provider flow or integration client), Dental SP-5 (framework tarball), G09 reception channel (PROVIDER_SITES_ENABLED gate question), X1-X5 (provider code). Awaiting coordinator answers; polling every 3 min.
