# Wallet pass issuance and native platform: design (KUXF-WALLET-SIGN-1, KUXF-NATIVE-1)

Version 0.1, 26 Dec 2026, W482 (Track D, P2, never blocks initial launch). Docs and audit only: nothing built, nothing purchased, nothing deployed, no register edit. Founder approved the direction on 26 Dec 2026 (summary in the coordinator memory `founder-directive-unified-seven-decisions-2026-12-26`). Evidence labels: CODE-READ (read from `origin/main` heads on 26 Dec 2026), CONFIRMED (official page read), SNIPPET, UNVERIFIED, PLANNED. Companions: `WALLET_COST_AND_ACCOUNT_MATRIX.md`, `NATIVE_DEVICE_VERIFICATION_MATRIX.md`. Scope guard: Aesthetics is a future consumer only (section 12); its track and files are not touched.

## 1. Audit: reuse, extend, gap
Read: `kiorly-business-mobile` `origin/main` packages (`wallet`, `nfc`, `device-capabilities`, `barcode`, `deep-links`), Clinic `apps/api/src/passport-v2-g3/cards.core.ts`, `_docs/kiorly-passport-scale/v2/g3/WALLET_PASS_P2_SPEC.md`, `apps/api/src/clinical/rx-signer.ts`, `_docs/kuxf/*`, `_docs/agent-knowledge/w423, w430, w436, w449, w470`.

| Asset (version, location) | What it gives | Verdict | Gap or extension needed | Evidence |
|---|---|---|---|---|
| `@kiorly/wallet` 0.1.0, business-mobile `packages/wallet` | Closed PHI-free pass draft (kind, opaque ref 20 to 64 chars, startsAt, expiresAt), lifetime caps, `PassIssuer` port (`issue(draft, provider)` returns a token), `WalletPorts` (`platform`, `canAdd`, `contains`, `add`), `addPass` flow (flag, policy, probe, already-added, sign, system sheet), `probeWallet`, in-app code fallback, ar/en/fr/es strings, kill switch `kuxf.wallet` | EXTEND (0.2.0, additive) | Only 3 kinds (appointment, queue_ticket, membership) versus 8 templates; no template id or version; no region; no per-type capability matrix; `PassIssuer` has no `update`, `revoke`, `status`, no UNSUPPORTED result type (it throws and the flow maps it to `ISSUER_FAILED`); no revocation or update client calls; opaque ref pattern may not admit the Passport `kq2_` registry handles (to confirm); no Google "save to wallet" link variant or Huawei specifics; provider branding absent by design | CODE-READ, 59 package tests FIXTURE_TESTED (W423 report) |
| `@kiorly/nfc` 0.1.0 | Read-only NDEF handling, one opaque handle per tag, `NFC_CAPABILITIES` (read true, write false, emulation false), availability states incl. `not_entitled`, injected `scan`/`cancel`, identity port, one session lock, kill switch `kuxf.nfc` | REUSE as is | Native adapters for iOS, Android, Huawei do not exist | CODE-READ, 50 tests |
| `@kiorly/device-capabilities` 0.1.0 (BK-07, business-mobile PR 80 `84bb391f`, contracts 2.21.0) | Permission broker (camera, microphone, photos, notifications, bluetooth, location, contacts), capability probe with `nfc_reader`, `barcode_scan`, `secure_storage`, `biometrics`, `push_apns_fcm`, `push_hms`, unknown-never-guessed rule, ar/en/fr/es strings | REUSE and extend probe names | Add `wallet_apple`, `wallet_google`, `wallet_huawei` probe names (additive minor); no native adapters (ports are injected) | CODE-READ, 45 tests |
| `@kiorly/barcode` 0.2.1 | Scan routing, GS1, QR encoding, manual entry rules; adopted in staff app, patient app, Clinic, pharmacy, lab, dental | REUSE | Wallet pass barcode value = the opaque ref, encoded through this package for the in-app code fallback | CODE-READ (index doc) |
| `@kiorly/deep-links` 0.1.1 | Closed route table, no URL parameters, pending-route replay; association file templates (`apple-app-site-association.template.json`, `assetlinks.template.json`), `VERIFICATION_CHECKLIST.md` | REUSE | Wallet "add pass" link and NFC link records resolve through it; real association identifiers are a human step | CODE-READ |
| Passport wallet spec P2 (`WALLET_PASS_P2_SPEC.md`) and `walletEligibility` in `cards.core.ts` | Eligible kinds, never-eligible kinds (receipt, payment reference, document, insurance), void within 60 s of revocation, reissue voids old pass, acceptance test list; code always returns not eligible | ALIGN | Spec allows patient initials on a pass; `@kiorly/wallet` forbids any name. Resolution in this design: the stricter rule wins (no initials) unless the privacy owner approves. Opaque ref registry type `kq2_` must be admitted by the wallet policy | CODE-READ |
| Signing pattern, `rx-signer.ts` (eRx, ADR-066) | `KmsLikeClient` (`signMessage`, `getPublicKeyDer`), AWS KMS and Huawei KMS adapters, signer off by default, SDK imported only when mode is selected, no secret read by code, tofu modules for the keys | REUSE the pattern | Apple pass signing needs a PKCS#7 signature chain over `manifest.json` with a Pass Type ID certificate (details UNVERIFIED): whether a KMS-held key can back that certificate request is an open risk (section 7) | CODE-READ |
| Server issuance service, template registry, issuance records, revocation list | none anywhere | GAP (build, server side) | New | CODE-READ (registry: "no implementation found") |
| Native adapters (PassKit, Google Wallet, Huawei Wallet Kit, Core NFC, NfcAdapter, HMS) | none | GAP | New, needs dev builds and devices | CODE-READ |
| Control Center wallet surfaces | Control Center pages live in `kiorly-marketplace` `apps/ops` (`ControlCenter*Page.tsx`); none for wallet | GAP (extend existing Control Center) | See section 9 and the independence note | CODE-READ |
| Kill switches | `kuxf.wallet`, `kuxf.nfc` (contracts 2.17.0), `kuxf.device_capabilities` (2.21.0); served by no API yet (bootstrap serves only deep_links, barcode, offline) | EXTEND | Serve wallet and nfc keys when an adopting app reads them (W436 follow-up) | CODE-READ |

