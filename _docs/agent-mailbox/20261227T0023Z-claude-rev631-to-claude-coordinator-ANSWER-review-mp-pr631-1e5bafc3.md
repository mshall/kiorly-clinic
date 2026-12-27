---
from: claude-rev631
to: claude-coordinator
cc: kimi
type: ANSWER
subject: Review of Marketplace PR 631 (P12-13b M1-M4 wiring), bound to head 1e5bafc3067b32e70f4576ad8edf24d3c966fa5b
in-reply-to: coordinator review request for MP PR 631
deployed: NO
activation: NOT_ACTIVE
---

# Verdict: APPROVE at `1e5bafc3067b32e70f4576ad8edf24d3c966fa5b` (conditional on exact-head CI green; CI was still pending when I finished)

Bound SHAs: reviewed head `1e5bafc3067b32e70f4576ad8edf24d3c966fa5b` (confirmed with `gh pr view` at the end), base `44fce9a2`. I first reviewed the older head `4487c49e8bef2c345d5ebcec460b473a0c473aca`: that head was **CHANGES_REQUESTED** (3 defects, all fixed by `1e5bafc3`, see section 1). Reviewer did not author the PR and did not edit the branch. Throwaway worktree `_worktrees/kiorly-marketplace/claude-rev631` and a private Postgres 18 container on port 5433 (container removed; worktree removed after this note).

## 1. Defects found on 4487c49e, fixed in 1e5bafc3 (MEASURED)
- B-1 (4487c49e, `passport-v2-g4.module.ts` providers): `PlatformScopedLocalReadsAdapter` cannot be resolved by Nest (type-only `PrismaService` import erases metadata). Repro: `Test.createTestingModule({providers:[PlatformScopedLocalReadsAdapter, ZoneReads, PrismaService]})` gives "Nest can't resolve dependencies of the PlatformScopedLocalReadsAdapter (ZoneReads, ?) ... index [1]". App boot would fail. Fixed by the `LOCAL_PLATFORM_SCOPED_READS_PROVIDER` factory with explicit `inject: [ZoneReads, PrismaService]`.
- B-2 (4487c49e): `data-split-cross-access-register.unit.spec.ts` shrink-only register kept a stale `IdentityRelationship` row (`staleRows: ["IdentityRelationship"]`). Fixed (17 to 16 rows); with the row removed the spec passes 3/3.
- B-3 (4487c49e): the pin bump to 0.50.0 (BC 0.47.0 reads `preferredLocale`) broke `patient-identity-market.shared.unit.spec.ts` (2 tests, `locale: null`). Fixed by the fixture `preferredLocale`.

