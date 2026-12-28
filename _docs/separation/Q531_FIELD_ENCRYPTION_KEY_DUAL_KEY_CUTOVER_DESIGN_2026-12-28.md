# Q-531 — FIELD_ENCRYPTION_KEY per-domain dual-key cutover design (read-old / write-new)

Status: **DESIGN PROPOSAL — DOCS ONLY, INERT, NOT APPLIED.** This delivery adds only this design note, a mailbox REQUEST for independent and non-Claude review, and the Q-531 queue/claim rows. It adds **no** code, test, workflow, config, env template, compose edit or migration. **No secret value was read, printed, created, rotated or applied; no TEST, LIVE, AWS, database or vault call was made.** Criterion C2 stays **NOT MET**. Labels used: **PROPOSAL**, **CODE-READ**, **UNVERIFIED** (nothing here is BUILT, TESTED, DEPLOYED or VERIFIED_TEST).

## 1. Queue row, ruling and ask

Queue row **Q-531** (`clinic:_docs/agent-queue/WORK_QUEUE.md:527`, claimed by deepseek `2026-12-28T1531Z`):

> `[repo kiorly-clinic (docs), risk 4, tier 4, C2, inert design only, ruling R2 in 20261228T1500Z-claude-coordinator-to-kimi-cursor-deepseek-ANSWER-q372-owner-map-rulings.md] FIELD_ENCRYPTION_KEY dual-key cutover design (read-old/write-new) for per-domain keys platform, marketplace, provider, clinic: existing AES ciphertext plus derived HMAC labels (growthKey, passport-scale, provider-domains), red-first test plan, rollback, no value creation or rotation, no apply. Done = reviewed design doc + mailbox REQUEST for independent and non-Claude review`

Ruling **R2** (`clinic:_docs/agent-mailbox/20261228T1500Z-claude-coordinator-to-kimi-cursor-deepseek-ANSWER-q372-owner-map-rulings.md`, section Rulings):

> **R2 RULING (`FIELD_ENCRYPTION_KEY`).** Per-domain distinct keys (platform, marketplace, provider, clinic) are the target and are not in `sharedSecrets`. Reason: one key across three databases is the foreign-secret finding.
> - NO rotation and NO value split now. The cutover for existing AES ciphertext and derived HMAC labels (`growthKey`, `passport-scale`, `provider-domains`) needs its own reviewed design: dual-key read-old/write-new, tier 4, red-first. It becomes a NEW queue row (Q-531).
> - Value creation or rotation happens only in a coordinator or founder window.

**Deliverable ask:** reviewed design doc + mailbox REQUEST for `claude-independent-reviewer` and a non-Claude reviewer (author is deepseek). No apply.

## 2. Refs used for CODE-READ evidence

| Root key | Repository | Ref read | Full SHA |
| --- | --- | --- | --- |
| `clinic` | `mshall/kiorly-clinic` | fresh `origin/main` 2026-12-28 | `30cb893453082792dc76838aea8bf650821dc5dd` (the Q-531 claim commit `8f4d9e25a` only edits queue/handoff) |
| `marketplace` | `mshall/kiorly-marketplace` | fresh `origin/main` 2026-12-28 | `2e53141dbbf1377070382b0ba57043f151c6311c` |
| `provider` | `mshall/kiorly-provider-services` | fresh `origin/main` 2026-12-28 | `c1063c65bc7c768447a2b4a626d62176a2cecfae` |
| `backend` | `mshall/kiorly-backend-components` (`@kiorly/platform` 0.88.0; PR 247 `ownedSecrets` is merged here) | fresh `origin/main` 2026-12-28 | `4a3a3a095c5a61144e478123e9387636a9a637ef` |
| `workspace` | `mshall/kiorly-workspace` | fresh `origin/main` 2026-12-28 | `758c899cf8889c20bbc09d3b857dd69c433d1e27` |

Also read via `gh api` (not a root SHA): the Q-370 per-service env design draft at `kiorly-workspace` PR 646 head `d4b9e3b039d0c983ed4c0dd9f59982664c319d99` (`_docs/service-separation/Q370_PER_SERVICE_ENV_RENDERING_DESIGN_2026-12-28.md`). Evidence format below is `<root>:<repo-path>:<line>`; every line anchor was read at these refs. Runtime facts (which env value a TEST container actually holds, how many rows are still v1, how many rows carry an old-key hash) are **UNVERIFIED** — no secret read and no database read was performed.

## 3. What exists today (CODE-READ)

### 3.1 Reader set of `FIELD_ENCRYPTION_KEY`

| Domain / repo | Reader | Anchor | Role |
| --- | --- | --- | --- |
| Shared kernel (runs in platform, marketplace and provider processes via `@kiorly/platform`) | `cfg().fieldKey` from `env('FIELD_ENCRYPTION_KEY', <published dev default>)` | `backend:src/common/config.ts:35` | Single raw value; read lazily at call time (tests can override `process.env`) |
| Shared kernel | `crypto.ts` `key()` – base64-decodes the env value and requires exactly 32 bytes | `backend:src/common/crypto.ts:4-8` | AES-256-GCM key bytes for `encryptField`/`decryptField`/`encryptBytes`/`decryptBytes`, and HMAC key bytes for `blindIndex` |
| Shared kernel | `growthKey(label)` – `createHmac('sha256', cfg().fieldKey)` where the **base64 env string itself** is the HMAC key, message `` `kiorly-growth:${label}` `` | `backend:src/common/privacy-hash.ts:9` | Derives per-label HMAC keys; **note the input encoding differs from `crypto.ts`** (raw string vs decoded bytes) |
| Shared kernel boot guard | `assertProductionSecrets` / `insecureProductionSecrets` / `KIORLY_DEV_SECRET_DEFAULTS` / `RETIRED_DEV_SECRET_VALUES` | `backend:src/common/security.ts:86-104,143-186` | Refuses missing/blank, published dev default, retired dev value and placeholder-like values for the seven names in production; `ownedSecrets` (lines 175-186) selects only those seven. **It does not know a second/previous key name.** |
| Marketplace repo / platform image (three processes: `platform-api`, `platform-jobs`, dormant `platform-marketplace`) | `cfg().fieldKey` direct derivations, base64-decoded key bytes | `marketplace:apps/api/src/passport-scale/passport-scale-support.ts:12` (`passport-scale:analytics:v1`); `.../passport-v2-g7/passport-v2-g7-support.ts:12` (`passport-v2-g7:acquisition:v1`); `.../passport-v3-g3/passport-v3-g3-flags.ts:27` (`passport-v3-g3:cohort:v1`); `.../passport-v3-g5/passport-v3-g5-support.ts:10` (`passport-v3-g5:app-growth:v1`) | Four purpose-derived HMAC keys. Everything else in this repo uses `@kiorly/platform` crypto/privacy-hash helpers or `growthKey`. |
| Provider repo | `cfg().fieldKey` direct derivations | `provider:apps/api/src/provider-domains/provider-domains.config.ts:45` (`provider-domains:challenge:v1`, decoded bytes); `.../provider-sites/provider-sites.config.ts:9` (`provider-sites:preview:v1`, decoded bytes); `.../provider-site-journey/journey.module.ts:41` (`provider-sites:journey-guest:v1`, decoded bytes); `.../telemedicine/video.ts:29` (mock video signature: `createHmac('sha256', cfg().fieldKey)` with the **raw env string**, truncated to 22 chars) | Four sites; plus `growthKey('widget-session-token')` at `provider:apps/api/src/widget/widget-token.ts:11` and kernel helpers. |
| Clinic repo (`clinic-api`) | **none** | Whole-tree `git grep -n FIELD_ENCRYPTION_KEY 30cb89345` returns docs/mailbox/queue hits only; **0 hits** under `apps/`, `infra/`, `scripts/`, `packages/`; `clinic:apps/api/package.json` has no `@kiorly/platform` dependency | Clinic's at-rest AES keys are already separate purposes: `HOME_VISIT_ADDRESS_ENCRYPTION_KEY` and `CLINICIAN_PII_ENCRYPTION_KEY` (`clinic:apps/api/src/common/pii-crypto.ts:4-9`, `clinic:apps/api/src/clinician-verification/field-crypto.ts:2-4`, tfvars comments `clinic:infra/tofu/live/*/frankfurt/kiorly-clinic/terraform.tfvars` "never rotate by replacing once data exists") |

