# AH-C2 P12-21: counsel-gate read in the Integrations Control Center (design, W814, 27 Dec 2026)

Status: **STATIC / PROPOSAL (docs only).** Nothing was run, built, deployed, flagged or merged. No secret, no PHI, no real data; public-safe. Money stays MOCK. No MFA-gated or LAUNCH_LOCKED flag, launch guard or G01-G20 item is touched. No AH-C2 criterion is marked MET.
Labels: **STATIC**, **PROPOSAL**, **UNVERIFIED**, **OPEN**.

Inputs: `AH_C2_P12_17_COMMISSION_OWNER_NEED_2026-12-27.md` (section 4, A-1), the P12-21 row of `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md`; Marketplace `origin/main` `fc3c6bd5` (own worktree, read only); backend-components at the pinned ref `e1b680de` (version 0.34.0).

## 0. Answer

1. **Neither (a) nor (b) as framed. The premise needs one correction (STATIC):** `CounselGatePort.state(market)` does **not** read the Pay-owned `CommissionPolicy` table. The implementation (`CommissionPolicyService.state`, `commission-policy.service.ts:102`) reads `GrowthConfigVersion` (kinds `COMMISSION_COUNSEL_SIGNOFF` and `COMMISSION_DISCLOSURE`, scope MARKET) through `ZoneReads`, and runs the pure function `gateDecision` over the record. `model-databases.json` at `e1b680de` lists `GrowthConfigVersion` as **MARKETPLACE** (line 138). The name `CommissionPolicy` in P12-17 and in the P12-21 row is the service class, not the model. The only other reads in that service are `commissionOrgProvider` and `commissionClaim` (market lookup by org), which `state(market)` does not use.
2. **So the data the page needs is already Marketplace-owned and the pure logic is already importable** (`@kiorly/platform/commissions/commission-policy-public` exports `gateDecision`, `parseCounsel`, `COUNSEL_KIND`, `COUNSEL_DEFAULT`, `PAYOUT_ROUTES`; the Marketplace already imports it in `growth-config.service.ts:17` and `growth-defaults.ts:7`). `GrowthConfigService.resolve(COUNSEL_KIND, { market })` is the existing Marketplace read of the same record.
3. **Decision (class A, risk 2, PROPOSAL): option (c), a Marketplace-local `CounselGatePort` provider. No owner read op, no page move.** The page block stays where it is; only the provider of `COUNSEL_GATE_PORT` changes from the (to be unmounted) commissions module to a small Marketplace class. P12-21 therefore needs **no new Pay-owner operation**.
4. **The real residual is reversed in direction (finding F-2, section 5):** the owner (Pay and commissions side) must read the counsel record from the Marketplace, not the other way round. That belongs to the commissions move (P12-16 and the W4 manifest), not to this row, and is recorded here so it is not lost.
5. If the coordinator still wants option (a) (owner computes the gate), section 6 gives the minimal shape. It is not recommended: it would add a Marketplace to owner dependency for data the Marketplace already holds.

## 1. What the page reads and uses (STATIC)

Callers of `COUNSEL_GATE_PORT` in Marketplace `apps/api/src`: exactly 1 (`integrations-center.service.ts:4, 25, 38-49`), `@Optional`, `.catch(() => null)`. Providers: 1, in the library (`commissions.module.ts:31`, `useExisting: CommissionPolicyService`, global module, mounted by `app.module.ts`). Tests touching it: `apps/api/test/commission-policy.int.spec.ts:223-232` (expects `counsel` with `market`, `status`, `realBlocked: 8`, `page`, and `counselGate` on PAYMOB and FAWRY).

Fields the page consumes: `market`, `counsel.record.status`, `counsel.record.reviewedOn`, `realBlocked`, and per gate `kind`, `key`, `allowed`, `reason`, `status`. The port type is already that narrow. It carries no amount, no rate and no legal value; the full `state()` also returns history, payloads, reviewer name, document id and conditions, which the page does not use and the local provider must **not** return.

## 2. Design (PROPOSAL)

New class `LocalCounselGate implements CounselGatePort` in the Marketplace growth module (about 40 lines), provided as `{ provide: COUNSEL_GATE_PORT, useClass: LocalCounselGate }` in `IntegrationsModule`:

