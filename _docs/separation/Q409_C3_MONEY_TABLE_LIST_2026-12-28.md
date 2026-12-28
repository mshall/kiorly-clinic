# Q-409: C3 money-table list, 14 vs 15 (28 Dec 2026)

Queue row Q-409 (cursor; risk 2; SEPARATION-CRITERION C3). Evidence label: **FIXTURE_TESTED** (scratch `postgres:16-alpine`, server 16.13, synthetic data, no TEST, LIVE or AWS contact). C3 is **not** marked MET. Statuses: matrix change BUILT (this PR); `c20` change PROPOSED (not applied); TEST NOT_RUN; LIVE NO.

Inputs: Clinic `origin/main` `590248da0` (branch rebased; replay run on identical file content before the rebase) (PR 916 merged as `8fb9f407`, so `scratchDoc` already sets `kiorly.pay_ledger_guard = 'deny'`); Provider `mshall/kiorly-provider-services` `origin/main` `c1063c65` (read only); grant document `providersplit-roles-apply.sql` sha256 `cde93448…cf378` (unchanged).

## 1. Code-read table (names only)

Provider files: `A` = `apps/api/prisma/migrations/20271225900001_pay_ledger_write_guard/migration.sql`, `B` = `apps/api/prisma/migrations/20271228900001_pay_ledger_write_guard_refund_destination_choice/migration.sql`.
Clinic files (at `origin/main`): matrix = `scripts/separation/rolecheck-matrix.mjs` line 31 (`money`, drives `m-`, `mu-`, `mt-`, `c26`); check = `infra/tofu/live/staging/frankfurt/agent-roles/providersplit-roles-check.sh` line 32 (`MONEY`, drives `c10`, `c25`, `c26`, `m-`, `mu-` and the `mt-` loop on line 121) and line 59 (`c20`, a count of enabled `pay_ledger_guard_%` BEFORE ROW INSERT/UPDATE/DELETE triggers, expects `14`); grant document 6b = `providersplit-roles-apply.sql` line 97 (runtime and jobs made read only).

| # | Table | Provider guard trigger (file:line) | Matrix present (main) | Check `MONEY` / `mt-` present | Counted by `c20` (expects 14) | Grant doc 6b read only |
|---|---|---|---|---|---|---|
| 1 | PaymentIntent | A:17 | yes | yes | yes | yes |
| 2 | PaymentAttempt | A:18 | yes | yes | yes | yes |
| 3 | PaymentDispute | A:19 | yes | yes | yes | yes |
| 4 | PaymentMethodToken | A:20 | yes | yes | yes | yes |
| 5 | Refund | A:21 | yes | yes | yes | yes |
| 6 | Payout | A:22 | yes | yes | yes | yes |
| 7 | LedgerTx | A:23 | yes | yes | yes | yes |
| 8 | LedgerEntry | A:24 | yes | yes | yes | yes |
| 9 | PayLink | A:25 | yes | yes | yes | yes |
| 10 | PayLinkIssue | A:26 | yes | yes | yes | yes |
| 11 | PayRoutingDecision | A:27 | yes | yes | yes | yes |
| 12 | PayWebhookInbox | A:28 | yes | yes | yes | yes |
| 13 | PspSettlementFile | A:29 | yes | yes | yes | yes |
| 14 | PspSettlementLine | A:30 | yes | yes | yes | yes |
| 15 | **RefundDestinationChoice** | **B:16** | **no** | **no** | **no** (a 15th trigger makes the count 15, so `c20 = 14` would FAIL on a database that carries migration B) | **no** |

The trigger in `B` is `pay_ledger_guard_refunddestinationchoice`. It is BEFORE INSERT OR UPDATE OR DELETE FOR EACH ROW, and it reuses `kiorly_pay_ledger_write_guard()`.

## 2. Change in this PR (matrix only, additive)

`RefundDestinationChoice` is guarded by the trigger, but grant document 6b does **not** make it read only for runtime. Runtime still holds INSERT, UPDATE and DELETE on it, as measured in section 4. Putting it into `money` would therefore assert things that are false today: `m-` and `mu-` would expect 42501, and `c26` would expect no runtime write. The table goes into a new `guardOnly` list instead, and only the migrator guard probe covers it:

