# Feature flags (platform · market · organization)

Product capabilities such as **AI assistant**, **ETA fiscal receipts**, **WhatsApp reminders**, and **payment channels** (InstaPay, Fawry, card) are gated by **layered feature flags**. No code deploy is required to turn a capability on or off at the right scope.

> **Kiorly v2 (FF01–FF06).** Kiorly super admin is the authority for flags (ADR-023). Kiorly Clinic evaluates a signed,
> persisted snapshot locally. Spec: `_docs/KX-05` §07–08, `_docs/KX-08` §08–09. Registry:
> `apps/api/src/feature-flags/feature-flag-keys.ts`.

**Canonical keys** — every Kiorly Clinic capability that can be switched off (all default ON; AR/EN copy, class and
dependencies live in code). Scopes: G global · M market · O organization.

| Key | Class | Scopes | Depends on / gate | Enforced in |
|-----|-------|--------|-------------------|-------------|
| `clinic.kiorly_listing` | Module | G M O | kiorly.marketplace | profile controller + listing recompute (PAUSED); **re-derived immediately on every snapshot version change or org switch** (OFF pauses, ON restores) |
| `clinic.commission_settlement` | Commercial | G M | clinic.kiorly_listing | commission charge capture (new charges stop) |
| `clinic.kiorly_pay_deposits` | Commercial | G M O | — | deposit-link / deposit-policy controller |
| `whatsapp_reminders` | Integration | G M O | — | reminder schedulers (existing) |
| `clinic.whatsapp_inbound` | Integration | G M O | whatsapp_reminders | inbound reply handler (routes to inbox) |
| `instapay` | Integration | G M O | — | transfer channels at cashier |
| `fawry` | Integration | G M O | — | transfer channels at cashier |
| `card_payments` | Integration | G M O | — | `POST /billing/payments` card allocation |
| `ai_assistant` | AI | G M O | — | assistant chat |
| `clinic.ai_scribe` | AI | G M O | — | scribe start / audio / stop |
| `clinic.whatsapp_ai_receptionist` | Launch-locked | G M O | clinic.whatsapp_inbound · gate: Meta approval + consent copy | receptionist service |
| `clinic.comms_via_hub` | Launch-locked | G M O | kiorly.comms_ingress · gate: ADR-101 shadow parity report, hub provider go-live, founder approval | comms-hub service (per-org mode SHADOW default, PRIMARY); OFF also when KIORLY_COMMS_URL/SECRET are unset |
| `clinic.kiorly_pay_gateway` | Launch-locked | G M O | none · gate: Kiorly Pay WS5 cut-over (product key and callback secret, callback registered in the Pay control plane, sandbox evidence, founder approval) | kiorly-payment service: new SaaS hosted-checkout payments (Paymob, Fawry) become Kiorly Pay intents; confirmed only by signed callbacks; existing kiorly_pay payments are always confirmed and refunded there |
| `clinic.no_show_risk` | AI | G M O | — | no-show-risk refresh |
| `clinic.waitlist_autofill` | Module | G M O | whatsapp_reminders | waitlist autofill offers |
| `clinic.record_share_patient_app` | Module | G M O | kiorly.record_vault | clinic consent writes (403) and Kiorly `POST /marketplace/v1/patients/:id/consents` **grants** (revocations always pass: consent withdrawal is a safety control, ADR-025) |
| `clinic.eprescription_handoff` | Module | G M O | pharmacy.module | `POST /encounters/:id/prescription/handoff` emits `PrescriptionIssued` (patient PRESCRIPTIONS consent token required, once per encounter) |
| `clinic.lab_order_handoff` | Module | G M O | lab.module | `POST /clinical/orders/:id/handoff` emits `LabOrderPlaced` (patient LAB_RESULTS consent token required, once per order) |
| `clinic.health_twin_marks` | Launch-locked | G M O | none · gate: founder enables after clinical review | `health-twin` controller: coded and clinician-confirmed body locations (`GET /patients/:id/health-twin/marks`, confirm and withdraw). Off: reference anatomy and the record list only; saved confirmations are kept |
| `clinic.radiology_referral_handoff` | Module | G M O | none | `POST /clinical/radiology-referrals/:id/issue` and `/amend` emit `RadiologyReferralIssued` / `RadiologyReferralSuperseded` (patient RADIOLOGY_REFERRALS consent token required) |
| `clinic.payers_tpa` | Module | G M O | — | claims: new payers / batches |
| `clinic.specialty_templates.<code>` | Launch-locked | G M | gate: specialty board sign-off (NH010); physio (`clinic.specialty_templates.physio`): GPR2, human, never recorded by code | form-template list: hidden **only when a Kiorly snapshot exists AND marks the specialty gate-unsatisfied** (or OFF); no snapshot or a snapshot without the key ⇒ dev defaults show them |
| `clinic.referral_rewards` | Commercial | G M | — | referral attribution at signup, **new code minting** (`GET /growth/referral`) and **new reward grants** (referral stays PENDING while OFF; credits already earned are honoured) |
| `clinic.field_rep_onboarding` | Commercial | G M | — | rep code at public signup |
| `clinic.business_growth_v1` | Commercial | G M | — · pending contracts catalogue | Kiorly for Business commercial ecosystem (`/business-growth/*`): provider acquisition CRM, territories, Switch assessments, partner/ambassador/referral programs, commission milestones, customer-success health. CRM never grants patient PHI. Public Switch landing + ROI stay readable when OFF; gated writes answer 403 `FEATURE_DISABLED`. |
| `clinic.migration_hub_v1` | Commercial | G M O | — · catalogue 2.0.1 agrees (Commercial, no launch lock) | **TEMPORARY_FACADE** (ADR-211): Clinic Nest `/migration-hub/*` soft-links ImportJob / OpsMigrationJob / BgSwitchProject. Durable owner is `mshall/kiorly-migration-hub`; canonical flag `migration.hub.enabled`. Alias only until cutover. No patient DB uploads. Gated writes answer 403 `FEATURE_DISABLED` when OFF. **Decision (founder, 21 Dec 2026): ENABLED by default, also on the live Clinic; the flow is explained later.** |
| `clinic.terminal_dispatch_guard_v1` | Commercial | G M O | — · pending contracts catalogue | V5 POS-02b: `POST /ops-depth/pos/terminal-dispatch/authorize` authorises a terminal payment dispatch only with an open shift of the same clinic held by the same cashier, a money-desk role, matching identity, clinic access and a usable device; explicit refusal codes, zero provider calls, every decision audited. Device state is the gateway's claim (no device registry yet). OFF: 403 `FEATURE_DISABLED`. |
| `clinic.overpayment_policy_v1` | Commercial | G M O | — · pending contracts catalogue | V5 FIN-05: per-clinic overpayment policy (`REJECT` default, `CREDIT_ON_ACCOUNT`, `REFUND_PENDING`) applied at `POST /billing/split-payments`; receipts, patient balances and the daily close show applied vs excess per currency. OFF: every clinic rejects a payment above the balance; policy changes answer 403 `FEATURE_DISABLED`. |
| `clinic.period_adjustments_v1` | Commercial | G M O | — · pending contracts catalogue | V5 accounting periods: `POST /ops-depth/adjustments` posts a dated adjustment to the open day that references an entry of a closed day (original day, close version and fingerprint recorded); closed days are never changed; `daily-close/reopen` answers 409 `PERIOD_CLOSED_USE_ADJUSTMENT`. OFF: endpoints answer 403 `FEATURE_DISABLED` and daily close behaves as before. |
| `clinic.direct_site_api_v1` | Launch-locked | G M O | — · gate: W104-DSITE (contracts 2.30.0) | Direct provider-site booking API (`/direct/v1`: slots, hold, confirm, read, cancel, reschedule). Slots are computed on a direct slot channel (visit-type notice and horizon apply; no Marketplace bookable flag, no Marketplace daily cap, no listing). A clinic the organisation switched off (INACTIVE or disabled) answers 503 `CLINIC_PAUSED` (retryable) to slots, hold, confirm and reschedule; read and cancel stay open. A provider website signs requests with its own `DIRECT_SITE` credential (per-client secret and clinic/organisation allowlist, never a Marketplace credential); bookings are always the commission-free `CLINIC_LINK` source; hold and confirm need an `Idempotency-Key`. New authentication scope, classified security-sensitive access: created OFF, never swept on, enabled per environment and organisation after the security gate. OFF = every `/direct/v1` route answers 403 `FEATURE_DISABLED`; `/marketplace/v1` is unchanged. |
| `clinic.free_forever_v1` | Launch-locked | G M O | — · pending contracts catalogue | Free Forever plan (`/free-forever/*`, `Docs/FREE_FOREVER_PLAN.md`): overlay on the entitlement map for enrolled organisations (limits as data), patient and monthly-appointment caps (402 `FREE_FOREVER_LIMIT_REACHED`), upgrade INTENT only (no payment), downgrade never deletes. OFF = entitlements, patient and appointment creation unchanged; routes answer 403 `FEATURE_DISABLED`. |
| `platform.i18n_fr` | Launch-locked | G M O | — · gate: Founder approval (admin, MFA step-up) of the French and Spanish rollout (KIORLY_I18N_FR_ES); the gate is recorded in the Kiorly control plane, never by a migration · pending contracts catalogue | French interface language for Clinic, Nurse and Physio (KIORLY_I18N_FR_ES, W2-CL-WEB). OFF (default) = the language menu shows Arabic and English only and a stored French preference falls back to English. ON shows the MACHINE_DRAFT catalogue; clinical, consent, billing and legal copy stays in approved English until native approval. The API accepts `fr`/`es` locale values regardless (additive). |
| `platform.i18n_es` | Launch-locked | G M O | — · gate: Founder approval (admin, MFA step-up) of the French and Spanish rollout (KIORLY_I18N_FR_ES); the gate is recorded in the Kiorly control plane, never by a migration · pending contracts catalogue | Spanish interface language for Clinic, Nurse and Physio (KIORLY_I18N_FR_ES, W2-CL-WEB). OFF (default) = the language menu shows Arabic and English only and a stored Spanish preference falls back to English. ON shows the MACHINE_DRAFT catalogue; clinical, consent, billing and legal copy stays in approved English until native approval. The API accepts `fr`/`es` locale values regardless (additive). |
| `kuxf.deep_links` | Module | G M O | — · pending contracts catalogue (product `all`, contracts 2.7.0) | KUXF kill switch (default ON, no launch lock, no gate): carried in the staff bootstrap `flags` map (`mobile/mobile.service.ts`); the staff app treats an absent key as ON and only an explicit `false` makes `open` links go Home (the sign-in redirect keeps its own handling) |
| `kuxf.barcode` | Module | G M O | — · pending contracts catalogue (product `all`, contracts 2.9.0) | KUXF kill switch (default ON, no launch lock, no gate): carried in the staff bootstrap `flags` map (`mobile/mobile.service.ts`); OFF hides the camera scanner and keeps manual entry, QR images and routing |
| `kuxf.offline` | Module | G M O | — · pending contracts catalogue (product `all`, contracts 2.13.0) | KUXF kill switch (default ON, no launch lock, no gate): carried in the staff bootstrap `flags` map (`mobile/mobile.service.ts`); OFF refuses new offline writes and read-cache copies only, stored operations still replay and nothing is discarded |
| `kuxf.wallet` | Module | G M O | — · pending contracts catalogue (product `all`, contracts 2.17.0) | KUXF kill switch (default ON, no launch lock, no gate): carried in the staff bootstrap `flags` map (`mobile/mobile.service.ts`); OFF hides Add to wallet entry and keeps the in-app code |
| `kuxf.nfc` | Module | G M O | — · pending contracts catalogue (product `all`, contracts 2.17.0) | KUXF kill switch (default ON, no launch lock, no gate): carried in the staff bootstrap `flags` map (`mobile/mobile.service.ts`); OFF hides NFC read entry and keeps manual entry |
| `growth.provider_links` | Module | G M O | — | growth engine (contracts 1.10.0): creating provider referral links, QR codes and posters (enforced by `@RequiresFeature` on `POST /growth/links` and the QR/poster endpoints; OFF keeps existing links resolving and counting, and bookings through them never carry a Kiorly fee) |
| `growth.provider_marketing_v2` | Module | G M O | — | provider marketing portal v2 (GRW-P2-C, contracts 1.12.0): social share cards, shareable slot cards, share counting, recommendation dismiss and snooze, verification update requests (`@RequiresFeature` on the new POST actions: `growth/provider-marketing/provider-marketing.controller.ts`, `mobile/growth-marketing-mobile.controller.ts`). OFF answers 403 `FEATURE_DISABLED` on those actions only; the template list, shareable-slot list, statements (JSON, CSV, PDF), verification list, links, QR and every existing record keep working |
| `clinic.provider_credit_v2` | Module | G M O | — | provider credit v2 (growth Phase 2, contracts 1.12.0, Rev 2.6): fee draw-down, dispute-win credit, grants, credit statements, promotion holds. Enforced in `credits/credits.controller.ts` (`@RequiresFeature` on the wallet and statement views) and in `credit-fee-drawdown.service.ts`, `credit-grants.service.ts`, `credit-promotion-hold.service.ts`; OFF falls back to today's single ADJUSTMENT consume and the generic late-reversal credit, and never hides the wallet or its history |
| `clinic.sponsored_promotions` | Module | G M O | `clinic.provider_credit_v2` | provider-sponsored promotions, the Clinic mirror of `growth.sponsored_promotions` (growth Phase 2, contracts 1.13.0). Registered only, default OFF, enforcement pending: the promotion editor, reserve and review routes are still gated by `clinic.provider_credit_v2` so nothing changes for a live organisation; when switched, OFF hides and refuses those routes and discounts already reserved settle normally |
| `clinic.pay_collections` | Launch-locked | G M O | — | Kiorly Pay collections screens (matching queue, links and status, refund requests, rollup) and the staff routes `billing/pay/*`. Enforced in `billing/pay/pay-collections.controller.ts`. Launch-locked so it is OFF in every environment until the gate is recorded in the Kiorly control plane (not in the contracts catalogue yet: listed in `PENDING_CONTRACT_FLAG_KEYS`, request it in the next contracts release). Public payment links already issued keep working when OFF. Mock providers only. |
| `patients.identity_match` | Module | G M O | — | patient identity programme: `POST /patients/identity/match` (explainable matcher, masked identifiers, top 5) and the "possible existing patients" panel. Enforced in `patient-identity/identity.controller.ts`. Not in the contracts catalogue yet (`PENDING_CONTRACT_FLAG_KEYS`). Manual registration, search and the phone duplicate checks never depend on it |
| `patients.self_registration` | Module | G M O | — | QR/link self-registration and the reception inbox (`/registration/*`, `/public/registration/:token`). NEW actions answer 403 `FEATURE_DISABLED` when OFF (create/show link, match, accept, the public form); listing, revoking and rejecting always work. Enforced in `patient-identity/registration.controller.ts` and the public controller/services. Pending in the contracts catalogue |
| `patients.voice_draft` | Module | G M O | — | `POST /patients/onboarding/draft/voice-text` (unconfirmed draft from a transcript; never writes a patient). Enforced in `patient-identity/identity.controller.ts`. Pending in the contracts catalogue |
| `patients.id_ocr_draft` | Module | G M O | — | `POST /patients/onboarding/draft/id-ocr` and `/insurance-ocr` (unconfirmed drafts from recognised text; never writes a patient or stores an image). Enforced in `patient-identity/identity.controller.ts`. Pending in the contracts catalogue |
| `patients.kiosk` | Module | G M O | — | Self-service kiosk: `POST /kiosk/sessions` and the public `/public/kiosk/*` calls (new patient, check-in, appointment lookup, passport scan). Ending a session and listing sessions always work. Enforced in `patient-onboarding/kiosk.controller.ts` and `kiosk.service.ts`. Pending in the contracts catalogue |
| `patients.offline_drafts` | Module | G M O | — | `POST /patients/offline-drafts/sync` (sync of encrypted offline registration drafts; the web queue is hidden when OFF). Online registration is unchanged. Enforced in `patient-onboarding/offline-drafts.controller.ts`. Pending in the contracts catalogue |
| `patients.whatsapp_onboarding` | Module | G M O | — | registration links sent by WhatsApp, SMS or email (`POST /patients/registration/invites`, `PUT /patients/registration/invite-templates`): OFF answers 403 `FEATURE_DISABLED`; listing invites and reading templates always work, QR and branch links and the reception inbox never depend on it. The invite job stops sending reminders, fallbacks and thank-yous while it is OFF. Enforced in `patient-identity/registration-invites.controller.ts` and `registration-invites.service.ts`. Pending in the contracts catalogue |
| `patients.marketplace_acquisition` | Launch-locked | G M O | gate: ADR-110 counsel + pilot (NEEDS_HUMAN) | Consent-based Kiorly marketplace invitation eligibility after local registration (ADR-110). OFF by default: no invitations, no account creation, registration never blocked. Enforced in `patients/marketplace-acquisition.service.ts` (evaluate + optional claim mint when ON), `patients/acquisition-invite.controller.ts` (permission/mint-queue/fixture-dispatch APIs → 403 FEATURE_DISABLED when OFF; fixture-dispatch is audit-only PHI-free evidence; send always INVITE_SEND_DISABLED). Distinct from `patients.whatsapp_onboarding` (clinic self-registration). Engines 0.16.0 / contracts 1.79.0 |
| `patients.onboarding_analytics` | Module | G M O | — | `GET /patients/onboarding/analytics` and the Onboarding analytics page (aggregates only). OFF answers 403 `FEATURE_DISABLED`; events keep being recorded so history is complete when it is switched back on. Enforced in `patient-identity/onboarding-analytics.controller.ts`. Pending in the contracts catalogue |
| `clinic.usage_bundles` | Commercial | G M O | — | prepaid usage bundle skeleton (growth Phase 2, contracts 1.12.0, Rev 2.6). Enforced in `credits/usage-bundles/usage-bundle.service.ts`; it is ALSO off until the market config `credit.usageBundlesEnabled` is true (bundle prices are NEEDS_HUMAN, KX-12 H-2 and H-25; the contracts catalogue has no default-OFF class, a 1.12.1 request makes this flag launch-locked) |
| `clinic.profession.physiotherapy` | Module | G M | — | `PATCH /clinicians/:id/profession` to PHYSIOTHERAPIST (new physio sign-ups; existing physios keep working) |
| `clinic.home_visits` | Launch-locked | G M O | gate: GHV1 + GHV2 (human evidence, never recorded by code) | NEW home bookings, new HOME visit types and enabling a clinician for home visits; booked visits, reads, execution and **all safety endpoints** are never gated (ADR-025) |
| `clinic.home_route_view` | Module | G M O | clinic.home_visits | route legs + navigation links on `GET /home-visits/route` (OFF = list view only) |
| `clinic.home_dispatch` | Module | G M O | clinic.home_visits | `GET /home-visits/:id/suggestions` (OFF = manual assignment, `POST /assign` still works) |
| `telehealth.video` | Module | G M O | — | ADR-039: NEW telehealth sessions/visit type/Kiorly VIDEO slots+holds+bookings (`403 FEATURE_DISABLED`); already-scheduled visits stay visible and joinable (OFF never hides data). Registered here first; pending in `kiorly-contracts` (see `Docs/contracts/telehealth-contract-change.md`). Also needs entitlement `telehealth_video` (all plans) |
| `nurse.edition` | Module | G M | — | Nurse sign-up (`POST /public/nurse/signup/complete`); existing Nurse tenants unaffected. Edition-gated: **nurse.\* keys are effective only for NURSE-edition organizations** |
| `nurse.individual_tenants` | Commercial | G M | nurse.edition | solo-nurse sign-up |
| `nurse.care_plans` | Launch-locked | G M O | gate: GKN1 | creating care plans and nurse visit plans (active plans complete) |
| `clinic.session_plans` | Launch-locked | G M O | gate: GKN1 | clinic visit plans (physiotherapy): one visit, 1-3 weeks, monthly subscription, sessions; at the clinic or at home |
| `nurse.mar` | Launch-locked | G M O | gate: GKN1 | structured MAR endpoints (OFF = medication as free text in the visit record); the order requirement and allergy/duplicate checks are never flags |
| `nurse.replacement_suggestions` | Launch-locked | G M | nurse.edition; gate: V5.1 workforce safety review (NEEDS_HUMAN) | `GET /nurse/workforce/visits/:visitId/replacements` (OFF = 403; assignment unchanged); proposal only, never auto-assigns |
| `nurse.payroll_draft` | Launch-locked | G M | nurse.edition; gate: V5.1 employer/accountant review (NEEDS_HUMAN) | `GET /nurse/workforce/payroll-draft` (OFF = 403); draft only, never pays or files payroll tax |
| `nurse.private_duty_shifts` | Module | G M O | nurse.edition | shift booking |
| `nurse.family_updates` | Integration | G M O | whatsapp_reminders | post-visit family WhatsApp updates |
| `nurse.individual_kiorly_listing` | Launch-locked | G M | kiorly.home_visits · gate: GKN2 | listing of SOLO nurses on Kiorly (agencies list under `clinic.kiorly_listing`) |
| `nurse.online_booking` | Module | G M O | orgScope NURSE edition | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `clinic.physio_online_booking` | Module | G M O | orgScope pack_physio | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `clinic.physio_waitlist` | Module | G M O | orgScope pack_physio | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `nurse.digital_forms` | Module | G M O | orgScope NURSE edition | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `clinic.physio_digital_forms` | Module | G M O | orgScope pack_physio | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `nurse.instalments` | Module | G M O | orgScope NURSE edition | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `clinic.physio_instalments` | Module | G M O | orgScope pack_physio | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `clinic.physio_insurance` | Module | G M O | orgScope pack_physio | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `clinic.physio_followup_reminders` | Module | G M O | orgScope pack_physio | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `nurse.feedback` | Module | G M O | orgScope NURSE edition | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `clinic.physio_feedback` | Module | G M O | orgScope pack_physio | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `nurse.analytics` | Module | G M O | orgScope NURSE edition | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `clinic.physio_analytics` | Module | G M O | orgScope pack_physio | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `nurse.inventory` | Module | G M O | orgScope NURSE edition | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `clinic.physio_inventory` | Module | G M O | orgScope pack_physio | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `clinic.physio_equipment` | Module | G M O | orgScope pack_physio | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `nurse.credential_alerts` | Module | G M O | orgScope NURSE edition | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `clinic.physio_credential_alerts` | Module | G M O | orgScope pack_physio | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `nurse.telehealth` | Module | G M O | orgScope NURSE edition | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `clinic.physio_telehealth` | Module | G M O | orgScope pack_physio | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `nurse.data_requests` | Module | G M O | orgScope NURSE edition | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `clinic.physio_data_requests` | Module | G M O | orgScope pack_physio | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `clinic.physio_referrer_portal` | Module | G M O | orgScope pack_physio | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `nurse.dictation` | Launch-locked | G M O | orgScope NURSE edition | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `clinic.physio_dictation` | Launch-locked | G M O | orgScope pack_physio | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `clinic.physio_self_checkin` | Module | G M O | orgScope pack_physio | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `nurse.route_planning` | Module | G M O | orgScope NURSE edition | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `nurse.assessments` | Module | G M O | orgScope NURSE edition | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `nurse.wound_care` | Module | G M O | orgScope NURSE edition | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `nurse.visit_verification` | Module | G M O | orgScope NURSE edition | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `nurse.family_portal` | Module | G M O | orgScope NURSE edition | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `nurse.shift_offers` | Module | G M O | orgScope NURSE edition | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `nurse.procedure_checklists` | Module | G M O | orgScope NURSE edition | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `clinic.physio_outcomes` | Module | G M O | orgScope pack_physio | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `clinic.physio_hep_app` | Module | G M O | orgScope pack_physio | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `clinic.group_sessions` | Module | G M O | every clinic (FC-WC) | contracts 1.62.0: group classes reach every clinic (founder decision FC-WC, 4 Dec 2026); before 1.62.0 pack_physio only |
| `clinic.vertical_events` | Launch-locked | G M O | Nurse and physio organisations | contracts 1.64.0: one switch for emitting the vertical events (1.59.0) to Kiorly; OFF until VE-WC (wc-e2e proves the Kiorly consumers + founder approval). Built: `common/vertical-events.ts` (five Clinic events; general clinics never emit) |
| `clinic.branch_hours_v2` | Launch-locked | G M O | — · gate: founder per organisation | contracts 1.71.0: Per-weekday branch hours and a holiday/closure calendar (CM03); OFF until the founder enables it per organisation |
| `clinic.workflow_automation` | Launch-locked | G M O | — · gate: founder per organisation | V5.1 workflow runtime: approved internal front-desk follow-up tasks (approval by a different person, no patient data, nothing sent). OFF until enabled per organisation. Not yet in the contracts catalogue (pending key). |
| `clinic.enterprise_org` | Launch-locked | G M O | — · gate: founder per organisation + Enterprise plan | Enterprise org hierarchy, versioned approval-threshold policies, idempotent discount/refund/PO approval hooks (`/enterprise-org`), provider UI at `/organization/enterprise`, and the refund-threshold policy enforced in `PatientMoneyService.createRefund` (tightens only). OFF until enabled per organisation; see `Docs/ENTERPRISE_ORG.md`. Pending contracts catalogue key. |
| `clinic.passport_portal_v1` | Launch-locked | G M O | — · gate: founder per organisation, MFA step-up | Passport front door (PASSPORT_SCALE_01, ps-03): static branch and personal single-use check-in codes, branded portal draft with a public projection of PUBLISHED portals only, patient inbox rules, optional activation invitations. Synthetic delivery only. OFF until enabled per organisation. Pending contracts catalogue key. |
| `clinic.passport_signin_v1` | Launch-locked | G M O | — · gate: founder per organisation, MFA step-up | Clinic phone-code sign-in is replaced by Passport and the second factor of a Passport sign-in is read from the Passport token (CLINIC-PASSPORT-SIGNIN); old paths unchanged while OFF |
| `clinic.passport_identity_v1` | Launch-locked | G M O | — · gate: founder per organisation, MFA step-up | Passport identity (PASSPORT_SCALE_01, ps-02): claim of an existing local profile with neutral responses and masked confirmation, two-person restricted review, dispute/freeze/unlink with downstream revocation orders, account recovery with a 72 hour cooling period. Nothing is sent; intents are recorded. OFF until enabled per organisation. |
| `clinic.passport_consent_v1` | Launch-locked | G M O | — · gate: founder per organisation, MFA step-up | Passport family workspace, Health Vault, portability export, consent center and QR sharing (PASSPORT_SCALE_01, ps-04): separate records with explicit context switch and delegation expiry, quarantine and correction requests, encrypted export with a documented gap list, approve-selected consent with one-time, visit-bound, 1 h, 24 h and 7 day grants, opaque single-use QR challenges, access history and revocation. Synthetic data only. OFF until enabled per organisation through the super-admin gate. |
| `clinic.passport_v2_g2` | Launch-locked | G M O | — · gate: founder per organisation, MFA step-up | Passport V2 g2: guest conversion claims (compare-and-set, neutral answers, sensitivity-specific proof) and registration timing samples with P50/P90. Nothing is sent. OFF until enabled per organisation. |
| `clinic.passport_v2_commerce_v1` | Launch-locked | G M O | — · gate: founder per organisation, MFA step-up | Passport V2 commerce (PASSPORT_V2 g3, sections 07, 08, 14, 15): universal receipts (A4, thermal 58/80 mm, PDF for Latin locales, claim QR, refund receipts), QR policy registry with crawler-safe explicit redemption, Vault cards, and a package and entitlements unit ledger kept apart from cash. OFF until enabled per organisation. |
| `clinic.patient_crm_v1` | Launch-locked | G M O | — · gate: founder per organisation + Enterprise plan | Patient CRM lifecycle × acquisition-channel segment counts (`/patient-crm/segments/summary`); counts only, no clinical fields; group/clinic admin roles. OFF until enabled per organisation. Pending contracts catalogue key. |
| `clinic.enterprise_mpi` | Launch-locked | G M O | — · gate: founder per organisation | Enterprise MPI: merge lineage with historical-ID resolution, review queue and controlled demographics-only unmerge (`/enterprise/mpi`). Never auto-merges on phone alone or placeholder phones. OFF until enabled per organisation: review queue stays readable, unmerge answers 403. Pending contracts catalogue key. |
| `clinic.enterprise_interop` | Launch-locked | G M O | — · gate: founder per organisation | Enterprise interoperability scaffolds: synthetic HL7 ADT / DICOM MWL previews, versioned partner webhook contracts and customer export manifest preview (`/enterprise/interop`). Not partner-certified; no live partner traffic. OFF until enabled per organisation. Pending contracts catalogue key. |
| `clinic.prearrival_checkin` | Launch-locked | G M O | — · gate: founder per organisation | CM11: pre-arrival e-check-in link on the reminder (details, consent, forms due, on my way). OFF until enabled per organisation. Not yet in the contracts catalogue (pending key). |
| `clinic.continuity_events` | Launch-locked | G M | — · gate: clinical operations and counsel | Depth Master 06.07/06.08 (contracts 1.87.0): tell the Kiorly continuity queue when a released result is reviewed and when a clinician sets a follow-up recall. Ids and closed codes only. OFF until enabled. |
| `clinic.rx_clarification` | Launch-locked | G M | — · gate: clinical governance | Depth Master 06.06 (contracts 1.87.0): show pharmacy clarification requests and let the prescriber answer with a closed outcome. OFF until enabled. |
| `clinic.agency_requests` | Launch-locked | G M O | — · gate: counsel and founder per organisation | Consultation and nursing visit requests from medical travel agencies (`agency-requests` controller). OFF: no screen, routes refused. Not yet in the contracts catalogue (pending key). |
| `clinic.queue_display_v2` | Launch-locked | G M O | — · gate: founder per organisation | CM12: waiting-room lanes by clinician and room (ticket numbers and estimated wait only; no patient names). OFF until enabled per organisation. Not yet in the contracts catalogue (pending key). |
| `clinic.ops_depth_v4` | Module (default ON) | G M O | — | V4/V6 finance daily close, migration/recovery/referral, recall preview. ON by default (14 Dec 2026 AWS ship). Pending contracts catalogue key. |
| *(unmanaged AWS)* | Launch-locked CM / OB / workflow flags | G M O | — | When no Kiorly control-plane snapshot is present, product launch-locked flags default **ON** (founder 14 Dec 2026). AI, Pay, marketplace acquisition, agency/counsel, and vertical_events stay locked. |
| `clinic.patient_profile_v2` | Launch-locked | G M O | — · gate: founder per organisation | contracts 1.71.0: Optional patient address, emergency contact, preferred language and channel, insurance memberships (CM04); OFF until the founder enables it per organisation |
| `clinic.insurance_v2` | Launch-locked | G M O | — · gate: founder per organisation | contracts 1.71.0: Insurance on the shared insurance core: plans, coded denials and a denial queue (CM06); OFF until the founder enables it per organisation |
| `clinic.invoice_lifecycle` | Launch-locked | G M O | — · gate: founder per organisation | contracts 1.71.0: Invoice status and balance due, patient statement, void through a credit note (CM07); OFF until the founder enables it per organisation |
| `clinic.accountant_export` | Launch-locked | G M O | — · gate: founder per organisation | contracts 1.71.0: Accountant ledger export (invoices, credit notes, payments, VAT lines); no submission to any authority (CM10); OFF until the founder enables it per organisation |
| `clinic.credential_expiry_v2` | Launch-locked | G M O | — · gate: founder per organisation | contracts 1.73.0: licence-expiry notices at 60/30/7 days to the clinician and branch managers, warning before signing (CM08, warn only; blocking an expired credential stays a safety control) |
| `clinic.data_retention_v2` | Launch-locked | G M O | — · gate: founder per organisation | contracts 1.73.0: retention per market and record type, legal holds, erasure plans; disposal disabled (CM09) |
| `clinic.onboarding_provider_policy` | Launch-locked | G M O | — · gate: founder | contracts 1.73.0: ON-04 provider-policy strip and document reading (FIXTURE only) (OB-22); OFF = the checklist exactly as before and 403 on the route |
| `clinic.onboarding_engine` | Launch-locked | G M O | — · gate: founder | contracts 1.74.0, wave 3: onboarding state and gates in the engines 0.14.0 workflow; a lapsed licence restricts only prescribing and listing for that clinician; invited clinicians need their licence before clinical privileges |
| `clinic.credential_events` | Launch-locked | G M O | — · gate: founder | contracts 1.74.0, wave 3 OB-24: ProviderCredentialStatusChanged events to Kiorly |
| `clinic.org_import_receiver` | Launch-locked | G M O | — · gate: founder | contracts 1.74.0, wave 3 OB-25: platform organisation import receiver |
| `clinic.digital_forms` | Module | G M O | every clinic (FC-WC) | contracts 1.62.0: S03 clinic-authored intake, history, questionnaire and consent forms (versioned; consent needs the legal review reference; signed against the digest; one-use home link `/form/:token`). Built: `/clinic/wc/forms/*`, `/public/forms/:token`, page /quality/forms (`nurse/wc-forms.service.ts`) |
| `clinic.insurance_claims` | Module | G M O | every clinic (FC-WC) | contracts 1.62.0: S06 eligibility answers (MANUAL; MOCK never in production; REAL refused), patient-share estimate, pre-authorisation workflow, denial report, next to the existing payer register (`clinic.payers_tpa`, unchanged). Built: `/clinic/wc/insurance/*`, page /quality/insurance (`nurse/wc-insurance.service.ts`) |
| `clinic.feedback` | Module | G M O | every clinic (FC-WC) | contracts 1.62.0: S08 post-visit feedback; ON for general clinics, no gate. Built: `/clinic/wc/*` and the manager pages under /quality (`nurse/wc-shared-rows.service.ts`, product CLINIC) |
| `clinic.credential_alerts` | Module | G M O | every clinic (FC-WC) | contracts 1.62.0: S12 credential expiry alerts (the safety block is never flagged); ON for general clinics, no gate. Built: `/clinic/wc/*` and the manager pages under /quality (`nurse/wc-shared-rows.service.ts`, product CLINIC) |
| `clinic.data_requests` | Module | G M O | every clinic (FC-WC) | contracts 1.62.0: S19 patient data access and export requests; ON for general clinics, no gate. Built: `/clinic/wc/*` and the manager pages under /quality (`nurse/wc-shared-rows.service.ts`, product CLINIC) |
| `clinic.field_offline` | Module | G M O | orgScope NURSE edition and pack_physio | contracts 1.56.0 world-class row. OFF for every organisation outside its scope (general clinics: reason out_of_org_scope) |
| `dental.enabled` | Launch-locked | G M O | gate: GDN1 | Kiorly Dental engine (ADR-095). Registered only: no code path is gated yet (`pending`); `dentalAvailability()` in `dental/kde-bridge.ts` also needs `pack_dental`. Existing dental charts stay readable. Sterilization, consent, guardian and pregnancy-screening rules are never flags |
| `dental.marketplace` | Launch-locked | G M | kiorly.marketplace, dental.enabled · gate: GDN2 | dental services on the clinic's single Kiorly listing (registered only) |
| `dental.imaging` | Launch-locked | G M O | dental.enabled · gate: GDN1 | dental imaging requests via Radiology referral contracts (registered only) |
| `dental.lab_work_orders` | Launch-locked | G M O | dental.enabled · gate: GDN1 | dental lab work orders to external vendors, never lab orders (registered only) |
| `dental.staff_app` | Launch-locked | G M O | dental.enabled · gate: GDN1 | dental screens in the Kiorly staff app (registered only) |
| `dental.ai` | Launch-locked | G M O | dental.enabled, ai_assistant · gate: GDN1 | AI suggestions in the dental workflow (registered only) |
| `dental.messaging` | Launch-locked | G M O | dental.enabled · gate: see catalogue | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.erx_handoff` | Launch-locked | G M O | dental.enabled · gate: GDN1 | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.patient_app` | Launch-locked | G M O | dental.enabled · gate: see catalogue | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.comms_via_hub` | Launch-locked | G M O | kiorly.comms_ingress, dental.enabled · gate: see catalogue | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.kiorly_pay` | Launch-locked | G M O | — · gate: see catalogue | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.online_booking` | Module | G M O | — | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.waitlist` | Module | G M O | — | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.digital_forms` | Module | G M O | — | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.instalments` | Module | G M O | — | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.insurance_claims` | Module | G M O | — | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.followup_reminders` | Module | G M O | — | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.feedback` | Module | G M O | — | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.analytics` | Module | G M O | — | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.inventory` | Module | G M O | — | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.equipment` | Module | G M O | — | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.credential_alerts` | Module | G M O | — | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.telehealth` | Module | G M O | — | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.vertical_events` | Launch-locked | G M O | — · gate: VE-WC | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.data_requests` | Module | G M O | — | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.referrer_portal` | Module | G M O | — | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.dictation` | Launch-locked | G M O | — · gate: AI-CLINICAL | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.self_checkin` | Module | G M O | — | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.provider_splits` | Module | G M O | — | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |
| `dental.rx_templates` | Module | G M O | — | Contracts catalogue parity: owned and enforced by Kiorly Dental; mirrored with the catalogue default (registered only) |