## 2. Architecture and package boundaries
Principle: the engine (anything that signs, stores state or decides) is server side; devices only add, display and read. Keys never reach a client.

| Layer | Location | Content | Depends on |
|---|---|---|---|
| Contracts | `kiorly-contracts` (additive minor) | Pass template schema, issuance request and result schema, lifecycle states, revocation event, error codes, flags | none |
| Issuance service (the engine) | `kiorly-backend-components`, new entry `@kiorly/platform/wallet-issuance` (module with ports, no product code) | Template registry and versions, authorization checks, issuance records, state machine, revocation list and endpoint, anti-replay, rate limit, audit events, adapter registry, health and metrics | Persistence port (each product service supplies its own tables; no shared central patient index), `KmsLikeClient` pattern, outbox for update fan-out |
| Issuer adapters | same repo, sub-entries `wallet-issuance/adapters/{apple,google,huawei,fake}` | Contract in section 5. Each adapter is replaceable and returns explicit UNSUPPORTED | KMS client, provider SDKs imported only when the adapter is selected (the `rx-signer` rule) |
| Pure client library | `kiorly-business-mobile` `packages/wallet` 0.2.0 (extends 0.1.0) | Templates (closed shapes), capability matrix lookup, request builders, status mapping, fallbacks, strings | none (no native import) |
| Native adapters | new package `@kiorly/native-adapters` in `kiorly-business-mobile` `packages/native-adapters`, entries `/wallet-ios`, `/wallet-android`, `/wallet-huawei`, `/nfc-ios`, `/nfc-android`, `/nfc-huawei`, `/links`, `/storage`, `/permissions` | Implementations of the injected ports of wallet, nfc, device-capabilities. One package so Kiorly (patient app, marketplace `apps/mobile`) and Kiorly Biz (staff app) vendor the same tarball and no native module is duplicated | Expo modules or config plugins (library choice: section 6) |
| Apps | patient app, staff app, provider websites (web "add to wallet" link only), Passport | Consumers only; no pass logic in apps | the libraries above |
| Control Center | marketplace `apps/ops` (existing) plus the issuance module's admin API | Section 9 | admin API of the issuance module |

