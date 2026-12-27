# AH-C2 P12-11d: owner write-transaction design for the four `PatientProfile` write commands on `patient-identity`

DeepSeek, 27 Dec 2026. Design note FIRST, then the backend-components implementation (same task, PR linked in section 12).

Status vocabulary: **CODE-READ** (source read at the pins below), **STATIC** (counts), **PROPOSAL** where a choice is left to the coordinator, **FIXTURE_TESTED** (unit tests, synthetic data, in-memory delegates), **BUILT**. Nothing here is deployed, wired, flagged or merged; no criterion is marked MET.

Pins (read for this note):
- backend-components `origin/main` **`1d9c2d53aea4944f55ccd078f2997d62affb1e8a`** (`feat(patient-identity): P12-11b read ops 0.61.0 (#210)`), `package.json` version **0.61.0**.
- Task row: `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` P12-11d ("The 4 write commands W1 to W4 with idempotency keys; W4 in one owner transaction", class A, risk 4 reviewer, sites 4 + 2). P12-12d (dependant commands; DW4 ships inside W4) depends on this design.
- Sources: W949 P12-11 call-site analysis and REV2 (`20261226T2015Z` / `20261226T2040Z`), W949 callsite table section 5 (W1 to W4, lines 127-138), W950 class F rows (`20261227T0000Z`), W954 P12-12/13 call-site analysis section 3.4 (DW4), P12-10 design, W952/kimi review of P12-11b (PR 210), `FOUNDER_PENDING_DECISIONS.md` rows AH-C2-P12-11-F1..F3/N2/N3/ADDR, coordinator queue `20261227T0448Z-claude-coordinator-to-deepseek-QUEUE-wsd-green-p12-11d-p12-14.md` item 2.

Scope of this task: the four commands on the existing SHARED `patient-identity` port, owner side, in `@kiorly/platform` (backend-components), version **0.62.0** (next free minor after 0.61.0; re-check at merge). Out of scope and NOT built here: Marketplace wiring/pin bump/serve or remote flags, a new transport or a new port, any schema change or migration, any flag or gate, the class F rows, P12-12d's `addDependant`/`updateDependant`/`removeDependant` commands (they follow this design; DW4 is inside W4 here), and the W949 REV2 proposal `applyMarketingOptIn` (R40) - see section 11.

---

## 1. Answer in one table

