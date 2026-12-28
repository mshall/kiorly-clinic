# P12-16 owner ops N-6 / N-7 and PR-4 owner composition: design note (Q-091, 28 Dec 2026)

Status: PROPOSAL (design plus red-first tests); D-1 to D-5 ruled by the coordinator (Q-118, section 8). Nothing here is DEPLOYED, VERIFIED or run on TEST. Money stays MOCK, every flag stays default OFF, 0 PSP credentials, 0 new platform credentials.

Related canonical docs: `_docs/separation/AH_C2_P12_16_PAY_OWNER_INVENTORY_2026-12-27.md` (sections 2.2 and 8, PR plan), `_docs/separation/AH_C2_REFUND_DESTINATION_CHOICE_OWNER_RECOMMENDATION_2026-12-27.md` (RC-6 via N-7), `_docs/separation/AH_C2_P12_17_COMMISSION_OWNER_NEED_2026-12-27.md`, `_docs/separation/AH_C2_COMMISSION_POLICY_SPLIT_AND_C2_PARITY_PLAN_2026-12-27.md` (C2 gate), `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` row P12-16.

Red-first test PRs (draft vehicles that never merge to main, section 8.2; review requested by the coordinator, not by this note):

| Repo | PR | Branch | Head | Content |
|---|---|---|---|---|
| backend-components | [#240](https://github.com/mshall/kiorly-backend-components/pull/240) | `cursor/q091-p12-16-owner-ops` | `1c483d14f1c39c06fe5b278a117e2d02609c8793` | `src/pay/pay-reads-n6-n7.unit.spec.ts` (8 `it.failing`, each with a flip-to-`it` condition naming PR-3 and an expiry), `own.json` row |
| Marketplace | [#706](https://github.com/mshall/kiorly-marketplace/pull/706) | `cursor/q091-p12-16-owner-ops` | `a4795b39d2075a873d87d5ca49b5e9ac3d551353` | `apps/api/src/service-profile/commissions-s5.unit.spec.ts` (1 `it` guard, 4 `it.failing`, each with a flip-to-`it` condition naming PR-4 and an expiry) |

Code references are at backend-components `origin/main` `8b46300` (0.83.0) and Marketplace `origin/main` `bc2f8d0a`, read with `git show` / `git grep` (CODE-READ) unless labelled MEASURED. The D-3 measurement and the M-2/M-3 predicates were re-read at Marketplace `origin/main` `de5305af` (lines unchanged); N-6/N-7 were re-checked absent at backend-components `origin/main` `b81b722` (0.85.0).

## 1. Scope and non-goals

In scope:

- **PR-3 (backend-components):** two read operations on the existing `payReads` owner handle: N-6 `bookingsWithCaptured` and N-7 `refundFactsByIds`. They replace the Marketplace raw SQL M-2, M-3 (N-6) and RC-6 of M-4 (N-7) from inventory section 2.2.
- **PR-4 composition part (Marketplace):** stop mounting `CommissionsModule` on the Marketplace business role behind a default-OFF S5 exclusion slot, keep the 4 `admin/commissions/policy` governance routes on the Marketplace, and define what the owner process must mount (`CommissionsOwnerRuntimeModule` plus a `COUNSEL_RECORD_SOURCE` REPLICA binding).

Non-goals:

- No PSP, no real funds, no merchant of record, no refund window, reserve, hold, fee, VAT or commission value. Commission values and tax stay class F, INACTIVE.
- No flag turned ON, no TEST window, no deploy, no gate change, no allowlist or pin growth.
- PR-4's caller rewiring C-1 to C-8, the M-1 fallback removal and the I-7 sagas (inventory section 8) are not designed here; only the N-6/N-7 call sites and the commission composition are.
- PR-5 (pay controllers unmounted on the Marketplace) and the T3 routing answer are not decided here.
- No edit to files claimed by other rows (section 9).

## 2. Current state (CODE-READ unless labelled)

### 2.1 Owner read handle

- `src/pay/pay-reads.handle.ts:8` `PAY_READS_MAX_IDS = 200`; the bound is enforced per op, for example `:87`, `:100`, `:123` (`PAY_READS_TOO_MANY_IDS`).
- `src/common/ports/owner-port-catalogue.ts:302-304`: `payReads` is zone `PROVIDER`; `read` lists the N-1 to N-5 ops and the earlier reads; `wire` has only `claimSub` (the one command, keyed by subject, booking and payment).
- N-6 and N-7 do not exist: `git grep -E 'bookingsWithCaptured|refundFactsByIds' origin/main -- src` returns 0 files (MEASURED, 0.83.0).

### 2.2 Marketplace raw SQL to replace

| Id | Site | Predicate | After the split |
|---|---|---|---|
| M-2 | `apps/api/src/growth/rewards/reward-expiry.job.ts:71-76` | `RewardLedgerEntry` RESERVE rows older than 15 minutes whose booking has no `PaymentIntent` in `CAPTURED`, `PARTIALLY_REFUNDED`, `REFUNDED` (`:73`), AND (the `BookingIntent` is in `CANCELLED`, `EXPIRED`, `NO_SHOW`, `COMPLETED` (`:74`) OR the booking has no `CREATED` intent (`:75`)); `LIMIT 500` (`:76`); then `:78` `redemption.releaseForBooking(bookingId, 'STALE_RESERVATION')` | N-6 (both `PaymentIntent` halves) |
| M-3 | `apps/api/src/growth/corporate/corporate-benefit.service.ts:129-134` | `CorporateBenefitEntry` RESERVE rows older than 15 minutes whose booking has no `PaymentIntent` in the captured family (`:131`), AND (the `BookingIntent` is in `CANCELLED`, `EXPIRED`, `NO_SHOW`, `COMPLETED` (`:132`) OR the entry itself is older than 24 hours (`:133`)); `LIMIT 500` (`:134`). Unlike M-2 there is no `CREATED` half | N-6 (`captured` only) |
| M-4 RC-6 | `apps/api/src/growth/rewards/reward-reconcile.job.ts:64-66` | `SUM(Refund.amountMinor)` over `RefundDestinationChoice.choice = 'CREDIT'` and `Refund.status = 'CREDITED'` against the issued `REFUND_CREDIT` total | N-7 |
| M-4 RC-4 | `apps/api/src/growth/rewards/reward-reconcile.job.ts:55-57` | every `PaymentIntent` with `rewardMinor > 0`, compared with `RESTORED:<paymentId>` lots; the `REFUNDED` branch reads `PaymentIntent.status` | D-3 ruled option (b), measurement in section 8.1 |

Both M-2 and M-3 also read `BookingIntent` status, which lives on the PROVIDER database (`table-database-map.json` `BookingIntent` db `PROVIDER`, basis override; MEASURED at `de5305af`). That half is not a payment fact and is outside N-6: the implementing PR answers it through the Marketplace's existing booking-intent reads (for example `BOOKING_INTENT_READS`, `service-bootstrap.ts` route options), not through `payReads`.

### 2.3 Commission composition

- backend-components `src/commissions/commissions.module.ts:23` `@Global()` `CommissionsModule`; `:30` binds `PAYOUT_ROUTE_GATE_PORT` over `CommissionPolicyService.payoutRouteBlock`.
- `src/commissions/commissions-core.module.ts:31` binds `COMMISSION_NETTING_PORT` to `CommissionCollectionService`; `:25` says the gate ports and `COUNSEL_RECORD_SOURCE` are bound per entry module.
- `src/commissions/commissions-owner-runtime.module.ts:26-29` binds `PAYOUT_ROUTE_GATE_PORT` and `COLLECTION_GATE_PORT` over `OwnerCounselGateService` and exports them; `:17` requires `COUNSEL_RECORD_SOURCE` from a `@Global()` host; `:31` the class is not `@Global()`.
- `src/commissions/commission-policy-governance.module.ts:19` `CommissionPolicyGovernanceModule` (the 4 `admin/commissions/policy` routes; the 4-route count is from the Slice A design and the module's controller, CODE-READ, not asserted by the Marketplace spec because the compose guard pins every `Reflect` use).
- `src/finance-documents/finance-documents.module.ts:8` imports `CommissionsModule` and `PayModule`.
- Pay engine consumers: `src/pay/pay-payouts.service.ts:36` takes `COMMISSION_NETTING_PORT` as `@Optional()`; `:101` skips the release when it is absent. `src/pay/pay.service.ts:85` `assertCounselBoot` (real mode); `:806` `payoutGateRefusal` (real mode only); `:817` the route gate is consulted only when bound; `:843` netting is applied only when bound.
- `src/common/counsel-source-binding.ts:13` expected source kinds `['REPLICA']`; `:52` `assertCounselBoot`; `:64` `payoutGateRefusal`.

### 2.4 Marketplace composition

- `apps/api/src/app.module.ts:76` imports `CommissionsModule`; `:113` mounts it among the roots, plus `CounselSourceModule.register()` (`:95` import).
- `apps/api/src/counsel-source/counsel-source.ts:16` flag `COUNSEL_RECORD_SOURCE_REPLICA`; `counsel-source.module.ts:7-12` inert unless the flag is exactly `true`.
- `apps/api/src/service-exclusions/*`: 7 slots before Q-065, plus `empi` after MP #705; slot pattern `slotActive(env, FLAG)`, declared view forces every slot (OpenAPI export).
- `libs.lock.json:7` pins backend-components `0.81.0`. N-1 to N-5 shipped in 0.82.0 (bc 233); PR-3 adds one more minor.
- C2 parity test exists at `apps/api/test/counsel-publisher.int.spec.ts:171` (`PARITY (C2)`), not re-run here (UNVERIFIED).

## 3. N-6 and N-7 (PR-3, backend-components, additive minor)

### 3.1 Port contract shape

Both ops are reads on `payReads` (catalogue `read` list), fact-only, bounded, no business key, no new port and no new credential. They are served by the owner's `PayReadsHandle` and travel over the existing signed `payReads` handle.

```ts
// N-6
bookingsWithCaptured(input: { bookingIds: string[] }): Promise<{ captured: string[]; created: string[] }>;
// captured: booking ids with a PaymentIntent in CAPTURED | PARTIALLY_REFUNDED | REFUNDED
// created:  booking ids with a PaymentIntent in CREATED
// sorted, deduplicated; unknown and non-string ids absent; no amount, subject, PSP or card field

// N-7
refundFactsByIds(input: { refundIds: string[] }): Promise<{ items: RefundFact[] }>;
type RefundFact = { id: string; paymentId: string; amountMinor: number; status: string; createdAt: string; settledAt: string | null; failedAt: string | null };
// id, paymentId, integer amountMinor and status are asserted in #240
// date format (pinned): every date is an ISO 8601 UTC string with milliseconds and a `Z` suffix, exactly `Date.prototype.toISOString()`
//   (`YYYY-MM-DDTHH:mm:ss.sssZ`); an unset date is `null`, never omitted; no epoch numbers, no local offsets. PR-3 adds a plain `it` asserting this.
// reason, idempotencyKey, pspRefundRef, failureCode, sub, checkoutUrl never leave the owner
```

Bounds: at most `PAY_READS_MAX_IDS` (200) ids per call, else `400 PAY_READS_TOO_MANY_IDS`; empty input answers empty without a query. Owner unavailable over the port: the existing typed 503 of the signed port (no new error shape).

N-6 cannot enumerate candidates: its input is a list of booking ids. Callers first enumerate candidate booking ids locally from their own Marketplace tables (M-2: `RewardLedgerEntry` RESERVE rows; M-3: `CorporateBenefitEntry` RESERVE rows; each with its age predicate, up to 500 per run, `:76` and `:134`), then call N-6 in chunks of at most 200 ids (up to 3 calls per run), and evaluate the `PaymentIntent` halves locally: "no captured-family intent" is "not in `captured`", and M-2's "no `CREATED` intent" is "not in `created`".

### 3.2 Money-path requirements (workspace rule)

N-6 and N-7 are reads. They take no idempotency key, emit no outbox event and write no ledger entry; a repeat answers the same with 0 writes (asserted). The money writes they feed already carry those:

| Write fed by the read | Idempotency | Ledger | Outbox / audit | Change |
|---|---|---|---|---|
| `redemption.releaseForBooking(bookingId, 'STALE_RESERVATION')` (M-2) | existing per-booking release key | existing `RewardLedgerEntry` | existing | none; candidates still come from the local table, N-6 only answers which of them have a captured or created intent |
| corporate benefit release (M-3) | existing | existing `CorporateBenefitEntry` | existing | none |
| reconcile RC-6 (M-4) | n/a (check only) | reads `RewardLedgerEntry` | existing `growth.reward_reconcile_failed` audit | the comparison side comes from N-7 |

Fail closed: if N-6 is unavailable (typed 503) the job releases 0 holds in that run and logs a count, never a booking id or subject; it never treats "no answer" as "not captured". If N-7 is unavailable, RC-6 reports `ok: false` with reason owner-unavailable, never a pass.

Integer minor units only: `amountMinor` is an integer (asserted); `Refund` has no currency column, so RC-6 compares in the payment's currency as today (no conversion added).

### 3.3 Reconciliation and property tests (in backend-components PR #240, red)

- N-6 parity property: for every one of the 32 status subsets per booking, membership in `captured` and `created` equals the legacy `NOT EXISTS` predicates (MEASURED on the throwaway implementation: 28 captured masks, 16 created masks).
- N-7 RC-6 parity: on a 40-refund matrix the `CREDITED` total over the op equals the legacy `Refund JOIN RefundDestinationChoice` sum.
- Shape, bounds, replay (0 writes) for both, and the catalogue keeps `claimSub` as the only command.

The Marketplace side adds (PR-4, not in this slice): a DB-backed parity test per replaced query, old SQL against the op on the same rows, 0 differences, before the raw SQL is deleted.

### 3.4 MOCK provider

No PSP is involved: the ops read the owner's own `PaymentIntent` and `Refund` rows. Tests use a read-only fake database whose every write is denied.

## 4. PR-4 owner composition

### 4.1 Marketplace business role (S5 slot, default OFF)

Proposed slot `service-exclusions/commissions.ts`, flag `SERVICE_EXCLUSIONS_COMMISSIONS_OWNER` (PROPOSAL, pattern `SERVICE_EXCLUSIONS_<RELATION>_OWNER`), following P12-04 `policy.ts` and P12-28-E `empi.ts`:

- Flag OFF (default): no entry; composition unchanged.
- Flag ON or declared view: one entry `{ module: 'CommissionsModule', servedBy: 'platform', reason: 'P12-16 S5: ...' }`; `CommissionPolicyGovernanceModule` is added to the service extras so the 4 governance routes stay on the Marketplace (Slice A modules are mutually exclusive: never both).
- D-2 (ruled option a): `FinanceDocumentsModule` imports `CommissionsModule` (section 2.3), and the platform's compose-time validation refuses excluding a root that a mounted module still imports (MEASURED: "root exclusion refused: CommissionsModule is still imported by FinanceDocumentsModule"). PR-4 moves the commission invoice reads behind a port (one additive op) and drops the import; rollback is reverting the import to local.
- D-1 (ruled option a), fail closed: the served slot is refused unless `PAY_OWNER_PORT_REMOTE=true`, because with `PayModule` local the Pay engine would lose commission netting silently (`pay-payouts.service.ts:101`) and, in mock mode, the payout route gate (`pay.service.ts:817`). The flag name stays a PROPOSAL until PR-4 review; turning it ON is founder-only.
- Ordering: PR-4 lands after backend-components PR 241 (Q-043 pay-admin owner port; MERGED as `9af12f89`, 0.85.0, so this precondition is met), because once `CommissionsModule` leaves the Marketplace the commission-rule reads go through that PR's client and owner modules. Both PRs also bump the package version and add `CHANGELOG.md` and `own.json` lines, so the merge queue orders them.
- Edge: the commission runtime routes (P12-17 counted 5 controllers, about 45 routes; ESTIMATE, the exact list comes from the declared-view OpenAPI diff) leave the declared OpenAPI view; the edge must route them to the owner (`kernelOwnerRules` rows, P12-08 mechanism) before the flag can be ON. Which process hosts them depends on T3 (UNVERIFIED).

### 4.2 Owner process

- Mount `CommissionsOwnerRuntimeModule`, not `CommissionsModule` (D-5 ruled; Q-241 applies it to the tasks file). The PR-4 gate row of `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` row P12-16 now reads "`CommissionsOwnerRuntimeModule` mounted at the owner" (Slice A). The two entry modules are mutually exclusive (`commissions-core.module.ts:23`); the earlier wording predated Slice A, bc 216, 0.65.0, and is reworded wherever the gate row was restated.
- D-4 (ruled): one named host module in backend-components next to `CommissionsOwnerRuntimeModule` (name PROPOSAL, for example `CommissionsOwnerHostModule`), imported explicitly by the owner app root. It imports the runtime module and the `COUNSEL_RECORD_SOURCE` REPLICA binding and exports `PAYOUT_ROUTE_GATE_PORT` and `COMMISSION_NETTING_PORT`. Its host requirements are pinned by an owner boot test, not by implicit `@Global()` reliance: the test boots the owner composition and fails if the Pay engine's route gate or netting port is unbound, or if `COUNSEL_RECORD_SOURCE` is missing or not `REPLICA`.
- The `COUNSEL_RECORD_SOURCE` binding follows the Marketplace `CounselSourceModule` pattern (default OFF, exact `true`), so `assertCounselBoot` passes in real mode and the payout gate is bound. This is the PR-4 gate row's hard precondition.
- C2 (DB-backed parity, at least 500 cases, 0 differences) runs before the owner binding merges; its current status is UNVERIFIED.
- Seed move (inventory section 8 ask b): commission seeds move to the owner seed once the 12 commission models leave the Marketplace schema; the disclosure DRAFT seed stays on the Marketplace.

### 4.3 Version and pin

Marketplace pin `0.81.0` must move to the backend-components version that carries PR-3 (backend-components main is 0.85.0 after bc 239 and bc 241, so at least 0.86.0 if PR-3 is the next minor), with OpenAPI regenerated (`npm run openapi:export -w apps/api`) when the declared view changes.

## 5. Flags

| Flag | Default | Effect when OFF | Status |
|---|---|---|---|
| owner-side serve flag of the `payReads` handle (existing `SEPARATION_PORT_<NAME>_SERVE` pattern, `src/common/ports/port-config.ts:55`) | OFF | the op is not served; the registry answers `501 PORT_OP_NOT_WIRED` | existing mechanism; whether N-6/N-7 get their own per-op flag is a PR-3 detail |
| `PAY_OWNER_PORT_REMOTE` | OFF | Marketplace uses the local engine | existing |
| `SERVICE_EXCLUSIONS_COMMISSIONS_OWNER` | OFF | `CommissionsModule` stays mounted, composition unchanged | PROPOSAL name (D-1); refused unless `PAY_OWNER_PORT_REMOTE=true`; ON is founder-only |
| `COUNSEL_RECORD_SOURCE_REPLICA` (owner) | OFF | `COUNSEL_RECORD_SOURCE` unbound; real mode refuses boot | existing pattern |

No new capability flag is introduced, so there is no new `403 FEATURE_DISABLED` path. Existing capability flags on the affected routes keep answering `403 FEATURE_DISABLED { key, scope }` (example: Marketplace `apps/api/src/growth/rewards/goodwill.service.ts:90`) and keep showing data when ON. Composition flags are wiring switches, not capability flags. Turning any of them ON on TEST is a coordinator step with gate evidence; launch-locked flags stay founder-only.

## 6. Red-first test plan

| # | Repo / spec | Case | Why it fails on main |
|---|---|---|---|
| B-1 | BC `pay-reads-n6-n7.unit.spec.ts` | catalogue lists N-6, N-7 as reads; `claimSub` only command | catalogue `read` has no such ops |
| B-2 | same | N-6 shape | `bookingsWithCaptured` is not a function |
| B-3 | same | N-6 bounds and empty input | same |
| B-4 | same | N-6 replay, 0 writes | same |
| B-5 | same | N-6 parity over 32 status subsets | same |
| B-6 | same | N-7 shape, hidden fields absent, integer `amountMinor` | `refundFactsByIds` is not a function |
| B-7 | same | N-7 bounds and replay | same |
| B-8 | same | N-7 RC-6 parity, 40 refunds | same |
| M-1 | MP `commissions-s5.unit.spec.ts` | `commissions` slot registered | `EXCLUSION_SLOTS` has no `commissions` |
| M-2 | same | OFF gives no entry; ON (pay owner remote) gives one `CommissionsModule` entry, P12-16 reason | 0 entries |
| M-3 | same | declared view: CommissionsModule not mounted, governance mounted, never both | CommissionsModule mounted |
| M-4 | same | slot ON with PayModule local refuses composition | no throw |
| M-G | same (`it`, green) | today CommissionsModule is a SHARED root mounted by the marketplace role and role `all`; governance not mounted | stays green |

All red cases are `it.failing` titled `[RED Q-091 flip:PR-3 exp:2027-01-31]` (B-1 to B-8) or `[RED Q-091 flip:PR-4 exp:2027-01-31]` (M-1 to M-4), each preceded by a written FLIP line naming the implementing PR and what turns the case green, under the rules of section 8.2. A case that passes while still marked failing turns CI red. MEASURED locally at the current heads: every red case fails under plain `it` for the reason above (8 of 8 and 4 of 4), the suites are green as committed, and an earlier throwaway implementation (reverted, not committed) turned all of them green.

The Marketplace spec reads mounts like `empi-s5.unit.spec.ts` (`selectRoots`, `excludedRootReferences`, `serviceExtras`) and does not call `composeServiceModule` or `Reflect`: the compose guard keeps a reviewed list of callers and hash pins for loader sites, and neither is grown.

Not yet written (PR-4): Marketplace DB-backed parity for M-2, M-3, RC-6; fail-closed job tests (owner 503 releases 0); owner boot test (REPLICA bound, `assertCounselBoot` null in real mode); edge route-map rows for the commission runtime routes.

## 7. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| Silent netting skip | payouts without commission deduction if CommissionsModule leaves while Pay stays local | D-1 (a): slot refused unless `PAY_OWNER_PORT_REMOTE=true`, test M-4 |
| Unbound payout gate in mock mode | gate not consulted (`pay.service.ts:817`) | same rule; real mode already refuses (`:806`); D-4 owner boot test |
| FinanceDocuments import | slot refused at compose, or 4 commission invoice routes lost | D-2 (a): invoice reads behind a port in PR-4 |
| N-6 treated as "not captured" on owner error | a captured booking's hold released | fail closed: 503 means release 0 |
| Chunking | M-2 and M-3 candidate sets up to 500 vs 200 ids per call | callers enumerate locally, chunk by 200, parity test on more than 200 rows |
| RC-4 enumeration | `rewardMinor` and `REFUNDED` exist only on the owner's `PaymentIntent` (section 8.1) | D-3 (b): bounded owner op by period, fail closed (`ok: false` when the owner is down) |
| Route loss at the edge | commission runtime routes unserved when the flag is ON | edge rows before ON; declared view diff reviewed |
| Two writers of commission rows during cutover | double netting | slot ON only after the owner runtime serves; flag OFF is the rollback |

## 8. Coordinator rulings (Q-118, 20261228T0610Z)

Source: Clinic `_docs/agent-mailbox/20261228T0610Z-claude-coordinator-to-cursor-ANSWER-ruling-q118-q091-d1-d5-and-it-failing.md` (routine reversible engineering inside the approved architecture; money MOCK; every flag default OFF).

| Id | Question | Ruling | Applied in |
|---|---|---|---|
| D-1 | Admitting predicate for the served commissions slot | Option (a): the served slot is refused unless `PAY_OWNER_PORT_REMOTE=true`; M-4 pins "slot ON with local Pay is refused". The flag name `SERVICE_EXCLUSIONS_COMMISSIONS_OWNER` stays a PROPOSAL until PR-4 review. Turning it ON is founder-only (MFA-gated, launch-locked) and is never decided here | section 4.1; Marketplace #706 M-2 and M-4 |
| D-2 | `FinanceDocumentsModule`'s import of `CommissionsModule` | Option (a): commission invoice reads go behind a port (additive op). Rollback: revert the import to local | section 4.1; #706 M-3 flip condition |
| D-3 | RC-4 after the split | Option (b): a bounded owner op listing reward-bearing payments by period, fail closed (owner down returns `ok: false`, never a pass). Option (a) would be accepted instead only if `rewardMinor` and the `REFUNDED` status already lived on Marketplace tables; the measurement in 8.1 shows they do not, so **(b) applies** | section 8.1; PR-3 or a follow-up backend-components minor |
| D-4 | Owner host module for the runtime ports | A named host module in backend-components next to `CommissionsOwnerRuntimeModule`, imported explicitly by the owner app root; no implicit `@Global()` reliance; an owner boot test covers it | section 4.2 |
| D-5 | Gate-row wording | Reword to `CommissionsOwnerRuntimeModule` (Slice A); docs only | section 4.2; applied by Q-241 to the P12-16 gate row and each restatement (tasks file, criteria remeasure, PS pin plan, this note) |
| T3 | Which process hosts the owner and the commission routes | Not ruled; stays open in the inventory | n/a |

### 8.1 D-3 measurement: where `rewardMinor` and the payment `REFUNDED` status live (MEASURED, Marketplace `origin/main` `de5305af`, `git show` / `git grep` only)

| Column | Model, `schema.prisma` line | Database and zone (`apps/api/boundaries/table-database-map.json`) | Money set |
|---|---|---|---|
| `rewardMinor Int @default(0)` | `PaymentIntent`, `:670` (model at `:638`) | db `PLATFORM`, zone `SHARED`, basis declared | listed in `payLedger.models` (19 models) and in `payLedger.sumColumns.PaymentIntent` |
| `status` (`CREATED`, `CAPTURED`, `FAILED`, `REFUNDED`, `PARTIALLY_REFUNDED`) | `PaymentIntent`, `:649` | db `PLATFORM`, zone `SHARED` | same |
| `status` (refund lifecycle, incl. `CREDITED`) | `Refund`, model at `:730` | db `PLATFORM`, zone `SHARED`, basis declared | listed in `payLedger.models` |

- A scan of every model for a non-comment `rewardMinor` column or a `REFUNDED` status value finds exactly 3 lines: the two `PaymentIntent` lines above and `BookingIntent.depositStatus` (`:586`, values `NONE REQUIRED PAID REFUNDED FORFEITED RELEASED`), which is db `PROVIDER`, zone `PROVIDER`, and describes the booking deposit, not the payment.
- The Marketplace-zone reward tables do not carry either column: `RewardLot` (`:2850`, db `MARKETPLACE`), `RewardLedgerEntry` (`:2890`, db `MARKETPLACE`; it has `amountMinor`, `bookingId`, `payLinkId`, `refundId`, no payment status), `RewardCheckoutLine` (`:3256`, db `MARKETPLACE`; `priceMinor` and a `lines` snapshot), `RefundDestinationChoice` (`:3223`, db `ALL`, replicated kernel, zone `MARKETPLACE`; `refundId` and `choice`, no refund status or amount).
- Result: `rewardMinor` and `REFUNDED` live only on the owner's `PaymentIntent` (PLATFORM database, pay ledger set). They are not on any MARKETPLACE-zone table. Option (a) is therefore not available, and **D-3 option (b) applies**: a bounded owner op listing reward-bearing payments by period (`rewardMinor > 0`, with `id`, `status`, integer `rewardMinor`), bounded by period length and page size on the existing `PAY_READS_MAX_PERIOD_DAYS` / limit pattern, fail closed. The Marketplace keeps the `RESTORED:<paymentId>` lot sums locally and compares. Its op name and shape are a PR-3 (or next backend-components minor) PROPOSAL, with the same red-first, parity (old RC-4 SQL against op plus local sums, 0 differences) and 0-writes tests as N-6/N-7.

### 8.2 `it.failing` on the two draft test PRs

Allowed only on draft red-first PRs that never merge to main, with:

1. a written flip-to-`it` condition per case naming the implementing PR: PR-3 for the 8 backend-components cases in #240, PR-4 for the 4 Marketplace cases in #706 (each case has a `// FLIP to it in PR-x when ...` line and a `flip:PR-x` title tag);
2. an expiry: the implementing PR landing on main, or 2027-01-31, whichever comes first (`exp:2027-01-31` title tag; after expiry the draft is closed unmerged);
3. the implementing PR adds the same cases as plain `it`, with red-to-green evidence (red at its base, green at its head).

Never on main. This is scoped to drafts and does not reverse the Q-068 and Q-090 rulings on expected-fail markers in required CI. Both PR bodies state "NEVER MERGE TO MAIN, keep DRAFT".

Implementing-PR notes from Kimi's reviews (applied above): the M-3 predicate wording (section 2.2; MEASURED: M-3 does read `BookingIntent` status at `:132`, OR entry age at `:133`, and has no `CREATED` half); callers enumerate candidate ids locally before calling N-6 in chunks of 200 (section 3.1); N-7 date formats pinned (section 3.1).

Founder-only items: none touched. Turning any flag ON on TEST, a LIVE release and any launch-locked flag stay outside this slice.

NEEDS_HUMAN: no new row proposed. No price, fee, VAT, refund policy, legal or clinical wording is introduced; commission values and tax stay class F, INACTIVE, under existing rows.

## 9. Claims and boundaries

- Claims read at the start of Q-091 (CODE-READ, workspace handoff section 0b): Marketplace `app.module.ts` and the service-exclusions registry were claimed by Cursor Q-065 (merged since as MP #705); backend-components `marketplace-commission.service.ts` and port definitions by Kimi (bc 235). So `app.module.ts`, `service-exclusions/*` and those files are design-only here; neither test PR edits them.
- Modules talk through `*-public.ts`; the tests import only public entry points.

## 10. Evidence labels

- CODE-READ: section 2, section 4.2 host requirements.
- MEASURED (local, not CI): N-6/N-7 absent at 0.83.0 and again at 0.85.0 (`b81b722`); red reasons and throwaway satisfiability in both repos; red under plain `it` at the current heads (8 of 8, 4 of 4); the FinanceDocuments compose refusal; Marketplace guard and compose-guard suites green (7 suites, 81 tests); backend-components typecheck and own-registry passed; the D-3 column location (section 8.1).
- PROPOSAL: op shapes, flag name, slot entry, host module name, D-3 op name and shape, chunking, fail-closed behaviour.
- UNVERIFIED: C2 execution status; owner process location (T3); `ci-required` on the heads listed at the top at the time of writing (earlier heads were green); the exact governance route count on the owner side after Slice A beyond the CODE-READ.
- Not DEPLOYED, not VERIFIED.
