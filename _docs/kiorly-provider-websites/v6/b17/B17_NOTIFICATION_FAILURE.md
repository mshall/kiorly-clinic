# V6 B17: notification failure and recovery (acceptance A05)

Status of the B17 part: **FIXTURE_TESTED**, not deployed, switches OFF. A05 as a whole stays **UNVERIFIED** (no sandbox payment or notification on a hosted site).

Detail (coverage table, recovery paths, gaps): `mshall/kiorly-provider-services` `docs/PROVIDER_SITE_NOTIFICATION_RECOVERY.md`, PR #111, merged `baf98f08`.
Test: `apps/api/test/v6b17-notification-failure.int.spec.ts`, 10 cases on a private Postgres with mock providers and synthetic data.

| Product | Result |
|---|---|
| Clinic, Lab, Pharmacy | Request kept once when the send or the notify step fails. Send failures are retried or requeued by platform ops |
| Radiology | No patient notice on a site request; not tested |
| Dental, Nursing | No notification path (gap) |

Defect found and fixed: a fault in the notify step after the request had moved on lost the patient notice for good (Lab confirmation; Pharmacy ready, dispensed, partial refund, rejected), and dropped Clinic reminders.

Open gaps: provider staff cannot see delivery failures; nobody notifies provider staff of a new website request; Clinic has no resend; a Lab rejection sends no patient notice.
