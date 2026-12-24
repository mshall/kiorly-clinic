# KUXF applicability matrix

Version 0.1 (25 Dec 2026), KUXF-01 (W353). Companion of `CAPABILITY_REGISTRY.md` (capability ids `CAP-nn`). Evidence: this is a PROPOSAL derived from CODE-READ and from `PLATFORM_FACTS.md`; no product owner has signed any cell yet. A cell can be challenged by a PR that edits this file with a one-line reason.

## 1. How to read it
- Effective applicability of a capability for a product on a platform is the intersection of three tables: table 2 (capability x product), table 3 (which platforms a product actually ships on) and table 4 (what the platform officially supports, from `PLATFORM_FACTS.md`). `N` in table 2 is explicit "not applicable" and the reason is in section 5.
- Codes in table 2: `P` primary (the product needs it for its core workflow), `S` secondary (valuable or optional, adopt when the product touches the workflow), `N` not applicable, `I` interface only (Aesthetics: only documented interfaces are in scope; nothing was assessed).
- Codes in table 4: `S` documented platform API or app-level capability, `L` supported with documented limits, `U` UNVERIFIED (not confirmed in official documentation in phase 1), `X` documented as not available, `-` not applicable to that platform.
- A capability that is `P` or `S` for a product but whose platform column is `U` is not claimed for that platform: it needs device evidence (founder rule: platform claims need device evidence).

## 2. Capability x product

| Capability | KA | KB | PP | CL | PH | LB | RD | DN | NU | PY | PAY | MH | GR | PW | PO | MK | CC | AE |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| CAP-01 Barcode / QR | S | P | S | S | P | P | S | S | S | S | P | N | P | S | S | S | S | I |
| CAP-02 Biometrics, passkeys, step-up | P | P | P | S | S | S | S | S | S | S | P | S | S | S | S | S | P | I |
| CAP-03 Offline-first | S | P | N | P | P | P | S | S | P | S | N | N | N | N | S | N | N | I |
| CAP-04 Background sync | S | P | N | P | P | P | S | S | P | S | N | N | N | N | S | N | N | I |
| CAP-05 Network adaptation | P | P | S | S | S | P | S | S | P | S | S | S | S | P | S | S | N | I |
| CAP-06 Media optimisation | P | P | S | P | S | S | P | P | P | S | N | N | S | P | P | S | N | I |
| CAP-07 Smart forms | P | P | P | P | P | P | P | P | P | P | S | S | S | S | P | S | S | I |
| CAP-08 Printing and labels | S | S | N | P | P | P | P | P | S | S | P | S | S | N | S | N | S | I |
| CAP-09 Secure sharing | P | P | P | P | S | P | P | S | S | S | S | N | S | S | S | S | S | I |
| CAP-10 Deep links | P | P | P | S | S | S | S | S | S | S | P | N | P | P | P | P | S | I |
| CAP-11 E-signature and consent | P | S | P | P | S | S | P | P | P | P | N | S | N | N | P | S | N | I |
| CAP-12 Voice dictation | S | S | N | P | N | N | P | P | P | P | N | N | N | N | N | N | N | I |
| CAP-13 Smart search | S | P | N | P | P | P | P | P | P | S | S | S | S | N | S | P | P | I |
| CAP-14 Accessibility | P | P | P | P | P | P | P | P | P | P | P | P | P | P | P | P | P | I |
| CAP-15 Adaptive layouts | P | P | P | P | P | P | P | P | P | P | S | P | P | P | P | P | P | I |
| CAP-16 Clipboard-assisted entry | S | P | S | P | P | P | S | S | S | S | P | P | S | S | P | S | P | I |
| CAP-17 Wallet passes | S | N | S | N | N | N | N | N | N | N | N | N | N | N | N | S | N | I |
| CAP-18 Notification actions | P | P | S | S | S | S | N | N | P | N | S | N | N | N | N | S | S | I |
| CAP-19 NFC | S | S | N | N | S | S | S | N | S | N | N | N | N | N | N | N | N | I |
| CAP-20 Widgets and shortcuts | S | S | N | N | N | N | N | N | N | N | N | N | N | N | N | N | N | I |
| CAP-21 Bluetooth medical devices | S | S | N | S | N | S | N | N | P | S | N | N | N | N | N | N | N | I |
| CAP-22 Health platform data | S | N | S | N | N | N | N | N | S | S | N | N | N | N | N | N | N | I |
| CAP-23 Wearables | S | N | N | N | N | N | N | N | S | S | N | N | N | N | N | N | N | I |
| CAP-24 Medication reminders | P | N | N | S | P | S | S | S | S | P | N | N | N | N | N | S | N | I |
| CAP-25 Digital queue | S | S | N | P | S | P | P | P | S | S | N | N | N | N | N | N | N | I |
| CAP-26 Mobile-to-desktop handoff | S | S | S | S | S | S | S | S | S | S | S | S | S | S | S | S | P | I |
| CAP-27 AR | S | N | N | N | N | N | N | S | N | S | N | N | N | N | N | N | N | I |
| CAP-28 On-device AI | S | S | N | S | N | N | S | S | S | N | N | N | N | N | N | N | N | I |
| CAP-29 Device capabilities | P | P | S | S | N | N | N | N | N | N | N | N | N | N | N | N | N | I |

Product keys: `KA` Kiorly app (patients, `marketplace/apps/mobile`); `KB` Kiorly for Business app (`business-mobile`); `PP` Passport (`account`: IdP, passport-ui, kiorly-home); `CL` Clinic web (+PWA); `PH` Pharmacy; `LB` Lab; `RD` Radiology; `DN` Dental; `NU` Nursing (Clinic Nurse edition + Biz field screens); `PY` Physio (Clinic edition); `PAY` Pay (pay-contract, backend pay, Pay screens); `MH` Migration Hub; `GR` Growth (provider links, marketing, statements); `PW` Provider Websites (`provider-sites`, site-renderer, widget); `PO` Provider Onboarding (`provider-services` applicant portal); `MK` Marketplace (web, api); `CC` Control Center (marketplace `apps/ops`; separate desktop product `shall-control-center`); `AE` Aesthetics (private; documented interfaces only).