The five pre-v2 keys (`ai_assistant`, `whatsapp_reminders`, `instapay`, `fawry`, `card_payments`) are unchanged
(`FEATURE_FLAG_KEYS`, plan entitlement mapping, DB rows).

## Kiorly control plane (FF02/FF03/FF06)

- **Resolution (7 rules)**, `feature-flag-resolution.ts`: global → market → org → plan → gate evidence → dependencies → effective.
  Any OFF wins; unset = inherit, root = ON; launch-locked flags are OFF until `gateSatisfied` arrives in the snapshot
  ("ON · awaiting gate" in the UI); external parents (`kiorly.marketplace`, `pharmacy.module`, …) are inherited ON unless the snapshot carries them.
- **Snapshot client** (`kiorly-flag-snapshot.service.ts`): polls `GET {KIORLY_CONTROL_PLANE_URL}/api/v1/control/v1/flags/snapshot?product=kiorly-clinic`
  every 30 s with `If-None-Match` (304 = unchanged), request signed with the marketplace HMAC scheme
  (`X-Kiorly-Product-Key`, `X-Kiorly-Timestamp/Nonce/Signature`; secret never sent), snapshot `signature` verified
  (base64url HMAC over sorted-key JSON). The last-known snapshot is persisted in `KiorlyFlagSnapshot` and reloaded at boot
  (**fail-static**: control plane down ⇒ last-known kept; fresh deploy with no snapshot ⇒ code defaults).