```diff
     money: ['PaymentIntent', ..., 'PspSettlementLine'],
+    // guarded by the Provider row trigger (migration 20271228900001) but not read-only for runtime in grant document 6b: only the migrator guard probe applies
+    guardOnly: ['RefundDestinationChoice'] },
+/** Tables carrying the Provider money row guard trigger: the read-only money tables plus the guard-only ones. */
+export const guardedTables = (cfg) => [...cfg.money, ...(cfg.guardOnly ?? [])];
-    D(`mt-${t}`, 'migrator', 'P0001', `insert into ${q(t)} default values`);   // inside the money loop
+  for (const t of guardedTables(cfg)) D(`mt-${t}`, 'migrator', 'P0001', `insert into ${q(t)} default values`);
   (setupSql/schemaSql: the synthetic schema creates and guards guardedTables(cfg); runtime DML on the guard-only table, as in the real document)
```

Pinned counts (test file `scripts/separation/rolecheck-matrix.test.mjs`):

| Pin | Before | After |
|---|---|---|
| provider `[allow, denials]` (line 32) | `[10, 105]` | `[10, 106]` |
| marketplace, platform | `[9, 60]`, `[9, 60]` | unchanged |
| `mt-*` P0001 probes (line 40) | 14 | 15 |
| `m-*` runtime probes | 14 | 14 (unchanged) |
| `--list` provider | behavioural 107 (deny 97), denials_total 105 | behavioural 108 (deny 98), denials_total 106 |
| new test (line 44) | n/a | exact 15-name guard list; `mt-RefundDestinationChoice` = migrator, P0001; no `m-`/`mu-` for it; synthetic schema guards it and gives runtime DML |

No gate, threshold or allowlist changes: `DEFAULT_MIN_DENIALS = 123`, `verdict`, the `scratchDoc` guard line, the grant document and the check script are all untouched.

Red then green (`node --test scripts/separation/rolecheck-matrix.test.mjs scripts/separation/rolecheck-sweep.test.mjs`):
- Red, commit `fdaa3bc77` (pins only): 3 failed, 32 passed, 1 skipped. The failures are the size pin, the `mt-` 14 → 15 pin and the new Q-409 test.
- Green, commit `c62529cb7`: 69 tests, 68 passed, 0 failed, 1 skipped (the existing docker-gated test). No other module imports `rolecheck-matrix.mjs`.

## 3. Proposed, not applied: `c20` and the TEST check script

`providersplit-roles-check.sh` is embedded verbatim in the SSM document `kiorly-test-provider-split-rolecheck`. No repository test covers its text, so per the row rule it is **not** in this PR. It is left for a coordinator apply window. The exact additive diff (syntax checked with `bash -n`):

```diff
 MONEY="PaymentIntent PaymentAttempt PaymentDispute PaymentMethodToken Refund Payout LedgerTx LedgerEntry PayLink PayLinkIssue PayRoutingDecision PayWebhookInbox PspSettlementFile PspSettlementLine"
+GUARDED="$MONEY RefundDestinationChoice"
 MONEYQ="$(for t in $MONEY; do printf "'%s'," "$t"; done | sed 's/,$//')"
@@
-  CA c20 g 14 "select count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and t.tgname like 'pay_ledger_guard\_%' and t.tgenabled='O' and (t.tgtype & 31) = 31"
+  CA c20 g 15 "select count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and t.tgname like 'pay_ledger_guard\_%' and t.tgenabled='O' and (t.tgtype & 31) = 31"
@@
-  for t in $MONEY; do T "mt-$t" deny $R_MIG "$pwm" $DB P0001 "insert into public.\"$t\" default values"; done
+  for t in $GUARDED; do T "mt-$t" deny $R_MIG "$pwm" $DB P0001 "insert into public.\"$t\" default values"; done
```

Effect on a TEST run: catalog checks are unchanged in number, and the expected value of `c20` changes from 14 to 15. Behavioural denials grow by 1 (`mt-RefundDestinationChoice`). `c10`, `c25` (`14`) and `c26` keep using `MONEY` (14), consistent with grant document 6b. Precondition for the apply window: TEST `kiorly_provider` must already carry Provider migration `20271228900001` (not checked here, no TEST contact). Otherwise `c20 = 15` fails, and the TEST `c20 = 14` stays correct until that migration is deployed.

## 4. Scratch replay (FIXTURE_TESTED)

