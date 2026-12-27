# W949 ANSWER: P12-11 `PatientProfile` call-site analysis against the P12-10 allow-list (field-level, narrow ops, class F candidates, PR order)

Docs only. No code changed, nothing run against a service, no flag touched, no PHI, no secret. Labels: **STATIC** (source read, `git grep`), **CODE-READ** (the caller code was read for the fields it consumes), **PROPOSAL** (op names, PR order, class suggestions; nothing adopted), **UNVERIFIED** (runtime, `hasField` semantics, owner behaviour). No criterion is marked MET. Four statuses: implemented NO, tested NO, merged n/a (this note only), deployed NO.

Pins (all counts and lines at these refs):
- Marketplace `origin/main` `56f072b7` (root `apps/api/src`; `libs.lock.json` pins the platform library to `e1b680de`, 0.34.0).
- Platform library `mshall/kiorly-backend-components` at `e1b680de` (root `src`), which is the code the Marketplace process mounts for the 5 SHARED modules. The same 17 reads and 4 writes also exist at bc `origin/main` `b903a8c0` (21 delegate calls; STATIC).
- P12-10 allow-list: bc PR 198 head `3bf569c2` (OPEN at read time), file `src/service-ports/platform-zone-read-policy.ts` (CODE-READ). Context read: W914 re-attestation `20261226T2012Z-...-reattest-p12-10-pr198-3bf569c2.md` (C1 to C3 binding, serve flag OFF) and the earlier W914 note F3 (fixture `locale` vs `preferredLocale`).
- Prior inventory used as cross-check, not copied: `_docs/separation/AH_C2_P12_11_PATIENTPROFILE_CALLSITES_2026-12-27.md` (DeepSeek, written before the allow-list existed; its R1 to R45 numbering is reused below).

## 1. What the P12-10 allow-list actually returns and accepts (CODE-READ, PR 198 `3bf569c2`)

| Aspect | Allow-list for `PatientProfile` |
|---|---|
| ops | `findUnique`, `findFirst`, `findMany`, `count` |
| `select` (and default) | `sub`, `market`, `preferredLocale` only |
| `where` | key `sub` only, required; `equals` or `in` (1 to **100** items); any other key (`phone`, `id`, `market`, `deletedAt`, `createdAt`) is `OP_NOT_ALLOWED` |
| paging | `take` 1 to **100** (default 100); `orderBy`, `cursor`, `skip`, `include`, `distinct` all refused |
| consequence | `deletedAt`, `createdAt`, `id`, names, phone, email, DOB, gender and national id are not returnable; a `where` on a non-returned column is refused (existence oracle rule) |

Reading consequence for P12-11: the allow-list is a **sub-keyed lookup of `{sub, market, preferredLocale}`** and nothing else. It does not cover phone lookup, id lookup, market/time scans, liveness (`deletedAt`), `createdAt`, names or contact fields.

## 2. Answer in numbers (STATIC + CODE-READ)

| Question | Number |
|---|---:|
| Delegate read sites on `PatientProfile` in the 15 modules | **45** (Marketplace root 28 in 20 files and 10 module dirs; platform library 17 in 8 files and 5 modules) |
| Delegate write sites (all in `patient/patient.service.ts`) | **4** (commands, not read ops; section 6) |
| Reads **fully covered as written** by the allow-list (fields and `where`/limits) | **12** (11 Marketplace + 1 platform): R2, R4, R5, R6, R7, R8, R9, R10, R11, R25, R27, R38 |
| Reads **partial** (some fields or limits fit, a key or a limit does not) | **2**: R14 (`where.market`, chunk 3000 vs `in` cap 100), R17 (`createdAt` and `deletedAt` not allowed) |
| Reads **not covered** (not the allow-list shape) | **31** (15 Marketplace + 16 platform) |
| of the 31: need a **narrow owner op** | 24 sites onto 7 ops (section 5) |
| of the 31: **truly need the full row or a decrypted value** (class F) | **3**: R37, R43, R45 (owner ops F1 to F3; section 7) |
| of the 31: command-internal or removed | **2** inside `ensureProfile` W1 (R41, R42); **1** `liftOwnOptOut` command (R40); **1** helper that disappears (R44 `profileBySub`) |
| Indirect full-row readers through `PatientService.profileBySub` (not delegate syntax, **not in the 45/28 counts**) | **mp 5 calls in 4 files** (`journey-runner:81`, `send-gate:44` and `:98`, `patient-notice:97`, `records:101`); **bc 8 calls in 3 files** (`engagement` 5 incl. `:85`, `address:157`, plus the owner handler `shared-port-handlers:31`) |
| Raw SQL | 2 files (`mp growth/fraud/calibration.job.ts:70-74` request-time join; `bc common/demo-data.ts` CLI tooling) |
| Marketplace-process sites to convert in total | 28 reads + 5 indirect + 1 raw SQL = **34** in mp root; the 17 bc reads run inside the Marketplace process through the mounted SHARED modules |

