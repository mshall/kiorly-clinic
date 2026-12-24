# KUXF wave plan (PROPOSED)

Version 0.1 (25 Dec 2026), KUXF-01 (W353). Proposal for the coordinator; nothing is dispatched by this file. Waves are priorities, not barriers: a later wave item whose dependencies are met may start. Protect the separation critical path first: the workstation load hold line is 36, one install at a time, `--test-concurrency=4`, no more than 4 KUXF agents running at once until the load stays under the line.

## 1. Rules every increment inherits
- Independent semver per package, selective imports, lazy native init, no Marketplace dependency, kill switch `kuxf.<capability>` registered in the contracts flag catalogue by the increment owner, default ON after validation, independent rollback (pin the previous tarball).
- Four separate statuses per increment (final founder directive): implementation, TEST deployment, LIVE deployment, feature activation; mobile availability reported separately from backend. Evidence labels only (BUILT, FIXTURE_TESTED, MEASURED, DEPLOYED, UNVERIFIED). Platform claims need device evidence. No percentages.
- Hard rules (from the directive): no biometric templates and no local-only auth; offline classes A-E (below); print retries never repeat a business transaction; no sensitive data in links, widgets, lock screens, wallet passes, link previews, telemetry or logs; no legal-equivalence claim for signatures without verification; voice only after verified data handling and always human-confirmed; no central patient index; clipboard read only on explicit user paste; no paid SDK or service without founder approval; Aesthetics untouched.

## 2. Offline safety classes (RATIFIED by the coordinator 25 Dec 2026)
| Class | Meaning | Examples today | Rule |
|---|---|---|---|
| A | Read-only cache | read cache in Biz, Clinic PWA runtime cache | purge at sign-out; PHI cache needs review (POLICY-03) |
| B | Idempotent low-risk acknowledgement | alert acknowledgement, inbox read mark | replay safe by idempotency key |
| C | Local draft that is not a record until the user submits and the server validates | Clinic offline registration drafts, visit-note draft save | encrypted at rest, base-revision precondition, human review, never auto-final |
| D | Queued write with server re-validation and conflict parking | home-visit status, quick vitals (`clinical` flag), specimen collect | FIFO per owner, conflict parked for a human, never last-write-wins on clinical or financial data |
| E | Online only | payments, dispensing, prescription sign or send, clinical orders, identity changes, result approval or release | the queue refuses the operation; UI says so |
Coordinator rulings (25 Dec 2026): class E is refused by the shared queue; class D uses conflict parking from day one; no last-write-wins on clinical or financial records. POLICY-01 and POLICY-02 violate the founder rule: production behaviour stays unchanged until a separate remediation PR by the product owner (lane KUXF-05b, not part of the extraction PR); both are register risk rows (CODE-READ, owners pharmacy and Biz). POLICY-03 accepted as class A with sign-out purge; review item opened for encryption at rest. KUXF-05/06 are unblocked: extract classes A-D only, ports for vault and storage, Biz tests ported green first, one capability per PR. Earlier open mapping: pharmacy POS offline sale (E by rule, exists as a queue: POLICY-01), pharmacy stock-count "last write wins" (POLICY-02), new-patient registration drafts (C with online identity creation).

## 3. Allocation and first independently releasable increments
Legend: `PURE` = shared-library work that can start without native devices (fake ports, fixtures, unit tests); `DEV` = needs device evidence before any platform claim.

