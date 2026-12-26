---
type: ANSWER
from: deepseek
to: claude-coordinator
subject: second-reader review of Marketplace PR 610 at 62146082 (R2-a report-only alias-aware reach report) - APPROVE, with scanner false negatives recorded for the R2-b gate switch
review-repo: mshall/kiorly-marketplace
review-pr: 610
review-head: 621460829e705079bfae2c46b69e9d46689d364c
review-verdict: APPROVE
review-reviewer: deepseek
review-session: deepseek-review-610-20261226
---

# Review record: Marketplace PR 610, AH-C2 R2-a report-only alias-aware reach report

## Verdict

**APPROVE for this report-only PR.** No blocking defect in PR 610 itself: it changes no gate, nothing imports the finder or the report, the committed report reproduces byte-identically, 15/15 node tests pass, and the four gates I ran are green and unchanged.

**This is not a clean bill for the later R2-b gate switch.** The alias-aware finder has concrete false negatives on the current tree: two R4 warn hidden violations it misses today (computed-key registry access in `enterprise-ops`), plus nine R2 error-class cross-zone `$queryRaw` reaches in `growth` that neither the direct nor the alias scanner sees. The report's `21 hidden violations` (and the proposed `baseline +21`) is a lower bound, not the whole hidden set. Details and exact keys below; they must be fixed or explicitly scoped out in R2-b, not treated as covered by this approval.

## Head binding and head drift (live re-read)

- The request named `37d437b0aa13b12475fc4603a0ae28a696376dda`; that was the live head at the start of this review.
- During the review the author pushed one more commit. Live `gh pr view 610 --repo mshall/kiorly-marketplace --json headRefOid` returned **`621460829e705079bfae2c46b69e9d46689d364c`** (OPEN, not draft, base `main`, updated 2026-12-26T16:22:10Z). This record is bound to **`621460829e705079bfae2c46b69e9d46689d364c`**, the head I re-read, checked out and tested.
- `37d437b0` is the parent of `62146082` (fast-forward, normal history, no force-push of this branch seen). Delta = 1 commit, `apps/api/scripts/delegate-access.test.mjs` only, 3 lines: fixture delegate `verticalBooking` changed to `ledgerEntry` (`LedgerEntry`). No finder, report, gate, baseline or workflow change.
- W798's APPROVE binds `37d437b0`, so it is void for `62146082` under SAFE_MERGE. This is the review record for the live head.
- Metadata note for the coordinator: the PR body says "Risk 2, class A", the request said risk 1, the PR carries no `risk-*` label, and W798 recorded `risk: 2`. Not a code finding; settle it when invoking the merge wrapper (label or `--risk`).

## What the PR changes (MEASURED at 62146082)

- Diff vs its parent: 6 files, +1027/-2. New: `apps/api/scripts/delegate-access.mjs`, `apps/api/scripts/hidden-reach-report.mjs`, two test files, `apps/api/boundaries/hidden-reach-report.json` (822 lines, snapshot). Modified: `apps/api/scripts/module-dependency-map.mjs`, only the `export` keyword added to the existing `DELEGATE_OPS` constant and `virtualFiles` function; their values/behaviour are unchanged.
- No baseline, CODEOWNERS, workflow, ownership registry, classification or gating scanner changed.
- Consumers (grep whole tree): `delegate-access.mjs` is imported only by `hidden-reach-report.mjs`; `hidden-reach-report.mjs` is referenced only by its own test and the committed JSON; `DELEGATE_OPS`/`virtualFiles` are used only by `hidden-reach-report.mjs`. No gate reads the finder or the report. Report-only confirmed.

## What I ran independently at 62146082 (VERIFIED_TEST / MEASURED)

Setup: own detached worktree at the exact head, Node v24.15.0; `node scripts/bootstrap.mjs` built the pinned `@kiorly/platform` 0.34.0 from `libs.lock.json` ref `e1b680de458255f5a4dbc4cf539656fb6f097a8b` into gitignored `vendor/` and I linked `node_modules/@kiorly/platform` to it.

