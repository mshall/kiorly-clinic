# AH-C2 P12-17: is a `commission-owner` port needed? Call-site check of the `commissions` module (W803, 27 Dec 2026)

Status: **STATIC / PROPOSAL (docs only).** Nothing was run, built, deployed, flagged or merged. No secret, no PHI, no real data, no card data; public-safe. Money stays MOCK; no legal value (refund window, reserve, hold) is read or proposed. No MFA-gated or LAUNCH_LOCKED flag, launch guard or G01-G20 item is touched. No AH-C2 criterion is marked MET.
Labels: **STATIC** (source read, no execution), **PROPOSAL**, **UNVERIFIED**, **OPEN**.

Input: `AH_C2_P12_16_PAY_OWNER_INVENTORY_2026-12-27.md` (88 reads, 57 writes, 22 files; route R2-b adopted). Task row: P12-17 of `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` ("needed only if the call-site check shows `commissions` reads `PaymentIntent` in process").

## 0. Answer

1. **`PaymentIntent`: a `commission-owner` port is NOT needed.** `commissions` has exactly 2 `PaymentIntent` sites, both reads (STATIC), and both are covered by the Pay-owned `payReads` extension that P12-16 already defines (N-1, N-2). 0 writes.
2. **The module as a whole: a command or write `commission-owner` port is NOT needed**, because the Marketplace has 0 call sites into the commission services (section 3). What the Marketplace does use is small: the module mount, 2 pure functions, policy constants, one `COUNSEL_GATE_PORT` read and the seed.
3. **One residual read, class A, OPEN (section 4):** `integrations-center.service.ts:38` calls `CounselGatePort.state(market)`, which reads `CommissionPolicy` (a W4 model). It needs one read-only owner operation (or the page it feeds moves to the owner). That is 1 read op, not a port on the `pay-owner` pattern.
4. **Why not a port on the module's own persistence:** `commission-collection.service.ts` posts to the ledger inside the same transaction as its `CommissionRun` and `CommissionClaim` writes (lines 151, 234, 260, 303). Splitting those across a port would break that atomicity. The two sides are in the same owner database by the W4 wave (31 models = 19 Pay, ledger and PSP models plus 12 `Commission*` models), so the module should run next to Pay, not behind a port.
5. P12-17 can be marked "decided: not needed for `PaymentIntent`; folded into P12-16 (N-1, N-2); residual counsel read A-1 (section 4)".

## 1. Method (STATIC, reproducible)

- backend-components at the commit the Marketplace pins (`libs.lock.json`, version 0.34.0, ref `e1b680de`), `src/commissions/` without spec, test and fake files (36 source files). Command shape: `git grep -n -E "(tx|prisma|this\.prisma|db)\.<model>\.(find*|count|aggregate|groupBy|create*|update*|upsert|delete*)" e1b680de -- src/commissions`, counted per model; a line with two calls counts twice. Aliased delegates (a `const p = this.prisma` then `p.model.x`) would be missed: UNVERIFIED, expected 0, to be confirmed by P12-16 step 2 (scanner).
- Marketplace `origin/main` `3eacb7a9` of `apps/api` (read only, own worktree): all imports of `@kiorly/platform/commission*` and every use of the commission service classes and ports.
- Model ownership: backend-components `src/model-databases.json` at `e1b680de` (all models below are PLATFORM) and `apps/api/boundaries/phase-b-waves.json` (W4 "money and commissions", shape S1, 31 models).

## 2. `commissions` reads and writes of PaymentIntent and the other money tables (STATIC)

### 2.1 Money tables (the W4 Pay, ledger and PSP set)