## 3. Which platforms each product ships on (from source)
| Product | iOS | Android | Huawei HMS | HarmonyOS NEXT | Web | PWA | Desktop |
|---|---|---|---|---|---|---|---|
| KA Kiorly app | Expo build | Expo build | no HMS code (`-`) | no | react-native-web present | no | no |
| KB Kiorly for Business | Expo build | Expo build | no HMS code | no | e2e-web build | no | no |
| PP Passport | via KA | via KA | no | no | yes | no | no |
| CL Clinic, NU, PY | via KB | via KB | no | no | yes | yes (`pwa.ts`, workbox) | no |
| PH, RD, DN | via KB | via KB | no | no | yes | UNVERIFIED | no |
| LB Lab | via KB | via KB | no | no | yes | yes (phlebotomy PWA) | no |
| PAY, GR, MH, PO, MK, PW | via KA or KB screens where present | same | no | no | yes | no | no |
| CC | no | no | no | no | yes (`apps/ops`) | no | separate product `shall-control-center` (macOS) |
Huawei HMS and HarmonyOS NEXT: no Kiorly source targets them today (no HMS SDK, no ArkTS). Any HMS or Harmony availability is therefore `MIS` in the registry and `U` in table 4 until the founder asks for those targets and device evidence exists.

## 4. Capability x platform (official-doc support; see PLATFORM_FACTS)
| Capability | iOS | Android | Huawei HMS | HarmonyOS NEXT | Web | PWA | Desktop |
|---|---|---|---|---|---|---|---|

| CAP-01 Barcode / QR | S | S | U | U | U | U | - |
| CAP-02 Biometrics, passkeys, step-up | S | S | U | U | S | S | U |
| CAP-03 Offline-first | S | S | S | S | L | S | - |
| CAP-04 Background sync | L | L | U | U | L | L | - |
| CAP-05 Network adaptation | S | S | U | U | L | L | L |
| CAP-06 Media optimisation | S | S | S | S | S | S | S |
| CAP-07 Smart forms | S | S | S | S | S | S | S |
| CAP-08 Printing and labels | S | S | U | U | S | S | S |
| CAP-09 Secure sharing | S | S | U | U | L | L | L |
| CAP-10 Deep links | S | S | U | U | S | S | - |
| CAP-11 E-signature and consent | S | S | S | S | S | S | S |
| CAP-12 Voice dictation | L | L | U | U | L | L | L |
| CAP-13 Smart search | S | S | S | S | S | S | S |
| CAP-14 Accessibility | S | S | U | U | S | S | S |
| CAP-15 Adaptive layouts | S | S | U | U | S | S | S |
| CAP-16 Clipboard-assisted entry | L | S | U | U | L | L | L |
| CAP-17 Wallet passes | S | S | L | U | U | U | - |
| CAP-18 Notification actions | S | S | U | U | U | U | U |
| CAP-19 NFC | U | S | U | U | L | L | - |
| CAP-20 Widgets and shortcuts | S | S | U | U | - | - | - |
| CAP-21 Bluetooth medical devices | U | U | U | U | U | U | - |
| CAP-22 Health platform data | S | S | L | U | - | - | - |
| CAP-23 Wearables | U | U | U | U | - | - | - |
| CAP-24 Medication reminders | S | S | U | U | L | L | - |
| CAP-25 Digital queue | S | S | S | S | S | S | S |
| CAP-26 Mobile-to-desktop handoff | U | U | U | U | S | S | S |
| CAP-27 AR | U | U | U | U | U | U | - |
| CAP-28 On-device AI | U | U | U | U | U | U | U |
| CAP-29 Device capabilities | S | S | U | U | L | L | - |

Notes on table 4: `S` for pure app-level capabilities (offline, media, forms, e-signature, search, queue) means no platform API is needed. iOS and Android rows for push, scan, speech, health, widgets follow `PLATFORM_FACTS.md`. Every `U` there is a research or device-evidence task, not a claim of absence. CAP-21, 23, 27, 28 were not researched in phase 1 (foundations only per the directive); they are `U` by default.

## 5. Not-applicable reasons (explicit)
| Capability | Products marked N | Reason |
|---|---|---|
| CAP-03/04 offline and sync | PP, PAY, MH, GR, PW, MK, CC | identity, payments, bulk migration, public websites, marketplace transactions and privileged admin must be online; payments are class E by rule |
| CAP-11 signature and consent | PAY, GR, PW, CC | no consent or signature step in these workflows; any legal-equivalence claim is out of scope until verified |
| CAP-12 voice | PH, LB, PP, PAY, MH, GR, PW, PO, MK, CC | no free-text clinical dictation workflow; voice stays gated by verified data handling in any case |
| CAP-17 to CAP-20 wallet, NFC, widgets | every product not marked P or S in table 2 (most staff and admin products) | patient-device conveniences; Biz/staff NFC only where a badge or tag workflow is defined |
| CAP-21 to CAP-23 BLE, health, wearables | every product not marked P or S in table 2 | consumer or bedside device workflows only; foundations and discovery in wave 4 |
| CAP-27 AR | all except KA, DN, PY | education and exercise guidance only; discovery only |
| CAP-29 device capabilities | web-only products | native permission and device layer applies to the two Expo apps (and PWA where noted) |
| Aesthetics (AE) | all | private repo, interfaces only; no cell assessed |
