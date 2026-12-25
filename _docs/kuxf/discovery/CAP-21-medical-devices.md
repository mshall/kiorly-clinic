# CAP-21 Bluetooth medical devices: discovery note

Version 0.1, 26 Dec 2026, W449 (KUXF-19). Status: DISCOVERY. Docs only: no package, no dependency, no native code, no deploy. Evidence labels: CODE-READ, CONFIRMED (read on an official page), UNVERIFIED. Index and conventions: `README.md` in this folder.

## 1. Decision summary
- Build order position: 2 of 7 (after CAP-25). Pure part first: GATT byte parsers, unit normalisation, plausibility rules, provenance model. Native BLE adapters last, behind injected ports, with device evidence.
- Logical package `@kiorly/medical-devices` (own semver). Kill switch `kuxf.medical_devices` (Module, default ON, no gate named; to be registered in contracts by the package owner).
- Without a native adapter every call returns an explicit `unsupported` result. The package never guesses, never falls back to a cloud service.

## 2. What exists today (CODE-READ)
| Where | What | Reuse |
|---|---|---|
| pharmacy `modules/devices/*` | device compatibility registry, simulated evidence (server side) | the registry vocabulary (device kind, vendor model) is the catalogue; do not duplicate it |
| lab `apps/gateway` | instrument protocols (analysers, not patient-held devices) | different domain; no reuse beyond naming |
| health-twin connector registry | provider-agnostic ingest with normalisation, real platforms listed `not_integrated`, consumer-wellness assurance labels | server-side destination for readings; the label vocabulary is reused |
| business-mobile `Docs/STORE.md` | states: no Bluetooth/HealthKit/Health Connect use | store declarations change when an app adopts this: see section 6 |
| any app, any repo | search for BLE libraries, `NSBluetooth*` keys, `BLUETOOTH_*` permissions found nothing (CODE-READ, 26 Dec) | no code to consolidate |
Component repos searched (ui-components, backend-components): nothing relevant. Result: new package, small, interface-first.

## 3. Platform facts (official sources, read 26 Dec 2026)
| Fact | Platform | Source | Status |
|---|---|---|---|
| `CBCentralManager` is the central role; scanning needs state `poweredOn` | iOS | developer.apple.com/documentation/corebluetooth/cbcentralmanager | CONFIRMED |
| `CBManagerAuthorization`: allowedAlways, denied, notDetermined, restricted (iOS 13+) | iOS | .../corebluetooth/cbmanagerauthorization | CONFIRMED |
| Info.plist key `NSBluetoothAlwaysUsageDescription` required, app can be terminated without it | iOS | .../bundleresources/information-property-list/nsbluetoothalwaysusagedescription | UNVERIFIED (page returned title only) |
| Background use needs `UIBackgroundModes` `bluetooth-central`; background scan results are coalesced; state restoration uses a restore identifier | iOS | Apple archived Core Bluetooth background guide | CONFIRMED |
| Background scans must name service UUIDs | iOS | not on the page read | UNVERIFIED |
| API 31+: `BLUETOOTH_SCAN` and `BLUETOOTH_CONNECT` runtime permissions ("Nearby devices"); legacy `BLUETOOTH`/`BLUETOOTH_ADMIN` get `maxSdkVersion=30`; API 30 and lower need `ACCESS_FINE_LOCATION` | Android | developer.android.com/develop/connectivity/bluetooth/bt-permissions | CONFIRMED |
| `neverForLocation` flag on `BLUETOOTH_SCAN` allowed when location is never derived; some beacons are then filtered | Android | same | CONFIRMED |
| Unfiltered BLE scans stop when the screen turns off; use `ScanFilter`; Companion Device Manager (API 26+) scans without location | Android | developer.android.com/reference/android/bluetooth/le/BluetoothLeScanner | CONFIRMED |
| SIG 16-bit service numbers: Glucose 0x1808, Blood Pressure 0x1810, Health Thermometer 0x1809, Pulse Oximeter 0x1822, Weight Scale 0x181D, Continuous Glucose Monitoring 0x181F | all | Bluetooth SIG public assigned-numbers `service_uuids.yaml` | CONFIRMED |
| Characteristic numbers (Glucose Measurement 0x2A18, Blood Pressure Measurement 0x2A35, Temperature Measurement 0x2A1C, PLX Spot-check 0x2A5E, Weight Measurement 0x2A9D) | all | not read in this pass | UNVERIFIED, read the SIG `characteristic_uuids.yaml` before coding |
| Web Bluetooth: Chromium family only (Chrome 56+, Edge 79+, Samsung Internet); not Safari, not Firefox; secure context; `requestDevice()` needs a user gesture; MDN marks it experimental | web | developer.mozilla.org Web_Bluetooth_API, caniuse.com/web-bluetooth | CONFIRMED |
| GATT blocklist for Web Bluetooth | web | not on the MDN page | UNVERIFIED |
| Expo SDK reference lists no BLE module; native-code libraries need a development build (not Expo Go) | Expo | docs.expo.dev/versions/latest, /workflow/using-libraries | CONFIRMED (summary read), absence not full-text checked |
| Huawei/HarmonyOS BLE and permissions | Huawei | not read (pages unreadable to the fetcher) | UNVERIFIED |
| IEEE 11073 PHD profile family; whether SIG qualification is needed to read standard characteristics | all | not on a page read | UNVERIFIED |