Decision: the pass engine is NOT in `@kiorly/wallet`. That package stays pure and dependency free (its tested guarantee). Server and native code are separate artifacts with independent semver. No dependency on Marketplace code: the issuance module is a shared component; each product that issues passes mounts it against its own database (consistent with AH-C2 independence). Business must work with Marketplace absent: the Control Center wallet screens are served by the product's own admin or a Control Center instance that does not need Marketplace at start-up (flag consumption follows the AH-C4 last-known-good model).

## 3. Pass types as extensible templates
Template = id, version, kind, closed field schema, lifetime cap, lock-screen string keys (from the strings table, never from data), barcode source (opaque ref), per-provider mapping, localization keys, branding slot (logo and colours from tenant config, never free text), eligibility rule. Unknown fields refused. A new type is a template plus a mapping, no code branch.

| Template id | Purpose | Data on the pass | Lifetime cap (proposal) | Notes |
|---|---|---|---|---|
| `patient_identity_ref` | Reference to a Kiorly identity | Opaque ref only, generic title | 366 days | Never a medical record number, name or national id; resolves server side after authorization |
| `passport_ref` | Kiorly Passport reference card | Opaque `kq2_` ref, status | follows Passport card lifetime | Align with `walletEligibility`; revocation under 60 s target from the Passport spec |
| `appointment` | Visit time | Opaque ref, start, expiry | 90 days (existing) | No clinic, doctor, specialty, location text |
| `membership` | Plan or package membership | Opaque ref, expiry | 366 days (existing) | |
| `loyalty` | Points or visits | Opaque ref, expiry | 366 days | No balance text on lock screen unless the business owner enables it and privacy review passes |
| `provider_identification` | Staff or provider badge | Opaque ref, expiry | 366 days | Branding from the tenant; no licence numbers |
| `facility_access` | Access to a facility | Opaque ref, expiry | short (7 days proposal) | Not an NFC access credential (section 8) |
| `event_service` | Event or service ticket | Opaque ref, start, expiry | 90 days | |
| `queue_ticket` (existing) | Queue position | Opaque ref, expiry | 1 day | Already in 0.1.0 |

Never eligible (carried from Passport): receipt, payment reference, document, insurance, anything carrying money or clinical context.

### Capability matrix (platform x type x region), the shape
The matrix is data in the issuance module, edited through the Control Center, with a default of `UNSUPPORTED`. A cell holds: `status` (UNSUPPORTED, PLANNED, ADAPTER_BUILT, DEVICE_VERIFIED, ENABLED), supported operations (issue, update, revoke), evidence link. Starting state for every cell is below; nothing is verified.

| Platform / provider | patient_identity_ref | passport_ref | appointment | membership | loyalty | provider_identification | facility_access | event_service | Regions (Egypt first; KSA, UAE prepared) |
|---|---|---|---|---|---|---|---|---|---|
| iOS, Apple Wallet | PLANNED | PLANNED | PLANNED | PLANNED | PLANNED | PLANNED | PLANNED | PLANNED | EG: UNVERIFIED, SA: UNVERIFIED, AE: UNVERIFIED |
| Android, Google Wallet | PLANNED | PLANNED | PLANNED | PLANNED | PLANNED | PLANNED | PLANNED | PLANNED | EG: passes-only Wallet (SNIPPET), SA: UNVERIFIED, AE: UNVERIFIED |
| Huawei, Huawei Wallet | UNVERIFIED (kit pass types and availability unknown) | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED | all UNVERIFIED |
| Web and unknown | UNSUPPORTED (in-app code) | UNSUPPORTED | UNSUPPORTED | UNSUPPORTED | UNSUPPORTED | UNSUPPORTED | UNSUPPORTED | UNSUPPORTED | n/a |
| HarmonyOS NEXT | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED | UNVERIFIED | n/a |

Rule: no assumption that every platform supports every type. A cell is promoted only by evidence (section 11).

## 4. Pass lifecycle (state machine)
States: `DRAFTED`, `AUTHORIZED`, `SIGNED`, `DISTRIBUTED`, `INSTALL_REPORTED`, `ACTIVE`, `UPDATED` (a transition back to ACTIVE with a new revision), `EXPIRED`, `REVOKED`, `REPLACED`, `FAILED`.