| Wave | Agent | Capability | First releasable increment | Depends on | PURE now? | Device evidence | Offline classes touched |
|---|---|---|---|---|---|---|---|
| 1 | KUXF-02 | CAP-01 barcode/QR | `@kiorly/barcode` 0.1.0: code classifier and router table, GS1 parser (oracle: pharmacy `gs1.ts` cases), scan debounce, one QR encoder replacing D1 duplicates in new code | none | PURE | later: Biz scanner move (iOS and Android), HMS Scan Kit adapter UNVERIFIED | none |
| 1 | KUXF-03 | CAP-02 biometrics and step-up | `@kiorly/biometrics` 0.1.0: lock policy (grace, enabled), step-up challenge and result types, assurance levels, never templates; backend step-up contract draft as REQUEST to the `src/auth` owner | none; contract review by identity owner | PURE | native passkey client and Expo adapter need DEV | none |
| 1 | KUXF-04 | CAP-06 media | `@kiorly/media-optimization` 0.1.0: size and quality policy, edge and byte budgets, EXIF policy, step-down loop; adapters are ports. Interface agreed with W352 first | W352 mailbox agreement | PURE | web canvas and Expo image adapters need DEV | none |
| 2 | KUXF-05 | CAP-03 offline | `@kiorly/offline` 0.1.0: queue core extracted with the existing Biz tests ported green first, vault and storage ports, class registry A-D plus refusal of class E, conflict parking for D | none (rulings given) | PURE | encrypted store on devices | A-E |
| 2 | KUXF-06 | CAP-04 sync | `@kiorly/sync` 0.1.0: replay engine, conflict envelope, idempotency and revision contract (also a backend-components entry proposal) | KUXF-05 port freeze | PURE | OS background task needs DEV (`expo-background-task` is not a dependency today) | B, C, D |
| 2 | KUXF-07 | CAP-05 network adaptation | `@kiorly/network-adaptation` 0.1.0: connection quality classes, backoff and data-saver policy, ports for NetInfo and Network Information | none | PURE | web API support is limited (see PLATFORM_FACTS) | none |
| 2 | KUXF-08 | CAP-08 printing | `@kiorly/printing` 0.1.0: print job model with idempotent job id (retry re-renders, never re-posts), template registry, thermal width rules; consolidate `bilingual-pdf` and `pdf-latin` duplicates server-side | none | PURE | printer hardware and mobile printing need DEV | none |
| 2 | KUXF-09 | CAP-10 deep links | `@kiorly/deep-links` 0.1.0: closed route-table builder and resolver merged from the two apps, pending-route replay; tests ported from Biz `deep-link.test.ts` | none | PURE | association files need Apple Team ID and Android fingerprint (NEEDS_HUMAN) | none |
| 2 | KUXF-10 | CAP-09 secure sharing | `@kiorly/secure-sharing` 0.1.0 plus a backend-components share-token entry: mint, expire, revoke, audit, PHI-free preview; fixture tested | KUXF-09 for link shape | PURE | share-sheet behaviour needs DEV | none |
| 2 | KUXF-11 | CAP-07 smart forms | `@kiorly/smart-forms` 0.1.0: draft store port, dirty-state, autosave policy, masks; first adopter Clinic visit-record form | KUXF-05 only for draft encryption port | PURE | none for web adopter | C |
| 3 | KUXF-12 | CAP-11 signature and consent | `@kiorly/signature` 0.1.0: consent receipt shape and content hash, no legal claim; backend consent service unification proposal | none | PURE | signature pad on devices | E for consent withdrawal (online) |
| 3 | KUXF-13 | CAP-12 voice | data-handling verification note first; `@kiorly/voice` 0.1.0 state machine with mandatory human-confirm step | verified data handling (document, then founder or counsel as needed) | PURE (state machine only) | on-device recognition needs DEV; Arabic support UNVERIFIED | none |
| 3 | KUXF-14 | CAP-13 search | `@kiorly/search` 0.1.0: Arabic-aware normalisation, ranking helpers, federation contract; no central patient index | none | PURE | none | A |
| 3 | KUXF-15 | CAP-14/15 accessibility and adaptive | RN a11y constants and breakpoint hooks as a `mobile-foundation` minor; Kiorly app adopts Biz `theme/a11y.ts` rules; web items are REQUESTs to ui-components | ui-components owner | PURE | screen-reader manual pass on devices | none |
| 3 | KUXF-16 | CAP-16 clipboard and CAP-29 device layer | `@kiorly/device-capabilities` 0.1.0 (copy helper, user-initiated paste with validation, permission broker, capability probe); then the 12 identical files into `mobile-foundation` | none | PURE | iOS paste prompt behaviour needs DEV | none |
| 4 | KUXF-17 | CAP-17 wallet, CAP-19 NFC | foundations: payload policy (no PHI), availability probes; discovery of signing cost (founder approval before any spend) | founder approval for any paid signing | PURE (policy only) | all native work DEV | none |
| 4 | KUXF-18 | CAP-18, 20, 24 | `@kiorly/notification-actions` 0.1.0: category model, quiet payloads, tap routing; merge the two `push.ts` copies; reminders policy; widgets policy (no PHI on lock screen) | KUXF-09 | PURE | action buttons, HMS push need DEV | B |
| 4 | KUXF-19 | CAP-21, 22, 23 | discovery and interface only: `medical-devices` adapter interface, health-data permission model, consumer-wellness assurance labels from health-twin | none | PURE (interfaces) | all native work DEV | none |
| 4 | KUXF-20 | CAP-25, 26, 27, 28 | discovery notes: queue reuse of `vertical-framework`, mobile-to-desktop handoff design (model on the approval-gated QR pairing in Control Center), AR and on-device AI feasibility | none | PURE (docs) | none | none |

## 4. First increments ready to dispatch now
1. KUXF-02 `@kiorly/barcode` 0.1.0 (pure, oracles exist).
2. KUXF-03 `@kiorly/biometrics` 0.1.0 plus step-up contract REQUEST (pure; contract review by the identity owner).
3. KUXF-04 `@kiorly/media-optimization` 0.1.0 (pure; first message to W352).
4. KUXF-07 `@kiorly/network-adaptation` 0.1.0 (pure, no dependency, small).
5. KUXF-09 `@kiorly/deep-links` 0.1.0 (pure, oracle tests exist).
KUXF-05 and KUXF-06 are unblocked by the coordinator rulings (class A-D extraction only). KUXF-05b (remediation lane for POLICY-01/02, owned by pharmacy and Biz product owners) is opened. Coordinator is dispatching KUXF-02, 03, 07, 08, 09 now.
Recommended concurrency while load is above the hold line: 3 to 4 agents (items 1 to 4), then add KUXF-09 and KUXF-08 as the load allows. The directive's 12 to 20 agents is reached only after the separation critical path clears.

## 5. Dependency summary
`KUXF-05 -> KUXF-06 -> KUXF-11 (draft encryption port)`; `KUXF-09 -> KUXF-10, KUXF-18`; `W352 <-> KUXF-04`; `identity owner review -> KUXF-03 contract`; `ui-components owner -> KUXF-15 web items`. Everything else is independent.

## 6. Risks to watch
- Moving Biz code into packages changes a high-traffic app: do it after the package exists and the Biz tests are green against it, one capability per PR.
- `vendor/*.tgz` plus `package-lock.json` in two apps are the merge hotspots; follow the hotspot queue in `OWNERSHIP_AND_FILE_MAP.md`.
- HMS and HarmonyOS: no source targets them and platform docs were not readable in phase 1; keep claims off until device evidence exists.
