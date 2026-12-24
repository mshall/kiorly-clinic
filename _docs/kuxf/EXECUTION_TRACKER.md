# KUXF execution tracker

Version 0.1 (25 Dec 2026). Owner: KUXF-01 (W353) until a tracker owner is named. Each agent edits only its own rows (claim first); the lead merges conflicts by union. Companion of `CAPABILITY_REGISTRY.md`. Document Capture has its own tracker in `_docs/document-capture/` (W352): not duplicated here; rows that depend on it say so.

## 1. Statuses (founder list) and rules
`NOT_STARTED`, `DISCOVERY`, `IN_PROGRESS`, `IMPLEMENTED`, `CI_VERIFIED`, `DEVICE_VERIFIED`, `TEST_DEPLOYED`, `TEST_VERIFIED`, `LIVE_DEPLOYED`, `LIVE_VERIFIED`, `ENABLED`, `BLOCKED`, `UNSUPPORTED`.
- No percentages. A status moves only with evidence in the Evidence column (PR and exact-head SHA, CI run, device report, environment check). `UNSUPPORTED` is per platform with an official-doc or device reference; nothing is marked `UNSUPPORTED` in phase 1 because platform facts are UNVERIFIED rather than disproved.
- Four separate statuses per increment: Implementation, TEST, LIVE, Activation (final founder directive). Mobile availability is tracked in its own column, separate from backend.
- Phase 1 state: the registry (`DISCOVERY`) is complete for all capabilities; shared packages are `NOT_STARTED`; no PR, no deploy, no device evidence exists.

## 2. Capability rows (shared package level)
Fields: ID, capability, agent, wave, package (own semver), Status, Implementation, TEST, LIVE, Activation, Mobile availability, Backend availability, Platforms with device evidence, Kill switch, Evidence, Blockers, Next action.