Match with the prior inventory: 45 reads, 4 writes, 28 files, 15 modules reproduced exactly (mp 28 reads re-grepped at `56f072b7`, bc 17 at `e1b680de`). Difference: the prior note's 11 "A" excluded R27 (full-row `findUnique` that consumes only `profile.sub`; after narrowing `select` it is covered), and it did not count the indirect `profileBySub` readers, which are Marketplace-mounted code reading the **full row** through the service rather than the delegate (T2 delegate scan and T-A8 do not see them; STATIC).

Important parity note for the 12 covered sites: today none of them filters on `deletedAt`, and the allow-list does not either, so a soft-deleted (anonymised) profile still answers `exists` and `market` exactly as before.

## 3. Per-module tables (every site; "fields used" is what the code consumes, not the type)

Coverage column: **YES** = exact fit, **PARTIAL**, **NO**. Op names are PROPOSAL (section 5); `ZR` = the existing generic `zoneRead` (`ZoneReads.of('PatientProfile')`) under the P12-10 allow-list. Lines `mp:` = Marketplace `apps/api/src`, `bc:` = library `src` at `e1b680de`.

### 3.1 Marketplace modules (28 reads)

| Module | Site | Where / limit | Fields actually used | Allow-list | Proposed narrow op or subset |
|---|---|---|---|---|---|
| channels | R1 `mp:channels/whatsapp-booking.service.ts:62` | `findFirst` `{phone, deletedAt:null}` (full row) | `preferredLocale`, `sub` | NO (`where.phone`, `deletedAt`) | `resolveSubByPhone` (N3) returning `{sub, preferredLocale}`; class F candidate |
| common | R2 `mp:common/patient-market-signal.ts:15` | `findUnique` sub | `market` (inside a `try/catch`, 503 swallowed) | YES | `ZR` `select {market}` |
| continuity | R3 `mp:continuity/continuity.service.ts:176` | `findFirst` `{phone, deletedAt:null}` | `sub` (caller hides account existence) | NO | `resolveSubByPhone` (N3) returning `{sub}`; class F candidate |
| continuity | R4 `mp:continuity/recall.service.ts:78` | `findUnique` sub | existence only | YES | `ZR` `select {sub}` |
| diagnostics | R5 `mp:diagnostics/diagnostics.service.ts:25` | `findUnique` sub | `market` (default EG) | YES | `ZR` |
| diagnostics | R6 `mp:diagnostics/lab-identity.service.ts:74` | `findUnique` sub | `sub` | YES | `ZR` |
| diagnostics | R7 `mp:diagnostics/lab-orders.service.ts:53` | `findUnique` sub | `market` | YES | `ZR` |
| diagnostics | R8 `mp:diagnostics/lab-orders.service.ts:118` | `findUnique` sub | existence | YES | `ZR` |
| diagnostics | R9 `mp:diagnostics/wallet.service.ts:42` | `findUnique` sub | `market` | YES | `ZR` |
| diagnostics | R10 `mp:diagnostics/wallet.service.ts:48` | `findUnique` sub | `sub` | YES | `ZR` |
| diagnostics | R11 `mp:diagnostics/wallet.service.ts:166` | `findUnique` sub | existence | YES | `ZR` |
| feedback | R12 `mp:feedback/feedback.controller.ts:52` | `findUnique` sub | `nameEn`, `nameAr` (one chosen by locale) | NO (names) | `displayNames` (N2) returning one resolved name; class F candidate |
| growth | R13 `mp:growth/automation/automation-triggers.service.ts:37` | `findMany` `{deletedAt:null, market, createdAt>=}` take 500 | `sub`, `createdAt` | NO (where keys, `createdAt`) | `scanProfiles` (N6) |
| growth | R14 `mp:growth/cohorts/cohort-data.service.ts:83` | `findMany` `{market, sub in chunk}`; chunk **3000** | `sub`, `preferredLocale` | PARTIAL (`market` in `where`; `in` cap 100) | `ZR` with `select {sub, market, preferredLocale}`, filter market in the caller, chunk 100 (30x more calls: ESTIMATE) |
| growth | R15 `mp:growth/cohorts/cohort-data.service.ts:105` | `findMany` `{market, createdAt range}` orderBy id, cursor, take **5000** | `sub`, `createdAt` | NO (everything but `sub`) | `scanProfiles` (N6) with keyset paging |
| growth | R16 `mp:growth/lifecycle/journey-runner.service.ts:118` | `findUnique` sub | `deletedAt` (used as `accountDeleted`) | NO (`deletedAt`) | `profileFacts` (N1) `live` boolean |
| growth | R17 `mp:growth/lifecycle/lifecycle-state.service.ts:20` | `findUnique` sub | `createdAt`, `market`, `preferredLocale`, `deletedAt` | PARTIAL (2 of 4 fields) | `profileFacts` (N1) |
| growth | R18 `mp:growth/lifecycle/lifecycle-state.service.ts:57` | `findMany` `{deletedAt:null, sub gt}` orderBy sub, take 200 | `sub` | NO (`where.sub.gt`, `deletedAt`, `orderBy`) | `scanProfiles` (N6) |
| growth | R19 `mp:growth/lifecycle/lifecycle-triggers.service.ts:24` | `findMany` `{deletedAt:null, createdAt>=}` take 500 | `sub`, `createdAt` | NO | `scanProfiles` (N6) |
| growth | R20 `mp:growth/referral/referral-qualification.service.ts:86` | `findUnique` sub | `createdAt` (referrer age in days) | NO | `profileFacts` (N1) |
| growth | R21 `mp:growth/referral/referral-qualification.service.ts:87` | `findUnique` sub | `!!phone` only (boolean `phoneVerified`) | NO (`phone`) | `profileFacts` (N1) `has.phone`; the phone value itself is **not needed** |
| growth | raw `mp:growth/fraud/calibration.job.ts:70-74` | `$queryRaw` join `ReferralRelationship` x `PatientProfile` | `coalesce(preferredLocale,'unknown')` grouped | n/a (not a delegate) | app-side: read `refereeSub` list from the Marketplace table, then `ZR findMany` `{sub in <=100}` `select {sub, preferredLocale}`; no new op (PROPOSAL) |
| medical-travel | R22 `mp:medical-travel/coordination.service.ts:73` | `findMany` sub in list, no take | `sub`, `nameEn` | NO | `displayNames` (N2); class F candidate |
| medical-travel | R23 `mp:medical-travel/inquiry.service.ts:112` | `findUnique` sub (full row) | `nameEn` only (traveller name) | NO | `displayNames` (N2) |
| medical-travel | R24 `mp:medical-travel/inquiry.service.ts:142` | `findMany` sub in list (take 200 on parent rows) | `sub`, `nameEn` | NO | `displayNames` (N2), chunk 100 |
| passport-v3-g3 | R25 `mp:passport-v3-g3/app-control.service.ts:108` | `findUnique` sub | `market` | YES | `ZR` |
| passport-v3-g3 | R26 `mp:passport-v3-g3/app-control.service.ts:154` | `findUnique` sub | `!!profile`, `!deletedAt`, `!!phone` (the selected names are unused) | NO | `profileFacts` (N1): `exists`, `live`, `has.phone`; no value crosses |
| records | R27 `mp:records/records.service.ts:500` | `findUnique` sub (full row) | `profile.sub` only | YES once `select {sub}` is added | `ZR` `select {sub}` |
| surgical-care | R28 `mp:surgical-care/surgical-care.service.ts:263` | `findUnique` sub (full row) | names, DOB, gender, phone, passed to a **presence** check (`missingSurgicalIntakeFields`) | NO | `profileFacts` (N1) `has.{nameEn,nameAr,dateOfBirth,gender,phone}` booleans; whether `hasField` checks only presence or also validity is UNVERIFIED (it lives in `@kiorly/patient-identity`, not read) |
| indirect | `mp:growth/lifecycle/journey-runner.service.ts:81` | `profileBySub(sub)` full row | `deletedAt`, `market` | NO (`deletedAt`) | `profileFacts` (N1) |
| indirect | `mp:growth/lifecycle/send-gate.service.ts:44` | `profileBySub(sub)` full row | `market`, `email`/`phone` (address for suppression check), `!!email`/`!!phone` (hasAddress) | NO | `contactChannelState` (N7): booleans `hasAddress`, `suppressed` per channel; no address crosses |
| indirect | `mp:growth/lifecycle/send-gate.service.ts:98` | `profileBySub(r.sub)` | `market` | YES | `ZR` `select {market}` |
| indirect | `mp:patient-trust/patient-notice.service.ts:97` | `profileBySub(sub)` | `!!email` | NO | `contactChannelState` (N7) or `profileFacts.has.email` |
| indirect | `mp:records/records.service.ts:101` | `profileBySub(sub)` | `market` | YES | `ZR` `select {market}` (same shape as R5) |

