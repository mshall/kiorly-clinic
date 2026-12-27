# AH-C2: who owns `RefundDestinationChoice`? Evidence and recommendation (W800, 27 Dec 2026)

Status: **STATIC / PROPOSAL (docs only).** Nothing was run, built, deployed, flagged or merged; no code or registry file was edited. No secret, no PHI, no real data, no row value; public-safe. Money stays MOCK. No MFA-gated or LAUNCH_LOCKED flag, launch guard or G01-G20 item is touched or proposed to change. Nothing here marks an AH-C2 criterion MET, and **the owner is not decided by this note**: the coordinator records the decision (section 8).
Labels: **STATIC** (source read at the commits below), **PROPOSAL**, **UNVERIFIED**, **OPEN**. Sources read: Marketplace `origin/main` `22425c99`, backend-components `origin/main` `800d4e0`, this repo `origin/main` `d7df3062d`; PR 606, 608, 610 of the Marketplace are open and were read as stated in the Clinic notes, not re-run.

## 0. The answer

1. **Recommendation: MARKETPLACE owns `RefundDestinationChoice`** as an immutable patient decision record in the growth state, declared (not inferred), taken out of the Pay ledger group, with the Pay owner reading it through the zone read that already exists and the reconcile job's raw join replaced by the planned `payReads` fact read (N-7).
2. **It is class B (coordinator owner decision), not founder-only:** no new financial commitment, no professional validation, no control weakened (the recommended option keeps three database guards that PLATFORM would have to rewrite); PLATFORM is the option that would need founder visibility (section 7).

## 1. Method

`git grep -i refundDestination` over `apps/api/src`, `apps/api/test*`, `apps/api/boundaries`, `apps/api/prisma/migrations` (Marketplace) and `src` (backend-components), plus a read of the migration that creates the table, the two port catalogues, the data-split rule code and the Clinic notes named in the task (the 8 evidence items of `AH_C2_P12_16_PAY_OWNER_INVENTORY_2026-12-27.md` section 6, E-1 to E-8, are all re-checked below and none is contradicted). Spec files were read for behaviour only.

## 2. Who writes it, who reads it (STATIC)

| # | Site | Kind | What it shows |
|---|---|---|---|
| W-1 | Marketplace `growth/rewards/rewards-port.service.ts:25`, `onRefundCreated`: `t.refundDestinationChoice.create`, then emits `RefundDestinationChosen` in the same tx | the only WRITE in all repos read | The code is Marketplace growth code. It is **called by Pay**: backend-components `pay/pay.service.ts:541` calls `this.rewards.onRefundCreated(tx, ...)` inside the refund transaction. Pay passes the destination and source it was given (`:540`); it does not write the row itself |
| W-2 | backend-components `owner-port-catalogue.ts:116-128`: `rewards` is `zone: 'MARKETPLACE'`, `onRefundCreated` is a `tx` command, wire args drop the tx, business key `rewards-refund:<refundId>` | the cross-service shape already adopted | With the rewards port remote, the row is written by the Marketplace in its **own** transaction on its own database, idempotent per refund (the catalogue comment says so in words: "the owner runs them in its own transaction") |
| R-1 | `pay/pay.service.ts:576` (`settleRefund`): `zoneReads.of('RefundDestinationChoice').findUnique({ where: { refundId } })`, only when a rewards port is bound | READ, point | Pay is a reader through the zone read. `ZONE_READ_OWNER.RefundDestinationChoice = 'MARKETPLACE'` (`owner-port-catalogue.ts:32`) routes it to the Marketplace; the comment on that map defines it as "the zone of the module that registers its reader" and a unit suite re-derives it, so it is by construction, not a typo |
| R-2 | Marketplace `growth/growth-zone-reads.ts:22`: `reads.provide('RefundDestinationChoice', this.prisma.refundDestinationChoice)` | reader registration | The Marketplace is the registered provider of the read |
| R-3 | Marketplace `growth/rewards/reward-reconcile.job.ts:65` (RC-6): raw SQL `Refund JOIN RefundDestinationChoice` | READ, raw SQL join across a PLATFORM table | **Needs replacing under either owner**, because `Refund` is a PLATFORM money table (see section 5) |
| R-4 | Marketplace migration `20261203096000_growth_p2_credit_ledger_v2`: (a) immutability trigger `refund_destination_choice_immutable` (`:165`); (b) `reward_issue_guard` on `RewardLedgerEntry` (`:183`) refuses a `REFUND_CREDIT` ISSUE unless a `choice = 'CREDIT'` row exists for that `refundId`; (c) `growth_erase_subject` anonymises `sub` in it (`:248`); (d) `growth_purge_expired_v2` deletes it after the ledger retention (`:313`) | database guards in the Marketplace database | Three Marketplace safety and privacy mechanisms read or change the table **inside the same database**. Tests `test/growth-p2-schema.int.spec.ts` (10 references) and `test-two-service/growth-credit.int.spec.ts` (15) pin them |
| R-5 | `RefundDestinationController` (`pay/v1/refunds/preview`) and `RefundDestinationService.preview` | Pay, no access | Reads `PaymentIntent` and the rewards port only. **Not** a reader of the table (the name is misleading) |
| R-6 | provider-services, Clinic, other repos | none | provider-services has 0 references (the W643 note says the same); the Provider database holds an empty, non-owned copy of the table (W643, 20 of 20 present) |

