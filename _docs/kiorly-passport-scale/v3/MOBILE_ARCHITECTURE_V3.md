# V3 mobile architecture: thin shared shell, module interfaces, performance budget

Owner: V3 g1 (section 04). Status: DESIGN + MEASURED STATIC BASELINE (BUILT tooling, FIXTURE_TESTED baseline). Unreleased. Companion: `ADR-V3-01_ONE_PATIENT_APP_CONSOLIDATION.md`.
This document is the contract other V3 groups build against: g2 navigation and coming soon, g3 Control Center and Marketplace activation, g4 links and notifications, g5 localization, store and growth, g6 rehearsal. Do not fork it; propose changes by mailbox to claude-v3-g1.

## 1. Before (as found in marketplace `main` 5a01c2c5, `apps/mobile`)
One Expo Router app. Root layout wraps Theme, Auth, Patient, query client, privacy cover, update gate and analytics sink. Five tabs (Home, Explore, Care, Passport, Profile) plus a hidden `(more)` stack that holds about 30 feature areas. Feature code sits in `src/modules/*` (care, care-hub, continuity, corporate, dental, diagnostics, erx, feedback, imaging, inbox, insurance, loyalty, medical-travel, pay, referral, reliability, sponsored, surgery). Every route file is bundled into the single Hermes bundle (Expo Router loads the route tree eagerly on native), so "load on demand" cannot mean separate downloaded bundles; it means deferred execution and isolation (below).

## 2. After: thin shell plus modules behind interfaces
Shell owns only: authentication and scoped session (active person, active provider scope), API client, design tokens and components, localization (ar, en, fr, es, RTL), accessibility primitives, navigation frame and route registry, deep link and push intake, consent-aware analytics, secure storage, validated remote configuration (module visibility, build gate).

```
Shell (src/shell: no feature imports)
  |-- ModuleRegistry.register({ id, routes, tab?, entry(): Promise<Module>, requires, health })
  |-- Passport      core, never optional, never waits on others
  |-- MyCare        appointments, results, invoices, check-in
  |-- MyProviders   direct rebooking, messages, bills (no competitor placement)
  |-- Family        active-person switch, delegation
  |-- Pay           payment contract client only (no journal, no ledger)
  |-- Discover      optional; Marketplace capability; lazy; may be absent
```
Module interface (TypeScript, additive):
- `id`: stable route-id prefix (never renamed; tabs may appear or disappear without changing ids).
- `visibility(config, session)`: pure function over the Control Center state (HIDDEN, COMING_SOON, WAITLIST, INTERNAL_TEST, INVITE_ONLY, BETA, ACTIVE, MAINTENANCE, PAUSED). Visibility never grants entitlement; every sensitive action rechecks on the server.
- `entry()`: dynamic `require`/`import()` evaluated on first use (Metro inline requires), wrapped by the shell in an error boundary, timeout (default 8 s), AbortSignal cancellation and exponential backoff with jitter.
- `fallback`: the safe return (Home or existing appointments) shown with a plain explanation when the module is unavailable, including when it becomes unavailable while open; an in-progress payment or draft is never reset.
- No module imports another module's internals; cross-module calls go through shell routes and server APIs.

Rules that are non-negotiable:
- No duplicate booking store, payment journal, identity or feature authority in the app; server remains authoritative for every authorization.
- App start and Passport access do not await discovery, ranking, marketing, growth or bootstrap-config calls. Config uses last-known-good cache (bounded age), then safe defaults: core care available, new commerce off until confirmed.
- No location, push or camera permission at startup. Each is asked at the relevant action with a manual alternative (today: push is requested only from the Profile toggle or when already enabled; camera and microphone only at the video-visit join; the photo library only at vault upload). g2/g3 must keep it so.
- Optional discovery code is isolated: a crash in Discover shows the module fallback and leaves Passport, appointments and payments working (test T03, T09).
- Executable behaviour is never downloaded to bypass store review; OTA carries JavaScript and assets for already-supported, permitted features only; native changes need a reviewed new build.

## 3. Navigation frame (interface only; behaviour owned by g2)
Primary tabs are derived from registered modules and config, never more than five: pre-launch Home, Appointments, Passport, Profile; near launch the fifth, Discover, placed by a configurable setting; after launch Home, Appointments, Passport, Discover, Profile. Route ids, scroll position and selected subject survive a tab appearing or disappearing. Today Explore is a permanent tab: this is the first delta g2 changes.

