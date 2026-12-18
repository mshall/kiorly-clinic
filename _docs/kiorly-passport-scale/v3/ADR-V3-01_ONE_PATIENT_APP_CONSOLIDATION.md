# ADR-V3-01: One patient app, extend in place (decision A, identifier continuity C)

Status: PROPOSED by V3 g1 (18 Dec 2026). Evidence labels only. Unreleased: nothing here is submitted, signed with production keys or published.
Scope: V3 sections 01 and 03. Companion: `MOBILE_ARCHITECTURE_V3.md`, `PROGRESS_v3_g1.md`.
Evidence base: marketplace `main` 5a01c2c5 (`apps/mobile`), business app `kfb/business-mobile-guides` (read only), Clinic `a1a7cbbb`. Everything below was read from source in this session; nothing from a store console, EAS dashboard or a device (those are UNVERIFIED, see section 6).

## 1. V2 dependency (section 01)
V2 is DONE by the coordinator's record and by Git: `v2/HANDOVER_AR_EG.md` refreshed (Clinic PR 328, `a1a7cbbb`), marketplace TEST build `64b75178`, Clinic TEST `bd41b76c`, all g1..g7 PRs merged, 0 Passport PRs open. Open items inherited, none blocks V3 engineering: R007 Shadow Mode (admin MFA gate, founder), P26-V2-R009, P21-V2-R005, P11-V2-R009, P12-V2-R008 (owners in PROGRESS_g1/g4), no hosted per-product journeys (UNVERIFIED), `STATUS.md` counters for g1..g7 read 0 (parser limitation, not missing work). Status label: DEPENDENCY_CLEARED (VERIFIED from Git, not from a re-run of the V2 qualification).

## 2. Inventory (actual repositories)
| Item | Patient app | Business app | Passport web |
|---|---|---|---|
| Repo, path | marketplace `apps/mobile` (Expo, Expo Router, React Native 0.88, React 19.3, Hermes) | `kiorly-business-mobile` (Expo) | `kiorly-account/apps/passport-ui`, `apps/kiorly-home` (Vite web, PWA) |
| Store name | Kiorly / كيورلي | Kiorly for Business / كيورلي للأعمال | n/a |
| iOS bundle id, Android package | `com.kiorly.app` | `com.kiorly.business` | n/a |
| Variants (from the shared foundation package) | `.dev`, `.test`, `.pilot`, none for prod; name suffix and ribbon icon per variant; build refuses cross-environment URLs | same | n/a |
| Version, build number | `0.1.0`; build number remote (`appVersionSource: remote`, `autoIncrement` on production profile) | `0.1.0` | n/a |
| Flavors / EAS profiles | development, development-simulator, preview, production, kx-test, kx-test-simulator, pilot | same family | n/a |
| Signing, store accounts | NOT in repo. Design record says no store accounts yet (ADR-033 R2, 22 Nov); Apple team id and Play app-signing SHA-256 are placeholders in the link association files (NEEDS_HUMAN) | same, placeholder SHA-256 in `assetlinks` | n/a |
| Update channel | EAS channels per profile; OTA only with runtime version policy `fingerprint` (native change means new runtime, never reaches old binaries); updates URL only when `EAS_UPDATES_URL` is set (not set in repo) | same | n/a |
| EAS project id | not in `app.json`; read from `EAS_PROJECT_ID` at build | same | n/a |
| Associated domains / App Links | one host per build from `APP_LINK_HOST` (default and EAS profiles still carry the legacy-brand domain), 11 Android path patterns; iOS `applinks:<host>`; association files are served by the account web repo and the business file still holds a TODO fingerprint | own set | serves the well-known files |
| URL scheme and OIDC | custom scheme from the legacy brand, redirect `<scheme>://auth/callback`, PKCE public client (client id carries the legacy brand), RP-initiated logout with `id_token_hint` | own scheme `kiorly`, own client | n/a |
| Push | `expo-notifications`; Expo push token default, native FCM token optional; permission requested only in `registerForPush` (called from the Profile push toggle and re-registration after sign-in when already enabled; no startup prompt found); Android channel id carries the legacy brand | own | n/a |
| Session storage | tokens in Keychain/Keystore via `expo-secure-store` (sessionStorage on web); preferences and non-PHI caches in AsyncStorage (language, theme, bootstrap cache `v1`, growth install flag, selected patient) | own | cookies / session |
| Offline drafts | no durable draft store found; homecare and preference drafts are in memory or server side. Unsynced-draft upgrade risk is therefore low today and must be re-checked when g2/g3 add any | n/a | n/a |
| Analytics | two layers: closed-whitelist product events (`/analytics/events`, four allowed props) and consent-gated growth events (`/growth/v1/events`, AppInstalled once per install). No third-party SDK found. | n/a | n/a |
| Accessibility | RTL reload on language switch, 48 px tab items, `accessibilityViewIsModal` on blockers; no automated screen-reader audit found (UNVERIFIED) | | |
| Locales | ar, en, fr, es resources present; store infoplist names ar, en only | | |
| Tests (this session, local) | `tsc --noEmit` exit 0; Jest 65 suites, 505 passed, 1 skipped | not run | not run |

