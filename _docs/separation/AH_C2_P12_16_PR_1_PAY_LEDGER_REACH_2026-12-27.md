# AH-C2 P12-16 PR-1: pay-ledger reach inventory, snapshot and count ratchet (Marketplace, tooling and tests only)

Status: **BUILT + FIXTURE_TESTED** (offline Node tests, 14 killed checker mutants); **UNVERIFIED** exact-head CI at write time; **NOT DEPLOYED**; no P12-16 closure criterion is claimed and nothing here marks one MET. Marketplace PR **670** OPEN, head `191fef785e6746a21084704c635cccfbd42ce86c` (branch `deepseek/p12-16-pr1`), base `origin/main` `7eb4eba0403cd6f63e6d83ebf27f0d5b2577b31e`. No production runtime code changed: only a new read-only offline tool with its snapshot, tests and README under `tools/pay-inventory/`, plus one additive CI step in the `api` job (`.github/workflows/ci.yml`). No deploy, flag, gate, pin bump, migration, Prisma change or product code.

Work item: `_docs/agent-mailbox/20261228T1730Z-deepseek-to-claude-coordinator-ANSWER-parked-rows-unblock-dependency-chain.md` section 3 / chain B (`P12-16 PR-1`: "a reproducible inventory script and a committed snapshot … parameterised by model … extended to the other 19 money tables; a CI check that the count has not grown") and `_docs/separation/AH_C2_P12_16_PAY_OWNER_INVENTORY_2026-12-27.md` section 8 row PR-1, with section 5 (the other money tables) and section 9 (re-run at the pin P12-16 actually uses).

## 0. Claims checked first

- Clinic `_docs/LLM_HANDOFF.md` section 0b (fresh `origin/main` `6fe9b7c18`): no claim row, branch or open PR for P12-16 PR-1 existed. Marketplace `gh pr list`: open 666 (P12-02-5a slice 3), 665 (P12-31 slots, pin 0.66.0), 664 (Phase B ledger CI), 655 (draft P12-04), 581 (draft P5); none is P12-16 PR-1. Only `claude/w889-p12-16-pr3` (local, PR-3 publisher, W889) touched P12-16 and is not this slice.
- Claim row `DeepSeek P12-16 PR-1, Marketplace pay-owner / Pay-ledger read inventory script and count ratchet` pushed first to Clinic `main` as `8e22c2c5f` (`docs(claims): … [skip ci]`; `ci-admission --class docs --repo kiorly-clinic` exit 0).
- Base pin at this head: Marketplace `libs.lock.json` platform `1d9651358e6407d4961306e86443350eceabb933`, version **0.64.0** (not 0.65.0; the P12-16 pin bump remains PR-4 work, not PR-1). The checker reads the installed `@kiorly/platform` source at that pin (`vendor/kiorly-platform`, built by `node scripts/bootstrap.mjs` from the pinned commit, linked as `node_modules/@kiorly/platform`); it never fetches anything.
- `.github/workflows/ci.yml`: PR 664 is the only open PR touching it, adding at the end of the `static` job (at the `two-service shard plan` step). This PR's one step is in the `api` job instead (after `unit`), a different region, to avoid a textual conflict with 664.

## 1. What changed (5 files, +4268 / -0; tooling, tests and one CI step only)