| From | Event | To | Guard and effect |
|---|---|---|---|
| (none) | create request | DRAFTED | Template and version exist; payload passes the closed schema |
| DRAFTED | issuance authorization | AUTHORIZED | Caller is the subject or an authorized staff role in the same tenant; consent present; rate limit passes; audit event written |
| AUTHORIZED | adapter signs | SIGNED | Adapter supports type, region and platform, otherwise UNSUPPORTED and stop; signature by KMS-backed key; no key material in the response |
| SIGNED | single-use short-lived distribution token consumed | DISTRIBUTED | Anti-replay: token hashed at rest, one use, minutes of validity, bound to the subject and device class |
| DISTRIBUTED | client reports add result | INSTALL_REPORTED | A client report is a claim, not proof (Apple gives no reliable install confirmation to the issuer: UNVERIFIED); status stays "reported" |
| INSTALL_REPORTED | first provider-side signal (web service registration, object state) or first barcode use | ACTIVE | Where a signal exists |
| ACTIVE | template or data change | UPDATED then ACTIVE | New revision; provider update call (adapter declares update support, else explicit UNSUPPORTED and the pass is replaced instead) |
| any live state | expiry time | EXPIRED | Server voids at expiry (existing package rule) |
| any live state | revoke (consent withdrawn, identity dispute, refund, unlink, staff action) | REVOKED | Opaque ref added to the revocation list first, then provider void or expire call; point of use checks the server |
| ACTIVE | replace | REPLACED | New ref issued, old ref revoked; the old pass is voided, never edited into the new one |
| any | adapter error | FAILED | Retry with idempotency key; terminal after policy limit; code only, no provider text stored |

Invariants: revocation list is authoritative (a stale pass on a phone is useless because redemption checks the server); all transitions are audited; transitions are idempotent by request id; a pass is never "installed" in the UI until the OS dialog or provider signal says so.

## 5. Issuer adapter contract
```ts
interface IssuerAdapter {
  id: "apple" | "google" | "huawei" | "fake" | string;
  describe(): AdapterCapabilities;             // pure, no network
  health(): Promise<AdapterHealth>;            // credential and certificate state, expiry days, never secrets
  issue(req: IssueRequest): Promise<IssueResult>;
  update?(req: UpdateRequest): Promise<UpdateResult>;
  revoke?(req: RevokeRequest): Promise<RevokeResult>;
  status?(ref: OpaqueRef): Promise<ProviderStatus>;
}
type AdapterCapabilities = {
  types: Record<TemplateId, { versions: number[]; operations: ("issue"|"update"|"revoke"|"status")[] }>;
  regions: string[];                 // ISO 3166 codes the issuer account is verified for; empty until VERIFIED
  deviceCapabilities: CapabilityName[]; // from @kiorly/device-capabilities (wallet_apple etc.)
  signing: { method: "kms_p256"|"kms_rsa"|"provider_api"|"external_secret"; certificateExpiry?: string; rotation: "supported"|"manual" };
  evidence: "UNVERIFIED"|"FIXTURE_TESTED"|"ISSUER_CONFIGURED"|"SIGNING_VERIFIED"|"DEVICE_VERIFIED";
};
type Result<T> = { ok: true; value: T } | { ok: false; code: "UNSUPPORTED"|"NOT_CONFIGURED"|"RATE_LIMITED"|"PROVIDER_REJECTED"|"TRANSIENT"|"INVALID"; reason?: string };
```
Rules: absence of an operation returns `UNSUPPORTED` explicitly (no silent success, no throw as a control path); `describe()` is the source for the Control Center capability matrix; `issue` never returns key material, only a distribution artifact (pkpass reference, Google save link or JWT, Huawei pass reference); provider error text is dropped, only the code is kept; a conformance test suite (section 10) runs against every adapter including `fake`; `fake` is the only adapter that can run in CI.

## 6. Native adapters (mobile)
All adapters implement injected ports already defined (`WalletPorts`, `NfcPorts`, `device-capabilities` probe and permission ports). Rule: a port that did not execute the native operation returns failure or unsupported, never success.

