# CAP-22 Health platform data (HealthKit, Health Connect, Huawei Health): discovery note

Version 0.1, 26 Dec 2026, W449 (KUXF-19). Status: DISCOVERY. Docs only. Labels: CODE-READ, CONFIRMED (official page read), UNVERIFIED. Conventions: `README.md` here.

## 1. Decision summary
- Logical package `@kiorly/health-data` (own semver), also home of the CAP-23 wearable-source metadata. Kill switch `kuxf.health_data`, Module, default ON, no gate named.
- Default design: **read-only, per-data-type, purpose-bound, user-initiated**. No write-back to HealthKit or Health Connect, no background read in the first increment, no server upload without a separate explicit consent for each data type.
- Pure first: permission model, data-type catalogue, normalised sample shape, consent record, availability and denial semantics. Native adapters need devices and store review.

## 2. What exists today (CODE-READ)
| Where | What | Reuse |
|---|---|---|
| health-twin `src/twin/devices.ts`, `ingest.ts` | provider-agnostic connector registry and normalisation; real platforms listed `not_integrated`; sandbox fixture only; consumer-wellness assurance labels | server destination and label vocabulary; the normalised sample shape here must map 1:1 to its ingest input |
| business-mobile `Docs/STORE.md` | declares: no HealthKit, no Health Connect, not a consumer fitness app | must be revised before any app adopts this (section 6) |
| marketplace patient app | no health-platform code (CODE-READ lockfile and source search, 26 Dec) | none |
| backend-components, ui-components | nothing relevant | none |
Result: no consolidation work; new package with a server-side registry already waiting.

## 3. Platform facts (official sources, read 26 Dec 2026)
| Fact | Platform | Source | Status |
|---|---|---|---|
| Entitlements `com.apple.developer.healthkit` and `com.apple.developer.healthkit.access` (types needing extra permission); clinical records checkbox only if used, App Review may reject unused | iOS | developer.apple.com/documentation/healthkit/setting-up-healthkit | CONFIRMED |
| Info.plist `NSHealthShareUsageDescription`, `NSHealthUpdateUsageDescription` | iOS | .../healthkit/authorizing-access-to-health-data | CONFIRMED |
| `NSHealthClinicalHealthRecordsShareUsageDescription` | iOS | same family | UNVERIFIED |
| A denied read is hidden from the app: reads return only the app's own samples; the only detectable state is limited access via `getEarliestAuthorizedSampleDate` | iOS | authorizing-access page | CONFIRMED |
| `HKHealthStore.isHealthDataAvailable()`: iPadOS 17+ has HealthKit data, iPadOS 16 and earlier returns false; enterprise restrictions can disable | iOS | .../hkhealthstore/ishealthdataavailable() | CONFIRMED |
| App Review 5.1.3: no advertising, marketing or data-mining use of health data (exceptions: direct user benefit, permissioned research); no false data into HealthKit; no personal health information in iCloud | iOS | developer.apple.com/app-store/review/guidelines | CONFIRMED (first 100k of 114k characters read) |
| Health Connect: SDK API 26+, Health Connect app needs API 28+; built into Android 14 as a framework module, a Play app for 13 and below | Android | developer.android.com/health-and-fitness/health-connect/get-started | CONFIRMED |
| Per-type manifest permissions (for example `android.permission.health.READ_HEART_RATE`); rationale activity for `androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE`; from Android 14 an activity-alias for `VIEW_PERMISSION_USAGE`; `getSdkStatus`; permissions revocable at any time | Android | same | CONFIRMED |
| Background read needs `READ_HEALTH_DATA_IN_BACKGROUND` plus a `getFeatureStatus` check | Android | .../guides/health-connect/develop/read-data | CONFIRMED |
| Default read window is 30 days before the first grant; older data needs `PERMISSION_READ_HEALTH_DATA_HISTORY`; reinstall resets the window; on Android 14+ an app reads its own data without limit | Android | same | CONFIRMED |
| Play requires a per-data-type declaration in the Play Console Health apps form, minimum types only, privacy policy must match what Health Connect shows | Android | .../health-connect/publish/declare-access | CONFIRMED (the Play Health apps policy page itself was not fetched) |
| Huawei Health Kit / Health Service Kit: two-stage scope approval (test scopes about 15 working days, user cap, then formal review about 15 working days), history is a separate scope, user cap lifted only for enterprise developers | Huawei | developer.huawei.com (pages unreadable, search snippets only) | UNVERIFIED, dated |
| Expo SDK reference lists no HealthKit or Health Connect module; native libraries need a development build | Expo | docs.expo.dev | CONFIRMED (absence from a summarised page) |
| Standard web API for reading health data | web | no official page found | UNVERIFIED, treat web as `unsupported` |

