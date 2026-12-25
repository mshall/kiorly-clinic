# Shared Accounting Period Engine (central design)

Owner of the design: W483 (26 Dec 2026). Status: DESIGN. No engine code written, nothing deployed, no real funds or provider data touched.
Decision covered: D-FIN-PERIOD-CLOSE-1, Approved by the founder on 26 Dec 2026 with the platform-wide extension (register row in `FOUNDER_PENDING_DECISIONS.md`, maintained by W480). Legal and country values: D-FIN-LEGAL-VALIDATION-1 (section 12).
Evidence labels: CODE-READ (read in source this session, not executed), MEASURED (counted by a command), DESIGN (a proposal), UNVERIFIED. No row here is FIXTURE_TESTED or DEPLOYED.

## 0. Rules that bind this design

1. One engine, many consumers. Clinic, Pharmacy, Laboratory, Radiology, Dental, Nursing, Physiotherapy, Marketplace financial operations and future products reach the same rules. No product keeps its own period logic and no competing history implementation exists after adoption.
2. Reuse first. `RevenueAmendmentHistory`, `OpsDailyClose`, `FinancialPeriodAdjustment`, `@kiorly/engines` `financial-close` / `maker-checker` / `reconcile`, the vertical-framework ledger and state machine are extended, never replaced (audit in section 1).
3. Posted entries are immutable. Corrections are compensating, reversal or adjustment entries that reference the original and post in an open period. Nothing is deleted, overwritten or backdated outside an authorised workflow.
4. The closed-period guard is a single choke point per product plus a database second net. No API, job, admin tool or import may write posted money rows around it.
5. Provider accounting records are not Kiorly corporate accounting and not regulated payment balances. Each ledger has one legal-entity owner. No cross-product database access: products exchange signed events and read APIs only.
6. Country and statutory values are never invented. Every one is a registered parameter that starts EMPTY and UNVALIDATED; a rule that needs one stays INACTIVE (section 12).
7. Routine provider accounting is delegated to the provider's accountants and finance managers under segregation of duties. The founder does not approve routine closes, reopenings or adjustments.
8. No competing financial history, no second ledger, no second policy engine, no new repository. Write once, consume by pinned version.

## 1. Audit of what exists (CODE-READ, `origin/main` of each repo, 26 Dec 2026)

### 1.1 `RevenueAmendmentHistory` (W432, gap 8 slice)

| Item | Evidence | Verdict |
|---|---|---|
| Table `RevenueAmendmentHistory` (tenant, clinic, entry id, kind, before/after money snapshot as JSON, actor nullable, reason code, original posting date, amendedAt) with two indexes | migration `20271231432100_revenue_amendment_history` | KEEP as is: it is the per-entry audit of in-place amends in an OPEN period |
| Wrapper `withRevenueAmendmentHistory`: reads rows, lets caller's write run, re-reads, appends history in the same transaction; max 500 rows; kinds REDUCE_NET, BALANCE_REVISED, BALANCE_COLLECTED, CONTRACT_SYNC | `apps/api/src/compliance/revenue-amendment-history.ts` | KEEP and extend: the wrapper becomes the place that calls the period guard first (section 5) |
| Wired at 4 amend sites; void has its own `RevenueVoidRecord` | `visit-fee-ledger.ts`, `operation-revenue-ledger.ts`, `void-revenue-adjustments.ts`; knowledge `w432.md` | KEEP |
| Tests: 9 on real Postgres, mutation 9 of 11 killed, 2 equivalent | `g01-w432-amend-history.integration.test.ts`, `w432.md` | KEEP; add the guard cases (A-1) |
| Append-only is by convention only (no trigger); actor is null on visit-fee paths; no closed-day guard; no grep ratchet | `08-posted-revenue-history-and-period-close.md` steps 2 to 4 | GAP: units U2, U3 |

Decision: `RevenueAmendmentHistory` stays the only per-entry amendment history. The engine adds period-level audit (transitions, close runs, reopen requests) next to it, never a second per-entry history. The wrapper's before/after snapshots are what reconciliation uses to prove "drift came from an authorised amend, not a bypass".

### 1.2 Period, close and posting concepts in Clinic

| Concept | Evidence | Verdict |
|---|---|---|
| `OpsDailyClose` (tenant, clinic, local day string, version, fingerprint, closedBy, history JSON), unique per clinic day; close and reopen under advisory lock `periodLockKey(clinicId)` read-inside-lock; idempotent repeat close; audit event per change | schema `OpsDailyClose`; `ops-depth-daily-close.service.ts` (`close`, `reopen`, `reconcile`, `preview`) | REUSE as the DAILY_OPERATIONAL period record; fingerprint function and lock pattern are reused as is |
| `reopen` with `clinic.period_adjustments_v1` OFF: one finance user, a reason text, no second person, no scope, no time limit | same service | GAP: replaced by the reopen workflow (section 7); with the flag ON reopen is already refused (`PERIOD_CLOSED_USE_ADJUSTMENT`) |
| `FinancialPeriodAdjustment` + pure `planPeriodAdjustment` (kinds CORRECTION, REVERSAL, REFUND, FEE_CHANGE, WRITE_OFF, OTHER; original ref type and id, closed day, close version and fingerprint; refusals incl. `POSTING_PERIOD_CLOSED`, `ADJUSTMENT_EXCEEDS_ORIGINAL`, `CURRENCY_MISMATCH`; idempotency-key hash; per-currency totals) | `period-adjustment.core.ts`, `ops-depth-period-adjustment.service.ts`, schema | REUSE: generalised into the engine's adjustment planner (section 6); the table stays the Clinic adapter's adjustment store |
| `CashierShiftClose` (shift date, expected and counted cash and card) and `CashierShift` (Z number, OPEN or CLOSED, variance, needsReview, reviewer, summary JSON) | schema; `billing.service.ts closeCashierShift`; `cashier-shift.service.ts` | REUSE as operational inputs to readiness (cash difference check); three overlapping day concepts exist today (shift close, Z shift, ops daily close) and the engine ties them, it does not add a fourth |
| `ClinicOperatingPeriod` (clinic open and close dates) | schema; `clinics.service.ts` | NOT RELEVANT: opening-hours history, not accounting |
| Monthly statement | `billing-platform/monthly-statement.service.ts` | CONSUMER: Kiorly subscription statement, a Kiorly corporate document, not provider accounting. Stays separate (rule 5) |
| Fiscal calendar, quarter or year close, tenant calendar | none found (MEASURED: no model or service) | GAP |
| Clinic time zone | `Clinic.timezone`; luxon used by close and adjustment services | REUSE; day boundaries resolved per clinic zone |
| In-place write sites of posted revenue (non-test) | MEASURED by grep: 11 sites: `visit-fee-ledger.ts` (4 updates), `operation-revenue-ledger.ts` (wrapper), `post-revenue.ts` (create), `void-revenue-adjustments.ts` (3), `admin-data-explorer.service.ts:1064` (`revenueEntry.delete`), `staging/sales-demo-reset.ts:30` (`deleteMany`, demo only). `billingPayment` has 4 write sites. | GAP: none of them checks a closed period. The admin data explorer can hard-delete a revenue row that has no fiscal document, and delete expenses: the clearest bypass to close (A-14) |