- **Push**: `POST /api/v1/feature-flags/kiorly/changed` (`X-Kiorly-Timestamp` seconds, `X-Kiorly-Signature: sha256=hex(HMAC(secret, "<ts>.<rawBody>"))`) → immediate refresh; de-duplicated by event id.
- **Audit (FF06)**: every snapshot version change writes `KiorlyFlagAuditEvent` (actor-less diff) and, for org-scope changes,
  an `AuditLog` row `FEATURE_FLAG_SNAPSHOT_CHANGED` on the tenant. **Stale alert**: no successful contact for >10 min raises
  `FLAG_SNAPSHOT_STALE` through `notifyOnCall` (runbook `Docs/runbooks/FLAG_SNAPSHOT_STALE.md`).
- **Env**: `KIORLY_CONTROL_PLANE_URL` (unset ⇒ no polling, pre-v2 local layers apply), `KIORLY_FLAGS_PRODUCT_KEY`
  (dev `ff_kiorly-clinic_dev`), `KIORLY_FLAGS_SECRET` (dev `ff_dev_secret_change_me`; required in production),
  `KIORLY_FLAGS_WEBHOOK_SECRET` (falls back to the flags secret), `KIORLY_FLAGS_POLL_MS`, `KIORLY_FLAGS_STALE_ALERT_MS`.