| # | File:line | Model | Kind | Existing op that covers it | Needs a new `commission-owner` op? |
|---|---|---|---|---|---|
| 1 | `commission-query.service.ts:159` | `PaymentIntent` | LIST by id in (sums amount, refunded, three `*Posted` fields) | none exactly: `payReads.getByIds` lacks the `*PostedMinor` fields | **No.** Pay-owned **N-1** `payReads.getPostedByIds` (P12-16 C-1) |
| 2 | `commission-settlement.service.ts:37` | `PaymentIntent` | LIST by clinic ids, DEPOSIT, captured range (sums refund and lost-dispute amounts) | none | **No.** Pay-owned **N-2** `payReads.sumDepositOutcomes` (aggregate, P12-16 C-2) |
| 3 | `commission-query.service.ts:100` (x2: count and findMany) | `Payout` | AGG and LIST (paged) | none (`payReads` has no payout read) | No, if the module runs at the owner (section 3). If it stayed in the Marketplace: 1 new read op |
| 4 | `commission-query.service.ts:156` | `Payout` | LIST (deductions, take 200) | none | same as 3 |
| 5 | `commission-settlement.service.ts:31` | `Payout` | LIST by clinic ids and `paidAt` range | none | same as 3 |
| 6 | `commission-settlement.service.ts:34` | `PspSettlementLine` | LIST by `payoutRef` (select `matched`) | none | same as 3 |
| 7 | `commission-collection.service.ts:219` | `LedgerTx` | POINT by idempotency key | none | owner-local (same transaction), see section 3 |
| 8 | `commission-collection.service.ts:234` | `LedgerTx` | POINT by idempotency key | none | owner-local |
| 9 | `commission-collection.service.ts:151, 260, 303` | `LedgerTx` and entries | WRITE via `postLedgerTx` (3 sites) | Pay engine helper (`../pay/pay-public`) | owner-local; a port is wrong here (atomicity) |
| 10 | `commission-collection.service.ts:234` | `LedgerTx` and entries | WRITE via `reverseLedgerTx` (1 site) | Pay engine helper | owner-local |

Totals: `PaymentIntent` **2 reads, 0 writes**. Other money tables **7 reads** (Payout 4, PspSettlementLine 1, LedgerTx 2) and **4 writes through the Pay ledger helpers**. All 13 are reads or writes against PLATFORM models of the W4 wave. The 2 `PaymentIntent` reads are already counted among the inventory's 8 caller sites (C-1, C-2); the other 11 are new here and extend P12-16 section 5 (UNVERIFIED there).

Pay engine to commissions direction (not a Marketplace call): `pay.service.ts:27-28` and `pay-payouts.service.ts:3` inject `COMMISSION_NETTING_PORT` and `PAYOUT_ROUTE_GATE_PORT`, which `commissions.module.ts` provides (`useExisting: CommissionCollectionService`, `CommissionPolicyService`). With Pay and commissions both at the owner these stay in-process. No port.

### 2.2 The module's own tables (12 W4 models) and the audit table

| Model group | Reads | Writes | Notes (STATIC counts) |
|---|---|---|---|
| `CommissionClaim` 29 / 6, `CommissionRun` 28 / 11, `CommissionAttempt` 15 / 12, `CommissionRatePolicy` 15 / 3, `MarketplaceCommissionRule` 11 / 7, `CommissionOrgRateLink` 8 / 2, `CommissionPolicy` 8 / 5, `CommissionTimeline` 6 / 3, `MarketplaceCommissionAccrual` 4 / 1, `CommissionOrgProvider` 4 / 1, `CommissionSavedMethod` 3 / 2, `CommissionExportAudit` 1 / 1 | 132 | 54 | All inside the module; they move with it (W4, 12 models). Not Marketplace call sites. |
| `AuditLog` | 0 | 15 | W5, not W4. Goes through the audit mechanism of P12-18 to P12-20, not through a commission port |

## 3. Who calls `commissions` from the Marketplace (STATIC)

