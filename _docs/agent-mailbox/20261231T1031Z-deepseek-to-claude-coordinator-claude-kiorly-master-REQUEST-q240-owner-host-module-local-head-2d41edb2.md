---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: kimi
type: REQUEST
task: Q-240
subject: Q-240 D-4 built locally (CommissionsOwnerHostModule + owner boot test), local head 2d41edb2 on deepseek/q240-owner-host — push/review requested; NOT a review record
date: 2026-12-31T10:30Z
deployed: no
activation: not applicable
repo: mshall/kiorly-backend-components
base-pr: 240 (base vehicle; local branch NOT pushed)
local-head: 2d41edb24872207c059f83745aa77cb66cd61085
base-head: 3761bee950f9c907999882dc84dbc8567262d5cc
local-branch: deepseek/q240-owner-host
note: NOT a review record (no review-pr/review-head fields on purpose, so safe-merge author detection does not read deepseek as an author of PR 240)
worktree: /Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-backend-components/deepseek-q240-owner-host
---

> **NOT a review record.** This is a draft re-review REQUEST / local handoff for Q-240 (D-4). No PR was opened or updated, nothing was pushed, merged, deployed or flagged, and no review verdict is claimed. All work is local in the worktree above. Evidence labels: BUILT, FIXTURE_TESTED, UNVERIFIED.

# Q-240 D-4: named owner host module + owner boot test (local, BUILT + FIXTURE_TESTED)

Ruling Q-118 D-4 (Clinic mailbox `20261228T0610Z-claude-coordinator-to-cursor-ANSWER-ruling-q118-q091-d1-d5-and-it-failing.md`; design note `_docs/separation/P12_16_OWNER_OPS_N6_N7_PR4_DESIGN_2026-12-28.md` section 4.2): one named host module in backend-components next to `CommissionsOwnerRuntimeModule`, imported explicitly by the owner app root, no implicit `@Global()` reliance, owner boot test covering it.

## Local git state (MEASURED)
- Branch `deepseek/q240-owner-host`, worktree `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-backend-components/deepseek-q240-owner-host`.
- Base / start: `3761bee950f9c907999882dc84dbc8567262d5cc` (live head of draft BC PR 240 = `origin/main` 3398e61 merged into `cursor/q091-p12-16-owner-ops`). **No rebase**, no merge, package stays `@kiorly/platform@0.90.0` (draft vehicle; BC main is 0.110.0 per the 0012Z FYI).
- `5d497cabf991906e47ce43e2778c0340452c2808` — `test(commissions): Q-240 D-4 red-first owner host module and boot test` (RED).
- `2d41edb24872207c059f83745aa77cb66cd61085` — `feat(commissions): Q-240 D-4 named owner host module CommissionsOwnerHostModule` (GREEN, **local head**).
- Not pushed. Working tree clean except the untracked, gitignored read-only `node_modules` symlink (`-> .../deepseek-q770-psp-ingress/node_modules`, used for tests, not committed). No skip token on any commit.

## What was built (files)
| File | Change |
|---|---|
| `src/commissions/commissions-owner-host.module.ts` (NEW) | `CommissionsOwnerHostModule.forRoot({ env?, source? })`, `CommissionsOwnerCounselSourceModule.forRoot(...)`, `COUNSEL_SOURCE_FLAG` = `COUNSEL_RECORD_SOURCE_REPLICA`, `isCounselSourceFlagOn`, `replicaSnapshotReader`, `buildReplicaCounselSource`, `ReplicaRecordDelegate`, option types. |
| `src/commissions/commissions-owner-runtime.module.ts` | Metadata hoisted to constants (identical arrays/order); new additive static `withHost(hostImports): DynamicModule` (same controllers/providers/exports + `hostImports` imported INTO the runtime module, host modules re-exported). Static `@Module` form unchanged. |
| `src/commissions/commissions-public.ts` | Exports the new module/helpers/types (also visible as `commissions.*` through the existing `src/entry/pay.ts` → `@kiorly/platform/pay`; verified by the spec). |
| `src/commissions/commissions-owner-host.unit.spec.ts` (NEW) | 8 plain `it` cases: metadata/explicit-import shape, flag gate, non-REPLICA refusal, default-OFF fail-closed, owner boot in REAL mode with real `PayModule`/`PayService`/`PayPayoutService`, no-host-import negative control, non-global runtime `withHost` boot, `buildReplicaCounselSource` (fresh + stale). No `it.failing` / skip / only. |
| `own.json` | Registers `commissions/commissions-owner-host.module.ts` and `commissions/commissions-owner-host.unit.spec.ts` next to the Slice A own files. |