### 1.3 Other products (CODE-READ)

| Product | Existing period or close concept | Evidence | Reuse or gap |
|---|---|---|---|
| Pharmacy | `Shift` (OPEN or CLOSED, opening float, counted and expected cash, variance, Z-report JSON, owner alert above threshold); close locks the shift row and refuses a second close; `ReconciliationClose` (bank statement prepare and approve, matched totals); `stock-ledger.service.ts`; `SupplierLedgerEntry` | `kiorly-pharmacy` schema and `modules/pos/shifts.service.ts` | Reuse shift close as the daily operational period input; reconciliation close as the payment-settlement check; stock ledger feeds the inventory check. No month or year close. GAP: guard, calendar, formal close |
| Laboratory | `CashClose` (business date, expected, counted, variance, unique per lab and date), `LedgerAccount` enum, `LedgerEntry`, `Expense` (can be paid from the drawer), `BankStatement` and `ReconciliationClose` (prepared and approved by two people) | `kiorly-lab` schema | Same pattern as Pharmacy. GAP: guard, calendar, formal close |
| Radiology | Append-only `ledger_entries` (one debit, one credit, positive minor units, posting key unique per org, mirror posting for correction, update and delete refused by trigger, row level security by org) via `postLedger` / `postMirror` in `packages/vertical-framework/src/ledger.ts` | `kiorly-radiology` migration 015 and the framework | Reuse: mirror posting is the compensating pattern. The single function `postLedger` is the natural guard choke point. GAP: no period, no close |
| Dental | Same `ledger_entries` migration (009) and framework | `kiorly-dental` | Same as Radiology |
| Nursing | Part of the Clinic app (Nurse workflows) | this repo | Covered by the Clinic adapter |
| Physiotherapy | Not found in a dedicated repo (UNVERIFIED) | none | Onboards through the new-product guide (U10), no special case |
| Marketplace and Pay | Double-entry `LedgerTx`/`LedgerEntry`, append-only trigger migration, deferred per-currency balance trigger, idempotent post and `reversal:<key>` reverse; reconciliation runs (PSP daily, booking nightly); `PspSettlementFile`/`Line`; partner statements (`RaStatement`: period start and end, version, opening and closing balance, SUBMITTED, APPROVED or REJECTED); commission two-person rule | `kiorly-backend-components` `src/pay`, marketplace schema; `KIORLY_PAY_RECOVERY_AND_HOLDS_DESIGN.md` section 2 | Reuse the ledger as it is. Statement periods are the first Pay period consumer. Corporate (Kiorly) accounting and regulated payment balances stay outside the provider period engine |
| Shared library already vendored by every product | `@kiorly/engines` (source `platform/engines`, repo `kiorly-workspace`): `financial-close.ts` (`closeCash`, `matchBank`, `confirmCandidate`, `prepareClose` with check ids UNRECONCILED_PAYMENTS, MISSING_INVOICES, OPEN_RECEIVABLES, OPEN_PAYABLES, INVENTORY_MISMATCH, UNRESOLVED_REFUNDS, PENDING_ADJUSTMENTS, MISSING_COST_RECORDS, CASH_DIFFERENCE, MIXED_CURRENCY, materiality, "a period with unresolved material discrepancies cannot be finalised"), `maker-checker.ts` (`decideMakerChecker`: NOT_PENDING, CHECKER_LACKS_ROLE, MAKER_CANNOT_CHECK), `reconcile.ts`, `accounting-package.ts` (monthly accountant export with gap detection and an internal-document notice), audit hash chain. `@kiorly/vertical-framework`: generic state machine with idempotency keys, history and optimistic version (`state-machine.ts`), `ledger.ts`, `reporting.ts`. Clinic vendors engines, pay-contract 2.0.0 and vertical-framework 1.10.0. Nothing in Clinic imports `prepareClose` or `decideMakerChecker` today (MEASURED by grep on `apps packages scripts`). | tarball `vendor/kiorly-engines-1.0.0.tgz` read; vertical-framework at `kiorly-radiology` `packages/vertical-framework` | REUSE: `prepareClose` is already the readiness and materiality core; `decideMakerChecker` already encodes maker-checker. They are built and unused by the Clinic ledger. The engine composes them instead of rewriting them |

### 1.4 Reuse / extend / gap summary

| Capability | Verdict | Where it comes from |
|---|---|---|
| Per-entry amendment audit | REUSE | `RevenueAmendmentHistory` + wrapper |
| Daily operational close, fingerprint, lock, idempotent re-close | REUSE | `OpsDailyClose` service and `daily-close.core.ts` |
| Adjustment into the open period with original reference | EXTEND | `planPeriodAdjustment` generalised |
| Readiness checks, materiality, no silent close | REUSE | `@kiorly/engines` `prepareClose` |
| Maker-checker decision | REUSE | `@kiorly/engines` `decideMakerChecker` (+ fresh MFA pattern from commissions) |
| Bank and settlement matching | REUSE | `matchBank`, product `ReconciliationClose` |
| Compensating (mirror) posting | REUSE | vertical-framework `postMirror`, Pay `reversal:<key>` |
| State machine with idempotency and history | REUSE | vertical-framework `MachineDef` shape |
| Audit hash chain | REUSE | `@kiorly/engines` audit chain |
| Monthly, quarterly, annual and custom periods, fiscal calendar, branch and entity scopes, consolidation | GAP | new |
| SOFT_CLOSED, UNDER_REVIEW, HARD_CLOSED, REOPEN_REQUESTED, REOPENED, RECLOSED states | GAP | new |
| Closed-period guard on every write path, database second net | GAP | new |
| Reopen workflow (scope, window, maker-checker, reconcile, mandatory re-close) | GAP | new |
| Exception workflow for material discrepancies | GAP | new |
| Control Center and provider period screens | GAP | new, from `kiorly-ui-components` |
| Country policy registry (UNVALIDATED) | GAP | new |

## 2. Central placement decision