**Finding F-1 — the fourth domain is a no-op for this key.** R2 names four domains. At the refs above only three kinds of processes read `FIELD_ENCRYPTION_KEY`: the platform processes on the platform DB, the marketplace process, and the provider process. Clinic has no reader and no ciphertext under this key; its existing AES families already use two dedicated domain keys and must NOT be swept into this cutover (they are not `FIELD_ENCRYPTION_KEY` and have their own never-replace warnings). Confirm in D-1.

### 3.2 Target domain ↔ process ↔ database (why env rendering alone is not enough)

| Domain | Process(es) | Intended database | Codebase that runs | Reads `FIELD_ENCRYPTION_KEY` today? |
| --- | --- | --- | --- | --- |
| `platform` | `platform-api`, `platform-jobs` | `platform` | marketplace repo (same `platform` image) | yes, full codebase |
| `marketplace` | `platform-marketplace` (compose profile `marketplace-split`, OFF by default) | `kiorly_marketplace` | same marketplace repo/image | yes |
| `provider` | `platform-provider` | `kiorly_provider`; optional `provider-database.env` (`required: false`) | provider repo | yes |
| `clinic` | `clinic-api` | Clinic database | clinic repo | no (F-1) |

Anchors: `workspace:infra/tofu/deploy/compose/docker-compose.yml:45-54` (`platform-api`, `env_file: platform.env`, `/srv/kx/vault`), `:66-80` (`platform-marketplace`, loads `platform.env` + `marketplace-split.env`), `:90-100` (`platform-jobs`), `:118-131` (`platform-provider`, loads `platform.env` + optional `provider-database.env`). At this ref the workspace per-service env rendering is still an OPEN draft PR (646, head `d4b9e3b0`); the owner-map config is Q-532 and still OPEN; the optional provider DB env is created only by the manual provider cutover helper. **`FIELD_ENCRYPTION_KEY` per-domain values are therefore not deliverable by the current files: `platform-marketplace` and `platform-provider` still load `platform.env` today.** The key cutover depends on Q-533 (per-service env rendering) and Q-532 (owner-map entries) landing and being applied in a window first.

**Rule (PROPOSAL, needs D-9):** a domain key may be activated for a process only when every write of that process goes to the domain's own DB and no other domain process reads that key's ciphertext or keyed values. While `platform-api` still serves marketplace business on the `platform` DB, it is the `platform` domain and uses the platform key. `platform-marketplace` uses the marketplace key only after it serves the marketplace routes against `kiorly_marketplace` (Phase B switch). `platform-provider` uses the provider key only after `provider-database.env` points it at `kiorly_provider` (or equivalent ownership proof that no other process reads its encrypted rows). **Key separation follows data ownership, not the other way round.**

### 3.3 Existing primitives and formats

| Primitive | Format / rule | Anchor | Key id in value? |
| --- | --- | --- | --- |
| `encryptField(plain)` / `decryptField(enc)` | AES-256-GCM, random 12-byte IV, 16-byte tag; `v1.<iv b64url>.<tag b64url>.<ct b64url>`; only `v1` accepted today | `backend:src/common/crypto.ts:4-24` | **No.** `v1` is a format version, not a key version. Every existing `v1` value was produced by the one shared key. |
| `encryptBytes(plain)` / `decryptBytes(enc)` | AES-256-GCM on object bytes; raw layout iv(12) + tag(16) + ciphertext; no magic/version | `backend:src/common/crypto.ts:40-51`; `LocalStorageAdapter` `backend:src/common/storage.ts:20-29`; export artifacts `backend:src/ops/control-center-export-durable.ts:125-151` | **No** |
| `blindIndex(value)` | `HMAC-SHA256(decoded key bytes, value.trim())` hex; deterministic equality index | `backend:src/common/crypto.ts:27-29` | Not applicable (output is the lookup value) |
| `safeEqual`, `sha256Hex` | ordinary helpers; not keyed by FIELD key | `backend:src/common/crypto.ts:31-32` | n/a |
| `growthKey(label)` and helpers | `growthKey(label)` (raw env string as HMAC key) then `addressHash`, `subRefOf`, `ipHashOf` (daily label) | `backend:src/common/privacy-hash.ts:9-25` | Not applicable |

Non-test source occurrences of the call spellings (`encryptField(`/`decryptField(`/`encryptBytes(`/`decryptBytes(`/`blindIndex(`) at the refs: Marketplace **29 / 22 / 0 / 0 / 9**; Provider **11 / 15 / 0 / 0 / 1**; backend-components **20 / 22 / 4 / 4 / 3** (these include the definitions in `crypto.ts` and internal kernel callers). `encryptBytes` is reached through `storageAdapter()`/`LocalStorageAdapter` in the marketplace records, patient-organizer and patient-expenses modules and in provider applicant-portal and document-intel modules, plus the control-center export artifacts.

### 3.4 Ciphertext at rest (families)

Schema-level upper bounds (parse of the Prisma schemas at the refs): **48 encrypted-looking fields across 31 models** in `marketplace:apps/api/prisma/schema.prisma`, and **29 across 18 models** in `provider:apps/api/prisma/schema.prisma`. These schemas share most kernel models, so the schema count is not proof that a process writes every column; the authoritative live set is the call sites of the primitives.

| Family | Examples (schema model.column) | Where written / read |
| --- | --- | --- |
| Patient identity / contacts / addresses | `PatientProfile.nationalIdEnc`, `PatientAddress.addressEnc`, `BookingVisitAddress.addressEnc`, `PatientContact.phoneEnc/addressEnc/noteEnc`, `PatientOrganizerItem.noteEnc/textEnc`, `PatientPersonalAppointment.placeEnc/noteEnc` | marketplace repo: `address/...` via kernel, `patient-organizer`, `records`, `patient-expenses`; provider `homecare`, `imaging`, `document-intel` |
| Records / clinical / lab / imaging / care | `SharedRecord.payloadEnc`, `LabOrder.clinicalInfoEnc/issuedEnvelopeEnc`, `ImagingReferral.issuedEnvelopeEnc`, `CarePlanBooking.notesEnc`, `FamilyShare.phoneEnc`, `LabResultHold.payloadEnc`, `SurveyResponse.commentEnc`, `MedicationReminder.nameEnc`, `ResolutionCase.summaryEnc/outcomeEnc`, `RxRelayDelivery.envelopeEnc`, `Communication.contactEnc/variablesEnc` | marketplace: `records`, `diagnostics`, `rx-relay`, `rx-verify`, `continuity`, `care-hub`, `availability`, `feedback`, `growth/rewards`; provider: `imaging`, `lab-order-relay`, `homecare`, `verticals/survey`, `document-intel`, `partner-onboarding`, `provider-site-lab` |
| Leads / invites / waitlists / support | `Lead.contactNameEnc/phoneEnc/emailEnc/licencesEnc/noteEnc`, `LeadEnrolmentReveal.codeEnc`, `LaunchInterest.contactEnc/altContactEnc`, `GuestSupportTicket.contactEnc`, `PassportMarketWaitlist.contactCipher`, `EarlyAccessInvite.recipientCipher` | marketplace `leads`, `early-access`, `passport-scale/waitlist`, kernel status/support and comms |
| Partner / product / Pay credentials and inbox payloads | `PartnerRegistration.clientSecretEnc/webhookSecretEnc`, `PartnerConnection.secretsEnc/pendingSecretsEnc`, `ProductRegistration.secretEnc/webhookSecretEnc`, `InboundEventInbox.payloadEnc`, `PayWebhookInbox.eventEnc/rawEnc`, `PayLinkIssue.tokenEnc`, `CommsProductConfig.callbackSecretEnc/hubKeySecretEnc` | kernel comms/partners/pay/control-plane/webhooks; provider partner-onboarding/verticals |
| Vault / object bytes | files under `/srv/kx/vault` (`/opt/kx/env` volume mount) written by `LocalStorageAdapter.put`; control-center export body/meta artifacts | `workspace:infra/tofu/deploy/compose/docker-compose.yml:54,80,100,131` mounts the **same** host vault path into `platform-api`, `platform-marketplace`, `platform-jobs`, `platform-provider`; `backend:src/common/storage.ts:20-29`; `backend:src/ops/control-center-export-durable.ts:125-151` |