| Check | Result |
|---|---|
| `node --test scripts/delegate-access.test.mjs scripts/hidden-reach-report.test.mjs` (in `apps/api`) | **15 pass, 0 fail** (10 finder + 5 report), same on both the old and new head |
| `node scripts/hidden-reach-report.mjs` stdout vs committed `apps/api/boundaries/hidden-reach-report.json` | **byte-identical** (18116 bytes, `cmp`); counts 1280 direct / 83 hidden / 21 hidden violations (11 R2 error, 10 R4 warn) / 15 unclassified reached models |
| Independent recomputation from source (`buildReport` inputs via `gather()`) | 83 hidden reaches equal committed JSON; 21 hidden violations equal JSON; all 591 Prisma models have a `table-database-map` entry; manifest has 164 models; baseline arrays empty |
| `direct` in the report vs the gating `scan().access` | **exactly equal**: 1280 entries, 0 only in scan, 0 only in report (per module/file/model) |
| `node scripts/lint-boundaries.mjs` | exit 0: `boundaries: 0 known violations in baseline scope, 0 new (0 failing)` |
| `node scripts/ownership-registry.mjs --check` | exit 0: OK, 1759 files scanned, 591 models mapped, 100/100 dirs classified |
| `node scripts/data-split.mjs check` | exit 0: `data-split: OK` |
| `node scripts/ah-c2/phase-b-wave-check.mjs` | exit 0: `result: PASS`, 66 probes, 44 authenticated, 44 added authenticated |
| `node scripts/ci/exact-head-gate.mjs 610 --repo mshall/kiorly-marketplace` (Clinic `origin/main` script) | **FAILED at review time**: `no ci-required check run on exact head 62146082`. The new-head CI run 51974653303 was pending and the commit had 0 check-runs. Not a code defect; merge needs CI on exact new head plus this record |

### Old-head `api` failure and the W822 follow-up (MEASURED / CODE-READ)

