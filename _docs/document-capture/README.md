# Kiorly Document Capture standard (canonical)

Founder P0 directive, 24 Dec 2026, owner of this folder: W352 / DC-01. This is the ONE canonical document for paper-document capture. Other documents link here and never copy it.

## Folder map
| File | Content |
|---|---|
| `SDK_CONTRACT.md` | platform-neutral SDK contract (types and tests live in `kiorly-business-mobile` `packages/document-capture`) |
| `INVENTORY.md` | canonical inventory from source, reuse candidates, server pipeline already in place |
| `PLATFORM_FACTS.md` | verified and UNVERIFIED facts for VisionKit, ML Kit, Huawei, HarmonyOS, web |
| `EXECUTION_TRACKER.md` | execution status per product, workflow and platform (evidence statuses, no percentages) |
| `WORK_SPLIT.md` | proposed split DC-02..DC-16 with path ownership |

## The standard (rules for every agent and product)
1. Any feature that captures a paper document on a phone or browser uses the shared SDK (planned package `@kiorly/document-capture`). Never add a new document camera, scanner or crop implementation. QR and barcode scanning, video calls and audio are not paper-document capture and stay as they are.
2. Native first: iOS VisionKit, Android ML Kit Document Scanner, Huawei HMS adapter with no GMS dependency, web adapter on the existing browser capture; HarmonyOS NEXT only when demonstrated on a device.
3. Clinical originals, DICOM, wound, dermatology, dental and aesthetics photographs and calibrated 3D inputs are never transformed. The contract throws `TRANSFORMATION_FORBIDDEN` for every non-document mode (tested). Aesthetics capture and calibrated pipelines are owned by the private repository and are outside this programme.
4. On-device processing; no document content, file name, OCR text or location in logs, telemetry or analytics; metadata sanitised; synthetic fixtures only; no paid SDKs, no paid infrastructure.
5. Adapters load lazily; Google code never enters a Huawei build and Huawei code never enters a Google build; no Marketplace dependency (Kiorly for Business runs with the Marketplace absent); no AWS-specific dependency in the SDK.
6. Platform support (iOS, Android, Huawei, Harmony) is claimed only with physical-device evidence. Until then the tracker says `UNVERIFIED` or `NOT_STARTED`. Store distribution is reported separately: build, submitted, store-approved, available.
7. Default ON with a kill switch once a capability is complete and its gates pass (founder default-ON policy); deploy to TEST then LIVE per validated increment with the four separate statuses (implementation, TEST, LIVE, activation).
8. Size and OCR-accuracy savings are claimed only from the measured benchmark (DC-05).

## SDK home decision (no new repository, no microservice)
The SDK lives in the existing shared mobile package area: `kiorly-business-mobile` `packages/document-capture`, next to `packages/mobile-foundation`. That pattern already exists: `@kiorly/mobile-foundation` is built with `npm pack` and vendored as a tarball into both the staff app and the patient app (`kiorly-marketplace` `apps/mobile`), so a package there is consumed by the patient app without any Marketplace dependency flowing back into Business. The package core is pure TypeScript with zero dependencies; native adapters are separate lazy modules inside the same package folder (`adapters/*`, owned by DC-02, DC-03, DC-04). Web consumers (Clinic, Pharmacy, Lab, Dental, Radiology, Marketplace web) use the web adapter and the platform-neutral core through the same pinned tarball, and reuse `kiorly-ui-components` `FileField` for the picker. A new repository was considered and rejected: creating GitHub repositories is founder-gated and gives nothing that a package folder with a pinned tarball does not. A microservice was rejected outright because capture, quality checks and optimisation must run on the device. If the Business repository's release cadence ever blocks other products, the fallback is to promote the package unchanged to a founder-approved repository (the contract has no path dependency on its location).

## Definition of Done for any capture feature
- Uses the SDK; the screen's row in the inventory is migrated and its tracker row reaches at least `CI_VERIFIED` (unit and component tests, negative paths, RTL and ar/en/fr/es strings, accessibility pass).
- Mode is explicit and reviewed; any non-document mode has a test that a transformation throws.
- Server pipeline unchanged or additive (type sniff, malware scan, checksum, limits); backward-compatible API.
- No document content in logs; telemetry only through `sanitiseTelemetry`.
- Platform support claims backed by a device-test matrix row (`DEVICE_VERIFIED`).
- TEST then LIVE deployment status and activation status reported separately.

## Review checklist (reviewer asks)
1. Does the diff add `getUserMedia`, `expo-camera`, `<input capture>`, an image picker or a canvas crop outside the SDK? (The fitness rule from DC-12 will fail it; until it exists, reviewers check by hand.)
2. Is the capture mode right for the document class, and is every clinical photograph in a CO mode?
3. Could any original be recompressed, resized, cropped or converted before upload? (`expo-camera` `quality` below 1 is such a case.)
4. Are logs, errors, analytics and file names free of content?
5. Are adapters lazy and is the build flavour free of the other vendor?
6. Is a platform claimed without a device run?
