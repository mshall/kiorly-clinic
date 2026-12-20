# Provider onboarding: mega-prompt → product map (2026-12-04)

World-class target: **one shared E09 composition** (`@kiorly/engines` `providerOnboarding` + ADR-040 partner intake + product ON-04 / Connect wizards). No second credentialing engine.

| Prompt capability | Product home | Mode | Status |
|---|---|---|---|
| Country policy pack (docs/credentials) | `providerOnboarding.EGYPT_POLICY_PACK_V1` | A–D | BUILT |
| Risk + activation gates (advice only) | engines + platform `provider-policy-advice` + Clinic `provider-policy` | A–D | BUILT |
| Fixture never production-approves | `straightThroughEligible` / FIXTURE reasons | all | BUILT |
| Ops enrolment codes (all verticals) | ops EnrolmentCodesPanel + `CONN_KINDS` | B/C | BUILT (CLINIC…DENTAL) |
| Partner intake HMAC | platform `partners/v1/connection-requests` | B | BUILT |
| Two-person marketplace approval | ADR-040 steps `approval` | B/C | BUILT |
| Clinic/Nurse SaaS checklist + CR-01 | Clinic ON-04 (`OnboardingService`) | A | BUILT (+ policy DTO) |
| Clinic/Nurse Connect to Kiorly | `KiorlyConnectService` | B/C | BUILT |
| Pharmacy/Lab Connect | product `kiorly-connect` | B | BUILT (prior) |
| Radiology Connect | `kiorly-radiology` `/v1/kiorly-connect` | B | BUILT (this wave) |
| Dental Connect | `kiorly-dental` `/v1/kiorly-connect` | B | BUILT (this wave) |
| Document intelligence OCR | engines fixture + platform `POST …/document-intelligence` + Clinic `POST /onboarding/document-intelligence` + ops/Clinic UI | all | BUILT + FIXTURE_TESTED |
| Real EMS / EDA / MOH registry | provider-host KYC | all | BLOCKED (advice only) |
| WhatsApp / AI guided onboarding | MessagingHub `guidedBodies` on partner notify (EMAIL + optional WHATSAPP; MOCK templates) | P1 | BUILT + FIXTURE_TESTED (live Meta UNVERIFIED) |
| Mode D multi-vertical / enterprise | `enterprisePolicyAdvice` + `POST …/enterprise-policy` | D | BUILT + FIXTURE_TESTED |
| Radiology Passport handshake | `radiologyPassportHandshake` / `KX_RADIOLOGY_HANDSHAKE=simulated` | B | BUILT simulated; live G-XP-01 UNVERIFIED |
| Passport staff identity in connect | product Passport | P2 | PARTIAL |

## Modes

- **A** — Kiorly standalone SaaS (ON-04 / vertical setup); CR-01 activates software use.
- **B** — Standalone product → Kiorly marketplace (enrolment + signed intake).
- **C** — Combined (SaaS + marketplace).
- **D** — Enterprise / multi-vertical (org types in policy pack; provisioning stays product-specific).

## Recommendation (mature product)

Keep **CR-01 and ops go-live as systems of record**. Surface `providerPolicy` on every checklist/connect view so verticals share the same EG requirements, risk tier, and “fixture ≠ production” rule without forking engines.
