# KUXF platform facts (official documentation, read-only research)

Version 0.1, researched 25 Dec 2026 by KUXF-01 (W353) through a delegated read-only research pass. Generic technical queries only; no project, user or patient data left the workstation. Only official vendor pages were used (Apple developer JSON doc endpoints, developer.android.com, developers.google.com, docs.expo.dev, MDN). Anything not confirmed on an official page is marked UNVERIFIED. Platform claims in product docs still require device evidence.

Reading notes:
- Expo pages were read from `/versions/latest/`; that this equals SDK 58 (the apps' SDK) is UNVERIFIED.
- Apple pages are JavaScript-rendered; their official JSON doc endpoints were read instead.
- developer.huawei.com pages returned empty content to the fetcher. Every Huawei statement below comes from search-result snippets only (not opened) and is marked "snippet only". Treat Huawei and HarmonyOS as UNVERIFIED until a human or a different fetch route reads the pages.
- Licensing and cost: no paid SDK or service is proposed anywhere in KUXF. Every statement about price or developer-program fees below is only what an official page said; where a page said nothing the item is UNVERIFIED. Founder approval is required before any paid item (directive).

## 1. Barcode and QR scanning
| Platform | API | Availability | On-device or server | Cost and licence | Notes |
|---|---|---|---|---|---|
| iOS | Vision `VNDetectBarcodesRequest`, AVFoundation `AVCaptureMetadataOutput`, VisionKit `DataScannerViewController` | Vision iOS 11+, AVCaptureMetadataOutput iOS 6+, DataScanner iOS 16+ (needs `isSupported` and `isAvailable` checks and a camera usage string) | UNVERIFIED (pages do not say) | pages state no cost: UNVERIFIED | Expo `launchScanner` on iOS uses DataScannerViewController |
| Android | Google ML Kit Barcode Scanning (bundled `com.google.mlkit:barcode-scanning` about 2.4 MB, or unbundled via Google Play services about 200 KB) | API 23+ | page does not use the term on-device: UNVERIFIED | page states no cost: UNVERIFIED | Expo `launchScanner` on Android uses the Google code scanner; the engine behind `CameraView` barcode props is not named by Expo: UNVERIFIED |
| Huawei HMS | HMS Scan Kit (default view, customised view, bitmap modes), snippet only | UNVERIFIED | snippet: SDK privacy text says data is used on the device but also lists a network permission; a forum post says it runs without internet. Not official: UNVERIFIED | "free" appears only in an old forum post: UNVERIFIED | whether ML Kit or `expo-camera` scanning works without Google Play services: UNVERIFIED (only the bundled ML Kit variant avoids the Play services dependency, per the page) |
| Web | not researched (BarcodeDetector support not confirmed) | UNVERIFIED | | | libraries or keyboard-wedge scanners possible |
Official pages opened: developer.apple.com tutorials data JSON for vision, avfoundation, visionkit; developers.google.com/ml-kit/vision/barcode-scanning/android; docs.expo.dev camera.

## 2. Biometrics and passkeys
- iOS LocalAuthentication: the app "never gains access to any of the underlying authentication data" and receives only a Boolean result (Apple page, confirmed).
- Android BiometricPrompt: `BIOMETRIC_STRONG` (Class 3), `BIOMETRIC_WEAK` (Class 2), `DEVICE_CREDENTIAL`; `CryptoObject` supports Signature, Cipher, Mac, KeyAgreement; auth-per-use keys are documented for high-value actions such as updating health records; on Android 10 and lower `DEVICE_CREDENTIAL` combinations are not supported. The page does not say apps never receive templates (callbacks return success or error only): UNVERIFIED as a sentence.
- `expo-local-authentication`: Android and iOS only; `biometricsSecurityLevel` default weak, optional strong; iOS falls back to passcode without the Face ID usage key; returns only success or error.
- Passkeys: Apple `ASAuthorizationPlatformPublicKeyCredentialProvider` (associated domain with `webcredentials`, keys in iCloud Keychain, private key stays on device; minimum iOS version not stated on the page read: UNVERIFIED, WKWebView checks need iOS 16.4+). Android Credential Manager (API 28+; private key held by a credential provider; behaviour without Google Play services UNVERIFIED). Web WebAuthn Level 4 per MDN, secure context, conditional UI via `mediation: "conditional"`. Huawei and HarmonyOS FIDO2 or passkey: UNVERIFIED (no official page found).
- Cost: free to use; developer-program fees not stated on the pages read: UNVERIFIED.
- Kiorly state: Passport IdP already runs WebAuthn on the server (registry CAP-02); mobile apps use the OS prompt only for a local lock.

## 3. NFC
- iOS Core NFC `NFCNDEFReaderSession`: iOS 11+, one active session at a time, entitlement `com.apple.developer.nfc.readersession.formats`; usage-description key and `readingAvailable` semantics UNVERIFIED on the pages read.
- Android `NfcAdapter`, `NdefMessage`, `NdefRecord`, permission `android.permission.NFC`; Android 16 notifies the user at the first NFC intent and lets them block the app; Android 17 (API 37) shows an "open link" notification for link tags and requires `DISPATCH_NFC_MESSAGE` for later target SDKs; `ACTION_TAG_DISCOVERED` is deprecated.
- Web NFC `NDEFReader`: MDN marks it experimental and not Baseline. "Chrome Android only", secure-context and user-gesture requirements: UNVERIFIED (not on the page fetched).
- HMS and HarmonyOS NFC: UNVERIFIED.

## 4. Widgets, shortcuts, app intents
- iOS WidgetKit (iOS 14+) covers widgets, Live Activities and controls; Lock Screen widgets, controls and Live Activities are visible on the Lock Screen, so patient data must stay out of them (directive rule). App Intents (iOS 16+) and App Shortcuts surface in Siri, Spotlight, Shortcuts and the Action button.
- Android: Jetpack Glance builds App Widgets with Compose-style APIs (in active development). Lock-screen widget behaviour, classic App Widgets and App Shortcuts: pages not read, UNVERIFIED.
- HarmonyOS Form Kit (snippet only): ArkTS widgets declared in `form_config.json` via `FormExtensionAbility`, several refresh modes. HMS service widgets outside Harmony: UNVERIFIED.

## 5. Wallet passes
- Apple PassKit: signing with a Pass Type ID certificate and the NFC-pass entitlement: UNVERIFIED (the page read returned 404).
- Google Wallet API: an issuer account is required first (non-Android developers need a Google Cloud account); cost and country availability not on the page read: UNVERIFIED.
- Huawei Wallet Kit (snippet only): a supported countries and regions appendix exists; Egypt and MENA availability UNVERIFIED; pass servers are regional.
- No wallet pass may carry sensitive data (directive). No paid signing service is proposed.

## 6. Speech
- Apple `SFSpeechRecognizer`: one locale per recognizer; some languages "might require an Internet connection"; a network service with rate limits and a one-minute task cap; `supportsOnDeviceRecognition` reports offline capability; the page advises against sending sensitive speech such as health data. `requiresOnDeviceRecognition` not on the page read and Arabic support: UNVERIFIED.
- Android `SpeechRecognizer`: documented as "likely to stream audio to remote servers"; `createOnDeviceSpeechRecognizer` was added in API 31 and is now marked deprecated in favour of `createSpeechRecognizer` plus `EXTRA_PREFER_OFFLINE`; `checkRecognitionSupport` and `triggerModelDownload` came with API 33. Arabic language packs: UNVERIFIED.
- Web Speech API: MDN says audio may be sent to a web service on some browsers; `processLocally` is the on-device option with limited availability.
- Huawei ML Kit speech: UNVERIFIED.
- Consequence for KUXF: voice stays gated until data handling is verified; on-device-only operation cannot be assumed on any platform from documentation alone.

## 7. Health data
- HealthKit (iOS 8+): permission required and data must be protected; entitlement and App Review constraints not on the page read: UNVERIFIED.
- Health Connect (Android): built into Android 14 (API 34); on 13 and lower the user installs the app from Google Play; app needs API 28+, SDK supports API 26+; manifest permissions must match data types declared in the Play Console; a privacy-policy rationale activity is required; history older than 30 days needs a separate permission.
- Huawei Health Kit (snippet only): data scopes are applied for in the console, a snippet mentions a roughly 15 working-day test review limited to 100 users, individual developers restricted, app must be on AppGallery. UNVERIFIED (page not opened).

## 8. Web and OS background and clipboard primitives
- Web Background Sync: limited availability, service worker and secure context; Safari support UNVERIFIED. Periodic Background Sync: experimental, needs the `periodic-background-sync` permission (Chrome grants to installed PWAs by engagement score).
- Network Information API: limited availability; "Chromium only" UNVERIFIED (compatibility table not captured).
- Async Clipboard: secure context; Chromium asks for `clipboard-read`; Firefox and Safari need transient activation and show a Paste menu; writes need permission or transient activation. This supports the KUXF rule: clipboard read only on explicit user paste.
- Screen Wake Lock: Baseline 2025, secure context. Web Share: secure context, transient activation, limited availability (`canShare` for files).
- iOS `BGTaskScheduler` (iOS 13+): "system decides when" is stated by Expo, not on the Apple page read. Android WorkManager: persists across reboots, follows Doze, flexible windows (not exact times), expedited work for short tasks, 15 minute minimum periodic interval per Expo.

## 9. Expo specifics (docs.expo.dev, `latest`)
- `expo-background-task` exists (BGTaskScheduler on iOS, WorkManager on Android); default interval 12 hours, Android minimum 15 minutes; runs only when conditions are met and stops if the user kills the app; not on simulators. Not a dependency of either Kiorly app today.
- `expo-clipboard` (Android, iOS, Web): on iOS 16+ a denied paste prompt returns an empty value that looks like an empty clipboard; use `ClipboardPasteButton`; web reads prompt the user.
- `expo-print` (Android, iOS, Web): `selectPrinterAsync` is iOS-only; `uri` accepts PDFs only; on web `printAsync` prints the current page. Not a dependency today.
- `expo-sharing` (Android, iOS, Web): web needs HTTPS and cannot share local files; receiving shares is experimental and needs a config plugin and a new binary.
- `expo-notifications`: device tokens go through FCM (Android) and APNs (iOS); the page says nothing about Huawei or devices without Google Play services, and whether `getDevicePushTokenAsync` can carry HMS Push Kit tokens is UNVERIFIED. Treat HMS-only devices as no push until proven.

## 10. UNVERIFIED list (research backlog, owner KUXF-17 to KUXF-20 and KUXF-02/03 for their items)
1. All Huawei and HarmonyOS claims (Scan Kit licence and offline behaviour, Wallet Kit regions including Egypt, Health Kit approval, Form Kit, FIDO and passkeys, speech, service widgets): pages unreadable.
2. On-device versus server processing for Apple Vision, AVFoundation, DataScanner and ML Kit.
3. Whether ML Kit or `expo-camera` barcode scanning works without Google Play services, and the engine behind `CameraView`.
4. An Android doc sentence that apps never receive biometric templates.
5. Apple PassKit signing and NFC-pass entitlement; Google Wallet cost and regions.
6. Core NFC Info.plist key details; Web NFC browser support; Android lock-screen widgets.
7. HealthKit entitlement and review text; Arabic support for Apple Speech, Android SpeechRecognizer and Huawei speech; `requiresOnDeviceRecognition`.
8. Safari support for Background Sync and Periodic Background Sync; Chromium-only status of Network Information.
9. Apple's own statement of BGTaskScheduler timing.
10. HMS Push Kit under `expo-notifications`; whether Expo `latest` equals SDK 58.
11. Apple passkey minimum iOS version from Apple's page.
12. Not researched in phase 1: Bluetooth LE and medical profiles, wearables, AR, on-device AI runtimes, Android App Links and iOS Universal Links verification details, Web Bluetooth.
