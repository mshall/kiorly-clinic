# CAP-27 AR: discovery note

Version 0.1, 26 Dec 2026, W449 (KUXF-20). Status: DISCOVERY. Docs only. Labels: CODE-READ, CONFIRMED, UNVERIFIED. Conventions: `README.md` here.

## 1. Decision summary
- **Lowest-priority capability; recommend no package until a concrete education or exercise-guidance screen is owned.** When it is built, the first increment is the web-standard path (a 3D model viewed in the system AR viewer through a link), which needs no native module, no Expo module and no camera permission in the Kiorly app.
- Scope limited by the applicability matrix and the directive: education and exercise guidance only. **Never** for measurement, diagnosis, treatment planning or any surgical or aesthetic prediction (Aesthetics stays untouched).
- Logical package `@kiorly/ar` (own semver), thin: availability probe, launcher port, mandatory non-AR fallback. Kill switch `kuxf.ar`, Module, default ON, no gate named.

## 2. What exists today (CODE-READ)
| Where | What | Reuse |
|---|---|---|
| any app | no ARKit, ARCore, WebXR or model-viewer usage; only `@types/webxr` present in two lockfiles as a transitive type package (CODE-READ, 26 Dec) | none |
| health-twin (private package) | a body-parts 3D asset folder and a viewer prototype | asset source for educational anatomy; licence and attribution rules of the data set apply (credit stays, see section 6) |
| ui-components | no 3D viewer | none |
Spline, UI8, HorizonX, 21st.dev, UberDesigner and Forge were considered for the future viewer UI: n/a for this note (no UI built); lookups belong to the screen's own work.

## 3. Platform facts (official sources, read 26 Dec 2026)
| Fact | Platform | Source | Status |
|---|---|---|---|
| `ARConfiguration.isSupported` reports device support; all ARKit configurations need an A9 or later processor; gate the UI on it when AR is secondary; `UIRequiredDeviceCapabilities` `arkit` only if AR is core | iOS 11+ | developer.apple.com/documentation/arkit/arconfiguration/issupported | CONFIRMED |
| Camera usage description key for ARKit apps | iOS | developer.apple.com/documentation/arkit/verifying-device-support-and-user-permission | UNVERIFIED (page returned title only) |
| AR Quick Look: USDZ in Safari, Messages, Mail, News, Notes; iOS/iPadOS 12+; URL fragment options such as `allowsContentScaling=0` | iOS | developer.apple.com/augmented-reality/quick-look | CONFIRMED |
| `rel="ar"` anchor markup for Safari | iOS | same | UNVERIFIED (shown only in examples) |
| Google Play Services for AR is a separate Play-updated app; `ArCoreApk.checkAvailability()` (can return `UNKNOWN_CHECKING`); AR Required needs API 24; supported devices come from a published list | Android | developers.google.com/ar/develop/java/enable-arcore | CONFIRMED |
| Scene Viewer: ARCore device on Android 7.0+, recent Play Services for AR and Google app; modes `ar_preferred`, `3d_preferred` (default), `3d_only`; `file` takes glTF or glb; `S.browser_fallback_url`; falls back to 3D when AR services are missing | Android | developers.google.com/ar/develop/scene-viewer | CONFIRMED |
| `<model-viewer>`: `ar` attribute enables AR on supported Android; `scene-viewer` in `ar-modes` uses the native viewer; otherwise a built-in 3D view | web | developers.google.com/ar/develop/scene-viewer (as described there); modelviewer.dev | CONFIRMED via Scene Viewer page; full `ar-modes` list (webxr, scene-viewer, quick-look) UNVERIFIED |
| WebXR Device API: secure context only; MDN marks limited availability and experimental; modes `immersive-ar`, `immersive-vr`, `inline`; a Permissions Policy can block it; Chrome 79+ (Android mirrors), Safari, Safari iOS and Firefox not supported | web | developer.mozilla.org WebXR_Device_API, XRSystem/isSessionSupported; MDN compat data | CONFIRMED (compat data file is a raw GitHub source: supporting evidence) |
| Safari on visionOS WebXR support | visionOS | not found | UNVERIFIED |
| Expo has no official AR module; native route is the Expo Modules API; `expo-gl` is a GL surface, not AR | Expo | docs.expo.dev/versions/latest/sdk/gl-view, /modules/overview | CONFIRMED for expo-gl and Modules API; "no official AR module" UNVERIFIED (negative search) |
| Cloud Anchors and Geospatial send sensor data (camera, location) to Google; apps must show a notice; ARCore use needs a prominent disclosure | Android/iOS via ARCore | developers.google.com/ar/develop/privacy-requirements | CONFIRMED |
| Plain world tracking keeps camera frames on the device | all | no official sentence found | UNVERIFIED (inference) |
| Huawei AR Engine | Huawei | page unreadable | UNVERIFIED |
| Official accessibility guidance (reduce motion, non-AR alternative) for AR | all | none found | UNVERIFIED |