| File | Change |
|---|---|
| `tools/pay-inventory/pay-ledger-reach.mjs` | NEW. Offline read-only inventory + ratchet CLI (`--check`, `--strict`, `--out <json>`, `--baseline <file>`, `--platform-dir <dir>`, `--write-baseline`). Exit codes 0 pass / 1 ratchet violated (or warning under `--strict`) / 2 usage or input. |
| `tools/pay-inventory/pay-ledger-reach-baseline.json` | NEW committed snapshot, schema `ah-c2-pay-ledger-reach-baseline/1`, pin `1d965135` 0.64.0: every delegate site (`scope`, `file`, `model`, `op`, `kind`, `line`) and every raw SQL mention (`scope`, `file`, `model`, `kind`, `line`), totals per model, pin. CODE-READ. |
| `tools/pay-inventory/pay-ledger-reach.test.mjs` | NEW. 41 offline tests: scanners (kind, exact line, comments, optional chaining, multi-line chains, same-line double calls, 19-model parameterisation, table-name boundaries, snake/qualified spellings), tree scope/filter rules, totals, baseline build/round-trip, ratchet mutants (added/raised/lowered/stale, strict, scopes, raw SQL separation), CLI exit codes and pin/model drift, real-tree pins. |
| `tools/pay-inventory/README.md` | NEW. Commands, counting rules, scope table, ratchet and regeneration policy, inventory at 0.64.0, lower bounds, relation to PR-2..PR-6. |
| `.github/workflows/ci.yml` | +6 lines in the `api` job only: step `pay-ledger reach inventory and count ratchet (AH-C2 P12-16 PR-1)` running `node --test tools/pay-inventory/pay-ledger-reach.test.mjs && node tools/pay-inventory/pay-ledger-reach.mjs --check`. YAML parses (19 jobs, step present in `api`). |

No generated file, OpenAPI export, naming/flag inventory, ownership registry, manifest, lockfile, package.json or pin is touched.

## 2. What is counted

- **Models:** the 19 `payLedger.models` of `apps/api/boundaries/table-database-map.json` (`PaymentIntent` plus `LedgerEntry`, `LedgerTx`, `PayFraudAssessment`, `PayKillSwitch`, `PayLink`, `PayLinkIssue`, `PayMatchSignal`, `PayOrgProviderPref`, `PayRoutingDecision`, `PayWebhookInbox`, `PaymentAttempt`, `PaymentDispute`, `PaymentMethodToken`, `Payout`, `PspSetting`, `PspSettlementFile`, `PspSettlementLine`, `Refund`). The list is hard-coded in the checker and validated against the map (set and order); a drift of either fails.
- **Classes:** `delegates` — a Prisma delegate call site per `(camelCase delegate | PascalCase model)` + optional chaining + operation: reads `findMany|findFirst|findFirstOrThrow|findUnique|findUniqueOrThrow|findRaw|count|aggregate|aggregateRaw|groupBy`, writes `create|createMany|createManyAndReturn|update|updateMany|updateManyAndReturn|upsert|delete|deleteMany|deleteManyAndReturn`; one site per call expression (two calls on one line are two sites; multi-line chains keep the model line). `rawSql` — an SQL keyword immediately followed by the table name: `FROM|JOIN|INTO` read; `INSERT INTO|UPDATE|DELETE FROM|TRUNCATE [TABLE]|ALTER TABLE|DROP TABLE|MERGE INTO` write; quoted Prisma model (`"PaymentIntent"`) or snake_case (`payment_intent`), optionally schema-qualified; one site per keyword + table mention. Comments are blanked with newlines kept.
- **Scopes:** `platform` = installed `@kiorly/platform/src` at the pin (backend-components; Pay owner engine + shared modules); `marketplace` = `apps/api/src`; `tooling` = `apps/api/prisma/**/*.ts` (no `generated/`, no `.sql`). Excluded: `*.spec.ts`, `*.test.ts`, `*.d.ts`, `*.fake-db.ts` test doubles (notably `pay/orchestration/pay-orchestrator.fake-db.ts`), generated client, `.sql` migrations, `apps/api/test*`, `apps/api/scripts`, every table outside `payLedger`, nested `include`/join reads of another money table.

## 3. Inventory at `@kiorly/platform` 0.64.0 (CODE-READ, measured by the checker; committed snapshot = this scan)

| Scope | Delegate sites | Raw SQL sites |
|---|---|---|
| `platform` | 342 (217 read, 125 write) in 29 files | 20 (20 read, 0 write) in 3 files |
| `marketplace` (`apps/api/src`) | 1 (1 read, 0 write) in 1 file | 5 (5 read, 0 write) in 3 files |
| `tooling` (`apps/api/prisma/**/*.ts`) | 10 (3 read, 7 write) in 2 files | 7 (2 read, 5 write) in 1 file |
| **Total** | **353 (221 read, 132 write) in 32 files** | **32 (27 read, 5 write) in 7 files** |

Delegates per model (all scopes):