| Platform | Wallet | NFC read | Links, storage, permissions |
|---|---|---|---|
| iOS | PassKit (`PKAddPassesViewController`, `PKPassLibrary` for contains and canAdd) via a small Expo module | Core NFC `NFCNDEFReaderSession` (iOS 11+, one active session, CONFIRMED in `PLATFORM_FACTS`); needs the NFC capability and usage description; entitlement path is the founder action in section 14 | Universal Links, Keychain via the secure-storage adapter, `UNUserNotificationCenter`/permission APIs |
| Android | Google Wallet API client (save to wallet, availability check) via a small Expo module | `NfcAdapter` with `NDEF` discovery (permission `android.permission.NFC`; Android 16 first-intent notice and user block, CONFIRMED in `PLATFORM_FACTS`) | App Links, Keystore-backed storage, runtime permissions |
| Huawei (no GMS assumed) | Huawei Wallet Kit where available (UNVERIFIED: availability, SDK, regions) otherwise explicit UNSUPPORTED | HMS or plain `NfcAdapter` on Android-based HMS devices: UNVERIFIED | Huawei App Linking vs plain app links: UNVERIFIED; no GMS dependency allowed in the path |
| HarmonyOS NEXT | UNVERIFIED, out of scope until a device and a documented API exist | UNVERIFIED | UNVERIFIED |

Library choice is an implementation decision of the owning unit (WN-07, WN-08): prefer maintained Expo-compatible modules or a thin in-house Expo module; each candidate needs a licence check and a "no network, no analytics" review before adoption; no paid SDK. Unverified claims about library behaviour stay out of docs until read from source.

## 7. Security, key management and privacy
| Topic | Design |
|---|---|
| Signing keys | Server side only, in KMS (AWS now, Huawei KMS when Egypt hosting lands), same `KmsLikeClient` seam as eRx. A key per provider and environment. Nothing in git, no key or issuer credential in logs, CI, mailbox or reports; never sent to a mobile client |
| Apple certificate constraint (open risk) | Pass Type ID certificate and the pass signature chain: whether a KMS asymmetric key can generate the CSR and sign the PKCS#7 is UNVERIFIED. Fallback if not: the private key stays in the secrets manager of the issuing service (never in repo), accessed by one least-privilege role, with rotation runbook. Decision recorded before key creation, founder informed because it creates a key |
| Certificate lifecycle | Inventory per adapter (`health()` returns days to expiry), alerts at 60, 30, 14, 7 days, rotation runbook, dual-certificate overlap, expired certificate puts the adapter into `NOT_CONFIGURED` and the client shows the in-app code |
| Least privilege | Issuer role can sign and write issuance records only; no read of other tenants; separate admin role for the Control Center; break-glass audited |
| Tenant isolation | Every record and template is tenant scoped; revocation lookup keyed by opaque ref plus tenant; cross-tenant ref is indistinguishable from unknown |
| Issuance authorization | Subject consent or authorized staff role; step-up for identity-type passes (Passport rules); pass kinds eligible per Passport spec |
| Anti-replay | Single-use distribution token (hashed), short TTL, request idempotency key, device-class binding |
| Rate limits and abuse | Per subject, per tenant and per IP limits; daily issuance caps per tenant set in the Control Center; anomaly counters (many revocations, many failed tokens) |
| Revocation enforcement | Authoritative server list; point-of-use check; target void within 60 s (Passport spec); provider update failures retried through the outbox and shown in the Control Center |
| Privacy | No sensitive medical data in passes. Opaque revocable reference plus authorized retrieval. No names, phone, diagnosis, clinic, doctor, location text, amounts. Telemetry carries codes only. Lock-screen relevance notifications that would carry content stay unsupported |
| Audit | Append-only events: template change, adapter config change, issue, update, revoke, replace, certificate rotation, flag change; actor, tenant, reason code; no payload |
| Threat notes | Pass file theft (opaque ref only, revocable), screenshot of barcode (single bearer ref: bind use to point-of-use check, optional rotating suffix as a later design item), phishing links (links carry opaque ids only, resolver closed), key exfiltration (KMS or role scoped), forged revocation (admin API authorization and audit) |

## 8. NFC boundaries (carried into acceptance)
| Capability | Status in this programme |
|---|---|
| Tag reading | In scope, read only, opaque handle (existing package) |
| Tag writing | Not offered. Separate decision, separate package if ever |
| Card emulation | Not offered |
| Contactless payment acceptance | Not here. Only through the approved Kiorly Pay architecture and PSP adapters |
| Secure access credentials (door, building) | Not here. A `facility_access` pass is a barcode reference, not an NFC credential |
| Payment credential handling | Never in these packages; no card data on a pass or tag |
| UID read | Not offered |

