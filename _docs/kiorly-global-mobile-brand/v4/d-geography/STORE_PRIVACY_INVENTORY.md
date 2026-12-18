# SDK and data inventory for store declarations (owner review; never submitted)

Source: package.json of the patient mobile app (`apps/mobile`, marketplace) and the Business app (`kiorly-business-mobile`), read 19 Dec 2026. Mapping is a DRAFT: the owner decides every declaration with counsel. Collection by backend is not covered by SDK scans and must be added from the API data map.

| Library | Apps | Data it may touch | Apple privacy (candidate) | Google Data safety (candidate) |
|---|---|---|---|---|
| expo-secure-store | both | session tokens on device | none leaves device | none |
| expo-auth-session, expo-web-browser | both | sign-in via Kiorly Passport (OIDC) | Contact info, Identifiers (linked to user) | Personal info, App activity |
| expo-notifications | both | push token, notification content | Identifiers (device ID), linked | Device or other IDs |
| expo-image-picker, expo-document-picker, expo-file-system, expo-sharing | patient | user-chosen documents and photos (possible health records) | Health & Fitness, User Content (linked) | Health info, Photos and files |
| expo-camera | business | QR scan, photos | Photos, linked if uploaded | Photos and videos |
| expo-location | business | location for field visits | Precise location (linked) | Approximate/precise location |
| expo-local-authentication | business | biometric prompt on device only | none leaves device | none |
| expo-localization, expo-device, expo-application, expo-constants | both | locale, device model, app version | Diagnostics, Device ID if sent | App info and performance |
| react-native-webview | patient | pay checkout pages | Purchases / Financial info handled by the processor | Financial info via processor |
| @react-native-community/netinfo | business | connectivity state | none | none |
| @tanstack/react-query, openapi-fetch | both | API traffic to Kiorly backend | covers all backend categories | covers all backend categories |
| analytics events (growth) | both | UNVERIFIED which events are sent | owner to confirm: no PHI | owner to confirm: no PHI |

Health declarations: patient app handles health records, appointments, results; Apple Health & Fitness and Google health apps declaration are likely REQUIRED: owner and counsel decide. Third-party SDK with its own collection (crash reporting, ads, attribution): none found in package.json; transitive native code not inspected (UNVERIFIED). Data deletion path, account deletion URL and retention: from the privacy policy, not verified here.
