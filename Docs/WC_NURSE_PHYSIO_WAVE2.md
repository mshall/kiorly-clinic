# Wave 2: world-class Nurse and Physiotherapy rows (Kiorly Clinic)

Source of truth: `kiorly-v2/_docs/verticals/WORLD_CLASS_GAP_AUDIT_2026-12-04.md` and `gap-table.json` (status key `wc-clinic-nurse-physio`).
Pins: `@kiorly/contracts` 1.69.0, `@kiorly/engines` 0.13.2, `@kiorly/vertical-framework` 1.10.0 (vendored tarballs).

## Scope rule: general clinics see no change

* Every new flag carries the contracts 1.56.0 `orgScope`: Nurse rows `{ editions: [NURSE] }`, Physio rows `{ packs: [pack_physio] }`, `clinic.field_offline` both.
  An organisation outside the scope evaluates the flag OFF (`out_of_org_scope`), on every plan and with no organisation context (fail closed).
* A pack counts only when the organisation **explicitly enabled** it: an unexpired, truthy tenant entitlement override (`activePacksFor`).
  A pack merely included in the plan (Enterprise includes `pack_physio`) does not put a general clinic in scope.
* Rows without a flag (safety and record integrity: incident register N05, amendments N06) check the edition: a general clinic gets `403 NURSE_EDITION_REQUIRED`.
* FC-WC exception (founder, 4 Dec 2026, contracts 1.62.0: "For the clinic gaps apply them as well for the new features"): `clinic.group_sessions` (T05)
  has no org scope any more and reaches every clinic (a "Group classes" menu entry for general clinics; the physiotherapy workspace itself stays pack-only).
  `clinic.digital_forms`, `clinic.insurance_claims`, `clinic.feedback`, `clinic.credential_alerts` and `clinic.data_requests` are ON Modules for general clinics.
  Built for general clinics (new routes `/clinic/wc/*` and manager pages under `/quality`, on the same service as Nurse/Physio with product CLINIC):
  S08 quality (answers only from the shared Kiorly survey page, contracts 1.63.0 `POST /vertical/v1/surveys/{surveyRef}/responses`: one answer per finished
  visit, the same responseId replays, another is 409 ALREADY_ANSWERED; a score of 6 or less opens a complaint; staff-recorded feedback stays Nurse/Physio),
  S12 licence expiry alerts, S19 data requests, S06 insurance checks (eligibility answers MANUAL, MOCK only outside production, REAL refused; patient-share
  estimate from the contracted price; pre-authorisation workflow in its own table; denial report read from the existing claim lines, which stay unchanged).
  S03 patient forms (clinic-authored intake, history, questionnaire and consent forms; a draft is never filled in; consent wording needs the legal review
  reference; a change to an approved form is a new version; the patient signs against the digest of what they saw; changed answers are listed; clinic
  tablet or one-use home link `/form/:token`, 7 days). Entirely on the shared KVF forms core (`@kiorly/vertical-framework` 1.10.0, contracts 1.69.0,
  vendored like Kiorly Dental): template checks, the wording body (inside KVF's template digest), publish/retire/versions, legal review per form (consent
  always; other forms are signed without it), answer checks, signature digest, changed answers, a minor's consent signed by a guardian and the FormSubmitted
  payload. No local forms rule is left; Clinic keeps its storage and API.
  No existing screen or route changed;
  S08 survey wiring (Nurse, physio and general clinics, the Dental binding as model): one opaque survey per finished visit (`VisitSurvey`, `sv-...`; the
  sv1 link carries no patient or visit id); `POST /clinic/wc/visits/{id}/feedback-invite` queues REVIEW_INVITATION with the link through the hub (PRIMARY
  only, once per visit; Kiorly marketplace bookings are invited by Kiorly through the existing REVIEW_INVITATION_ELIGIBLE path, never twice); the
  answer arrives on `POST /vertical/v1/surveys/{surveyRef}/responses`. The existing review invitation is unchanged.
* `clinic.vertical_events` (contracts 1.64.0, launch-locked OFF until VE-WC) is the one switch for sending the vertical events of Nurse and physiotherapy
  organisations to Kiorly (`common/vertical-events.ts`): AssessmentScored (N01, T02, S03), VerticalBookingHeld / VerticalBookingHoldResolved (S01 holds:
  CONFIRMED, EXPIRED), FormSubmitted (S03 patient app, clinic tablet, home link), InsuranceClaimStateChanged (S06 pre-authorisations of physio organisations).
  Every payload is checked against the pinned contract as delivered; general clinics never emit; off = nothing queued. SerialDispensed is Pharmacy's.
  Unchanged: dictation, live payments, controlled drugs, eRx validity, `clinic.session_plans` (GKN1).
