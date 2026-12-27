# AH-C2 P12-14: fail-closed matrix for the merged guardian and passport conversions (Marketplace, tests only)

Status: **BUILT + FIXTURE_TESTED (unit, synthetic ids, no database, no network); tests only — no production code changed.** Marketplace PR 649 OPEN, not merged, not deployed.
Work item: item 3 of `_docs/agent-mailbox/20261227T0448Z-claude-coordinator-to-deepseek-QUEUE-wsd-green-p12-11d-p12-14.md`; P12-14 row of `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md`.
Scope: the sites converted by Marketplace **PR 629 (P12-12b)** and **PR 631 (P12-13b)**, both MERGED before this work.
Repo: `mshall/kiorly-marketplace`. Branch `deepseek/p12-14-matrix`, worktree `_worktrees/kiorly-marketplace/deepseek-p12-14-matrix`, base `origin/main` `47060b7c961ea915698b206e199533e630b67f8a`. PR 649, head `d58a98fd4f287dda3d7773316e6a40b6d3b96a94` (mergeable at open).
Labels: **BUILT**, **FIXTURE_TESTED** (targeted unit suites + 6 killed mutants), **UNVERIFIED** (real PostgreSQL / split deployment / real network transport not exercised here), **NOT DEPLOYED**. Nothing here asserts an AH-C2 criterion MET.

## 1. What was added (tests only)

| File | Change |
|---|---|
| `apps/api/src/common/ports/p12-14-guardian-failclosed-matrix.unit.spec.ts` | NEW. The fail-closed matrix for the 14 `Dependant` sites of PR 629, driven through the **real `GuardianReads`** over a scripted `patient-identity` port: 65 cells + 1 self-check + 2 D8 zero-credit checks = 68 tests. |
| `apps/api/src/passport-v2-g4/p12-14-passport-failclosed-matrix.unit.spec.ts` | NEW. The matrix for the 4 sites of PR 631 (M1/M2 `PersonaService.grants`, M3 `ProviderIdentityService.siteDecision`, M4 `ProviderTransitionService.takeEffect -> OffboardingRelationshipRevoker`): 15 cells + 3 extra owner-down/in-flight checks = 18 tests. |
| `apps/api/src/passport-v2-g4/p12-14-signed-wire.unit.spec.ts` | NEW. The same conditions at the **real signed-HTTP port path** (`PortClients -> HttpPortTransport -> signPortRequest -> PortServerController -> PortRegistry -> execIdempotent`; fetch bridged locally to the real controller) for `GuardianReads` and `OffboardingRelationshipRevoker`: 12 tests. |
| `apps/api/src/common/ports/guardian-reads.unit.spec.ts` | EXTENDED (+5 tests, 17 -> 22): owner protocol refusals keep status+code on every op (`409 REPLAYED`, `401 STALE_TIMESTAMP`, `409 IDEMPOTENCY_KEY_REUSED`, `403 TENANT_SCOPE_MISMATCH`); per-subject binding with no cross-subject reuse; wrong-subject `dependantsLive` refusal; stale `guardianCheck` truthy answers never allowed; unexpected errors rethrown. Existing owner-down / slow / malformed / 4xx coverage kept. |
| `apps/api/src/passport-v2-g4/p12-13b-wiring.unit.spec.ts` | EXTENDED (+4 tests, 12 -> 16): M1/M2 and M3 refuse an out-of-scope row whole with `403 TENANT_SCOPE_MISMATCH`; local revoker fails closed on a failing second chunk and on a non-integer/negative count. Existing M1-M4 parity and fail-closed tests kept. |

No production file is edited. `guardian-callsites.unit.spec.ts` (29 tests) is unchanged and remains the per-site parity + owner-down suite (kept green).

## 2. The five conditions and their typed outcomes (0 permissive outcomes)

