# Native device verification matrix (KUXF-NATIVE-1, KUXF-WALLET-SIGN-1)

Version 0.1, 26 Dec 2026, W482. **Every row is PLANNED. No result is claimed.** A row becomes `DEVICE_VERIFIED` only when a person has run the scenario on a physical device and attached evidence (screen recording or photo with date, build id, device model, OS version, adapter version). Fixture runs, simulators and emulators never fill the Actual column. Design: `WALLET_AND_NATIVE_PLATFORM_DESIGN.md`. Existing authorized test devices only; no purchase.

## 1. Columns
Platform, OS version, device model, capability, native adapter version, scenario, expected, actual, evidence, date. Status values: PLANNED, IN_PROGRESS, PASSED, FAILED, BLOCKED, UNSUPPORTED_CONFIRMED. Empty cells are intentional.

## 2. Scenario catalogue (ids are stable; one row per device per scenario)
### Wallet
| Id | Capability | Scenario | Expected |
|---|---|---|---|
| W-01 | wallet | Capability detection with wallet present | `available` only after the native port returned true |
| W-02 | wallet | Capability detection with wallet missing or disabled | `unavailable` or `unsupported` with reason, in-app code shown |
| W-03 | wallet | Issue and install a real appointment pass | Add sheet shown, pass installed, barcode value equals opaque ref |
| W-04 | wallet | User cancels the add sheet | `cancelled`, no pass, no success message |
| W-05 | wallet | Install the same pass twice | `already_added` or provider duplicate behaviour recorded |
| W-06 | wallet | Update (time change) | Installed pass shows new data without reinstall (or explicit UNSUPPORTED result recorded) |
| W-07 | wallet | Revoke from the server | Pass shows void or expired within the target window; scanning the barcode at the server is refused |
| W-08 | wallet | Replacement | New pass issued, old ref refused |
| W-09 | wallet | Expiry | Pass expires at its time |
| W-10 | wallet | Lock screen and backup review | No name, no clinic, no clinical text visible on lock screen or in pass file |
| W-11 | wallet | Offline add of an already signed pass and offline display | Behaviour recorded; no false success |
| W-12 | wallet | Arabic and RTL rendering, language switch | Strings correct, barcode not mirrored |
| W-13 | wallet | Region check (Egypt first; KSA, UAE when a device exists) | Availability recorded per provider |
| W-14 | wallet | Signing verified by the provider (pass accepted, no error log) | Accepted |
### NFC (read only)
| Id | Capability | Scenario | Expected |
|---|---|---|---|
| N-01 | nfc_reader | Availability: hardware present, setting on | `ready` |
| N-02 | nfc_reader | NFC switched off or no hardware | `off` or `no_hardware`, manual entry shown |
| N-03 | nfc_reader | Read a tag with a Kiorly MIME record | One opaque handle returned |
| N-04 | nfc_reader | Read a tag with a Kiorly link record | Handle through the link resolver |
| N-05 | nfc_reader | Foreign or malformed tag | `invalid_tag`, nothing stored |
| N-06 | nfc_reader | User cancels or time runs out | `cancelled` or `timeout` |
| N-07 | nfc_reader | Second session while one is active (iOS single session) | Refused, no crash |
| N-08 | nfc_reader | Entitlement missing build (iOS) | `not_entitled`, explicit unsupported, no success |
| N-09 | nfc_reader | Android 16 first-NFC-intent notice and user block | Handled, message actionable |
| N-10 | nfc_reader | Permission and settings recovery | Open settings path works |
| N-11 | nfc_reader | Tag writing, card emulation, UID read | Not offered (UNSUPPORTED by design) |
### Links, QR, storage, permissions
| Id | Capability | Scenario | Expected |
|---|---|---|---|
| L-01 | deep links | Universal link (iOS) and app link (Android) with association files | Opens the app on the right route; Huawei without GMS recorded |
| L-02 | deep links | Link needing sign-in then replay | Held and replayed once |
| Q-01 | barcode scan | QR scan with camera permission granted, denied, blocked | Each state handled, manual entry fallback |
| S-01 | secure storage | Store and read a secret, app reinstall, device passcode removed | Behaviour recorded |
| P-01 | permissions | Request, deny, deny with do-not-ask-again, open settings | Broker states match the OS |
| X-01 | all | Kill switch OFF | Feature hidden, nothing stored removed |

## 3. Device rows (all PLANNED)
Fill by adding rows below; keep the stable scenario id. Starter set (device models are placeholders until the founder names the existing authorized devices):

| Platform | OS version | Device model | Capability | Native adapter version | Scenario | Expected | Actual | Evidence | Date | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| iOS | | | wallet | | W-01..W-14 | per catalogue | | | | PLANNED |
| iOS | | | nfc_reader | | N-01..N-11 | per catalogue | | | | PLANNED |
| iOS | | | deep links, QR, storage, permissions | | L-01, L-02, Q-01, S-01, P-01, X-01 | per catalogue | | | | PLANNED |
| Android (Google Play services) | | | wallet | | W-01..W-14 | per catalogue | | | | PLANNED |
| Android (Google Play services) | | | nfc_reader | | N-01..N-11 | per catalogue | | | | PLANNED |
| Android (Google Play services) | | | deep links, QR, storage, permissions | | L-01, L-02, Q-01, S-01, P-01, X-01 | per catalogue | | | | PLANNED |
| Huawei (HMS, no GMS) | | | wallet | | W-01..W-14 | per catalogue; explicit UNSUPPORTED is an acceptable verified result | | | | PLANNED |
| Huawei (HMS, no GMS) | | | nfc_reader | | N-01..N-11 | per catalogue | | | | PLANNED |
| Huawei (HMS, no GMS) | | | deep links, QR, storage, permissions | | L-01, L-02, Q-01, S-01, P-01, X-01 | per catalogue | | | | PLANNED |
| HarmonyOS NEXT | | | all | | only if a device exists | | | | | PLANNED (UNVERIFIED platform) |

## 4. Rules
- An unsupported platform that is verified as unsupported with a clear user message is a valid PASSED row (UNSUPPORTED_CONFIRMED).
- A scenario never counts if the native operation did not execute: a screen that says success without the OS dialog or tag read is a FAILED row.
- Evidence files: sanitized, synthetic data, no real patient or staff data, no keys, no real issuer ids in public repos (store the files in private storage and cite an id here).
- Support is claimed per platform x type x region only when all its W rows pass together with the acceptance list in the design document sections 10 and 11.