Store history, installed versions and installed population: UNVERIFIED (no console access; no evidence in the repos of any submitted build). Treat as zero real users until the owner states otherwise.

## 3. Feature map (existing patient app, destination under V3)
| Existing | Where | V3 destination module |
|---|---|---|
| Home, Explore (service catalogue), Care (appointments), Passport (records), Profile tabs | `app/(tabs)` five tabs today, Explore always visible | Home, Appointments, Passport, Profile by default; Explore becomes Discover, gated by the Control Center placement (V3 section 05/07, groups g2 and g3) |
| Passport QR, shares, approvals, revoke-all | `src/api/passport.ts`, `(more)/settings/passport`, records tab | Passport module (server APIs are the V2 contract; no second Passport) |
| Appointments, check-in, telemedicine join, visit status | `(tabs)/appointments`, `(more)/appointment`, `telemedicine`, `visit-status` | My Care module |
| Providers, doctor and clinic pages, referral and provider invites | `(more)/doctor`, `invite`, `r`, `claim` | My Providers (direct rebooking) and Discover (marketplace), kept separate |
| Pay, wallet, insurance, checkout | `(more)/pay`, `wallet`, `insurance`, `checkout` | Pay module over the existing payment contract |
| Lab, imaging, pharmacy, dental, home care, surgery, medical travel, corporate, loyalty | `(more)/*`, `src/modules/*` | My Care or Discover by flag; corporate, surgery, medical-travel, loyalty are optional and must be lazy/guarded |
| Family share, dependants, consents, sessions | `(more)/family-share`, settings | Family module and Profile |
| Inbox, notifications | `src/modules/inbox`, `(more)/notifications` | Shell (notifications) |

Duplicate routes and libraries found: the Explore tab re-renders the `/services` screen (two routes, one screen); `registerForPush` has a web branch and a native branch in one file; deep link rules exist twice by design (client `src/lib/deepLink.ts`, server `deep-link-rules.ts`) and must stay in step; two analytics layers by design. No duplicate native project: the app is Expo managed (prebuild on demand), no checked-in `ios/` or `android/`.

## 4. Decision
Applicable case: A. The canonical Kiorly patient app already hosts Passport (records tab, `passport.ts`, settings, sign-in) and has no second patient app to merge. Extend `apps/mobile` in place. No rewrite, no new repository, no deletion of any repo.
Case B does not apply (Passport is not a separate prototype; the web Passport UI stays web). Case D does not apply (one patient identity; the second public app is the Business app, intentionally separate and out of scope). Case C is honoured for identifiers: keep `com.kiorly.app` and its variants unchanged, keep Kiorly branding, never repoint a store identity.
Not decided here (owner decisions, irreversible or external): when to retire the legacy-brand scheme, OIDC client id, link host, Android channel id and EAS profile URLs. Recommendation: additive cutover. Register the new scheme and client alongside, accept both for one supported-version window, switch builds, then retire the old values; never remove a registered redirect while a supported build uses it. This belongs to the brand-purge owner and the coordinator; V3 g1 only records it and does not touch the values.
Rejected: a second patient binary for Marketplace, Passport or per clinic (contradicts the programme outcome); a rewrite into a native shell (no evidence that Expo cannot meet the budget); merging the Business app (different audience and entitlements, ADR-033).

## 5. Consolidation and upgrade rules (test plan owners in PROGRESS)
1. Identifier continuity: bundle id and package stay; build numbers only increase; runtime version policy stays `fingerprint`; native changes (associated domains, entitlements, new native modules) ship as new binaries, never OTA.
2. Account continuity: same Passport subject across the legacy and new redirect; reauthenticate (never copy raw tokens between apps or clients); no duplicate account created by a second login path (V3 T01/T02).
3. Storage: secure-store keys and AsyncStorage keys are versioned (`.v1`); any new key set needs a forward and a rollback reader before release; encrypted storage key changes need a migration test with a stored v1 blob (V3 T01, T12).
4. Old clients: `minAppVersion` from bootstrap blocks only builds older than the server minimum and fails open; supported window and devices without a supported update are recorded in the compatibility matrix (owned by g6).
5. In-flight bookings, uploads, unsynced drafts: no durable draft store exists today; any new one must be reconciled by the owning group before it ships.
6. Test identifiers only: `.test` and `.dev` variants, test signing, test notification sinks.

## 6. Unverified or blocked, with owner and next command
| Item | Label | Owner | Next |
|---|---|---|---|
| Store history, installed versions/population | UNVERIFIED | founder (store accounts) | read-only export from the stores when accounts exist |
| Apple team id and Play SHA-256 in association files | BLOCKED (NEEDS_HUMAN) | founder | publish into the account web repo, then verify per flavor (g4) |
| Cold/warm start, memory, network baseline | UNVERIFIED | g1 (needs a native build on a simulator or device) | `npx expo run:ios` on a test variant, then the protocol in `MOBILE_ARCHITECTURE_V3.md` section 6 |
| Screen-reader and low-end Android audit | UNVERIFIED | g5/g6 | per T10 |
| Legacy-brand identifier cutover plan | DEFERRED (owner decision) | brand-purge owner + coordinator | mailbox REQUEST sent by g1 |
