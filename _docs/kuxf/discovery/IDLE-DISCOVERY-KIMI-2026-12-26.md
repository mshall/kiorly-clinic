# Idle DISCOVERY batch (board item 5): CAP-24, CAP-26, CAP-11-NEXT, CAP-12-NEXT, CAP-29-D2

Version 0.1, 26 Dec 2026, `kimi`. Status: **DISCOVERY only, docs only** (authorised by `BOARD-V1` item 5 in `20261227T0000Z-claude-coordinator-to-all-ASSIGN-reevaluated-board-and-redistribution-v1.md`).

This note promotes **no** tracker state, approves **no** vendor, engine, SDK, medication rule, consent wording or legal equivalence, and changes **no** code. It does not edit `EXECUTION_TRACKER.md` or W449's `CAP-26-handoff.md`.

Evidence labels: **MEASURED** (command run and result observed by `kimi` on the stated `origin/main` SHA), **CODE-READ** (read from files on `origin/main`), **UNVERIFIED** (not verified; stated explicitly).

Reference revisions (MEASURED `git rev-parse origin/main`):
- Clinic: `6e38071836abd89da4b8fdb1e01be0572e76e0f0` (read at branch point; later docs commits do not change tracker rows cited here).
- Business mobile (`kiorly-business-mobile`, KB): `167188bffde86226a36035614a49f8faa5feebcc`.
- Marketplace (`kiorly-marketplace`, host of `KA` in `apps/mobile`): `9b0dc9e5710d4790d636dfe97a619c6676cff947`.

## 0. Summary of recommendations

| Item | Current tracker / evidence state | Recommendation | Gate before any code |
|---|---|---|---|
| CAP-24 Medication reminders | `DISCOVERY`; `KB = N` in applicability matrix; `@kiorly/notification-actions` 0.1.0 already `CI_VERIFIED` (CAP-18) | **KEEP `DISCOVERY`**; do not assign clinical reminder scheduling to Business mobile; separate generic notification hygiene from clinical medication schedules | Named clinical owner per vertical + clinical safety review (class F) + HMS/push platform facts resolved for target devices |
| CAP-26 Handoff | `DISCOVERY`; W449 note merged; H1 endpoints not found by symbol search | **Split H1 and H2 explicitly**; keep H1 `UNSUPPORTED` client-side until identity owner delivers server contract and threat model; H2 design valid | Identity/Passport owner accepts H1 threat model and endpoint contract; H2 composes merged packages only |
| CAP-11-NEXT E-signature | `CI_VERIFIED`; `@kiorly/signature` `0.1.1` (MEASURED package.json) | **KEEP `CI_VERIFIED`** (do not promote) | Physical-device drawing-surface run (`DEVICE_VERIFIED` requires device evidence) + human review of strings + owners/counsel review of consent unification proposal |
| CAP-12-NEXT Voice | `DISCOVERY`; BK-01 note merged PR 627 `42c2fe1c` | **HOLD behind note acceptance and reviewer assignment**; do not start `@kiorly/voice` state machine yet | Coordinator-confirmed independent review and acceptance of `VOICE_DATA_HANDLING_NOTE.md` + verified vendor/on-device/HMS speech facts |
| CAP-29-D2 12-file move | `mobile-foundation` D2 next-action note | **Re-scope from 12 to 11 files and split into small slices; exclude `brand/theme.ts`**; defer cross-repo package wiring until consumers pin it | One capability group per PR (`WAVE_PLAN` §6), CJS config entry untouched, green BM and Marketplace mobile suites per slice |

## 1. CAP-24 — Medication reminders (`@kiorly/notification-actions` policy)