* Proof: `apps/api/src/feature-flags/wc-org-scope.node.test.ts` (36 org-scoped flags since 1.62.0, parity with the pinned contracts and its `evaluateFlag`, red under the old
  plan-entitlement rule), the integration tests below, and `apps/web/e2e/wc2-world-class-rows.spec.ts` (the demo copy of Dr Ahmed's practice: no physio nav,
  `/physio` not enabled, Nurse routes 403).

## Rows

| Row | What | Where | Flag | Human gates |
|---|---|---|---|---|
| N01 | Scored nursing assessments; triggered care tasks; critical GCS/AVPU blocks signing until escalated | `nurse/assessments.service.ts`, `clinical/instruments/*` | `nurse.assessments` | Morse, 'MUST' licences (recorded by a platform operator) |
| N02 | Wound care: measurements, area, healing trend, photos outside the DB | `nurse/wounds.service.ts`, `clinical/clinical-media.ts` | `nurse.wound_care` | Production bucket per environment (S26) |
| N03 | Visit verification: coarse location, one-time code or signature | `nurse/nurse-wc-should.service.ts` | `nurse.visit_verification` | WhatsApp template approval |
| N04 | Family view for Kiorly (`GET /vertical/v1/patients/{ref}/family-view`); each read checks the family grant with Kiorly (`POST /vertical/grants/verify`, contracts 1.58.0, signed) | `nurse/vertical-v1.service.ts` (`KiorlyFamilyGrantVerifier`) | `nurse.family_portal` | Fails closed: anything but ACTIVE + VIEW + unexpired, or any error, is 409 GRANT_NOT_ACTIVE; mock only outside production with `KIORLY_FAMILY_GRANTS=mock`; counsel on consent |
| N05 | Incident register with two-person review | `nurse/incidents.service.ts` | none (ADR-025) | — |
| N06 | Versioned amendments to signed visit records | `nurse/visit-record-amendments.service.ts` | none | — |
| N07 | Open shift offers, first verified nurse in zone wins | `nurse/nurse-wc-should.service.ts` | `nurse.shift_offers` | — |
| N08 | Procedure checklists (agency templates; drafts structure only) | `nurse/nurse-wc-should.service.ts` | `nurse.procedure_checklists` | CMO review of built-in content |
| N09 | Visit plans pause, resume, extend | `nurse/visit-plan.service.ts` | `nurse.care_plans` / `clinic.session_plans` (GKN1) | GKN1 |
| N10 | Doctor-order photo; agency timesheet CSV | `nurse/nurse-wc-should.service.ts` | `nurse.mar` (GKN1) | GKN1 |
| T01 | Physiotherapy web workspace | `clinical/physio-wc.service.ts`, `web/src/features/physio` | pack + `clinic.specialty_templates.physio` | GPR2 board sign-off (stays null) |
| T02 | Outcome measures and patient self-completion | same | `clinic.physio_outcomes` | Licences for copyrighted questionnaires (not bundled) |
| T03 | Exercise library, programme, patient ticks and adherence | same | `clinic.physio_hep_app` | Meta approval of `physio_hep_link` |
| T04 | Body chart | same | part of workspace | — |
| T05 | Group classes, capacity and waitlist (every clinic since FC-WC) | same | `clinic.group_sessions` | — |
| T06 | Discharge letter (print view; Arabic server PDF) | same | part of workspace | Licensed bilingual PDF font (S17) |
| T07 | Insurer-authorised session cap | same | `clinic.physio_insurance` | Real payers stay off (MANUAL/MOCK only) |

## Shared rows, Nurse and Physio side