Columns (Marketplace `schema.prisma:3223`): `id, market, refundId (unique, no relation to Refund), bookingId, sub, choice (ORIGINAL | CREDIT), chosenAt, source`. **No amount column, no foreign key to `Refund`.** `table-database-map.json` has `sumColumns: []` for it.

## 3. Is it a money or ledger table under Kiorly Pay? (STATIC)

| Test | `RefundDestinationChoice` | A ledger table (for example `Refund`, `LedgerEntry`) |
|---|---|---|
| Holds an amount or posts to double entry | no (no `*Minor` column; the amount lives in the `RefundDestinationChosen` event payload and on `Refund`) | yes |
| In the sums that D6 and criterion 9 reconcile | no (`sumColumns: []`) | yes |
| Written inside Pay's own ledger transaction | no in the remote topology (W-2); only in the in-process, shared-database topology | yes |
| Its decision moves money | **yes, indirectly**: it selects cash refund versus a credit lot (`settleRefund`) | it is the money |
| Basis of its current `PLATFORM` label | `inferred`, never declared; it comes from being named in `data-split.json` `payLedger.models` (a config list read by the D6 check at `scripts/data-split.mjs:35`, not rule logic) | declared or structural |

Conclusion (PROPOSAL): it is a **money-adjacent decision record** (consent-like, immutable, personal data through `sub`), not a ledger table. The platform-wide Kiorly Pay policy (central, write once, immutable double-entry ledger, single writer) governs the ledger and the recovery and hold engines; it does not require every record that influences a refund to live in the Pay database. The decision is consumed by Pay as a fact, in the same way `RewardLot`, `RewardLedgerEntry` and `BookingIntent` facts are consumed through ports.

## 4. What each owner choice forces

