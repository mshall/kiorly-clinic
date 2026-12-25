# KUXF discovery notes (wave 4 interface capabilities)

Version 0.1, 26 Dec 2026, W449 (lane L10, KUXF-19 and KUXF-20). Docs only: no package, dependency, native code or deploy exists for these capabilities. Parent index: `../README.md`. Platform facts were read on official vendor pages on 26 Dec 2026 (generic queries, nothing sensitive sent); anything not read on an official page is `UNVERIFIED`. Huawei and HarmonyOS pages were unreadable to the fetcher, so every Huawei statement is UNVERIFIED.

| Note | Capability | Package (proposed) | Kill switch (proposed, not yet registered) | Native device needed for evidence |
|---|---|---|---|---|
| `CAP-25-digital-queue.md` | Digital queue | `@kiorly/queue` (client; core stays `@kiorly/vertical-framework`) | `kuxf.queue` | only for Live Activity / Live Updates surfaces |
| `CAP-21-medical-devices.md` | Bluetooth medical devices | `@kiorly/medical-devices` | `kuxf.medical_devices` | yes for adapters; parsers no |
| `CAP-22-health-data.md` | HealthKit, Health Connect, Huawei Health | `@kiorly/health-data` | `kuxf.health_data` | yes, plus store review |
| `CAP-23-wearables.md` | Wearables | `@kiorly/health-data` (`wearables` entry) | `kuxf.wearables` | metadata confirmation only |
| `CAP-26-handoff.md` | Mobile-to-desktop handoff | `@kiorly/handoff` | `kuxf.handoff` | QR to app-open on both OSes |
| `CAP-28-on-device-ai.md` | On-device AI | `@kiorly/on-device-ai` | `kuxf.on_device_ai` | yes (eligible devices, a model) |
| `CAP-27-ar.md` | AR | `@kiorly/ar` (deferred) | `kuxf.ar` | yes |

Table order is the recommended build order. All kill switches are Module flags, default ON, no launch gate named; registering them in the contracts catalogue is each package owner's first additive PR.

## Shared conventions used by every note
- Native work only behind injected ports; absence of a port, a platform or a permission returns an explicit `unsupported` result with a reason, never a guess and never a silent fallback to a cloud service.
- No sensitive data in links, notifications, lock screens, widgets, telemetry, logs or crash reports; no biometric templates; no central patient index; no paid SDK; no new dependency in these notes.
- AI-influenced output follows the Global Experience Standard pattern labels (`Deterministic`, `AI suggestion`, `Human-approved`, `Experimental`); nothing is applied to a clinical record without a named human.
- Offline classes A to E from `../WAVE_PLAN.md` section 2; ar, en, fr, es with RTL (clinical left and right and imaging never mirrored); native-speaker review remains a founder-held item (strings stay `MACHINE_DRAFT`).
- Evidence: FIXTURE_TESTED is the ceiling for pure code; `DEVICE_VERIFIED` needs a device report. Nothing here is DEPLOYED.
