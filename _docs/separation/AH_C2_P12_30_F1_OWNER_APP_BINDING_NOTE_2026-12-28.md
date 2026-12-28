# AH-C2 P12-30-F1 (Q-040): owner read port for `AuditChainCheckpoint` and the owner-app binding card

Status: **BUILT + FIXTURE_TESTED (library slice and Marketplace consumer binding, draft PRs) / owner-app mount BLOCKED** — no owner composition root exists at this head. No deploy, no flag value, no gate, no migration, no schema change, no criterion MET. Author: `deepseek` (Q-040). Evidence labels: STATIC, CODE-READ, BUILT, FIXTURE_TESTED, BLOCKED, UNVERIFIED. Nothing here marks an AH-C2 criterion MET.

Task: `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` section 7, row **P12-30-F1** (follow-up condition 4 of coordinator ruling `20261227T2328Z` on Marketplace PR 695). Design basis: `AH_C2_P12_30_AUDIT_CHAIN_CHECKPOINT_DESIGN_2026-12-27.md` sections 4.5, 4.6, 7 (P12-30-A/B/C done: BC 230 `a8c74c76` 0.80.0, BC 232 `2b30d90f` 0.81.0, Marketplace 695 `175acfad` / merged at `63dd9ffe`).

## 1. Answer in one table

| Question | Answer | Label |
|---|---|---|
| Does an owner application / composition root exist that can mount `AuditChainOwnerModule.forRoot(...)` + `AuditChainAdminModule`? | **No.** Marketplace `origin/main` `cd87a2e2` has no `main-owner.js` / `bootstrapOwnerService` / owner `AppModule` root; `AuditOutboxOwnerModule`, `AuditChainOwnerModule`, `AuditChainAdminModule` appear in no app composition in any Kiorly repo. Kimi's O-2 Step A entrypoint selector (`kimi/owner-step-a`, commit `0dc84ed1`) is unmerged and only names `main-owner.js`; the `main-owner.ts` / `bootstrapOwnerService` source is a separate, unclaimed/unmerged lane. BC 232 already recorded the binding as BLOCKED on this. | CODE-READ |
| What was delivered for the owner read port? | **BC draft PR 238** (`deepseek/q040-auditchain-readport`, head `3a27cb6f02f6d0a4c9dfaf6aa45d07ac06583c2a`, 0.86.0): signed port `audit-chain-reader` (callee SHARED, one read-only op `latest({chain})`), owner-side `AuditChainReadPortHandlers` / `AuditChainReadPortModule`, `RemoteAuditChainReader` for the caller, strict input/answer normalisers, flags default OFF. | BUILT + FIXTURE_TESTED |
| What was delivered for the Marketplace legal card? | **Marketplace draft PR 703** (`deepseek/q040-auditchain-reader`, head `3debe90d48bd39ae3c7a094ef46f9e2a3db841ab`): `MarketplaceAuditChainReaderModule` binds `AUDIT_CHAIN_READER` (`KIORLY_AUDIT_CHAIN_READER`) to `RemoteAuditChainReader` only when `SEPARATION_PORT_AUDIT_CHAIN_READER_REMOTE=true` (default OFF; no reader bound -> `state:'unavailable'`). Pin to BC PR 238 head until it merges. Integration test proves the card shows owner `kiorly` seq/upToAt incl. the kiorly-4/comms-9 fixture and never the local table. | BUILT + FIXTURE_TESTED |
| What remains of P12-30-F1? | The literal owner-app mount (`AuditChainOwnerModule.forRoot({producers, commsTimer})` + `AuditChainAdminModule` + `AuditChainReadPortModule` on a plain owner PrismaService) and therefore the five chain admin routes on the owner (criterion a), the two-service signed HTTP round-trip, TEST 200s (c) and the T-A8 probe (d). Owner app ruling/lane needed (O-2 `main-owner` / `bootstrapOwnerService`). | BLOCKED |

## 2. What was delivered (draft PRs, review requested)

### 2.1 backend-components PR 238 — signed owner read port (0.86.0)