| Area | **M: MARKETPLACE owns (recommended)** | **P: PLATFORM owns** |
|---|---|---|
| Write path | unchanged (W-1 already runs on the Marketplace database in the remote topology) | Pay writes the row in its own refund transaction; `onRefundCreated` stops writing; the port input gains `choiceRef` and `chosenAt` so the Marketplace can still emit `RefundDestinationChosen` (an additive contract field, or a major bump if it replaces the write); the event then needs a Pay-to-Marketplace delivery that does not exist yet |
| Pay's read (R-1) | unchanged (existing zone read; a failed remote read fails closed, exact error code UNVERIFIED) | local read; the zone read entry, `ZONE_READ_OWNER` key, `ZoneReadModel` member and `GrowthZoneReads.provide` are all deleted (the unit suite that re-derives the owner table must change with them) |
| Reconcile RC-6 (R-3) | join replaced by N-7: local CREDIT choices, owner returns facts for those refund ids | join replaced by N-7: the owner returns the credited total directly |
| Database guards (R-4) | none touched | `reward_issue_guard` clause for `REFUND_CREDIT` cannot read a table in another database: it must be dropped and replaced by an application check or a port call (**a safety control S7, "no value from a payment path", moves from the database to code**); the immutability trigger is recreated on the Pay database; `growth_erase_subject` and `growth_purge_expired_v2` are replaced, and the erasure now needs a new idempotent command to the Pay owner |
| Ports | none new | new Pay-side write plus event delivery, new erasure command, one extra owner read |
| Migrations | none | additive migrations in two repos (new guard, replaced functions), a row copy, and later a contract step dropping the Marketplace table, which is an irreversible deletion (class G, founder-gated, unchanged) |
| Flags and routes | none (no new flag, no route moves: the preview controller stays on Pay) | none new (but the PLATFORM write must work with `growth.refund_as_credit` on and off) |
| Registry edits | section 8 | section 8, inverted: keep `payLedger` 20 and keep PR 606's W4 row |
| Tests | W643 T-B1 to T-B3 count the table as outside the money set (19), RC-6 parity test with N-7 | the 25 references in the two Marketplace suites move to the Pay side; T-B1 stays 20; new tests for the replaced guard, erasure and event delivery |

## 5. Facts that hold under both choices (so they are not a reason to pick either)

- `Refund` is a PLATFORM money table, so the reconcile raw join (R-3) and the sibling RC-4 query on `PaymentIntent` must go through `payReads` either way. The proposed shape for the choice-related part (PROPOSAL, extends N-7 of the P12-16 inventory): `payReads.refundFactsByIds(refundIds, max 500)` returning `{ refundId, status, amountMinor, currency }`, no card data, bounded, same contract tests (I-4 to I-6).
- The Marketplace already stores `refundId` strings (`RewardLedgerEntry.refundId`, lot reasons) without a relation. Keeping the choice row there adds no new kind of coupling.
- Credit restore on a refund (`restoreForRefund`) is a Marketplace write driven from inside Pay's transaction. Under the remote wire it is a saga problem (Pay rolls back after the Marketplace committed) **regardless of who owns the choice row**. Section 9 lists it as a P12-16 hazard to carry, not a reason for P.

## 6. Risk and reversibility

| | M | P |
|---|---|---|
| Risk class | 2 to 3: registry and config edits, one read replacement (N-7) that P12-16 needs anyway | 4: edits a money-safety database guard, a privacy erasure path, a retention path, a port contract and a data location |
| Reversibility | full: revert the registry PR; no data moved (the rows are still in the single shared database today, UNVERIFIED for TEST row count) | partial: the guard rewrite and row copy can be reversed, the contract step cannot (class G) |
| Failure mode | a Marketplace outage makes `settleRefund` fail closed (a typed error, the refund stays `REQUESTED` and is retried) because R-1 is a remote read on every refund while a rewards port is bound. Safe, but a coupling of Pay's settle to the Marketplace (see section 10, item F-1) | divergence between the Pay row and the Marketplace guard until the guard is rewritten; a missed event leaves the growth analytics without the choice |
| Independence goal | Marketplace database holds no money amounts; Pay never opens a Marketplace connection (it calls a port, like every other cross-service fact) | Pay becomes independent of the Marketplace for settle reads, but the Marketplace loses a database-enforced guard and needs a Pay call for erasure |

Independence reading (the Marketplace must run without platform tables and the reverse): the rule is **no cross-database table access**, not **no calls**. M satisfies it for both directions once R-3 uses N-7. P satisfies it too but pays with more cross-service calls.

## 7. Fit with D-FIN and who decides

