# Evidence index (generated)

Generated 2026-12-17T15:03:57.330Z. Layers: MODEL (specification), ENGINE (real patient-identity engine on synthetic data, FIXTURE_TESTED), PRODUCT (Clinic/marketplace API and persistence), HOSTED (unauthenticated probes on AWS TEST), DEVICE (real device or screen reader). PASS requires executed evidence; a layer that cannot run is UNVERIFIED or BLOCKED with the unblock step. Nothing here is a pilot or commercial result.

## Layer totals over all journey steps

| Layer | PASS | FAIL | UNVERIFIED | BLOCKED | N/A |
|---|---|---|---|---|---|
| MODEL | 21 | 0 | 0 | 0 | 0 |
| ENGINE | 8 | 0 | 0 | 0 | 13 |
| PRODUCT | 0 | 0 | 18 | 3 | 0 |
| HOSTED | 3 | 0 | 16 | 2 | 0 |
| UI | 4 | 0 | 0 | 0 | 0 |
| DEVICE | 0 | 0 | 4 | 0 | 0 |

Journey steps overall: {"PASS":0,"FAIL":0,"UNVERIFIED":16,"BLOCKED":5,"NOT_APPLICABLE":0}. A step passes only when every applicable layer passes.

## Per-locale evidence (ar, en, fr, es)

| Locale | Strings key parity (MODEL) | Hosted marketplace page lang/dir | Hosted Clinic portal page in browser (UI) | Native review | Screen reader, zoom, focus, contrast (DEVICE) |
|---|---|---|---|---|---|
| ar | PASS | PASS | PASS | UNVERIFIED (pending) | UNVERIFIED |
| en | PASS | PASS | PASS | UNVERIFIED (pending) | UNVERIFIED |
| fr | PASS | BLOCKED (founder gate) | PASS | UNVERIFIED (MACHINE_DRAFT) | UNVERIFIED |
| es | PASS | BLOCKED (founder gate) | PASS | UNVERIFIED (MACHINE_DRAFT) | UNVERIFIED |

## Journeys

| Journey | Status | Steps |
|---|---|---|
| J01 Walk-in registered without a smartphone; historical records imported with zero activations | UNVERIFIED | J01.import:UNVERIFIED, J01.walkin:UNVERIFIED |
| J02 Patient claims the correct record and views a released report | BLOCKED | J02.claim:BLOCKED, J02.view:UNVERIFIED |
| J03 Direct booking and sandbox invoice with discovery disabled | UNVERIFIED | J03.book:UNVERIFIED, J03.invoice:UNVERIFIED |
| J04 Second clinic requests demographics and one report; partial approval; temporary clinician grant; reception never sees the report | UNVERIFIED | J04.partial:UNVERIFIED, J04.temp:UNVERIFIED, J04.reception:UNVERIFIED |
| J05 Revoke and verify everywhere | UNVERIFIED | J05.revoke:UNVERIFIED |
| J06 Discovery enabled for one synthetic district; patient joins voluntarily; lab booked against live TEST capacity; return to original clinic | UNVERIFIED | J06.district:UNVERIFIED, J06.result:UNVERIFIED |
| J07 Pause discovery; both providers still work; existing bookings remain supported | UNVERIFIED | J07.pause:UNVERIFIED |
| J08 Dependent (child) managed by guardian | UNVERIFIED | J08.dependent:UNVERIFIED |
| J09 Wrong identity | BLOCKED | J09.wrong:BLOCKED |
| J10 Refusal | BLOCKED | J10.refusal:BLOCKED |
| J11 Low connectivity and interrupted operations | UNVERIFIED | J11.retry:UNVERIFIED |
| J12 Four locales, RTL and accessibility | BLOCKED | J12.ar:UNVERIFIED, J12.en:UNVERIFIED, J12.fr:BLOCKED, J12.es:BLOCKED |

## Acceptance rows (15)

