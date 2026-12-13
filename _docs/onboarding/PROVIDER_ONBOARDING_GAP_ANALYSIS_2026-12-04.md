# Provider onboarding gap analysis (2026-12-04)

## Verdict

Reuse **E09** (`providerOnboarding` in `@kiorly/engines`) + **ADR-040** partner intake as the global spine. Product ON-04 / Connect wizards are adapters. Do not build a parallel credentialing product.

## Gaps closed this wave

1. RADIOLOGY / DENTAL missing from ops enrolment and lead kinds → fixed.
2. Engine advice not surfaced on intake / ON-04 → `providerPolicy` on platform + Clinic + Pharmacy/Lab/Rad/Dental Connect.
3. Radiology / Dental Mode B Connect → `/v1/kiorex-connect*`.
4. Document intelligence fixture (ops + Clinic) → always `decisionRequired`.
5. Guided EMAIL/WhatsApp via MessagingHub (MOCK templates).
6. Mode D `enterprisePolicyAdvice` + ops endpoint.
7. Radiology Passport simulated handshake (`KX_RADIOLOGY_HANDSHAKE=simulated`).
8. **Government registry gate** (EMS/EDA/MOH): default `AWAITING_HUMAN_CONFIRMATION`; live only with explicit `KX_GOV_REGISTRY_LIVE=true` + KYC wire; human `verify_licence` always required.
9. Pharmacy/Lab Connect UI surfaces `providerPolicy` + gov-human note.

## Remaining gaps (ranked)

| Gap | Severity | Note |
|---|---|---|
| Real EMS/EDA/MOH live APIs | P0 **human-gated** | Needs founder confirmation (`KX_GOV_REGISTRY_LIVE`) + vendor/legal — not auto-enabled |
| Live Radiology Passport ping | P1 | Needs G-XP-01; simulated path is FIXTURE_TESTED |
| Joint Playwright Mode A/B/C | P1 | Needs platform + all verticals up together |
| Multi-market packs beyond EG | P2 | Pack interface ready |
| Provider Passport reusable credentials | P2 | Counsel / consent |

## World-class bar we are aiming for

Single policy pack per market → shared risk → shared activation gates → product-specific UX adapters → ops two-person go-live → fixtures never production-approve → **government registries stay human-confirmed before live wire**.