| ID | Capability | Agent | Wave | Package | Status | Impl | TEST | LIVE | Activation | Mobile | Backend | Device evidence | Kill switch | Evidence | Blockers | Next action |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| CAP-01 | Barcode / QR | KUXF-02 | 1 | @kiorly/barcode | IN_PROGRESS | BUILT (0.1.0 merged, business-mobile PR 50 `42bdd5a8`, CI green; FIXTURE_TESTED 46 tests) | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.barcode` (contracts PR 42 open, waits behind PR 40) | oracle tests: qrcode 1.5 all 40 versions x 4 levels, pharmacy gs1 cases, app router differential 1500 codes | contracts PR 42 merge order; no native adapter | product migration PRs (one per product), Expo scanner adapter behind the port (DEV) |
| CAP-02 | Biometrics, passkeys, step-up | KUXF-03 | 1 | @kiorly/biometrics | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-06 | Media optimisation | KUXF-04 | 1 | @kiorly/media-optimization | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-03 | Offline-first | KUXF-05 | 2 | @kiorly/offline | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none (rulings given 25 Dec) | extract classes A-D from Biz `src/offline/*`, tests first |
| CAP-04 | Background sync | KUXF-06 | 2 | @kiorly/sync | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none (rulings given 25 Dec) | extract classes A-D from Biz `src/offline/*`, tests first |
| CAP-05 | Network adaptation | KUXF-07 | 2 | @kiorly/network-adaptation | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-08 | Printing and labels | KUXF-08 | 2 | @kiorly/printing | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-10 | Deep links | KUXF-09 | 2 | @kiorly/deep-links | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-09 | Secure sharing | KUXF-10 | 2 | @kiorly/secure-sharing | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-07 | Smart forms | KUXF-11 | 2 | @kiorly/smart-forms | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-11 | E-signature and consent | KUXF-12 | 3 | @kiorly/signature | IMPLEMENTED | BUILT | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.signature` (contracts PR 45, open) | business-mobile PR 52 (FIXTURE_TESTED, 78 tests); proposal doc in `_docs/kuxf/` | none | merge PRs, then drawing surface adapters with device evidence and human review of strings |
| CAP-12 | Voice dictation | KUXF-13 | 3 | @kiorly/voice | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | verified data-handling note before any engine | data-handling note, then state machine only |
| CAP-13 | Smart search | KUXF-14 | 3 | @kiorly/search | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-14 | Accessibility | KUXF-15 | 3 | ui-components + mobile-foundation minor | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | ui-components claim: web items by REQUEST | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-15 | Adaptive layouts | KUXF-15 | 3 | ui-components + mobile-foundation minor | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | ui-components claim: web items by REQUEST | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-16 | Clipboard-assisted entry | KUXF-16 | 3 | @kiorly/device-capabilities | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-29 | Device capabilities | KUXF-16 | 3 | @kiorly/device-capabilities, mobile-foundation minor | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-17 | Wallet passes | KUXF-17 | 4 | @kiorly/wallet | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | no paid signing without founder approval; device evidence | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-19 | NFC | KUXF-17 | 4 | @kiorly/nfc | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | no paid signing without founder approval; device evidence | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-18 | Notification actions | KUXF-18 | 4 | @kiorly/notification-actions | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-20 | Widgets and shortcuts | KUXF-18 | 4 | policy first | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-24 | Medication reminders | KUXF-18 | 4 | @kiorly/notification-actions | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-21 | Bluetooth medical devices | KUXF-19 | 4 | @kiorly/medical-devices (interface) | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-22 | Health platform data | KUXF-19 | 4 | interface | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-23 | Wearables | KUXF-19 | 4 | interface | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-25 | Digital queue | KUXF-20 | 4 | reuse @kiorly/vertical-framework | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-26 | Mobile-to-desktop handoff | KUXF-20 | 4 | design notes | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-27 | AR | KUXF-20 | 4 | discovery | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none | dispatch agent; claim paths; first increment per WAVE_PLAN |
| CAP-28 | On-device AI | KUXF-20 | 4 | discovery | DISCOVERY | NOT_STARTED | NOT_STARTED | NOT_STARTED | NOT_STARTED | none | none | none | `kuxf.<name>` (to register) | registry row set, CODE-READ | none | dispatch agent; claim paths; first increment per WAVE_PLAN |

## 3. Increment rows (first releasable increments)
| ID | Increment | Agent | Depends on | Status | PR / exact-head SHA | CI | Device | TEST | LIVE | Activation | Next action |
|---|---|---|---|---|---|---|---|---|---|---|---|
| INC-02-1 | `@kiorly/barcode` 0.1.0 (classifier, GS1, debounce, QR encode) | KUXF-02 | none | BUILT (merged `42bdd5a8`, tarball sha256 `6b48146381090de7ab8945d49fe7d9bd45309fc478bdce88cc00bead29c87662`) | n/a (library, nothing deployed) | n/a | n/a | n/a | n/a | n/a | consume per product |
| INC-03-1 | `@kiorly/biometrics` 0.1.0 (policy, step-up types) | KUXF-03 | none | NOT_STARTED | n/a | n/a | n/a | n/a | n/a | n/a | dispatch |
| INC-03-2 | Step-up contract draft (REQUEST to `src/auth` owner) | KUXF-03 | INC-03-1 | NOT_STARTED | n/a | n/a | n/a | n/a | n/a | n/a | after INC-03-1 |
| INC-04-1 | `@kiorly/media-optimization` 0.1.0 (policy, budgets) | KUXF-04 | W352 interface agreement | NOT_STARTED | n/a | n/a | n/a | n/a | n/a | n/a | message W352 first |
| INC-07-1 | `@kiorly/network-adaptation` 0.1.0 | KUXF-07 | none | NOT_STARTED | n/a | n/a | n/a | n/a | n/a | n/a | dispatch |
| INC-09-1 | `@kiorly/deep-links` 0.1.0 | KUXF-09 | none | NOT_STARTED | n/a | n/a | n/a | n/a | n/a | n/a | dispatch |
| INC-08-1 | `@kiorly/printing` 0.1.0 (job model, idempotent id) | KUXF-08 | none | NOT_STARTED | n/a | n/a | n/a | n/a | n/a | n/a | queue |
| INC-05-1 | `@kiorly/offline` 0.1.0 | KUXF-05 | none | NOT_STARTED | n/a | n/a | n/a | n/a | n/a | n/a | dispatch |
| INC-06-1 | `@kiorly/sync` 0.1.0 | KUXF-06 | INC-05-1 | NOT_STARTED | n/a | n/a | n/a | n/a | n/a | n/a | after INC-05-1 |
| INC-10-1 | `@kiorly/secure-sharing` 0.1.0 + share-token entry | KUXF-10 | INC-09-1 | NOT_STARTED | n/a | n/a | n/a | n/a | n/a | n/a | queue |
| INC-11-1 | `@kiorly/smart-forms` 0.1.0 | KUXF-11 | INC-05-1 (draft encryption port) | NOT_STARTED | n/a | n/a | n/a | n/a | n/a | n/a | queue |
| INC-12-1 | `@kiorly/signature` 0.1.0 (receipt, canonical hash, revocation ledger, stroke model, port) | KUXF-12 | none | IMPLEMENTED | business-mobile PR 52, contracts PR 45 (open) | pending | n/a | n/a | n/a | n/a | merge on exact-head green; owners review the unification proposal |

## 4. Governance rows
| ID | Item | Status | Evidence |
|---|---|---|---|
| GOV-1 | Registry, matrix, ownership, tracker, platform facts, wave plan (this folder) | IN_PROGRESS | PR for `w353/docs` (see mailbox FYI) |
| GOV-2 | Pointer lines in `AGENTS.md` and the Global Experience Standard | NOT_STARTED | second PR `w353/governance`, merged after the W352 pointer PR to union |
| GOV-3 | Rulings POLICY-01 to 03 and class A-E ratification | DONE 25 Dec | coordinator message; classes ratified, E refused, remediation lane KUXF-05b |
| GOV-6 | KUXF-05b remediation of pharmacy POS offline payments queue and stock-count last-write-wins (owner pharmacy, Biz) | NOT_STARTED | register risk rows, CODE-READ |
| GOV-7 | Review item: encryption at rest for the Clinic PWA PHI runtime cache (class A) | NOT_STARTED | POLICY-03 accepted for now |
| GOV-4 | REQUEST to ui-components owner for web entries and pin policy | NOT_STARTED | mailbox |
| GOV-5 | Flag catalogue keys `kuxf.*` registered per increment | NOT_STARTED | per increment |