| Layer | Home | Why (evidence) |
|---|---|---|
| Pure domain: period kinds, fiscal calendar and time zone resolution, state machine and transition authoriser, readiness composer over `prepareClose`, maker-checker composer over `decideMakerChecker`, adjustment planner, policy schema and legal gate, reopen-window rules, fingerprint, store and clock ports, conformance test kit | `@kiorly/engines` (source `kiorly-workspace` `platform/engines`), new module `accounting-period` (+ testkit entry `period-conformance`), semver minor, dependency-free, no I/O | Every product already vendors this package and it already holds `financial-close`, `maker-checker`, `reconcile`, `accounting-package`. It is the existing home of dependency-free pure engines. Pharmacy, Lab, Radiology, Dental and Clinic can adopt without a new dependency |
| Guard choke point for SQL products | `@kiorly/vertical-framework` `postLedger` gains an optional `PeriodGuardPort` argument (additive minor; default none = unchanged) | Radiology and Dental post every money movement through this one function (CODE-READ), so one hook covers both |
| Runtime for Prisma products (Clinic, Pharmacy, Lab) | Per product: a thin adapter (store port over its Prisma models, services, controllers), generated from the same migration template and verified by the shared conformance kit | Each product owns its database (rule 5). A single runtime module cannot reach into other products' tables. Adapters hold no rules: every decision is a call into the engine |
| Pay and Marketplace | `kiorly-backend-components` new folder `src/accounting-period/` (adapter over the Pay ledger for statement periods and provider payout statements) | Pay lives there. No change to `pay-ledger.ts`, `pay-reconcile.ts`, `src/pay/recovery`, `src/pay/holds` (section 13 boundaries) |
| Events, flag keys, OpenAPI schemas, shared DTOs | `kiorly-contracts`, additive | Existing contract home |
| Screens | Provider views: each product's web app from `kiorly-ui-components`; platform Control Center: aggregate status only (section 10) | Existing UI kit and dashboard engine |
| Migrations | Each product's own prisma or SQL migrations, additive, own prefix (W483 lane: `20271231483xxx`, confirm free before use) | Rule 5 |

Rejected:
- `kiorly-pay-contract`: it is the contract for the regulated payment layer. Putting provider accounting periods there would conflate provider accounting with payment balances (founder rule) and force every ledger-less consumer to pull Pay. W477 placed Pay recovery and holds there on purpose; the period engine consumes the Pay ledger through an adapter instead.
- A new repository or package: needs a founder OK for no consumer benefit; `@kiorly/engines` already has the consumers.
- A single shared runtime database or service: violates "no direct cross-product database access" and the Business independence directive.
- Per-product copies: violates the shared components rule. The conformance kit is what keeps adapters honest.
- Reusing the Clinic credit wallet or monthly statement: different semantics (Kiorly platform credit and Kiorly corporate invoices).

Version note (UNVERIFIED): the vendored tarball reports `1.0.0` while the package description lists history up to `0.27.0`. U1 confirms the real version in `kiorly-workspace` before bumping.

## 3. Concepts

### 3.1 Period kinds and scopes

| Kind | Meaning | Formal accounting close? |
|---|---|---|
| `DAILY_OPERATIONAL` | A branch's trading day: shift and Z close, cash count, daily fingerprint. Today's `OpsDailyClose` | No. It never replaces a formal close; it is an input and is rolled up |
| `MONTH` | Accounting month within a fiscal year | Yes |
| `QUARTER` | Where the tenant's calendar or country needs it; a roll-up of its three months | Yes, by policy |
| `FISCAL_YEAR` | Annual fiscal period of the tenant's calendar | Yes |
| `CUSTOM` | Tenant-configured (for example 4-4-5 weeks, a project or contract period); must not overlap another period of the same kind and ledger | By policy |