- `src/common/ports/port-definitions.ts`, `src/service-ports/port-contract.ts`: port **`audit-chain-reader`**, callee `SHARED` (the kernel owner that runs the audit chain), ONE read-only non-durable op `latest({ chain: 'kiorly' | 'comms' })`, timeout 2500 ms. Flags default OFF: caller `SEPARATION_PORT_AUDIT_CHAIN_READER_REMOTE=true`, owner server `SEPARATION_PORT_AUDIT_CHAIN_READER_SERVE=true` (PortServer answers 404 `PORT_NOT_SERVED` when unset, as every port).
- NEW `src/audit-outbox/audit-chain/audit-chain-read-port.ts`, exported from the audit-outbox entry via `audit-chain-admin-public.ts` (deliberately not in `outbox-public.ts` / `audit-chain-public.ts`, so the comms-core closure does not grow `service-ports`):
  - `AuditChainReadPortHandlers` + `AuditChainReadPortModule`: owner-side handler on the PortRegistry (`ServicePortsModule` imported), delegating ONLY to the bound `AUDIT_CHAIN_READER` (`AuditChainOwnerModule.forRoot(...)`). Input must be a plain object with exactly `{ chain }` in `kiorly|comms` (else typed 400 `INVALID_INPUT`). Unbound reader, reader error, widened/missing/other-chain answer is a typed 503 `AUDIT_CHAIN_UNAVAILABLE`; `null` passes only when the owner answered that the requested chain has no checkpoint. No controller, no route, no write, no direct `AuditChainCheckpoint` read. Serving without a PortRegistry fails loud at init.
  - `normalizeAuditChainLatestAnswer` / `toAuditChainLatestWire`: `null` or exactly `{ orgId, seq, upToAt, rowCount }`; `orgId` must equal the requested chain (finding F-1), `seq` positive safe integer, `rowCount` non-negative safe integer, `upToAt` valid Date or ISO-8601; wire form always carries the canonical UTC ISO string.
  - `RemoteAuditChainReader` implements the existing `AuditChainReader` contract (`latest({ chain }) -> AuditChainLatest | null`): one signed `HttpPortTransport` call (or injected `client`/`transport`), no Prisma handle, never reads `AuditChainCheckpoint`. Input validated before any wire call. Any transport failure/timeout, malformed/widened answer or other-chain answer is the existing typed `AuditOwnerUnavailableError` (`AUDIT_OWNER_UNAVAILABLE`) that `InternalDashboardsService.legal()` renders as `{ id: 'auditSeal', state: 'unavailable', figures: [] }` — never null/0/[] as "never sealed".
  - `auditChainReaderPortMode` / `assertAuditChainReaderPortConfig`: only `true`/`false`; REMOTE requires `SEPARATION_PEER_SHARED_URL` + 32+ character `SEPARATION_PORT_SECRET`; messages name settings only, never values.
