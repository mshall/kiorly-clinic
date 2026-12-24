# KUXF canonical ownership and ordered file-ownership map

Version 0.1 PROPOSAL (25 Dec 2026), KUXF-01 (W353). Nothing here is adopted until the coordinator marks it. It follows the shared-components rule in `AGENTS.md` (write once, consume by pinned version, no copies, extension points not forks) and the existing repo conventions found in CODE-READ.

## 1. Conventions that already exist (evidence)
| Home | Convention found | Used for |
|---|---|---|
| `kiorly-ui-components` (`@kiorly/ui-components` 0.10.0) | one package, many `exports` entries (`./core`, `./headless`, `./react`, `./patterns`, `./shell`, `./i18n`, `./guides`, `./deploy`, ...), public API snapshot (`api:check`), axe gate (`a11y`), visual baselines, React peer dependency | web UI primitives and patterns |
| `kiorly-backend-components` (`@kiorly/platform` 0.8.0) | one package, additive `exports` entries (`./messaging`, `./comms-core`, `./flag-snapshot`), `groups.json`, per-entry closure tests, `docs/EXTENDING.md`, `test-kit` | server modules, ports, fixtures |
| business-mobile `packages/*` (`@kiorly/mobile-foundation` 0.1.0) and Clinic `packages/field-visit` (0.1.0) | separate npm packages with their own version, packed to a tarball and vendored into consumers (`vendor/*.tgz`); consumed by the Kiorly app as a pinned copy | mobile and shared pure-TS packages |
| `kiorly-contracts` | flag catalogue `flags/catalogue.json`, event and API definitions, versioned minors | flags, events, DTOs |
| `kiorly-radiology` `packages/vertical-framework` (`@kiorly/vertical-framework`) | domain framework (queue core, check-in tokens) used by radiology and dental | vertical workflow cores |

Independent versioning (founder requirement) therefore has one precedent that works today: a package folder with its own `package.json` version, packed and vendored. The two single-package homes (ui-components, backend-components) version all entries together; they are right for UI and server entries, not for a capability that a mobile app must pin alone.

## 2. Proposal in one paragraph (no new repo, no new service)
Pure, framework-neutral capability cores (TypeScript, no React Native or DOM import, ports for platform calls) live as independent packages under `packages/<capability>` in business-mobile, exactly like `mobile-foundation` and the Document Capture packages W352 and W360 are already creating there; each is packed with the repo pack script and vendored as a pinned tarball into the Kiorly app, Clinic web and any other consumer. Native adapters (Expo modules, later HMS and Harmony adapters) sit beside the core in the same package behind lazy imports. Web React components for a capability go to `kiorly-ui-components` as an additive entry (owner: the ui-components agent, via REQUEST). Server modules go to `kiorly-backend-components` as an additive entry with a closure test. Flags and DTOs go to `kiorly-contracts` minors. Justification for not creating a repo or service: every capability above already has one of these four homes, a new repo is founder-only, and a service would add the mandatory runtime dependency the directive forbids. Reconsider a dedicated `kiorly-mobile-components` repo only if the package count in business-mobile passes about six or the Kiorly app needs the packages without vendoring from a sibling app; that is a founder decision and is not requested now.

