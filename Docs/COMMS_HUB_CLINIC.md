# Clinic on the Kiorly communication hub (ADR-101, brief B)

Status: BUILT, FIXTURE_TESTED (fake hub over the injected http port). Not deployed, not enabled. `clinic.comms_via_hub` is launch-locked and OFF.

## Switches
- Hub connection (secrets by reference, injected by the deploy): `KIORLY_COMMS_URL`, `KIORLY_COMMS_SECRET`, optional `KIORLY_COMMS_PRODUCT_KEY` (default `kiorly-clinic`), `KIORLY_COMMS_CALLBACK_SECRET`, `KIORLY_COMMS_CALLBACK_SECRET_PREVIOUS` (rotation). Unset = hub path OFF everywhere.
- Flag `clinic.comms_via_hub` (parent `kiorex.comms_ingress`, gate: shadow parity report, hub provider go-live, founder approval).
- Per organisation `Tenant.commsHubMode`: null or `SHADOW` (legacy sends, hub dry run, comparison on `OutboundMessage.metadata.commsShadow`), `PRIMARY` (hub sends, legacy not called).

## What moves
`OutboundMessage` rows (WhatsApp, SMS, e-mail) whose template maps to a hub purpose (`src/comms-hub/comms-hub.mapping.ts`): reminders, confirmations, changes, waitlist, payment reminders, recalls (opt-in), family updates, staff summaries, reports, account security, AI receptionist replies, prescription ready. Template keys come from the contracts 1.33.0 catalogue, one per purpose with no channel suffix (`templateKeyFor("kiorly-clinic", purpose)`, e.g. `clinic.appointment_reminder`). Variables are the catalogue's only (org = public clinic name, clinician, date and time in the clinic timezone, money, count, at), built from the domain, never copied from the legacy row; internal ids go only in `deepLink.ref`. `checkTemplateVariables` runs before enqueue: a row the hub would refuse fails locally (`failureClass TEMPLATE`, the hub's code and paths). Unknown templates and numbers that are not E.164 stay on the legacy sender (never dropped).

## Kept in the Clinic
Consent (E19) and the sample-patient rule run before anything is queued. Safety alerts (home-visit SOS, critical vitals, lab critical values) are not `OutboundMessage` rows and keep their local in-app paths.

## Durable outbox
`CommsOutbox` (mirrors `COMMS_OUTBOX_DDL`), claimed with a lease (`FOR UPDATE SKIP LOCKED`), retried with the same idempotency key (`clinic.om.<outboundId>`) while Kiorly is down; final states update the row and write `COMMS_HUB_FINAL` audit rows (ids and codes only). Retention: an hourly job keeps only `recipient.ref`, `kind` and `subjectRef` and drops `variables` on rows final (SENT, FAILED, EXPIRED) for more than 7 days; a second run changes nothing.

## Callbacks
`POST /api/v1/webhooks/kiorex/communications`: signature (current or previous secret), 5-minute window, 404 when no secret is configured, de-duplicated on event id (`CommsInboundEvent`), tenant-bound. `CommunicationOptOutRecorded` withdraws marketing consent for the channel through the one consent write path (publishes `PatientConsentRevoked`); transactional reminders continue.

## Not done yet (next steps)
- E-mail outbox (password reset and security e-mails, `ACCOUNT_SECURITY`) and staff push (`MobilePushService`) seams.
- Reply forwarding (`/webhooks/kiorex/communications/replies`) and the recipient lookup endpoint: not needed while the Clinic sends contact points inside the signed request and inbound WhatsApp stays on the Clinic webhook.
- Template copy as a hub seed file (`clinic.*`) and usage metering from hub usage in PRIMARY mode.

## Staff push (channel PUSH), 3 Dec 2026
`MobilePushService` follows the same per-org mode. The in-app inbox row (`MobilePush`) is always written first; it is the local alert.
- OFF: direct FCM/Expo push as before.
- SHADOW: direct push, plus one dryRun request (channel PUSH) to the hub; the comparison is audited as `COMMS_HUB_SHADOW_PUSH`.
- PRIMARY: purpose STAFF_ALERT (`clinic.staff_alert`, variable `org`), recipient kind STAFF with the user's device tokens (max 10), deep link ALERT = the inbox row id, idempotency key `clinic.push.<MobilePush.id>`; queued on `CommsOutbox`, no direct push. Hub status callbacks set the row DELIVERED or FAILED.
- PRIMARY, SAFETY kind (home-visit safety, critical vitals, critical lab escalation): purpose SAFETY_ALERT (local-first). Offered to the hub at once (not queued); the Clinic pushes to the devices itself only when the hub does not accept it (unreachable, refused, suppressed), audited as `COMMS_HUB_SAFETY_LOCAL_FALLBACK`.
- A user with no real device token gets the in-app row only (nothing for the hub to deliver).
- Browser Web Push (contracts 1.40.0, engines 0.10.1): the new-Kiorex-booking notice (`push/push.service.ts`) follows the same mode. Purpose STAFF_ALERT restricted to `channels: ['WEB_PUSH']` (the phone gets its own PUSH request), recipient.webPush = the clinician's https PushSubscription rows (max 10; subscriptionRef = PushSubscription.id; endpoint and keys only in the signed request), deep link APPOINTMENT, key `clinic.webpush.booking.<appointmentId>.<userId>`. SHADOW: direct VAPID send + dryRun, audited `COMMS_HUB_SHADOW_WEB_PUSH`; PRIMARY: queued, no direct send. `deadSubscriptionRefs` on a callback delete those subscriptions of that organisation only (410 Gone). The hub's web push sender is simulated behind the launch-locked `kiorex.comms_web_push` (OFF).
Tests: `comms-hub/adr101-push-hub.integration.test.ts` (6; red on the previous sender).

## Sign-in codes (F4b, contracts 1.44.0)
Staff OTP (physician phone login, password reset by phone, WhatsApp MFA) and signup OTP go through the hub when the mode is PRIMARY: the organisation's mode where it is known (MFA, phone login), otherwise (signup, reset by phone) the global value of `clinic.comms_via_hub`. Never in SHADOW: a dryRun would still carry the code.
- Only by SIGNED REQUEST from the durable `CommsOutbox` (never as CommunicationRequested): purpose OTP, `clinic.otp`, variables `{ code }`, consent SECURITY, expiry = the code's life capped at 5 minutes, idempotency key and recipient ref `otp_<OtpChallenge.id>` (no phone, no code), recipient kind STAFF or PROSPECT. The hub picks WhatsApp then SMS.
- Sent at once: the row goes first in line and one dispatcher tick runs inside the request. Not SENT after it: the row is closed FAILED (never delivered late) and the legacy WhatsApp OTP sender is used until cut-over.
- A final OTP row keeps neither the code nor the phone (variables removed, recipient reduced to ref and kind). The code is never logged.
- Hub organisation for OTP rows: `KIORLY_COMMS_OTP_ORG_ID` (default `kiorly-clinic`).
Tests: `comms-hub/adr101-otp-hub.integration.test.ts` (4; red on the previous senders).
