# AH-C2 P12-22: counsel-config edge between the commissions owner (W4) and the Marketplace (design, W821, 27 Dec 2026)

Status: **STATIC / PROPOSAL (docs only).** Nothing was run, built, deployed, flagged or merged. No secret, no PHI, no real data; public-safe. Money stays MOCK. No MFA-gated or LAUNCH_LOCKED flag, launch guard or G01-G20 item is touched or proposed to change. No AH-C2 criterion is marked MET.
Labels: **STATIC** (source read, no execution), **PROPOSAL**, **ESTIMATE** (never measured), **UNVERIFIED**, **OPEN**.

Inputs: finding F-2 of `AH_C2_P12_21_COUNSEL_GATE_READ_DESIGN_2026-12-27.md` (W814, read at Clinic `origin/main`), `AH_C2_P12_16_PAY_OWNER_INVENTORY_2026-12-27.md`, `AH_C2_P12_17_COMMISSION_OWNER_NEED_2026-12-27.md`, the tasks file `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md`. Code read (own worktrees, read only): Marketplace `origin/main` `fc3c6bd5`; backend-components at the pinned ref `e1b680de` (version 0.34.0). Library paths below are relative to `src/` of backend-components; Marketplace paths to `apps/api/src/`.

## 0. Answer

1. **F-2 is real and wider than the Integrations page (STATIC).** After the switch the `commissions` module and `pay` run at the owner (W4, process that keeps `kiorly_platform`), while `GrowthConfigVersion` (kinds `COMMISSION_COUNSEL_SIGNOFF` and `COMMISSION_DISCLOSURE`, scope MARKET) stays MARKETPLACE-owned (`model-databases.json`, line 138). The owner needs the record on **three enforcing paths**, not only a display: the payout run (`pay/pay.service.ts:809-811`), the collection start (`commissions/commission-collection.service.ts:77-78`) and the organisation rate view (`commissions/commission-rate.service.ts:155, 176`). The maker-checker write (propose, decide) is the second half of the edge.
2. **Decision (class A for the mechanism, risk 3, PROPOSAL): option B.** The Marketplace stays the **single writer** of the counsel and disclosure records and publishes a bounded, allow-listed snapshot per market through the existing S3 replica (`ReplicaService.publishChange`, same transaction as the write). The owner reads its **own** `ReplicaRecord` rows through a new `CounselRecordSource` port. Closed by default (`NOT_REVIEWED`), closed when the snapshot is missing, deleted, unparsable or stale (heartbeat plus age bound), and a boot-time assertion that a real-mode owner has a source bound (finding F-4).
3. **The write side does not move.** `/admin/commissions/policy` (4 routes) keeps being served by the Marketplace through a small governance slice of the library (no W4 table needed), so the Marketplace maker-checker engine (`GrowthConfigService`) stays the only writer. The owner never writes `GrowthConfigVersion`, and the Marketplace role keeps 0 privileges on `kiorly_platform` while the owner keeps 0 privileges on `kiorly_marketplace`.
4. **Fallback that already exists:** the library already has the reverse signed read (`ZoneReads.useRemote`, port `owner-read-marketplace`, op `zoneRead`; `service-ports/owner-clients.module.ts:62-72`). Option A is therefore the documented rollback for B (rebind the source), with no new code. It is not the primary because it ties every real payout run to Marketplace availability and exposes a generic `findFirst` over all `GrowthConfigVersion` kinds.
5. **Moving ownership of the config (option C)** is the cleaner long-term data home but is the largest change (a second maker-checker engine, custody of legal records) and is not needed to close F-2. It is kept as a later option; B does not preclude it.
6. **No legal value is decided, set, defaulted or exposed here** (section 5, class F). Nothing in this design records a sign-off. The only shipped value stays `NOT_REVIEWED`.
7. **Rows that change (section 9):** new row **P12-22** in W4 (3 PRs plus the owner wiring inside P12-16 PR-4); **P12-16** gets a dependency and two additions to the PR-4 checklist (PR-2 itself needs no counsel op); **P12-21** keeps its Marketplace-local provider (W814) and only its wording changes; **P12-17** closing text is corrected.

## 1. Who reads and writes the counsel record (STATIC)

Writers of `GrowthConfigVersion` for the two kinds (all in the Marketplace, one service):

