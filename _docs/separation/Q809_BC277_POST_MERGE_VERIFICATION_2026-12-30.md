# Q-809 / BC PR 277: post-merge verification (2026-12-30)

Author: claude-kiorly-master. Scope: read-only verification against the founder engineering ruling of 2026-12-30 (see the package, section "Founder engineering ruling 2026-12-30"). No AWS call, no credential, no code change, no flag change. Labels: **MEASURED** = read from code or git at the cited `file:line`; **UNVERIFIED** = could not be read from repos.

Subject: `mshall/kiorly-backend-components` merge commit `e9dd82578e4a80432f806a59345642575a2298d6` (PR 277). Paths below are in that repo at that commit. This note records that PR 277 was merged **before any formal clinical-safety acknowledgement existed**; no acknowledgement was given then or since, and none is claimed here.

## 1. Verdict

| Question | Answer | Label |
| --- | --- | --- |
| Did the merge add any executable authorization change (new grant path)? | **No.** The writer rule only adds refusals and a strip; nothing grants. | MEASURED |
| Did any reader or decision path change? | **No.** `git show --stat` lists 5 files, none a reader: `CHANGELOG.md`, `family-scope-writer.unit.spec.ts`, `lifecycle.service.ts`, `relationship-rules.ts`, `relationships.service.ts` (+389/-3). `relationship-owner-decision-ops.ts` and `relationship-owner-port-wiring.ts` are untouched. | MEASURED |
| Security exposure introduced by the merge? | **No exposure found.** One gap against the founder ruling (section 3) and one pre-existing precondition (section 4); both are inactive while the serve flag is off. | MEASURED + UNVERIFIED (deployed state) |
| Is the capability INACTIVE in TEST and LIVE? | Inactive **by code default**; deployed env values UNVERIFIED (section 5). | MEASURED code / UNVERIFIED deployed |

## 2. What the merged writer rule changes (MEASURED)

- `src/relationships/relationship-rules.ts:94-101` `familyScopeWriteError`: `familyScope` must be an array of `PAY | SCHEDULE | CLINICAL` strings (else `RELATIONSHIP_FAMILY_SCOPE_INVALID`); `CLINICAL` needs `clinicalScopeAllowed` (`:87-92`): type permits `PRACTISE`, row carries `PRACTISE`, `restrictions.purposes` is an array containing `CARE`.
- `src/relationships/relationships.service.ts:68-70` applies it in `request()` before the DB write. Permission membership is checked earlier (`:60-61`).
- `src/relationships/relationship-rules.ts:106-115` `stripDisallowedFamilyScope`, applied at `src/relationships/lifecycle.service.ts:219` (`carryOver`).
- Type table: `DELEGATED_ACCESS` permissions are `VIEW_ORG`, `SCHEDULE` only (`relationship-rules.ts:37`), so a delegation cannot store `CLINICAL`.

## 3. Gap against the founder ruling (MEASURED)

The ruling rejects `CLINICAL` in `restrictions.familyScope` for **every** relationship type. The merged rule still **allows** storing it on `EMPLOYED_BY` (`relationship-rules.ts:32`, all permissions), `WORKS_AT` (`:33`, includes `PRACTISE`) and `CONTRACTS_WITH` (`:34`, includes `PRACTISE`) when the row carries `PRACTISE` and a `CARE` purpose. This is the "employment or contracting must not independently establish clinical authorization" case.

Effect today: storage only. `delegationDecision` refuses any row whose type is not `DELEGATED_ACCESS` (`authentic()`, `relationship-owner-decision-ops.ts:183-185`), so these rows are not read as a clinical grant by the F2 decision path. Other readers of `restrictions.familyScope`: none found in BC `src` at `e9dd8257` outside that file (grep, MEASURED); consumers outside BC UNVERIFIED. Required follow-up (engineering, not done here): reject `CLINICAL` on all types in the writer and strip it in `carryOver`, with tests, in a new BC PR. It is the "one-line tightening" the package already named.

## 4. Pre-existing precondition (not introduced by the merge) (MEASURED)