Marketplace encrypted-call files (21; CODE-READ): `availability.service.ts`, `availability/interest-preferences.service.ts`, `care-hub.service.ts`, `care-hub/resolution.service.ts`, `continuity.service.ts`, `diagnostics/lab-identity.service.ts`, `diagnostics/lab-orders.service.ts`, `diagnostics/wallet.service.ts`, `early-access.service.ts`, `feedback.service.ts`, `growth/rewards/reward-issuance.service.ts`, `growth/rewards/rewards-query.service.ts`, `leads/lead-reveal.service.ts`, `leads.service.ts`, `passport-scale/waitlist.service.ts`, `patient-organizer.service.ts`, `records/owner-reads/records-metadata.handle.ts`, `records.service.ts`, `rx-relay/rx-choice.service.ts`, `rx-relay/rx-relay.service.ts`, `rx-verify/rx-verify.service.ts` (all under `marketplace:apps/api/src/`). Provider (9): `document-intel.service.ts`, `homecare/care-plan.service.ts`, `homecare/family-share.service.ts`, `imaging.service.ts`, `lab/lab-order-relay.service.ts`, `partner-onboarding.service.ts`, `provider-site-lab/marketplace-lab-backend.ts`, `verticals/survey.service.ts`, `verticals/verticals-http.adapter.ts` (under `provider:apps/api/src/`).

### 3.5 Derived HMAC label inventory and cutover class

Classes used below (defined here, applied per row):

- **T — stateless token / signature.** Verify under every candidate derived key (`current`, `previous`); write under `current`. Old tokens become unverifiable after the old candidate is retired → previous must stay until the token max TTL has elapsed, or the token's verifier keeps a named old-derived secret.
- **L — equality lookup / uniqueness hash at rest.** New writes use `current`. During the window, compute candidates `[current, previous]` and query with both (or `IN`). Where the preimage/source is presented again, **lazily rewrite** the matched row's column to the current hash (compare-and-swap) or run a backfill where the plaintext/source is stored.
- **P — persisted pseudonym with no plaintext at rest.** Same dual-compute at every point the stable source id is presented, plus lazy rewrite on hit. Where the source no longer exists or the value lives in append-only payloads, old-key values form an old-key lineage retained under the retention period; opt-out/deny/suppression checks MUST test **both** lineages.
- **A — analytics/evidence only.** No equality join. Write new going forward; historical rows keep the old derivation under retention; no rewrite required.
- **X — cross-domain stable identifier.** A value one domain computes and another domain or an external system stores/compares. Two different domain keys guarantee divergence. **Blocked until ruled** (section 3.7).

Shared kernel labels (defined once in `backend:src/common/privacy-hash.ts` / `crypto.ts`; execute in every process that mounts the calling module):

| # | Label / helper | Anchor | Persisted at rest / consumers | Class and treatment |
| --- | --- | --- | --- | --- |
| K1 | `growthKey('address')` → `addressHash(addr)` | `backend:src/common/privacy-hash.ts:18-21` | `CommunicationSuppression.addressHash`, `Communication.contactHashes`, `StatusSupportTicket.contactHash`, `WhatsAppContactWindow.addressHash`; consumers `backend:src/comms/comms.service.ts:206,221,226,547-548`, `comms/reply-routing.ts:30`, `messaging/messaging.hub.ts:149,224`, `messaging/whatsapp/wa-store.ts:10,14`, `patient/profile-read-ops.ts:127`, `status/support.service.ts:30,50`, `service-ports/notify-direct-handlers.ts:117`, `messaging/unsubscribe.ts:15` | **L/T** — dual candidates on every suppression/lookup; recompute where plaintext exists (`contactEnc`/query input); old unsubscribe tokens carry the old-key `ah` and must be matched by suppression checks (see K5). |
| K2 | `growthKey('subref')` → `subRefOf(sub)` | `backend:src/common/privacy-hash.ts:24` | `GrowthEvent` natural keys/dedupe (`growth/maintenance/growth-maintenance.service.ts:50`), `GrowthFraudSignal.subjectHash` (`growth/fraud/fraud-scoring.service.ts:65`, `growth/referral/referral-fraud.service.ts:42`), consent event payload `subRef` (`backend:src/patient/consent/consent.service.ts:54-55`), registry `PatientRegistered` naturalKey (`backend:src/patient/patient.service.ts:106`), attribution (`growth/attribution/attribution.service.ts:115`), audit `aggregateId` | **P/L** and possibly **X** — see F-4. Dual-lookup where compared; rewrite where `sub` source exists; append-only/hash-in-JSON rows stay old lineage until retention. |
| K3 | `ipHashOf(ip)` = `growthKey('ip:<day>')` | `backend:src/common/privacy-hash.ts:12-16` | `* .ipHash` rate-limit/evidence columns (`marketplace:apps/api/prisma/schema.prisma:418,2341,2638`; provider `ipHash` ×3), limiter keys | **A** — daily rotating; limiter entries expire; no equality migration. New writes/keys use new derivation; old values age out; consent evidence rows keep old value under retention. |
| K4 | `blindIndex(value)` | `backend:src/common/crypto.ts:27-29` | `Lead.phoneHash/emailHash` (`marketplace:apps/api/src/leads/leads.service.ts:108-111,194-195`), `EarlyAccessInvite.recipientBlind` (`early-access.service.ts:66-73`), `PassportMarketWaitlist.contactBlind` + `PassportWaitlistSuppression.contactBlind` (`passport-scale/waitlist.service.ts:42-50`), `FamilyShare.phoneHash` unique `(bookingId, phoneHash)` (`provider:apps/api/src/homecare/family-share.service.ts:52-61`); rate-limit keys `lead-reveal.service.ts:158,202` | **L** — add `blindIndexCandidates(value)`. Dual lookup **before** insert/upsert to avoid duplicates; unique constraints get new-key writes only; lazy rewrite/CAS on match; backfill from plaintext columns (`phoneEnc`, `recipientCipher`, `contactCipher`) where decryptable. |
| K5 | `growthKey('email-unsubscribe')` | `backend:src/messaging/unsubscribe.ts:11-30` | RFC 8058 token `u1.<body>.<sig>`; body carries `ah: addressHash(address)`; default `ttlDays ?? 180`; issued at `backend:src/engagement/engagement.service.ts:207` | **T (long-lived, 180 days)** — verify signature under both candidates; an old-key token's `ah` is an old-key address hash, so the suppression write/check must accept both candidates (K1). Unless TTL is shortened, `previous` must remain configured for ≥180 days after the switch (D-7). |
| K6 | `growthKey('control-center-export-download')` | `backend:src/ops/control-center-export-ttl.ts:26-27,72,149-155` | Signed export download token `kxce1`; TTL fixed 4 h (`CONTROL_CENTER_EXPORT_TTL_MS`) | **T** — verify both candidates; 4 h is the only horizon needed. |
| K7 | `growthKey('passport-patient-ref')` → `kiorlyPatientRef(...)` = `kxpr_…` | `backend:src/passport/passport-core.ts:82-83` | Platform: `passport-redeem.service.ts:56`, `empi/empi-link.service.ts:78`, `pay/orchestration/pay-orchestrator.service.ts:490`. **Provider also computes it** to match refs: `provider:apps/api/src/imaging/imaging-http.adapter.ts:39-42,88`, `imaging.service.ts:401-408`, `verticals/vertical-events.service.ts:83-85,114`. Clinic stores the granted value (`clinic:apps/api/prisma/schema.prisma:7637`, `patient-onboarding/kiosk.service.ts:287`); external imaging/vertical centres store/return it | **X — BLOCKING (F-2).** Cannot remain on `FIELD_ENCRYPTION_KEY` derivations once platform and provider differ. Needs a dedicated shared purpose secret or platform-owned computation before either domain switches. |

Marketplace direct and growth labels (marketplace repo code; runs in the platform process today and in the marketplace process after the split):