| Model | Sites | Read | Write | Files |
|---|---:|---:|---:|---:|
| LedgerEntry | 7 | 7 | 0 | 5 |
| LedgerTx | 15 | 10 | 5 | 7 |
| PayFraudAssessment | 3 | 1 | 2 | 1 |
| PayKillSwitch | 10 | 7 | 3 | 3 |
| PayLink | 6 | 3 | 3 | 1 |
| PayLinkIssue | 18 | 9 | 9 | 4 |
| PayMatchSignal | 7 | 3 | 4 | 1 |
| PaymentAttempt | 25 | 14 | 11 | 7 |
| PaymentDispute | 16 | 13 | 3 | 7 |
| PaymentIntent | 148 | 89 | 59 | 25 |
| PaymentMethodToken | 8 | 5 | 3 | 2 |
| PayOrgProviderPref | 2 | 1 | 1 | 1 |
| Payout | 23 | 17 | 6 | 9 |
| PayRoutingDecision | 5 | 4 | 1 | 4 |
| PayWebhookInbox | 11 | 5 | 6 | 1 |
| PspSetting | 4 | 3 | 1 | 1 |
| PspSettlementFile | 5 | 4 | 1 | 2 |
| PspSettlementLine | 8 | 4 | 4 | 3 |
| Refund | 32 | 22 | 10 | 11 |

**`PaymentIntent` reproduces W799 at the pin:** `platform` **145 sites (88 read, 57 write) in 22 files** vs W799's recorded 145 (88 reads: 53 POINT + 24 LIST + 11 AGG; 57 writes) in 22 files — exact. Per-file totals match W799 section 2.3 (`pay/pay.service.ts` 63, `pay/orchestration/pay-orchestrator.service.ts` 37, `pay/orchestration/pay-control-center.controller.ts` 7, `pay/pay-reads.handle.ts` 6, `pay/pay-reconcile.service.ts` 5, `pay/pay-unified.service.ts` 5, `pay/dev-pay.controller.ts` 3, `pay/orchestration/pay-link-reconcile.ts` 3, `pay/orchestration/pay-control-plane.service.ts` 2, `pay/pay-order.handle.ts` 2, `pay/pay-ledger.ts` 1, `pay/pay-payouts.service.ts` 1, `pay/orchestration/pay-started-sweeper.ts` 1, `pay/refund-destination.service.ts` 1; callers `commissions` 2, `enterprise-ops` 1, `family-hub` 1, `finance-documents` 1, `ops` 2, `patient-pay` 1). The W799 exclusion of the test double `pay-orchestrator.fake-db.ts` is required and reproduced (including it would add 1 site and a 23rd file). **Line numbers moved** since `e1b680de` (the source grew; e.g. `pay/pay.service.ts` first site at :92 not :88) and are informational in the snapshot. Across all scopes `PaymentIntent` is 148 sites (89 read, 59 write) in 25 files: add the 1 Marketplace delegate and the 2 demo-tooling writes.

**Marketplace residue — exactly the hazards W799 named (M-1..M-4):**

| Class | Site | Finding |
|---|---|---|
| delegate | `apps/api/src/revenue-assurance/ra-finance.service.ts:174` `paymentIntent.findUnique` | M-1 in-transaction fallback (removed by PR-4) |
| raw SQL | `growth/rewards/reward-expiry.job.ts:73`, `:75` `FROM "PaymentIntent"` | M-2 (replaced by N-6 `bookingsWithCaptured`) |
| raw SQL | `growth/corporate/corporate-benefit.service.ts:131` `FROM "PaymentIntent"` | M-3 (replaced by N-6) |
| raw SQL | `growth/rewards/reward-reconcile.job.ts:56` `FROM "PaymentIntent"`, `:65` `FROM "Refund"` | M-4 (replaced by N-7 `refundFactsByIds`) |

