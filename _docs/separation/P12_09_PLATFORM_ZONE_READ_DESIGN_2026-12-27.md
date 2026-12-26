# P12-09: PLATFORM owner zone for ZoneReads (W776, 27 Dec 2026)

Status: **BUILT on a branch of backend-components, FIXTURE_TESTED (unit, no database, no network, no data). Not merged, not deployed, nothing flagged.** Public-safe: no secret, no PHI, no real data.
Task row: `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` P12-09 (rows 16 to 18, shape S1, risk 3, two reviewers, class A). Labels: CODE-READ, FIXTURE_TESTED, PROPOSAL, UNVERIFIED. No AH-C2 criterion is marked MET.

## 1. What changed (backend-components, additive minor)

| Item | Before | After |
|---|---|---|
| `OwnerZone` | `PROVIDER`, `MARKETPLACE` | plus `PLATFORM` (read only zone) |
| `ZONE_READ_OWNER` | 48 models, none PLATFORM | plus `PatientProfile: 'PLATFORM'` (agrees with `model-databases.json`) |
| `ZoneReadCatalogue` | no identity model | plus `PatientProfile` (`ZoneReader<'patientProfile'>`) |
| Read-op allow-list | whole `ZONE_READ_OPS` set for every model | new `PLATFORM_ZONE_READ_ALLOW` (per model, explicit list, no wildcard) and `isZoneReadOpAllowed(model, op)`; PROVIDER and MARKETPLACE models keep the whole set, byte for byte |
| Port | `owner-read/-write/service-handle` for two zones | plus ONE port `owner-read-platform` (op `zoneRead`, callee `SHARED`, peer `SEPARATION_PEER_SHARED_URL`). No write port, no handle port, no owned delegates, no access ops |
| Flags | none for platform | `SEPARATION_PORT_OWNER_READ_PLATFORM_REMOTE` and `_SERVE`, both default OFF (existing port flag mechanism, nothing new) |

`PatientProfile` allows `findUnique`, `findFirst`, `findMany`, `count`. It refuses `aggregate`, `groupBy`, both `OrThrow` ops and anything that is not a read. Field narrowing is P12-10 (owner handler, subset of the existing `patient-identity` contract), not this task.

## 2. Fail closed (how each acceptance line is met)

| Acceptance line | Mechanism | Test |
|---|---|---|
| Existing zone tests unchanged and green | no existing table or function body changed except the three call sites below | full unit suite (section 4) |
| A model outside the allow-list is refused | owner handler: `ZONE_READ_OWNER[model] !== zone` gives 403 `OP_NOT_ALLOWED`; op check uses `isZoneReadOpAllowed`; the client refuses a disallowed op with the same 403 before any wire call | `platform-zone-read.unit.spec.ts` |
| Unknown owner answers a typed 503, never an empty read | `OwnerClientsModule` resolver returns `undefined` for a model with no owner (before: a `TypeError` from `zoneSlug(undefined)`, a 500), so `ZoneReads.of` throws `ZONE_READ_UNAVAILABLE` (503); the owner handler answers 503 `ZONE_READ_UNAVAILABLE` when it has no local reader | same spec |
| PLATFORM model with no allow-list entry | allows no operation | same spec (every PLATFORM model must have an entry) |

Three existing call sites changed, all behaviour-preserving for PROVIDER and MARKETPLACE: `remoteZoneReader` (op gate), `OwnerPortHandlers` (zone list plus op gate; the PLATFORM branch registers `zoneRead` only), `OwnerClientsModule` (owner-less guard; `ZONES` for token binding stays the two old zones).

## 3. Not done here, on purpose

| Not done | Where it goes |
|---|---|
| A local adapter that registers a `PatientProfile` reader in the owner | P12-10 (owner handler and port ops), P12-11 (Marketplace wiring) |
| Field subset and consent check on the answer | P12-10 (class F if a new clinical or identifying field is proposed) |
| `Dependant` and `IdentityRelationship` models | P12-12, P12-13 add a catalogue line and an allow-list entry each |
| Any flag turned on, any deploy | none; default OFF, class A is TEST only and needs a window |

Risk note (UNVERIFIED in a running system): with `KIORLY_PORT_TRANSPORT=http` a service that is not the owner treats `owner-read-platform` as remote by default (same rule as `pay-owner`, callee `SHARED`). Nothing calls `ZoneReads.of('PatientProfile')` yet, so no behaviour changes until P12-11.

## 4. Verification

PR: backend-components PR 189 (branch `claude/w776-p12-09`, version 0.39.0 provisional behind PR 185 and 186). FIXTURE_TESTED, no CI result is claimed here.

| Check | Result |
|---|---|
| `tsc --noEmit` | 0 errors |
| `lint:tree` | OK (1352 files) |
| New spec `platform-zone-read.unit.spec.ts` | 16 of 16; a mutant that skips the PLATFORM branch of `isZoneReadOpAllowed` fails 3 tests |
| Full `test:unit` | 3198 pass, 1 fail: `src/market/app-links.unit.spec.ts` reads `../kiorly-account/config/app-links/...`, a sibling checkout that is absent here (environmental, file untouched, UNVERIFIED on main) |
| `node --test tools/*.test.mjs` | 84 of 84 (the `test:tools` script form `node --test tools/` fails on this machine's Node before any test, unrelated) |

Reviewers (risk 3: two distinct, neither the author): proposed W761 and W773 (backend-components reviewers of the adjacent PRs), coordinator confirms. Review focus: the three changed call sites keep PROVIDER and MARKETPLACE byte for byte; allow-list is own-keys only.
