# CAP-23 Wearables: discovery note

Version 0.1, 26 Dec 2026, W449 (KUXF-19). Status: DISCOVERY. Docs only. Labels: CODE-READ, CONFIRMED, UNVERIFIED. Depends on `CAP-21-medical-devices.md` and `CAP-22-health-data.md`; read those first.

## 1. Decision summary
- **No separate wearable stack.** A wearable reaches a Kiorly app by one of three routes, in this order of preference: (1) the phone's health store (CAP-22: HealthKit, Health Connect), (2) a standard BLE health profile read directly (CAP-21), (3) a native watch companion app (out of scope, separate native targets).
- Deliverable for this capability: a small `wearables` entry point inside `@kiorly/health-data` (source-device metadata, freshness, last-sync, a closed `WearableKind` list) plus the policy below. Kill switch `kuxf.wearables`, Module, default ON, no gate named; it gates only the wearable metadata and UI affordances, not CAP-22 reads.
- Native watch apps (watchOS, Wear OS, HarmonyOS wearables) are NOT part of KUXF discovery output and need a founder decision before any work (separate binaries, store listings, review, maintenance).

## 2. What exists today (CODE-READ)
| Where | What | Reuse |
|---|---|---|
| health-twin connector registry | wearable-style providers listed `not_integrated`, consumer-wellness assurance labels, normalisation | destination and labels |
| any app | no wearable code, no watch targets (searched 26 Dec) | none |
Nothing to consolidate.

## 3. Platform facts (official sources, read 26 Dec 2026)
| Fact | Platform | Source | Status |
|---|---|---|---|
| iPhone, Apple Watch and visionOS each have their own HealthKit store and HealthKit syncs between them; old data is purged from the watch | Apple | developer.apple.com/documentation/healthkit/about-the-healthkit-framework | CONFIRMED |
| WatchConnectivity (`WCSession`) moves data and files between the iOS app and a watch app (iOS 9+, watchOS 2+) | Apple | developer.apple.com/documentation/watchconnectivity | CONFIRMED |
| A watchOS app requires a native Swift target | Apple | no page read | UNVERIFIED |
| Health Services on Wear OS 3+: `PassiveMonitoringClient`, `MeasureClient`, `ExerciseClient` | Android | developer.android.com/health-and-fitness/health-services | CONFIRMED |
| Health Connect is described as a hub for data from other apps | Android | developer.android.com/health-and-fitness/health-connect | CONFIRMED |
| Wear OS companion needs native Android code; exact Health Services to Health Connect relationship | Android | not on the page read | UNVERIFIED |
| Huawei Watch / HarmonyOS wearable data openness to third-party apps | Huawei | page unreadable to the fetcher | UNVERIFIED |
| Official statement that health stores (not direct BLE) are the main route for third-party apps to wearable data | all | none found | UNVERIFIED (design inference, not a vendor statement) |

## 4. Proposed shared-package API (interface only)
```ts
type WearableKind = 'smartwatch' | 'fitness_band' | 'smart_ring' | 'patch' | 'other_wearable' | 'unknown';
interface WearableSource { kind: WearableKind; viaStore: 'healthkit' | 'health_connect' | 'huawei_health' | 'ble_direct';
                           deviceLabel: string | null;   // as reported by the store, display only, never an identifier
                           lastSampleAt: string | null; lastSyncAt: string | null }
describeSources(samples: HealthSample[]): WearableSource[];            // pure, derived from sample origin metadata
freshness(source: WearableSource, now: string, policy: { staleAfterMinutes: number }): 'fresh' | 'stale' | 'never';
```
Everything else (permissions, reads, consent) is CAP-22 or CAP-21. If a platform cannot say which device produced a sample, the answer is `unknown`, never a guess. Results use the same `unsupported` union as CAP-22.

## 5. Kill switch
`kuxf.wearables`, Module, default ON, no gate named. Off: no wearable source cards or freshness text; underlying data paths follow `kuxf.health_data` and `kuxf.medical_devices` independently.

## 6. Data handling, privacy, clinical safety
- Same rules as CAP-22 (minimum types, no advertising or scoring, no sensitive data on lock screens, widgets or links).
- A wearable value is `consumer_wellness`, never a clinical measurement: no accuracy claim for any brand, no "your heart rate is normal", no automatic escalation. Alerts on wearable values are out of scope until a clinical safety case exists (specialist review policy).
- Staleness is a safety feature: always show "as of" time; a stale value is never presented as current.
- Device labels are display text from the store, not identifiers; never logged, never uploaded unless the user consents to the sample upload.
- Watch complications and notifications must follow the existing "no sensitive data on lock screens" rule: out of scope until a native lane exists.

## 7. Accessibility, languages, offline
Freshness and source text in ar/en/fr/es, RTL, time shown in the user locale with an explicit timezone when it differs from the clinic's. Offline: read cache only (class A); staleness label is computed locally from device time, with a note when device time is untrusted (CAP-04 clock handling).

## 8. Test plan
Pure tests only for this entry point: source derivation from sample metadata (including missing metadata), freshness boundaries (clock skew, future timestamps), unknown device handling, mutation run. Everything native waits for CAP-22 adapters; device evidence: one smartwatch syncing to an iPhone Health store and one to Health Connect (UNVERIFIED until run).

## 9. Risks
| Risk | Mitigation |
|---|---|
| Scope creep into watch apps | explicit out-of-scope here; founder decision required |
| Sample metadata too thin to identify the source on some platforms | `unknown` is a first-class value |
| Users read wellness data as clinical | labels and copy review |
| Huawei wearables not reachable by third parties | UNVERIFIED; treat as unsupported until a human reads the pages |

## 10. Size and device needs
Metadata entry point and tests: S. Anything native: not planned. Physical devices: needed only to confirm what metadata each store actually returns (UNVERIFIED).

## 11. Open items
Confirm watchOS and Wear OS native-target statements; Huawei wearable data access; a vendor-statement source for the "store first, BLE second" route (currently a design inference); founder decision on whether native watch apps are ever wanted.
