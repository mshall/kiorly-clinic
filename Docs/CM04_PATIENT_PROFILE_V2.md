# CM04: patient demographics (address, emergency contact, preferences, insurance cards)

Status: BUILT, FIXTURE_TESTED. Flag `clinic.patient_profile_v2` is launch-locked OFF; the live pilot sees no change until Kiorly records the gate for an organisation.

## What it adds
- **Address** (street and building, district, city, governorate, postal code, landmark) and **emergency contact** (name, phone, relation). Both are
  optional and stored encrypted (AES-256-GCM, the home-visit address key, the tenant and the purpose bound in). Audit rows hold field names only.
- **Preferred language** (Arabic or English) and **preferred channel** (WhatsApp, SMS, email, phone call). Appointment reminders honour them while the
  flag is ON:
  - Arabic gives the Arabic body, Arabic names and an Arabic date, and the reminder carries the language. The worker then uses the market's
    `<key>:ar` WhatsApp template when the market defines one; otherwise it uses the base template.
  - SMS sends the SMS reminder instead of WhatsApp, with SMS consent, once per appointment.
  - Email and phone call keep today's reminder (no email reminder template exists; a call is made by staff).
  - Other messages (confirmations, receipts) are unchanged.
- **Insurance cards**: insurance company (this organisation's payer list), member number, optional plan reference (for the CM06 plan registry), valid
  from and until. The first card is primary and only one active card is primary. Ending a card keeps it as history; nothing is deleted. Status on today's
  date: Active, Not yet valid, Expired, Ended.

## Where
- API: `GET/PUT /patients/:id/profile-details`, `POST /patients/:id/profile-details/memberships`, `PATCH .../memberships/:mid`,
  `POST .../memberships/:mid/end`. Reading follows today's patient read rule (branch scope); editing follows today's patient edit rule.
- Web: a "More details" card on the patient overview, shown only when the flag is ON.
- Patient merge: cards move to the surviving record (as secondary when it already has a primary); the details move only when the survivor has none.

## Safety
- Additive migration `20270408090000_cm04_patient_profile`: two new tables, no change to `Patient`, no backfill.
- Every field is optional; nothing becomes mandatory at registration.
- The test proves the patient row itself is untouched and that no plain text (address, contact name or phone) is stored in the new row.

## Tests
- `apps/api/src/patients/patient-profile.node.test.ts` (rules, encryption purpose binding, home-visit cipher format unchanged).
- `apps/api/src/patients/patient-profile.integration.test.ts` (flag OFF, encryption at rest, memberships, merge).
- `apps/web/e2e/wc2-world-class-rows.spec.ts`: the card is absent while the flag is OFF.