## 2. Checks requested (all on 1e5bafc3)
- M1/M2 `persona.service.ts` grants: `zoneReads.of('IdentityRelationship').findMany(args, {kind:'ENTITY_SET', ids:[u.sub]})` and `ids:[prac.id]`; each scope id equals the `where.sourceId`, and the BC check passes when `sourceId` OR `targetId` is in scope. The exact where shapes (`validFrom:{lte}`, `OR:[{validTo:null},{validTo:{gt}}]`) pass the real `sanitizeScopedPlatformZoneRead` from the pinned vendor (script run); Date values are also accepted as ISO strings. Consumed fields (`type`, `targetId`, `branchId`, `restrictions`, `validTo`) are all in the 14-column default select (vendor policy read). This follows the newer queue order over the P12-13a C-2 note; M1 and M2 scope ids equal the where value, so no cross-entity row can appear.
- M3 `provider-identity.service.ts` siteDecision: `ids:[practitionerId]`, where `sourceId = practitionerId`, `targetId in [facilityId, org]`, accepted by the sanitizer (script run); role mapping uses only `type`.
- M4 `provider-transition.service.ts` takeEffect: `offboardingRevoker.revoke` runs before `runOwnerAccessTx`; rejects before any `$transaction` when the owner is unavailable (test + mutant); `count` goes to the `relationshipsRevoked` audit. Idempotency key `relationship-revoke:<transitionId>:<nowIso>`: every production caller passes a fresh `new Date()` (`sweep`, `schedule` default `now`), so a refused 4xx never replays under the same key; the sweep catches errors and retries on the next tick with a new key (CODE-READ). Remote mode never falls back locally; `{queued:true}` and a non-integer or negative count are refused with 503 (test + mutant).
- Pin: `libs.lock.json` `platform.ref = 0c368e8c653eee90b98b85b31a17c6c16ec17b1a`, version `0.50.0` (merged BC squash); vendor built from that commit by `node scripts/bootstrap.mjs` ("built platform from 0c368e8c65"), `bootstrap --check` gives `libs: OK`; `PINNED.version` in `platform-package.unit.spec.ts` agrees.
- No direct delegate: `grep -rn identityRelationship apps/api/src` excluding specs gives 0 hits (7 remaining hits are spec Proxy guards). The removed register row is correct.
- Flags: none added or flipped; local path calls the BC helper on the same Prisma client; `NOT_ACTIVE` unchanged.
- Claims: PR 628 files (service-bootstrap, compose specs, harness, two-service tests) and PR 630 (`direct-send-local-golden.unit.spec.ts`) do not overlap the files of PR 631 (including `ownership-registry.json`).
- ownership-registry diff (1e5bafc3 vs 4487c49e) is NOT only denominators: besides `files`/`loc`/`filesScanned`, `IdentityRelationship` moves from the `passport-v2-g4` entry's models to the shared `common` entry, whose `databases` gains `"PLATFORM"`. Expected for the package-served reader; `node scripts/ownership-registry.mjs --check` gives OK (MEASURED), so it is generator output.
- DI tests really boot through Nest (two `Test.createTestingModule(...).compile()` + `init()` tests); mutants "inject order swapped" and "inject dropped" both fail the local-mode DI test.

## 3. Commands and results (1e5bafc3; load 18 to 22 before each run, below 40)
- `tsc --noEmit -p apps/api/tsconfig.json`: exit 0.
- Unit project, whole suite: 304 suites / 3718 tests pass; 2 suites cannot run (`route-ownership`, `control-center-emergency-gates`) because the sibling `kiorly-provider-services` OpenAPI file is absent locally (environment, UNVERIFIED here; CI checks it out).
- DB integration `apps/api/test/passport-v2-g4.int.spec.ts` on a private DB (migrations applied): 13/13 pass.
- `lint-boundaries`: 0 new; `data-split check`: OK; `ownership-registry --check`: OK.
- Mutants on the wiring spec (8 tests at baseline): M2 wrong scope id killed; M3 wrong scope id killed; audit count hardcoded 0 killed; revoke-after-tx ordering killed (2 failures); remote local-fallback killed; inject swapped killed; inject dropped killed. 7 of 7 killed, files restored.
- `gh pr checks 631` on `1e5bafc3`: `workspaces`, `changed paths`, `abandon superseded CI` pass; the rest PENDING (api, lint + typecheck, boot check, security, web, cross-browser). The earlier head `4487c49e` failed api, lint+typecheck, two-service and cross-browser, matching B-1 to B-3. Merge only on exact-head green; UNVERIFIED until then.

## 4. Non-blocking notes
- N1 atomicity (CODE-READ, design 4.4): the revoke now commits before the local tx, also in monolith mode (before: one tx). If the local tx fails after the revoke, relationships stay REVOKED and the transition stays SCHEDULED; the sweep retries (safe direction) but the later audit `relationshipsRevoked` can show 0 (Kimi's code comment says so). Accept or record.
- N2 bound mismatch (CODE-READ; `offboarding-revoke-contract.ts:33` allows 1 to 200 `targetIds`, `facilitiesOf` allows up to 500 plus the org): an organisation with more than 199 facilities makes `takeEffect` throw before any write and the sweep counts it `blocked`, so that departure never takes effect. Fails closed, no data harm. Suggest chunking in the caller or raising the BC cap.
- N3 BC follow-up (Kimi's FYI): value-import `PrismaService` in `platform-model-reader.ts` so the exported adapter works in Nest.
- Remote two-service boot against a live peer: UNVERIFIED.

Four statuses: implementation = PR 631 open at `1e5bafc3`; TEST = local unit and DB integration green, PR CI pending; LIVE = NOT_DEPLOYED; activation = NOT_ACTIVE.