- **Managed mode** (control plane configured or a snapshot exists): platform/market flag pages are **read-only mirrors**
  ("Managed in Kiorly super admin" banner, AR/EN); `PATCH` on global/market returns `409 FLAG_MANAGED_BY_KIORLY`. Org admins may still
  switch **org-scope** flags for their own org but can never re-enable a platform/market OFF. The org page shows the effective value and its source.
- **API**: `GET /feature-flags/effective` (current org), `GET /admin/platform/feature-flags-status` (managed + snapshot age).

### Beyond the guard: derived state and event hand-offs

- **Listing status** follows `clinic.kiorly_listing` without waiting for a read: `KiorlyFlagSnapshotService.onChange` fires on every new
  snapshot version (and on an org-scope switch) and `MarketplaceListingService` recomputes LIVE/PAUSED, emitting `LISTING_STATUS_CHANGED`.
- **Hand-offs** (`clinic.eprescription_handoff`, `clinic.lab_order_handoff`) are guarded controller actions that write one outbox event
  to Kiorly each; the patient's active record-share grant supplies an opaque `consentToken` (`rsc_…`) and there is no hand-off without it.
  Contracts: `@kiorly/contracts` 1.1.0 (`PrescriptionIssued`, `LabOrderPlaced`).
- **Specialty templates** (launch-locked): Kiorly never hides built-in templates on its own. They are hidden only when the Kiorly snapshot
  carries the specialty flag with `gateSatisfied: false` or OFF. Local dev and a fresh deploy (no snapshot) show them.