## 4. Proposed shared-package API (interface level; nothing built)
Style follows the merged Wave 4 packages (`@kiorly/wallet`, `@kiorly/nfc`: discriminated unions, closed shapes, injected native ports, no key or secret in the package).
```ts
type DeviceKind = 'glucose' | 'blood_pressure' | 'pulse_oximeter' | 'thermometer' | 'weight_scale'; // CGM later, separate review
type Unsupported = { status: 'unsupported'; reason: 'platform' | 'no_native_port' | 'permission_denied' | 'bluetooth_off' | 'kill_switch' | 'device_not_supported' };
interface BlePort {                       // injected by the app (native adapter, device evidence needed)
  availability(): Promise<'available' | 'off' | 'unauthorized' | 'unsupported'>;
  requestPermission(): Promise<'granted' | 'denied'>;
  scan(filter: { serviceUuids: string[]; timeoutMs: number }): AsyncIterable<DiscoveredDevice>; // no MAC address leaves the port
  readMeasurements(deviceHandle: string, kind: DeviceKind): AsyncIterable<Uint8Array>;           // raw characteristic bytes
}
// Pure and fully testable without a device:
parseMeasurement(kind: DeviceKind, bytes: Uint8Array): ParsedReading | { status: 'malformed'; field: string };
normalise(reading: ParsedReading): Reading;      // canonical units (mmol/L and mg/dL both stated; mmHg; %SpO2; Celsius; kg), SFLOAT decoding
plausible(reading: Reading): 'ok' | 'implausible'; // hard physiological bounds only, never a clinical threshold
interface Reading { kind: DeviceKind; value: number; unit: string; takenAt: string; deviceClockSkewMs: number | null;
                    source: 'device_ble'; deviceHandleHash: string; confirmedByHuman: false }
createMedicalDevices(config: { ble?: BlePort; killSwitch: () => boolean }): { pair(kind): Promise<PairResult | Unsupported>; capture(kind): Promise<CaptureResult | Unsupported> };
```
Rules baked into the API: a reading is created with `confirmedByHuman: false` and is only promoted by the product after a person confirms patient identity and the value (clinical human factors, Global Experience Standard section 6); the package never writes to a chart, never raises a clinical alert, never labels a value "normal" or "abnormal".

## 5. Kill switch
`kuxf.medical_devices`, Module, default ON. Off means every call returns `unsupported/kill_switch`; previously stored readings are untouched. No launch gate is named. Registration in the contracts flag catalogue is the package owner's first PR (additive, regenerate with `node scripts/generate-flags.mjs`, as W430 did). Not registered by this note.