## 4. Proposed shared-package API (interface only)
```ts
type HealthType = 'steps' | 'heart_rate' | 'resting_heart_rate' | 'blood_pressure' | 'blood_glucose' | 'oxygen_saturation'
                | 'body_temperature' | 'weight' | 'height' | 'sleep_session';    // closed catalogue, extended by PR only
type Source = 'healthkit' | 'health_connect' | 'huawei_health';
type Unsupported = { status: 'unsupported'; reason: 'platform' | 'no_native_port' | 'store_not_declared' | 'kill_switch' | 'source_unavailable' };
interface HealthPort {                                    // injected native adapter, one per source
  source: Source;
  availability(): Promise<'available' | 'needs_install' | 'unavailable'>;
  requestRead(types: HealthType[]): Promise<{ granted: HealthType[] }>;  // iOS cannot reveal denial: see below
  read(type: HealthType, range: { from: string; to: string }): Promise<RawSample[]>;
}
interface HealthSample { type: HealthType; value: number; unit: string; start: string; end: string; source: Source;
                         origin: 'device' | 'manual_entry' | 'unknown'; assurance: 'consumer_wellness'; confirmedByHuman: false }
planConsent(types: HealthType[], purpose: ConsentPurpose): ConsentPlan;   // pure; one purpose string per type, ar/en/fr/es keys
createHealthData(config: { ports: HealthPort[]; killSwitch: () => boolean; consent: ConsentStore }): {
  connect(types: HealthType[], purpose: ConsentPurpose): Promise<ConnectResult | Unsupported>;
  readSamples(type: HealthType, range): Promise<ReadResult | Unsupported>;
  disconnect(type: HealthType): Promise<void>;           // revoke app-side consent, delete cached samples; platform grant is revoked by the user in the OS
}
```
`ReadResult` distinguishes `{ status: 'samples', items }`, `{ status: 'no_data_or_not_permitted' }` (the only honest answer on iOS, never shown as "normal" or "0") and `{ status: 'limited' }` where the platform reports it.

## 5. Kill switch
`kuxf.health_data`, Module, default ON, no gate named. Off: `connect` and `readSamples` return `unsupported/kill_switch`, cached samples are purged on next launch (documented, tested), consent records kept for audit. Registered by the package owner in contracts (additive).

## 6. Data handling, privacy, clinical safety
- Minimum necessary: request only the types a screen shows; one purpose per type; no "all data" requests. Matches the Play minimum-types rule and the Apple 5.1.3 rules.
- Never use for advertising, marketing, scoring or analytics; never place in iCloud or any third-party storage; never in notifications, widgets, lock screens, deep links, share links, crash reports, telemetry or logs.
- Server upload is separate from reading: it needs a per-type, per-purpose consent record (who, when, version of text), tenant-scoped storage, deletion on withdrawal, and goes only to the product API (health-twin ingest on the server side). No central patient index.
- Provenance matters clinically: manual entries and third-party app data are not device measurements. The sample carries `origin`; the UI labels it. Wellness data is never presented as a clinical measurement, never auto-written into a chart, never used to trigger a clinical alert or dose suggestion. Label per the Global Experience Standard: `Deterministic` for display of raw values; any derived score would be `AI suggestion` or `Experimental` and is out of scope here.
- iOS read denial is indistinguishable from no data: the UI must say "no data available here" and offer manual entry, never "all normal".
- Store and program gates (human, not agent): Apple entitlement and App Review answers; Play Console Health apps declaration (per type) and matching privacy policy; the business-mobile store answers ("no HealthKit, no Health Connect") must change in the same release; Huawei scope application (about 30 working days, UNVERIFIED) if the Huawei channel is wanted. These are adoption blockers, not package blockers.
- Healthcare regulatory classification (software that interprets health data) is a specialist-review item; this package only transports and displays.

## 7. Accessibility, languages, offline
- Consent and permission screens: plain-language purpose per type in ar/en/fr/es (review by native speakers is a founder-held item, labelled MACHINE_DRAFT until then), RTL layout, numbers and units in the product locale, screen-reader order, no colour-only status, a visible "disconnect" action.
- Offline: reads are local to the phone; cached samples are a class A read cache (purge at sign-out and on disconnect); uploads are class D with server re-validation and idempotency key (source, type, start, end, value hash).

## 8. Test plan
1. Pure: consent planner, catalogue closure (unknown types refused), unit normalisation, sample shape to health-twin ingest mapping (contract test against the ingest schema in the private package, fixtures synthetic).
2. Port contract tests with fake ports: iOS-style hidden denial, Android revoked grant, source unavailable, needs_install, history-window boundary (30 days), duplicate samples across sources.
3. Kill switch: purge-on-off, no reads after off, audit record kept.
4. Sentinel test: no sample value or source id in any log or error string.
5. Mutation run (W423 pattern).
6. Device evidence (UNVERIFIED until run): iPhone with HealthKit data, Android 14 and Android 13 with the Health Connect app, Huawei device if in scope; store review dry run.

## 9. Risks
| Risk | Mitigation |
|---|---|
| Store rejection or wrong declarations | declarations updated in the same release; human step; clinical records entitlement NOT requested |
| Wellness data mistaken for clinical data | `assurance` and `origin` always present and displayed |
| Hidden iOS denial leads to false reassurance | closed result type, tested copy |
| Huawei approval path slow and unverified | Huawei adapter is a separate optional increment |
| Purpose creep (analytics, scoring) | package has no analytics port; review rule in the package README |

## 10. Size and device needs
Pure package and tests: M. Native adapters: L each, **physical devices and store accounts needed (UNVERIFIED)**. Dependencies for the package: none; adapter library decision later, no paid SDK.

## 11. Open items
Apple clinical-records key text; Play Health apps policy page; Huawei facts (needs a human or another fetch route); decision whether wearable-source metadata (CAP-23) ships in this package or its own entry (this note: same package, separate entry point).