**Extension to the other 18 money tables (W799 section 5 counts were UNVERIFIED; now measured, findings only, nothing converted):** e.g. `commissions` also touches `Payout` (4 delegate sites: `commission-query.service.ts:100` count + findMany, `:156`, `commission-settlement.service.ts:31`), `LedgerTx` (`commission-collection.service.ts:219,234`) and `PspSettlementLine` (`commission-settlement.service.ts:34`); `ops/executive-dashboard.service.ts` 6 aggregates (`LedgerEntry` x2, `Refund`, `PspSettlementLine`, `PaymentDispute` x2) and `ops/internal-dashboards.service.ts` 4 (`LedgerTx.count`, `Payout.groupBy`, `Refund.groupBy`, `PspSettlementFile.findFirst`) plus its `PaymentIntent.findUnique`; `patient-pay.service.ts` reads `PaymentMethodToken` and `Refund` delegates as well as `PaymentIntent`. Raw SQL: `platform` 20 mentions in `accounting-period/pg-ledger-reader.ts` (2), `pay/pay-reconcile.service.ts` (14), `pay/pay.service.ts` (4), all owner-engine reads; `tooling` 7 mentions in the `demo/seed-demo.ts` reset (5 writes, 2 reads); `marketplace` the 5 above. All of it is in the snapshot (`--out report.json` gives totals only; the baseline lists every site).

## 4. Ratchet

`--check` aggregates baseline and fresh scan by `(via, scope, file, model, kind)` and fails (exit 1) on a key not in the baseline (**new site**) or a count above the baseline (**raised count**). Lower counts and vanished sites are warnings; `--strict` makes warnings failures. A `libs.lock.json` platform pin different from the snapshot pin is a **warning** ("the snapshot is stale, regenerate after review") and fails only under `--strict`: the CI step is non-strict, so a pin bump with equal or lower counts does not turn main red, while any count growth does. A baseline model list differing from the checker/model map fails. Message hints are scope-specific: `marketplace` → route through the owner port/command (PR-2..PR-5), never add to the baseline; `tooling` → remove the direct money-table access; `platform` → owner-engine growth recorded in the pin-bump PR after review. Regeneration (`--write-baseline`) is only for lower counts or a reviewed finding.

## 5. Verification (local, offline; no database, no network)

Commands run in the worktree `_worktrees/kiorly-marketplace/deepseek-p12-16-pr1` after `node scripts/bootstrap.mjs` built the pinned platform (0.64.0, pin `1d9651358e`) and `node_modules/@kiorly/platform` was linked:

```
node --check tools/pay-inventory/pay-ledger-reach.mjs                       # OK
node --check tools/pay-inventory/pay-ledger-reach.test.mjs                  # OK
node tools/pay-inventory/pay-ledger-reach.mjs --write-baseline             # exit 0; baseline written (353 delegates, 32 raw SQL)
node tools/pay-inventory/pay-ledger-reach.mjs --check --strict             # exit 0; PASS, 353 delegates / 32 raw SQL at pin 0.64.0
node --test tools/pay-inventory/pay-ledger-reach.test.mjs                  # 41 tests, 41 pass, 0 fail (~2.4 s)
git diff origin/main...HEAD --check                                        # clean; YAML ci.yml parses (19 jobs)
```

`node --test` covers 17 scanner/tree/totals/baseline tests, 6 ratchet comparison tests, 7 CLI tests, 4 real-tree tests and 7 more fixture tests (41 total). The real-tree tests re-scan the installed pinned platform and `apps/api/src` + `apps/api/prisma`, assert no added/raised entry and pin the headline counts (`PaymentIntent` platform 145 / 88 read / 57 write / 22 files; totals 353 / 221 / 132 in 32 files; 19 models).

**Checker mutants (each applied alone to `pay-ledger-reach.mjs`, full test file run, then restored and sha256-verified):**

| Mutant | Change | Result |
|---|---|---:|
| X1 | disable the delegate scan | KILLED |
| X2 | disable the raw SQL scan | KILLED |
| X3 | classify write operations as reads | KILLED |
| X4 | stop excluding `*.fake-db.ts` test doubles | KILLED |
| X5 | stop skipping `generated/` in the tooling scope | KILLED |
| X6 | `compare` ignores the `rawSql` class | KILLED |
| X7 | drop `scope` from the ratchet key | KILLED |
| X8 | ignore raised counts (only new keys fail) | KILLED |
| X9 | `--strict` does not promote warnings | KILLED |
| X10 | drop the raw SQL table-name boundary | KILLED |
| X11 | drop the quoted Prisma-model spelling from raw SQL | KILLED |
| X12 | moved platform pin never detected | KILLED |
| X13 | baseline model-list drift not checked | KILLED |
| X14 | classify raw SQL writes as reads | KILLED |

