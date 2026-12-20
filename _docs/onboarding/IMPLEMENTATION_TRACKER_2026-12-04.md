# Provider onboarding implementation tracker (2026-12-04)

## Done this wave

- [x] Ops + API kinds: RADIOLOGY, DENTAL (enrolment, leads, i18n en/ar)
- [x] Engines `providerOnboarding` 0.13.3 consumed by platform intake advice + Clinic ON-04
- [x] Platform intake stamps `readiness.providerPolicy`; ops partner view returns `providerPolicy`
- [x] Radiology `/v1/kiorly-connect*` Mode B intake (kind RADIOLOGY + handshake creds)
- [x] Dental `/v1/kiorly-connect*` Mode B intake (kind DENTAL, listing path)
- [x] Unit tests: policy advice (all ConnKinds), Clinic provider-policy, Rad/Dental step logic
- [x] Int test: RADIOLOGY + DENTAL enrolment → intake → policy forceManualReview
- [x] Pharmacy/Lab pin engines 0.13.3 + `providerPolicy` on connect GET
- [x] Radiology/Dental pin engines 0.13.3 + `providerPolicy` on connect GET
- [x] Ops UI: providerPolicy documents/credentials panel on partner detail
- [x] Clinic web: ON-04 checklist surfaces providerPolicy strip
- [x] RADIOLOGY checks: readiness counts for sync_dry_run; `KX_RADIOLOGY_HANDSHAKE=simulated` → fixture PASSED (`RADIOLOGY_PASSPORT_SIMULATED`)
- [x] Mode A/B/C fixture smoke (Clinic + platform unit)
- [x] Document intelligence: platform `POST …/document-intelligence` + Clinic `POST /onboarding/document-intelligence` (fixture; decisionRequired always)
- [x] Guided WhatsApp/email via MessagingHub (`guidedBodies` on notify; MOCK templates)
- [x] Mode D: `enterprisePolicyAdvice` merges multi-vertical docs/creds; `POST …/enterprise-policy`; ops never auto-approves
- [x] Ops UI: document-intelligence panel on partner detail
- [x] Clinic web: sample document-intelligence action on ON-04 policy strip
- [x] Government registry gate (EMS/EDA/MOH): `AWAITING_HUMAN_CONFIRMATION` by default; live only after `KX_GOV_REGISTRY_LIVE`
- [x] Ops licence-advice panel + governmentRegistries on partner view
- [x] Pharmacy/Lab Connect UI policy strip + gov-human note
- [x] Composition E2E smoke unit suite (Modes A–D + doc-intel + guided + rad simulated)

## Remaining (not closable in code alone)

- [ ] Live Passport client-credentials ping replacing WARN/SIMULATED radiology handshake (needs G-XP-01 live)
- [ ] Playwright cross-product Mode A/B/C against a joint private stack (needs platform+vertical stack up together)
- [ ] Commit/push platform worktree `feat/onboarding-e2e-wire` + Clinic + Pharmacy/Lab/Rad/Dental (await founder)
- [ ] Founder confirmation to enable live EMS/EDA/MOH (`KX_GOV_REGISTRY_LIVE`)

## Blocked / human-gated

- Real EMS/EDA/MOH production verification (government APIs) — **awaiting human confirmation**
- Data residency production gate (existing Cursor rule)

## Evidence labels

| Item | Label |
|---|---|
| Engines provider-onboarding | BUILT + unit FIXTURE_TESTED |
| Ops RADIOLOGY/DENTAL kinds | BUILT |
| Platform policy on intake | BUILT |
| Clinic ON-04 providerPolicy | BUILT + LOCAL smoke |
| Ops policy panel | BUILT |
| Clinic web policy strip | BUILT |
| Pharmacy/Lab/Rad/Dental connect policy | BUILT + unit FIXTURE_TESTED |
| Rad/Dental connect | BUILT (logic FIXTURE_TESTED; live Kiorly intake UNVERIFIED until joint deploy) |
| Mode A/B/C fixture smoke | FIXTURE_TESTED |
| Document intelligence (platform+Clinic) | BUILT + unit FIXTURE_TESTED |
| Guided MessagingHub onboarding | BUILT + unit FIXTURE_TESTED |
| Mode D enterprise policy | BUILT + unit FIXTURE_TESTED |
| Radiology Passport simulated handshake | BUILT + unit FIXTURE_TESTED (live G-XP-01 UNVERIFIED) |
| Government registry human gate | BUILT + unit FIXTURE_TESTED (live BLOCKED until founder confirm) |
| Pharmacy/Lab Connect policy UI | BUILT |
| Onboarding composition E2E smoke | FIXTURE_TESTED |