| # | Label / helper | Anchor | Persisted at rest / consumers | Class and treatment |
| --- | --- | --- | --- | --- |
| M1 | `growthKey('assistant-phone')` | `marketplace:apps/api/src/assistant/assistant.session.service.ts:9,33`; `assistant.link.service.ts:26-49`; `assistant.orchestrator.ts:264,283`; `assistant.router.ts:42` | `AssistantSession.phoneHash`, `AssistantLink.phoneHash`; per-number rate-limit keys (`assistant.rate-limit.ts:12-15`) | **P/L** — dual candidates on lookups/rate keys during window; new writes current; rows carrying only hash are lazy-rewritten when the phone is presented again or age out. |
| M2 | `growthKey('clickid')` | `marketplace:apps/api/src/growth/touch/touch.service.ts:51,99` | `clickIdHash` (`schema.prisma:2334`) | **A** — analytics; no equality. |
| M3 | `growthKey('corporate-code')` `hashCode` | `marketplace:apps/api/src/growth/corporate/corporate-code.ts:37` | Corporate code hashes | **L** — code presented at redemption → dual-match + lazy rewrite. |
| M4 | `growthKey('corporate-member')` `memberHashOf(sub)` | `corporate-code.ts:41`; `corporate-benefit.service.ts:50`; `corporate-member.service.ts:44,93` | `CorporateMember.subHash` lookup/end-date update | **P/L** — `sub` presented → dual-lookup; rewrite row on match so benefit continues. |
| M5 | `growthKey('corporate-hr')` `hrKeyHash(address)` | `corporate-code.ts:48`; `corporate/...` HR list flows | HR contact hashes | **L** — dual-match; backfill where plaintext/list source exists. |
| M6 | `growthKey('cross-product:fact')` `factRef(kind,id)` | `marketplace:apps/api/src/growth/cross-product/continuity-refs.ts:9`; `continuity.service.ts:54,107,128,152` | `factRef`, `fromFactRef`, `toFactRef`, `sourceRef` comparisons | **P/L** — ids are present in source rows; recompute backfill where possible plus dual-match; only marketplace code reads it (no external producer found in the two app repos — UNVERIFIED for other importers). |
| M7 | `growthKey('link-token')` | `marketplace:apps/api/src/growth/growth-secrets.ts:14` | Only the non-production fallback when `GROWTH_LINK_TOKEN_SECRET` is unset (prod returns null) | **none in production** — test/dev only; note for test fixtures. |
| M8 | `growthKey('partnership-code')` | `marketplace:apps/api/src/growth/loyalty/partnership-code.ts:10` | Partnership code hash lookups | **L** — plaintext code presented → dual-match + lazy rewrite. |
| M9 | `growthKey('partnership-person')` `loyaltyHashOf(sub)` | `partnership-code.ts:12` | Loyalty person lookups | **P/L** — dual-lookup; rewrite on match. |
| M10 | `growthKey('passport-care-invite')` salt | `marketplace:apps/api/src/passport-care/connection.service.ts:20,26,29,77` | `PassportProviderInvite.contactHash` (and reviewer claim decisions); `checkInvite`, `duplicateOf` | **T/P** — dual salt candidates for pending invites; `INVITE_TTL_DAYS = 14` (`passport-care/connection-core.ts:12`); old pending invites expire ≤14 days, no rewrite needed for closed ones. |
| M11 | `growthKey('passport-care-invite-code')` secret | `connection.service.ts:21,34,50,62,75` | `PassportProviderInvite.codeHash` (code + row id + secret) | **T/P** — verify code against both candidate secrets during the 14-day invite TTL; old invites expire. |
| M12 | `growthKey('reward-coupon')` `couponHash(code)` | `marketplace:apps/api/src/growth/rewards/reward-coupon.ts:23` | Coupon code hashes (`couponCodeHash`) | **L** — plaintext code presented → dual-match + lazy rewrite. |
| M13 | `passport-scale:analytics:v1` → `pseudonym(kind,id)` | `marketplace:apps/api/src/passport-scale/passport-scale-support.ts:12-13`; `growth.service.ts:30-33,54`; `early-access.service.ts:61,84,118` | `Passport*` analytics `subjectRef`/`inviterRef` columns (e.g. `schema.prisma:9742,9759,9797,9841,10151,10565,11191`); fraud `subjectHash` in `growth/fraud/case.service.ts:52`; rewards/promo patient refs; `PassportV2`/`V3` pseudonyms depend on it | **P** — many tables store only the pseudonym. Backfill where the stable source id (sub/account) is joinable; otherwise old lineage under retention. Any opt-out/suppression keyed by these pseudonyms must be checked under both keys. |
| M14 | `passport-v2-g7:acquisition:v1` → `pseudo(kind,id)` | `marketplace:apps/api/src/passport-v2-g7/passport-v2-g7-support.ts:12-14`; `acquisition.service.ts:46` | `personKey`, `recordKey` on acquisition events | **P** — historical analytics; dual-check deny/opt-out lists; re-backfill only where source ids remain. |
| M15 | `passport-v3-g3:cohort:v1` → `cohortKeyOf(sub)`, `accountKeyOf(sub)` | `marketplace:apps/api/src/passport-v3-g3/passport-v3-g3-flags.ts:27-30`; `app-control.service.ts:113,118,138,146,156,171,178,186` | `PassportV3Participation.accountKey` with `@@unique([accountKey, region, service])` (`schema.prisma:11032-11044`); account responses (`accountKey`, `cohortKey`) | **P (consent state!)** — must dual-lookup by both candidates on every request and rewrite the row to the current key on match; if only the new key is queried, a participating account looks un-enrolled and can be re-opted-in / lose withdrawals. Highest-risk P label. |
| M16 | `passport-v3-g5:app-growth:v1` → `pseudoV3(kind,id)` | `marketplace:apps/api/src/passport-v3-g5/passport-v3-g5-support.ts:10-12`; `app-growth.service.ts:71-76,92-93` | Growth event `subjectRef`, `PassportGrowthOptOut.subjectRef` (opt-out is keyed solely by pseudonym, upserted for `ACCOUNT` and `PERSON` pseudonyms) | **P (opt-out privacy)** — opt-out check MUST test both old and new pseudonyms; rewrite opt-out rows where source can be derived; old pseudonym lineage stays blocked for suppression until retirement. |

Provider labels (provider repo):

| # | Label / helper | Anchor | Persisted at rest / consumers | Class and treatment |
| --- | --- | --- | --- | --- |
| P1 | `growthKey('widget-session-token')` | `provider:apps/api/src/widget/widget-token.ts:11-13,18-26,28-31`; `widget.controller.ts:65-66`; `widget.guard.ts:61` | Token `kxw1.<body>.<sig>`; no table; TTL = policy `sessionTokenTtlSeconds`, default **900 s** (`widget-policy.service.ts:13`) | **T** — verify signature under both candidates; old tokens expire in ≤ configured TTL after switch (bounded by policy; runtime policy value UNVERIFIED). |
| P2 | `provider-domains:challenge:v1` | `provider:apps/api/src/provider-domains/provider-domains.config.ts:45`; `provider-domains.service.ts:248,269,430`; `registry-core.ts:119` | DNS TXT ownership challenge proof (`proofValue`/`verifyProof`) | **T** — `CHALLENGE_TTL_MS = 72 h`; verify proofs with both candidates while pending; new challenges current only. |
| P3 | `provider-sites:preview:v1` | `provider:apps/api/src/provider-sites/provider-sites.config.ts:7-11`; `provider-sites.module.ts:55` | Preview-link signing secrets; helper already returns `[derived, ...PROVIDER_SITES_PREVIEW_SECRETS]` | **T** — during dual window append the previous-key-derived secret as a candidate (or rely on existing env list with an operator-supplied old derived secret — names only); write/issue under current; old preview links expire by their own TTL. |
| P4 | `provider-sites:journey-guest:v1` | `provider:apps/api/src/provider-site-journey/journey.module.ts:41`; `journey.service.ts:28,96,122` | Signed guest session cookie/secret (`issueGuestSession`/`readGuestSession`) | **T** — verify both candidates until cookie TTL; write new under current. |
| P5 | raw key string HMAC (`video.ts:29`) | `provider:apps/api/src/telemedicine/video.ts:29-31` | `mockvid.<payload>.<sig>` from `MockVideoAdapter` only (fake adapter; real modes are `clinic-p2p`) | **T (mock only)** — keyring must offer the raw-string derivation so the formula is unchanged under the new key; dual verification if mock verification exists in the same process; zero production PHI impact. |
| P6 | Kernel labels mounted in Provider | `provider` schema has `addressHash` ×3, `ipHash` ×3, `phoneHash` ×3, etc.; kernel modules imported by Provider (e.g. `survey.service.ts:3-5`, `verticals-http.adapter.ts:3`, `widget/widget-token.ts:2`, `provider-site-journey/journey.module.ts:4`) call the shared helpers | Same K1–K4 persistence, written into provider DB tables | **Same classes as K1–K4** — a per-process mounted-module inventory (which kernel modules Provider mounts, which labels they call) is a pre-flight deliverable; direct source greps of the provider app show `privacy-hash` imports only at `journey.module.ts:4` (`ipHashOf`) and `widget-token.ts:2` (`growthKey`), but kernel-internal callers are the larger surface. |