| Row | What | Where | Flag (orgScope kept) |
|---|---|---|---|
| S01 | Hold a slot for the Kiorly patient app, then confirm | `nurse/vertical-v1.service.ts` | nurse/physio booking flags |
| S02 | Waitlist: the vertical flag applies to a NURSE organisation or a physiotherapist in a pack_physio clinic | `common/vertical-gates.ts`, scheduling and marketplace waitlists | `clinic.physio_waitlist` |
| S03 | Form template and submission from the patient app | `nurse/vertical-v1.service.ts` | vertical forms flags |
| S05 | Instalment plans (recorded, never charged), exact split, never above an instalment | `nurse/wc-shared-rows.service.ts` | nurse/physio instalment flags |
| S07 | Physiotherapy next-session due list | same | physio follow-up flag |
| S08 | Post-visit feedback; a low score opens one complaint ticket with SLA dates | same | nurse/physio feedback flags |
| S09 | Manager dashboard (visits by outcome and clinician, no patient data) | `nurse/wc-ops-rows.service.ts` | vertical analytics flags |
| S10 | Stock ledger on the engines inventory: FEFO, expired lots never used, a shortage refuses all, idempotent, serialised per organisation | same | `nurse.inventory` |
| S11 | Physiotherapy equipment: service log, downtime with a reason, overdue service | same | physio equipment flag |
| S12 | Credential expiry alerts at 90/60/30/7 days for managers | `nurse/wc-shared-rows.service.ts` | nurse/physio credential flags |
| S15 | Telehealth: the vertical flag applies like S02 | `telehealth/telehealth-availability.ts` | `nurse.telehealth`, `clinic.physio_telehealth` |
| S16 | Plan acceptance from the patient app | `nurse/vertical-v1.service.ts` | vertical plan flags |
| S19 | Data requests: nothing released before identity is verified; one extension; overdue flag | `nurse/wc-shared-rows.service.ts` | nurse/physio data-request flags |
| S21 | Read-only link for the referring doctor (initials only, progress, discharge letter; 60 days, revocable) | `clinical/physio-wc.service.ts` | physio referral flag |
| S23 | Signed QR self check-in, on the day, 2 h before to 30 min after, once | `nurse/wc-ops-rows.service.ts` | vertical check-in flags |
| S25 | Route planning for the day's home visits (mock maps) | `nurse/nurse-wc-should.service.ts` | `nurse.route_planning` |

A general clinic gets 403 VERTICAL_SCOPE_REQUIRED on every shared row above; doctors in a physio-pack clinic are unaffected by S02/S15.

## Kiorly patient side (contracts 1.57.0, `/vertical/v1`)

HMAC-signed like the marketplace API (`nurse/vertical-v1.controller.ts`): providers, services, slots, forms due, plans, programmes, adherence, family view.
Only NURSE-edition and pack_physio organisations are providers; a general clinic answers 404 on every organisation route. Patients are addressed only by
the Kiorly pseudonym (`PatientExternalRef` system `kiorly-passport`).

## Staff app (wc-staff-app)

Mobile bootstrap `clinic.field` module, `org.packs` and four orgScope flags; `GET /clinical/physio/patients/:id/plans`; visit photos (consent, kind,
stored outside the database, replay by key); offline replay safety on vitals, record writes (`expectedRev`, `409 RECORD_CHANGED`) and signing.

## Tests

* Unit: `clinical/instruments/instruments.node.test.ts`, `feature-flags/wc-org-scope.node.test.ts`, web `features/physio/physio-i18n.node.test.ts`.
* Integration (private DB): `nurse/wc-nurse-must.integration.test.ts`, `nurse/wc-nurse-should.integration.test.ts`, `nurse/wc-visit-plan-pause.integration.test.ts`,
  `clinical/wc-physio.integration.test.ts`, `nurse/wc-vertical-v1.integration.test.ts`, `mobile/wc-staff-app-field.integration.test.ts`. Parallel cases: incident review start, amendment versions, outcome self-completion submit, exercise tick,
  group booking capacity, shift offer accept. Shared rows: `nurse/wc-vertical-writes.integration.test.ts`, `nurse/wc-shared-rows.integration.test.ts`,
  `nurse/wc-ops-rows.integration.test.ts` (parallel instalment payment and parallel stock use), `nurse/family-grant-verifier.node.test.ts` (N04 fail-closed).
* Browser: `web/e2e/wc2-world-class-rows.spec.ts` (chromium project; needs the demo and nurse seeds).
* Bugs found and fixed red-then-green: parallel exercise tick (Prisma upsert race, P2002), resumed visit plan lost the usual weekdays, the general-clinic pack rule,
  a replayed stock use not detected (the engine stores one movement per lot as `key:n`), so a retry would have used stock twice.

## Not built (follow-ups)

The general-clinic side of S03/S06/S08/S12/S19 (flags registered ON by FC-WC, capability not built here), the staff app's offline mode (Clinic replay safety done),
billing a group-class seat (T05), sending the discharge letter to the referrer by message (S21 gives a link; sending is the hub's job).