- `docs/AUDIT_OUTBOX.md` P12-30-F1 section (owner and Marketplace recipes), `CHANGELOG.md` 0.86.0, `own.json` registry.
- Tests: NEW `src/audit-outbox/audit-chain/audit-chain-read-port.unit.spec.ts`, 19 tests; red first (`Cannot find module './audit-chain-read-port'`, 0 tests run) then green 19/19. Adjacent audit-outbox / outbox/audit-chain / service-ports suites 18 suites, 199 tests green. Full unit 4774 passed, 1 failed = pre-existing env-only `src/market/app-links.unit.spec.ts` (sibling repo). `tsc --noEmit` exit 0, `npm run build` exit 0, `npm run lint:tree` OK, `node --test tools/own-registry.test.mjs` 3/3. (Note: `npm run test:tools`'s `node --test tools/` invocation fails on Node 24 directory resolution — pre-existing, not this change.)

### 2.2 Marketplace PR 703 — `KIORLY_AUDIT_CHAIN_READER` binding in the legal dashboard path

- NEW `apps/api/src/audit-chain-reader/marketplace-audit-chain-reader.ts`: `MarketplaceAuditChainReaderModule.forRoot({ env, reader? })` (@Global) provides + exports `AUDIT_CHAIN_READER` as `RemoteAuditChainReader({ env })` (or the injected `reader`); `auditChainReaderEnabled(env)` / `auditChainReaderImports(env)` gate on `SEPARATION_PORT_AUDIT_CHAIN_READER_REMOTE=true`. Unset/false/global-http alone: no module, no reader bound, card stays fail-closed `unavailable`. REMOTE without shared peer URL or 32+ char secret refuses at module creation; any other flag value throws.
- `apps/api/src/app.module.ts`: imports the class + `auditChainReaderImports` from the NEW public facade `audit-chain-reader-public.ts` and adds one spread `...auditChainReaderImports()` after `MarketplaceAuditOutboxModule`, before `OpsModule`/`CommsModule`; default env adds nothing. (Head `3debe90d` fix: the first head imported the module internal and was rejected by `module-boundaries.unit.spec.ts`; the facade + `module-zones` entry fixes it; tested.)
- Boundaries: `apps/api/boundaries/classification.json` new `audit-chain-reader` (MARKETPLACE); regenerated `boundaries/generated/module-zones.json` and `boundaries/ownership-registry.json` (also carries the 0.81.0 -> 0.86.0 package dir count change).
- `libs.lock.json` platform pin 0.81.0 -> 0.86.0 at BC PR 238 head `3a27cb6f02f6d0a4c9dfaf6aa45d07ac06583c2a`; `apps/api/src/platform-package.unit.spec.ts` PINNED version 0.86.0. **Draft pin only**: re-pin to the merged BC 238 squash SHA after it merges (the coordinator's merged-SHA pin rule).
- Tests: NEW `apps/api/src/audit-chain-reader/marketplace-audit-chain-reader.unit.spec.ts` (7 tests; red first: `Cannot find module './marketplace-audit-chain-reader'`, 0 tests run → green 7/7). NEW `apps/api/test/audit-chain-reader.int.spec.ts` (4 integration tests, real DB/harness, `createCtx({ extraImports: [...] })` optional additive harness hook + `test/loader-site-pins.json` harness hash re-pinned to the measured `2389af5bfc`; green 4/4): token bound to the owner reader and `AUDIT_CHAIN_OWNER` still unbound; F-1 fixture with local stale rows kiorly 2 / comms 99 → card shows owner `lastSealSeq: 4`, `sealedUpTo: '2027-01-01'`, reader called once with `{chain:'kiorly'}`, comms/local values absent; owner `AuditOwnerUnavailableError` → explicit `state:'unavailable'`; owner `null` → `lastSealSeq:null` / `sealedUpTo:null` without `state`. Existing `audit-chain-consumer.int.spec.ts` 4/4 still green. `tsc --noEmit` exit 0; `lint:boundaries` 0 new; `module-zones --check` current; `lint:audit-chain` exit 0; `ownership-registry --check` OK; `data-split check` OK.

> **Note (UNVERIFIED):** the signed HTTP round-trip between Marketplace caller and an owner server is not run end-to-end because no owner composition root exists. BC unit tests cover `RemoteAuditChainReader` against the transport boundary; the Marketplace integration test injects the `reader` into the real `MarketplaceAuditChainReaderModule`. The two-service HTTP test belongs to the owner-app mount PR.

## 3. Owner-app binding card (what the owner composition root must add — NOT applied here)

The owner app is the composition root that owns the PLATFORM database and runs `AuditOutboxOwnerModule.forRoot({ ownerDb })` over a **plain** (non-outbox-extended) owner `PrismaService`. No such root exists at this head. When it does (O-2 `main-owner.js` / `bootstrapOwnerService`, or the dedicated owner runtime), the P12-30-F1 binding is additive:

```ts
// OWNER composition only. Plain owner PrismaService (never withAuditOutbox-extended).
import {
  AuditChainOwnerModule, AuditChainAdminModule, AuditChainReadPortModule,
  auditDrainProducer, remoteAuditDrainProducer,
} from '@kiorly/platform/audit-outbox';

@Module({
  imports: [
    AuditChainOwnerModule.forRoot({
      producers: (prisma) => [
        auditDrainProducer('owner-db', prisma),                                                   // audit rows already at the owner
        remoteAuditDrainProducer('marketplace', clients.get('audit-drain')),                      // the Marketplace producer, signed port
      ],
      commsTimer: { onAlert: (a) => metrics.increment('audit_chain_seal', a) },                   // hourly comms seal, alerts on failure/hold
    }),
    AuditChainAdminModule,      // the five chain admin routes (A7): GET/POST admin/audit-integrity/verify|seal, GET/POST admin/comms/audit/verify|seal, POST admin/internal/legal/seal-verify
    AuditChainReadPortModule,   // NEW Q-040: serves audit-chain-reader.latest over the signed service-ports from the bound AUDIT_CHAIN_READER
  ],
})
export class OwnerAuditChainComposition {}
```

Environment (all default OFF; owner side):
- `SEPARATION_PORT_AUDIT_CHAIN_READER_SERVE=true` — serve `audit-chain-reader.latest` over signed HTTP (the handler is registered on the PortRegistry regardless; without this flag PortServer answers 404 `PORT_NOT_SERVED`).
- `SEPARATION_PORT_AUDIT_DRAIN_REMOTE=true` (owner caller) + `SEPARATION_PEER_MARKETPLACE_URL` + `SEPARATION_PORT_SECRET` (32+ chars) — the owner's drain gate calls the Marketplace producer. Marketplace producer serves `audit-drain.state` with `SEPARATION_PORT_AUDIT_DRAIN_SERVE=true` (`AuditDrainPortModule` already mounted in Marketplace `serviceExtras`, P12-30-C).
- `SEPARATION_PORT_AUDIT_CHAIN_READER_REMOTE=true` + `SEPARATION_PEER_SHARED_URL` + `SEPARATION_PORT_SECRET` on the Marketplace caller — already wired by Marketplace PR 703; unset keeps the `auditSeal` card `unavailable`.

Invariants (asserted by the BC 0.80.0/0.81.0/0.86.0 tests and to be asserted by the owner mount's boot test):
1. Owner `PrismaService` is the **plain** client (no `withAuditOutbox`); the owner's own `audit.seal` / `comms.audit_seal` rows must not become self-addressed outbox events.
2. `AuditChainOwnerModule.forRoot(...)` receives EVERY audit producer; `[]` fails closed (`DRAIN_UNAVAILABLE`, no checkpoint, no seal row). The gate reads each producer's unbounded non-SENT `xdb.audit.recorded.v1` state.
3. `AuditChainAdminModule` is mounted only on the owner; the Marketplace `AuditChainAdminModule` is not imported (asserted in Marketplace `audit-chain-consumer.int.spec.ts`).
4. `AuditChainReadPortModule` is mounted only on the owner; `AUDIT_CHAIN_OWNER` stays unbound on the Marketplace (asserted in `audit-chain-reader.int.spec.ts`); `AUDIT_CHAIN_READER` on the Marketplace is the remote reader token.
5. `ServicePortsModule` present in the owner app (imported by `AuditChainReadPortModule` itself); a missing `PortRegistry` while `SEPARATION_PORT_AUDIT_CHAIN_READER_SERVE=true` fails loud at init.

## 4. P12-30-F1 criteria status

| Criterion | Status | Evidence / what remains |
|---|---|---|
| (a) owner serves the five chain admin routes with roles/step-up/DTO parity and seals both chains only when the audit-drain gate passes | **BLOCKED (not delivered here)** | `AuditChainAdminModule` + `AuditChainOwnerModule` exist in BC 0.80.0/0.81.0 and their unit tests pass; no owner composition root mounts them. Owner-app binding above + boot/two-service tests required. |
| (b) `auditSeal` card shows owner `kiorly` seq/upToAt (not `unavailable`, never the local checkpoint table) incl. kiorly-4/comms-9 fixture | **BUILT + FIXTURE_TESTED at reader/binding level** | Marketplace `audit-chain-reader.int.spec.ts` 4/4 with the token bound (real `MarketplaceAuditChainReaderModule.forRoot`, real DB/harness, injected owner reader); BC unit tests for the signed port adapter and strict normalisers. Real signed HTTP round-trip and live owner not run: UNVERIFIED. |
| (c) five routes answer 200 (not 404) on TEST with `KX_KERNEL_OWNER_ROUTE` on | **NOT RUN / BLOCKED** | requires owner app mount + TEST window; no deploy in this row. |
| (d) T-A8 probe `admin-audit-integrity-verify` returns 200 `{ok:true, checkpoints >= 1}` through the edge | **NOT RUN / BLOCKED** | requires owner app mount + TEST window; no deploy in this row. |

No AH-C2 criterion is MET. No deploy, no flag value, no gate, no migration, no data copy, no secret.

## 5. Review and next steps

- Review requested: kimi, cursor, claude-independent-reviewer on BC PR 238 (risk 4 audit) and Marketplace PR 703 (depends on BC 238). Queue rows Q-075 (review BC 238) and the mailbox REQUEST in this PR.
- Merge order: BC PR 238 first (coordinator merge queue), then Marketplace PR 703 merges origin/main, re-pins `libs.lock.json` + `platform-package.unit.spec.ts` to the merged BC squash SHA, regenerates `ownership-registry.json`, re-runs the two specs, and reports CLEAN.
- Owner-app binding: needs the coordinator's owner composition root (O-2 `main-owner` / `bootstrapOwnerService` Step A/B, kimi's lane, not merged at this head). Once it exists, this is one additive import block (section 3) + flags + the two-service HTTP test; then criteria (a), (c), (d) can be measured on TEST.
- Evidence labels: BC PR 238 / Marketplace PR 703 BRANCHES = BUILT + FIXTURE_TESTED (local, red-first green); owner-app mount = BLOCKED; TEST criteria = UNVERIFIED.

## 6. References

- Draft PRs: backend-components https://github.com/mshall/kiorly-backend-components/pull/238 (head `3a27cb6f02f6d0a4c9dfaf6aa45d07ac06583c2a`, 0.86.0); Marketplace https://github.com/mshall/kiorly-marketplace/pull/703 (head `3debe90d48bd39ae3c7a094ef46f9e2a3db841ab`); Clinic claim/docs PR 864 (branch `deepseek/q040-claims`).
- BC files: `src/audit-outbox/audit-chain/audit-chain-read-port.ts`, `.unit.spec.ts`, `src/audit-outbox/audit-chain/audit-chain-admin-public.ts`, `src/common/ports/port-definitions.ts`, `src/outbox/audit-chain/audit-chain.module.ts` (existing `AUDIT_CHAIN_READER`), `src/ops/internal-dashboards.service.ts` (`legal()`), `docs/AUDIT_OUTBOX.md` P12-30-F1 section.
- Marketplace files: `apps/api/src/audit-chain-reader/marketplace-audit-chain-reader.ts` + `.unit.spec.ts`, `apps/api/test/audit-chain-reader.int.spec.ts`, `apps/api/src/app.module.ts`, `apps/api/test/harness.ts` (`extraImports`), `apps/api/boundaries/classification.json`.
- Design/task: `AH_C2_P12_30_AUDIT_CHAIN_CHECKPOINT_DESIGN_2026-12-27.md` sections 4.5-4.7, 6 (A7/A8), 7 (P12-30-A..E); `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` section 7 P12-30-F1.
- Prior: BC 230 `a8c74c76` (0.80.0), BC 232 `2b30d90f` (0.81.0), Marketplace 695 `175acfad` (P12-30-C, pin 0.81.0).
- Owner-app blocker: kimi O-2 proposal `AH_C2_O2_FLAG_CONTROL_PLANE_PROPOSAL_2026-12-27.md`; unmerged branch `kimi/owner-step-a` `0dc84ed1`; prior BLOCKED record in BC 232 `docs/AUDIT_OUTBOX.md`.

## 7. Revision 2 (28 Dec 2026, UTC 05:45Z): merge-conflict resolution and re-bind

- **BC 238** new head **`3a27cb6f02f6d0a4c9dfaf6aa45d07ac06583c2a`** (normal merge of origin/main `b81b722` = 0.85.0 `pay-admin-owner` + 0.84.0 `dashboardRead`, merge commit `729a27a`; then version-pin test fix `eee8ec5`). Version **0.86.0** (next minor above 0.85.0). Union resolutions: `PortName` keeps BOTH main's `pay-admin-owner` and our `audit-chain-reader`; `own.json` = main's list + our two `audit-chain-read-port` entries; `CHANGELOG.md` our entry is `## 0.86.0` above main's `0.85.0`/`0.84.0`; `package.json` `0.86.0`; main's `pay-admin-owner-seam.unit.spec.ts` version pin updated 0.85.0 -> 0.86.0 (T-23 packaging assertion). `port-definitions.ts` auto-merged with both ports. Note: origin/main `b81b722` itself carries a stray `=======` line in the 0.19.1 region of CHANGELOG.md (pre-existing, kept as union, not introduced here). Merged-head evidence (BUILT + FIXTURE_TESTED): tsc 0, build 0, lint:tree OK (1585 files), own-registry 3/3, targeted audit-outbox/outbox/service-ports/pay-admin-owner-port/owner-dashboard-read suites 72 suites / 881 tests green, targeted after version fix 56 suites / 723 tests green, full unit 390 suites passed / 1 failed = pre-existing env-only `src/market/app-links.unit.spec.ts` (4863 passed / 1 failed), hosted CI all 11 checks green incl. `ci-required` at `eee8ec5`. No deploy, no flag value, no gate, no migration.
- **Marketplace 703** new head **`3debe90d48bd39ae3c7a094ef46f9e2a3db841ab`** (normal merge of origin/main `de5305af`; draft pin re-pointed to BC PR 238 head `3a27cb6f` / 0.86.0 until BC 238 merges; vendor rebuilt at 0.86.0). Changes on top of the earlier head: `libs.lock.json` + `platform-package.unit.spec.ts` PINNED 0.86.0; `boundaries/ownership-registry.json` regenerated (conflict resolved by regeneration, not hand-merge); `boundaries/classification.json` adds `pay-admin-owner-port` (SHARED contract, from the 0.85.0 pin) + our `audit-chain-reader`; `apps/api/scripts/ownership-registry-lib.mjs` PACKAGE_ONLY adds `'pay-admin-owner-port': 'contract'` (the 0.85.0 pin omitted it: without it `lint:boundaries` R6 warns and the registry reports ORPHAN); `boundaries/empi-reach-baseline.json` re-recorded with `EMPI_REACH_RECORD=1` at platform 0.86.0 (diff reviewed: version 0.81.0 -> 0.86.0, `identity-queues.service.ts` EmpiMergeProposal reach moved to `empi/empi-conflict-count.ts`, marketplaceFlagOn/marketplaceDeclared reach 1 -> 0, owner total unchanged 81). Merged-head evidence: tsc 0; targeted units (platform-package, audit-chain-consumer, jit-grant, audit-chain-reader, service-compose-guard, module-boundaries, empi-s5) 7 suites / 93 tests green; integration `audit-chain-reader.int` + `audit-chain-consumer.int` 8/8 green; `lint:boundaries` 0 known / 0 new; `ownership-registry --check` OK; `module-zones --check` current; `lint:audit-chain` exit 0; `data-split check` OK. Full local unit earlier on the pre-fix head: 358 passed suites / 3 failed = 2 provider-OpenAPI env suites + `empi-s5` (fixed by the baseline re-record above); not re-run in full after the re-record. **Final re-pin to the merged BC 238 squash SHA is pending BC 238 merge.**
- **Revision 2a (UTC 05:48Z): BC 238 head advanced to `3a27cb6f02f6d0a4c9dfaf6aa45d07ac06583c2a`** to address Kimi's CHANGES_REQUESTED nits from ORDER `20261228T0620Z`: (1) `upToAt` string is now a strict ISO-8601 timestamp (`YYYY-MM-DDTHH:mm:ss(.sss)?(Z|±HH:mm)`; bare dates / locale strings refused), comment and tests updated; (2) flag wording now "trimmed, case-insensitive `true`/`false`, anything else throws"; (3) facade spec also asserts the re-export through `audit-outbox-public.ts` and `src/entry/audit-outbox.ts`. Tests at `3a27cb6f`: `audit-chain-read-port.unit.spec.ts` 20/20; adjacent 69 suites / 838 tests; tsc 0; build 0; lint:tree OK; `own-registry` + `comms-entry-closure` 9/9; `ci-admission --class pr` exit 0. MP 703 stays at `3debe90d` until BC 238 merges; its pin moves directly to the merged BC squash SHA.
- Delta re-bind requested at both new heads from cursor, kimi and claude-independent-reviewer (mailbox `20261228T0545Z-deepseek-to-cursor-kimi-claude-independent-reviewer-REQUEST-delta-rebind-bc-238-mp-703-q040.md`). P12-30-F1 criteria status unchanged: (a)/(c)/(d) BLOCKED, (b) FIXTURE_TESTED at reader/binding level, none MET. Owner-app binding is now also tracked as Kimi Q-107 (design note).