## OFF contract (FF04)

`@RequiresFeature(key)` + `FeatureGuard` on controllers (or `requireFeature()` in services) return
`403 { code: "FEATURE_DISABLED", key, scope }`. Only **new actions** are blocked; reads, print and export of existing records
keep working. In web, wrap UI with `<Feature flag="…">` (`apps/web/src/features/flags`). Tests: `ff04-feature-guard.node.test.ts`
(per-flag OFF at every scope) and `ff01-registry.node.test.ts` (every flag has an enforcement site).

**Safety controls are never flags (ADR-025)**: Rx safety checks, encounter sign-off/lock/amendments, audit logging, consent
enforcement, record view/print/export, privileged MFA, tenant isolation/authorization, breach tooling, **scope-of-practice enforcement (`@RequiresScope`, PRSOP) and profession verification before listing (PRVER)**. `safety-controls.ts`
lists their code paths; `ff-safety-never-flags.node.test.ts` fails if any flag guard/check appears there or a flag key names a safety control.

---

## Three layers

| Layer | Who edits | Web UI | API |
|-------|-----------|--------|-----|
| **Platform (global)** | Kiorly super admin (read-only mirror here when managed) | Platform → **Overview** → Global feature flags | `GET/PATCH /api/v1/admin/platform/feature-flags/:key` |
| **Market (country)** | Kiorly super admin (read-only mirror here when managed) | Platform → **Market launch** → **Flags** on a live market | `GET/PATCH /api/v1/admin/platform/markets/:id/feature-flags/:key` |
| **Organization (tenant)** | Group admin (org) | Admin → **Organization & settings** → Organization feature flags | `PATCH /api/v1/admin/tenant-feature-flags/:key` |