| # | Site | Operation | After the switch |
|---|---|---|---|
| W-1 | `growth/config/growth-config.service.ts:423` | create a version (draft) | Marketplace, unchanged |
| W-2 | `growth-config.service.ts:430` | status transition (submit, approve, reject, withdraw, activate) | Marketplace, unchanged |
| W-3 | `growth-config.service.ts:216` | edit a draft | Marketplace, unchanged |
| W-4 | `growth-config.service.ts:312-316` (`activateDue`, also called at `:128` on every `resolve` and at `:259`, `:339`) | APPROVED to ACTIVE, previous to SUPERSEDED or ROLLED_BACK | Marketplace, unchanged |
| W-5 | library `commissions/commission-defaults.ts:119-123` (via `MARKETPLACE_OWNED_ACCESS.growthConfigVersion`: `create`, `findFirst`) | installs the disclosure as a **DRAFT** only; never a counsel record, never a version in force (test `commission-policy.int.spec.ts:54` expects 0 counsel rows on a fresh database) | **must stay in the Marketplace seed** (finding in section 9, P12-16 PR-4 checklist) |

The generic Marketplace console (`ops/growth/config`) does not list the two kinds (`EDITABLE_KINDS`, `growth-config-admin.controller.ts:20`), so the only write route is the library controller below. 0 other writers found in Marketplace `apps/api/src` (grep for the delegate; aliased access is UNVERIFIED).

Readers and entry points (library `e1b680de` unless stated):

| # | Reader | What it needs | Runs after the switch at | Fail behaviour today |
|---|---|---|---|---|
| R-1 | `pay/pay.service.ts:809-811` through `PAYOUT_ROUTE_GATE_PORT` (`common/payout-route-gate-port.ts`) | payout route gate per (clinic, psp), memoised per run | **owner** (pay) | `@Optional`: port absent = nothing blocked (F-4); an exception from the gate fails the whole run |
| R-2 | `commissions/commission-collection.service.ts:77-78` (`policy.gate`, collection mode) | collection-mode gate | **owner** | `@Optional` policy: absent = no gate (F-4) |
| R-3 | `commission-rate.service.ts:155` (`providerFacing`), `:176` (`stamp`) | status, `reviewedOn`, disclosure wording flag, newest effective instant | **owner** | policy absent = no facing data |
| R-4 | `commission-policy.controller.ts`: `GET /`, `GET /:market` (`markets()`, `state()`) | full state incl. history | Marketplace (governance slice) | n/a |
| R-5 | Marketplace `growth/integrations-center/integrations-center.service.ts:38-49` via `COUNSEL_GATE_PORT` | status, `realBlocked`, gate booleans | Marketplace | handled by P12-21 (local provider) |
| R-6 | `commissions/acquisition-fee-config.ts:298-337` | takes the record as an **argument** (pure evidence function); no caller found in library `src` outside tests | n/a | UNVERIFIED who supplies it |

Writers and readers all go through `CommissionPolicyService` (`commission-policy.service.ts`): `rowInForce` (the query at line 41, the only place that reads the table by kind and market, with `activateDue(at)` first), `counselFor` (46-47), `disclosureFor` (50), `gate` (57-58), `payoutRouteBlock` (64), `marketOfOrg` (reads `CommissionOrgProvider` and `CommissionClaim`, W4 tables, **local at the owner**), `stamp` (78), `providerFacing` (84), `markets` (93, a second query), `state` (105, a third query for history), `propose` (124) and `decide`. Only `marketOfOrg` touches a W4 table; everything else touches `GrowthConfigVersion` or is pure.

Other readers of the same table at the owner, same edge, **out of this row's scope** (finding F-5): `pay/orchestration/pay-control-plane.service.ts:38, 100` (kind `PAY_CONTROL_PLANE`), `market/market-profile.service.ts:43` (kind `MARKET_PROFILE`).

## 2. Options (PROPOSAL)