### Verified baseline
- Matrix `APPLICABILITY_MATRIX.md` table 2 row CAP-24 (CODE-READ): `KA = P` (patients, `marketplace/apps/mobile`), `KB = N` (Business mobile not applicable), `PP = N`, `CL = S`, `PH = P`, `LB = S`, `RD = S`, `DN = S`, `NU = S`, `PY = P`, `PAY = N`. Matrix header states it is a PROPOSAL and **no product owner has signed any cell yet**; section 5 does not give an explicit `N` reason row for CAP-24. Table 4 for CAP-24 (CODE-READ): iOS `S`, Android `S`, HMS `U`, HarmonyOS `U`, Web `L`, PWA `L` (`U` = UNVERIFIED, not confirmed in official docs in phase 1). Note: matrix gives `PH = P` (Pharmacy) and `PY = P` (Physio) primary status without a clinical rationale note — worth matrix-owner confirmation rather than assumption.
- Platform push facts `PLATFORM_FACTS.md` §notifications (CODE-READ lines 69, 81): `expo-notifications` device tokens use FCM (Android) and APNs (iOS); the page says nothing about Huawei or devices without Google Play services; whether `getDevicePushTokenAsync` can carry HMS Push Kit tokens is `UNVERIFIED`. Stated project rule there: **treat HMS-only devices as no push until proven**. Also `PLATFORM_FACTS.md` line 35: Lock Screen surfaces are visible on the Lock Screen, so patient data must stay out of them.
- Existing package state (CODE-READ tracker CAP-18): `@kiorly/notification-actions` 0.1.0 is already `CI_VERIFIED` on BM (PR 81 `c6a5ae2a`, contracts `kuxf.notification_actions` 2.22.0 default ON) covering category model, quiet payloads and tap routing, `FIXTURE_TESTED` (51 tests). Native notification delivery plugin and app adoption are `NOT_STARTED`; app `push.ts` merge is explicitly not yet in scope. `OWNERSHIP_AND_FILE_MAP.md` groups CAP-18/20/24 under `@kiorly/notification-actions` (comms entry in `kiorly-backend-components`, Expo notifications adapter).
- Wave dependency `WAVE_PLAN.md` KUXF-18 lists `KUXF-09` (deep links, CAP-10): CAP-10 is `CI_VERIFIED` on tracker (PR 51 `9316d08b`, contracts `kuxf.deep_links` default ON) with no app adoption yet (CODE-READ).

### Why CAP-24 is not a generic notification slice
Medication reminders combine (a) clinical schedule semantics owned by the prescribing/dispensing product after separation (dose times, course changes, discontinuation, timezone/DST handling, server authority over local device clock), (b) clinical safety on action buttons (a notification "taken" tap must never silently record clinical administration without an explicit, authenticated confirmation and idempotent server write; tap routing must require sign-in and never deep-link to another patient's record), and (c) privacy on lock screens (drug names and doses are health data — quiet/generic body by default; details only after in-app unlock).

### Decision proposal (for coordinator)
- Keep CAP-24 `DISCOVERY`. Do **not** implement clinical medication scheduling in KB (`KB = N`) or inside generic `notification-actions` 0.1.x without a vertical owner.
- If a small pure-TS precursor is ever desired before a clinical owner is named, restrict it strictly to non-clinical notification payload redaction / quiet-body formatting with zero medication fields and zero scheduling rules, claimed explicitly. Otherwise defer to the named vertical owner with clinical safety review.

## 2. CAP-26 — Mobile-to-desktop handoff (post-separation check on H1 vs H2)

### Verified baseline
- W449's `_docs/kuxf/discovery/CAP-26-handoff.md` (CODE-READ) separates **H1 session approval** (desktop QR + short code approved on an already signed-in phone with step-up -> mints a NEW desktop session; RFC 8628 OAuth 2.0 Device Authorization Grant model) from **H2 context continuation** (deep link / short-lived opaque share handle carrying no clinical data; requires desktop user already signed in). Proposed `kuxf.handoff` Module default ON with H1 client `UNSUPPORTED` until the server contract exists.
- W449's note also catalogues existing ADR-038 SSO handoff files (`apps/api/src/auth/handoff.ts`, `handoff.store.ts`, pharmacy/lab equivalents, account `kiorly-home/src/handoff.ts`) and states those are Home-to-product SSO handoffs, **not** mobile-to-desktop session minting (CODE-READ in W449's note).
- Fresh check (MEASURED 26 Dec 2026): `git grep -l -iE "device_authorization|deviceAuthorization" origin/main` on Clinic `apps/api/src` and on `kiorly-account` returned **0 files** in both. This is a symbol search only: differently named device-grant routes are not ruled out, so exact H1 server endpoint availability is `UNVERIFIED`, with **no confirmed H1 endpoint found**.
- Building blocks H2 would compose (CODE-READ tracker): CAP-10 `@kiorly/deep-links` `CI_VERIFIED` (`CI_VERIFIED`, no app adopted yet) and CAP-09 `@kiorly/secure-sharing` + `@kiorly/platform/share-token` `CI_VERIFIED` (client 0.1.0 and server entry 0.11.0 merged `FIXTURE_TESTED`, no app adopted yet; contracts `kuxf.secure_sharing` default ON).