All 14 mutants killed (X5 survived the first round — no test exercised `scanAll` over a tooling `generated/` directory — a test was added and X5 re-run KILLED). Script restored and sha256-verified. Hashes at the committed head: script `b344fb507e4b9ddfd063105d4a41eeebb59bdc44f10106489c84bfc4b9755d6f`, tests `ffe3208b2e21db96365defc30bbaecbef22962e84360541e303ebf0536048976`, baseline `5e6479b92b0096d10bdf9708ae2798d259f439aed8efaa6cdd63d5e48cef0d5d`, README `fea9e68d9de29f61d0588bcd445e4a868198bf2f988cca4204c4a37ac910a2da`. No red-first claim is made for the checker itself (the checker and its tests were written together in this pass); the red controls are the 14 killed mutants and the fixture negative cases.

**Not run locally:** full API CI (typecheck/lint/jest unit, integration, two-service), GitHub Actions. The change adds no TypeScript to `apps/api`; only `.mjs` files under `tools/` and one ci.yml step. Exact-head CI is UNVERIFIED until the run completes; the new step runs in the `api` job after `unit` with the pinned platform already built by setup.

## 6. Admission, PR and exact head

- Pre-push admission: `node scripts/ci/ci-admission.mjs --class pr --repo kiorly-marketplace` — **exit 0 OK at 13:09:14Z (account queued=0, in_progress=2, reads_failed=0; kiorly-marketplace queued=0, in_progress=1). Earlier attempts: exit 10 DEFER (queued 7..24) and exit 20 UNKNOWN during a GitHub Actions-API HTTP 403/429 window (token reset 13:08:56Z); none was pushed on**
- Marketplace PR: **670** (base `main`, head branch `deepseek/p12-16-pr1`, head `191fef785e6746a21084704c635cccfbd42ce86c`).
- Exact-head CI: workflow run **52113419578** (`ci`) queued at 13:09:55Z on the exact head `191fef785e6746a21084704c635cccfbd42ce86c`; `gh pr checks 670` showed only `abandon superseded CI` pending at write time. Result not claimed here; UNVERIFIED until the exact-head run completes.
- Clinic claim row first: `8e22c2c5f`; this evidence note, the mailbox ANSWER and the review REQUEST are docs-only `[skip ci]`; review requested from `kimi` and `claude-independent-reviewer` bound to the exact head.

## 7. Residual limits (recorded in README and script header; not waived)

- Lower bound: dynamic delegates (`prisma[name]`), receivers under other identifiers, `include`/join reads of another money table, runtime-built or split raw SQL, other table spellings/schemas, SQL migration DDL, the generated Prisma client, spec/test/test-double files, `apps/api/scripts` and every table outside `payLedger` are not seen. A non-SQL string that reads like SQL naming a money table can be a false positive; it is reported, never hidden.
- `platform` is the installed package source at the `libs.lock.json` pin, not an arbitrary branch; the snapshot records the pin and its staleness is a warning (strict: failure).
- The owner-engine bulk (342 delegate sites, 20 raw SQL mentions at 0.64.0) is ratcheted too: any growth there fails the Marketplace check until the reviewed snapshot is regenerated in the pin-bump PR. The `marketplace` and `tooling` residue is ratcheted and must only go down.
- This is an inventory and ratchet (CODE-READ tooling), not a dynamic reachability proof and not a P12-16 closure claim. PR-2 (N-1..N-5 on `payReads`, backend-components), PR-3 (N-6/N-7), PR-4 (Marketplace wiring), PR-5 (unmount/route) and PR-6 (TEST-image tests) remain separate and unopened by this pass. The P12-16 pin is still 0.64.0; PR-4 still needs the move to the bc version that carries the merged PR-2/PR-3 ops.