Scope of a period: `ledgerId` (the legal entity's ledger; one legal-entity owner), optional `branchId` (branch periods roll up into the entity period), `orgId` (the provider organisation; consolidation reads across entities of one org). Provider data is always `orgId`/`tenantId` scoped; periods never cross tenants.

### 3.2 Daily closing versus formal accounting closing

A day close (existing `close`) freezes the day's operational figures and fingerprint and moves the day period to SOFT_CLOSED. It does not lock the books. A day period becomes HARD_CLOSED only when its parent MONTH period is hard-closed, in the same transaction (cascade). A monthly hard close is refused while any child day is OPEN (readiness check `CHILD_PERIODS_NOT_CLOSED`) unless an approved exception covers it. Reports always label which kind of close a number comes from.

### 3.3 Fiscal calendar and time zones

- `FiscalCalendar` is per ledger (entity), versioned, with `effectiveFrom`: fields are the first month and day of the fiscal year, period pattern (calendar months, 4-4-5, custom list), quarter grouping, and the IANA time zone. There is NO default calendar. Until a tenant selects one, only DAILY_OPERATIONAL periods exist and month, quarter and year closes are INACTIVE (never Jan to Dec by assumption).
- A period stores both its local start and end dates and the resolved UTC instants, as a half-open interval `[startsAt, endsAt)`. Posting resolves an entry's `occurredAt` (UTC instant) against the stored instants, never against a recomputed rule, so a later change of time zone or calendar version cannot move an old entry into another period.
- A time zone or calendar change creates a new calendar version effective from a future period start; existing periods keep their boundaries. A day with 23 or 25 hours (daylight saving) is a normal period with those instants; tests use the tz database via luxon with fixed instants and never assert rule tables from memory.
- Idempotent generation: periods for a calendar year are created ahead by a scheduled job (configurable lead, default chosen by the owner, value not legal). A missing period at posting time fails closed for formal kinds (`PERIOD_NOT_DEFINED`) and falls back to creating the DAILY_OPERATIONAL day for the clinic zone.

### 3.4 Configurable schedules

Per ledger policy: auto soft-close time after local midnight (off by default), reminder and overdue offsets, readiness run schedule, reopen window default and maximum. Values are tenant configuration, not statutory values.

## 4. State machine

States: `OPEN`, `SOFT_CLOSED`, `UNDER_REVIEW`, `HARD_CLOSED`, `REOPEN_REQUESTED`, `REOPENED`, `RECLOSED`. `HARD_CLOSED` and `RECLOSED` are the "locked" class. The machine uses the vertical-framework `MachineDef`/`Tracked` shape (idempotency key per transition, optimistic `version`, history entry per transition); a structural test pins compatibility.

### 4.1 Transition table (every other pair is rejected with `TRANSITION_NOT_ALLOWED`)

| # | From | Event | To | Who may fire | Guard conditions |
|---|---|---|---|---|---|
| T1 | OPEN | `SOFT_CLOSE` | SOFT_CLOSED | preparer or finance manager; scheduler (system actor) if policy allows | child periods not OPEN (for MONTH and above) or approved exception; actor has finance scope for the ledger |
| T2 | SOFT_CLOSED | `REVERT_SOFT_CLOSE` | OPEN | finance manager | no HARD_CLOSED successor period depends on it; reason; audited |
| T3 | SOFT_CLOSED | `SUBMIT_FOR_REVIEW` | UNDER_REVIEW | preparer | readiness run stored and fingerprinted (section 5) |
| T4 | UNDER_REVIEW | `REQUEST_CHANGES` | SOFT_CLOSED | approver | reason |
| T5 | UNDER_REVIEW | `APPROVE_CLOSE` | HARD_CLOSED (reopenCount = 0) or RECLOSED (reopenCount > 0) | approver, not the preparer (maker-checker) | readiness `canFinalise`, or every blocker covered by an approved, unexpired exception; previous period of the same kind is locked or has an approved ordering exception; fresh readiness fingerprint equals the stored one (else `READINESS_STALE`) |
| T6 | HARD_CLOSED or RECLOSED | `REQUEST_REOPEN` | REOPEN_REQUESTED | preparer or finance manager | reason, scope, requested window (section 7) |
| T7 | REOPEN_REQUESTED | `REJECT_REOPEN` or `WITHDRAW_REOPEN` or `EXPIRE_REQUEST` | previous locked state (HARD_CLOSED or RECLOSED) | approver or requester or system | none |
| T8 | REOPEN_REQUESTED | `APPROVE_REOPEN` | REOPENED | approver, not the requester; qualified role; fresh MFA step-up | window within policy maximum; second approver if the policy demands two |
| T9 | REOPENED | `SUBMIT_FOR_REVIEW` | UNDER_REVIEW | preparer | amendments reconciled (post-amendment reconciliation run stored) |
| T10 | REOPENED | `EXPIRE_WINDOW` | UNDER_REVIEW | system | window end passed: posting window closes and the period must be reviewed and re-closed; alert raised |

Nothing leads from HARD_CLOSED or RECLOSED to OPEN, and nothing skips UNDER_REVIEW on the way to a locked state. A direct OPEN to HARD_CLOSED is impossible (A-12 asserts every non-listed pair is rejected).

### 4.2 What each state allows (posting matrix)

| State | New postings dated in the period | Amend of an existing entry | Adjustments referencing entries of this period | Reads and reports |
|---|---|---|---|---|
| OPEN | allowed | allowed (history row written) | n/a | yes |
| SOFT_CLOSED | finance roles only, each labelled `POST_SOFT_CLOSE`, makes the stored readiness stale | refused except finance roles via adjustment | posted to the next OPEN period | yes |
| UNDER_REVIEW | refused (`PERIOD_UNDER_REVIEW`) | refused | posted to the next OPEN period | yes |
| HARD_CLOSED, RECLOSED | refused (`POSTING_PERIOD_CLOSED`) | refused; reply names the adjustment API | posted to the next OPEN period (never to the closed one) | yes, figures and fingerprint unchanged |
| REOPEN_REQUESTED | refused | refused | posted to the next OPEN period | yes |
| REOPENED | only inside the approved scope and window; each posting carries the reopen request id | only inside scope and window | allowed (and preferred) | yes |

### 4.3 Concurrency and idempotency

Every transition and every posting takes the advisory lock `period:<ledgerId>` (extends `periodLockKey`), reads the period row and fingerprint inside the lock, and the transition carries an idempotency key and the expected `version`; a repeat with the same key and same effect returns the first result; a different effect with the same key is `IDEMPOTENCY_KEY_REUSED`. For SQL products the same discipline uses `SELECT ... FOR UPDATE` on the period row. A close cannot persist figures read before a concurrent posting that the lock ordered first (already true for `OpsDailyClose.close`; the engine makes it the rule).

## 5. Closing workflow, readiness and the guard

### 5.1 Readiness checks catalogue

Each check has: id, severity (`BLOCKER` or `WARN` or `INFO`), the product adapter that computes it, count, value per currency, `material` flag from the policy's materiality (per currency; an EMPTY materiality means every discrepancy is material, fail closed). The composer calls `prepareClose` for the ids it already defines and adds the rest.

| Id | Check | Blocks hard close | Source |
|---|---|---|---|
| UNRECONCILED_PAYMENTS | payments not matched to a settlement or deposit | yes if material | existing id; adapter uses `matchBank` and product reconciliation close |
| PAYMENT_SETTLEMENT_DRIFT | settlement file totals versus recorded payments (Pay: PSP daily run) | yes if material | new; Pay `ReconciliationRun` |
| REVENUE_RECONCILIATION | closed fingerprint now versus at day close for every child day; revenue rows without invoice or visit | yes | `reconcile` of `OpsDailyClose` generalised; `MISSING_INVOICES` |
| EXPENSE_RECONCILIATION | expenses without cost record or approval; drawer-paid expenses versus cash close | yes if material | `MISSING_COST_RECORDS`, new `EXPENSE_UNAPPROVED` |
| UNRESOLVED_REFUNDS | refunds pending, refund-to-credit unsettled | yes | existing id |
| PENDING_ADJUSTMENTS | adjustments awaiting approval | yes | existing id |
| CASH_DIFFERENCE | an unreviewed cash variance, or an OPEN shift or Z report | yes | existing id; shift and drawer tables |
| INVENTORY_MISMATCH | stock ledger valuation versus the accounting figure, negative stock, unposted movements (Pharmacy, Lab, Dental, Clinic stock) | yes if material; n/a where the product has no stock | existing id; product stock ledger |
| OPEN_RECEIVABLES, OPEN_PAYABLES | aging items | informational unless unreconciled | existing ids |
| MIXED_CURRENCY | an entry whose currency conflicts with its ledger | yes | existing id |
| CHILD_PERIODS_NOT_CLOSED | any child day or branch period not soft-closed | yes | new |
| PRIOR_PERIOD_NOT_LOCKED | the previous period of the same kind is not locked | yes unless ordering exception | new |
| DOCUMENT_SEQUENCE_GAPS | missing document numbers | WARN, blocks if policy says | `accounting-package` completeness |
| AMEND_WITHOUT_HISTORY | revenue row changed with no history row (bypass signal) | yes | new; compares `RevenueAmendmentHistory` to row state |
| BACKDATED_POSTING | rows whose created time is outside their period without a reopen request id | yes | new |

### 5.2 Close run, exceptions, approval

A close run (`PeriodCloseRun`) stores the check results, totals per currency, the fingerprint of the inputs, the preparer and a timestamp. A close is never silent: a material unresolved discrepancy keeps `canFinalise` false. The explicit exception workflow (`PeriodException`) lets an approver other than the preparer accept a named blocker for this close with: check id, amount per currency, justification (mandatory text), expiry (the exception dies when the period locks), and the accepting role. Whether a check type may be excepted at all is policy (some are never exceptable: `AMEND_WITHOUT_HISTORY`, `MIXED_CURRENCY`). Excepted amounts appear on the close statement and in the audit. Approval (T5) requires a stored run, a fresh readiness fingerprint equal to it, and a different person from the preparer.

### 5.3 The closed-period guard (single choke point plus second net)

1. `assertPostingAllowed(ledgerId, branchId?, occurredAt, intent)` in the engine returns allow or a refusal code (`POSTING_PERIOD_CLOSED`, `PERIOD_UNDER_REVIEW`, `PERIOD_NOT_DEFINED`, `OUTSIDE_REOPEN_SCOPE`). Clinic calls it first inside `withRevenueAmendmentHistory`, `post-revenue.ts`, `void-revenue-adjustments.ts`, the visit-fee helpers, the billing payment and refund writers, and expense create and update. SQL products call it through the `PeriodGuardPort` in `postLedger`. Pay calls it in the statement and payout statement writers.
2. A static route and write-site ratchet (A-14): every code path that writes a posted money table either calls the guard or is on a short reviewed allowlist (migrations, tenant purge, demo reset with an environment guard). The admin data explorer is on the list to be closed: delete and update of `revenue_entries`, `expenses` and payments are refused when the period is locked, and otherwise recorded with actor and reason.
3. Database second net (U3, additive, later step): a `BEFORE INSERT OR UPDATE OR DELETE` trigger on the posted tables that refuses a change dated in a locked period unless the transaction sets a per-transaction setting carrying a valid reopen request id. Held until a documented purge path exists for tenant deletion and retention jobs (the FG-08 finding); the trigger on `PeriodTransition` and `RevenueAmendmentHistory` (forbid UPDATE and DELETE) ships first because nothing legitimate updates them.
4. Rollout: shadow mode first (the guard logs `would-refuse` with the code and does not refuse), then enforce per tenant; the flag names are in section 9. In shadow mode the metric shows which real paths would be refused before anything is blocked, which is how a missed write site is found without breaking the pilot clinic.

## 6. Adjustment, reversal and posting rules

- Entry immutability: a posted entry (any ledger row, revenue entry, payment, refund) is never updated to change money, never deleted, never re-dated. In an OPEN period the existing in-place amend stays allowed and is audited by `RevenueAmendmentHistory`; the engine does not rewrite that behaviour. A move to compensating entries for open periods is a larger separate option (FG-08 option 2) and is not part of this design.
- Correction of an entry in a locked period: the adjustment planner (generalised `planPeriodAdjustment`) builds a compensating, reversal or adjustment entry that references the original (type, id, original period id, close version and fingerprint), has a signed amount in minor units in the original's currency (never mixed), a reason, kind, and an idempotency key. It posts in the earliest OPEN period on or after the original (for Pharmacy, Lab, Radiology and Dental, as a mirror posting through `postMirror` or a new balanced pair, with `mirrorsKey`), never in the locked one. The closed period's own figures and fingerprint never change; its report shows the later adjustment as "corrected by".
- Limits: cumulative adjustments cannot exceed the original (`ADJUSTMENT_EXCEEDS_ORIGINAL`), posting day cannot be in the future or before the original, currency must match.
- Backdating: `occurredAt` older than the current period is accepted only (a) inside a REOPENED period's scope and window, or (b) as a normal entry in an OPEN period whose bounds contain it. Server time stamps `recordedAt`; the difference is stored. Anything else is refused. `BACKDATED_POSTING` catches data that got in some other way.
- Approval of adjustments: configurable (policy): amount threshold per currency or kind above which a second person approves (maker-checker); adjustment kinds `WRITE_OFF` and `FEE_CHANGE` default to requiring approval. Thresholds are tenant configuration, not legal values.
- Actor: required on every posting and amend (FG-08b threads actors through the visit-fee helpers that run today without a user: system actor value `SYSTEM:<job>` is recorded explicitly, never null).

## 7. Reopening workflow (exceptional)

1. Request (T6): the preparer or finance manager files `PeriodReopenRequest`: period, reason (mandatory, structured code plus text), scope (entry references or adjustment types or accounts, never "everything" unless the policy permits whole-period scope for the kind), requested window (start, end; maximum from policy), expected effect per currency, and the evidence of the discovery.
2. Authorisation (T8): an authorised finance role different from the requester; qualified-role check and "maker cannot check" via `decideMakerChecker`; fresh MFA step-up for the approver (pattern of the commission checker); a second approver where the policy sets two-person reopen for the period kind (for example fiscal year). The platform's support staff cannot approve, request or read amounts. No emergency bypass for the money path; policy may define a time-limited emergency role, still audited and still subject to re-close.
3. While REOPENED: only postings inside the stored scope and window are allowed, each tagged with the reopen request id; a posting outside is `OUTSIDE_REOPEN_SCOPE`. The window ends at its time limit (T10) even if nobody acts.
4. Reconcile after amendment: a post-amendment readiness run compares the figures with the pre-reopen fingerprint and lists every delta with the entries and actors involved; unexplained deltas block.
5. Mandatory re-close: UNDER_REVIEW to RECLOSED (T9, T5) by an approver different from the amender; the close statement shows both fingerprints and the delta; `reopenCount` increments; nothing is ever deleted: the earlier close run and fingerprints stay as history.
6. Solo-operator providers (one person holds every role): a second approver may not exist. Policy options for the finance owner, none chosen by the engine: invite the accountant of record as checker; or a labelled weaker mode `SOLO_ATTESTED` with a cool-off delay before the window opens, an automatic notice to the accountant of record and a flag on every statement. UNVALIDATED whether any country accepts `SOLO_ATTESTED` (section 12).
7. Delegation: routine period operations (close, review, exception, reopen, adjustment) are run by the provider's finance roles under the RBAC matrix in section 8. The founder is not in this flow.

## 8. Roles, segregation of duties, isolation

| Capability | Provider roles that may hold it | Never |
|---|---|---|
| View periods, readiness, statements | owner, finance manager, accountant, branch manager (own branch, read) | cashier (own shift only) |
| Prepare close, submit for review, post adjustments | accountant, finance manager | the same person approving it |
| Approve close, accept exceptions, approve reopen | finance manager, owner, accountant of record where invited | the preparer or requester of the same item |
| Configure calendar, policy, thresholds | owner, finance manager | Kiorly staff |
| Kiorly platform support | period status, counts, policy lint and audit metadata only, per tenant, through a time-limited, audited access ticket | amounts, entries, statements, any write |

Tenant isolation: every period table carries `tenantId`/`orgId`, tenant filters on the outer `where` object (AH-C6 ratchet), row level security on the SQL products as their ledger already has; period reads and writes use the same scope narrowing as the product. Branch scoping follows assignments. Cross-tenant ids return not found.

## 9. Data model (additive migrations only, per product, same template)

All tables carry `tenantId` (or `orgId` in the SQL products), `createdAt`, and are append-only unless stated. Names are Prisma style; SQL products use the snake_case equivalent from the same template.

| Table | Purpose | Key fields |
|---|---|---|
| `AccountingPolicy` | versioned per ledger configuration | ledgerId, version, materialityMinorByCurrency, exceptableChecks, reopenMaxHours, requireSecondApproverKinds, autoSoftClose, schedule, `countryPolicyRef` (nullable), status |
| `FiscalCalendar` | versioned calendar (no default) | ledgerId, version, effectiveFrom, timezone, yearStartMonth, yearStartDay, pattern, quarterGrouping, status |
| `AccountingPeriod` | one row per period | id, ledgerId, branchId?, kind, calendarVersion, label, localStart, localEnd, startsAt, endsAt (UTC, half-open), parentPeriodId?, state, version, reopenCount, lockedAt?; unique (ledgerId, branchId, kind, localStart); updatable only through the engine (state, version, reopenCount, lockedAt) |
| `PeriodTransition` | immutable audit of every transition and refusal | periodId, fromState, toState, event, actor, actorRole, reason, idempotencyKey, version, readinessRunId?, approvalId?, requestId?, hashPrev, hash, at; UPDATE and DELETE refused by trigger |
| `PeriodCloseRun` | stored readiness result | periodId, checksJson, totalsByCurrencyJson, inputFingerprint, preparedBy, preparedAt |
| `PeriodException` | accepted blocker | closeRunId, checkId, amountsJson, justification, acceptedBy, expiresAt |
| `PeriodReopenRequest` | maker-checker record | periodId, requestedBy, reasonCode, reasonText, scopeJson, windowStart, windowEnd, status, approvedBy, approvedAt, stepUpEvidence, reconcileRunId?, reclosedAt? |
| `PeriodAdjustmentLink` | ties an adjustment to its original and period | adjustmentId, originalRefType, originalRefId, originalPeriodId, postedPeriodId |
| `PeriodClosedFigures` | frozen figures and fingerprint per close (reuses the `OpsDailyClose` fingerprint) | periodId, closeVersion, fingerprint, figuresJson |
| `CountryAccountingPolicy` | registry of country parameters, all nullable | countryCode, parameter, value, status (`UNVALIDATED` or `VALIDATED`), validatedBy, evidenceRef, validFrom |

Existing tables are untouched. `OpsDailyClose` maps to a DAILY_OPERATIONAL `AccountingPeriod` (the new period row is created by a dual-write at close, `OpsDailyClose` stays authoritative for the day until a later, separately approved convergence; no backfill that rewrites history). `FinancialPeriodAdjustment` gets a nullable `periodId` through the link table, not an altered column. `RevenueAmendmentHistory` gains no column: the guard writes a refusal row in `PeriodTransition` instead. Flags (all registered ON by default except as noted; tenant enforcement staged by the shadow mode above): `accounting.period_engine_v1`, `accounting.period_guard_shadow`, `accounting.period_guard_enforce` (the enforce flag turns ON per tenant after its shadow run is clean), `accounting.reopen_workflow_v1`, `accounting.country_policy_gate` (always enforced, not a user toggle). Country rules stay inactive because their parameters are empty, not because a flag is off.

## 10. Contracts, events, Control Center and provider surfaces

### 10.1 Events (outbox, ids and per-currency totals only, no patient data, no entry detail)

`accounting.period.opened`, `.soft_closed`, `.under_review`, `.hard_closed`, `.reopen_requested`, `.reopened`, `.reclosed`, `.readiness_evaluated`, `.exception_accepted`, `accounting.adjustment.posted`, `accounting.guard.refused` (aggregate counters only). Envelope: event id, tenant, ledger, period id, kind, state, version, fingerprint, totals per currency, actor role (not name), at. Consumers: org consolidation view, the provider's accountant export, Control Center counters. Schemas live in `kiorly-contracts`; versioned additively.

### 10.2 API (per product, same shape; extend `ops-depth` finance in Clinic)

`GET /periods`, `GET /periods/:id` (state, readiness, history), `POST /periods/:id/readiness`, `POST /periods/:id/transitions` (event name, idempotency key, expected version), `POST /periods/:id/exceptions`, `POST /reopen-requests`, `POST /reopen-requests/:id/decision`, `GET /periods/:id/statement`, `GET /calendar`, `PUT /calendar` (new version), `GET|PUT /policy`. Existing `daily-close/*` and `adjustments` routes keep their contracts and call the engine underneath.

### 10.3 Surfaces

- Provider views (Clinic web finance area first; then each product's equivalent): period list with status chips and next action; readiness panel (blockers, material or not, per currency); close approval; exception form; reopen request and decision; adjustment history linked to originals; statements with both fingerprints; audit timeline; policy and calendar configuration. Built from `kiorly-ui-components` (dashboard engine, tables, patterns, tokens), four languages (ar, en, fr, es), RTL with numbers and currency in isolated runs, accessibility per the Global Experience Standard.
- Control Center (platform): aggregate counters per tenant and market only (periods by state, overdue closes, guard refusals, tenants with no calendar, open reopen windows), policy lint, access-ticket entry for support. No amounts, no entries. Any change to the existing Control Center host stays with its owner; this design adds contracts and a read API (U10) and does not edit that host.
- `[creative-tools]` for the later screens: all six considered (UI8, Spline, HorizonX, 21st.dev, UberDesigner, Forge by UI8). Plan: internal registry and `creative-lookups.md` cache first, then at most one read-only look-up per tool for dense finance tables and status timelines (21st.dev, UI8 references); Spline and HorizonX have no use in these screens; production components come from `kiorly-ui-components`. None used by this design.

## 11. Observability, rollback, forward recovery

Metrics (per product, no amounts as labels): `period_state{state,kind}`, `period_close_duration_seconds`, `readiness_blockers{check}`, `guard_refusals_total{code,path}`, `guard_shadow_would_refuse_total{path}`, `reopen_requests_open`, `reopen_window_expired_total`, `drift_detected_total`, `period_lock_wait_seconds`, `periods_missing_total`. Alerts: overdue close, expired reopen window, any `AMEND_WITHOUT_HISTORY`, any refusal spike after enforcement, a tenant with no calendar and monthly activity. Audit queries: every transition with actor and reason; refusals; exceptions accepted; reopen requests with outcome. The hash chain over `PeriodTransition` (engines audit chain) makes tampering detectable.

Rollback: the guard and workflow are behind flags; turning enforce OFF returns to today's behaviour (the existing `OpsDailyClose` and adjustment paths keep working); shadow mode removes the risk of an unexpected refusal. Migrations are additive and independently revertible (drop the new tables; nothing else changed).
Forward recovery: ledger history is never deleted. A wrongly locked period is fixed by the reopen workflow or by adjustments in the open period; a wrongly reopened period is re-closed; a bad close run is superseded by a new run (old one kept); a bug that posted into the wrong period is corrected by a compensating entry pair, with the transition and refusal history intact. LIVE needs the restore point, the same SHA green on TEST and a smoke run, per the deploy rulings; no data backfill or rewrite is part of this work.

## 12. Legal and accounting validation hooks

`CountryAccountingPolicy` holds every country-specific parameter: statutory fiscal-year start or allowed starts, mandatory close deadlines, retention periods, restrictions on reopening a filed period, required audit-trail content, statutory adjustment types, rounding, and whether a single-operator attestation is acceptable. Every parameter starts empty and `UNVALIDATED`. The engine refuses to label any report "statutory" or to apply a country rule until a qualified local accountant has entered the value and an evidence reference (`VALIDATED`). Generic rules (immutability, maker-checker, audit) apply everywhere and make no statutory claim. Nothing here files or submits anything to an authority (ADR-011 stands: providers file their own taxes; exports carry the "internal document, not a submission" notice of `accounting-package`). Items for qualified validation are tracked in D-FIN-LEGAL-VALIDATION-1 (Pending), listed in the work-item report: fiscal-year options per country (Egypt first, then Saudi Arabia and UAE), close deadlines, reopen rules, retention, adjustment treatment, solo-operator attestation, quarter requirement.

## 13. Boundaries with other work (no collisions)

| Work | Their files | This design |
|---|---|---|
| W432 (finished) | `compliance/revenue-amendment-history.ts`, `visit-fee-ledger.ts`, `operation-revenue-ledger.ts`, `void-revenue-adjustments.ts`, migrations `20271231432000` and `...432100` | U2 edits these only additively (a guard call before the write), keeps every amend result and the history rows unchanged, adds tests. No second history |
| W473 (Pay R074, R078) | `pay-reconcile.service.ts` and related | U9 adds new files under `src/accounting-period/`; it reads reconciliation results, never edits that file |
| W477 design and W479 U1 | `kiorly-pay-contract` `./recovery` `./holds`, Pay recovery and holds runtime | No pay-contract change. Recovery and hold postings are Pay ledger events the period adapter treats as ordinary postings that obey the guard; a hold or recovery claim open at close is a `PENDING_ADJUSTMENTS` or provider-statement item |
| W480 (register owner) | `FOUNDER_PENDING_DECISIONS.md` | This lane sends execution notes by mailbox only; no register edit |
| W484 (Business independence) | Business apps and flags | Adapters keep each product standalone: nothing here calls Marketplace |
| Shall Control Center | outside scope | Not modified (aggregate read API only) |

## 14. Acceptance tests (mapped to the founder list)

All run on real private Postgres where a database is involved; synthetic data only; three or more mutation runs per group; the shared conformance kit runs the same cases against each product adapter.

| Id | Founder acceptance item | Test |
|---|---|---|
| A-1 | closed-period modifications prevented | For every write site in 5.3 (amend x4, create, void x3, payment, refund, expense, admin explorer, SQL `postLedger`): a post and an amend dated in HARD_CLOSED, RECLOSED, UNDER_REVIEW and REOPEN_REQUESTED periods is refused with the right code and changes no row; the same call in an OPEN period still works with its history row |
| A-2 | authorised adjustments work | A correction of a locked entry posts one referencing entry in the next open period; idempotent replay returns the first; closed fingerprint unchanged; cumulative cap and currency rules enforced; approval threshold routes to a second person |
| A-3 | unauthorised reopening rejected | no role, wrong role, no reason, no scope, window beyond maximum, requester approves own request, support staff, other tenant: each rejected and audited |
| A-4 | maker-checker | preparer cannot approve close; requester cannot approve reopen; unqualified checker rejected; stale MFA rejected; two-approver policy needs two distinct approvers |
| A-5 | concurrent close and posting safe | N parallel posts racing a close and a reopen: result is either the post inside the closed total or refused, never a post missing from a stored fingerprint; double close idempotent; lock wait metric recorded |
| A-6 | time-zone boundaries | entry at local 23:59:59.999 and 00:00:00.000 in two zones, DST 23 and 25 hour days, zone change effective next period, UTC server clock vs local clinic day; half-open interval; stored instants win over recomputed rules |
| A-7 | fiscal-year configuration | non-calendar year start, 4-4-5 pattern, leap day, custom period overlap rejected, no calendar means monthly and annual close INACTIVE, calendar version change leaves old periods untouched |
| A-8 | multi-tenant isolation | cross-tenant period, transition, request, exception ids not found; branch assignment limits; support ticket sees status and counts only; tenant filter present on outer `where` (ratchet) |
| A-9 | reconciliation detects drift | a late-arriving entry, a row changed through a bypass (simulated raw update), a deleted row, a changed amount without a history row, a fingerprint mismatch after close: each reported by the right check and blocks close |
| A-10 | audit complete | every transition, refusal, exception, reopen decision and policy change has an audit row with actor, role, reason, version; hash chain verifies; a missing row fails the test |
| A-11 | history immutable | UPDATE and DELETE on `PeriodTransition`, `PeriodCloseRun`, `PeriodClosedFigures` and `RevenueAmendmentHistory` are refused by trigger; amendment chain (each before equals previous after) still holds |
| A-12 | state machine | property test over all 7x7 state pairs and every event: only the table's rows succeed; unauthorised transitions rejected; replay with the same key is a no-op |
| A-13 | no silent close | a material unresolved discrepancy keeps `canFinalise` false; close refused; with a valid exception by a different approver it passes and the statement lists it; empty materiality fails closed; non-exceptable checks cannot be excepted |
| A-14 | no bypass through another API | route and write-site inventory test: every handler or job that writes a posted money table calls the guard or is allowlisted; a grep ratchet fails on a new `revenueEntry.update|delete` outside the wrapper; the admin explorer cases from A-1 |
| A-15 | idempotency and retry | repeated close, reopen, adjustment and transition calls with the same key; same key with a different body rejected; network retry after commit |
| A-16 | consolidation | branch periods roll up to the entity; entities roll up per currency without mixing; consolidation refused until children are at least soft-closed; consolidated snapshot stored with source fingerprints |
| A-17 | legal gate | an UNVALIDATED parameter keeps its rule INACTIVE; reports carry the non-statutory label; entering a value without an evidence reference is refused |
| A-18 | reopen window | request, approval, posting inside scope succeeds, outside scope refused, expiry moves to UNDER_REVIEW, forced re-close, `reopenCount` increments, both fingerprints on the statement |
| A-19 | screens | four languages, RTL, keyboard, status not by colour alone, empty and error states, no amounts for support role |
| A-20 | adapter conformance | each product adapter passes the shared kit unchanged; kit version pinned |
| A-21 | rollout safety | shadow mode never refuses and records would-refuse; enforce flag per tenant; flag OFF restores previous behaviour |

## 15. Work breakdown (6 to 10 units)

Owners: Claude (design-heavy and cross-repo engine), DeepSeek (build, tests, ratchets, adapters), Kimi (UI screens, i18n, docs). Each unit is its own PR with exact-head green; migrations additive with own prefix; claims table row before work.

| Unit | Scope | Owner | Repo and file boundary | Depends on | Tests |
|---|---|---|---|---|---|
| U1 | Pure engine `accounting-period` in `@kiorly/engines`: kinds, fiscal calendar and tz resolver, state machine and transition authoriser (vertical-framework shape), readiness composer over `prepareClose`, maker-checker composer, adjustment planner (generalised `planPeriodAdjustment`), policy and country-policy schema with legal gate, reopen-window rules, fingerprint, ports, conformance kit v1. Minor version, no I/O | Claude | `kiorly-workspace` `platform/engines/accounting-period*.ts`, `platform/testkit` conformance entry, engines CHANGELOG and version; no other engine file edited (confirm real version first) | none | A-6, A-7, A-12, A-13 (pure), A-17, A-3 and A-4 (pure) |
| U3 | Write-site inventory and ratchets: A-14 route and write-site test, grep ratchet for `revenueEntry.*` and `billingPayment.*` outside the wrapper, admin explorer delete and update refusal plan, FG-08b actor threading design list, immutability trigger SQL for `PeriodTransition` and `RevenueAmendmentHistory` drafted | DeepSeek | Clinic NEW test files under `apps/api/src/**/period-*` only, NEW `_docs/architecture-hardening/PERIOD_WRITE_SITES.md`; no production code | none (parallel with U1) | A-14, A-11 (SQL draft) |
| U6 | Contracts: event schemas, flag keys, OpenAPI shapes, shared DTOs, consolidation read-model contract, country policy registry shape | Claude | `kiorly-contracts` additive; flag catalogue entries registered default ON per the founder order | none (parallel with U1) | contract tests |
| U2 | Clinic adapter: additive migration, Prisma models and store port, services and controller extending `ops-depth` finance, dual-write from `OpsDailyClose`, guard in the amend wrapper and every write site from U3's list in shadow mode, enforce flag, actors threaded, transition audit with hash chain, admin explorer refusal, period scheduler | DeepSeek (Claude reviews the guard) | Clinic `apps/api/prisma/**` (own prefix), `apps/api/src/ops-depth/**`, `compliance/**`, `common/visit-fee-ledger.ts` (additive only), `admin/data-explorer` (guard call only), `plans-matrix.ts` row; no UI | U1 (engine pinned), U3 (list) | A-1, A-2, A-5, A-8, A-9, A-10, A-11, A-15, A-21 |
| U4 | Clinic readiness adapters and exception workflow: revenue, expense, refund, payment settlement, cash and shift, child days, prior period, sequence gaps, amend-without-history, backdated; close run store; reopen request workflow with MFA step-up and window enforcement; statements with both fingerprints | Claude | Clinic `apps/api/src/ops-depth/**` new files, `billing/` read-only queries | U2 | A-3, A-4, A-13, A-16 (branch to entity), A-18 |
| U5 | Provider screens in Clinic web (period list, readiness, approval, exception, reopen, adjustments, statements, policy and calendar), four languages, RTL | Kimi (Claude reviews) | Clinic `apps/web` finance area new files, `kiorly-ui-components` consumption only (additions there by its own PR if a component is missing), i18n files | U2 API merged (OpenAPI) | A-19 |
| U7 | Pharmacy and Laboratory adapters: shift Z-report and cash close as daily periods, reconciliation close as settlement check, stock ledger as inventory check, additive migrations, guard, conformance kit | DeepSeek | `kiorly-pharmacy` and `kiorly-lab` own files, own prefixes; engines pinned | U1, conformance kit | A-20 plus product cases |
| U8 | Radiology and Dental adapters through vertical-framework: `PeriodGuardPort` in `postLedger` (additive minor of `@kiorly/vertical-framework`), SQL period tables and triggers from the template, shadow then enforce | DeepSeek | `kiorly-radiology` `packages/vertical-framework` (the ledger and a new period file only), then `kiorly-radiology` and `kiorly-dental` migrations | U1 | A-20, A-1 on `postLedger` |
| U9 | Pay and Marketplace adapter: statement and payout-statement periods over the Pay ledger, settlement drift check, org-level consolidation read model contract consumer; no edits to `pay-ledger.ts`, `pay-reconcile.ts`, `src/pay/recovery`, `src/pay/holds` | Claude | `kiorly-backend-components` NEW `src/accounting-period/`, marketplace pin only | U1, U6; coordinate with W473 and W479 | A-20, A-16 |
| U10 | Control Center aggregate read API and policy lint, support access-ticket integration, the new-product adoption guide (Nursing, Physiotherapy and future products), runbooks, observability dashboards and alerts | Claude (Kimi for the guide text) | `kiorly-backend-components` control-plane additive, Clinic NEW docs; no edit to the Control Center host | U6, U2 | A-8 (support role), A-19 for any UI |

Order and parallelism:
1. Wave 1 in parallel: U1, U3, U6 (no shared files).
2. Wave 2 in parallel after U1 merges and is pinned: U2, U7, U8, U9 (different repos; U2 also needs U3's list).
3. Wave 3 after U2: U4, then U5 and U10 in parallel (U5 needs the merged API; U10 needs U6).
4. Close-out: adoption in Nursing and Physiotherapy and any future product by U10's guide, LIVE staged by the deploy policy (shadow, then enforce per tenant), four separate statuses reported.

Overlap with finished or running work: W432's gap 8 steps 2 to 4 (actor threading, closed-day guard, trigger hardening) are absorbed into U2 and U3, not repeated. W473, W477, W479 own Pay recovery and holds and reconciliation fixes; U9 sits beside them. Each unit claims its exact paths in the claims table before starting.

## 16. Open items

| Item | Owner | Notes |
|---|---|---|
| Country accounting parameters (section 12) | qualified local accountants, tracked under D-FIN-LEGAL-VALIDATION-1 | Egypt first |
| Real current version of `@kiorly/engines` and where each product pins it | U1 | tarball says 1.0.0, description says 0.27.0 |
| Owner of org-level consolidation read model across products (UNVERIFIED: provider-services is the likely home) | coordinator | needed by U9, U10 |
| Physiotherapy repo or module (not found) | coordinator | adopts through U10 guide |
| Whether SOLO_ATTESTED is acceptable anywhere | finance owner and accountant | default off |
| Migration prefix `20271231483xxx` free on every target | each unit | check before writing |
| Trigger hardening needs a purge path for tenant deletion and retention jobs | U3 and the data-protection owner | FG-08 finding |