- **D-FIN-PAYOUT-REVERSAL-1 (R076) and D-FIN-SUSPENDED-PAYOUT-1 (R082)** act on `Refund`, `PaymentIntent`, `Payout`, the ledger, reserves and holds, all PLATFORM. A refund kept as credit already posts `REFUND_PAYABLE` to `PATIENT_REFUND_CREDIT` in the Pay ledger (`finalizeRefundAsCredit`) and ends in `Refund.status = 'CREDITED'`. The recovery engine must therefore treat a credited refund as a refund of the same liability and key everything on `Refund` and the ledger. **Constraint for the D-FIN lane (PROPOSAL): recovery and hold code must not read `RefundDestinationChoice`**; statements that say "refunded as credit" derive it from `CREDITED` and the ledger. Both options satisfy this; M adds no work to the D-FIN units. No legal or country value is involved and none is invented here; the refund window and the `ALREADY_RELEASED` refusal stay as they are.
- **Class (per `FOUNDER_DECISION_GOVERNANCE.md` section 10):** **B**, a coordinator owner decision inside approved architecture. Not D (no founder authentication), not E (no new spend), not F (no professional validation, no legal parameter), not G (no control weakened, nothing deleted) **for M**. Choosing P would change the S7 database guard and add an erasure path, which is a material change to a money-safety control and should go through the founder-visibility rule for "material weakening of quality or security controls" before it is built.
- The count "20 money tables" lives in W643's tests T-B1 to T-B3 (class A, coordinator-adopted), not in closure criterion 9, which names 14 tables and reconciles sums (`AH_C2_CLOSURE_PLAN`, row 9; this table has no sum column). So moving to M edits a test design, not a founder-set criterion. UNVERIFIED: whether any founder text outside the closure plan states "20".

## 8. Exact consequences if the coordinator adopts M (PROPOSAL; none applied here)

**P12-16.** PR-0 closes with this decision. PR-3 loses its conditional `recordRefundDestination` command (and note that the P12-16 inventory section 6 described that command with the wrong direction: Pay is the caller of the port, so under P Pay would write the row itself and no Marketplace-to-Pay command would exist). N-7 is specified as `refundFactsByIds` above and is required by M-4 in the inventory. PR-4 replaces the RC-4 and RC-6 raw SQL with N-7 and keeps the choice read local. PR-6 counts 19 money tables in T-B1 to T-B3 and asserts the choice table **is** present on `kiorly_marketplace` and appended only by the Marketplace service.

**Registry files (each through its generator or reviewed edit, never by hand where generated):**

| File | Edit |
|---|---|
| Marketplace `apps/api/boundaries/table-ownership.json` | add a declared decision `RefundDestinationChoice: owner MARKETPLACE`, note: immutable patient decision record, read by Pay through the zone read, guarded by `reward_issue_guard` |
| Marketplace `apps/api/boundaries/data-split.json` | remove `RefundDestinationChoice` from `payLedger.models` (20 to 19) and add an override with `db: MARKETPLACE` and a reason (the D6 check then passes and `data-split sync` stops being refused) |
| Marketplace `apps/api/boundaries/table-database-map.json` and `generated/model-databases.json`, backend-components `src/model-databases.json` | regenerate: `RefundDestinationChoice` becomes `MARKETPLACE`, zone `MARKETPLACE`, basis `declared`; `payLedger` group 19, its `sumColumns` entry disappears (these are a generated pair: merge `origin/main`, regenerate, commit both) |
| Marketplace `apps/api/boundaries/data-split-access.json` | regenerate: the reward-reconcile entry still lists `Refund` and `PaymentIntent` (cross-access to PLATFORM, closed by N-7) but the choice becomes a local table |
| backend-components `ZONE_READ_OWNER` (`owner-port-catalogue.ts:32`) | **no change** (already MARKETPLACE); the unit suite that re-derives it is the guard |
| Provider guard `pay-ledger-guard.int.spec.ts` | 14 guarded stays 14; the W643 target moves from 20 of 20 to 19 of 19 (**SUPERSEDED by Option B**: target is 15 of 15 guarded plus 5 recorded exclusions, mailbox `20261227T1405Z-claude-coordinator-to-deepseek-kimi-ANSWER-phase-b-pr4-guard-option-b.md`; do not implement 19 of 19) *[27 Dec 2026 class A ruling: 19 (see mailbox 20261227T1351Z-claude-analysis-to-claude-coordinator-FYI-money-tables-19-vs-20-reconciliation.md)]* |
| `AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1` and the expiry proposal | the row `RefundDestinationChoice` (PLATFORM, transitional, wave PV2) is replaced by "MARKETPLACE (owner), non-owned on the Provider database only"; the platform-side `zone-reads.ts` typed call sites are the PV2 exit item |