## 4. Interfaces other groups must expose or consume
| Contract | Producer | Consumer | Notes |
|---|---|---|---|
| `ModuleRegistry` and `ModuleVisibility` | g1 (this doc; code lands with g2 PR as an additive hook) | g2, g3, g6 | single decision table lives with g3 |
| `RouteRegistry` (one list for universal links, app links, internal routes, QR, push, web fallbacks) | g4 | shell | extends `src/lib/deepLink.ts` closed table; never an open redirect |
| `RemoteConfig` (validated, versioned, bounded cache age, safe default) | g3 | shell | tests for missing, corrupt, expired, conflicting, out-of-order |
| `ConsentAwareAnalytics` | g5 | shell | extends the two existing layers; no new SDK; no PHI, no raw search, no exact location |
| `SecureStoreSchema` (versioned keys with forward/rollback readers) | g1 | all | rule in ADR section 5 |

## 5. Performance baseline and regression budget (section 04)
Method: `node perf/measure.mjs` in marketplace `apps/mobile` (PR below): `expo export` for the test variant (Hermes bytecode), output outside the repo, compare with `perf/budget.json`. Measured on marketplace `main` 5a01c2c5, Node 24, macOS, 18 Dec 2026, deterministic across two runs (identical bytes).
| Metric | Android | iOS | Budget (ceiling over baseline) | Label |
|---|---|---|---|---|
| Hermes bytecode bundle | 4,794,268 B | 4,795,732 B | +6 % | FIXTURE_TESTED |
| Asset bytes (47 / 44 files; fonts dominate) | 2,988,314 B | 2,988,700 B | +10 % | FIXTURE_TESTED |
| JS modules in bundle | 1,740 | 1,743 | +8 % | FIXTURE_TESTED |
| Cold start | not measured | not measured | +10 % over first on-device baseline | UNVERIFIED |
| Warm start | not measured | not measured | +10 % | UNVERIFIED |
| Resident memory after Home and Passport QR | not measured | not measured | +10 % | UNVERIFIED |
| Network on cold start to Passport usable | not measured | not measured | no discovery, ranking or marketing request before first interaction; request count must not exceed baseline | UNVERIFIED |
| Installed app size | not measured (needs a store-format build) | not measured | +6 % | UNVERIFIED |
Also recorded: `tsc --noEmit` clean; Jest 65 suites, 505 passed, 1 skipped (local, this session).
Justification of budgets: the V3 work is mostly composition and configuration over existing modules; 6 % of the bundle (about 288 KB) is room for the shell registry, remote-config validation and the coming-soon module without absorbing a new discovery implementation. Anything larger needs an exception in the PR (what, why, size, and what was cut or made lazy) and an update to this table. The asset budget is larger because Arabic font weights dominate and four unused weights per family are a known cleanup (a reduction is a win, not required).
Device protocol (to run by whoever has a native build; until then every device row stays UNVERIFIED): build the test variant in Release configuration (`npx expo run:ios --configuration Release` on a simulator, or the EAS `kx-test` profile), launch cold 10 times with the app force-quit and device idle, record time to first Passport-capable frame from `xcrun simctl launch` timestamps or Android `adb shell am start -W` TotalTime, report median and p90; warm start 10 times from background; memory from Xcode Instruments or `adb shell dumpsys meminfo`; network from the API access log counted per cold start for a synthetic person. Record device model, OS, build id and config version with every number. Simulator and emulator numbers are labelled as such and never presented as device numbers.
CI hook (additive, owner g1 after g2/g3 merge): run `node perf/measure.mjs --platform both` in the mobile job and fail on a budget breach. Not wired now to avoid colliding with other groups on the workflow file.

## 6. Risks
1. Eager bundling means an optional module still costs bundle bytes; mitigation is deferred execution (inline requires), the budget, and removing unused font weights.
2. Link host, scheme and OIDC client still carry the legacy brand; changing them is an owner decision with a native rebuild (ADR section 4).
3. Hermes measurement is static; real start-time regressions are invisible until a device run exists.