## 3. Ownership by capability (proposed)
| Cap | Core package (own semver) | UI / adapter surface | Server and contracts | Agent | First consumer | Absorbs (registry duplicates) |
|---|---|---|---|---|---|---|
| CAP-01 | `@kiorly/barcode` (classify and route codes, GS1 parse, scan debounce, QR encode) | Expo scanner sheet adapter; web scanner component later | none; reuse pharmacy `inventory/gs1.ts` rules as test oracle | KUXF-02 | Biz (move `scanner.tsx`, `scanRoute.ts`) | D1 QR encoders; GTIN regex duplicates |
| CAP-02 | `@kiorly/biometrics` (policy, grace, step-up request/response types; never templates) | Expo adapter over `expo-local-authentication`; passkey client adapter | backend-components `auth` step-up entry; Passport IdP stays the verifier | KUXF-03 | Biz lock refactor, Kiorly app | POLICY-04 |
| CAP-03/04 | `@kiorly/offline` (queue, vault port, preconditions, safety classes A-E) and `@kiorly/sync` (replay, conflicts, background-task port) | Expo storage and SecureStore adapters; web IndexedDB adapter | backend-components sync contract entry (idempotency, revision, conflict envelope); contracts minor | KUXF-05 (offline), KUXF-06 (sync) | Biz (extract existing `src/offline/*`) | D6 four engines; POLICY-01 to 03 |
| CAP-05 | `@kiorly/network-adaptation` (quality classes, retry and backoff policy, data-saver rules) | Expo NetInfo adapter; web Network Information adapter (progressive) | none | KUXF-07 | Biz `offline/network.ts` | n/a |
| CAP-06 | `@kiorly/media-optimization` (size and quality policy, budgets, EXIF policy) | Expo image adapter; web canvas adapter | reuse Clinic `image-processor` policy as server oracle; link to DC | KUXF-04 with W352 | Document Capture upload path, pharmacy `scan.ts` | client compression x2 |
| CAP-07 | `@kiorly/smart-forms` (draft store port, dirty state, autosave policy, masks) | `kiorly-ui-components` entry for web fields; RN wrapper replaces `KeyboardForm` | none | KUXF-11 | Clinic web visit forms, Biz | KeyboardForm x2, ad hoc autosave |
| CAP-08 | `@kiorly/printing` (print job model, templates registry, idempotent job id, width rules) | web print adapter; Expo print adapter later | backend-components keeps PDF and thermal templates; consolidate bilingual-pdf and pdf-latin | KUXF-08 | Pharmacy and Lab web `print.ts` | D8 |
| CAP-09 | `@kiorly/secure-sharing` (link model, expiry, scope, no PHI in preview) | share-sheet adapters | backend-components share-token entry (mint, revoke, audit); reuse revocation model from provider-sites | KUXF-10 | Clinic record share, rx share | D10 token variants |
| CAP-10 | `@kiorly/deep-links` (closed route table builder, resolver, pending-route replay) | Expo linking adapter | backend-components `market/app-links` stays AASA source; Team ID and fingerprint remain NEEDS_HUMAN | KUXF-09 | Biz and Kiorly app resolvers merged | D3 deepLink pair |
| CAP-11 | `@kiorly/signature` (consent record shape, content hash, receipt; no legal claim) | on-screen signature pad component | backend-components consent entry (unify 3 consent services); `provider-esign` port stays the vendor path | KUXF-12 | Clinic consent, Nurse | D9 |
| CAP-12 | `@kiorly/voice` (session and review-step state machine, always human-confirmed; engine port) | adapters only after data-handling verification | keep `scribe-stt` behind its flag until verified | KUXF-13 | Clinic Nurse and Physio dictation | none |
| CAP-13 | `@kiorly/search` (query normalisation incl. Arabic, ranking helpers, per-product federation contract; no central index) | `kiorly-ui-components` search/palette entry | none | KUXF-14 | Clinic global search, Biz `search.ts` | ShellKit D5 flagged only |
| CAP-14/15 | accessibility and adaptive layout live in `kiorly-ui-components` (web) and a `@kiorly/mobile-foundation` minor (RN): a11y constants and breakpoint hooks | n/a | n/a | KUXF-15 | Kiorly app (lacks `theme/a11y.ts`) | a11y pair, LayoutEditor and homeLayout x2 |
| CAP-16 | `@kiorly/device-capabilities` (copy and user-initiated paste helpers with validation hooks, permission broker, capability probe) | Expo clipboard adapter | none | KUXF-16 | Pay reference entry, Migration Hub | inline copy buttons |
| CAP-17, 19 | `@kiorly/wallet`, `@kiorly/nfc` (foundations: payload policy, no PHI, availability probes) | native only after device evidence | pass signing service only after founder approval of any cost | KUXF-17 | Kiorly app | none |
| CAP-18, 20, 24 | `@kiorly/notification-actions` (category model, quiet payloads, tap routing), widgets and reminders policy | Expo notifications adapter | comms entry in backend-components | KUXF-18 | Biz and Kiorly app push merged | D3 push pair |
| CAP-21 to 23 | discovery only: `@kiorly/medical-devices` interface and adapter registry | none until device evidence | health-twin connector registry is the server side | KUXF-19 | n/a | none |
| CAP-25, 26, 27, 28 | queue: reuse `@kiorly/vertical-framework`; handoff, AR, on-device AI discovery notes only | n/a | n/a | KUXF-20 | Lab queue and Clinic queue display | queue implementations |
| CAP-29 | `@kiorly/mobile-foundation` minor: the 12 identical files (haptics, storage, motion, PrivacyCover, KeyboardForm, LayoutEditor, dashboard-engine, brand files) | n/a | n/a | KUXF-16 (with CAP-16) | both apps | D2 |