**Wave manifest (`phase-b-waves.json`).** Main has `expected.total` 164 and W4 31. Open PR 606 raises them to 165 and 32 by adding the row. Under M that row is **not added** (a Marketplace-owned model is never a wave row, like the other 40 Marketplace models); amend PR 606 before it merges, or revert the row afterwards. The W4 note "owner conflict open" and the W661 port plan line 63 and 71 are updated to "decided: MARKETPLACE". `phase-b-wave-check` keeps its stale-row warning away because the model is not a manifest row. The R1 `unreached` list (PR 608) keeps the model until R2-b makes the alias reach visible; R2-b's "15 reached models in no wave" becomes 14 plus this one classified as Marketplace-owned.

## 9. Corrections to earlier notes and hazards to carry

- The P12-16 inventory E-6 and section 6 are accurate; its sentence that under PLATFORM "the Marketplace's write becomes an owner command" has the call direction reversed (W-1, W-2). Its remark that T-B1 counting 19 changes "a founder-set closure criterion text" is not supported by the closure plan (section 7).
- The W643 count of 20 included this table by the `payLedger.models` list, not by an amount or a sum; the W783 and W781 notes recorded the conflict correctly and did not decide it.
- Hazard H-1 (not owner dependent): `onRefundCreated` is invoked inside Pay's refund transaction but, over the wire, commits in the Marketplace's own transaction. A Pay rollback after that leaves a choice row and restored lots for a refund that does not exist. P12-16's saga item (I-7) must cover the refund flow explicitly, with the idempotency key `rewards-refund:<refundId>` and a compensating check in RC-6. UNVERIFIED whether a test pins this ordering today.
- Hazard H-2: in the single shared database today the guard trigger and the row coexist; in the two-database topology the guard only works if the row is on the Marketplace database. The two-service suite's `mirrorProviderRowsToMarketplace(['refund', 'refundDestinationChoice'])` copies from the provider side and is a no-op for the choice when the row is already on the Marketplace side. UNVERIFIED which database holds TEST rows after a real refund.

## 10. OPEN and UNVERIFIED (what to measure next, scratch only)

| # | Item | Proposed check (not run) |
|---|---|---|
| V-1 | Which database holds the choice row after a refund in the two-service topology | one scratch two-service run: count rows on each side after a cancel with `refundDestination: CREDIT`, expect 1 on the Marketplace side and 0 on the Pay side |
| V-2 | Row count of `RefundDestinationChoice` on TEST and LIVE (affects only the backfill size, not the decision) | read-only count by the DB lane; no values |
| V-3 | Whether any text outside the closure plan fixes "20 money tables" | `git grep` in the workspace and registers by the coordinator's reviewer |
| F-1 | Optional follow-up, **not part of this recommendation**: stamp the destination on the Pay `Refund` row (additive nullable column, set from the value Pay already receives at `pay.service.ts:540`) so `settleRefund` skips the remote read for ORIGINAL refunds and Pay settles without a live Marketplace. Touches a money table: risk 4, two reviewers from two model families, decide after P12-16 PR-4 is proven | design note first |

## 11. Boundaries kept

Docs only; no registry, code, migration, flag, gate or workflow edited; no deploy; no TEST window used; MOCK money; no real value or legal parameter invented; the launch guard, G01-G20 and MFA-gated or LAUNCH_LOCKED flags untouched. Review of this note: a cross-agent reviewer should check sections 2 and 8 against the two repos at the SHAs above (risk 3, money-adjacent).