## 4. Proposed shared-package API (interface only; build deferred)
```ts
type ArSupport = { status: 'available'; path: 'quick_look' | 'scene_viewer' | 'webxr' } | Unsupported;     // reasons: platform, no_native_port, kill_switch, device_not_supported, services_missing
interface ArLauncherPort {                      // injected: opens a system viewer; the app never reads camera frames
  probe(): Promise<'quick_look' | 'scene_viewer' | 'webxr' | 'none'>;
  open(model: ModelRef, options: { allowScaling: boolean; fallbackUrl: string }): Promise<'opened' | 'cancelled' | 'failed'>;
}
interface ModelRef { id: string; glbUrl: string; usdzUrl: string; license: 'cc-by' | 'cc0' | 'kiorly-owned' | string; attribution: string; purpose: 'education' | 'exercise_guidance' }
createAr(config: { launcher?: ArLauncherPort; killSwitch: () => boolean }): { support(): Promise<ArSupport>; view(model: ModelRef): Promise<ViewResult> }
// ViewResult always includes the non-AR fallback: { kind: 'ar_opened' | 'viewer_3d' | 'text_and_images'; ... }
```
The `purpose` field is a closed union: any other purpose is a type error and a runtime refusal.

## 5. Kill switch
`kuxf.ar`, Module, default ON, no gate named. Off: the AR button is hidden and the 3D or text content remains.

## 6. Data handling, privacy, clinical safety
- System-viewer path: the app does not access the camera; the OS viewer does. No frames, no tracking data, no model-placement data are collected. No Cloud Anchors, no Geospatial, no sharing sessions (those send sensor data to Google).
- Content: educational or exercise-guidance models only, each with licence and attribution recorded (the body-parts data set credit stays visible); no patient-specific scans, photos or reconstructions (those would be clinical originals or Aesthetics territory: out of scope).
- Always show a plain statement that the view is illustrative and not a measurement or diagnosis; label `Deterministic` (static model) in the Global Experience Standard sense.
- Camera permission and ARCore disclosure only if a later native path is chosen; the disclosure text must then be shown as the platform requires.
- Exercise guidance: movements shown must come from clinician-reviewed content (physio owner), not from generated poses.

## 7. Accessibility, languages, offline
AR is an enhancement only: every AR view has an equivalent 3D viewer and a text-and-image alternative with alt text; honour reduced motion; do not require a gesture that needs two hands or precise motor control; ar/en/fr/es captions, RTL layout of the surrounding screen (models are never mirrored: clinical left/right preserved). Offline: model files are class A cached assets with an explicit size shown before download; AR view needs no network once cached.

## 8. Test plan
Pure: support-resolution table (platform x probe results), purpose refusal, fallback always present, licence and attribution required, kill switch. Contract tests with a fake launcher (cancelled, failed, services missing). Mutation run. Device evidence UNVERIFIED: AR Quick Look on one iPhone, Scene Viewer on one ARCore-supported Android, behaviour on non-supported phones and on a Huawei device.

## 9. Risks
| Risk | Mitigation |
|---|---|
| Illustrative AR mistaken for clinical measurement | closed purpose, disclaimer, no measurement tools |
| Asset licences | licence and attribution required fields; no paid raw assets in public repos |
| Device fragmentation (ARCore list, Huawei) | probe plus fallback; AR never required |
| Scope creep into Aesthetics or surgical planning | explicit refusal; founder-held areas |
| Large model downloads on poor networks | CAP-05 data-saver policy and CAP-06-style size budget |

## 10. Size and device needs
Interface and tests: S. Web link path: S. Native module: L and not recommended. Devices required for any claim (UNVERIFIED).

## 11. Open items
Camera key text, `rel="ar"` markup, `ar-modes` list, visionOS WebXR, Huawei AR Engine, official accessibility guidance; which education or exercise screen would use it (no owner today).