`verdictOf` grants `CLINICAL` when the row's `familyScope` lists it and the purpose is `CARE` (`relationship-owner-decision-ops.ts:221-227`); it does not re-check that the row's permissions include `PRACTISE`. A `DELEGATED_ACCESS` row written **before** the rule (client-supplied JSON) with `familyScope: ['CLINICAL']`, active, principal-initiated (`requestedSide === 'TARGET'`) and unexpired would be granted **if** the owner port is served. The merged writer does not rewrite existing rows (CHANGELOG, package section 1). Whether such rows exist in TEST or LIVE: **UNVERIFIED** (no database read). This is why the queue row keeps the precondition "reader verdictOf for pre-rule delegation-shaped rows" before any flag-on. It is a pre-activation blocker, not a live exposure.

## 5. Flag and bypass-path check

Flag: `SEPARATION_PORT_PATIENT_IDENTITY_SERVE` (the owner serve switch; the F2 handlers exist only behind it). There is no separate F2 flag in BC at this commit (grep, MEASURED).

| Path | Result | Label |
| --- | --- | --- |
| Code default | `isPortServed` = `on(env[SEPARATION_PORT_<PORT>_SERVE])` (`src/common/ports/port-config.ts:63`); `on()` is true only for the string `true` (`:18`). Unset = off. | MEASURED |
| Handler registration | `onModuleInit` returns before registering `delegationDecision` when not served (`relationship-owner-port-wiring.ts:62`); each handler re-checks and answers `PORT_NOT_SERVED` 404 (`:64`). | MEASURED |
| Admin path | No admin or control-plane writer of `restrictions` in BC `src` at the merge commit: only `relationships.service.ts` (create at `:88-92`), `lifecycle.service.ts:219`, and `offboarding-relationship-store.ts:8` (`updateMany`, status only). `RelationshipsService` updates change status/version only (`:154`). | MEASURED |
| Direct API | `request()` is the only create path with client JSON and is bound (`:68-70`). Writers elsewhere: Marketplace `apps/` and provider-services: no `identityRelationship.create/update/upsert` found in non-spec code on `origin/main`. Clinic: no BC dependency found in `package.json` or `libs.lock.json`. | MEASURED (grep), other repos' private code UNVERIFIED |
| Stale cache | Reader queries the DB per call (`findMany`, `relationship-owner-decision-ops.ts:246`); no cache layer in the file. Flag read from `process.env` per call. | MEASURED |
| Internal service | Port callers need the port secret and the served flag; handlers write one append-only audit row per decision (`relationship-owner-port-wiring.ts:36-61`). Caller-scope policy for offboarding is Q-807 (separate). | MEASURED |
| Config override | Only the env var above. Marketplace CI two-service job exports `SERVE=true` for a fixed port list that does **not** include `PATIENT_IDENTITY` (`.github/workflows/ci.yml:551`, grep); a spec sets it in-process (`apps/api/src/passport-v2-g4/p12-14-signed-wire.unit.spec.ts:89`, test only); Marketplace `guardian-reads.ts:21` states it stays at its default. | MEASURED |
| Release / consumers | `0.110.0` is the current version; 277 is under "Unreleased" in `CHANGELOG.md` and `git tag --contains e9dd8257` lists nothing. Marketplace `libs.lock.json` pins platform `fc24ffd7` (0.110.0), which is an ancestor of the merge and does **not** contain the 277 code (`familyScopeWriteError` count 0 at `fc24ffd`). provider-services pins `fe63271f` (0.101.0). No consumer pin contains 277. | MEASURED |
| Deployed TEST / LIVE env values | Not readable from repos; no AWS call made. | **UNVERIFIED** |

## 6. Conclusion and what remains

- No SECURITY finding: the merge adds no grant path and no consumer ships it.
- Activation of clinical delegation stays blocked by: the pending qualified clinical-safety appointment, privacy and legal validation, the section 3 tightening, and the section 4 legacy-row precondition (plus a deployed-env check of the serve flag by whoever holds AWS read access).
- This blocks only activation, not Marketplace separation; no real dependency of separation on this capability was found (the Marketplace pin predates 277 and the flag is not in the CI served list).