- `state(market)`: `market` upper-cased and checked against `^[A-Z]{2}$` (same rule as the library); `record = parseCounsel((await growthConfig.resolve(COUNSEL_KIND, { market })).payload)` (default is `COUNSEL_DEFAULT`, status `NOT_REVIEWED`); `gates = PAYOUT_ROUTES.map(k => gateDecision(record, { kind: 'PAYOUT_ROUTE', key: k, market, real: true }))`, plus the three `COLLECTION_MODES` (the array lives in `commission-collect.ts`, not in the public file: export it from the public file, one additive line, or copy the 3 string literals with a unit test pinning them to the library's list); return only the fields in section 1.
- Reads only `GrowthConfigVersion` through the existing `GrowthConfigService`. 0 reads of any Pay-owned table.
- The unmount of `CommissionsModule` from the Marketplace (P12-17 section 3 row 1) then leaves this provider in place, so the block does not silently disappear (without it the `@Optional` injection yields `undefined` and the block is hidden).

## 3. Fail-closed behaviour

| Failure | Result (required) |
|---|---|
| `GrowthConfigService.resolve` throws or the row is unreadable | the local provider returns the `COUNSEL_DEFAULT` record, so every real gate reads **closed** (`COUNSEL_NOT_REVIEWED`). It never returns "allowed" on error |
| Unparseable payload | `parseCounsel` falls back to the default (closed) |
| Market invalid | 400 as today; the page's `.catch(() => null)` shows no counsel block, and no `counselGate` is attached, so no row reads as allowed. The page is display-only: it never opens a rail |
| Provider absent (misconfigured) | block hidden (today's `@Optional` behaviour); a startup assertion that the provider is bound in non-test profiles is added so absence is loud, not silent |
| (option a only) owner down | typed 503 from the owner, mapped to the default closed record, never to a cached "allowed" |

The page is informational; the enforcing gate (payout route and collection mode in real mode) stays with the payment layer and is covered by F-2.

## 4. Tests, rollback, size

- Unit: `gateDecision` matrix through the local provider (NOT_REVIEWED, REJECTED, APPROVED with list, APPROVED_WITH_CONDITIONS, key not in list), resolve throws gives closed, bad payload gives closed, returned object has none of the fields reviewer, document id, conditions, history.
- Integration: the existing `commission-policy.int.spec.ts:223-232` test passes unchanged (same body: `realBlocked: 8`, PAYMOB allowed after approval, FAWRY `NOT_IN_APPROVED_LIST`), plus a new case with the commissions module not mounted (same expectations).
- Boundary: 0 of `CommissionPolicy`, `Commission*` and other W4 models read by the integrations-center path; the P12 relation scanner shows no new edge.
- Rollback: revert the one provider line; the library provider (while the commissions module is still mounted) takes over with the same port. Additive, no migration, no flag.
- **PR size: S** (1 new file about 40 lines, 1 module line, 1 optional export line in the library if the 3 collection modes are exported, 1 spec file about 80 lines). Risk 2. Depends on nothing in P12-16; ordering: before the commissions unmount.

## 5. Findings for the coordinator

- **F-1 (correction):** P12-17 section 0 point 3 and section 4 (A-1) and the P12-21 row name `CommissionPolicy` (W4) as read. It is `GrowthConfigVersion` (Marketplace). Suggested P12-21 row text: "decided: Marketplace-local provider over `GrowthConfigService` plus pure `gateDecision`; no owner op". The criterion "0 `CommissionPolicy` reads through the Marketplace connection" is satisfied trivially; the useful criterion is "0 W4 model reads on the integrations-center path".
- **F-2 (OPEN, class A, risk 2 to 3, for the W4 plan):** the commissions module reads the counsel record via `ZoneReads.of('GrowthConfigVersion')` and writes it via `VERSIONED_CONFIG` (propose, approve). Once the module runs at the owner, the owner must read and write a **Marketplace-owned** table, which is the same kind of cross-database edge the separation is removing. Options for the W4 task: a Marketplace-owned read op `counselGate.read(market)` (fail-closed: Marketplace unreachable means every real gate closed) and a maker-checker write through the Marketplace admin, or moving the `COMMISSION_*` kinds to an owner-owned config table. Not decided here; the first option mirrors this design.
- **F-3:** the write side (propose, approve of counsel sign-off and disclosure) is unaffected by P12-21.

## 6. Option (a), if overruled (not recommended)

One owner read op `commissionPolicy.counselState(market)` returning exactly the section 1 fields (no history, no reviewer, no document id, no conditions), tenant and market scoped, bounded (3 collection modes plus 5 payout routes), typed 503 on failure mapped to the closed default. It would still need the owner to read `GrowthConfigVersion` from the Marketplace (F-2), so it adds a round trip in both directions for the same data. Size M.

## 7. Class F: legal values (explicit)

The counsel sign-off record contains legal content (counsel name, document id, conditions, approval lists) and the commission module touches legal values such as the refund window, the reserve and the hold. **Those values are class F (professional validation): this document does not decide, set, default, expose or propose any of them.** The design returns gate booleans, a status label and a reason code only. Any amount, rate, window, reserve or hold stays inside the owner and the maker-checker config, and changing one needs professional validation, not an engineering decision.

## 8. Not claimed

STATIC read only. Line numbers are at the refs named above. Aliased delegates and indirect readers are UNVERIFIED. No relation is removed and no criterion is MET. Money MOCK; nothing was run, built or deployed.

## 9. Evidence labels

STATIC, PROPOSAL, UNVERIFIED, OPEN; no DEPLOYED, no TESTED.