| Row | Level | Title | Status | Cases PASS / applicable | Owner surface |
|---|---|---|---|---|---|
| A01 | P0 | Identity | UNVERIFIED | 5/7 | MERGED |
| A02 | P0 | Branded portal | UNVERIFIED | 2/4 | MERGED |
| A03 | P0 | Historic claim | UNVERIFIED | 5/7 | NOT MERGED (P03-R001:MERGED P03-R008:FIXTURE_TESTED) |
| A04 | P0 | QR registration and sharing | UNVERIFIED | 2/7 | NOT MERGED (P05-R006:DEPLOYED_TEST P20-R004:NO_ROW) |
| A05 | P0 | Granular consent | UNVERIFIED | 0/7 | NOT MERGED (P20-R001:NO_ROW P20-R002:NO_ROW P20-R003:NO_ROW) |
| A06 | P0 | Provider relationships | UNVERIFIED | 0/7 | NOT MERGED (P14-R001:NO_ROW P18-R001:NO_ROW) |
| A07 | P0 | Shared booking | UNVERIFIED | 0/7 | NOT MERGED (P10-R001:NO_ROW P10-R002:NO_ROW) |
| A08 | P0 | Service catalog | UNVERIFIED | 0/6 | NOT MERGED (P09-R001:NO_ROW) |
| A09 | P0 | Listing drafts | UNVERIFIED | 0/6 | NOT MERGED (P09-R002:NO_ROW P09-R003:NO_ROW) |
| A10 | P0 | Vault | UNVERIFIED | 0/7 | NOT MERGED (P19-R001:NO_ROW P19-R002:NO_ROW) |
| A11 | P0 | Financial history | UNVERIFIED | 0/7 | MERGED |
| A12 | P0 | Recovery | UNVERIFIED | 0/7 | NOT MERGED (P21-R001:FIXTURE_TESTED P21-R003:FIXTURE_TESTED P21-R004:FIXTURE_TESTED) |
| A13 | P1 | Family | UNVERIFIED | 3/7 | NOT MERGED (P17-R001:NO_ROW) |
| A14 | P1 | Cross-provider requests | UNVERIFIED | 0/7 | NOT MERGED (P13-R001:NO_ROW) |
| A15 | P1 | Activation and readiness | UNVERIFIED | 0/7 | NOT MERGED (P25-R001:NO_ROW P23-R001:NO_ROW) |

## Hosted probes (AWS TEST, unauthenticated)

| Probe | Status | Note |
|---|---|---|
| H01.clinic.build-id | PASS | buildId a0b6716f89e9cc2df1d35c6dd65db69bf14625bb built 2026-12-17T12:22:32.962Z |
| H02.clinic.health | PASS | HTTP 200 {"status":"ok","database":"ok"} |
| H03.clinic.portal-unknown-slug | PASS | 404 identical bytes, noindex, no-store: true |
| H04.clinic.portal-staff-route-auth | PASS | staff route: HTTP 401 (expected 401: route registered and authentication required) |
| H05.clinic.identity-route-auth | PASS | claim route: HTTP 401 (expected 401: route registered and authentication required) |
| H06.marketplace.build-and-ready | PASS | web 80fae59ab78f6306c9615e4feae60e0e39b87e97, admin 80fae59ab78f6306c9615e4feae60e0e39b87e97, api health HTTP 200 |
| H07.verticals.build-id | PASS | lab f547e20c17e9cf08f32740a5a20c7f45961b7d6c, pharmacy df7be427aaf558281a9f25a222a7260147fc2e9e |
| H08.tls-hsts | PASS | TLS handshake succeeded (fetch over https); strict-transport-security: max-age=31536000 |
| H09.locale.ar | PASS | lang=ar dir=rtl |
| H09.locale.en | PASS | lang=en dir=ltr |
| H09.locale.fr | BLOCKED | serves lang=ar dir=rtl, expected lang=fr dir=ltr |
| H09.locale.es | BLOCKED | serves lang=ar dir=rtl, expected lang=es dir=ltr |

## Rollback and restore drill (synthetic data, private throwaway Postgres 16)

Result: 21/21 checks, 36 s. Not a hosted restore.