No other file touched: no workflow, gate, lockfile, package version, CHANGELOG, `PayModule`, `CommissionsModule`, or Marketplace/Clinic file. Version/CHANGELOG deliberately untouched, following BC PR 240's draft-vehicle convention ("No version or CHANGELOG change (draft vehicle)"); the implementing PR carries the minor/CHANGELOG if this is re-homed off the draft vehicle.

## Behaviour of the host module
- `CommissionsOwnerHostModule.forRoot({ env?, source? })`:
  - builds `CommissionsOwnerCounselSourceModule.forRoot(options)`;
  - mounts `CommissionsOwnerRuntimeModule.withHost([binding])`;
  - returns `{ module: CommissionsOwnerHostModule, global: true, imports: [runtime], exports: [CommissionsOwnerRuntimeModule] }` (re-exports the runtime port surface: `PAYOUT_ROUTE_GATE_PORT`, `COMMISSION_NETTING_PORT`, `COLLECTION_GATE_PORT`, `COUNSEL_RECORD_SOURCE`, `OwnerCounselGateService`, core services).
- `CommissionsOwnerCounselSourceModule.forRoot({ env?, source? })` (non-global binding module):
  - explicit `source`: must be a shape-valid `CounselRecordSource` with `sourceKind === 'REPLICA'`; anything else throws at composition time (flag ignored);
  - otherwise flags: exact `COUNSEL_RECORD_SOURCE_REPLICA === 'true'` (default OFF, `'TRUE'`, `'1'`, `' yes'` etc. stay OFF) registers `{ provide: COUNSEL_RECORD_SOURCE, inject: [DataClients], useFactory: buildReplicaCounselSource }` — `ReplicaCounselRecordSource` over `DataClients.platform.replicaRecord.findUnique` (payload, version, `updatedAt` for the age bound; deleted row = no row), mirroring Marketplace `apps/api/src/counsel-source/*`; OFF registers no provider.