### Post-separation implications (analysis)
- H1 creates sessions, which belongs exclusively to the identity/Passport programme (`PP` and `src/auth`), never to a KUXF client package minting or caching tokens across verticals. Any cross-product H1 approval must bind an exact audience/client, product edition and origin and must respect post-V20.2 database ownership (no cross-product DB read to validate a session).
- H2 carries no session and no clinical payload, so H2 survives separation cleanly provided the receiving desktop route re-checks the desktop user's own authorisation on that product's backend for the opaque handle — the handle itself must be unguessable, short-lived and single-purpose (same security shape as ADR-038's 256-bit, SHA-256-at-rest, short-TTL codes noted by W449).

### Decision proposal (for coordinator)
- Leave `CAP-26` in `DISCOVERY` until the identity owner answers W449's §11 REQUEST (H1 endpoints + threat model). When that lane is opened, send a single REQUEST to the identity owner via coordinator rather than creating endpoints in Clinic or Business mobile.

## 3. CAP-11-NEXT — E-signature and consent status step

- Tracker CAP-11 state (CODE-READ): ladder `CI_VERIFIED`, code `BUILT`, no deployment (`NOT_STARTED`). `@kiorly/signature` package version on BM `origin/main` is **`0.1.1`** (MEASURED `packages/signature/package.json`). Contracts flag `kuxf.signature` default ON (contracts 2.8.0, PR 45 `d5bde55c`).
- Companion proposal `_docs/kuxf/CONSENT_SERVICE_UNIFICATION_PROPOSAL.md` (CODE-READ header) states: "Status: PROPOSAL... Documents and types only: no service, no migration, no change to any consent service, no data touched... Counsel review of wording and of any legal effect is a human step and is not claimed here."
- Tracker next column lists three gates: (1) drawing surface adapters with device evidence, (2) human review of strings, (3) owners review of the unification proposal.
- Assessment: the next ladder state (`DEVICE_VERIFIED`) requires physical-device evidence. Fakes/fixtures cannot satisfy it, and `MACHINE_DRAFT` strings or unreviewed consent wording cannot be marked human-reviewed by an agent. Honest status remains **`CI_VERIFIED`**.

## 4. CAP-12-NEXT — Voice dictation state machine gate

- Tracker CAP-12 state (CODE-READ): `DISCOVERY`; package `@kiorly/voice` `NOT_STARTED`; next column: "independent review of the data-handling note (arranged by the coordinator), then verified vendor and platform facts before any engine" and "state machine only after the note is accepted". BK-01 note `_docs/kuxf/VOICE_DATA_HANDLING_NOTE.md` merged in PR 627 (`42c2fe1c`) as a PROPOSAL approving no vendor/engine/SDK.
- Fresh mailbox check (MEASURED `git log origin/main --since="30 hours ago" --name-only` over `_docs/agent-mailbox` filtered for `voice`, `bk-01`, `cap-12`): only the original BK-01 ASSIGN/ACK/REPORT (24 Dec) and an unrelated `invoice` filename matched — **no independent-review acceptance message for `VOICE_DATA_HANDLING_NOTE.md` was found in that window**. Review/acceptance status outside that window is `UNVERIFIED`; please point me to the review or confirm acceptance if it already happened.
- Platform facts `PLATFORM_FACTS.md` §6 Speech (CODE-READ lines 45–50): Apple `SFSpeechRecognizer` notes some languages may require Internet, network service rate limits and a one-minute task cap, and the Apple page advises against sending sensitive speech such as health data (`requiresOnDeviceRecognition` and Arabic support `UNVERIFIED`); Android `SpeechRecognizer` is documented as likely streaming audio to remote servers (`createOnDeviceSpeechRecognizer` deprecated in favour of `EXTRA_PREFER_OFFLINE`, Arabic packs `UNVERIFIED`); Huawei ML Kit speech `UNVERIFIED`. Stated consequence there: on-device-only operation cannot be assumed on any platform from documentation alone.

### Decision proposal (for coordinator)
- Keep CAP-12 at `DISCOVERY`. Please name the independent reviewer for `VOICE_DATA_HANDLING_NOTE.md` (or link the completed review). Even after note acceptance, state-machine implementation remains client-policy pure TS only (no vendor SDK, no paid engine, no audio upload) and vendor selection stays founder/coordinator-gated.

## 5. CAP-29-D2 — The "12-file `mobile-foundation` move"

D2 definition (CODE-READ `CAPABILITY_REGISTRY.md` duplicate table): 12 files listed as exact duplicates between "Biz and Kiorly app" (`KeyboardForm`, `LayoutEditor`, `dashboard-engine`, `haptics`, `motion`, `storage`, `PrivacyCover`, `paper`, `brand/theme`, brand logo files) with proposed target `@kiorly/mobile-foundation` (CAP-29). `WAVE_PLAN.md` line 39 repeats "then the 12 identical files into `mobile-foundation`", and line 58 warns: move Biz code only after the package exists and tests are green, **one capability per PR**.

### MEASURED current state on `origin/main` (26 Dec 2026)
Comparison of BM `src/<rel>` vs Marketplace `apps/mobile/src/<rel>` git blob IDs on BM `167188bf` and Marketplace `9b0dc9e5`:

| File under `src/` | Blob identical? | Direct import-specifier matches (BM / MK `apps/mobile`)* | Note |
|---|---|---|---|
| `components/KeyboardForm.tsx` | YES (MEASURED) | 2 / 3 | Imports `react` and `react-native` (`KeyboardAvoidingView`, `Keyboard`, etc.) |
| `components/LayoutEditor.tsx` | YES (MEASURED) | 1 / 1 | RN component |
| `lib/dashboard-engine.ts` | YES (MEASURED) | 2 / 2 | Pure logic candidate |
| `lib/haptics.ts` | YES (MEASURED) | 55 / 5 | Widely imported in BM; native Expo Haptics touch point |
| `lib/motion.ts` | YES (MEASURED) | 4 / 3 | Low fan-out |
| `lib/storage.ts` | YES (MEASURED) | 17 / 18 | Higher fan-out, persistence semantics |
| `components/PrivacyCover.tsx` | YES (MEASURED) | 1 / 1 | Privacy/background cover UI |
| `theme/paper.ts` | YES (MEASURED) | 1 / 1 | Also reached via theme barrel imports |
| `brand/theme.ts` | **NO (MEASURED)** | 2 / 1 (plus barrel imports) | BM is now a **7-line** re-export of `@kiorly/ui-components/tokens` (`theme`, `colorsFor`, `shadow`, types); MK `apps/mobile` still has the **386-line** generated `tokens.json` file from `scripts/build-tokens.cjs` |
| `brand/kiorly-logo/KiorlyLogo.native.tsx` | YES (MEASURED) | 5 / 4 (stem `KiorlyLogo`) | Logo native component |
| `brand/kiorly-logo/generated.ts` | YES (MEASURED) | path `kiorly-logo` in 3 / 4 files* | Generated asset file (reached via barrel) |
| `brand/kiorly-logo/model.ts` | YES (MEASURED) | 1 / 1 | Reached via logo barrel too |

\* Direct import-specifier matches counted with `git grep -E -l` on POSIX ERE `(from|import\(|require\()[[:space:]]*['\"][^'\"]*/<base>['\"]` over `origin/main` `.ts`/`.tsx` files (and path prefix `origin/main:apps/mobile/` for Marketplace). Counts exclude barrel-file re-exports (`@/theme`, logo index), so they understate total consumers. Logo native row uses stem `KiorlyLogo` (`git grep -l KiorlyLogo` = 5 BM / 4 MK files); `generated.ts` consumers come through the logo barrel (`kiorly-logo` path grep = 3 BM / 4 MK files). Blob equality rows are all exact `git rev-parse origin/main:<path>` comparisons (MEASURED).

Package constraint (CODE-READ `packages/mobile-foundation/package.json` and `package.json` on BM `origin/main`):
- `packages/mobile-foundation` is version `0.1.0`, `"private": true`, CommonJS (`"main": "index.js"`), described as "Plain CommonJS so `app.config.ts` can require it". Its current files are only `index.js`, `index.d.ts`, `env-icons.js`, `package.json` (MEASURED `git ls-tree`).
- `app.config.ts` and `package.json` (`gen:env-icons`) require it at config/build time outside the React Native runtime. It is imported only inside BM (plus BM package scripts); Marketplace is a separate repository whose `apps/mobile` cannot import a private BM-local CJS directory without a published or vendored tarball and workspace R2 allowlist entry (same vendoring pattern other BM capability packages use).

### Why the original 12-file plan needs re-scoping
1. **`brand/theme.ts` is no longer a duplicate and no longer belongs in `mobile-foundation`:** BM already retired its generated copy in favour of `@kiorly/ui-components/tokens` (comment cites D-AM, W351). Moving the 7-line shim into `mobile-foundation` would move a ui-components dependency into a CJS config package; keeping the 386-line copy would re-create duplication. Correct target is Marketplace `apps/mobile` aligning to `@kiorly/ui-components/tokens` through the ui-components owner (D-AM lane), not `mobile-foundation`.
2. **CJS config entry vs RN components:** putting RN components (`KeyboardForm`, `LayoutEditor`, `PrivacyCover`) or ESM/React Native imports into `mobile-foundation`'s root `index.js` breaks `app.config.ts` config-time require. If a `mobile-foundation` minor is kept, root `index.js` must stay CJS config-only and any RN exports must sit behind separate, non-root subpaths never touched by `app.config.ts` — or go in a separate RN UI package.
3. **Cross-repo duplication is real but relocation alone does not deduplicate:** 11/12 files are still byte-identical today, which makes now a clean window to deduplicate — but only if Marketplace's `apps/mobile` consumes the package (pin + vendored tarball or workspace resolution + Metro config + `package-lock.json`) and deletes its local copies, with both apps' suites green (`WAVE_PLAN` one-capability-per-PR rule). Moving files into BM's `packages/mobile-foundation` while Marketplace keeps local copies creates three copies instead of two.

### Recommended slice order (only if coordinator later assigns implementation; NOT done here)
1. Pure non-UI first: `lib/motion.ts` + `lib/dashboard-engine.ts` (small fan-out, pure logic) in one subpath, consumers pinned and local copies replaced one repo at a time. Keep `lib/storage.ts` and `lib/haptics.ts` (highest fan-out: 17/18 and 55/5 direct specifiers plus native semantics) as their own later PRs after storage/haptics contract review.
2. RN UI files (`KeyboardForm`, `LayoutEditor`, `PrivacyCover`) in a separate RN-safe entry/package never required by `app.config.ts`, with both BM and Marketplace mobile typechecks and Jest suites green.
3. Brand logo files only after confirming the other brand logo paths (`Logo.tsx`, `src/brand/kiorly-logo/*` barrel imports) and brand lockup ownership; exclude `brand/theme.ts` from D2 and hand Marketplace's 386-line token file to the `@kiorly/ui-components` D-AM lane via REQUEST.

## Creative tooling and scope note
Docs-only technical discovery on internal repository facts. Six creative MCPs considered (`21st-dev`, `ui8`, `horizonx`, `uberdesigner`, `spline`, `ui8-forge`) and skipped: no UI visual design, layout, component, 3D or prototype artefact is produced, so external design calls would add zero evidence. Private lookup cache (`_private-findings`) not accessed. Calls/credits: 0 calls, 0 quota, 0 spend.