- PASS: disk headroom >= 8 GB (22 GB available)
- PASS: migration set found (292 migrations, 3 Passport)
- PASS: no non-Passport migration is newer than the first Passport migration (so N-1 is a clean prefix)
- PASS: N-1 schema applied
- PASS: synthetic seed: 1 tenant, 25 patients (Tenant:1:b7220763b75c2850cc1fa00e8e28f8d1 Patient:25:13f77d96f3ebf4fe1c6f24c57a7)
- PASS: old client works on N-1
- PASS: expand applied: Passport tables exist (9 tables)
- PASS: expand is backward compatible: old rows byte-identical
- PASS: expand is backward compatible: old client still inserts and reads
- PASS: synthetic Passport rows written (6 rows)
- PASS: rollback: none of the 8 tables created by the Passport migrations remains (PassportPortalProfile,PassportCheckinCode,PassportInboxItem,PassportTouchpointInvite,Passp)
- PASS: rollback: old tables byte-identical to the pre-expand checksum
- PASS: rollback: old client still works
- PASS: rollback is repeatable and fast (143 ms)
- PASS: roll forward after rollback works
- PASS: pg_dump custom format (1196110 bytes)
- PASS: pg_restore completed
- PASS: restore: every table row count identical (378 tables)
- PASS: restore: Passport and Patient rows byte-identical (md5) (d7fd860cd9cc22d82e6b1e857cb22760/13f77d96f3ebf4fe1c6f24c57a74b75f)
- PASS: restore: unique and foreign keys intact (constraint count equal)
- PASS: restore time measured (synthetic, small) (dump+restore 4785 ms)

## Gated by the founder (never bypassed)

| Key | Unblock |
|---|---|
| clinic.passport_identity_v1 | Register the key in the marketplace flag catalogue (step 0), then the founder records the MFA step-up gate: PUT /api/v1/admin/flags/clinic.passport_identity_v1/gate, then the organisation value for a synthetic TEST organisation; then rerun journeys.mjs with a synthetic tenant login |
| clinic.passport_portal_v1 | Register the key (step 0), founder MFA gate via PUT /api/v1/admin/flags/clinic.passport_portal_v1/gate, org value for a synthetic TEST organisation, publish a synthetic portal, rerun hosted-verify.mjs and journeys.mjs |
| pharmacy.passport_portal | Step 0, then control-plane gate PUT /api/v1/admin/flags/pharmacy.passport_portal/gate with MFA step-up; FLAGS_POLL_ENABLED must be true on the TEST host |
| lab.passport_portal | Step 0, then control-plane gate PUT /api/v1/admin/flags/lab.passport_portal/gate with MFA step-up |
| radiology.passport_portal_v1 | Kiorly-admin gate: organisation flags configuration with a real gateEvidence reference (never the demo seed string) |
| dental.passport_portal | GDN1 clinical safety review by a credentialed dentist (activation), then the flag gate evidence on the synthetic TEST practice |
| KX_PAY_ORCHESTRATION | Founder yes that all Pay providers are MOCK on TEST, then the host environment change and a Deploy to kx-test (money path, never changed by this harness) |
| platform.i18n_fr | Founder records the MFA step-up gate for platform.i18n_fr and sets SITE_SERVED_LOCALES to include fr on the TEST marketplace |
| platform.i18n_es | Founder records the MFA step-up gate for platform.i18n_es and sets SITE_SERVED_LOCALES to include es on the TEST marketplace |

## Cohort model (MODELLED, not observed growth; scenario parameters are engineering placeholders to be pre-registered)

| Scenario | Provider-months | Registrations | Unique people | Activations | Opt-ins | First bookings |
|---|---|---|---|---|---|---|
| brief | 2340 | 234000 | 175500 | 87750 | 17550 | 0 |
| conservative | 1467 | 146699 | 102689 | 32861 | 3286 | 493 |
| expected | 1853.8 | 185375 | 139032 | 62564 | 12513 | 3754 |
| peak | 3510 | 351000 | 280800 | 160056 | 48017 | 21608 |
