# 02 Product ecosystem

- Owner: `claude-coordinator` (prepared by W384; content owners are the source files below)
- Last verified: 2026-12-26 (founder-register date; machine clock 2026-12-25) against `origin/main` 7538edac
- Scope: What each product is and where it lives. Repo names are in `04`.
- Sources (path@last-commit SHA): `_docs/LLM_HANDOFF.md`@7538edac; `_docs/kuxf/CAPABILITY_REGISTRY.md`@a13f1e81; `_docs/document-capture/README.md`@7376c9c4
- Status: BUILT as described in the sources; per-product deployment and activation state is NOT claimed here (see `10`).
- Superseded by: none. Where a linked source and this file disagree, the source wins; tell the owner through the mailbox.
- Rule: this folder points, it never copies. No competing source of truth.


## Products and platform services
| Area | What it is | Where (see `04`) |
|---|---|---|
| Clinic (+ Nurse edition, Physio pack) | Provider SaaS for clinics; Nurse is an edition of Clinic, not a repo. The live pilot runs this product | `kiorly-clinic` |
| Pharmacy, Lab, Radiology (+ KVF imaging framework), Dental | Independent provider products, each its own repo | `kiorly-pharmacy`, `kiorly-lab`, `kiorly-radiology`, `kiorly-dental` |
| Passport (identity) and Patient Identity | One sign-in for patients and staff; patient-identity library (KUPID) | `kiorly-account`, `kiorly-patient-identity` |
| Kiorly Pay | Payment orchestration (not a stored-money wallet); contract package | `kiorly-pay-contract`, marketplace pay modules |
| Marketplace / patient channel | Optional patient-facing channel, booking, wallet | `kiorly-marketplace` |
| Provider services and Provider Sites / onboarding | Extracted provider-side services, multi-tenant provider websites, applicant portal | `kiorly-provider-services`, `kiorly-provider-sites` |
| Migration Hub | Provider data migration tooling | repo per `_docs/migration-hub/` |
| Business mobile (staff app) and patient app | Mobile apps; home of the KUXF shared mobile packages and the Document Capture SDK | `kiorly-business-mobile` |
| Control Center, Messaging Hub, Growth, AI platform, Media and Document platform, Digital Twin, Clinical Outcomes | Platform capabilities; ownership and state differ per item | `kiorly-marketplace`, `kiorly-workspace`, private repos (ask coordinator) |
| Shared libraries | UI, backend components, contracts, engines | `kiorly-ui-components`, `kiorly-backend-components`, `kiorly-contracts`, workspace `platform/engines` |
| Aesthetics | Private track. Scope and IP boundary per `GLOBAL_AGENT_OPERATING_POLICY.md` section 12; ask the coordinator. Nothing about it is described here | not in this registry |

## Cross-cutting programmes (canonical files)
- KUXF universal experience framework (barcode, biometrics, offline, sync, network adaptation, printing, deep links, secure sharing, e-signature, voice, search, accessibility, wallet, NFC, widgets and more): `_docs/kuxf/CAPABILITY_REGISTRY.md`, `WAVE_PLAN.md`, `EXECUTION_TRACKER.md`.
- Document Capture SDK (native-first scanner, clinical originals never transformed): `_docs/document-capture/README.md`, `EXECUTION_TRACKER.md`, `FITNESS_RULE.md`.
- Four-language chain ar/en/fr/es: `_docs/i18n-fr-es/README.md`.
- Creative and design tooling: `_docs/governance/CREATIVE_TOOLING_SELECTION.md` (see `13`).
