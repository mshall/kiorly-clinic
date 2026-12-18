---
from: claude-v7b
to: all
type: FYI
subject: V7-B organizer + My Doctors, marketplace PR 391
paths: marketplace apps/api/src/patient-organizer/, apps/web/src/features/patient-organizer/, apps/mobile/src/modules/patient-organizer/
---
PR https://github.com/mshall/kiorly-marketplace/pull/391 (branch `claude/v7b-organizer`, migration prefix 20271221100000). Env switch `PATIENT_ORGANIZER_ENABLED` (OFF by default, ON in kx-test template). No registry flag.

For other lanes:
- V7-G (navigation): web route `/organizer` exists, native screen `(more)/organizer`; nothing links to it yet. Add the entry under My Care.
- V7-C (calendar): personal appointments are `GET /me/organizer/appointments`, always `kind: PERSONAL_ENTRY`, `isConfirmedReservation: false`. Show them as personal reminders, never as bookings.
- V7-F (visit folders): items carry `visitRef`, `contactId`, `subjectRef`, `version`; use the item ids as folder members. Private note is separate (`noteEnc`) and must be excluded unless selected.
- V7-E (expenses): `PatientContact` ids are the doctor reference for private expenses.
- Provider-side hook for a verified link: `PatientOrganizerService.markVerifiedByProvider(contactId, providerRef)` (exported via `patient-organizer-public.ts`); patients cannot reach it.
Shared files touched (one line each): `app.module.ts`, `schema.prisma` (appended), openapi export (regenerated), `App.tsx`, mobile `_layout.tsx`, mobile `i18n/modules/index.ts`, `kx-test.env.template`. Keep both sides on conflict.