### 3.6 Cross-domain couplings and hazards (must be ruled before activation)

- **F-2 `kiorlyPatientRef` is a cross-domain stable identifier (BLOCKER).** `provider` computes `kxpr_…` under its own `cfg().fieldKey` to match the refs that platform minted and external centres/Clinic stored (`provider:apps/api/src/imaging/imaging.service.ts:408`, `imaging-http.adapter.ts:42`, `verticals/vertical-events.service.ts:85,114` vs `backend:src/passport/passport-redeem.service.ts:56`, `backend:src/empi/empi-link.service.ts:78`, `backend:src/pay/orchestration/pay-orchestrator.service.ts:490`; stored at `clinic:apps/api/prisma/schema.prisma:7637`). As soon as provider's key differs from platform's, the same patient gets a different `kxpr_…` and every lookup/match breaks. This derivation must move to a dedicated purpose secret shared by the two computing domains or to a platform owner op **before** either key changes (D-2). The same question applies to any derived value an external system stores.
- **F-3 opt-out / suppression hub fan-out.** Kernel comments say an opt-out recorded in the hub reaches every other product that messaged that address (`backend:src/comms/comms.service.ts:495`). Addresses are matched by `addressHash` (`:221-226,547-548`), which is key-derived. With distinct domain keys the same address hashes differently per domain. Either the hub owner computes the suppression decision in one domain (ports, no raw hashes crossing), or suppression uses its own purpose key; a per-domain key split must not silently stop cross-product opt-outs (D-3).
- **F-4 `subRef` in events/audit.** `subRefOf` is used in kernel patient consent events (`backend:src/patient/consent/consent.service.ts:54-55`) and in marketplace growth/audit/attribution rows. If two domains emit events for the same subject, their `subRef` values diverge and correlation/dedupe breaks. Map producers per process before split; rule owner-computed subRef or accept separate lineage (D-4).
- **F-5 one shared vault volume for all four services.** Compose mounts the same `/srv/kx/vault:/data/vault` in `platform-api`, `platform-marketplace`, `platform-jobs`, `platform-provider` (`workspace:...docker-compose.yml:54,80,100,131`). Bytes are AES-GCM encrypted with the FIELD key and carry no key id (`backend:src/common/storage.ts:20-29`). After domain keys differ, a blob written by one domain cannot be read by another. Vault prefixes must be partitioned by owning domain and blobs re-encrypted under the owner's key; unknown ownership must fail closed (D-5).
- **F-6 offline script reads the env directly.** `provider:scripts/partner-registry-backfill.mjs:89-91` reads `env.FIELD_ENCRYPTION_KEY` and calls `decryptsUnder` against source ciphertext. It must not run against a mixed-key database without the keyring/previous candidate; include it in the implementation scope or window runbook.
- **F-7 same image, two domains.** `platform-api`/`platform-jobs` and `platform-marketplace` run the same marketplace-repo code. Route and table ownership (Phase B) decide which process executes which encrypted write/read. Key activation MUST follow the DB/route cutover (D-9); otherwise one table receives ciphertext from two keys a single reader cannot distinguish except by kid.

### 3.7 Existing pins in tests and callers that a format change touches

- `marketplace:apps/api/test/leads.int.spec.ts:52` asserts `row.phoneEnc.startsWith('v1.')` and `row.licencesEnc.startsWith('v1.')`.
- `provider:apps/api/test/home-visits.int.spec.ts:150` asserts `raw.addressEnc.startsWith('v1.')`.
- `backend:src/service-ports/patient-profile-write-ops.unit.spec.ts:339` asserts `nationalIdEnc.startsWith('v1.')`; `:366,395` use literal `'v1.old'`/`'v1.old-cipher'` as invalid ciphertext.
- `marketplace:apps/api/src/common/providers/vendors/email-sms-vendors.unit.spec.ts:78-82` builds `u1.` unsubscribe tokens directly; provider widget-token and video unit specs pin `kxw1.`/`mockvid.` prefixes.
- Existing unit tests set `process.env.FIELD_ENCRYPTION_KEY` to synthetic values (`marketplace:apps/api/src/leads/leads-commercial.unit.spec.ts:3`, `backend:src/control-plane/product-registration.unit.spec.ts:14`); no test relies on a real value.

Under the recommended format (section 4.3) single-key mode keeps writing `v1.` exactly as today, so these existing pins stay valid; only new **dual-mode** tests expect the version bump. That is a deliberate compatibility property, not a test weakening.

## 4. Target design (PROPOSAL)

### 4.1 Environment variable names (names only — no values here or in any repo)

| Name | Role | Proposed owner annotation (for Q-532) | Presence |
| --- | --- | --- | --- |
| `FIELD_ENCRYPTION_KEY` | **current / write key** for the domain. Same env var name as today; value becomes the domain's own distinct key. | domain owner (`platform`, `marketplace`, `provider`); `clinic` inert per F-1 | required (as today) |
| `FIELD_ENCRYPTION_KEY_PREVIOUS` | **read-old key** (the key being migrated from; during the first cutover this is the legacy shared value; during a rollback it is the key being rolled back from). Single optional companion, no list. | same domain owner as current | optional; set only during the dual-key window / rollback; removed at retirement |

- Neither name goes into `sharedSecrets`; `FIELD_ENCRYPTION_KEY` remains a per-service env-file entry with the per-domain owner annotation (R1/R2). `FIELD_ENCRYPTION_KEY_PREVIOUS` follows the same per-domain annotation and is **temporary**: during the window the same legacy value appears in each switching domain's `_PREVIOUS` slot as read-only old-key material. That transitional reuse is the one explicitly ruled exception (R2 allows dual-key read-old), is not a target shared secret, and must be gone from every env file before C2 can be claimed.
- Only two simultaneously configured keys (current + previous). No third key; a later rotation repeats the same state machine. Adding more would be a new design.
- **No value creation, no rotation, no env write happens in this design or row.** Values are created/placed only in a coordinator or founder window through the existing secret products; the doc never prints a value. The published dev default and retired dev value are already refused in production (`backend:src/common/security.ts:86-104`); the previous slot must get the same guards.
- We propose `FIELD_ENCRYPTION_KEY_PREVIOUS` as the name (D-6). It must be added to Q-532's owner map and to the workspace per-service env templates by that PR **before** any window uses it; this doc does not edit them.

### 4.2 Keyring layer (proposed new module, implementation not in this PR)

New `backend:src/common/field-keyring.ts` becomes the single owner of the following; `crypto.ts` and `privacy-hash.ts` call it, and the eight direct `cfg().fieldKey` derivation sites listed in 3.1 are changed to call it (a static guard test pins that `cfg().fieldKey` appears only in the keyring and the two helper modules).