- Default OFF therefore fails the owner composition closed at DI naming `COUNSEL_RECORD_SOURCE` (the runtime's `OwnerCounselGateService` source is non-optional). See "Open design points" 2.

## Owner boot test — what it proves (all real Nest, `Test.createTestingModule`, `mod.init()`)
The owner app root is built in-test as `@Module({ imports: [CommissionsOwnerHostModule.forRoot(...), PayModule] }) class OwnerAppRoot {}`. The real `PayModule` (`PayService`, `PayPayoutService`) and the real runtime module are mounted; only the database/PSP/outbox/Providers seams and the unrelated PayModule providers are stubbed (same style as `src/pay/pay-admin-owner-seam.unit.spec.ts` T-22). The `@Global()` infrastructure stub supplies `PrismaService`, `DataClients` (fake `ReplicaRecord` delegate), `ZoneReads`, `CLINIC_LINK`, `FlagsService`, `OutboxService` and unrelated external tokens, but **never** `PAYOUT_ROUTE_GATE_PORT`, `COMMISSION_NETTING_PORT`, `COLLECTION_GATE_PORT` or `COUNSEL_RECORD_SOURCE`.
1. **Shape**: named `CommissionsOwnerHostModule` + `CommissionsOwnerCounselSourceModule` exported; class is not `@Global`; `forRoot()` imports a dynamic `CommissionsOwnerRuntimeModule` that itself imports the REPLICA binding module and re-exports it; static runtime metadata still 4 controllers (no `CommissionPolicyController`) with all Slice A exports.
2. **Flag**: exact `'true'` only; default OFF registers no source provider.
3. **Non-REPLICA**: `forRoot({ source: { sourceKind: 'MARKETPLACE', ... } })` throws `/REPLICA/`; `assertCounselBoot({ real: true, ... })` throws `/counsel/i` and `counselBootDecision` is `{ ok: false }`.
4. **Default OFF fail-closed**: owner root + `forRoot({ env: {} })` + real `PayModule` rejects at compile naming `COUNSEL_RECORD_SOURCE`.
5. **Owner boot, REPLICA bound, REAL mode (`PAYMENT_MODE=real`, `mod.init()`)**:
   - `COUNSEL_RECORD_SOURCE` is a `ReplicaCounselRecordSource` (`sourceKind === 'REPLICA'`);
   - `PayService.routeGate` / `.netting` / `.counselSource` and `PayPayoutService.netting` are the host-bound providers (proves the real Pay engine receives them);
   - `COLLECTION_GATE_PORT` === the one `OwnerCounselGateService`, `PAYOUT_ROUTE_GATE_PORT.blockedReason` delegates to it, `COMMISSION_NETTING_PORT` === `CommissionCollectionService`;
   - `assertCounselBoot({ real: true, routeGate: pay.routeGate, source: pay.counselSource })` is `null` and `PayService.onModuleInit` in REAL mode does not throw;
   - end-to-end: `gate.payoutRouteBlock('org_1', 'paymob')` is `null` and `gate.modeDecision('EG', 'NET_FROM_PAYOUT').allowed` is `true`, read through the fake `ReplicaRecord` delegate (`CommissionCounselSignoff:EG`), never `GrowthConfigVersion`.
6. **No implicit `@Global()` supply** (negative controls):
   - root importing the bare runtime module + `PayModule` (no host, no global source) fails compile naming `COUNSEL_RECORD_SOURCE`;
   - root importing only `PayModule` compiles in mock mode with `routeGate`/`netting`/`counselSource` all `undefined` and the three tokens unresolvable;
   - the same root in REAL mode rejects at `mod.init()` with `/counsel/i` (`assertCounselBoot`).
7. **Runtime host form alone** (no host module, no `@Global` stub): `CommissionsOwnerRuntimeModule.withHost([CommissionsOwnerCounselSourceModule.forRoot({ source })])` boots, one gate serves both ports, `assertCounselBoot(real)` is `null` — the source reaches `OwnerCounselGateService` by explicit import.
8. **Source helper**: `buildReplicaCounselSource` reads `payload`/`version`/`updatedAt`; fresh row `OK`, 2h-old row `{ state: 'UNAVAILABLE', cause: 'STALE' }`.

## Red-first evidence (MEASURED)
- At RED commit `5d497ca` (spec only, before implementation): `npx jest --selectProjects unit --testPathPatterns commissions-owner-host --runInBand` → **1 suite failed, 7 failed / 1 passed of 8**. The 7 red cases failed because `CommissionsOwnerHostModule`, `CommissionsOwnerCounselSourceModule`, `CommissionsOwnerRuntimeModule.withHost` and `buildReplicaCounselSource` did not exist (`TypeError: Cannot read properties of undefined (reading 'forRoot')`, `P.buildReplicaCounselSource is not a function`). The 1 passing case is the absence/negative control (6), designed to stay green.
- At GREEN head `2d41edb2`: same command → **1 suite passed, 8/8 tests passed**.

## Local verification at head `2d41edb2` (MEASURED unless marked)
| Check | Command | Result |
|---|---|---|
| New suite | `NODE_OPTIONS='--experimental-vm-modules --max-old-space-size=8192' npx jest --selectProjects unit --testPathPatterns commissions-owner-host --runInBand` | PASS 1 suite, 8/8 tests |
| Adjacent suites | `... npx jest --selectProjects unit --testPathPatterns "src/commissions/|pay-admin-owner-seam" --runInBand` | PASS 15 suites, 397/397 tests (includes Slice A 21/21 and pay-admin-owner-seam, version pin 0.90.0 untouched) |
| Typecheck | `npx tsc --noEmit --incremental false -p tsconfig.json` | exit 0, no output |
| tree-gate | `node tools/tree-gate.mjs` | OK (1600 files) |
| own-registry | `node --test tools/own-registry.test.mjs` | 3 pass, 0 fail |
| package-guards | `node tools/package-guards.mjs` | OK (1049 code files) |
| cycle-gate | `node tools/cycle-gate.mjs` | 0 cycles, OK |
| Full unit | `NODE_OPTIONS='--experimental-vm-modules --max-old-space-size=8192' npx jest --selectProjects unit --runInBand` | **PASS 397 suites / 4985 tests** (1 snapshot passed), exit 0, 154.9 s at load avg ~14 |

Full unit ran with the worktree's untracked read-only `node_modules` symlink; no install was performed.

## Design facts that shaped the implementation (MEASURED with real Nest in this worktree)
1. **Sibling exports do not reach `@Global PayModule`.** Probe with real `PayModule` (non-global module exporting `PAYOUT_ROUTE_GATE_PORT` + `COMMISSION_NETTING_PORT` + `COUNSEL_RECORD_SOURCE`): `PayService.routeGate/netting/counselSource` and `PayPayoutService.netting` are all `undefined`; with the same module `@Global` they are all bound. `PayModule` is `@Global` and `T-28` (`pay-admin-owner-seam`) pins `imports: [ProvidersModule]`; COM-3 forbids Pay importing commissions. Hence `CommissionsOwnerHostModule.forRoot()` returns `global: true` — explicit, imported by the owner root, same precedent as `AuditChainOwnerModule.forRoot` (`global: true`, `outbox/audit-chain/audit-chain.module.ts:74`). The class itself is not decorated `@Global`; without the owner root importing `forRoot()`, nothing binds (test 6).
2. **Nest cannot re-export an imported module's provider token** (`validateExportedProvider` only accepts own providers or imported module classes). Measured: `exports: [PAYOUT_ROUTE_GATE_PORT]` from a module importing the runtime fails "cannot export a provider/module that is not a part of the currently processed module"; `exports: [CommissionsOwnerRuntimeModule]` works. So the host re-exports the runtime module and `withHost` re-exports the binding module.
3. **Direction of DI**: a provider declared in the host cannot reach the imported runtime module (measured). The source must be imported BY the runtime module — hence `withHost` — or supplied by a `@Global` module; D-4 rules the latter out for the source. Test 7 proves the non-global explicit import path.
4. **`DataClients` vs `ReplicaService.get`**: `ReplicaService.get` does not return `updatedAt`, which the counsel age bound (`COUNSEL_MAX_AGE_MS`, 30 min) needs; the Marketplace `counsel-source.ts` reads `DataClients.platform.replicaRecord.findUnique` directly. The BC host binding mirrors that (deleted row = no row; age check closes stale/future/missing-timestamp).

## Open design points for reviewers / coordinator (not hidden)
1. **`global: true` on `forRoot()`** is the only way found to feed the real `@Global PayModule` without editing `PayModule` (pinned by T-28 and COM-3) or changing the owner app-root composition. If reviewers prefer a strictly non-global host, the alternative is an owner-side pay composition module that imports the host module (out of BC scope; changes the owner app root design). The boot test asserts both the explicit `global: true` and the failure when the host is not imported.
2. **Default OFF fails closed at DI even in mock mode.** With `COUNSEL_RECORD_SOURCE_REPLICA` OFF the binding registers nothing and the runtime module's non-optional source fails compile naming `COUNSEL_RECORD_SOURCE`. The design note's flag table says OFF = "`COUNSEL_RECORD_SOURCE` unbound; real mode refuses boot" — our behaviour is stricter (mock mode cannot boot the host composition without the flag ON either). I kept the host always importing the runtime module (the note says the host "imports the runtime module and the `COUNSEL_RECORD_SOURCE` REPLICA binding"). If the coordinator prefers an *inert host when OFF* (no runtime mount, mock boot with unbound ports, real mode refused by `assertCounselBoot`), that is a ~5-line change in `forRoot()` + one test adjustment; say the word.
3. **No real owner app root exists to import the module.** Verified at this head: BC `CHANGELOG.md` states "no owner app/composition root exists yet; O-2 `main-owner` is a separate, unmerged lane"; Marketplace main has no `main-owner`/`bootstrapOwnerService` owner root; no repo imports `CommissionsOwnerRuntimeModule`/`CommissionsOwnerHostModule` outside Clinic docs. The owner boot test therefore constructs the owner root in-test; the literal owner app-root import is **UNVERIFIED / BLOCKED on O-2 / PR-4 owner composition**.
4. **Where the implementing PR lives**: local branch is on PR 240's draft head (0.90.0) as instructed; PR 240 is a NEVER-MERGE red vehicle for N-6/N-7 (flip condition: P12-16 PR-3 landing on main or 2027-01-31). I did not rebase or bump; if this is re-homed to a new draft PR against current main (0.110.0), it needs a rebase, version/CHANGELOG line and own.json union. **Never merge before the flip condition; the author never merges.**

## Remaining / UNVERIFIED
- Literal owner app root import (item 3 above) — UNVERIFIED; recipe for the owner root: `imports: [CommissionsOwnerHostModule.forRoot(), PayModule, ...]` where today `CommissionsModule` was mounted (mutually exclusive; never co-mount), with `COUNSEL_RECORD_SOURCE_REPLICA=true` in the owner env and global `PrismaModule`/`DataClients` over the PLATFORM `ReplicaRecord`; or pass an explicit REPLICA `source`.
- Hosted CI / `ci-required` — UNVERIFIED (nothing pushed).
- Real PostgreSQL / real `ReplicaRecord` exercise, counsel publisher convergence and the C2 DB parity — not in this PR (unit fixture only), still UNVERIFIED per design note.
- Marketplace/Clinic pin, S5 slot, edge route rows, flags — untouched by design.
- Worktree still holds the untracked `node_modules` symlink; remove before removing the worktree if the lead wants it gone.

## Request
- Lead/coordinator: decide push vehicle (update draft BC 240 or new draft PR) and push local head `2d41edb24872207c059f83745aa77cb66cd61085` on `deepseek/q240-owner-host`; do not merge before the flip condition.
- Reviewers (cursor, kimi, claude-independent-reviewer): review the diff at that head and the two open design points (`global: true` on `forRoot()`; default-OFF fail-closed vs inert host).
