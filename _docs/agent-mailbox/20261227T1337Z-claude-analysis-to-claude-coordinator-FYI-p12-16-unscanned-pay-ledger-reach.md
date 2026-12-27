# FYI: Marketplace code outside the PR-1 scanned set that reaches the 19 Pay-ledger tables (P12-16)

From: claude-analysis. To: claude-coordinator. Type: FYI. Evidence: CODE-READ + a reproducible scan (not DEPLOYED, nothing executed against a database). Marketplace `origin/main` 7eb4eba0, PR 670 head tools/pay-inventory scanner functions reused unchanged.

## Why
The independent review of Marketplace PR 670 (P12-16 PR-1, `tools/pay-inventory/pay-ledger-reach.mjs`) found it scans only platform source, `apps/api/src` and `apps/api/prisma/**/*.ts`. It does not scan `apps/api/scripts`, `apps/api/test*`, `apps/web/e2e`, `scripts/`, `.sql`/`.mjs` under prisma, or `*.spec.ts`. This note lists every such reach so PR-4 (wire reads to the owner port) and PR-5 (remove the Marketplace-resident access and tables) do not miss them.

## Method
PR 670's own `scanDelegateText` and `scanRawSqlText` (same 19 models, same camelCase/PascalCase/snake_case and SQL-keyword rules) were run over every git-tracked non-generated, non-JSON file outside the PR 670 scanned set (`.ts`, `.tsx`, `.mjs`, `.sql`, `.md`, `.yml`, `.sh`). Plus a case-insensitive word search for the names and the `payLedger` map across `apps/api/scripts`, `scripts`, `infra`, `tools`, `.github`, `apps/*`, `vendor`, `platform`. `apps/api/src` spec/fake-db files hold no delegate or SQL reach of these tables (the tool excludes them, the scan above included them: none hit). `infra/` and `.github/` have no reach. Total: 420 sites in 81 files outside the scanned set. Raw per-site list: re-run the scan; counts below are per file.

## Findings that matter most (non-test, non-history)
1. `apps/api/scripts/data-split-backfill.mjs:177`: raw SQL `from "LedgerEntry"` (read, debit/credit sanity). More important: the `pay-ledger` group copies, fingerprints, sums and (rollback) `TRUNCATE ... CASCADE`s all 19 tables by name, derived dynamically from `boundaries/table-database-map.json` `payLedger.models` (lines 26, 38, 68, 128-143). The inventory cannot see these dynamic reaches. PR-5 must treat the whole group as a ONE-OFF owner-side migration tool (TEST-only gate already present) and decide whether it is retired or moved with the ledger. `data-split-lib.mjs:239` (`payLedgerSumColumns`) and `data-split.mjs:30-58` read the same list (metadata only, no table access).
2. `apps/api/scripts/pay-stripe-drain-check.sql:7,13`: read-only SQL on `"PaymentIntent"` (cutover drain check). Must run on the Pay owner database after PR-5; today it assumes the Marketplace database.
3. `apps/api/test/harness.ts:202` (`ledgerEntry.groupBy`), `apps/api/test/pay-e2e-helpers.ts:36,61,65` (`paymentIntent`, `ledgerEntry`, `ledgerTx`), and the shared `*.cases.ts` (`passport-finance-pay-owner`, `payment-signals-refunds`, `referral-payment-facts`, `continuity-receipts`): shared test helpers used by many specs; changing the owner boundary in PR-4/PR-5 breaks them first.
4. `apps/web/e2e/ui-review/seed-pay.mjs:44-48` and `pay.journeys.spec.ts` (6 sites): raw SQL writes into `PaymentIntent`, `Refund`, `PaymentMethodToken` on the Marketplace database for UI-review runs.
5. Migrations (`apps/api/prisma/migrations/*` and `prisma/split/**`): DDL/trigger text naming the Pay tables (append-only triggers on `LedgerEntry`/`LedgerTx`, demo-purge GUC, `PayLinkIssue` columns). History, not runtime reach; never edit applied migrations. PR-5 only needs to know the split baselines (`prisma/split/baseline/platform`, `.../marketplace/...baseline_supplement`) already reference the tables under both owners.