Method: an out-of-repo wrapper mirrors `scratchDoc` step by step and calls the exported `evaluate(..., sweep: true)`. The steps are: the 3 product databases plus 7 others, the old login and the foreign login roles, the Provider migrations at `c1063c65` (297 tables), `_prisma_migrations`, `ALTER DATABASE kiorly_provider SET kiorly.pay_ledger_guard = 'deny'` (the PR 916 line), and the grant document applied twice with the ACL digest equal. The wrapper owns the container lifecycle: `docker run --rm -d`, labels `kiorly.owner=cursor`, `kiorly.purpose=ci-scratch`, `kiorly.created=<epoch>` and `kiorly.ttl-hours=2`, `--tmpfs /var/lib/postgresql/data` (0 mounts), then `docker stop`, which auto-removes the container. The wrapper exists because the tool's own cleanup is a bare `docker rm -f`.

| Run | Module | Guard triggers (c20 query) | Checks | Denials | Failures | `mt-` pass | Digest (sha256/16 of sorted check lines) |
|---|---|---|---|---|---|---|---|
| before | `origin/main` | 15 | 3656 | 2488 | 0 | 14/14 | `d0b34fe1ab299182` |
| after 1 | branch `c62529cb` | 15 | 3657 | 2489 | 0 | **15/15** | `3ee1a2c993c75e22` |
| after 2 | branch `c62529cb` | 15 | 3657 | 2489 | 0 | 15/15 | `3ee1a2c993c75e22` (identical) |
| **negative control** | branch + `ALTER TABLE "RefundDestinationChoice" DISABLE TRIGGER pay_ledger_guard_refunddestinationchoice` | 15 (14 enabled) | 3657 | 2489 | **1**: `mt-RefundDestinationChoice(23502)` | 14/15 | `a6b284911d748508` |
| synthetic (`setupSql`/`schemaSql`, all 3 configs, sweep) | branch | n/a | n/a | provider 265 | 0 | 15/15 | n/a |

Before and after differ in exactly one sorted check line: `check|mt-RefundDestinationChoice|deny|migrator|kiorly_provider|expected=P0001|measured=P0001|pass`.

Raw statements (inside BEGIN ... ROLLBACK, scram login as the real role):

| Role | Statement on `RefundDestinationChoice` | Green | Negative control |
|---|---|---|---|
| migrator | `insert ... default values` | `P0001: PAY_LEDGER_NOT_OWNED_HERE: INSERT on RefundDestinationChoice refused, ...` | `23502` (NOT NULL on `id`) |
| runtime | `insert ... default values` | `P0001` (the guard; **not** 42501) | `23502` |
| runtime | `set kiorly.pay_ledger_guard = 'allow'; insert ... default values` | **`23502`**: the guard is passed, and only NOT NULL stops the probe | `23502` |
| runtime | same override on `PaymentIntent` (contrast) | `42501` (no write privilege, 6b) | `42501` |
| runtime | `has_table_privilege` INSERT, UPDATE, DELETE | `true,true,true` | same |

The row expected 42501 for runtime. That expectation does not hold today: runtime gets P0001 from the guard, and with a session override it reaches the NOT NULL check. The 42501 layer that 6b provides for the first 14 tables is missing for the 15th.

## 5. Follow-up proposal (coordinator apply window; not in this PR)

Add `'RefundDestinationChoice'` to the 6b `FOREACH` array of `providersplit-roles-apply.sql` (line 97). That tightens runtime and jobs to read only, the same layer as the other 14, and changes the document sha256 constant path in `providersplit-roles.tf`. Then, in one change:
- move the table from `guardOnly` to `money` in the matrix: provider pins `[10,106]` → `[10,108]`, `m-*` 14 → 15, and `c26` covers it;
- in the check script, extend `MONEY` itself so that `c25` becomes `15` (the `GUARDED` line above folds back into `MONEY`).

This is a privilege tightening on TEST, so it goes to the coordinator. It is not a weakening. Before applying, check the Provider writer proof (`apps/api/src/pay-ledger-guard-writer-proof.unit.spec.ts`): under `deny` the Provider runtime cannot write the table anyway.

## 6. Hygiene

Containers: 5 of mine (4 Provider replays, 1 synthetic). All used `--rm`, tmpfs and `docker stop`, and all are gone. Dangling volumes: 44 before, 44 after. Volumes created by me: 0, removed: 0. No prune, no bare `docker rm -f`. The Provider checkout was only read (`fetch` plus `archive` into `/tmp`).