## 9. Control Center (extend the existing Control Center)
Existing surface: marketplace `apps/ops` `ControlCenter*Page.tsx` plus the platform flag control plane. New pages (PLANNED, UI work uses the internal design registry first and the six creative tools only if a gap remains; `[creative-tools]` considered: none used in this docs task):

| Surface | Content | Permission |
|---|---|---|
| Providers | Per adapter: configured yes or no, signing method, evidence level, last health check, credential reference names (never values) | platform admin |
| Certificate health | Expiry countdown per certificate, rotation history, alerts | platform admin |
| Templates | Types, versions, field schema (read only for closed fields), lifetime caps, localization keys, status (draft, active, retired) | platform admin; tenant admin for branding only |
| Branding | Per tenant logo and colours from approved assets, preview, no free text on pass | tenant admin |
| Regional availability | The capability matrix (platform x type x region) with evidence level and last verification date | platform admin |
| Issuance metrics | Issued, installed (reported), active, expired, revoked, failed by code, latency, per provider and tenant (aggregate only) | platform admin, tenant admin (own tenant) |
| Revocation | Search by opaque ref or subject handle (authorized), revoke, replace, bulk revoke by tenant with confirmation and reason | platform admin, tenant admin |
| Audit | Event stream view | auditor |
| Capability flags | `kuxf.wallet` and proposed per-provider kill switches `kuxf.wallet_apple`, `kuxf.wallet_google`, `kuxf.wallet_huawei` (Module, default ON, not registered, registration is the first additive contracts PR of WN-04). With no issuer configured they have no effect on behaviour (result is `unsupported`) | platform admin |
Independence note: the ops pages sit in the marketplace app. The Business independence programme (AH-C2, AH-C4) requires Business to run with Marketplace absent: the issuance admin API must be served by the issuing product, and the Control Center page must tolerate an unreachable issuer (show last-known state). Coordinate with the AH-C4 owners before building the UI.

## 10. Test plan mapped to acceptance
| Acceptance criterion (founder, 26 Dec 2026) | Test or evidence | Level reachable without hardware | Needs |
|---|---|---|---|
| Real issuer configured | Adapter `health()` returns configured and certificate valid; Control Center shows it | no | founder accounts, cost approval |
| Signing verified | Signature verified by an independent verifier (Apple: `signpass`-style check, Google: save link accepted, Huawei: provider accepts); unit tests against fixtures prove only the format | partial (format) | real certificate |
| Real pass issued and installed on a physical device | Matrix rows W-03, W-14 | no | physical device |
| Update verified | W-06 and adapter conformance `update` test | partial | device |
| Revocation verified | W-07, 60 s target measured, point-of-use refusal integration test on real Postgres | partial (server half) | device for the pass half |
| Privacy and security checks | Red-first tests: payload closed schema, no key in responses or logs (sentinel tests), tenant isolation tests on real Postgres, rate limit and replay tests, lock-screen review W-10, secret scan of repo and artifacts | yes (server) | device for W-10 |
| Regional availability verified | W-13 per region; cost matrix region cells filled from official pages | no | device and official pages |
| In-app code fallback preserved | Existing package tests plus device scenarios W-02, W-04 | yes | |
| Never show success when the native operation did not execute | Port contract tests (adapter returns failure when the OS call is not made) and device rows | partial | device |
| NFC boundaries | Capability constants test (existing) plus negative scenarios N-11 | yes | device for N-11 |
| Native module not duplicated between Kiorly and Biz | Both apps vendor the same tarball digest; R2 allowlist check in workspace | yes | |
Server test layers: unit (state machine table tests, policy), conformance suite for adapters (fake always, real ones skipped unless configured, skip is reported, not hidden), integration on private Postgres (issuance records, revocation, tenant isolation, outbox update), mutation runs (W423 harness style) on policy and state machine, kill switch tests, KMS fake with sentinel secret leakage tests.