1. **Parse lazily from `process.env`** so existing tests that set env at runtime keep working. Keys are validated: current present; base64 decodes to exactly 32 bytes; previous, when present, same; current and previous are distinct (constant-time byte compare); neither is the published dev default, a retired dev value, or placeholder-like (`/change_me|dev[-_]only|_dev_/i`) in production. Errors name variables and reasons only, never values.
2. **Boot guard integration:** `FIELD_ENCRYPTION_KEY_PREVIOUS` is deliberately **not** added to `KIORLY_DEV_SECRET_DEFAULTS` (that map means "required names" for `ownedSecrets`); instead `assertProductionSecrets` calls the keyring's companion validation whenever the name is set. So `ownedSecrets` callers keep declaring `FIELD_ENCRYPTION_KEY` only, and a set-but-weak previous value refuses boot.
3. **Key id (`kid`):** deterministic, non-reversible public identifier derived from key bytes, e.g. 16 hex chars of `HMAC-SHA256(keyBytes, 'kiorly-field-key-id:v1')`. It identifies which key encrypted a value without exposing the key. It may appear in ciphertext prefixes, metrics and batch reports; key material never does.
4. **Preserve each derivation byte-for-byte.** `keyring.rawEnvString()` exists because `growthKey`/`video.ts` use the base64 env string as the HMAC key; `keyring.cipherKeyBytes()` is the decoded 32-byte buffer for `crypto.ts`, `blindIndex` and the decoded-key labelled derivations (`passport-*`, `provider-domains`, `provider-sites`, `journey-guest`). Changing encodings while rotating would silently alter every hash even for records written after the cutover; the helpers must keep each site's original formula, only substituting key material.
5. **Candidate derivation API (PROPOSAL names):** `cipherKeyCandidates(): { key: Buffer; kid: string; source: 'current' | 'previous' }[]`; `blindIndexCandidates(value): string[]`; `derivedKeyCandidates(label): Buffer[]`; `growthKeyCandidates(label): Buffer[]`; `addressHashCandidates`, `subRefOfCandidates`, `ipHashOfCandidates`; existing single-value exports keep returning the **current** derivation for writes. All verification uses constant-time comparison over candidates.
6. **Health/status:** `fieldKeyStatus()` returns booleans/ids only: `{ currentSet, previousSet, currentKid?, previousKid? }`; never logs env values. Useful for boot smoke and monitoring the window.

### 4.3 Ciphertext format and read/write rules

Recommended **Option B — key-id envelope in dual mode, unchanged v1 in single-key mode**:

```text
text  v1.<iv>.<tag>.<ct>        legacy/single-key format (no key id)
text  v2.<kid>.<iv>.<tag>.<ct>  written ONLY while a previous key is configured (dual mode), kid = id(current)
legacy raw (no version marker): iv(12) | tag(16) | ct   (existing format; called "raw" below, not v1)
bytes v2: magic "KXF2" (4 bytes) | kid(8 raw bytes) | iv(12) | tag(16) | ct   (new writes in dual mode)
```