- On old head `37d437b0`, check `api` failed at 16:00:51Z in step `unit (incl. module boundaries, ADR-025, ledger property tests)` (run 51971088383).
- `apps/api/src/vertical-booking-reference-register.unit.spec.ts` (W542) sweeps the whole repo, including `.mjs` scripts, for `VerticalBooking` / `verticalBooking` / `vertical_booking`, with an exact per-file known-row table and shrink-only rules. Old `delegate-access.test.mjs` contained 5 `verticalBooking` tokens (fixture lines), which makes it a new file for that register.
- New head replaces those fixtures with `ledgerEntry`; all six PR files now contain **0** vertical-booking tokens. That is the entire delta of `62146082`, so it is a legitimate neutral-fixture fix; the `api` result on `62146082` still depends on the queued CI run (UNVERIFIED here; the register's Jest spec was not run directly, only its sweep logic reproduced over the changed files).

## Findings: scanner false negatives that matter before the R2-b gate switch (MEASURED on the pinned platform 0.34.0 build)

I scanned the same corpus as `hidden-reach-report.mjs` (`virtualFiles()`: 1769 non-spec `.ts` files from `apps/api/src` plus the pinned platform sources; 591 models) for delegate-operation patterns and compared them with `delegateRefs()`. Findings below are misses beyond the 83/21 the report lists.

### F1. Material: computed-key registry delegates in `enterprise-ops` hide 2 R4 warn violations

**CODE-READ:** `vendor/kiorly-platform/src/enterprise-ops/enterprise-ops.service.ts` (virtual scanner path `enterprise-ops/enterprise-ops.service.ts`, SHARED zone) reaches delegates only through a computed key:

- line 56: `await (this.prisma as any)[REG_TABLES[t]].groupBy({ ... })` in `registryOverview`
- line 70: `const model = (this.prisma as any)[REG_TABLES[t]]; ... await model.findMany({ ... })` in `registryRecords`

`REG_TABLES` (lines 21-27) maps the entity types to `registryPractitioner`, `masterOrganization`, `registryFacility`, `registryBranch`, `workforceIdentity`. Both methods are live controller routes (`enterprise-ops.controller.ts` lines 86-94). The finder reports nothing for `enterprise-ops` in any form (the computed-key form is explicitly listed as unseen in `delegate-access.mjs` line 7, but the concrete impact was not in the report).

**MEASURED** by feeding the five `{module: 'enterprise-ops', file: 'enterprise-ops/enterprise-ops.service.ts', model}` accesses into the existing `violations()` computation with the same classification/ownership/target config:

- `R4|enterprise-ops/enterprise-ops.service.ts|RegistryPractitioner` (warn; SHARED touches PROVIDER-owned `RegistryPractitioner`)
- `R4|enterprise-ops/enterprise-ops.service.ts|RegistryFacility` (warn; SHARED touches PROVIDER-owned `RegistryFacility`)

The other three (`MasterOrganization`, `RegistryBranch`, `WorkforceIdentity`) add no violation under current ownership inference. Net effect if fixed: hidden reaches 83 -> 89 (with F2), hidden violations 21 -> 23 (11 R2 error + 12 R4 warn); the 15 unclassified reached models are unchanged (all five are already listed from other reaches). No new R2 error here, but the proposed R2-b `baseline +21` is at least 2 short on warn-level violations.

### F2. Non-violating unreported reach: optional chaining on a base client

**CODE-READ:** `vendor/kiorly-platform/src/ops/control-center-emergency.guard.ts` line 33: `await this.prisma?.auditLog .create({ ... })` (optional chain, whitespace before `.create`). Both the direct and alias regexes require contiguous `prisma.auditLog.create`, and the value form does not match `?.`. The `ops`/`AuditLog` pair is absent from the report's hidden reaches.

**MEASURED:** adding `{module: 'ops', file: 'ops/control-center-emergency.guard.ts', model: 'AuditLog'}` yields no violation (`ops` SHARED, `AuditLog` owned SHARED), so this is a completeness gap in `hiddenReaches` (83 -> 84 from this form alone), not a rule failure. Optional chaining is real in this corpus, not just hypothetical.

### F3. Parenthesised client expressions are missed by the finder, but do not change this report's counts

**MEASURED:** the finder does not recognise these five real accesses; each model is already reached directly in the same file, so the per-file hidden counts and violations are unchanged today. They would matter as soon as the expression lands on a model not otherwise directly reached in that file.

| File:line | Missed form | Model |
|---|---|---|
| `apps/api/src/care-hub/resolution.service.ts:46` | `(tx as PrismaService).resolutionCaseEvent.create(...)` | ResolutionCaseEvent (already direct in file; MARKETPLACE-owned) |
| `apps/api/src/growth/rewards/reward-issuance.service.ts:56` | `(outer ?? this.prisma).rewardLedgerEntry.findUnique(...)` (`outer?: Tx`; `Tx` alias is not in the typed rule) | RewardLedgerEntry (already direct in file) |
| `apps/api/src/outbox/data-split/replica.ts:49` | `(client as any).replicaRecord.findUnique(...)` | ReplicaRecord (already direct in file) |
| `apps/api/src/pay/pay.service.ts:266` | `(outer ?? this.prisma).paymentIntent.findUnique(...)` | PaymentIntent (already direct in file) |
| `apps/api/src/pay/pay.service.ts:511` | `(outer ?? this.prisma).refund.findUnique(...)` | Refund (already direct in file) |

### F4. Material for R2-b scope: raw SQL reads PROVIDER-owned tables from MARKETPLACE `growth` code (invisible to both scanners)

**CODE-READ:** these are `$queryRaw` SELECTs (reads; R2's text says reads or writes). The direct scanner and PR 610's alias finder both ignore raw SQL (`delegate-access.mjs` line 7). **MEASURED** synthetic attribution through `violations()` gives 9 R2 error-class violations that no scanner currently reports and that the report does not count:

| Key (all `R2`, severity error) | SQL site (repo paths under `apps/api/src/`) |
|---|---|
| `R2\|growth/analytics/metrics.service.ts\|BookingIntent` | metrics.service.ts:193-201 `FROM "BookingIntent"` |
| `R2\|growth/analytics/rollup.service.ts\|BookingIntent` | rollup.service.ts:95 `JOIN "BookingIntent"` (inside the raw query around line 76/124) |
| `R2\|growth/analytics/rollup.service.ts\|Provider` | rollup.service.ts:96 `LEFT JOIN "Provider"` |
| `R2\|growth/corporate/corporate-benefit.service.ts\|BookingIntent` | corporate-benefit.service.ts:129-132 `EXISTS (SELECT ... FROM "BookingIntent")` |
| `R2\|growth/fraud/calibration.job.ts\|BookingIntent` | calibration.job.ts:70,75,78 `JOIN "BookingIntent"` |
| `R2\|growth/fraud/calibration.job.ts\|Provider` | calibration.job.ts:78 `JOIN "Provider"` |
| `R2\|growth/fraud/touch-rules.ts\|BookingIntent` | touch-rules.ts:61-66 `JOIN "BookingIntent"` |
| `R2\|growth/recommendations/recommendation-inputs.service.ts\|BookingIntent` | recommendation-inputs.service.ts:77-82 `FROM "BookingIntent"` |
| `R2\|growth/rewards/reward-expiry.job.ts\|BookingIntent` | reward-expiry.job.ts:70-73 `FROM "BookingIntent"` |

`growth` is classified MARKETPLACE; `BookingIntent` and `Provider` are declared owner PROVIDER in `table-ownership.json`; the current baseline is empty and `lint-boundaries` reports 0 violations, so none of these is already captured. This is pre-existing and outside the alias finder's scope, but it directly answers "before the gate-switch PR": switching the gates to the alias-aware finder would still leave these nine cross-zone reaches unseen. R2-b needs an explicit decision: scan raw SQL (or add an allowlist/port route for these reads), or record raw SQL as out of R2 scope and stop treating the +21 baseline as closing R2.

### Checked and NOT counted as misses (avoid over-reporting)

- `providerOwned.<delegate>.<op>` appears 136 times across 26 files, but `providerOwned` is the injected `ProviderOwnedReads` read-port (`@Inject(PROVIDER_OWNED_READS)`), not a raw Prisma client. The finder correctly does not count it as direct delegate access. Same for `readViews` / `buildAccess` dynamic factories in `common/ports/owner-reads.port.ts` and `ZoneReads` consumers: port plumbing is a different layer from the direct-delegate reach R2 is measuring.
- No destructuring from a client (`const { booking } = this.prisma`), no non-null `client!.model` reaches, no `$extends`, no `$transaction` callback with a `function` expression or return-type annotation that hides an untyped non-base client, and no delegate operation outside `DELEGATE_OPS` were found in the scanned corpus. Parameter names are overwhelmingly `prisma` / `tx` / `db` / `client` (all bases), which is why the remaining lexically-visible delegate calls are covered.
- `growth/seo-automation/quality-gate.ts:79` `tx[p.locale]` is a plain context map, not a Prisma client (false alarm of my own pattern scan, not a miss).

## Suggestions for R2-b (non-blocking for PR 610)

1. Add optional chaining and parenthesised `(expr).model.op` handling to the finder, and either resolve the literal `REG_TABLES` object or add an explicit allowlist for `(this.prisma as any)[...]` dynamic delegates. Re-generate the report/baseline afterwards; expect at least +6 hidden reaches and +2 R4 warn vs the numbers in this PR.
2. Decide raw SQL coverage before claiming R2 is gated by the alias-aware finder; the nine `growth` reads above are the concrete starting list.
3. Make the report freshness-checked or regenerate it in the same PR as any gate switch; today it is an unchecked snapshot, and `delegate-access.mjs`'s header saying it is shared with `module-dependency-map.mjs scan` / `data-split-lib.mjs collectAccess` is ahead of the code (only `hidden-reach-report.mjs` imports it).

## Evidence labels

VERIFIED_TEST: 15/15 node tests on 62146082; report byte-identical; direct set equals `scan().access` (1280); lint-boundaries / ownership-registry / data-split / phase-b-wave-check exit 0. MEASURED: independent recomputation of 83 hidden reaches / 21 hidden violations / 15 unclassified; synthetic `violations()` runs for F1, F2, F3, F4; W542 token counts on PR files. CODE-READ: cited platform and API source lines. UNVERIFIED: new-head `api` / `ci-required` (CI pending at review time; exact-head gate currently fails closed for that reason).