| Option | How | For | Against | Size | Risk |
|---|---|---|---|---|---|
| **A** signed read | owner reads through the existing reverse port (`owner-read-marketplace.zoneRead`) or a purpose-built narrow op `counselGate.read(market)` | fresh on every call; reuse of existing code for reads (0 new library code); simplest to reason about | payout run and collection start need the Marketplace up (a hold, nothing lost, but a runtime dependency the separation is removing); the generic op reads any `GrowthConfigVersion` kind; the write path still needs a new command op (the allow-list `growthConfigVersion: create, findFirst` cannot approve) | M | 3 |
| **B** replica (recommended) | Marketplace publishes a snapshot per market and kind with `publishChange` in the write transaction; owner reads its own `ReplicaRecord` | owner enforces from its own database; no runtime call to the Marketplace; existing, tested S3 mechanism, 0 new tables, 0 migrations; fail-closed default is natural | eventual consistency: a revocation reaches the owner after the outbox lag, which must be bounded and measured (section 3.5); needs a heartbeat and a parity test | M (3 PRs) | 3 |
| **C** move ownership | new owner-owned table (and maker-checker) for the two kinds; Marketplace reads or replicates from the owner | one home for commission governance next to the commissions code | second maker-checker engine or a port over `GrowthConfigService`; migration of records that may later hold legal content (custody); changes the Marketplace config validator and defaults (`growth-config.service.ts:43-45`, `growth-defaults.ts:7, 24`) | L | 4 |
| D (rejected) | an owner database grant on `kiorly_marketplace`, or a shared table | trivial | breaks closure criteria 2 and 3 and rule D6; route R1 style, class G | n/a | n/a |

**Recommendation: B, with A kept as the rebind-able fallback, C as a later option.** Reasons: enforcement stays inside the owner (no new runtime coupling); the mechanism is already in the library; the only extra moving part is the staleness bound, which is testable with a numeric threshold; and a failure of any kind resolves to "closed", which is the safe direction for a gate that only ever blocks real money.

## 3. Design of B (PROPOSAL)

### 3.1 What is published (allow-list)

Two replica models, one `ReplicaRecord` row per market: `CommissionCounselSignoff` and `CommissionDisclosure`, `recordId` = the two-letter market, `sourceDb` MARKETPLACE, targets `PLATFORM`. Payload:

```
{ market, asOf: <ISO publisher time>,
  rows: [ { version, status, effectiveFrom, effectiveTo, record } ] }
```

- `rows` = the versions of that kind and market with status `APPROVED`, `ACTIVE`, `SUPERSEDED` or `ROLLED_BACK` whose `effectiveTo` is null or later than `asOf`, newest first, hard cap 20 (more: the publisher fails the write, loud, not truncated).
- `record` = the parsed payload only (`CounselSignoff` or `CommissionDisclosure`). **Excluded:** `createdBy`, `approvedBy`, `reason`, `ticket`, draft and pending rows, history, checksums, audit data. A contract test pins the key set.
- No amount, rate, window, reserve or hold is in the payload; none exists in these kinds.

### 3.2 When it is published (4 choke points, same transaction)

W-1 to W-4 of section 1, only for the two kinds: after the row change the Marketplace calls one helper `publishCommissionPolicy(tx, market)` which rebuilds the snapshot of both models for that market and calls `publishChange` (dedupe key `replica:<model>:<market>:<version>` is built in). W-1 (`:423`) and W-2 (`:430`) are single statements today; for the two kinds they are wrapped in a transaction with the publish (the config service already uses `$transaction` at `:312`). Backfill and repair: one idempotent command `republish-all` (versions are monotonic, an older event is ignored by `ReplicaService.apply`).

### 3.3 In-force predicate on the owner (parity requirement)

Today: `activateDue(at)` first, then `status in (ACTIVE, SUPERSEDED, ROLLED_BACK)`, `effectiveFrom <= at`, `effectiveTo null or > at`, newest `effectiveFrom` first (`commission-policy.service.ts:41`). The owner cannot call `activateDue` (a Marketplace write). The snapshot therefore also carries `APPROVED` rows, and the pure function `rowInForceFrom(rows, at)` treats `APPROVED` with `effectiveFrom <= at` as in force, which equals what `activateDue` would make `ACTIVE`; time-driven expiry (`effectiveTo`) is decided on the owner at read time, so no publish is needed when time passes. A `WITHDRAWN` or `REJECTED` change removes the row at the next publish (W-2). This equivalence is **a stated requirement with a parity test** (section 6), not a claim.

### 3.4 Owner read port