| Operation | Single-key mode (previous unset) | Dual-key mode (previous set) |
| --- | --- | --- |
| Encrypt text | `v1` with current (today's format; existing pins stay green) | `v2.<kid(current)>` |
| Encrypt bytes | legacy raw format with current | v2 bytes envelope with `kid(current)` |
| Decrypt text | `v2` → kid must match current; `v1` → try current (GCM authentication rejects a wrong key) | `v2` → choose current or previous by kid; **unknown kid → typed `FIELD_KEY_UNKNOWN` error, no fallback**; `v1` → try current then previous (GCM rejects the wrong one) |
| Decrypt bytes | v2 magic → kid selects current; legacy raw → try current | v2 magic → kid selects current/previous; unknown kid fail; legacy raw → try current then previous |
| `blindIndex(value)` write | HMAC under current decoded key | same (current) |
| `blindIndexCandidates(value)` | `[current]` | `[current, previous]` (deduplicated) |
| `derivedKeyCandidates(label)` etc. | `[currentDerivation]` | `[currentDerivation, previousDerivation]` |

Why hybrid: it makes retirement measurable (`v2.<oldKid>` rows are countable with a prefix scan; `v1` rows are counted by try-decrypt on scan) and makes normal reads one-key and deterministic, while keeping every existing single-key test and running system on the exact current `v1` format until a window actually starts the dual phase. **Rollback by config swap works in both directions:** after new-key writes exist, roll back by setting `current = old shared`, `previous = new domain key`; `v2.<newKid>` rows then resolve via previous and `v1` rows via current, and new writes return to `v1(old)`. Code binary rollback to a pre-keyring build is **not safe once any v2 value exists** (the old build only reads `v1`); roll back the config on the keyring build instead.

**Option A (alternative, simpler diff):** never change the format; decrypt every `v1`/legacy blob by trying current then previous and encrypt always with current. No test pins change. Cost: no cheap SQL count of old-key rows, a failed GCM attempt on every old-key read, and retirement proof needs a full-table scan job. **Recommendation: Option B**; coordinator may pick A (D-8).

### 4.4 Dual-key state machine (per domain)

```text
 S0 single-old            current = K_shared, previous unset                (today)
   │  P1 keyring-capable code released (behaviour: still S0)
   ▼
 S1 dual                  current = K_domain, previous = K_shared           (window opened; read old + new, write new)
   │  P3 backfill / lazy rekey / TTL horizon passes, counts zero
   ▼
 S2 single-new            current = K_domain, previous unset                (old key retired; C2 evidence only after this)

 Rollback from S1 (after any K_domain write): swap -> current = K_shared, previous = K_domain, still dual.
 Never: S0 with K_domain ciphertext/hashes still present; never unset previous while any K_domain value or
 old-signed token is still needed.
```

- **P0 Pre-flight (no writes):** rulings D-1…D-10; C13-style DB and vault backup/snapshot; names-only counts (no values) of each ciphertext column and label table; inventory of long-lived tokens; confirm Q-532/Q-533 applied and per-service env files exist; confirm DB ownership gates (D-9); confirm F-2…F-5 resolutions. Freeze on the domain being switched.
- **P1 Code only:** release keyring-aware `@kiorly/platform` (and marketplace/provider pins + caller changes). With current = existing shared value and previous unset this is behaviour-preserving (`v1` writes, same derivations). Rollback here is a normal binary rollback.
- **P2 Value switch (coordinator/founder window, per domain):** create the domain key in the secret product; set that domain's own env file `FIELD_ENCRYPTION_KEY = K_domain` and `FIELD_ENCRYPTION_KEY_PREVIOUS = K_shared` (legacy old value; no value in repo/log). Restart only the domain's processes; boot smoke checks health booleans and a synthetic round-trip. One domain at a time, and only after its rulings are closed. Because of F-2/F-3/F-5, platform and provider must not be independently switched until the shared-identifier rulings are implemented.
- **P3 Backfill/rekey (per domain):** re-encrypt ciphertext (3.4) to v2-current; re-encrypt vault blobs; run label backfills where a source exists; lazy rewrite covers the rest; dual-check opt-outs. Idempotent, restartable, counts only.
- **P4 Retirement gate (per domain):** all of: (a) zero `v1`/legacy/old-kid ciphertext by full scan (text columns and vault blobs); (b) zero undecryptable rows; (c) label residual plan closed — every old-key-only row is either rewritten, covered by dual-check until its own retention ends, or explicitly accepted and listed; (d) token horizon passed: 180 days for unsubscribe (the long pole), 72 h domain challenges, 4 h export links, 14-day invites, widget token TTL (default 900 s); (e) rollback archive: old shared key still recoverable from the secret store for the agreed rollback period (do not destroy/overwrite it at retirement; archive decision is part of the window). Then remove `FIELD_ENCRYPTION_KEY_PREVIOUS` from that domain's env file, restart, confirm `previousSet=false`, re-run counts. C2 stays NOT MET until the normal audit/evidence path rerun (names-only, complete coverage) is accepted by coordinator/founder; this row performs none of it.
- **C2 evidence implication:** during S1 the legacy value still exists read-only in three domains' `_PREVIOUS` slots; the target "one key not shared across three databases" is reached only at each domain's S2. Do not claim C2 MET from this design.

### 4.5 Long-lived / irreversible items (window length drivers)

| Item | Anchor | Horizon | Consequence |
| --- | --- | --- | --- |
| One-click unsubscribe tokens `u1.` | `backend:src/messaging/unsubscribe.ts:11-30`; global ttl default 180 days | **180 days** from the last token signed with a candidate | Old links must remain verifiable and old `ah` suppression hashes must remain matchable for ≥180 d unless the token TTL is shortened by product decision. This single item dominates the dual window. Alternative: move unsubscribe signing to a dedicated purpose secret with its own rotation (new row, not this design). |
| Passport-care invites (salt + code secret) | `marketplace:.../connection.service.ts:20-21`; `INVITE_TTL_DAYS = 14` | 14 days | Dual verification of invite code/contact hash for pending invites; otherwise let them expire before retiring. |
| Provider domain challenges | `provider:.../registry-core.ts:119` | 72 hours | Verify with both candidates while pending. |
| Widget tokens | `provider:.../widget-policy.service.ts:13` | 900 s default (policy-configurable, runtime value UNVERIFIED) | Dual verify until max policy TTL. |
| Control-center export download tokens | `backend:src/ops/control-center-export-ttl.ts:26-27` | 4 hours | Dual verify. |
| Provider preview links / journey cookie | `provider:.../provider-sites.config.ts:9`, `journey.module.ts:41` | link/cookie TTL (UNVERIFIED exact; bounded by config) | Verify both candidates; existing `PROVIDER_SITES_PREVIEW_SECRETS` pattern can carry the old derived secret. |
| Persisted pseudonyms with no source (K2, M1, M13–M16, etc.) | see 3.5 | retention period per table | Old lineage stays under old key; opt-out/daemon checks dual; previous key needed until residual retention ends or rows are rewritten. |

Retiring `previous` before all rows in these classes are closed would silently break decryption, invite codes, unsubscribe links or consent state. The retirement gate is a hard stop; the docs-only row does not advance it.

### 4.6 Ciphertext and label backfill mechanics (for the implementation row)

- **Registry:** generate/own an explicit list of (model, column, primary key, domain owner) for every encrypted text column, plus vault key prefixes per owning domain. Do not infer from column-name regex at runtime; cross-check against the schema list in 3.4 and the table-ownership map. Provider and marketplace lists differ.
- **Text columns:** keyset paginate by primary key, batch size configurable (e.g. 500), read `pk, col`; classify: already `v2.<kid(current)>` → skip; `v1`/`v2.<oldKid>` → decrypt via keyring (current/previous), re-encrypt with current, update `WHERE pk = ? AND col = ?` (CAS on the exact old value); undecryptable with both → count and record only the primary key in a private ops log (never values), halt if any (fail closed for that batch) or after threshold. No `SELECT *`, no values in output.
- **Vault blobs:** per domain prefix, stream read→decrypt→re-encrypt as v2 envelope→atomic replace; abort on undecryptable/unknown ownership; never delete anything; counts per prefix only. Vault prefix ownership must be ruled (D-5) before the job can be scoped.
- **Derived label backfills:** per label, rewrite only where the stable source (sub/phone/code/fact id) is stored or derivable in the same DB; one job per label/table with the same keyset/CAS discipline; otherwise rely on lazy rewrite at presentation plus dual-check. Never log preimages or hash values.
- **Idempotence/restart:** every step skips already-current rows; progress is measured from counts; job takes an advisory lock per table and is safe to re-run after interruption.
- **Verification after backfill (counts only):** per column, count of rows whose ciphertext prefix is not the current kid (and count of legacy/v1 rows); zero expected at gate (a). For labels, count of rows matching candidate(old) not current per table/report. No row content printed.

### 4.7 Rollback summary

| State | Trigger | Action | What still works | Guardrail |
| --- | --- | --- | --- | --- |
| S0 code-only release (P1) | code defect | redeploy previous build | all data v1 old key | safe: no value switched |
| S1 dual, before first current-key write | boot failure, policy | restore env: current=old, remove previous | v1 old rows; tokens old | safe |
| S1 dual, after current-key writes (v2/new hashes) | incident, failed backfill | **swap:** current=old shared, previous=new domain key; keep dual; stop job | `v2.<newKid>` via previous; `v1` via current; new writes v1(old) | never unset previous; a pre-keyring binary is not a valid rollback from here |
| mid-backfill | any | stop job; rows are individually old or new; dual reads both; roll forward or swap back | mixed rows readable | job idempotent; resumable |
| S2 single-new | defect discovered | re-add previous from the archived secret-store copy (value must exist outside repo); set previous=new if returning toward old | v2/v1 both resolve by kid/current-previous | old secret must not be destroyed until rollback window closes; archive mechanism is UNVERIFIED |
| last resort | data corruption | restore DB/vault snapshot from P0 (C13 restore lane) | consistent point-in-time | not a key-rotation rollback; uses existing restore procedures, not designed here |

## 5. Red-first test plan (PROPOSED — no test is written or run by this PR)

All keys in tests are **synthetic fixtures generated in the test** (e.g. 32-byte buffers derived from clearly fake labels), never real or default values; tests never print key material. "Red on base" means the assertion fails on the unmodified `origin/main` refs above; "green condition" is the implementation acceptance. Test files are proposals (owners to create them in the implementation PRs).

| ID | Proposed test (file) | Assertion | Why red on base | Green condition |
| --- | --- | --- | --- | --- |
| R-01 | `backend:src/common/field-keyring.unit.spec.ts` | dual mode: `encryptField('x')` starts `v2.<kid(current)>.` and round-trips | base writes `v1.` only | green after keyring |
| R-02 | same | `v1` ciphertext built with old key decrypts when `current=new, previous=old` | base tries only the single current key → GCM auth failure | green |
| R-03 | same | `v2.<kid(previous)>` decrypts in dual mode; `v2.<unknownKid>` throws typed `FIELD_KEY_UNKNOWN` with no fallback | base rejects any `v2`/has no keyring | green |
| R-04 | same | rollback swap (`current=old, previous=new`) decrypts `v2.<newKid>` and `v1` | base cannot hold both | green |
| R-05 | same | single-key mode keeps writing/reading `v1` with current; `v2` current-kid still readable after retirement | base no state modes | green |
| R-06 | same | `encryptBytes`/`decryptBytes`: dual-mode v2 envelope round-trip; legacy raw blob from old key decrypts via previous; unknown kid fails; single-key writes legacy raw or defined format without breaking existing storage tests | base has one raw format/key | green |
| R-07 | same | `blindIndexCandidates(x)` = `[current, previous]` in dual mode, `[current]` single; `blindIndex(x)` always equals the current candidate; both differ when keys differ | base has no candidates | green |
| R-08 | `backend:src/common/privacy-hash.unit.spec.ts` | golden vectors: for a synthetic fixed key, `growthKey`, `addressHash`, `subRefOf`, `ipHashOf` equal the exact pre-change derivations (raw-string vs decoded-byte formulas preserved); candidate arrays return `[new, old]` | base has no candidates | green |
| R-09 | `backend:src/common/http-hardening.security.unit.spec.ts` (additions) | production boot refuses: missing current; invalid base64/length for either; previous equal to current; previous set to published dev default/retired/placeholder pattern; accepts valid distinct previous; `ownedSecrets` still validates the seven names and does not require the previous name | base has no previous-key validation | green |
| R-10 | `backend:src/common/field-keyring.unit.spec.ts` | `fieldKeyStatus()` returns only booleans/kids; error messages and logs contain no env values (spy on logger/stringify) | base has no status API | green |
| R-11 | `marketplace:apps/api/src/leads/leads.unit.spec.ts` (new/extended) | a Lead row created under old key is found by phone/email lookup under dual config (both candidates), new lead written with current hash; duplicate detection finds the old row | base computes only current hash → misses old row | green |
| R-12 | `marketplace:apps/api/src/passport-scale/waitlist.unit.spec.ts` | old `contactBlind` row/suppression is found in dual mode; duplicate returns accepted without new row; new row stores current hash | base misses old blind index | green |
| R-13 | `marketplace:apps/api/src/growth/corporate/corporate-member.unit.spec.ts` | member/benefit lookup by sub finds a row stored under old member hash during window and rewrites it to current | base hash mismatch | green |
| R-14 | `marketplace:apps/api/src/passport-v3-g3/app-control.unit.spec.ts` | participation row under old `accountKey` is found in dual mode and rewritten to current on the member's next request; unique `(accountKey, region, service)` holds | base queries current key only → looks not enrolled | green |
| R-15 | `marketplace:apps/api/src/passport-v3-g5/app-growth.unit.spec.ts` | opt-out stored under old pseudonym still suppresses new events during window; both old and new opt-out refs checked; new opt-out written under current | base checks one pseudonym | green |
| R-16 | `marketplace:apps/api/src/passport-care/connection.unit.spec.ts` | an invite created with old salt/code secret verifies in dual mode; a fresh invite uses current; after both candidates removed old invite fails closed | base one salt/secret | green |
| R-17 | `marketplace:apps/api/src/leads/leads.int.spec.ts` (+ `home-visits.int.spec.ts` provider, `patient-profile-write-ops.unit.spec.ts` backend) | existing `v1.` pins remain green in single-key mode; new dual-mode block asserts `v2` prefix and old `v1` read | base lacks dual-mode block | green (tests not weakened) |
| R-18 | static guard test (new, e.g. `backend:src/common/field-keyring.static.spec.ts` + marketplace/provider equivalents) | no direct `cfg().fieldKey` reads remain outside the keyring/helper allowlist; no new direct `process.env.FIELD_ENCRYPTION_KEY` reads in app source | base has 4 marketplace + 4 provider direct derivation sites | green |
| R-19 | `provider:apps/api/src/widget/widget-token.unit.spec.ts` | token issued under old key verifies in dual mode; newly issued token uses current signature; expired/unknown signature still rejected | base single key | green |
| R-20 | `provider:apps/api/src/provider-domains/provider-domains.service.unit.spec.ts` | challenge proof minted under old candidate verifies during window; new proof only current; after retirement old proof rejected | base single secret | green |
| R-21 | `provider:apps/api/src/provider-sites/provider-sites.service.unit.spec.ts` | `previewSecrets()` returns `[currentDerived, ...oldDerivedCandidate, ...explicitPrevious]` in dual mode; old preview link verifies | base only current + explicit env list | green |
| R-22 | `provider:apps/api/src/provider-site-journey/journey.unit.spec.ts` | guest session cookie issued under old candidate reads in dual mode; new cookie signed current | base single secret | green |
| R-23 | `provider:apps/api/src/telemedicine/video.unit.spec.ts` | mock video signature formula preserved byte-for-byte for a synthetic key; dual mode accepts old-key token and new issuance uses current; raw-string encoding pinned | base single raw key | green |
| R-24 | `provider:apps/api/src/imaging/kiorly-patient-ref.cross-domain.unit.spec.ts` (new) | platform-minted `kxpr_…` equals provider-computed `kxpr_…` for the same (sub, dependant, org, product) **after** both use their own domain keys | red until F-2/D-2 is fixed; with distinct keys the equality fails by design | **blocked**: must stay red/gated until D-2 ruling; provider key activation blocked by it |
| R-25 | vault tests (`backend:src/common/storage.unit.spec.ts` new/extended) | blob written old key reads in dual mode; new blob uses v2 envelope/current kid; unknown kid/magic corrupt fails closed; legacy raw blob still read | base single raw format | green |
| R-26 | `provider:scripts/partner-registry-backfill.test.mjs` (new or fixture) | script refuses or resolves via both candidates when source rows are mixed old/new; never prints values | base reads single env key | green |
| R-27 | backfill library tests (proposed `backend:src/common/field-reencrypt.unit.spec.ts` + per-domain registry test) | idempotent re-run rewrites zero rows; CAS protects a concurrently changed row; undecryptable row makes run fail closed and reports pk only; output is counts only | base no job | green |

Red-first acceptance for each implementation PR: run the new tests on the untouched base (documented failing count is expected and is the red evidence), then on the branch show new tests green together with the pre-existing crypto/security suites; no existing assertion is deleted or loosened (R-17 explicitly keeps single-key pins). The scan/backfill jobs are only proven by fixture tests plus a scratch-DB rehearsal; no TEST/LIVE run is part of this design.

## 6. What this design does NOT do

- No secret value is created, read, printed, rotated, split or applied; no env file, secret store, SSM, AWS or container is touched.
- No code, test, workflow, schema, migration, compose, env template, audit config or owner map is edited by this row (Q-532/Q-533/implementation rows do that under their own claims).
- No criterion is claimed MET; C2 remains **NOT MET**. No TEST/LIVE/DFS evidence is produced.
- Clinic's existing purpose keys (`HOME_VISIT_ADDRESS_ENCRYPTION_KEY`, `CLINICIAN_PII_ENCRYPTION_KEY`) are out of scope and are not rotated here.
- This doc does not decide any owner; open items are routed for ruling below.

## 7. Open rulings requested (D-1 … D-10)

| ID | Question | Author recommendation |
| --- | --- | --- |
| D-1 | Confirm Clinic has no `FIELD_ENCRYPTION_KEY` cutover (F-1): zero code readers, existing AES keys are separate purposes | Accept F-1; record clinic as no-op / inert for this key; do not touch its two purpose keys |
| D-2 | `kiorlyPatientRef` (`passport-patient-ref`) is computed in both platform and provider from the field key and stored externally (F-2) | Carve it onto a dedicated purpose secret shared only by the computing domains (or platform-owned op) **before** any provider/platform divergence; do not rotate this label with the field key without it |
| D-3 | Cross-product suppression/opt-out fan-out hashes (F-3) | Keep suppression decision in one owner domain computed with one key (ports, no raw hashes across), or give suppression its own purpose key; do not let per-domain keys fragment the opt-out list |
| D-4 | `subRef` in events/audit across domains (F-4) | Map producers per process; choose owner-computed subRef or explicitly accept separate lineages; do not compare cross-domain subRefs after split |
| D-5 | Shared `/srv/kx/vault` across four services (F-5) | Partition vault prefixes by owning domain, re-encrypt blobs per owner, fail closed on unknown ownership |
| D-6 | Env names and owner annotation: `FIELD_ENCRYPTION_KEY_PREVIOUS` as the only read-old companion; same domain owner; not in `sharedSecrets`; add to Q-532 owner map/env templates | Accept names; Q-532 adds both names with per-domain annotation; previous temporary until retirement |
| D-7 | 180-day unsubscribe token horizon versus keeping `previous` read-only for ≥180 days | Accept a long dual window (previous read-only, no new writes under old key) or approve shortening unsubscribe TTL / dedicated purpose secret as a separate row; record the chosen horizon in the window plan |
| D-8 | Format option B (dual-mode writes `v2` with key id; single-key mode stays `v1`) versus option A (always `v1`, trial decrypt both keys) | Option B; if minimal diff is preferred, Option A is acceptable with a full-scan retirement proof |
| D-9 | Activation sequencing: per-domain key switch only after Q-533 env rendering + Q-532 owner map applied, and after the domain's DB/route ownership cutover (Phase B marketplace switch, provider DB env) | Accept; one domain at a time; platform/provider blocked on D-2/D-3/D-5 |
| D-10 | Does `platform-api` serve any encrypted marketplace-owned data after the split that `platform-marketplace` will also serve? | Pre-flight table-ownership/route map required; until resolved treat `platform` and `marketplace` as one key domain and do not activate marketplace key |

## 8. Reproduce the inventory (read-only commands used for CODE-READ)

```bash
# backend-components at 4a3a3a0
git -C <backend worktree> grep -n "fieldKey" origin/main -- src/common
git -C <backend worktree> grep -n "growthKey(" origin/main -- 'src/**' ':!**/*.spec.ts'

# marketplace at 2e53141d
git -C /Users/shall/Documents/Peraonal/Work/kiorly-marketplace grep -n "cfg().fieldKey" origin/main -- 'apps/api/src/**' ':!**/*.spec.ts' ':!**/*.test.ts'
git -C /Users/shall/Documents/Peraonal/Work/kiorly-marketplace grep -n -o -E "growthKey\('[^']+'\)" origin/main -- 'apps/api/src/**' ':!**/*.spec.ts' ':!**/*.test.ts'

# provider at c1063c65
git -C <provider worktree> grep -n "cfg().fieldKey" origin/main -- 'apps/api/src/**' ':!**/*.spec.ts' ':!**/*.test.ts'
git -C <provider worktree> grep -n "growthKey(" origin/main -- 'apps/api/src/**' ':!**/*.spec.ts'

# clinic at 30cb89345: docs-only hits; no code path
git -C <clinic worktree> grep -n "FIELD_ENCRYPTION_KEY" origin/main -- apps/ infra/ scripts/ packages/   # 0 lines
```

No values, hashes, row contents, lengths of secrets or runtime environment were read. All row counts in this document are schema/source counts at the refs, not production measurements; runtime presence and row counts are **UNVERIFIED** until a coordinator/founder window and the normal evidence path.