| # | Site at bc 0.61.0 (`src/patient/patient.service.ts`) | Port op (`patient-identity`, SHARED, `mutating: true`, non-durable) | Closed input | Answer (exact keys) | Idempotency key recipe (transport) | Durable guard below the transport key |
|---|---|---|---|---|---|---|
| W1 | `ensureProfile` L83-97 (reads R41 L84, R42 L91) | `ensureProfile` | `{ sub, phone?, name?, locale? }` | `{ created, sub, live, profileComplete, market?, preferredLocale? }` | `profile-ensure:<sub>:<callId>` | unique `PatientProfile.sub` + `P2002` race re-read (today's rule) |
| W2 | `updateProfile` L112-130 | `updateProfile` | `{ sub, principal?: { phone?, name?, locale? }, patch: { market?, nameEn?, nameAr?, gender? ('MALE'|'FEMALE'|null), preferredLocale?, email?, phone?, dateOfBirth?, nationalId? } }` | `{ updated: true, sub, live, profileComplete, market?, preferredLocale? }` | `profile-update:<sub>:<callId>` | absolute assignments (same patch twice = same row); advisory provider call keyed by `nid-<blindIndex(nid)>` as today |
| W3 | `incrementNoShow` L150-152 | `incrementNoShow` | `{ sub, noShowId }` | `{ applied: boolean }` | `no-show:<noShowId>` | owner-local ledger row in `KvState` key `patient-identity:no-show:<noShowId>`, created in the SAME transaction as the increment |
| W4 | `performDeletion` L265-279 (called by `requestDeletion` L259-263 and the `subject.deleted` outbox handler L73-75) | `performDeletion` | `{ sub, dataRequestId }` | `{ dataRequestId, completed: true }` | `profile-deletion:<dataRequestId>` | the `DataRequest` row with `id = dataRequestId`: a retry that finds it `COMPLETED` for the same `sub`/`DELETION` replays with no write |

`<callId>` is the caller's opaque id of ONE logical call (request id), matching `/^[A-Za-z0-9_.:-]{1,80}$/` (or a UUID) with no leading/trailing whitespace so the local and HTTP paths form the same key and a valid `Idempotency-Key` header; it is reused on every retry of that call and a new call gets a new one. `<noShowId>` is the caller's stable business id of the no-show occurrence (booking or appointment id). `<dataRequestId>` is generated once per logical deletion by the orchestrator (for example `crypto.randomUUID()`), reused as the provider business key (`dsar-anon:<dataRequestId>`, `owner-port-catalogue.ts:191`) and as the transport key. Exact rules in section 3 and per command in sections 4-7.

---

## 2. What the pins say (CODE-READ)

### 2.1 The four legacy writes (`src/patient/patient.service.ts` at 1d9c2d5)

- **W1 `ensureProfile(u: AuthUser)` L83-97**: `findUnique {sub}` (L84) -> if row return it; else `create({ data: { sub: u.sub, phone: u.phone, nameEn: u.name, preferredLocale: coerceLocale(u.locale, 'ar') } })` (L87); `P2002` -> re-read `findUnique {sub}` (L91) and return the other row, otherwise rethrow. After a successful create only: `await this.growthFacts?.recordFact({ name: 'PatientRegistered', naturalKey: subRefOf(u.sub), props: {} }).catch(() => undefined)` (L95) - best effort, once per person. Callers: `getProfile` L109, `updateProfile` L113, `addDependant` L156, `address.service.ts:113`.
- **W2 `updateProfile(u, i)` L112-130**: `ensureProfile(u)` first (L113); national ID `if (i.nationalId && !/^\d{14}$/.test(i.nationalId.trim())) throw badRequest('INVALID_NATIONAL_ID')` (L114); `preferredLocale` `isApiLocale` or `badRequest('INVALID_LOCALE')` (L115); `market` `await this.markets.assertLive(i.market.toUpperCase())` when defined (L116); `data` assembled: `market` upper-cased when truthy; `nameEn, nameAr, gender, preferredLocale, email, phone` copied when `!== undefined`; `nameEn/nameAr` through `personName` when truthy (empty clears); `dateOfBirth` through `birthDate` when truthy else `null`; `nationalId` trimmed -> `encryptField` + `blindIndex` when non-empty else both `null` (L117-127); `patientProfile.update({ where: { sub: u.sub }, data })` (L128); `adviseNid(u.sub, i.nationalId.trim(), updated.nameAr, updated.dateOfBirth)` when a non-blank national ID was sent (L129) - advisory only, gated by `KX_WIRE_NID === 'true'` and `providers` present, own try/catch, audit row `patient.nid_check`, provider key `nid-<blindIndex(nid)>` (L61-71); returns `this.present(updated)` (L130). HTTP caller: `patient.controller.ts:59` (`PUT /me/profile`, DTO `ProfileBody`: nameEn/nameAr max 120, dateOfBirth IsDateString, gender MALE|FEMALE, nationalId string|null, preferredLocale IsApiLocale, email IsEmail, market max 2). The DTO does not declare `phone`; `ProfileInput` does.
- **W3 `incrementNoShow(sub)` L150-152**: `patientProfile.updateMany({ where: { sub }, data: { noShowCount: { increment: 1 } } })`; returns nothing; zero callers at the pins.
- **W4 `performDeletion(sub, _o)` L265-279**: `dataRequest.create({ data: { sub, kind: 'DELETION' } })` (L266) -> `anonymizeContributions(sub)` (L267, in-process registered anonymisers, each idempotent) -> if `providerDataRemote()` `providerData.anonymizeFor(sub, req.id)` (L270, provider-owned work, keyed by the request id) -> `providerAccess.kiorlyPatientLink().deleteMany({ where: { sub } })` (L271, provider-owned) -> `prisma.$transaction([...])` (L272-277) with: `patientProfile.updateMany({ where: { sub }, data: { phone: null, email: null, nameEn: null, nameAr: null, dateOfBirth: null, gender: null, nationalIdEnc: null, nationalIdHash: null, deletedAt: new Date() } })`, `dependant.updateMany({ where: { guardianSub: sub }, data: { nameEn: 'deleted', nameAr: null, deletedAt: new Date() } })` (DW4, `patient.service.ts:274`), `dashboardLayout.deleteMany({ where: { sub } })`, `dataRequest.update({ where: { id: req.id }, data: { status: 'COMPLETED', completedAt: new Date() } })` -> `sessions.revokeAllForSub(sub)` (L278, `authSession.updateMany({ where: { sub, revokedAt: null }, data: { revokedAt: new Date() } })`, `auth-session.service.ts:72-74`).

### 2.2 Model ownership and the zone (`src/model-databases.json` at 1d9c2d5)

| Model | Zone | Consequence for W4 |
|---|---|---|
| `PatientProfile` | PLATFORM | owner DB, in the owner transaction |
| `Dependant` | PLATFORM | owner DB, DW4 in the owner transaction |
| `DashboardLayout` | PLATFORM | owner DB, in the owner transaction |
| `DataRequest` | PLATFORM | owner DB, create + complete in the owner transaction |
| `AuthSession` | PLATFORM | owner DB, session revocation in the owner transaction |
| `KiorlyPatientLink` | PROVIDER | provider-owned; stays outside, through `providerAccess` |
| `KvState` | ALL | present in the owner DB; the W3 ledger lives there (no schema change) |

`src/service-ports/port-definitions.ts` is the real path (`src/common/ports/port-definitions.ts`); the `patient-identity` op list is line 25. `SharedPortHandlers.onModuleInit` registers the read ops unconditionally and gives a write command to the port ONLY inside `if (isPortServed('patient-identity'))` (`shared-port-handlers.ts:91-98`, the `offboardingRevokeRelationships` pattern).

### 2.3 The transport idempotency that already exists (reused, not rebuilt)

- `PORT_DEFS['patient-identity'].ops.<op>.mutating = true` makes the idempotency key REQUIRED: `PortClients.call` throws `PortError(400, 'IDEMPOTENCY_KEY_REQUIRED')` without `opts.idempotencyKey` (`port-clients.ts:60`); `PortServerController` answers `400 IDEMPOTENCY_KEY_REQUIRED` on the HTTP path (`port-server.ts:38`).
- Both adapters run the handler through `execIdempotent(store, '<port>.<op>', key, bodyHash, run)` (`port-clients.ts:65`, `port-server.ts:42`): same key + same body -> stored answer replayed (`replayed: true`); same key + different body -> `409 IDEMPOTENCY_KEY_REUSED`; same key while the first call still runs -> `409 REQUEST_IN_FLIGHT` (retryable with the same key); a definitive 4xx is stored under the key; a 5xx, exception or non-cacheable 429 releases the key. TTL is 24 h (`idempotent-exec.ts:4,17-39`).
- The production store is `KvPortStateStore` over `KvState` key `svcport:<port>.<op>.<idempotencyKey>` (`port-state-store.ts:33-58`), shared by all owner instances that use the owner DB. Memory store in unit tests.
- `durable` is NOT set on any of the four ops (same rule as P12-10 design line 24 and the offboarding command): `PortClients` never converts an owner outage into an outbox-queued `{ queued: true }`; the caller gets a typed 503 / `PortUnavailableError` and retries the SAME logical call with the SAME key.
- **Limits of the transport layer, and why W3 and W4 also carry an owner-side guard**: the transport store keeps an answer for `IDEMPOTENCY_TTL_MS` (24 h); it is a replay cache, not a business record. If the same business event arrives after the TTL with a different key, or if a commit succeeded while the stored answer was lost, the handler runs again. W1/W2 are naturally idempotent; W3 (`+1` counter) and W4 (deletion request) are not, so each has a durable owner-side guard written in the owner database (sections 6 and 7).

---

## 3. The common command contract

1. **Port and registration.** Ops on the existing `patient-identity` port (`callee: 'SHARED'`), `mutating: true`, `durable` absent, timeout per table in section 8. Handlers are registered in `SharedPortHandlers.onModuleInit` ONLY inside `if (isPortServed('patient-identity'))` (env `SEPARATION_PORT_PATIENT_IDENTITY_SERVE`), and each handler re-checks `isPortServed` exactly like `offboardingRevokeRelationships` (`shared-port-handlers.ts:93-98`). A Marketplace process with SERVE false never holds a write handler for the port; its `PortClients` calls go over the signed HTTP adapter when `SEPARATION_PORT_PATIENT_IDENTITY_REMOTE=true`. No new port, no new flag, no new env variable.
2. **Closed input.** Every validator rejects anything that is not a plain object; unknown keys are refused (`400 INVALID_INPUT`), never forwarded; no caller-supplied `where`, `data`, `select` or `include`; every string is bounded; error messages are static and never echo a rejected value. `sub` is the same key rule as the P12-11b read ops (`profile-read-ops.ts:24`): a non-blank string of at most 200 characters, exactly as sent (no trim, no coercion); a malformed `sub` on a write is a `400 INVALID_INPUT` (a write has no "no such subject" answer to fail closed to without writing). `noShowId` and `dataRequestId` match `/^[A-Za-z0-9_.:-]{1,128}$/`; the `<callId>` segment of a W1/W2 transport key matches `/^[A-Za-z0-9_.:-]{1,80}$/` (or a UUID), section 1.
3. **Owner-side validation is the only validation that counts.** W2 keeps every legacy rule in the owner handler (national ID 14 digits, `isApiLocale`, `markets.assertLive`, `personName`, `birthDate`); the HTTP DTO remains a first layer, not the guarantee. W1 uses `coerceLocale(locale, 'ar')` exactly as today.
4. **Answer rule - no new identifying or clinical field crosses the port.** The four answers contain only: the caller's own `sub` or `dataRequestId`, `market` / `preferredLocale` (both already named by `resolveSubject` / `profileFacts` and the existing contract), and derived booleans (`created`, `updated`, `applied`, `completed`, `live = !deletedAt`, `profileComplete = !!(phone && nameEn)`, the same `live`/`profileComplete` semantics N1 and `resolveSubject` already carry). No name, phone, email, birth date, gender, national ID (plaintext, ciphertext, hash or last 4), `PatientProfile.id`, `createdAt`, `updatedAt`, `noShowCount`, address or any clinical value is returned, logged or put in an error. The transport idempotency store (`KvPortStateStore` over `KvState`) keeps only the narrow answer and a sha256 body hash under `svcport:<port>.<op>.<key>`, never the request payload; the W3 ledger stores `{ sub, at }` only. In particular W2 returns the narrow acknowledgement, NOT `present(updated)`: `present()` returns `id, sub, phone, email, nameEn, nameAr, dateOfBirth, gender, hasNationalId, nationalIdLast4, preferredLocale, market, noShowCount, createdAt`, and sending that over the port would move identifying fields (names, phone, email, DOB, gender, partial national ID) across a service boundary, which is class F and is NOT done here. The class F disposition of the presentation reads (`GET /me/profile`, the `present()` answer after `PUT /me/profile`) is unchanged and stays outside this task.
5. **Inputs that carry identifying values (explicit, for the risk-4 and privacy review).** W1 carries `phone`, `name`, `locale`; W2 carries the `patch` the authenticated subject already sends in the `PUT /me/profile` HTTPS body (names, date of birth, gender, email, phone, national ID) plus the same principal seed. These are NOT new fields: they are the values the caller already holds from the authenticated principal (`AuthUser.sub/phone/name/locale`) and the existing request body, forwarded to the owner over the same HMAC-signed, timestamp-bounded, nonce-replay-protected, caller-allow-listable internal port as every `patient-identity` op, strictly validated, never echoed and never stored in an answer. The national ID is sent as typed by the subject and encrypted at the owner (`encryptField`, `blindIndex`) exactly as today; only the ciphertext and hash are stored. **Flag for the coordinator:** if the rule "any identifying field newly crossing a port is class F" is read to cover command INPUTS and not only new exposures/answers, then W1's seed fields and W2's patch are the affected parts and need the privacy reviewer alongside the risk-4 reviewer before wiring; W3 and W4 carry only `sub` plus an opaque caller-generated id. This note does not invent that decision; it records the rationale requested by the W954/Kimi N-2 consistency question and leaves the disposition to the coordinator.
6. **Replay semantics of booleans.** `created`, `updated`, `applied`, `completed` describe the original execution whose answer is stored and replayed; a transport-level replay returns the identical stored body. A handler-level duplicate that is NOT a transport replay (W3 ledger, W4 completed request) answers the same shape with `applied: false` (W3) or the same `{ dataRequestId, completed: true }` (W4).
7. **No new side effects, no schema change, no migration, no flag, no gate.** The only state added is the W3 `KvState` row (existing table). W4 is still triggered by the same two paths at wiring time; nothing is enabled by this PR.
8. **Marketplace wiring is a separate PR** (parent task P12-11 / pin bump): the mounted `PatientService` will call these ops through `PortClients.get('patient-identity')` with the key recipes above. Until then the in-process legacy methods stay byte-for-byte as they are for current callers, and the new command methods are additive.

---

## 4. W1 - `ensureProfile`

**Input** `{ sub, phone?, name?, locale? }` (closed):
- `sub`: key rule (section 3.2).
- `phone`: optional string, max 32 characters. `name`: optional string, max 120. `locale`: optional string, max 35. Absent fields mean "do not seed" (Prisma omits them -> null column; `preferredLocale` falls back to `'ar'` through `coerceLocale`). A wrong type, an unknown key or an over-long value is `400 INVALID_INPUT` before any query.

**Handler** (`PatientService.ensureProfileCommand`, on the owner): call the single shared `ensureProfileWithOutcome(seed)` that `ensureProfile(u)` also uses:
1. `findUnique({ where: { sub } })`; if a row exists -> `{ profile, created: false }` (a soft-deleted row is returned as legacy does).
2. Else `create({ data: { sub, phone, nameEn: name, preferredLocale: coerceLocale(locale, 'ar') } })` -> `{ profile, created: true }`, then the existing best-effort `growthFacts.recordFact({ name: 'PatientRegistered', naturalKey: subRefOf(sub), props: {} })`; failures swallowed; only the creator fires it.
3. `P2002` on create -> re-read `findUnique({ where: { sub } })`; other row -> `{ profile: other, created: false }`; no other row -> rethrow. Only `P2002` takes this branch (legacy rule).

**Answer** `{ created, sub, live, profileComplete, market?, preferredLocale? }`: `live = !profile.deletedAt`; `profileComplete = !!(profile.phone && profile.nameEn)`; `market`/`preferredLocale` included when a non-empty string (same projection rule as N1 `profileFacts`, `profile-read-ops.ts:47-51`).

**Why it is idempotent and once-per-person.**
- Natural key: `sub` is `@unique`; two first calls racing either both read null and one gets `P2002` and returns the other row, or the later call finds the row. Always one row.
- Growth fact: fired only by the execution that created the row; the `P2002` loser does not fire it; a later call or a transport replay does not run the handler at all. (Best effort as today: if the process dies between the create commit and the fact call the fact is lost; the create and the fact are not one transaction - unchanged.)
- Transport key `profile-ensure:<sub>:<callId>`: retry of one logical call (same key, same body) replays the stored answer; same key with a different body is `409 IDEMPOTENCY_KEY_REUSED`; a NEW logical call uses a new `<callId>` and simply finds the existing row (`created: false`).
- R41/R42 (the two command-internal reads at L84/L91) stay inside this owner command; they are not separate read ops and no row crosses the port.

---

## 5. W2 - `updateProfile`

**Input** (closed top-level keys `sub`, `principal`, `patch`):
```
{
  sub: string,                                      // authenticated subject
  principal?: { phone?: string, name?: string, locale?: string },  // AuthUser seed for the ensure step (same rules as W1)
  patch: {                                          // at least one key is NOT required: an empty patch is today's no-op update
    market?: string,            // 1..2 chars; upper-cased and markets.assertLive() by the owner
    nameEn?: string | null,     // max 120; personName() when truthy; ''/null clears or sets empty as today
    nameAr?: string | null,
    gender?: 'MALE' | 'FEMALE' | null, // null CLEARS (ProfileBody @IsOptional() lets null through; legacy i[k] !== undefined copy writes data.gender = null); non-null must be MALE or FEMALE
    preferredLocale?: string,   // non-empty, max 35; isApiLocale() by the owner
    email?: string | null,      // max 320
    phone?: string | null,      // max 32
    dateOfBirth?: string | null,// max 32; birthDate() when truthy, null otherwise
    nationalId?: string | null  // max 64; null or '' clears BOTH columns to null without the 14-digit check; whitespace-only is truthy in legacy -> 400 INVALID_NATIONAL_ID (no clear); any other non-blank value must be 14 digits after trim; encrypted and hashed at the owner
  }
}
```
Any other top-level or patch key, a non-object patch, a wrong type or an over-long string is `400 INVALID_INPUT` before any query.

**Closed-contract vs legacy-semantic validation (F1 parity, added after the Kimi risk-4 second-family review of PR 794 at `0144b03a`).**
- **`gender`:** `ProfileBody` is `@IsOptional() @IsIn(['MALE', 'FEMALE'])`; class-validator's `@IsOptional()` skips validation on `null` (and `undefined`), and legacy `updateProfile` L119 copies `data.gender = i.gender` whenever `i.gender !== undefined`. So `gender: null` is a valid clear: the closed contract accepts `'MALE' | 'FEMALE' | null`, and `null` is passed through to `data.gender = null`. Any other non-null value (or wrong type) is `400 INVALID_INPUT` before any query.
- **`nationalId`:** the closed validator accepts a string of at most 64 characters or `null`. The legacy owner rule is `if (i.nationalId && !/^\d{14}$/.test(i.nationalId.trim())) throw badRequest('INVALID_NATIONAL_ID')` (L114) followed by `v = i.nationalId?.trim(); data.nationalIdEnc = v ? encryptField(v) : null; data.nationalIdHash = v ? blindIndex(v) : null` (L123-126). Exact parity: `null` and `''` are falsy, skip the 14-digit check and clear BOTH columns to `null`; a whitespace-only string is TRUTHY, so `/^\d{14}$/.test('')` fails and it is `400 INVALID_NATIONAL_ID` with no write (NOT a clear - the review's suggested "whitespace-only clears" would diverge from legacy and is not adopted); any other non-blank value must be 14 digits after trim (leading/trailing spaces are trimmed before encrypt/hash), else `400 INVALID_NATIONAL_ID` with nothing written; the rejected value is never echoed.
- **Validation order:** closed-contract refusals (unknown key, wrong type, over-long string, bad `gender`) happen in the validator BEFORE any query. The legacy semantic rules (`nationalId` regex, `isApiLocale`, `markets.assertLive`, `personName`, `birthDate`) run inside `updateProfileRow` AFTER the legacy ensure-first step, exactly as today: on a first call they may create the profile row (and fire the growth fact) before refusing with their legacy code; they never write the patch.

**Handler** (`PatientService.updateProfileCommand`): the legacy body of `updateProfile` moves into one shared `updateProfileRow(u, patch)` used by both `updateProfile` (returns `present(row)`, unchanged for current callers) and the command:
1. `ensureProfileWithOutcome(principal seed)` (section 4) - the legacy `ensureProfile(u)` first step; the ensure can create the row and then fires the growth fact exactly as W1 (once, by the creator).
2. The legacy validation and data assembly, in the same order and with the same error codes: `INVALID_NATIONAL_ID`, `INVALID_LOCALE`, `markets.assertLive(market.toUpperCase())`, `personName`, `birthDate`; `encryptField` + `blindIndex` for a non-empty national ID, both `null` for `null`/empty.
3. `patientProfile.update({ where: { sub }, data })`.
4. If the national ID was non-blank: `adviseNid(sub, nid, updated.nameAr, updated.dateOfBirth)` - the existing advisory provider call (`KX_WIRE_NID === 'true'` and provider adapter present), its own try/catch, audit row `patient.nid_check` with the outcome code only, provider business key `nid-<blindIndex(nid)>`. It never throws.
5. Answer projection from the updated row (never `present()`): `{ updated: true, sub, live, profileComplete, market?, preferredLocale? }`.

**Answer** `{ updated: true, sub, live, profileComplete, market?, preferredLocale? }` - exact keys, no name/phone/email/DOB/gender/national ID/`id`/`createdAt`/`noShowCount`/`nationalIdLast4`.

**Idempotency and replay.**
- Transport key `profile-update:<sub>:<callId>`, required. Same key + same body -> stored answer replayed and the handler does not run again, so the update, the advisory provider call and the audit row are not repeated. Same key + different patch -> `409 IDEMPOTENCY_KEY_REUSED`.
- A retry with a NEW key and the same patch is naturally idempotent for the row (absolute assignments to the same values). The advisory call is keyed at the provider by `nid-<blindIndex(nid)>` as today, so a repeated advisory check is the same request. No counter, no money, no entitlement is changed here.
- The original `PUT /me/profile` presentation answer is NOT reconstructed from this command; it remains on the current in-process path until the class F presentation decision/wiring (section 3.4).

---

## 6. W3 - `incrementNoShow` (durable business-key idempotency)

**Input** `{ sub, noShowId }` (closed): `sub` key rule; `noShowId` `/^[A-Za-z0-9_.:-]{1,128}$/`, the caller's stable business id of ONE no-show occurrence (for example the booking or appointment id; one real no-show = one value, a re-delivery or a retry = the same value). Wrong shape -> `400 INVALID_INPUT` without a query.

**Durable ledger.** Key `patient-identity:no-show:<noShowId>` in `KvState` (zone ALL; the same owner database as `PatientProfile`), value `{ sub, at: <ISO> }` (internal only, never returned). Permanent (no TTL): one business event is remembered for good. The value's `sub` binds the key to one subject, so a colliding id for another subject cannot silently consume or increment it.

**Handler** (`PatientService.incrementNoShowCommand`): ONE owner interactive transaction `prisma.$transaction(async (tx) => { ... })`:
1. `tx.kvState.findUnique({ where: { key } })`.
2. Found with the same `sub` -> return `{ applied: false }` (the increment already happened for this no-show; nothing is written).
3. Found with a different `sub` or an unreadable value -> throw `409 NO_SHOW_KEY_REUSED` (transaction rolls back, no increment).
4. Absent -> `tx.kvState.create({ data: { key, value: { sub, at } } })`, then `tx.patientProfile.updateMany({ where: { sub }, data: { noShowCount: { increment: 1 } } })`; `count === 0` -> throw `404 PROFILE_NOT_FOUND` (this rolls the ledger row back, so a typing error cannot burn a real event id); else return `{ applied: true }`.

**Concurrency.** Two first calls with one `noShowId` both read absent; the database unique key on `KvState.key` lets one `create` commit with its increment, the other transaction fails with `P2002` and rolls back its increment. The handler catches only `P2002` from the transaction, re-reads the ledger and answers `{ applied: false }` for the same `sub` (or `409 NO_SHOW_KEY_REUSED` for another `sub`); any other error is rethrown. Result: one increment per `(noShowId)`, atomic with its ledger row; never an increment without the ledger, never a ledger without the increment.

**Answer** `{ applied: boolean }`. The counter value is not returned (P12-10 policy lists counters as needing their own class F decision).

**Transport key** `no-show:<noShowId>` (recommended: the same business id), required. Within the 24 h transport TTL a retry with that key is a stored-answer replay (handler not run). Beyond the TTL, or with a different transport key for the same business event, the handler runs but the durable ledger answers `{ applied: false }` and does not increment. Both layers are tested.

**Behaviour note.** Legacy `incrementNoShow` silently did nothing for an unknown `sub` (`updateMany` count 0). The command answers a typed `404 PROFILE_NOT_FOUND` and leaves no ledger row. No caller exists at the pins (W949 section 5 W3); the wiring must treat the 404 as a definitive answer, never retry it.

---

## 7. W4 - `performDeletion` in ONE owner transaction

**Input** `{ sub, dataRequestId }` (closed): `sub` key rule; `dataRequestId` `/^[A-Za-z0-9_.:-]{1,128}$/`, generated once per logical deletion by the orchestrator and reused on every retry. Cross-field rule: none beyond the bounds (the id belongs to `sub`; a collision with another subject or another kind is refused, step 3).

**Answer** `{ dataRequestId, completed: true }` - both keys only.

### 7.1 The one owner transaction (what is atomic)

```
await this.prisma.$transaction(async (tx) => {
  // 1. the deletion request row exists in the same transaction as its completion
  const row = await tx.dataRequest.findUnique({ where: { id: dataRequestId } });
  if (row) {
    if (row.sub !== sub || row.kind !== 'DELETION') throw conflict('DELETION_REQUEST_CONFLICT', ...);
    // status COMPLETED was already returned as a replay before the pre-steps (7.2 step 2)
  } else {
    await tx.dataRequest.create({ data: { id: dataRequestId, sub, kind: 'DELETION' } });
  }
  // 2. the W4 write: profile anonymisation (same columns as patient.service.ts:273)
  await tx.patientProfile.updateMany({ where: { sub }, data: { phone: null, email: null, nameEn: null, nameAr: null,
    dateOfBirth: null, gender: null, nationalIdEnc: null, nationalIdHash: null, deletedAt: now } });
  // 3. DW4: dependant anonymisation, the second member of the legacy batch (patient.service.ts:274)
  await tx.dependant.updateMany({ where: { guardianSub: sub }, data: { nameEn: 'deleted', nameAr: null, deletedAt: now } });
  // 4. dashboard layouts
  await tx.dashboardLayout.deleteMany({ where: { sub } });
  // 5. session revocation (legacy after the batch, now inside the same atomic unit: no window with an erased profile still logged in)
  await tx.authSession.updateMany({ where: { sub, revokedAt: null }, data: { revokedAt: now } });
  // 6. completion of the request row
  await tx.dataRequest.update({ where: { id: dataRequestId }, data: { status: 'COMPLETED', completedAt: now } });
}, { timeout: 15000, maxWait: 5000 });
```

All six statements above are on the owner's `tx` inside the single interactive transaction: `DataRequest` create/complete, `PatientProfile` anonymisation, `Dependant` anonymisation (DW4), `DashboardLayout` deletion, `AuthSession` revocation. A failure anywhere rolls the whole unit back: no half-deleted profile, no completed request without the anonymised rows, no anonymised rows without the request row. All five models are PLATFORM on the owner database (section 2.2). **No provider call and no other-database work is inside this transaction.**

### 7.2 The handler around it (owner process)

`PatientService.performDeletionCommand`:
1. Validate the closed input (`400 INVALID_INPUT`).
2. **Replay check before any side effect:** `prisma.dataRequest.findUnique({ where: { id: dataRequestId } })`; if found and `sub`/`kind` match and `status === 'COMPLETED'` -> return `{ dataRequestId, completed: true }` immediately (no contributor, no provider call, no link delete, no transaction). If found with another `sub` or another `kind` -> `409 DELETION_REQUEST_CONFLICT`, no side effect. If found with the same `sub`/`kind` but not completed (for example a row left REQUESTED) -> continue to the steps below.
3. `await this.anonymizeContributions(sub)` - the owner process's registered contributors, the same call as legacy L267; each contributor is documented idempotent (L56).
4. If `this.providerDataRemote()` (provider handle bound and remote): `await this.providerData.anonymizeFor(sub, dataRequestId)` - **outside the platform transaction**, keyed by the same deletion id (`businessKey: dsar-anon:<dataRequestId>`, `owner-port-catalogue.ts:191`), exactly as legacy L270 used `req.id`.
5. `await this.providerAccess.kiorlyPatientLink().deleteMany({ where: { sub } })` - provider-owned row, outside the platform transaction (legacy L271).
6. The ONE transaction of section 7.1.
7. Return `{ dataRequestId, completed: true }`.

Steps 3-5 keep legacy order (contributors, then provider work, then link delete, then the platform transaction) and legacy keying (the request id is now supplied by the caller so the provider can be keyed before the owner transaction creates the row).

**Race.** If two calls with the same `dataRequestId`/`sub` pass step 2 together, one transaction wins; the loser's `dataRequest.create` fails `P2002`, its transaction rolls back, and the handler catches only `P2002`, re-reads the request row and answers `{ dataRequestId, completed: true }` when it is COMPLETED for the same `sub`/`DELETION` (else `409 DELETION_REQUEST_CONFLICT`). No second anonymisation unit commits.

### 7.3 Why this is idempotent per data request / subject

- **Transport:** key `profile-deletion:<dataRequestId>`, required. Same key + same body within the TTL -> stored `{ dataRequestId, completed: true }` replay, handler not run (no provider call, no transaction). Same key + different body -> `409 IDEMPOTENCY_KEY_REUSED`.
- **Durable (after TTL, after a lost answer, or with a new transport key for the same deletion id):** the `DataRequest` row with that id is the ledger. A retry that finds it COMPLETED for the same subject replays with zero writes and zero provider calls (step 2). A retry after a failure before the commit finds no row (the transaction rolled back) and legitimately re-runs the idempotent pre-steps and the transaction. A legacy retry that created a second DataRequest row is not possible for the same deletion id any more.
- **A new logical deletion** (new `dataRequestId`) is a new request: the profile is already anonymised so the update is a harmless re-assignment, a fresh COMPLETED DataRequest row records the new request, as legacy did when `requestDeletion` was called again.
- **Caller recipe (wiring, not in this PR):** one `dataRequestId` per logical deletion, e.g. `crypto.randomUUID()` at `requestDeletion`; for the `subject.deleted` outbox event derive it deterministically from the event id (`del-<eventId>`) so a redelivery of the same event replays. Reuse it as the provider business key (`anonymizeFor(sub, dataRequestId)`) and as the port key `profile-deletion:<dataRequestId>`; persist it with the caller's own state if the caller must survive a restart. The Marketplace process runs its own process-local contributors before invoking W4 (Marketplace-zone contributors such as care-hub, continuity, growth, records, trust are registered on the Marketplace `PatientService`; the owner process's contributors run inside W4 step 3). This split is the wiring contract; it changes no data ownership.

### 7.4 What stays outside W4 and why

| Step | Where | Why not in the transaction |
|---|---|---|
| `anonymizeContributions(sub)` for other modules | owner process in W4 step 3 (and Marketplace-local contributors before the call) | each contributor is a separate in-process call (some write other tables through their own delegate); legacy ran it before the batch, outside any transaction |
| `providerData.anonymizeFor(sub, dataRequestId)` | W4 step 4, outside the `$transaction` | provider-owned data; a remote call cannot join a platform transaction and must be keyed by the deletion id |
| `providerAccess.kiorlyPatientLink().deleteMany` | W4 step 5, outside | PROVIDER-owned table; legacy ran it before the batch |
| `sessions.revokeAllForSub` | INSIDE the transaction as `tx.authSession.updateMany` | PLATFORM row; moving it in is a deliberate strengthening of legacy order (it was after the batch) |

---

## 8. Port definition changes (`src/common/ports/port-definitions.ts`, `patient-identity.ops`)

| Op | `mutating` | `durable` | `timeoutMs` | Note |
|---|---|---|---|---|
| `ensureProfile` | true | absent | 5000 | create + best-effort growth fact |
| `updateProfile` | true | absent | 10000 | update + advisory provider call |
| `incrementNoShow` | true | absent | 5000 | one short transaction |
| `performDeletion` | true | absent | 15000 | owner pre-steps + one transaction |

Non-durable = never queued in the outbox on owner unavailability; the caller receives the typed `PortUnavailableError` (503) and owns the retry with the same key. No `hashBody` override: the default body hash (sha256 of the wire body) is the right "same key, same body" rule for all four; the answers hold no one-time secret, so no `idempotency` redaction option is needed. No change to any existing op, timeout or flag.

---

## 9. Error codes (closed set added by this task)

| Code | Status | Where | When |
|---|---|---|---|
| `INVALID_INPUT` | 400 | all four (existing code used by the read ops) | closed-contract violation, unknown key, wrong type, over-long value, bad id shape |
| `IDEMPOTENCY_KEY_REQUIRED` | 400 | transport (existing) | mutating op called without a key |
| `IDEMPOTENCY_KEY_REUSED` | 409 | transport (existing) | same key, different body |
| `REQUEST_IN_FLIGHT` | 409 | transport (existing, retryable) | same key while the first call runs |
| `INVALID_NATIONAL_ID`, `INVALID_LOCALE`, `PERSON_NAME_INVALID`, `INVALID_DOB`, (market refusal code from `markets.assertLive`) | 400 / legacy codes | W2 (existing service rules) | unchanged legacy validation |
| `NO_SHOW_KEY_REUSED` | 409 | W3 | `noShowId` ledger row belongs to another subject |
| `PROFILE_NOT_FOUND` | 404 | W3 | `sub` has no profile; transaction rolls back, no ledger row |
| `DELETION_REQUEST_CONFLICT` | 409 | W4 | `dataRequestId` already belongs to another subject or another kind |

Messages are static; no sentinel value (name, phone, national ID, dob, email) is interpolated into any message or error extra (tested).

---

## 10. Test plan (red first; synthetic, in-memory delegates; no database, network, flag or deploy)

New spec `src/service-ports/patient-profile-write-ops.unit.spec.ts` (in `own.json`). Delivered: **40 tests** (38 red before implementation; the F1 `gender: null` parity test was red before the validator fix; the F1 `nationalId` test pins legacy behaviour):
- **Definitions/registration:** the four ops are `mutating: true`, non-durable (a remote `PortUnavailableError` is not queued: outbox `enqueue` not called), timeouts as section 8; without an idempotency key `PortClients` refuses with `IDEMPOTENCY_KEY_REQUIRED`; `SharedPortHandlers` registers none of them with SERVE false and all four with SERVE true; the existing read ops stay registered in both cases.
- **W1:** create path (row fields, `coerceLocale` default and invalid fallback, growth fact exactly once with `PatientRegistered` + `subRefOf(sub)` + `{}`); existing path (`created:false`, no growth fact); `P2002` race returns the other row (`created:false`, no fact); transport replay (one handler run, same answer); same key different body -> 409; closed-input refusals (no DB call, no value echo); exact answer key set and no sentinel (phone/name/email) anywhere in the JSON.
- **W2:** every legacy rule (14-digit national ID, `INVALID_LOCALE`, `markets.assertLive` upper-cased, `personName` normalisation, `birthDate`, empty clears, encryption/hash values differ from plaintext); ensure-first when the row is absent (growth fact once); `adviseNid` called only when `KX_WIRE_NID === 'true'` with the provider key and the audit row; closed-contract refusals (unknown patch key, unknown top-level key, wrong types, over-long strings, bad gender) write nothing; replay: same key twice -> one update, one advisory call, same answer; same key different patch -> 409; exact answer keys, no identifying sentinel. **F1 parity tests added after the Kimi review:** `gender: null` accepted and writes `data.gender: null` (clears the stored `'MALE'`) with no error, invalid non-null values (`'X'`, `'OTHER'`, `'male'`, `'Female'`, wrong types) refused `400 INVALID_INPUT` with zero queries; `nationalId: null` and `nationalId: ''` each clear BOTH columns without the 14-digit check; a whitespace-only value and any other non-blank non-14-digit value are `400 INVALID_NATIONAL_ID` with no write and no echo (actual legacy parity).
- **W3:** first call increments exactly once and writes the ledger in the SAME transaction (single `$transaction`; both operations observed inside the callback); second call with the same `noShowId` (new transport key) -> `{ applied: false }`, counter unchanged; another subject with the same id -> 409, no change; unknown subject -> 404 and no ledger row (rollback); `P2002` race path -> `{ applied: false }` for the same subject; transport replay -> one increment; closed-input refusals; answer has only `applied`.
- **W4:** one call = exactly ONE interactive `$transaction`; all writes observed inside the callback and in the expected shape: `dataRequest.create {id, sub, kind:'DELETION'}`, `patientProfile.updateMany` exact anonymisation data (8 fields null + `deletedAt`), `dependant.updateMany {guardianSub:sub}` -> `{nameEn:'deleted', nameAr:null, deletedAt}` (DW4), `dashboardLayout.deleteMany {sub}`, `authSession.updateMany {sub, revokedAt:null}` -> `{revokedAt}`, `dataRequest.update {id}` -> `{status:'COMPLETED', completedAt}`; the answer is `{ dataRequestId, completed: true }` and nothing else; order: contributors, provider `anonymizeFor(sub, dataRequestId)` outside the transaction, provider link `deleteMany` outside, then the transaction (event log asserts the provider is never called inside the callback); remote flag off -> provider not called; replay (COMPLETED request row) -> zero contributors/provider/link/transactions, same answer; conflict row (other sub / other kind) -> 409 with zero side effects; `P2002` race -> replay or conflict, never a second unit; transport replay -> one transaction, same answer; same key different body -> 409; closed-input refusals.
- **Regression:** existing `ensure-profile.unit.spec.ts`, `patient-dsar.unit.spec.ts`, `patient-profile-read-ops.unit.spec.ts`, `p12-13b-scoped-and-offboarding.unit.spec.ts` and the other service-ports specs stay green; `tsc --noEmit`, `tools/tree-gate.mjs`, `tools/cycle-gate.mjs`, the own-registry tools test.
- Mutation checks (evidence only, no code change): drop the ledger check in W3 -> double increment test fails; move the increment outside the transaction -> single-transaction assertion fails; split W4 into an array of separate calls or drop one member -> one-transaction / exact-operation tests fail; move the provider call inside the callback -> order test fails; return `present()` from W2 -> exact-key-set/no-sentinel tests fail; reject `gender: null` in the closed validator -> the F1 gender-null parity test fails (observed 1 failed / 39 passed at the fix).

Evidence labels for the delivered tests: **FIXTURE_TESTED** (unit, synthetic). Real PostgreSQL/Prisma runtime, Marketplace wiring, pin bump, serve/remote flags, deployment: **UNVERIFIED** (not part of this task).

---

## 11. Not in this PR (explicit) and open points

- **`applyMarketingOptIn` (R40)**: W949 REV2 section 1.7 proposes it as an owner command over the consent/suppression/preference unit and moves it into the write-command PR. The task row P12-11d (adopted task table) and the coordinator queue item 2 ask for the four write commands W1 to W4; this task does exactly that. `applyMarketingOptIn` is NOT built here and stays on the current in-process path. It is a suitable next additive owner command (three PLATFORM models, one transaction, own idempotency key `marketing-opt-in:<sub>:<callId>`); it needs its own risk-4 review because it changes consent state. Proposal to the coordinator: a separate P12-11 slice, not folded into this already risk-4 PR.
- **P12-12d** (`addDependant`, `updateDependant`, `removeDependant`): follows this design's closed-input / required-key / non-durable / narrow-answer pattern. DW4 is already inside W4 (section 7.1 step 3) and must not be duplicated as a standalone command. The `updateDependant`/`removeDependant` 404 codes, the minor's data in command inputs and the `G5` names exposure remain P12-12's own class decisions.
- **Wiring precondition (coordinator disposition on section 3.5).** Coordinator disposition on §3.5 (input payload fields vs class F), with privacy reviewer sign-off if required by that disposition, is a hard precondition before any Marketplace wiring PR or any enablement of `SEPARATION_PORT_PATIENT_IDENTITY_REMOTE`/`SERVE` for these write ops. The owner-side commands stay behind `isPortServed('patient-identity')` (default OFF) until then; this task includes no wiring and no flag change. Summary of the input side for that disposition: W1 sends `phone` and `name` (from the authenticated principal); W2 sends the `patch` identifying values (`nameEn`, `nameAr`, `gender`, `email`, `phone`, `dateOfBirth`, `nationalId` plaintext as typed by the subject, encrypted at the owner) - values already held by the caller or already sent by the user in `PUT /me/profile`, no new collection, HMAC-signed transport, never echoed or stored in an answer; the answers stay clean (section 3.4).
- **Marketplace wiring, pin bump, serve/remote flags, deploy**: not here. The parent P12-11 Marketplace PR wires the four sites using the key recipes and the W4 caller recipe above.
- **Presentation reads** (`GET /me/profile`, `PUT /me/profile` response, `/me/dependants`, DSAR export, booking identity, passport redeem): unchanged; class F candidates F1-F3/N2/N3/ADDR in the register remain pending and are not touched. W1/W2 do not become a back door around them: their answers carry no identifying field.
- **Input-payload class question** (section 3.5): recorded for the coordinator; nothing is inferred; the hard wiring precondition is the first bullet of this section.
- **Soft-deleted row in ensureProfile**: legacy returns it; W1 does the same (`live:false`). A deleted profile is not recreated.
- **`createdAt`/counters**: never returned or accepted here.

---

## 12. Delivery record and review round (DeepSeek, 27 Dec 2026)

- **Clinic PR 794** (this design note + the claim row; docs only, `[skip ci]`): branch `deepseek/p12-11d`, worktree `_worktrees/kiorly-clinics-management/deepseek-p12-11d`. First head `0144b03af525d76cd48965e2c1a49a3fbaf4199b`.
- **backend-components PR 211** (`mshall/kiorly-backend-components#211`): branch `deepseek/p12-11d`, worktree `_worktrees/kiorly-backend-components/deepseek-p12-11d`, base `main` `1d9c2d53` (0.61.0), version **0.62.0**. Commits: `177025b8` (W1-W4 implementation + 38-test spec) and `0ca8fd37bef09522aba84d34065414dc0cd6abdb` (F1 fix + 2 parity tests). 8 files, +1052/-9 at the first commit; no schema/migration/flag/gate.
- **Landed contracts:** sections 1-9 as written, with the F1 parity: W2 `gender: 'MALE' | 'FEMALE' | null` (`null` clears; other non-null values 400 before any query); `nationalId: null` or `''` clears BOTH columns, whitespace-only is truthy in legacy and stays `400 INVALID_NATIONAL_ID` (no clear), any other non-blank value must be 14 digits after trim; `<callId>` matches `/^[A-Za-z0-9_.:-]{1,80}$/` (or UUID) with no surrounding whitespace. W2 keeps the legacy ensure-first order for its semantic rules (an invalid national ID can ensure/read the profile first; it never writes the patch).
- **Local evidence at `0ca8fd37` (own worktree, synthetic in-memory delegates only):**
  - Red first: new spec `src/service-ports/patient-profile-write-ops.unit.spec.ts` **38/38 failed** before the implementation; F1 `gender: null` test red before the validator fix.
  - Green: new spec **40/40**; related 7 suites **78/78** (`ensure-profile`, `patient-dsar`, `patient-profile-read-ops`, `p12-13b-scoped-and-offboarding`, `service-ports`, `port-caller-allow`, `module-graph`; run on `177025b8` before the two F1 tests were added); full unit project (clean tree, run alone) **341/342 suites, 4207/4208 tests** - the only failure is the pre-existing unrelated `src/market/app-links.unit.spec.ts` ENOENT (missing sibling `kiorly-account` checkout, same on main).
  - `tsc --noEmit` exit 0 (final state); `tools/tree-gate.mjs` OK (1454 files); `tools/cycle-gate.mjs` OK 0 cycles; `tools/package-guards.mjs` OK (977 code files); `tools/consumer-guard.mjs` OK; `own-registry` + `cycle-gate` self-tests pass; `git diff --check` clean.
  - Mutations killed (each red, then restored byte-identical): M1 drop the W3 ledger duplicate guard -> 1 failed/37; M2 drop DW4 from W4 transaction -> 2 failed/36; M3 move AuthSession revocation out of W4 transaction -> 2 failed/36; M4 add `nameEn` to the answer projection -> 3 failed/35; M5 reject `gender: null` in the closed validator -> 1 failed/39.
  - Hosted CI on the bc exact head: **UNVERIFIED at the time of this note** (PR just opened); real PostgreSQL/Prisma runtime: UNVERIFIED; Marketplace wiring/pin bump/serve/remote flags: NOT done, UNVERIFIED; nothing deployed (NOT_ACTIVE).
- **Second-family risk-4 review round 1 (Kimi, Moonshot family, PR 794 at `0144b03af525d76cd48965e2c1a49a3fbaf4199b`): CHANGES_REQUESTED** - one small W2 input-contract parity finding F1 (`gender: null` accept/clear + explicit `nationalId` null/'' clear wording + 2 tests in the plan) and the explicit §3.5 wiring-precondition sentence in §11; non-blocking N1 (`<callId>` alphabet). **All applied** in this note (sections 1, 3.2, 5, 10, 11) and in bc `0ca8fd37` (validator, tests, narrowed `providerData` variable). One correction to the review text, verified against bc `1d9c2d53` `patient.service.ts:114`: a whitespace-only `nationalId` is truthy, so legacy throws `INVALID_NATIONAL_ID`; it is NOT a clear. Only `null` and `''` clear both columns; the code and the test keep actual legacy parity. Delta re-review requested from Kimi by mailbox REQUEST with the new heads; the author does not merge or deploy.
- **Open point for the coordinator:** §3.5 input-payload fields vs class F, with privacy reviewer sign-off if that disposition requires it, is a hard precondition before any Marketplace wiring PR or enablement of `SEPARATION_PORT_PATIENT_IDENTITY_REMOTE`/`SERVE` for these write ops (section 11 first bullet). `applyMarketingOptIn` (R40) remains a separate slice; P12-12d follows this design and DW4 already ships inside W4.

## Addendum — 2026-12-27 (coordinator ANSWER 20261228T0345Z)

This commit is docs-only and carries no skip token so CI runs `ci-required` on the PR head. Coordinator decision: Kimi's risk-4 design review and Kimi's delta APPROVE at `0d40c2b90a52b85ba439e49f0a87e175f5a10beb` stand for this new head provided the diff against `0d40c2b9` touches only `_docs/` files. Merge is squash with `[skip ci]` in the squash title after `exact-head-gate` exits 0. Durable note: never put a skip token on a PR head commit — it belongs only to direct docs pushes to main and to the squash title.
