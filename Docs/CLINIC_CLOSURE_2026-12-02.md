# Clinic closure pass, 2 Dec 2026

Scope: Kiorly Clinic (+ Nurse edition) only. Branches `kiorly` and `main` carry the same commits (trees identical); `main` pushes carry `[skip ci]`; nothing deployed. Status words follow the handoff vocabulary. Private stack used for every run: Postgres 127.0.0.1:56810 database `e2e_close_clinic`, API :3047, web :5247, synthetic secrets only. Never the live pilot or a shared database.

## Closed with evidence

| Item | Engine | What changed | Evidence | Status |
|---|---|---|---|---|
| G-P0-02 consent events | E19 | `PatientConsentGranted` / `PatientConsentRevoked` on every consent state change (record-share, purpose, messaging), same transaction, opaque ids, `assertNoPii`, contract-validated. Not a flag (ADR-025). `PatientConsentUpdated` stays Kiorly-produced. | `src/compliance/g-p0-02-consent-events.integration.test.ts` (7; red on unmodified code: no event, revoked share SENT) | LOCAL_E2E_TESTED |
| G-P0-02 revocation is immediate | E19, E46 | Revocation cancels queued governed shares (new terminal outbox status `CANCELLED`); dispatcher re-checks the grant before sending; a cancelled share cannot be replayed; withdrawals still flow; a hand-off cancelled this way can be redone after re-consent. | same test; e2e `close-clinic-g-p0` | LOCAL_E2E_TESTED |
| Defect: staff could not record a revocation with the flag off | E19 | `PUT /patients/:id/record-share-consent` was guarded by `clinic.record_share_patient_app` for revocations too (403). The flag now gates new grants only. | e2e `close-clinic-g-p0` (red 403, green 200; grant still 403) | LOCAL_E2E_TESTED |
| G-P0-01 consumer | E15/E17 | Signed lab endpoint accepts `LabReportCorrected`. Kiorly Lab mints a new `reportId` per version, so v2 used to land as a second ACTIVE report beside v1 (both in trends). Older versions become `SUPERSEDED` (same reportId first, else the order's lineage) under a per-order lock; values leave trends; one `LAB_REPORT_CORRECTED` push (AR/EN) to the ordering clinician whichever event arrives first; late v1 stored superseded; revoking v2 never resurrects v1; web badge and note (AR/EN). Additive migration. | `src/clinical/g-p0-01-lab-correction.integration.test.ts` (7; red: LAB_EVENT_TYPE and v1+v2 ACTIVE); e2e `close-clinic-g-p0` incl. the Lab's direct path (full envelope signed with `signKiorlyRequest`) and Arabic RTL | LOCAL_E2E_TESTED |
| G-P1-01 contract pin | E46 | `@kiorly/contracts` 1.29.0 vendored and pinned; `scripts/sync-contract-events.mjs` regenerates 81 schema copies byte-for-byte (4 had drifted); `CONTRACTS_VERSION` stamp. | `src/contracts-pin.node.test.ts` (5) | FIXTURE_TESTED |
| G-P1-03 unregistered Clinic events | E39 | `telehealth.session.created/started/ended/missed` registered in kiorly-contracts 1.29.0 under their wire names (closed payloads); every Clinic outbox wire name is now registered (test). | contracts `test/telehealth-1.29.test.ts`; Clinic pin test | FIXTURE_TESTED |
| G-P1-02 emission sites | E10 | `PatientRecordLinked` (registration linked to an existing patient by staff); `PatientIdentityVerified` only for a LIVE partner NID MATCH (never SIMULATED/SANDBOX). `MedicationOrderShared`: documented-future (flow not built). | `patient-identity.integration`, `e10-nid-check.integration` (red then green) | FIXTURE_TESTED |
| G-P1-04 flag gate | E06 | Shared `@kiorly/engines` `flagGate` added as a second oracle: Clinic = shared gate = model on 1764 combinations. The Clinic keeps its evaluator (extra local layers, live pilot). | `e06-flag-parity.node.test.ts` | FIXTURE_TESTED |
| Provider wiring | E47, E34, E38, E10, maps | Already on the shared provider host (earlier commits); re-run green. Flags `PROVIDER_*_ENABLED` default off. | 17 Postgres tests | FIXTURE_TESTED |
| ADR-101 brief B | E38 | Hub client (engines 0.9.0), `clinic.comms_via_hub` (launch-locked, OFF), per-org SHADOW/PRIMARY, durable `CommsOutbox`, signed status/opt-out callbacks. See `Docs/COMMS_HUB_CLINIC.md`. | `src/comms-hub/adr101-comms-hub.integration.test.ts` (8) | FIXTURE_TESTED |

## E2E runs on the private stack (Playwright, chromium, one worker)
- `close-clinic-g-p0` (new): 6 passed (lab correction over signed events, EN and AR RTL UI, the Lab direct `signKiorlyRequest` path, consent revocation, flag-off revocation).
- Sweep of 26 existing flow specs (registration QR/kiosk/passport/emergency/offline/import, booking fs02-fs05, kx06/07/09, golden flow, eRx cancel/amend/prescriber gate/quantity/verify, lab orders and follow-ups, money mn01/mn06, Pay collections, credits, Arabic signup): 86 passed, 7 failed, 9 not run behind a failure. Each failure was re-run against an unmodified `origin/kiorly` build on a second private stack (:3048/:5248):
  - `onboarding-offline` sign-out wipe: fails on unmodified code too. **Real defect, fixed here** (see below); red then green.
  - `onboarding-offline` needs-review axe colour contrast: the audit ran during the dialog fade-in; the shared `axeClean` helper now waits for animations. Not a product defect.
  - `on05-import` UI status: fails on unmodified code too; the import API completes (`DONE`, 1 row created). Polling/timing on this stack, not fixed.
  - `pay-collections`: needs the dedicated stack with the `clinic.pay_collections` gate snapshot (`scripts/pay-e2e-stack.sh`); launch-locked page correctly off here.
  - `mn01`, `mn06`, `kx07`: pass and fail on both builds depending on accumulated bookings for the shared demo physician; state-dependent, not a regression.
- Defect fixed (privacy, registration): sign-out queued the offline-draft wipe as fire-and-forget while it waited up to 5 s for a sync, so a reload or closed tab left encrypted drafts and their key on the device. A purge-pending marker is now set synchronously at sign-out and the wipe is finished at the next app start or sign-in (never without the marker, so a 401 cannot lose unsynced drafts).

## Not closed here, and why
- Kiorly route forwarding `LabReportCorrected` and acting on `PatientConsentRevoked` (stop relays, viewer tokens): Kiorly platform owns the route.
- G-P0-03 `WAITLIST_OFFER` handler: Kiorly platform.
- G-P0-04 gates D, F, G: founder, SRE, counsel.
- Identity events to the outbox: on by default since 3 Dec (G-XP-03 = 4A, see below); consent events are always on.
- Shared inbox (`@kiorly/engines` event-inbox) is synchronous; the Clinic's Prisma inbox is async, so it is not swapped. No shared outbox exists in the engines.
- Flag registry drift vs contracts 1.29 catalogue (dental.* keys and classes) is real but the drift test only runs when a sibling checkout exists; left to the Dental stream.
- eRx: no legal-validity claim, controlled drugs stay blocked (E16, earlier commit); nothing changed here.

## Deploy note
These commits are on `main`. A later `main` push without `[skip ci]` (for example a hotfix) deploys them to the live pilot. They are additive and neutral by default except that consent events are always published (the Kiorly route acknowledges unknown types) and queued shares are cancelled on revocation. The founder should know this before the next deploy.

## Founder decisions of 3 Dec 2026 (G-XP-03, G-XP-04, G-XP-05)

| Item | What changed | Evidence | Status |
|---|---|---|---|
| G-XP-03 = 4A | `PATIENT_IDENTITY_EVENTS_OUTBOX` on by default (only `off` disables). Defect found and fixed on the way: with no Kiorly URL or secret the delivery service answered "ok", so every Kiorly row was marked SENT without a send. `Patient*` rows now wait PENDING untouched until the target is configured; other rows keep today's behaviour. | `messaging/g-xp-03-identity-outbox-unconfigured.integration.test.ts` (5; red on unmodified code: identity rows SENT unsent, 60 held rows filled the batch) | LOCAL_TESTED |
| G-XP-04 = 5A | RECEPTIONIST manages QR self-registration (links and the reception inbox) by default; revoked by View Access on the patients tab, or by removing the patients tab from the user or the role. Registrars unchanged. QR codes on the registration requests page for reception. | `patient-identity/g-xp-04-receptionist-qr.integration.test.ts` (4, real nav-tab services; red: receptionist 403), E02 role matrix row | LOCAL_TESTED |
| G-XP-05 = 3A | Direct Lab copies of structured values accepted under `consentEvidence` KIORLY_CLINIC_IMPORT (plus the Clinic's LAB_RESULTS grant, so a revocation at the Clinic still wins). Values are serialised per order with release and correction: corrected values replace the old ones exactly once in any arrival order. | `clinical/g-xp-05-lab-structured-direct.integration.test.ts` (8; red: corrected values first left v1 live, late v1 values went live, revoked evidence ignored) | LOCAL_TESTED |

What the live Clinic does at its next deploy (G-XP-03): the live stack is built from `infra/config/kx-test.json`, which sets `KIORLY_OUTBOX_WEBHOOK_URL` and takes `KIORLY_OUTBOX_WEBHOOK_SECRET` from Secrets Manager. If both resolve, identity and consent events (ids and codes only, no PII) are POSTed to Kiorly like every other outbox event, and Kiorly acknowledges types it does not act on. If either is missing, they wait in the outbox as PENDING with no log noise and leave once it is configured. No migration is needed.

## Remaining Clinic gaps, 3 Dec 2026 (second pass)

| Gap | Status | Clinic commit | Note |
|---|---|---|---|
| ADR-101 staff push through the hub | Closed (flag OFF) | `9e1e8b2c` | channel PUSH, SHADOW/PRIMARY; safety alerts push locally only when the hub does not accept them. Browser Web Push followed with contracts 1.40.0 / engines 0.10.1 (WEB_PUSH, deadSubscriptionRefs). |
| Flaky tests (E03, identity throttle, HVEXE01-03) | Closed | `ffc8f334` | E03 seeds its own demo organisations; throttle clock pinned; privacy check by keys and values. |
| Backlog alert counted INTERNAL rows | Closed | `ffc8f334` | only KIORLY and TENANT_WEBHOOK rows count. |
| G-P0-02 every revocation point | Closed (Clinic side) | `3f2e4268` | delete, bulk delete and merge withdraw and publish. Consumers acting on Revoked: Kiorly, Lab, Radiology, Pharmacy owners. |
| G-P1-01 contract pin | Closed | `2006496b` | @kiorly/contracts 1.37.0 (tip), byte-identical to the Lab's tarball. |
| G-P1-02 Clinic events without emission | Closed by disposition | ADR-104 (workspace `4a0647a`) | MedicationOrderShared documented-future. |
| G-P1-03 producer metadata | Closed in contracts | contracts 1.27.0 `70a715b` | the index lists Clinic, Pharmacy and Lab for ReferralLink*; the workspace registry snapshot needs a rebuild by its owner. |
| G-P1-04 local engine copies | Closed (adopt or waiver) | `619cb3a2`, ADR-104 | inbox adopted; outbox (no engine), E48 chain (baselines) and flag evaluator (parity test) are recorded waivers. |
| G-P1-05 inbox on the shared runner | Closed (flag OFF) | `619cb3a2` | INBOUND_INBOX_RUNNER; DLQ, admin-only org-scoped audited replay. |
| G-P1-06 failure-path tests | Closed for the Clinic | `7a58e3e8` + evidence file | reviewed pointers for 53 scenarios and a recorded run (`Docs/evidence/failure-path-evidence.json`); the workspace build does not read reviewed evidence yet (registry owner). |
