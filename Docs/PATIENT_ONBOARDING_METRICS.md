# Patient onboarding metrics (phase 1B)

Endpoint `GET /patients/onboarding/analytics?from=YYYY-MM-DD&to=YYYY-MM-DD&clinicId=` (flag `patients.onboarding_analytics`, admin roles: group admin, clinic admin, branch manager, tenant owner). Tenant scoped; branch managers only see their branches. Days are UTC; `to` is inclusive; at most 366 days; default last 30 days. The answer holds aggregates only: no patient, phone, identifier or patient id is ever returned or stored in the event table. Code: `apps/api/src/patient-identity/onboarding-analytics.ts` (pure) and `onboarding-analytics.service.ts`.

Every number is a measured count. Nothing here is an estimate and no improvement is ever reported. A rate with a denominator of 0 is `null` (the page shows a dash), never 0. Rates are rounded to 4 decimals.

## Events (table `OnboardingEvent`)

One row per step: `channel` (MANUAL, ID_SCAN, VOICE, QR, WHATSAPP, KIOSK, PASSPORT, IMPORT, MARKETPLACE), `stage` (STARTED, COMPLETED, ABANDONED, FAILED), `durationMs`, `matchOutcome`, `corrected`, `duplicateConfirmed`, `created` (a NEW chart came out of it), `origin` (KIOREX, STANDALONE), opaque `refId`, `count` (an import writes one row per batch outcome).

| Channel | STARTED | COMPLETED | ABANDONED | FAILED |
|---|---|---|---|---|
| MANUAL / ID_SCAN / VOICE (register wizard, `POST /patients/onboarding/events`) | first entry in the form (ID_SCAN or VOICE when a draft was applied first) | saved (`created` true) or "use this patient" (`created` false, `duplicateConfirmed` true) | form closed after STARTED with nothing saved | reported by the wizard |
| QR | a page load of a valid QR link (reloads count) | the patient submitted the form (`created` false until reception acts; accept `create` sets it true, `link` keeps false, reject keeps false) | not recorded (a QR page open cannot be tied to a later close) | none |
| WHATSAPP (a link sent by WhatsApp, SMS or email) | first open of the invite (once per invite) | the patient submitted (same `created` rules as QR) | invite expired after being opened | none |
| IMPORT | none | `count` charts created; `count` rows skipped as already existing (`created` false) | none | `count` invalid or unwritten rows |
| MARKETPLACE | none | a Kiorly booking created a chart (`created` true) or reused one (`created` false, `duplicateConfirmed` true), `origin` KIOREX | none | none |
| KIOSK, PASSPORT | recorded by the kiosk and passport streams | | | |

## Definitions

| Metric (response field) | Definition |
|---|---|
| Total registrations (`registrations`, `totals.createdPatients`) | Sum of `count` of COMPLETED events with `created` = true. Reused charts and skipped rows are not registrations. |
| By channel (`byChannel[]`) | Per channel: `started`, `completed`, `created`, `abandoned`, `failed` = sums of `count` per stage; `completionRate` = min(completed, started) / started. |
| By branch (`byBranch[]`) | Per `clinicId` (events without a branch are grouped under null): `created` = registrations, `completed` = all COMPLETED. |
| Completion rate (`completionRate`) | min(COMPLETED, STARTED) / STARTED over all events in the range. Channels with no STARTED (import, marketplace) add completions but no starts, so this rate is capped at 1 and best read per channel. |
| Abandonment rate (`abandonmentRate`) | min(ABANDONED, STARTED) / STARTED. QR abandonment is not recorded, see above. |
| Duration (`duration`) | Over COMPLETED events with a `durationMs`: `avgMs` (rounded mean), `p50Ms`, `p95Ms` (nearest rank). Wizard: first entry to save. Invite: first open to submit. QR: the client reported fill time (tamperable, aggregate use only). Capped at 24 h per event. At most 100,000 events read. |
| Duplicate detection rate (`duplicateDetection.rate`) | flagged / evaluated over COMPLETED events with a match outcome. evaluated = outcomes VERIFIED_EXISTING, POSSIBLE_MATCH, CONFLICT, NO_MATCH (INSUFFICIENT_INFO is left out); flagged = the first three. Imports carry no outcome and are not in it (review rows resolved by staff do). |
| Confirmed duplicate rate (`duplicateDetection.confirmedRate`) | confirmed / flagged, where confirmed = flagged events with `duplicateConfirmed` true (staff linked the existing chart instead of creating one). Derivable only where staff decide: wizard, QR and invite accept, import review, Kiorly intake. |
| Human correction rate (`correction.rate`) | corrected / evaluated over COMPLETED events with a non-null `corrected`: scan or voice drafts the staff edited after filling (wizard), and QR or invite submissions where reception changed phone, national id, date of birth, sex or name before creating. Manual typing has no correction value. |
| QR completion rate (`qr.completionRate`) | channel QR: min(COMPLETED, STARTED) / STARTED. |
| WhatsApp conversion (`whatsapp.conversionRate`) | From table `RegistrationInvite` created in the range: COMPLETED invites / invites created. Also `sent`, `delivered`, `opened` (rows with the timestamp set), `expired`, `failed` (current status). An invite is counted in the day it was created, even if it completes later. |
| Kiorly-originated vs standalone (`origin`) | Registrations (COMPLETED, created) by `origin`: `kiorex`, `standalone`, `unknown` (no origin recorded). |
| Import success / failure (`import`) | `created`, `skippedDuplicates` (COMPLETED with created false), `failed`; `successRate` = (created + skippedDuplicates) / (created + skippedDuplicates + failed). Failed rows are rows that did not validate or were not written. |

## Known limits

- QR STARTED counts page loads, not people: reloads make completion look lower, never higher.
- Events recorded while the flag is OFF are kept; the endpoint answers 403 until it is ON.
- Channels KIOSK and PASSPORT appear only when their streams write events.
- `matchOutcome` for Kiorly intake is the intake rule's verdict (reused chart = POSSIBLE_MATCH with confirmation), not the full matcher.