Org admins see **Platform · Market** status on each row; toggles set an explicit org override (`TenantFeatureFlag`).

---

## Effective value

For a signed-in user in a tenant, `FeatureFlagsService` computes **effective** per key:

1. If **global** is off → **off**.
2. If **plan** does not entitle the capability (`eta_receipts`, `ai_assistant` only — see `PLAN_GATED_FEATURE_FLAGS`) → **off**.
3. If **market** is explicitly off → **off**.
4. If **org** is explicitly off → **off**.
5. If **org** is explicitly on → **on** (subject to global, plan, and market not blocking).
6. Else if **market** is explicitly on → **on**.
7. Else fall back to market `featureDefaults` JSON (legacy camelCase keys) when present; otherwise conservative defaults.

Plan entitlements come from `EntitlementsService.resolve` (plan catalog + `TenantEntitlementOverride`, trial plan while `TRIALING`). Paid API surfaces use `@RequiresEntitlement` → HTTP **402** `{ code: "PLAN_UPGRADE_REQUIRED", entitlement, requiredPlan }`.

**PL-04:** Feature-flag keys `eta_receipts`, `ai_assistant`, `whatsapp_reminders`, `card_payments`, `instapay`, and `fawry` map to plan entitlement keys in `plans-matrix.ts` (`FEATURE_FLAG_ENTITLEMENT`). Module controllers are gated per [PLANS_AND_ENTITLEMENTS.md](./PLANS_AND_ENTITLEMENTS.md).