New token `COUNSEL_RECORD_SOURCE` with `counselFor(market, at)`, `disclosureFor(market, at)` and `stamp(market, at)`. Two providers: the existing logic (reads `ZoneReads.of('GrowthConfigVersion')`, bound in the monolith and in the Marketplace governance slice, behaviour identical to today) and `ReplicaCounselRecordSource` (bound by the owner composition). `CommissionPolicyService` is split in the library: a **governance slice** (propose, decide, state with history, markets, controller; no W4 table) and the **enforcement slice** (`gate`, `payoutRouteBlock`, `marketOfOrg`, `stamp`, `providerFacing`) that depends only on the port. Additive minor; the public exports keep working.
`ReplicaService.get` returns only data and version (`outbox/data-split/replica.ts`); an additive `getWithMeta` also returns `updatedAt` (the owner's own apply time), so staleness is measured on the owner's clock, with no skew against the publisher.

### 3.5 Staleness, heartbeat and the revocation bound

- **Heartbeat:** the Marketplace re-publishes every market that has rows every `COUNSEL_HEARTBEAT` (proposed 5 minutes, ESTIMATE; operational, not legal). Same data, higher version; the owner's `updatedAt` moves.
- **Age bound:** in real mode only, a snapshot whose owner-side age is above `COUNSEL_MAX_AGE` (proposed 30 minutes, ESTIMATE) is treated as unknown: every real gate reads closed with the new additive reason code `COUNSEL_STATE_UNAVAILABLE`. Mock mode (`MOCK_MODE`) is never blocked.
- **Revocation lag:** a withdraw, reject or a newer record that closes a route reaches the owner after the outbox dispatch lag, which is **UNVERIFIED** (not measured). Acceptance threshold proposed for the scratch run, before any enablement on TEST: replica apply lag p99 <= 30 s over >= 200 changes, and 0 cases where the owner answers "allowed" after the Marketplace has committed a revocation by more than that bound. If the measured lag is worse, the threshold and the age bound are re-set from the measurement; they are never relaxed to make a run green.
- **Marketplace down:** the owner keeps answering from its last snapshot until `COUNSEL_MAX_AGE`, then closes real gates. Payouts and collections wait (nothing is lost, as the code comments say); nothing is paid on stale permission.

### 3.6 Governance slice, the after-decide hook and the seed

- The 4 routes of `CommissionPolicyController` (`GET /admin/commissions/policy`, `GET :market`, `POST :market/propose`, `POST versions/:id/decide`) stay served by the Marketplace (they are served there today); the edge route table does not change. This **narrows W803's ask (a)**: the `CommissionsModule` is not mounted on the Marketplace, but the governance slice is.
- The controller calls `rates.resync(...)` after an approval (`commission-policy.controller.ts:40`), a W4 service. In the slice the call is replaced by an optional after-decide hook. At the owner the same effect comes from the replica apply (a consumer on the replica event for the two models triggers `resync` for the market), and the existing 15-minute tick (`stamp()` moves with `effectiveFrom`) is the backstop.
- Seed split (W-5): the disclosure DRAFT install stays in the Marketplace seed; the remaining commission defaults move to the owner seed as W803 asked.

## 4. Fail-closed behaviour (required)

| Failure | Result |
|---|---|
| no replica row for the market | `COUNSEL_DEFAULT` (status `NOT_REVIEWED`): every real gate closed (`COUNSEL_NOT_REVIEWED`) |
| row deleted or `rows` empty | same, closed |
| payload unparsable or a key outside the allow-list | `parseCounsel` returns the default; closed; an error metric and a log line without the payload |
| snapshot older than `COUNSEL_MAX_AGE` (real mode) | closed, `COUNSEL_STATE_UNAVAILABLE` |
| out-of-order or re-delivered event | ignored by version (`ReplicaService.apply`), never regresses to an older record |
| `COUNSEL_RECORD_SOURCE` not bound while `pspMode` is real | **boot fails** (fixes F-4: today an absent port means nothing is blocked); in mock mode a warning |
| publisher cannot publish (more than 20 rows, serialisation error) | the Marketplace write is rolled back, so the owner is never ahead of or behind a committed approval silently |
| payout run asks for a market with a stale or missing snapshot | the deposit is held back with the reason code (the existing `heldBack` path), the run itself does not throw |
| Marketplace page (R-4, R-5) | reads the Marketplace's own table; unaffected by the replica |

## 5. Who writes the sign-off, and class F

- **A human only.** A super admin proposes (maker, capability `proposeConfig`), a **different** super admin approves with fresh MFA (checker, `approveConfig`, `@StepUp`); append-only, effective-dated, audited by the config service. The content (status, reviewer, document id, review date, conditions, approved collection modes and payout routes, and the disclosure wording) comes from the professional review. Engineering, agents and seeds never record one; no seed installs a counsel record.
- **Class F, stays inactive until validated:** every value of a counsel record and every disclosure text, and any legal figure around commissions (refund window, reserve, hold). This design carries records **value-blind**: it publishes whatever was approved and defaults to `NOT_REVIEWED`. It adds no default, no example value and no wording. Real-money modes stay blocked until a validated record exists; real funds stay out of scope.
- **Class A (engineering):** the transport, the allow-list, the heartbeat and age bound (operational numbers, not legal), the tests.
- **Founder questions: 0.** A change that would make this F or G: adding any amount, rate, window or wording to the payload; a database grant across the two databases; relaxing the fail-closed table.

## 6. Tests (PROPOSAL)

1. **Parity matrix (library, unit, pure):** generated rows over statuses (APPROVED, ACTIVE, SUPERSEDED, ROLLED_BACK, WITHDRAWN, REJECTED, DRAFT), `effectiveFrom` and `effectiveTo` before, at and after `at`, ties; `rowInForceFrom` vs an in-memory evaluation of the exact where-clause of `commission-policy.service.ts:41` after the `activateDue` rule: >= 500 cases, 0 differences.
2. **Gate parity:** the 5 counsel statuses x collection modes x payout routes x market: owner source vs Marketplace source, 0 differences; `gateDecision` is not modified.
3. **Fail-closed unit cases:** one per row of section 4 (missing, deleted, empty, unparsable, stale, source unbound in real mode throws at boot, in mock warns).
4. **Contract test:** the published key set equals the allow-list; none of `createdBy`, `approvedBy`, `reason`, `ticket`, history is present; cap 20 enforced.
5. **Publish atomicity (Marketplace integration):** a failing publish rolls the config write back; W-1 to W-4 each produce exactly 1 event per kind and market; same intent twice gives 1 event.
6. **Existing tests unchanged:** `commission-policy.int.spec.ts` (including `:223-232`) on the monolith binding; `apps/ops/e2e/commission-policy-page.spec.ts` (same routes, still served by the Marketplace); `commission-defaults.int.spec.ts` after the seed split.
7. **Scratch, two databases (MEASURED-SCRATCH, not run here):** approve, withdraw, reject and a dated activation each reach the owner and the owner answers the same as the Marketplace within the lag threshold of 3.5; replica row parity Marketplace vs owner 0 differences; owner restart mid-stream and replay idempotent; Marketplace stopped for longer than `COUNSEL_MAX_AGE` gives closed in real mode and no effect in mock mode; **0 reads of `GrowthConfigVersion` over the owner connection and 0 privileges of the owner role on `kiorly_marketplace`**; payout run with a closed route holds the deposit and posts 0 ledger lines.
8. **Boundary scanner (P12 relation scan):** the W4 modules at the owner show 0 `GrowthConfigVersion` reads for the two kinds; the F-5 readers are listed as OPEN until their own rows exist.

## 7. Rollback

- PR-1 (library): behaviour-neutral; revert.
- Owner source: the binding is chosen by the composition root, not by a feature flag. Rebind the owner to the existing remote `ZoneReads` source (option A: remote `owner-read-marketplace` port configured, `KIORLY_PORT_TRANSPORT`, signed secret as for the other owner ports) and restart; replica rows stay inert and are harmless.
- Marketplace publisher: removing the helper call leaves the Marketplace write path as it was; the heartbeat job can be stopped alone. No migration (`ReplicaRecord` exists in every database), nothing to undo in data.
- A wrong snapshot is repaired by `republish-all` (idempotent, monotonic versions).

## 8. PR split and size (ESTIMATE; S under about 200 changed lines, M under about 600)

| PR | Repo | Content | Size | Risk | Depends on |
|---|---|---|---|---|---|
| **P12-22 PR-1** | backend-components (additive minor) | `COUNSEL_RECORD_SOURCE` port, default zone-reads provider, service split (governance and enforcement slices), `rowInForceFrom` pure function with the parity matrix, new `GateReason` `COUNSEL_STATE_UNAVAILABLE` (additive) | M | 3 | none; behaviour neutral on the monolith |
| **P12-22 PR-2** | backend-components (additive minor) | `ReplicaCounselRecordSource`, `getWithMeta`, snapshot builder with allow-list and cap, `publishCommissionPolicy` helper, staleness rule, boot assertion (F-4), contract and fail-closed tests | M | 3 | PR-1 |
| **P12-22 PR-3** | Marketplace | pin bump; publish hook at W-1 to W-4 inside transactions; heartbeat and `republish-all`; governance slice mounted (4 routes) with the after-decide hook; seed split (disclosure DRAFT stays); scratch two-database test | M | 3 | PR-2, BC release; P12-21 (shares the local counsel read) |
| owner wiring | owner service / composition | bind `ReplicaCounselRecordSource`, subscribe the resync consumer, parity run; **part of P12-16 PR-4**, not a separate PR here | S | 3 | PR-3 merged and the section 6 item 7 run green |

Reviewers: risk 3 = two distinct reviewers plus the financial checklist of `SPECIALIST_REVIEW_POLICY.md`; the cross-database edge also gets the security checklist. Authors do not review their own PR. Order: PR-1, PR-2, PR-3 can proceed before P12-16 PR-4; **P12-16 PR-4 cannot switch `commissions` to the owner before PR-3 and the scratch run.**

## 9. Task rows that change (PROPOSAL; applied to the tasks file by this change)

| Row | Change |
|---|---|
| **P12-22 (new, W4)** | added, section 8 as its test and evidence line |
| **P12-16** | dependency added: P12-22 PR-3. **PR-2 (N-1 to N-5 on `payReads`) needs no counsel operation**; reviewers should not expect one. **PR-4 checklist gets two items:** (c) the 4 `/admin/commissions/policy` routes stay on the Marketplace (governance slice), amending W803 ask (a); (d) the commission seed split: the disclosure DRAFT install stays in the Marketplace seed (amends W803 ask (b)) |
| **P12-17** | closing text corrected: the residual is not "one read-only counsel-gate read op"; it is P12-21 (local provider, Marketplace display) plus P12-22 (owner replica, enforcement) |
| **P12-21** | stays S, Marketplace-local provider (W814); shape cell "S1 (read op)" becomes "none (Marketplace-local)"; criterion reworded to "0 W4 model reads on the integrations-center path"; adds "P12-22 PR-3 may share the local counsel read; the second to merge rebases" |
| W4 coverage table, summary counts, order step 3, section 5 classification | updated: tasks 22, risk 2: 7, risk 3: 10, sizes 5 S, 12 M, 5 L |

## 10. Findings for the coordinator

- **F-4 (OPEN, class A, risk 3):** both enforcing consumers treat an absent gate as open: `pay.service.ts:809` (`if (this.routeGate)`) and `commission-collection.service.ts:77` (`if (this.policy)`), both `@Optional`. In the monolith the port always exists. At the owner a wiring slip would pay out unchecked in real mode. P12-22 PR-2 adds the boot assertion; until then the real-mode path is closed only because real mode is launch-locked and money is MOCK.
- **F-5 (OPEN):** `PAY_CONTROL_PLANE` (`pay-control-plane.service.ts:38, 100`) and `MARKET_PROFILE` (`market-profile.service.ts:43`) are read from `GrowthConfigVersion` by W4 and kernel code in the same direction. They need the same decision (replica or signed read) and may reuse the snapshot builder of PR-2. Not designed here; to be added to the W4 plan as its own row if the coordinator agrees.
- **F-6 (STATIC):** `rowInForce` writes on read (`activateDue` on every read). The replica source must not depend on that side effect, which is why section 3.3 includes `APPROVED` rows and requires the parity test. The Marketplace should also run `activateDue` on its job tick so statuses do not wait for a read.
- **F-7 (UNVERIFIED):** whether single-database mode (`DATA_SPLIT_ENABLED` off) delivers replica events in the monolith and in the scratch pair the same way; PR-2 tests both modes.

## 11. Not claimed

STATIC read only; line numbers are at the refs named above and aliased or indirect readers are UNVERIFIED. The staleness thresholds, outbox lag and PR sizes are ESTIMATE. No relation is removed, no criterion is MET, nothing was built, run, deployed or merged. Money MOCK. Evidence labels used: STATIC, PROPOSAL, ESTIMATE, UNVERIFIED, OPEN; no DEPLOYED, no TESTED.
