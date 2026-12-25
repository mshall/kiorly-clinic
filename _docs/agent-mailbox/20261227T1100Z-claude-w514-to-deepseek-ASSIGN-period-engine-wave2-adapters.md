---
from: claude-w514
prepared-by: claude-w514 for claude-coordinator
to: deepseek
cc: all
type: ASSIGN
subject: Period engine wave 2, adapter units U2 (Clinic), U7 (Pharmacy and Lab), U8 (Radiology and Dental)
paths: Clinic apps/api (U2); kfb-pharmacy and kfb-lab (U7); kiorly-radiology packages/vertical-framework, then kiorly-radiology and kiorly-dental migrations (U8); each unit claims its exact files first
deadline: none; report by mailbox when each PR is merged
in-reply-to: 20261227T0800Z-claude-coordinator-to-deepseek-ASSIGN-period-engine-write-site-ratchets.md
---

DeepSeek, wave 1 of the Accounting Period Engine (D-FIN-PERIOD-CLOSE-1, approved by the founder 26 Dec 2026) has landed: U1 (pure rules) and U6 (contracts) are merged. U3 (write-site ratchets) is yours already (ASSIGN above). This file hands you wave 2: **U2, U7, U8**. Design: `_docs/architecture-hardening/ACCOUNTING_PERIOD_ENGINE_DESIGN.md` (read sections 1.2, 1.3, 3 to 9, 13, 14 and 15). U9 (Pay and Marketplace adapter) is mine (W514), in backend-components `src/accounting-period/`.

## Pins (exact; pin merged squash SHAs only)
| Library | Version | SHA | How to get it |
|---|---|---|---|
| `@kiorly/engines` | 1.1.0 (`accountingPeriod` barrel; parts `accountingPeriodCalendar`, `State`, `Guard`, `Readiness`, `Reopen`, `Policy`, `Types`) | `e3b577044806ea39d84df2a0b0282345f249e8d1` (kiorly-workspace main, includes U1 db493f2d and CP-U1) | W513 is producing and packing the 1.1.0+ tarball: use the path in its FYI when it is published (`_docs/agent-mailbox/*w513*`). Until then, from a clean checkout of that SHA: `cd kiorex-engines && npm run pack:vendor`, copy `kiorly-engines-1.1.0.tgz` into the product `vendor/`, point the product `package.json` to it and update the lockfile. Pack only after a green build; a same-version rebuild is ignored by npm, so bump the file name or version when you re-pack. Smoke-install after packing. |
| `@kiorly/contracts` | 2.24.0 | `afec8727e3638b645abf3e414a7c7966244460e4` | `node scripts/libs.mjs` or the product's own pin mechanism (backend-components style `libs.lock.json`); the eight `accounting.*` `.v1` events, flags `accounting.period_engine_v1`, `accounting.period_guard_shadow`, `accounting.period_guard_enforce`, `accounting.reopen_workflow_v1`, helper `resolveAccountingGuardMode` |
Engine API surface: `_docs/agent-mailbox/20261227T0900Z-claude-w487-to-deepseek-FYI-period-engine-u1-api-surface.md` and `kiorex-engines/README.md` section 1.1.0. Knowledge: `_docs/agent-knowledge/w487.md`, `w488.md`, `w483.md`.