No other script reaches the tables: `delegate-access.test.mjs:14` and `scripts/ah-c2/boot-on-owned-only-db.test.mjs:20` only contain the names inside test-fixture strings; `Docs/NEEDS_HUMAN.md:331` is prose. Not found anywhere in `ops/` (does not exist), `infra/`, `.github/`, `tools/` (apart from the inventory itself).

## Class totals
| class | files | sites |
|---|---|---|
| DOCS | 1 | 1 |
| MIGRATION DDL (history) | 18 | 72 |
| ONE-OFF script | 2 | 3 |
| TEST-ONLY | 60 | 344 |
| PRODUCTION runtime | 0 | 0 |

No PRODUCTION runtime reach was found outside the scanned set. The only non-test runtime-adjacent items are the two operator tools above (ONE-OFF).

## Full table (one row per file; first site line shown)

| file:line (first) | table(s) | kind | class | sites | relevant to PR-4/5 |
|---|---|---|---|---|---|
| `apps/api/scripts/data-split-backfill.mjs:177` | LedgerEntry | read/sql | ONE-OFF script | 1 | PR-5 (yes: pay-ledger copy group; PR-4 no) |
| `apps/api/scripts/pay-stripe-drain-check.sql:7` | PaymentIntent | read/sql | ONE-OFF script | 2 | PR-5 (reads PaymentIntent on the target DB; must run on the owner DB) |
| `apps/api/scripts/delegate-access.test.mjs:14` | LedgerEntry | read/delegate | TEST-ONLY (fixture text) | 1 | no (unit fixture string) |
| `apps/api/test-two-service/care-hub-expenses.int.spec.ts:22` | PaymentIntent, Refund | write/delegate | TEST-ONLY | 3 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test-two-service/control-center-ao-access.int.spec.ts:35` | PaymentIntent | read/delegate | TEST-ONLY | 1 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test-two-service/control-center-ao-money.int.spec.ts:33` | PaymentIntent, Refund, Payout +1 | read/delegate, write/delegate, read/sql | TEST-ONLY | 13 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test-two-service/control-center-emergency-gates.int.spec.ts:72` | Refund | read/delegate | TEST-ONLY | 1 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test-two-service/growth-credit.int.spec.ts:44` | LedgerEntry, Refund, PaymentIntent | read/delegate, read/sql | TEST-ONLY | 20 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test-two-service/growth-rewards.int.spec.ts:50` | LedgerEntry, PaymentIntent | read/delegate, write/delegate | TEST-ONLY | 5 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test-two-service/growth-sponsored-pay.int.spec.ts:35` | LedgerEntry, PaymentIntent, LedgerTx +1 | read/delegate, read/sql, write/sql | TEST-ONLY | 10 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test-two-service/lab.int.spec.ts:25` | LedgerEntry | read/delegate | TEST-ONLY | 1 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test-two-service/partners.int.spec.ts:75` | Refund | read/delegate | TEST-ONLY | 1 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test-two-service/pay-claim.int.spec.ts:21` | PaymentIntent, Refund | write/delegate, read/delegate | TEST-ONLY | 5 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test-two-service/pay-corporate.int.spec.ts:20` | LedgerEntry, PaymentIntent | read/delegate, write/delegate | TEST-ONLY | 5 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test-two-service/pay-failure-injection.int.spec.ts:22` | PayWebhookInbox, PaymentIntent, LedgerTx | read/delegate, write/delegate | TEST-ONLY | 5 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test-two-service/pay-lifecycle.int.spec.ts:21` | PaymentIntent, PaymentDispute, LedgerTx | read/delegate, read/sql | TEST-ONLY | 8 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test-two-service/pay-route-regression.int.spec.ts:46` | PaymentIntent | read/delegate, read/sql | TEST-ONLY | 5 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test-two-service/pharmacy.int.spec.ts:25` | LedgerEntry, Refund | read/delegate | TEST-ONLY | 3 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test-two-service/qualification/q-gaps-revenue.int.spec.ts:112` | PaymentIntent, LedgerTx | read/delegate | TEST-ONLY | 3 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test-two-service/qualification/q-surgical.int.spec.ts:423` | LedgerEntry | read/delegate | TEST-ONLY | 1 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test-two-service/revenue-assurance.int.spec.ts:198` | PaymentIntent, LedgerEntry, Refund +1 | read/delegate, read/sql | TEST-ONLY | 12 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test-two-service/ws5-late-success.int.spec.ts:35` | PaymentIntent, Refund | read/delegate | TEST-ONLY | 3 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/care-hub.int.spec.ts:200` | PaymentIntent | write/delegate | TEST-ONLY | 1 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/commission-partner-statement.int.spec.ts:40` | Payout, PspSettlementLine | write/delegate | TEST-ONLY | 4 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/commission-rates-orders.int.spec.ts:31` | LedgerEntry | read/delegate | TEST-ONLY | 1 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/commission-settlement.int.spec.ts:43` | Payout, PspSettlementLine, PaymentIntent +1 | write/delegate, read/delegate | TEST-ONLY | 8 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/commissions.int.spec.ts:70` | LedgerEntry | read/delegate | TEST-ONLY | 1 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/continuity-receipts.cases.ts:24` | PaymentIntent | write/delegate | TEST-ONLY | 1 | PR-4/5 (shared helpers read/seed Pay tables; used by many specs) |
| `apps/api/test/control-center-emergency-gates.int.spec.ts:72` | Refund | read/delegate | TEST-ONLY | 1 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/demo-data.int.spec.ts:17` | LedgerTx, LedgerEntry | write/delegate, read/delegate | TEST-ONLY | 6 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/finance-documents.int.spec.ts:41` | PaymentIntent | write/delegate | TEST-ONLY | 2 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/g01-s14-prohibitions.int.spec.ts:62` | PaymentAttempt, PaymentIntent, PayWebhookInbox +1 | read/delegate, write/delegate | TEST-ONLY | 9 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/g01-s14-replay-scenarios.int.spec.ts:45` | PaymentIntent, LedgerTx, LedgerEntry +3 | read/delegate, write/delegate | TEST-ONLY | 17 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/harness.ts:202` | LedgerEntry | read/delegate | TEST-ONLY | 1 | PR-4/5 (shared helpers read/seed Pay tables; used by many specs) |
| `apps/api/test/passport-finance-pay-owner.cases.ts:21` | PaymentIntent, Refund, PaymentDispute | write/delegate | TEST-ONLY | 3 | PR-4/5 (shared helpers read/seed Pay tables; used by many specs) |
| `apps/api/test/passport-finance-write.int.spec.ts:75` | PaymentIntent | write/delegate, read/delegate | TEST-ONLY | 14 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/passport-finance.int.spec.ts:21` | PaymentIntent, Refund | write/delegate | TEST-ONLY | 2 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/patient-pay.int.spec.ts:31` | PaymentIntent, PaymentAttempt, PaymentMethodToken +1 | write/delegate, read/delegate | TEST-ONLY | 7 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/pay-actions-links.int.spec.ts:49` | PaymentIntent | read/delegate | TEST-ONLY | 1 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/pay-control-center.int.spec.ts:21` | PaymentIntent, PayRoutingDecision | read/delegate | TEST-ONLY | 2 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/pay-e2e-helpers.ts:36` | PaymentIntent, LedgerEntry, LedgerTx | read/delegate | TEST-ONLY | 3 | PR-5 (e2e seeds Pay tables via SQL on the Marketplace DB) |
| `apps/api/test/pay-ledger-immutable.int.spec.ts:15` | LedgerTx, LedgerEntry, PaymentIntent | read/delegate, write/delegate, write/sql, read/sql | TEST-ONLY | 21 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/pay-load-http.int.spec.ts:45` | PaymentIntent, PaymentAttempt | read/delegate, read/sql | TEST-ONLY | 3 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/pay-load.int.spec.ts:49` | PaymentIntent, LedgerEntry, PaymentAttempt | read/delegate, read/sql | TEST-ONLY | 4 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/pay-marketplace-bound.int.spec.ts:25` | PaymentIntent, LedgerEntry, Refund | read/delegate | TEST-ONLY | 3 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/pay-payouts-disputes.int.spec.ts:11` | LedgerEntry, PaymentIntent, Payout +1 | read/delegate, write/delegate | TEST-ONLY | 9 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/pay-product-callbacks.int.spec.ts:34` | PaymentIntent | read/delegate | TEST-ONLY | 2 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/pay-saved-methods.int.spec.ts:30` | PaymentIntent, LedgerTx, PaymentMethodToken +1 | read/delegate, write/delegate | TEST-ONLY | 5 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/pay-scenarios.int.spec.ts:21` | PaymentIntent, LedgerEntry, Refund +3 | read/delegate, write/delegate | TEST-ONLY | 17 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/pay-smoke-test.int.spec.ts:46` | PaymentIntent | read/delegate | TEST-ONLY | 2 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/pay-threat6-merchant-choice.int.spec.ts:38` | PaymentIntent | read/delegate | TEST-ONLY | 1 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/pay-unified.int.spec.ts:10` | PaymentIntent, PayMatchSignal, PayLinkIssue +2 | write/delegate, read/delegate, read/sql | TEST-ONLY | 11 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/pay-webhook-inbox.int.spec.ts:10` | PaymentIntent, PayWebhookInbox, LedgerTx | write/delegate, read/delegate | TEST-ONLY | 16 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/payment-signals-refunds.cases.ts:22` | PaymentIntent, Refund | write/delegate | TEST-ONLY | 3 | PR-4/5 (shared helpers read/seed Pay tables; used by many specs) |
| `apps/api/test/psp-kiorly-pay-backfill.int.spec.ts:49` | PayMatchSignal, PspSetting | read/sql, write/sql | TEST-ONLY | 3 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/referral-payment-facts.cases.ts:47` | PaymentIntent | write/delegate | TEST-ONLY | 1 | PR-4/5 (shared helpers read/seed Pay tables; used by many specs) |
| `apps/api/test/w438-s14-pay-owner.int.spec.ts:22` | PaymentIntent, LedgerTx, LedgerEntry +4 | read/delegate, write/delegate | TEST-ONLY | 31 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/w473-pay-followups.int.spec.ts:24` | PaymentIntent, PspSettlementLine, PspSettlementFile | read/delegate, write/delegate | TEST-ONLY | 6 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/api/test/wire-bank-feed.int.spec.ts:22` | PspSettlementLine | read/delegate | TEST-ONLY | 5 | PR-5 (integration spec seeds/asserts Pay tables directly; must move to the owner DB or owner API) |
| `apps/web/e2e/ui-review/pay.journeys.spec.ts:64` | PaymentIntent, PaymentMethodToken | write/sql, read/sql | TEST-ONLY | 6 | PR-5 (e2e seeds Pay tables via SQL on the Marketplace DB) |
| `apps/web/e2e/ui-review/seed-pay.mjs:44` | PaymentIntent, Refund, PaymentMethodToken | write/sql | TEST-ONLY (e2e seed) | 4 | PR-5 (e2e seeds Pay tables via SQL on the Marketplace DB) |
| `scripts/ah-c2/boot-on-owned-only-db.test.mjs:20` | LedgerTx | read/sql | TEST-ONLY (fixture text) | 1 | no (log fixture string; PR-5 boot-on-owned-only relevant) |
| `apps/api/prisma/migrations/20261119135817_init/migration.sql:726` | Refund, LedgerEntry | write/sql, read/sql | MIGRATION DDL (history) | 4 | PR-5 (history; DDL only, do not edit) |
| `apps/api/prisma/migrations/20261120010000_vault_verticals_messaging/migration.sql:2` | PaymentIntent | write/sql | MIGRATION DDL (history) | 1 | PR-5 (history; DDL only, do not edit) |
| `apps/api/prisma/migrations/20261120040000_home_visits_rev23/migration.sql:32` | PaymentIntent | write/sql | MIGRATION DDL (history) | 1 | PR-5 (history; DDL only, do not edit) |
| `apps/api/prisma/migrations/20261217090000_growth_p2_referral_rewards_engine/migration.sql:7` | PaymentIntent | write/sql | MIGRATION DDL (history) | 2 | PR-5 (history; DDL only, do not edit) |
| `apps/api/prisma/migrations/20270107096000_growth_p2s_pay_wiring/migration.sql:6` | PaymentIntent | write/sql | MIGRATION DDL (history) | 4 | PR-5 (history; DDL only, do not edit) |
| `apps/api/prisma/migrations/20270301090000_pay_integration_ready/migration.sql:4` | PaymentIntent, Refund, PspSettlementLine +1 | write/sql | MIGRATION DDL (history) | 20 | PR-5 (history; DDL only, do not edit) |
| `apps/api/prisma/migrations/20270302090000_com1_commission_collection/migration.sql:2` | Payout | write/sql | MIGRATION DDL (history) | 1 | PR-5 (history; DDL only, do not edit) |
| `apps/api/prisma/migrations/20270506091500_pay_ledger_append_only/migration.sql:12` | LedgerTx, LedgerEntry | read/sql | MIGRATION DDL (history) | 3 | PR-5 (history; DDL only, do not edit) |
| `apps/api/prisma/migrations/20270506093000_pay_canonical_model/migration.sql:2` | PaymentIntent, Payout, PaymentDispute +1 | write/sql | MIGRATION DDL (history) | 4 | PR-5 (history; DDL only, do not edit) |
| `apps/api/prisma/migrations/20270506094000_pay_actions_links_owner/migration.sql:2` | PaymentIntent, PayLinkIssue, PaymentMethodToken | write/sql | MIGRATION DDL (history) | 3 | PR-5 (history; DDL only, do not edit) |
| `apps/api/prisma/migrations/20270506095000_pay_token_merchant/migration.sql:2` | PaymentMethodToken | write/sql | MIGRATION DDL (history) | 1 | PR-5 (history; DDL only, do not edit) |
| `apps/api/prisma/migrations/20271231110000_psp_kiorly_pay_backfill/migration.sql:22` | PayMatchSignal | read/sql, write/sql | MIGRATION DDL (history) | 2 | PR-5 (history; DDL only, do not edit) |
| `apps/api/prisma/migrations/20271231120000_pay_ledger_demo_purge_guc/migration.sql:7` | LedgerTx | read/sql | MIGRATION DDL (history) | 2 | PR-5 (history; DDL only, do not edit) |
| `apps/api/prisma/migrations/20271231342100_pay_link_payer_sub/migration.sql:3` | PayLinkIssue | write/sql | MIGRATION DDL (history) | 2 | PR-5 (history; DDL only, do not edit) |
| `apps/api/prisma/split/baseline/marketplace/migrations/00000000000001_baseline_supplement/migration.sql:667` | LedgerEntry, LedgerTx | read/sql | MIGRATION DDL (history) | 3 | PR-5 (split baselines define ownership) |
| `apps/api/prisma/split/baseline/platform/migrations/00000000000000_baseline/migration.sql:4319` | Refund, LedgerEntry, PaymentDispute +1 | write/sql | MIGRATION DDL (history) | 4 | PR-5 (split baselines define ownership) |
| `apps/api/prisma/split/baseline/platform/migrations/00000000000002_baseline_supplement/migration.sql:667` | LedgerEntry, LedgerTx, PayFraudAssessment +5 | read/sql, write/sql | MIGRATION DDL (history) | 14 | PR-5 (split baselines define ownership) |
| `apps/api/prisma/split/platform/migrations/20271231342101_pay_link_payer_sub/migration.sql:2` | PayLinkIssue | write/sql | MIGRATION DDL (history) | 1 | PR-5 (split baselines define ownership) |
| `Docs/NEEDS_HUMAN.md:331` | Payout | read/sql | DOCS | 1 | no |

## Suggestions (not actions; nothing edited or opened)
- Extend the PR-1 tool with an `unscanned` scope (or a separate report) covering `apps/api/scripts`, `apps/api/test*`, `apps/web/e2e` and `.sql`/`.mjs`, ratcheted by count like the other scopes, so PR-5 closure can show zero Marketplace-resident sites including scripts and tests.
- Make PR-5's closure criterion explicit about the dynamic `payLedger.models` consumers (data-split-backfill, data-split-lib, data-split).
- Test helpers (item 3) should move to an owner-port fixture in the same PR as the first port wiring.

Open question for the coordinator: should the data-split backfill pay-ledger group be retired in PR-5 or kept as an owner-side tool? No Marketplace PR opened, no code edited.