## 4. Ordered file-ownership map (so concurrent agents never overlap)
Rule: an agent edits only the paths in its own row. Hotspots (listed under the table) are serialised through the order given. A path in another agent's claim is read-only: add a REQUEST, never a parallel edit. All paths below are NEW unless marked, and every claim row in `_docs/LLM_HANDOFF.md` must list them before work starts.

| Order | Owner | Business-mobile (host of packages) | Other repos | Notes |
|---|---|---|---|---|
| 0 | W352 / W360 (existing) | `packages/document-capture/**`, `src/__tests__/document-capture/**` | Clinic `_docs/document-capture/**` | not KUXF; no overlap allowed |
| 1 | KUXF-01 (W353) | none | Clinic `_docs/kuxf/**`, `_docs/agent-knowledge/w353.md`, mailbox `*w353*` | registry, tracker, plan |
| 2 | KUXF-02 barcode | `packages/barcode/**`, `src/__tests__/barcode/**` | none in wave 1 | moving `scanner.tsx` and `scanRoute.ts` later is a hotspot edit |
| 3 | KUXF-03 biometrics | `packages/biometrics/**`, `src/__tests__/biometrics/**` | backend-components NEW `src/step-up/**` entry (REQUEST to owner of `src/auth`) | does not touch `src/auth/lock.tsx` until phase B |
| 4 | KUXF-04 media | `packages/media-optimization/**`, tests | none | interface agreed with W352 in the mailbox before code |
| 5 | KUXF-05 offline | `packages/offline/**`, tests | backend-components NEW sync-contract entry (with KUXF-06) | extraction from `src/offline/*` is phase B |
| 6 | KUXF-06 sync | `packages/sync/**`, tests | contracts minor via REQUEST | after KUXF-05 ports are frozen |
| 7 to 20 | as table 3 | `packages/<capability>/**` | per row | one package folder per agent |
Hotspot queue (single writer at a time, FIFO by claim time, each edit is additive and followed by a regenerate where the repo has a script): business-mobile `package.json`, `package-lock.json`, `jest.config.js`, `app.config.ts`, `vendor/*.tgz`; marketplace `apps/mobile/package.json`, `apps/mobile/vendor/*.tgz`; backend-components `package.json` `exports`, `groups.json`, `docs/EXTENDING.md`; contracts `flags/catalogue.json`; ui-components `src/entries/**`, `api/surface.json`, `CHANGELOG.md` (owned by the `ui-components` claim: REQUEST only); Clinic `feature-flag-keys.ts`, `schema.prisma`, `app.module.ts`, generated inventories (regenerate, never hand-merge).

## 5. Existing claims this proposal must respect (read from the claims table)
- `ui-components` agent claims all `kiorly-ui-components` paths and W354 claims `src/guides/**`: every ui-components entry in this plan is a REQUEST, not a KUXF edit.
- W352 and W360 claim business-mobile `packages/document-capture/**`: KUXF never creates a package with that name or overlapping test folders.
- W351 owns product pins of ui-components v0.9.0 across Lab, Radiology, Dental: KUXF does not touch those pin files.
- V3 g1 owns `apps/mobile/perf/**` in marketplace: KUXF touches nothing under it.

## 6. Escalations this proposal needs (not blockers for wave 1 pure-library work)
- Coordinator ruling on POLICY-01 and POLICY-02 (registry section 6) before offline extraction starts.
- Founder-only, only if the package count grows: a dedicated shared mobile components repo.
- Founder approval of any paid service before wallet pass signing or any vendor SDK (none requested).