Payment and compliance code paths call `isEnabled(tenantId, key)`. The assistant uses `isEnabledForUser(tenantId, "ai_assistant")` so platform-only users without a tenant respect the global master switch only.

**Organization payment channels** (custom transfer rails) are **not** feature-flag keys — group admins configure them on **Administration → Organization & settings → Payment channels** (`TenantPaymentChannel`). Market flags `instapay` / `fawry` / `card_payments` still control built-in methods; see [MULTI_MARKET.md](./MULTI_MARKET.md).

---

## AI assistant (`ai_assistant`)

All three layers must allow the flag for end users in an organization:

- **Widget** — `GET /assistant/context` returns `assistantEnabled: false` when off; the floating button is hidden.
- **Chat** — `POST /assistant/chat` returns **403** when off.
- **LLM** — `AiRuntimeService` skips provider calls when the flag is off (rule-based / live-data replies may still apply where implemented).

Configure the LLM separately per market via `Market.providerConfig.ai` — see [ASSISTANT.md](./ASSISTANT.md) and [ASSISTANT_OPENAI_SETUP.md](./ASSISTANT_OPENAI_SETUP.md).

**Operations checklist**

| Goal | Action |
|------|--------|
| Disable assistant worldwide | Platform → Overview → turn off **AI assistant** |
| Disable for Egypt only | Platform → Market launch → Egypt → **Flags** → off **AI assistant** |
| Disable for one clinic group | Admin → Organization → off **AI assistant** (other orgs in the same country unaffected) |
| Enable after pilot | Reverse the layer you turned off; ensure market **AiProvider** `secretRef` is set for LLM replies |

---

## Related

- [ASSISTANT.md](./ASSISTANT.md) — assistant pipeline and prompts  
- [MARKET_GO_LIVE_TEMPLATE.md](./MARKET_GO_LIVE_TEMPLATE.md) — market launch checklist  
- RFC §5.2 — markets and providers  
- PRD §6.6.0 — platform super administration  