### 3.2 Platform-library modules mounted in the Marketplace process (17 reads, 4 writes)

| Module | Site | Where / limit | Fields actually used | Allow-list | Proposed narrow op or subset |
|---|---|---|---|---|---|
| enterprise-ops (S5-CAND) | R29 `bc:enterprise-ops/enterprise-appliers.service.ts:44` | `findUnique` `{id}` | `sub` (`deletedAt` selected, unused) | NO (`where.id`) | `resolveSubByAccountId` (N4) |
| enterprise-ops | R30 `bc:enterprise-ops/patient-account-lookup.ts:34` | `findUnique` `{id}` | `sub` | NO | N4 |
| enterprise-ops | R31 `bc:enterprise-ops/patient-account-lookup.ts:44` | `findUnique` sub (full row) | `id`, `market`, `nameEn`, `nameAr`, `phone`, `email`, `deletedAt`, all passed into `buildMaskedPatientAccountCard` | NO | `maskedAccountCard` (N5): masking runs at the owner, only masked strings cross |
| family-hub (S5-CAND) | R32 `bc:family-hub/family-hub.service.ts:56` | `findMany` sub in owners | `sub`, `nameEn` | NO | `displayNames` (N2); class F candidate |
| family-hub | R33 `bc:family-hub/family-hub.service.ts:169` | `findFirst` `{phone, deletedAt:null}` | `sub` (answer identical whether or not the number exists) | NO | `resolveSubByPhone` (N3); class F candidate |
| ops | R34 `bc:ops/control-center-patient-admin.service.ts:88` | `findUnique` `{id}` | `sub` | NO | N4 |
| ops | R35 `bc:ops/control-center-patient-admin.service.ts:94` | `findUnique` sub (full row) | same 7 fields as R31 into the masked card builder (duplicate logic of R31) | NO | N5 (one op serves R31 and R35) |
| ops | R36 `bc:ops/executive-dashboard.service.ts:172` | `count` `{deletedAt:null, market}` (inside `try/catch`, 503 becomes `metricUnavailable`) | count only | NO (`where.market`, `deletedAt`) | `scanProfiles` (N6) `count` mode |
| passport | R37 `bc:passport/passport-redeem.service.ts:37` | `findUnique` sub (full row) | `nameEn`, `nameAr`, `dateOfBirth`, `gender`, `phone`, `market`, `deletedAt`, **decrypted national id** | NO | full row needed: F1 (section 7) |
| patient | R38 `bc:patient/consent/preference-centre.service.ts:52` | `findUnique` sub, `.catch(() => null)` | `market` | YES | `ZR`; wrap `of()` in try/catch: `ZoneReads.of()` throws synchronously, so the promise `.catch` does not catch a 503 (STATIC, prior note) |
| patient | R39 `bc:patient/consent/preference-centre.service.ts:56` | `findUnique` sub | `phone`, `email` (only to ask `suppression.isSuppressed([addr])`) | NO | N7: booleans only |
| patient | R40 `bc:patient/consent/preference-centre.service.ts:96` | `findUnique` sub | `phone`, `email`, `market` (to lift the person's own opt-out) | NO | the lift becomes an owner command `liftOwnOptOut(sub, channel)`; the address never crosses |
| patient | R41 `bc:patient/patient.service.ts:82` | `findUnique` sub (full row) | whole row, returned by `ensureProfile` | NO | inside command W1 (`ensureProfile`), not a remote read |
| patient | R42 `bc:patient/patient.service.ts:89` | `findUnique` sub (P2002 race re-read) | whole row | NO | inside W1 |
| patient | R43 `bc:patient/patient.service.ts:133` | `findUnique` sub (full row) | `phone`, `email`, name parts, `gender`, `deletedAt`, `preferredLocale`, **decrypted national id** (`bookingIdentity`) | NO | full row needed: F2 |
| patient | R44 `bc:patient/patient.service.ts:146` | `findUnique` sub (`profileBySub`) | full row returned to 14 callers (section 3.3) | NO | replaced by N1, N7, `ZR` for the callers; the helper stays owner-internal behind `resolveSubject` |
| patient | R45 `bc:patient/patient.service.ts:224` | `findUnique` sub (`buildExport`) | whole row incl. decrypted national id for the DSAR export | NO | full row needed: F3 |

### 3.3 Indirect `profileBySub` callers in the platform library (not in the 45 count)

| Site | Fields used | Allow-list | Proposed |
|---|---|---|---|
| `bc:engagement/engagement.service.ts:67`, `:76` | `email`/`phone` as suppression address, `market` | NO | N7 (booleans) |
| `bc:engagement/engagement.service.ts:85` (`marketOfSub`) | `market` | YES | `ZR` |
| `bc:engagement/engagement.service.ts:129` | `preferredLocale` | YES | `ZR` |
| `bc:engagement/engagement.service.ts:165`, `:168` | profile for channel check, `market`, language | PARTIAL | `ZR` for `market` and `preferredLocale`; address part via N7 |
| `bc:address/address.service.ts:157` | `phone` compared with the verified phone (`PHONE_MISMATCH`) | NO | owner command `confirmAddressPhone(sub, verifiedPhone)` returning match/mismatch, or N7-style `phoneMatches(sub, e164)`; the phone value never returns. Class F candidate for the comparison oracle |
| `bc:service-ports/shared-port-handlers.ts:31` (`resolveSubject`) | `sub`, `locale`, `profileComplete = !!(phone && nameEn)`, `market` | owner side | stays owner-internal; this is the owner reader and must not call `ZR` (recursion risk, prior note) |

## 4. Coverage summary by module (45 reads)

| Module | Zone | Reads | YES | PARTIAL | NO | NO sites |
|---|---|---:|---:|---:|---:|---|
| channels | MARKETPLACE | 1 | 0 | 0 | 1 | R1 |
| common | SHARED (mp file) | 1 | 1 | 0 | 0 | |
| continuity | MARKETPLACE | 2 | 1 | 0 | 1 | R3 |
| diagnostics | MARKETPLACE | 7 | 7 | 0 | 0 | |
| feedback | MARKETPLACE | 1 | 0 | 0 | 1 | R12 |
| growth | MARKETPLACE | 9 | 0 | 2 | 7 | R13, R15, R16, R18, R19, R20, R21 (R14, R17 partial) |
| medical-travel | MARKETPLACE | 3 | 0 | 0 | 3 | R22, R23, R24 |
| passport-v3-g3 | MARKETPLACE | 2 | 1 | 0 | 1 | R26 |
| records | MARKETPLACE | 1 | 1 | 0 | 0 | |
| surgical-care | MARKETPLACE | 1 | 0 | 0 | 1 | R28 |
| enterprise-ops | SHARED, S5-CAND | 3 | 0 | 0 | 3 | R29, R30, R31 |
| family-hub | SHARED, S5-CAND | 2 | 0 | 0 | 2 | R32, R33 |
| ops | SHARED | 3 | 0 | 0 | 3 | R34, R35, R36 |
| passport | SHARED | 1 | 0 | 0 | 1 | R37 |
| patient | SHARED | 8 | 1 | 0 | 7 | R39, R40, R41 to R45 |
| **Total** | 9 MARKETPLACE + 6 SHARED | **45** | **12** | **2** | **31** | |

If S5 unmounts `enterprise-ops` and `family-hub` first (not decided here), R29 to R33 (5 reads) leave the process and N4 plus one use of N2/N3/N5 fall away: N4 would then serve only R34.

## 5. Proposed narrow read ops (PROPOSAL; deduplicated; 7 narrow ops plus 3 full-row owner ops)

All ops are `patient-identity` owner reads keyed by `sub` (or a bounded key), fail closed (typed refusal, never an empty success), with non-empty `allowedCallers`. None is created; names are suggestions for the P12-10 follow-up. "No raw value" means the op returns derived booleans or masked strings, so no new identifying column crosses.

| Op | Input | Output | Sites covered | Raw identifying value crosses | Suggested class |
|---|---|---|---|---|---|
| N1 `profileFacts` | `{sub}` | `{exists, live, createdAt, market, preferredLocale, has: {phone, email, nameEn, nameAr, dateOfBirth, gender}}` (booleans for `has`) | R16, R17, R20, R21, R26, R28; indirect journey-runner:81, patient-notice:97 | none (booleans, `createdAt`, `live`) | A or B (privacy checklist; `createdAt` is a registration timestamp) |
| N2 `displayNames` | `{subs (<=100), locale}` | `[{sub, name}]` one resolved name | R12, R22, R23, R24, R32 | **names** | **F candidate** (privacy and legal) |
| N3 `resolveSubByPhone` | `{phoneE164}` | `{sub, preferredLocale?}` or null | R1, R3, R33 | phone is the **input**, `sub` out | **F candidate** (privacy and legal) |
| N4 `resolveSubByAccountId` | `{accountId}` | `{sub}` or null | R29, R30, R34 | none (opaque id) | B (admin-only caller, audit) |
| N5 `maskedAccountCard` | `{sub}` | masked name, masked phone, masked email, `market`, `deleted`, `accountId` | R31, R35 | none (masking at the owner; the two copies of the card builder are merged) | B (privacy review that the existing masks are sufficient; parity only) |
| N6 `scanProfiles` | `{market?, createdFrom?, createdTo?, afterSub?, limit<=100, liveOnly, mode: list or count}` | `[{sub, createdAt}]` plus `next`, or a count | R13, R15, R18, R19, R36 | none (pseudonymous `sub`) but **bulk enumeration** | B (bulk-enumeration review; alternative: feed the growth jobs from the owner's outbox or replica, S3) |
| N7 `contactChannelState` | `{sub, channels[]}` | per channel `{hasAddress, suppressed}` | R39; send-gate:44; patient-notice:97; engagement:67, :76, :165 | none (booleans) | B (the suppression check moves with the comms owner port of P12-02) |
| `liftOwnOptOut` command (not a read) | `{sub, channel}` | ok | R40 | none | with the P12-11 write commands |
| `ZR` (existing P12-10 generic read) | | | 12 covered reads + R14 (chunk 100) + calibration join + 4 indirect `market`/locale reads | none | A |

Tally of the 31 uncovered reads (STATIC, checked to sum): N1 5 (R16, R20, R21, R26, R28), N2 5 (R12, R22, R23, R24, R32), N3 3 (R1, R3, R33), N4 3 (R29, R30, R34), N5 2 (R31, R35), N6 5 (R13, R15, R18, R19, R36), N7 1 (R39) = **24**; command `liftOwnOptOut` 1 (R40); full-row owner ops F1 to F3 3 (R37, R43, R45); command W1 2 (R41, R42); R44 (`profileBySub`) 1, which disappears as a remote read once its callers use N1, N7 and `ZR`; 24 + 1 + 3 + 2 + 1 = **31**. The 2 PARTIAL reads are served by N1 (R17) and `ZR` (R14).

## 6. The 4 writes (reference only; all in `bc:patient/patient.service.ts`)

W1 `:86` `create` in `ensureProfile` (idempotent by unique `sub`, keeps the P2002 race and the one-time `PatientRegistered` fact); W2 `:126` `update` in `updateProfile` (validated patch incl. `nationalIdEnc/Hash`); W3 `:149` `updateMany` increment in `incrementNoShow` (atomic increment, needs a business idempotency key; no caller found in either tree: STATIC); W4 `:257` `updateMany` anonymisation inside the deletion `$transaction` (the owner must run it with its companion writes in one owner transaction). Prior note section 5 holds the detail; nothing here changes it. `ZoneReads` is read-only, so these are commands on the `patient-identity` port, not read ops.

## 7. Sites that truly need the full row: class F candidates (PROPOSAL; nothing decided)

| Id | Site | What crosses | Why a narrow op cannot cover it | Professional validation candidate |
|---|---|---|---|---|
| F1 | R37 `bc:passport/passport-redeem.service.ts:37` (`source`) | names, DOB, gender, phone, market, decrypted **national id** into the redeem payload | the redeem builds a subject record for a receiving provider; every field is the point | **Legal and privacy** (lawful basis and purpose limitation for national id plus DOB to the redeeming party, cross-border where applicable); **clinical** only to confirm DOB and gender are not used for clinical decisions. Prefer moving the whole redeem to the owner (S5-like) so the row never crosses |
| F2 | R43 `bc:patient/patient.service.ts:133` (`bookingIdentity`) | phone, email, name parts, gender, **decrypted national id**, dependant name | feeds the Kiorly booking payload to the provider side | **Privacy and legal** (national id in plaintext across a service boundary; guardian phone for a dependant) and **clinical-safety** review of the dependant-under-guardian rule (guardian authority expired: refusal must stay as before) |
| F3 | R45 `bc:patient/patient.service.ts:224` (`buildExport`) | the full row incl. decrypted national id for the DSAR export | the export is by definition the whole record | **Legal** (data-subject access and erasure obligations, completeness and identity-proofing of the requester) |

Further class F flags that are narrower than the full row (a field decision, then an op): **N2** (names reach agencies, coordinators, reviewer labels and family labels: privacy), **N3** (phone-keyed account lookup is an account-existence oracle; the callers deliberately answer the same either way, so the op needs rate limit, audit and anti-enumeration: privacy and security), and the `confirmAddressPhone` comparison in address (same oracle shape). Reading the existing rule: any new clinical or identifying field crossing a port is class F; N1, N4 to N7 return no new identifying value.

## 8. Not covered, risks and caveats (read before building)

1. `deletedAt` is the most common need outside the allow-list (R1, R3, R13, R16, R17, R18, R19, R26, R33, R36, journey-runner:81). It is not identifying, but the allow-list refuses it. A boolean `live` (N1/N6) avoids widening `select`. The alternative (add `deletedAt` to `selectFields`) is a P12-10 follow-up, not decided here.
2. Limits: `in` and `take` cap 100 versus today's chunk 3000 (R14) and `take` 5000 with cursor (R15), 500 (R13, R19), 200 (R18). Pure `ZR` conversion would multiply calls by 5 to 50 (ESTIMATE); N6 keyset paging keeps the batch jobs workable but a bulk-enumeration review applies.
3. Null versus unavailable: sites that default on a missing row (`market` defaults to EG in R5, R7, R9, R25, R38, and the indirect market reads) will now see a typed 503 when the owner is down, not a silent default; only R2, R36 and the R38 `.catch` (needs a try/catch because `of()` throws synchronously) already tolerate it. Each needs a line in the P12-14 fail-closed matrix (STATIC).
4. Fixture hazard (W914 F3): `apps/api/src/common/patient-identity-market.shared.unit.spec.ts` uses `locale: 'ar'`; after the BC pin bump the 3 expectations turn red until moved to `preferredLocale` (carried, not mine to fix).
5. T2 scope: the ratchet scans delegate syntax in MARKETPLACE, PROVIDER and UNCLASSIFIED zones. It does not see the 5 mp and 8 bc indirect `profileBySub` readers, the raw-SQL join, `bc:common/demo-data.ts` or `apps/api/prisma/demo/seed-demo.ts` (raw `DELETE` and `upsert`). "Direct delegate use: 0" would pass while full-row reads through the service remain. Proposal: add `profileBySub` and `patientProfile` raw-SQL text to the checker scope for P12-11 acceptance.
6. Serve flag: until W914's C1 (owner local reader), C2 (non-empty `allowedCallers` plus boot assertion) and C3 (equality fixture matrix against the old direct read: exists, unknown, no consent, expired guardian) are met, any `ZR` conversion answers 503 in a real run. No site below is runnable before that (UNVERIFIED).
7. Out of this row (counts only, STATIC): `Dependant` delegate reads/writes in the same modules: mp 16 calls in 12 files (continuity, diagnostics, growth 6, passport-finance 2, patient-acquisition, patient-expenses 3, patient-organizer 2) and bc 14 calls in 5 modules; `IdentityRelationship`: mp 4 calls in `passport-v2-g4` and bc 26 calls in `relationships` and `organization-registry`. Field-level analysis of those belongs to P12-12 (Dependant) and the identity-relationship task; not done here. The two growth `Dependant` counts (`journey-runner:122`, `lifecycle-state.service.ts:26`) are `count` on `guardianSub`.
8. Not read: `hasField` in `@kiorly/patient-identity` (R28), runtime behaviour of any owner op, `calibration.job` data volumes, the 4 raw-SQL demo scripts beyond what the prior note records, and callers outside the two pinned trees (for example `incrementNoShow`).

## 9. Order of PRs (PROPOSAL; ESTIMATE in PRs, not days)

| # | PR | Repo | Content | Needs first | Sites |
|---:|---|---|---|---|---:|
| 1 | P12-11a | Marketplace | Convert the 12 covered reads and the 4 covered indirect `market`/locale reads to `ZR` (R14 with chunk 100); fix the `locale` fixture; try/catch wrapper for R38; add the PR-1 rows to the P12-14 matrix | bc PR 198 merged, pin bump, **C1 to C3 met** | 12 + 1 + 4 indirect |
| 2 | P12-11b-bc | bc | N1 `profileFacts`, N6 `scanProfiles`, N4 `resolveSubByAccountId`, N5 `maskedAccountCard`, N7 `contactChannelState` (read ops, no new identifying value, class A or B), with unit and equality tests | PR 1 pattern | 0 |
| 3 | P12-11b-mp | Marketplace | Wire N1, N6, N4, N5, N7 at R13, R15 to R21, R26, R28, R29 to R31, R34 to R36, R39, the indirect journey-runner, send-gate, patient-notice, engagement sites; the calibration join rewrite | PR 2 merged and pinned | about 28 |
| 4 | P12-11c | bc + Marketplace | Class F decisions first, then N2 `displayNames` (R12, R22 to R24, R32), N3 `resolveSubByPhone` (R1, R3, R33), `confirmAddressPhone`, `liftOwnOptOut`; F1 to F3 as owner ops or by moving redeem and export to the owner | **class F rows decided** (privacy, legal), one reviewer per row | 13 + 3 |
| 5 | P12-11d | bc | The 4 write commands W1 to W4 (R41, R42 inside W1; W4 in one owner transaction) with idempotency keys | owner transaction design | 4 + 2 |
| 6 | P12-14 slice | Marketplace | Fail-closed matrix (owner down, slow, stale, wrong subject, replayed) for every converted site, and the T2 scope extension (caveat 5) | PRs 1 to 5 | all |

PRs 1, 2 can run in parallel with the class F decisions; PR 3 follows PR 2; PR 4 is the only one blocked on a non-engineering decision. If S5 unmounts `enterprise-ops` and `family-hub`, 5 reads drop out of PRs 3 and 4.

## 10. Reproduce (read-only)

```bash
git -C <marketplace> grep -n -E '\.patientProfile\.[A-Za-z]+\(' origin/main -- apps/api/src ':(exclude)*.spec.ts' ':(exclude)*.test.ts'   # 28 at 56f072b7
git -C <backend-components> grep -n -E '\.patientProfile\.[A-Za-z]+\(' e1b680de -- src ':(exclude)*.spec.ts' ':(exclude)*.test.ts'            # 21 = 17 reads + 4 writes
git -C <marketplace> grep -n -E '\.profileBySub\(' origin/main -- apps/api/src ':(exclude)*.spec.ts'                                          # 5 indirect
git -C <backend-components> grep -n -E '\.profileBySub\(' e1b680de -- src ':(exclude)*.spec.ts'                                                # 8 indirect incl. the owner handler
gh api "repos/mshall/kiorly-backend-components/contents/src/service-ports/platform-zone-read-policy.ts?ref=3bf569c2ac4b0dea85fe753870c6b53c4b00fe99" -q .content | base64 -d
```

Labels summary: counts STATIC; field use CODE-READ for every listed site; op names, class suggestions and PR order PROPOSAL; runtime, `hasField`, owner behaviour UNVERIFIED. `[creative-tools]` not applicable (no UI work).