Every cell asserts a **typed refusal** (numeric status + code, or the documented typed plan code / fail-closed skip), and a per-site side-effect assertion where the site writes (no timeline/access history, no wallet access, no lifecycle stage, no household member, no reservation or lock, no coverage row, no redemption, no expense, no reminder). A cell that resolves with no refusal is recorded as `unexpected-success` and counted: the self-checks assert `permissive == []`.

| Condition | Meaning at the owner boundary | Typed outcome (PR 629 sites, via real `GuardianReads`) | Typed outcome (PR 631 sites, via real `ZoneReads`/`OwnerPortRemote` / revoker) |
|---|---|---|---|
| **owner down** | port cannot answer: `PORT_NETWORK` (`503`); in-process path with no reader: `503 ZONE_READ_UNAVAILABLE` | `503 OWNER_PORT_UNAVAILABLE`; D5 skips the sweep (0 ended) | M1-M3 `503 OWNER_PORT_UNAVAILABLE`; M4 `503 PORT_NETWORK` before the local tx |
| **owner slow** | port exceeded its deadline: `PORT_TIMEOUT`; M4 in-flight retry: `PORT_IN_FLIGHT` | `503 OWNER_PORT_UNAVAILABLE`; D5 skips the sweep | M1-M3 `503 OWNER_PORT_UNAVAILABLE`; M4 `503 PORT_TIMEOUT` / `PORT_IN_FLIGHT` before the local tx |
| **stale response** | outdated snapshot / old protocol shape at the port, or a signed request older than the 60 s skew window (`401 STALE_TIMESTAMP`) | stale shape -> `503 OWNER_PORT_UNAVAILABLE` (or `allowed:false` -> the site's domain refusal); D5 skips the sweep; wire: `401 STALE_TIMESTAMP` kept | M1-M3 wire `401 STALE_TIMESTAMP`; out-of-scope stale row refused `403 TENANT_SCOPE_MISMATCH`; M4 owner `401 STALE_TIMESTAMP` -> `503 OWNER_PORT_UNAVAILABLE`, owner `409 IDEMPOTENCY_KEY_REUSED` (stale idempotency slot) -> `503 OWNER_PORT_UNAVAILABLE`; handler never runs |
| **wrong subject** | the owner answer names another guardian's dependant / ids, or a row names another subject than the requested practitioner/account | `linked:false` -> site domain refusal (`404`/`403`); `allowed:false` -> domain refusal / `notApplicable:['DEPENDANT_NOT_ENABLED']`; another guardian's member ids -> `503 OWNER_PORT_UNAVAILABLE` (G3 multiset check), D5 skips | M1/M2/M3 row outside the caller `ENTITY_SET` -> whole response refused `403 TENANT_SCOPE_MISMATCH` (never filtered, never empty success); M4 owner `403 TENANT_SCOPE_MISMATCH` -> `503 OWNER_PORT_UNAVAILABLE` before the local tx |
| **replayed request** | owner refuses a replayed signed request nonce (`409 REPLAYED`); or same idempotency key with a changed body (`409 IDEMPOTENCY_KEY_REUSED`) | `409 REPLAYED` kept as the client's status+code on every op; D5 catches and skips the sweep | M1-M3 `409 REPLAYED`; M4 `503 OWNER_PORT_UNAVAILABLE` before the local tx (owner 409 wrapped); a lost-response retry with the SAME key and body is applied ONCE (stored answer replayed, fresh nonce each attempt) |

`GuardianReads` keeps any definitive owner 4xx (`401/403/409`) unchanged; only unavailable/malformed answers become `503 OWNER_PORT_UNAVAILABLE`. `GuardianReads.guardianCheck` allows only a literal `{ allowed: true }`. The revoker wraps any non-5xx owner refusal into its typed `503 OWNER_PORT_UNAVAILABLE` so `takeEffect` never opens its local transaction.

## 3. Matrix — PR 629 (P12-12b): 14 sites, 65 applicable cells

"503 OU" = `503 OWNER_PORT_UNAVAILABLE`; "409 RP" = `409 REPLAYED`. Cells are exact test assertions; `n/a` is listed with its reason in section 5.

| Site (test id in `p12-14-guardian-failclosed-matrix.unit.spec.ts`) | op | owner down | owner slow | stale response | wrong subject | replayed request |
|---|---|---|---|---|---|---|
| D1 `continuity.acting` | G1 `guardianFacts` | 503 OU | 503 OU | 503 OU | 404 `PERSON_NOT_AVAILABLE` + history `DENIED/NOT_GUARDIAN` | 409 RP (no access write) |
| D2 `diagnostics.wallet.access` | G1 | 503 OU | 503 OU | 503 OU | 404 `DEPENDANT_NOT_FOUND` | 409 RP |
| D3 `journey-runner.stopFacts` | G2 `guardianSummary` | 503 OU | 503 OU | 503 OU | n/a (G2 keyed by sub) | 409 RP |
| D4 `lifecycle-state.factsFor` | G2 | 503 OU | 503 OU | 503 OU | n/a (G2 keyed by sub) | 409 RP |
| D5 `reward-expiry.endLeftMembers` | G3 `dependantsLive` | skip sweep (0 ended, 0 updates) | skip sweep | skip sweep (outdated member ids refused 503 -> skip) | skip sweep (other guardian's ids refused 503 -> skip) | skip sweep |
| D7 `reward-household.add` | `guardianCheck` | 503 OU | 503 OU | 404 `DEPENDANT_NOT_FOUND` (truthy `allowed` never allowed) | 404 `DEPENDANT_NOT_FOUND` | 409 RP (no upsert) |
| D8a `reward-redemption.reserveForDeposit` | `guardianCheck` | 503 OU before `$transaction` | 503 OU before `$transaction` | n/a here -> D8b: zero family credit | n/a here -> D8b: zero family credit | 409 RP before `$transaction` |
| D8b `reward-redemption.plan` (member exists) | `guardianCheck` | 503 OU | 503 OU | `notApplicable:['DEPENDANT_NOT_ENABLED']`, no ledger read | `notApplicable:['DEPENDANT_NOT_ENABLED']`, no ledger read | 409 RP |
| D9 `passport-coverage.add` | G1 | 503 OU | 503 OU | 503 OU | 404 `DEPENDANT_NOT_FOUND` (no row) | 409 RP (no row) |
| D11 `patient-acquisition.assertDependant` | `guardianCheck` | 503 OU | 503 OU | 403 `DEPENDANT_NOT_ALLOWED` | 403 `DEPENDANT_NOT_ALLOWED` | 409 RP |
| D12 `patient-expenses.person` | G1 | 503 OU | 503 OU | 503 OU | 404 `PERSON_NOT_FOUND` | 409 RP |
| D13 `patient-expenses.visiblePersons` | G4 `guardianDependantIds` | 503 OU | 503 OU | 503 OU | n/a (G4 keyed by sub) | 409 RP |
| D16 `patient-organizer.requireSubject` | G1 | 503 OU | 503 OU | 503 OU | 403 `SUBJECT_NOT_AUTHORISED` | 409 RP |
| care-hub:57 `care-hub.addReminder` | G1 | 503 OU | 503 OU | 503 OU | 403 `NOT_GUARDIAN` | 409 RP (no reminder) |

Extra D8 rows in the same spec: with a stale/wrong-subject answer `reserveForDeposit` resolves with `appliedMinor: 0`, `lots: []`, no ledger lock and no ledger append (zero family credit is the only outcome; the typed code `DEPENDANT_NOT_ENABLED` is on the plan row). Owner-down for every site is also pinned in the existing `guardian-callsites.unit.spec.ts` (29 tests, unchanged, green).

## 4. Matrix — PR 631 (P12-13b): 4 sites (3 rows), 15 applicable cells

| Site | owner down | owner slow | stale response | wrong subject | replayed request |
|---|---|---|---|---|---|
| M1/M2 `PersonaService.grants` | 503 `OWNER_PORT_UNAVAILABLE` | 503 `OWNER_PORT_UNAVAILABLE` | 401 `STALE_TIMESTAMP` | 403 `TENANT_SCOPE_MISMATCH` (row for another subject; whole answer refused, no direct delegate fallback) | 409 `REPLAYED` |
| M3 `ProviderIdentityService.siteDecision` | 503 `OWNER_PORT_UNAVAILABLE` | 503 `OWNER_PORT_UNAVAILABLE` | 401 `STALE_TIMESTAMP` | 403 `TENANT_SCOPE_MISMATCH` (row for another practitioner; no role derived from it) | 409 `REPLAYED` |
| M4 `ProviderTransitionService.takeEffect -> OffboardingRelationshipRevoker` | 503 `PORT_NETWORK`, 0 handler calls, no local tx | 503 `PORT_TIMEOUT` (and `PORT_IN_FLIGHT`), no local tx | 401 owner -> 503 `OWNER_PORT_UNAVAILABLE`, no local tx | 403 owner -> 503 `OWNER_PORT_UNAVAILABLE`, no local tx | 409 owner -> 503 `OWNER_PORT_UNAVAILABLE`, no local tx |

Every M4 cell additionally asserts the local `$transaction` was not opened and neither the transition update nor the audit write ran. Extra checks: local monolith with no registered `IdentityRelationship` reader refuses `503 ZONE_READ_UNAVAILABLE` (never empty grants); `PORT_IN_FLIGHT` aborts before the local tx. Existing `p12-13b-wiring.unit.spec.ts` now also pins M1/M2/M3 out-of-scope rows locally (403 `TENANT_SCOPE_MISMATCH`) and local revoker chunk/count failures (`503 OWNER_PORT_UNAVAILABLE`, `503 OWNER_PORT_BAD_RESPONSE`).

## 5. Not-applicable cells (documented, not hidden)

- D3, D4 (G2 `guardianSummary` counts) and D13 (G4 `guardianDependantIds` list) are keyed **only** by the authenticated `sub`; no other subject identifier crosses the boundary (P12-12a G2/G4 contract), so a "wrong subject" answer cannot be expressed for them. The matrix self-check asserts exactly these cells are absent: `D3:wrongSubject`, `D4:wrongSubject`, `D8a:staleAnswer`, `D8a:wrongSubject`, `D13:wrongSubject`.
- D8's stale/wrong-subject answers are covered by the D8b `plan` cell (`DEPENDANT_NOT_ENABLED`) and the D8 zero-credit test; `reserveForDeposit` itself deliberately does not throw for them (no family credit is applied — not a permissive outcome).
- The residual precondition recorded by PR 629 (G1-G4 ops are keyed by `sub`/ids and do not bind the caller to the guardian subject; they are reachable only through the authenticated port and the default-OFF serve flag) is unchanged and not waived here. No serve/remote flag is switched on.

## 6. Verification run (local, 27 Dec 2026 GST)

Commands from `_worktrees/kiorly-marketplace/deepseek-p12-14-matrix/apps/api`:
```
NODE_OPTIONS='--experimental-vm-modules --max-old-space-size=8192' npx jest --selectProjects unit --runInBand \
  --runTestsByPath src/common/ports/guardian-reads.unit.spec.ts \
    src/common/ports/guardian-callsites.unit.spec.ts \
    src/common/ports/p12-14-guardian-failclosed-matrix.unit.spec.ts \
    src/passport-v2-g4/p12-13b-wiring.unit.spec.ts \
    src/passport-v2-g4/p12-14-passport-failclosed-matrix.unit.spec.ts \
    src/passport-v2-g4/p12-14-signed-wire.unit.spec.ts
```
Result: **6 suites passed, 165 tests passed, 0 failed** (baseline before this work: same 3 pre-existing suites = 58 tests passed; new/extended = +107: guardian matrix 68, passport matrix 18, signed wire 12, guardian-reads +5, p12-13b +4).
Adjacent suites: `persona-core`, `provider-identity-core`, `provider-transition-core`, `patient-identity-market.shared`, `platform-package` -> **5 suites, 40 tests passed**.
Full API unit project (`npx jest --selectProjects unit --runInBand`, 118 s): **316 suites: 314 passed, 2 failed to run, 0 failed tests; 4009 tests passed, 3 skipped, 4012 total**. The 2 suites are the known environment fixtures that need the sibling provider OpenAPI checkout (`PROVIDER_OPENAPI`): `src/service-profile/route-ownership.unit.spec.ts` and `src/ops/control-center-emergency-gates.unit.spec.ts` (ENOENT: `kiorly-provider-services/apps/api/openapi/kiorly-provider.v1.openapi.json`); no test failed in the other 314 suites.
`npm run lint -w apps/api` (prisma7 generate, tsc --noEmit, lint-boundaries, data-split check, ownership-registry --check, admin-route-classification, sast-growth) at head `d58a98fd`: **exit 0** (0 new boundary violations; data-split OK; ownership-registry OK).

**Mutants (red-first evidence; each applied alone to a production file, the 5 new/effective spec files run, then restored and sha256-verified):**

| Mutant | Production change | Killed by |
|---|---|---|
| MU1 | `guardianFacts` ignores the owner `linked` flag (`linked = true`) -> wrong subject allowed | 9 tests failed |
| MU2 | `guardianCheck` accepts any truthy `allowed` -> stale protocol shape allowed | 6 tests failed |
| MU3 | `dependantsLive` multiset check removed -> stale/other-guardian member ids read as "not live" | 3 tests failed |
| MU4 | owner 4xx (`401 STALE_TIMESTAMP`, `409 REPLAYED`, `403 TENANT_SCOPE_MISMATCH`, `409 IDEMPOTENCY_KEY_REUSED`) flattened to 503 -> typed status/code lost | 17 tests failed |
| MU5 | revoker swallows owner down/slow/refusal errors and continues -> `takeEffect` would open the local tx | 16 tests failed |
| MU6 | revoke idempotency key made non-deterministic -> lost-response retry applies a second revoke | 3 tests failed |

All 6 mutants killed; production files restored (`guardian-reads.ts` sha256 `fd3b6a1ffba06aa1...`, `offboarding-relationship-revoke.ts` sha256 `c126b2f5757b740c...`).

## 7. PR and evidence

- Branch `deepseek/p12-14-matrix`, head `d58a98fd4f287dda3d7773316e6a40b6d3b96a94` (tests only, 5 files +986/-1, base `47060b7c`).
- Marketplace **PR 649** https://github.com/mshall/kiorly-marketplace/pull/649 (base `main`, head `deepseek/p12-14-matrix` = `d58a98fd4f287dda3d7773316e6a40b6d3b96a94`, state OPEN, mergeable MERGEABLE at open; opened 27 Dec 2026 05:21Z).
- CI admission before push: `node scripts/ci/ci-admission.mjs --class pr --repo kiorly-marketplace` -> **exit 0 OK** (account queued 4, in_progress 2, reads_failed 0); pushed only after exit 0 (earlier attempts were exit 10 DEFER at queued 5 and were not pushed; one rate-limited read was exit 20 UNKNOWN and was not pushed either).
- Exact-head CI result: queued after PR open; not claimed here. Check `gh pr checks 649 -R mshall/kiorly-marketplace` / the PR; coordinator merges on exact-head green.
- Not run / UNVERIFIED: PostgreSQL integration suites, a real split deployment, real network transport/clock skew (the signed-wire suite runs the real platform transport/server code with fetch bridged locally), and the owner-side backend-components policy code (not changed; PR 629/631 production code untouched).
- `[creative-tools]` not applicable (no UI work).