| # | Marketplace site | What | Needs a port? |
|---|---|---|---|
| 1 | `apps/api/src/app.module.ts:74, 93` | mounts `CommissionsModule` (5 controllers, about 45 routes under `admin/commissions/*` and the signed `partner/commissions/settlement-statement`, the webhook routes, the claim event handler) | This is the real decision: do not mount it on the Marketplace process; the edge sends those paths to the owner (same S5 shape W730 uses for other unmountable admin modules). Then no port |
| 2 | `diagnostics/wallet.service.ts:5`, `passport-finance/passport-finance-invoice.ts:3` | `buildBilingualPdf` (pure function, no database) | No. Import of a pure function; keep (not a port) |
| 3 | `growth/config/growth-config.service.ts:17`, `growth/config/growth-defaults.ts:7` | `commission-policy-public` constants and pure helpers (`COMMISSION_POLICY_KINDS`, `COUNSEL_*`, `counselProblems`, `moneyPolicy*`) | No (pure, no database) |
| 4 | `growth/integrations-center/integrations-center.service.ts:4, 25, 38-49` | `COUNSEL_GATE_PORT.state(market)` implemented by `CommissionPolicyService` (reads `CommissionPolicy`); `@Optional`, errors become `null` (page shows no counsel block) | **1 read op (A-1, section 4)** |
| 5 | `prisma/seed.ts:10-11, 64`, `prisma/commission-defaults-seed.ts:4` | `installCommissionDefaults`, `installMarketplaceCommissionDrafts` write `Commission*` and `MarketplaceCommission*` rows through the Marketplace client | Not a runtime port. The seed must move to the owner seed once the 12 models leave the Marketplace schema (add to the P12-16 PR-4 checklist) |
| 6 | any injection of `CommissionClaimsService`, `CommissionQueryService`, `CommissionCollectionService`, `CommissionRateService`, `CommissionPolicyService`, `CommissionPartnerStatementService`, `MarketplaceCommissionService`, `COMMISSION_NETTING_PORT`, `PAYOUT_ROUTE_GATE_PORT` in `apps/api/src` | none found (grep returns 0 outside `app.module.ts` and the counsel port in row 4) | n/a |

`passport-care/booking.service.ts:15` mentions `commissionBasis` and `commissionBps`: those are the Marketplace's own booking columns, not a commission-module call.

## 4. Decision

| Question | Answer |
|---|---|
| Does `commissions` read `PaymentIntent` in process? | Yes, 2 reads (C-1, C-2), 0 writes |
| Are they covered by the adopted R2-b surface? | Yes: N-1 and N-2 (Pay-owned `payReads`), already in P12-16 PR-2 |
| **Is a `commission-owner` port on the `pay-owner` pattern needed?** | **NOT NEEDED** (0 Marketplace callers of commission services; module should not be mounted in the Marketplace; atomicity with ledger posts favours co-location) |
| Residual | **A-1 (class A, PROPOSAL):** one read-only operation `commissionPolicy.counselState(market)` (or move the integrations-center counsel block to the owner). Properties as for every owner read: bounded, tenant and market scoped, fact-only, typed 503 and the existing "no block shown" behaviour on failure. It carries no money value. |
| Risk of the residual | 2 (read of a policy record, no legal value changed); not risk 4 |
| If the coordinator instead keeps the module mounted in the Marketplace | then a real port is needed for 2.1 rows 3 to 10 and for the module's own tables (about 132 reads and 54 writes on 12 models, plus the in-transaction ledger posts): this is a different and much larger task (about 45 routes plus the claim handler), not recommended; it would also need the ledger post and the commission run in one owner transaction, which a port cannot give |

Consequences for the plan (PROPOSAL, docs only, nothing applied): P12-17 row: "decided: not needed; folded into P12-16 (N-1, N-2) plus A-1"; `phase-b-waves.json` W4 `shapeNote` says "a commission-owner port on the same pattern": that text should become "commissions runs at the owner; Marketplace reads through `payReads` and one counsel read" (owner of that edit: the T2 manifest author; not edited here). W4 expected models stay 31.

## 5. Not claimed

No criterion is MET and no relation is removed. Counts are STATIC and regex based (aliased delegates UNVERIFIED, expected 0). Routing of the commission paths at the edge depends on the T3 routing read (UNVERIFIED, as in P12-16 section 3.3). Money MOCK; no legal value is read or changed. Nothing was run or deployed.

## 6. Evidence labels

STATIC (all counts and file:line, Marketplace `3eacb7a9`, backend-components `e1b680de`), PROPOSAL (A-1, row text), UNVERIFIED (alias scan, T3 routing).