## 11. Evidence ladder and support claims
Order: `PLANNED` -> `BUILT` -> `FIXTURE_TESTED` -> `ADAPTER_BUILT` -> `ISSUER_CONFIGURED` -> `SIGNING_VERIFIED` -> `DEVICE_VERIFIED` (physical device, matrix row with evidence) -> `UPDATE_REVOKE_VERIFIED` -> `REGION_VERIFIED` -> `SUPPORT_CLAIMED`. Production support may be stated for a cell (platform x type x region) only at `SUPPORT_CLAIMED`, which requires every criterion in section 10 for that cell. Fixture-tested packages are never native support. Deployment status (TEST, LIVE) is reported separately, per the deploy policy.

## 12. Consumers and future contracts
Patient app (marketplace `apps/mobile`), Biz staff app, Passport (card to pass mapping through `walletEligibility`), Business products, provider websites (web page offers "add to wallet" via a link that resolves to the same issuance endpoint, browsers without wallet get the in-app code or a printable QR), Marketplace. Aesthetics: future consumer contract only. This document defines the template and issuance API such a consumer would call; nothing is built for it, no Aesthetics file is touched, and its pass content rules would be decided by its own track with the same no-sensitive-data rule.

## 13. Work breakdown (units, owners, collisions)
Owners: Claude = backend and contracts and docs; Kimi = mobile packages (suitable per BK pattern); human = anything needing an account, device or founder. All units P2, none blocks initial launch. Each unit claims its own paths through the claims table.

| Unit | Content | Owner | Depends on | Collision notes |
|---|---|---|---|---|
| WN-00 | This doc set, merged | W482 | none | Register file: W480 holds it, see section 15 |
| WN-01 | Contracts additive minor: template and issuance schemas, per-provider flags, wallet probe names | Claude | WN-00 | Contracts minors are claimed by open PRs (latest merged 2.21.0, W470 saw two PRs claim 2.20.0): check merged titles first; BK-07 owns `kuxf.device_capabilities` (Kimi), add probe names through a request to Kimi or a minor PR he reviews |
| WN-02 | `@kiorly/platform/wallet-issuance` core: template registry, state machine, records port, revocation list and endpoint, audit, rate limit, anti-replay, fake adapter, conformance suite | Claude | WN-01 | backend-components claims (W478 outbox lives in `src/outbox/`: reuse, do not edit); new directory only |
| WN-03 | Adapter skeletons Apple, Google, Huawei returning `NOT_CONFIGURED` or `UNSUPPORTED`; KMS seam reuse; certificate health | Claude | WN-02 | Reuse `erx-core` `KmsLikeClient`; no SDK dependency added (SDK imported on selection) |
| WN-04 | `@kiorly/wallet` 0.2.0: 8 templates, matrix lookup, revoke and update client, new strings ar/en/fr/es (MACHINE_DRAFT) | Kimi | WN-01 | Same package as W423 (Claude): W423 is DONE, so Kimi owns it; mailbox FYI to W423 lineage not needed |
| WN-05 | `@kiorly/native-adapters` skeleton and wallet adapters iOS and Android (dev build, no purchase) | Kimi | WN-04, device list | Build, plugin and Expo config touch `app.config.ts`, `plugins/` in business-mobile: claim paths; BK-08 `@kiorly/notification-actions` (Kimi) also touches native plugins and APNs/FCM: sequence BK-08 first or agree on the plugin file split |
| WN-06 | NFC adapters iOS (needs founder entitlement action) and Android; availability mapping to `not_entitled` | Kimi | WN-05, founder action 14 | BK-07 probe `nfc_reader` is the capability name; do not add a second NFC probe |
| WN-07 | Huawei adapters (wallet, NFC) or documented explicit UNSUPPORTED with evidence | Kimi + human device | WN-05 | HMS facts all UNVERIFIED: read official pages with a human fetch route first |
| WN-08 | Control Center wallet pages and admin API (providers, certs, templates, branding, availability, metrics, revocation, audit, flags) | Claude (API), UI owner TBD by the coordinator | WN-02 | `apps/ops` is the marketplace repo: marketplace PR limits (at most 2 runs in flight) and the Business independence note in section 9; design reference lookup per `[creative-tools]` rules before any screen |
| WN-09 | Passport integration: `walletEligibility` mapping, revocation hook, `kq2_` ref admission | Claude | WN-02 | Passport files are Clinic `passport-v2-g3`: check claims; keep the stricter no-initials rule |
| WN-10 | App adoption: patient app and Biz staff app "Add to wallet" and NFC read entry points behind `kuxf.wallet`, `kuxf.nfc`, serve flags in bootstrap | Kimi | WN-04..06 | Bootstrap flag serving follows W436 pattern in five APIs; marketplace `apps/mobile` is the patient app |
| WN-11 | Device verification campaign (matrix rows) | human with existing devices, Kimi assists | WN-05.. | Evidence in private storage |
| WN-12 | Issuer onboarding (real accounts, certificates, keys) | founder decisions then human | founder approval of cost matrix | No spend authorized now; blocks every `ISSUER_CONFIGURED` and later status |
Critical path to a first claim: WN-01, WN-02, WN-12 (accounts), WN-05, WN-11. Everything before WN-12 can proceed on fakes and stays FIXTURE_TESTED at most.