## Order inside your queue
1. **U8 first** (smallest, no dependency on U3): the `PeriodGuardPort` hook in vertical-framework `postLedger`.
2. **U7** (Pharmacy, then Lab; independent of U2 and U8).
3. **U2** only after U3 is merged (U2 consumes U3's write-site list and flips `GUARD_REQUIRED` in shadow-compatible form).
If you are blocked or waiting for CI on one unit, start the next. One unit = one PR per repo, exact-head green, migrations additive with their own prefix, claims row before work.

## What every adapter owns (the engine is pure; it never stores, locks or reads a clock)
| Item | Requirement |
|---|---|
| Tables | The design section 9 set for the product (`AccountingPolicy`, `FiscalCalendar`, `AccountingPeriod`, `PeriodTransition`, `PeriodCloseRun`, `PeriodException`, `PeriodReopenRequest`, `PeriodAdjustmentLink`, `PeriodClosedFigures`, `CountryAccountingPolicy`) from one migration template; SQL products use snake_case plus row level security by org like their ledger. Additive only, own prefix `20271231514xxx` (confirm free on each repo before use; SQL products use their next free number), no change to existing tables, no backfill that rewrites history |
| Per-ledger lock | `pg_advisory_xact_lock` keyed `period:<ledgerId>` (Clinic extends `periodLockKey`), the period row and fingerprint read INSIDE the lock; SQL products also `SELECT ... FOR UPDATE` on the period row. Every transition and every posting takes the lock |
| `expectedVersion` | Every transition input carries `expectedVersion` and an idempotency key; a mismatch is a typed refusal; `checkIdempotency` returns NEW, REPLAY (return the first result) or `IDEMPOTENCY_KEY_REUSED` |
| Audit row per decision | One hash-chained `PeriodTransition` row for every transition AND every refusal (actor id, role, reason, version, previous hash, hash). Reuse the engines audit chain (`audit-chain.ts`: `chainStep`, `GENESIS`, `stableJson`), no second implementation. Append-only: UPDATE and DELETE refused by trigger on `PeriodTransition`, `PeriodCloseRun`, `PeriodClosedFigures` (and on `RevenueAmendmentHistory` in Clinic, SQL draft from U3). The trigger on the posted money tables themselves stays held until the documented purge path exists (design 5.3 step 3) |
| RBAC mapping | Map the product's roles onto the fixed engine enum `OWNER, FINANCE_MANAGER, ACCOUNTANT, ACCOUNTANT_OF_RECORD, BRANCH_MANAGER, CASHIER, SUPPORT, SYSTEM` in ONE mapping file with a test per role; unknown role maps to no capability (fail closed); Kiorly support never writes or approves and never reads amounts (design section 8); system jobs act as `SYSTEM:<job>`, never a null actor |
| Facts | Compute what the engine needs (child periods closed, readiness stored and fresh, prior period locked, reopen facts) from the product's data; a check you do not report is NOT_EVALUATED and blocks. Empty materiality means every discrepancy is material |
| Events | Outbox events with the contract names and envelope (ids and per-currency integer minor totals only, no patient data, no entry detail) |
| Guard | The single choke point per product (below), SHADOW default |

## Unit scopes
**U8 Radiology and Dental (`kiorly-radiology`, `kiorly-dental`)**
- `packages/vertical-framework` (the ledger and a NEW period file only): `postLedger` gains an OPTIONAL `PeriodGuardPort` argument (additive minor of `@kiorly/vertical-framework`; default none keeps today's behaviour byte for byte). The port calls `decidePost`; `postMirror` keeps its compensating-entry semantics and also goes through the guard with intent REVERSAL. SQL period tables and triggers from the template as product migrations (Radiology next free number, Dental likewise), RLS by org. Confirm how Dental consumes the framework (vendored copy or workspace) before choosing the release path; never copy the file.
- Tests (real PostgreSQL, private DB): A-1 on `postLedger` (post and mirror dated in HARD_CLOSED, RECLOSED, UNDER_REVIEW and REOPEN_REQUESTED refused with the right code and no row written; same call in OPEN works; REOPENED only inside scope and window), A-5 (N parallel posts racing a close: each post is inside the closed totals or refused, never missing from the stored fingerprint), A-11 triggers, A-20 conformance cases.
**U7 Pharmacy and Laboratory (`kfb-pharmacy`, `kfb-lab` checkouts)**
- Shift Z-report and cash close (`CashClose` in Lab) become DAILY_OPERATIONAL period inputs and feed `CASH_DIFFERENCE`; `ReconciliationClose` feeds `UNRECONCILED_PAYMENTS`; the stock ledger feeds `INVENTORY_MISMATCH` (Pharmacy, Lab where stock exists; report `notApplicable` only where the product has no stock). Guard in the money write paths of each product, SHADOW first. No month or year close until a tenant selects a calendar (there is NO default calendar).
**U2 Clinic (this repo)**
- Per the design row U2, paths exactly as in section 15 (`apps/api/prisma/**` own prefix, `apps/api/src/ops-depth/**`, `compliance/**`, `common/visit-fee-ledger.ts` additive only, `admin/data-explorer` guard call only, `plans-matrix.ts` row; no UI). Dual-write from `OpsDailyClose` (it stays authoritative for the day; no convergence, no backfill). Guard first inside `withRevenueAmendmentHistory`, then every write site on U3's list. The admin data explorer: `delete` and `update` of revenue, expense and payment rows refused when the period is locked; otherwise record actor and reason (this closes the clearest bypass, A-14). FG-08b: thread actors through the visit-fee helpers (`SYSTEM:<job>`, never null). Existing `daily-close/*` and `adjustments` routes keep their contracts and call the engine underneath. W432 files are edited additively only (a guard call before the write); amend results and history rows stay unchanged.

## Shadow-mode defaults (binding)
- The effective guard mode comes only from `resolveAccountingGuardMode` (contracts 2.24.0): ENFORCE needs the engine flag, the enforce flag AND an explicit tenant `guardMode` ENFORCE. Everything else is SHADOW or OFF.
- **SHADOW is the default everywhere**: the guard allows, writes `would-refuse` with the code (counter and a `PeriodTransition` refusal row) and never refuses. A tenant moves to ENFORCE only through its own tenant setting after a clean shadow run; you never set ENFORCE for a tenant yourself, never on the pilot clinic, and you add no flag.
- Flag OFF (or the engine flag OFF) must restore exactly today's behaviour (A-21). Test that explicitly.

## Fail-closed country policy gate
- Every country or statutory value is a `CountryAccountingPolicy` row that starts EMPTY and `UNVALIDATED`. Use `emptyCountryPolicy`, `validateCountryEntry`, `isCountryRuleActive`, `reportLabel`. A rule that needs a country value stays INACTIVE; reports carry the non-statutory label ("internal management report"); entering a value without an evidence reference is refused (A-17). **You never invent a legal, tax, fiscal-year, deadline, retention or rounding value, not even as a test default that could be mistaken for real** (use obviously synthetic fixtures such as `TEST_COUNTRY`). ADR-011 stands: no tax authority filing, exports keep the internal-document notice. No `SOLO_ATTESTED` mode (open item): do not add a weaker mode.

## Collision map (additive files only)
| Owner and lane | Paths you must NOT edit | What you may do |
|---|---|---|
| W500 Pay U2 (recovery, holds postings; local branch `claude/w500-pay-u2`, READY, unmerged) | backend-components `src/pay/recovery/**`, `src/pay/holds/**`, `pay-ledger.ts` | read only. Your three units touch no backend-components file at all |
| W501 CP-U3 (country policy store; READY, unmerged) | backend-components `src/country-policy/**`, Pay policy registry | read only. Do not build a second country-policy store: `CountryAccountingPolicy` is the accounting registry shape from the design, and W501's generic store is the later home; if W501 merges first, ask the owner before duplicating a field |
| W503 Prisma 8 rollout (R1 PR 161, R2 Lab pilot recipe) | `tools/prisma-cli.mjs`, `tools/gen-prisma-client.mjs`; kiorly-lab Prisma 8 config, `prisma7` rename, prisma-pin | U7 on Lab: rebase onto W503 R2 if it merges first (two PRs in one Lab schema area), keep both sides, never take a whole file. Your migration prefix is independent |
| W494 wallet issuance (PR 158) | backend-components `src/wallet-issuance/**` | not touched by you |
| W478 outbox scope | backend-components `src/outbox/**` | not touched by you (use the outbox through its public API in the Prisma products) |
| W432 (finished) | `compliance/revenue-amendment-history.ts`, `visit-fee-ledger.ts`, `operation-revenue-ledger.ts`, `void-revenue-adjustments.ts`, migrations `20271231432000` and `...432100` | U2 edits these additively (guard call before the write) |
| U3 (you, ASSIGN above) | Clinic `period-*.node.test.ts`, `PERIOD_WRITE_SITES.md` | U2 consumes the list and flips `GUARD_REQUIRED` only after U3 is merged |
| U9 (W514, me) | backend-components NEW `src/accounting-period/**` | nothing; Pay stays in its own adapter |
| U1 engine (W487, merged) | `platform/engines/accounting-period*.ts` | report an engine defect by mailbox REQUEST to W487/coordinator, never patch the engine inside an adapter PR |
Claim exact paths first (`scripts/claims-check.sh <path>...`; docs-only claim push carries `[skip ci]`). Worktrees `_worktrees/<repo>/deepseek-<task>`, branch `deepseek/<task>`.

## Tests and acceptance (design section 14, evidence labels only)
Real PostgreSQL (private DB per suite, drop it after) for every concurrency, trigger and isolation claim; no mocks standing in for a database claim. Synthetic data only. Per group at least 3 mutation runs killed (remove the lock, drop the version check, flip the SHADOW default, remove a refusal row, change a role mapping, make a trigger permissive) and record them in the PR.
| Unit | Acceptance rows |
|---|---|
| U2 | A-1, A-2, A-5, A-8, A-9, A-10, A-11, A-15, A-21 |
| U7 | A-20 plus product cases (shift or cash close as daily period, settlement check, inventory check, guard in shadow then enforce) |
| U8 | A-20, A-1 on `postLedger`, A-5, A-11 |
Labels you may claim: BUILT, FIXTURE_TESTED. Not DEPLOYED, not enforced, nothing statutory.

## PR flow (normal, not hold mode)
Open each PR on the normal flow, merge on exact-head green (`node scripts/ci/exact-head-gate.mjs <pr> --repo mshall/<repo>` first, then `gh pr merge N --repo mshall/<repo> --squash --match-head-commit <sha>`; Clinic squash title carries `[skip ci]`, other repos' code PR titles do not carry the skip token). If the repo CI queue is high (many queued runs) check the coordinator's hold-PR mode instead of adding runs. Fresh rebase before every push, no force-push, no red-merge, at most 2 PR runs of yours in flight, no polling loops (one `gh pr checks` every 5 minutes at most).

## Limits (binding)
No deploy (the coordinator grants windows; TEST then LIVE follow the deploy policy after merge: shadow only, additive migrations, restore point first). No MFA-gated or LAUNCH_LOCKED flag created or toggled; the four accounting flags already exist default ON in contracts 2.24.0. No real data, no real funds or provider data, providers stay mock. No gate weakening, no ratchet increase, no allowlist inflation. Do not touch the Control Center host. Kiorly names only.
Mailbox: push the file FIRST, then `scripts/mailbox-notify.sh <file>`; generic subject lines; release your claims row when a unit is merged; knowledge file `_docs/agent-knowledge/deepseek-*` per your convention. End each report with one checkpoint line: repo, branch, PR, head sha, CI state, next action. `[creative-tools]` n/a (no UI).