## 6. Data handling, privacy, clinical safety
- A BLE hardware address is a persistent identifier: it stays inside the native port; the package sees an opaque handle and stores only a salted hash. Never logged, never in telemetry, never in a link, notification or crash report.
- Readings are health data: stored only through the product's existing encrypted offline vault (CAP-03 classes: a captured reading is a class C local draft until a person confirms it, then a class D queued write with server re-validation and conflict parking, as quick vitals are today; never class E) and sent only to the product's own tenant-scoped API. No third-party SDK, no analytics on readings.
- Device clock skew and duplicate delivery are real (devices replay stored records): idempotency key = (device handle hash, sequence number, timestamp); skew recorded, never silently "corrected".
- Consumer devices are not validated medical devices for Kiorly's purposes: every reading carries the assurance label `consumer_wellness` (health-twin vocabulary) unless a device model is listed in the pharmacy compatibility registry with validation evidence. No diagnosis, no automatic dose or treatment suggestion. Regulatory classification of any use is outside this note (specialist review policy: advisory checklists only).
- Store declarations: business-mobile `STORE.md` currently says no Bluetooth/health sensors. Adopting this changes the Apple and Google health declarations: a human release step, listed as a blocker for adoption (not for the package).
- Permissions are requested at the moment of use, with a purpose string in ar/en/fr/es; denial is a normal state with a manual-entry path.

## 7. Accessibility, languages, offline
- Pairing and capture screens: screen-reader labels, no colour-only state, large targets, a manual-entry alternative at all times (BLE failure never blocks care). ar/en/fr/es strings; numbers shown with the product's existing locale formatting; units always visible; RTL for text, numbers keep their own direction.
- Offline: capture works offline (BLE is local); persistence per CAP-03 class; sync per CAP-04 with idempotency.

## 8. Test plan
1. Parsers: byte-vector tests per characteristic, hand-built from the SIG GATT specification (read the specification PDFs first: UNVERIFIED today). Include SFLOAT special values (NaN, NRes, infinity), flag combinations, truncated frames, trailing bytes.
2. Property tests: normalise is monotone and unit round-trips within rounding; plausible never rejects a value inside bounds.
3. Mutation run of the parsers (W423/W430 pattern: hand-made mutations, survivors become tests).
4. Port contract tests with a fake `BlePort`: permission denied, Bluetooth off, mid-stream disconnect, duplicate records, clock skew.
5. PHI/identifier sentinel test: no handle, address or value appears in any log or error string.
6. Device evidence (UNVERIFIED until run): one glucometer, one cuff, one oximeter on an iPhone and an Android phone; Huawei device separately.

## 9. Risks
| Risk | Mitigation |
|---|---|
| Vendor devices use proprietary GATT services, not the SIG ones | scope to SIG profiles only; unsupported device returns `device_not_supported`; the compatibility registry lists what is tested |
| Wrong decode shown to a clinician | parsers only after reading the specification; mutation tests; plausibility bound; human confirmation before it enters a record |
| iOS background and Android screen-off scan limits | foreground capture first; background sync is a later, separately evidenced increment |
| Store review of health declarations | listed blocker for adoption; human step |
| Expo has no BLE module | adapter via the Expo Modules API or a vetted third-party library in a later native lane (no dependency added here) |

## 10. Size and device needs
- Interface + parsers + tests: M (about the size of `@kiorly/nfc`). Native adapters (iOS, Android, Huawei): L each, **physical devices and test hardware required** (UNVERIFIED until run). Parsers need no device.
- Dependencies: none for the package; adapter library choice is a later decision (no paid SDK).

## 11. Open items
Read SIG GATT specification PDFs and `characteristic_uuids.yaml`; confirm Apple Info.plist key text; Huawei BLE facts; whether any pharmacy device model has validation evidence to lift the `consumer_wellness` label (product owner).