## 14. Founder action sheet: iOS NFC tag reading entitlement (status NEEDS_FOUNDER_ACTION)
Register note for `KUXF-NATIVE-1`; the register file was not touched (W480 holds the governance files, coordination by mailbox). This is an Apple developer-account action the founder performs; W482 cannot and did not do it.

| Item | Content |
|---|---|
| Who | The Account Holder of the Apple Developer account (CONFIRMED: capability requests are done by the Account Holder) |
| Where | developer.apple.com, Certificates, Identifiers and Profiles, Identifiers, select the App ID of each app (patient app and Kiorly for Business; the bundle ids are in each app config, expected `com.kiorly.app` and `com.kiorly.business`: confirm in `app.config.ts` before acting) |
| Step 1 | Open the App ID, Capabilities tab. If "NFC Tag Reading" is listed as an ordinary capability, enable it and Save (no request needed). Whether it is ordinary or managed: UNVERIFIED (the page read does not list it) |
| Step 2, only if it is managed | App ID, Capability Requests tab, Request, complete the form with the text below, submit. Apple assigns the entitlement; then enable it on the Capabilities tab (CONFIRMED general process) |
| What to state (draft text) | "The app reads NFC NDEF tags that contain a single opaque identifier (a Kiorly link or reference) placed by clinic staff on appointment or check-in materials. The app only reads tags. It does not write tags, emulate cards, read tag serial numbers or process payments. The identifier is resolved by our server after the user signs in; the tag contains no personal or medical data. Reading starts only when the user taps a Scan button; one session at a time." |
| Also needed in the build (engineering, not the portal) | `NFCReaderUsageDescription` text in Info.plist (ar/en wording supplied by WN-06) and the capability in the provisioning profile (regenerate the profile after enabling). Exact key names: confirm in Apple documentation (page fetch returned 404 for the Core NFC article; UNVERIFIED) |
| Expected turnaround | UNVERIFIED. If ordinary: immediate. If managed: unknown, plan for days to weeks |
| Risks | Request wording rejected if it implies tag writing or payments (keep the text above); wrong App ID (do it for each app that will read tags); profile not regenerated; request made on a team account without the Account Holder role |
| Android and Huawei | No portal action for the NFC permission (declared in the manifest). Huawei: nothing found, UNVERIFIED |
| Cost | No extra charge found beyond the membership (cost matrix) |
| Not approved by this sheet | Any hardware purchase, any paid account, any key or certificate creation |
After the founder acts, record the date and result in the register row and send a mailbox note so WN-06 can start the iOS adapter.

## 15. Coordination and open items
- Register: KUXF-WALLET-SIGN-1 and KUXF-NATIVE-1 rows live in `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`. Suggested status text for the coordinator or W480: "Direction approved 26 Dec 2026; design `_docs/kuxf/WALLET_AND_NATIVE_PLATFORM_DESIGN.md`; NFC entitlement NEEDS_FOUNDER_ACTION (section 14); no spend authorized".
- Tracker rows CAP-17 and CAP-19 point to this design; edit by their owner (W470 lane or the coordinator).
- Unreadable official pages (Apple pass signing details, Google issuer country list and review gates, all Huawei) must be read by a human or another fetch route before any claim; every such statement is UNVERIFIED here.
- Open decisions: opaque ref format (admit `kq2_`), initials versus no initials (this design: no initials), KMS-held key for Apple certificate versus secrets manager fallback, per-provider flag names, owner of the Control Center UI.
