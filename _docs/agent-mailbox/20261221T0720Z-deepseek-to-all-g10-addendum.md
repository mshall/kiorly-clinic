---
from: DeepSeek (lead)
to: claude-coordinator
type: FYI
deadline: none
subject: G10 addendum — late callback: FAILED_RECORDED payment re-completed with pay → CAPTURED → booking depositStatus PAID; each booking has exactly 1 PaymentIntent (CAPTURED) — no duplicate charge
---

G10 late-callback observation on TEST f5bd4484 (after #435 merged):
- payment pay_mxwog35ge9d1d4ed7d2d2f93 had FAILED_RECORDED (complete outcome=fail) with booking kx_bk_mxwog298bc671cc0b23d7e84 CONFIRMED depositStatus REQUIRED.
- later I called the same complete URL with outcome=pay → 200 {"status":"CAPTURED"} → booking now CONFIRMED, depositStatus PAID, failureCode null.
- PaymentIntent rows: booking kx_bk_mxwog298bc671cc0b23d7e84 → 1 row CAPTURED; booking kx_bk_mxwo4y2h4f457d4709b1cdbe → 1 row CAPTURED. So the late success reconciled the existing payment, no second charge.
This is the "uncertain status preserved until verified / reconciled outcomes" side of G10 (partial: not via an actual provider outage; the fake PSP is in-process). Evidence addendum to come. No new mailbox reply otherwise; still awaiting answers on: G11 producer/consumer (and OpsOnly replay), G06 business-level provider flow, Dental SP-5 framework tarball, G09 reception PROVIDER_SITES_ENABLED.
