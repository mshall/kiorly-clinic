# Q-466: does TEST `kiorly_provider` carry the 15th pay-ledger guard trigger? (read-only, 28 Dec 2026)

Read-only report for queue row Q-466 (owner deepseek, criterion C3, risk 3, tier 3 review). No AWS, SSM, TEST host, workflow run, database or Provider repository write was made. Names, file lines and counts only; no URL, password, account id or row value is reproduced. The 28 Dec `kiorly_provider` dump was not fetched, read or hashed (possible protected provider dataset; Q-381 note line 66).

Write bases: Clinic `origin/main` `134fcda09` (the Q-466 claim commit on top of `f880ec973`; no other file changed), workspace `mshall/kiorly-workspace` `origin/main` `b8a5c93ea9510a606d3409e6baad64c107b81c55`, Provider `mshall/kiorly-provider-services` `origin/main` `c1063c65bc7c768447a2b4a626d62176a2cecfae`.

## Verdict (28 Dec 2026)

**Blocker recorded; the `c20` 14 to 15 change is NOT prepared.** On every read-only source the 15th guard trigger is not on TEST `kiorly_provider`: that database was last MEASURED with **14** `pay_ledger_guard_%` triggers and 8 Provider ledger rows on 25 Dec UTC (26 Dec GST), before Provider migration `20271228900001` entered Provider main at 27 Dec 22:03Z; the only Provider migrate run since (28 Dec dry-run, run 52295434723) targeted `platform` and skipped. `c20 = 14` stays correct. Today's host state is **UNVERIFIED**: no rolecheck `view=catalog` has been run since the migration merged. One coordinator-window read is requested below; only if it shows 15 does the `c20` PR open (coordinator ANSWER `20261228T1248Z`).

**Evidence line: BLOCKED (read-only)** — migration `20271228900001_pay_ledger_write_guard_refund_destination_choice` (trigger `pay_ledger_guard_refunddestinationchoice`) is not applied on TEST `kiorly_provider` per CODE_READ plus historical MEASURED (14 triggers, 25 Dec); current trigger count is UNVERIFIED pending the coordinator-window `kiorly-test-provider-split-rolecheck view=catalog`; `c20 = 14` remains correct; no `c20` PR prepared, no code change, no host contact.

## 1. What `kiorly_provider` is on TEST

| # | Statement | Source (file:line / record) | Label |
|---|---|---|---|
| 1 | `kiorly_provider` is a separate PostgreSQL database on the same TEST PostgreSQL server (`kx-test-postgres-1`), in `KX_DATABASES`, with its own owner/migrator/runtime/jobs roles | `dbsplit.tf` `view=dbs` output in `AH_C9_C10_TEST_SNAPSHOT_SOURCE_Q381_2026-12-28.md` section; split plan `AH_C2_TEST_DATABASE_SPLIT_PLAN_2026-12-25.md` §15.2 lines 254-266; `providersplit-roles-check.sh:7-8` | MEASURED 28 Dec 11:26Z (existence), 26 Dec (roles); CODE_READ |
| 2 | The RUNNING `platform-provider` container uses `kiorly_provider`: compose gives it `env_file` `/opt/kx/env/platform.env` then optional `/opt/kx/env/provider-database.env` (later file wins); the cutover helper writes `DATABASE_URL` for database `kiorly_provider`, role `kiorly_provider_runtime`; `view=provsnap` reads the effective `printenv DATABASE_URL` database name inside the running container | workspace `infra/tofu/deploy/compose/docker-compose.yml:118-130`; workspace `infra/tofu/deploy/host/kx-provider-split-env.sh:19,28,57`; `dbsplit.tf:84`; result `provider_database_name=kiorly_provider` in `AH_C9_C10_TEST_SNAPSHOT_SOURCE_Q381_2026-12-28.md:85` | CODE_READ; MEASURED 28 Dec 11:27:25Z |
| 3 | Historical switch confirmation: `switch-verify` ended `role=kiorly_provider_runtime database=kiorly_provider`, `restarts=0`, `provider_ready_http=200`; `platform-api` stayed `role=platform database=platform` | split plan `AH_C2_TEST_DATABASE_SPLIT_PLAN_2026-12-25.md:330`; `AH_C2_EVIDENCE_C01_C05_2026-12-27.md:32`; `FULL_INDEPENDENCE_PROOF_STATUS_2026-12-26.md:141` | MEASURED 25 Dec 20:49Z (26 Dec GST) |
| 4 | Role split on `kiorly_provider`: owner NOLOGIN; migrator owns all 293 public tables (DDL); runtime is DML only, no `_prisma_migrations`, no DDL/TRUNCATE, SELECT only on the 14 guarded money tables; jobs only outbox/inbox | split plan `AH_C2_TEST_DATABASE_SPLIT_PLAN_2026-12-25.md:260-266`; `providersplit-roles-check.sh:7-8,32-33,45-65` | MEASURED 26 Dec (W553); CODE_READ |
| 5 | The Provider MIGRATE wrapper does not use `provider-database.env`: it runs the migrate image with ONLY `--env-file /opt/kx/env/platform.env` (database `platform`) | Provider `scripts/run-provider-migrate-on-host.sh:5,23` (main `c1063c65`); `scripts/provider-migrate.mjs:90-96` prints only the database name and classifies from that database's ledger; workflow `.github/workflows/deploy-kx-test.yml:112-153` only builds the migrate image and calls that wrapper | CODE_READ |
| 6 | Provider migrate dry-run on TEST (workflow run 52295434723, dispatched from Provider main `c1063c65` with `provider_migrate=dry-run`): build-push and migrate succeeded, release skipped; output `PROVIDER_MIGRATE status=SKIPPED_SHARED_LEDGER database=platform local=12 applied=236 pending=0 mode=dry-run reason="the ledger holds none of the Provider migration names: this database carries another service's ledger (shared platform database); nothing is applied here"` | coordinator ANSWER `20261228T1400Z`; `Q474_PROVIDER_RUNTIME_DATABASE_CODE_READ_2026-12-28.md` evidence rows 5-6 | MEASURED by coordinator |
| 7 | Last MEASURED state of `kiorly_provider` itself: ledger of 8 finished rows, 293 public tables, `kiorly.pay_ledger_guard=deny`, **14 pay-guard triggers** (W547 apply; repeated as before-values at the W558 switch) | split plan `AH_C2_TEST_DATABASE_SPLIT_PLAN_2026-12-25.md:211` and `:324` | MEASURED 25 Dec UTC (26 Dec GST) |

Rows 2 and 5 are consistent because two consumers read two different env files: the **service** runtime reads both env files and connects to `kiorly_provider`; the **migrate wrapper** reads only `platform.env` and connects to `platform`. This is the Q-474 resolution (`Q474_PROVIDER_RUNTIME_DATABASE_CODE_READ_2026-12-28.md` verdict and consequences 1-3).

## 2. The `c20` checker and the 15th guarded row

`c20` lives in `infra/tofu/live/staging/frankfurt/agent-roles/providersplit-roles-check.sh` (last changed in `4427da85e`, 25 Dec 2026 19:11Z; embedded verbatim in SSM document `kiorly-test-provider-split-rolecheck` via `providersplit-roles.tf:24,46-60`, applied on TEST at W553 on 26 Dec). No later commit changes it, so the TEST document carries the `c20 = 14` text below.

| Check | Text on `origin/main` `134fcda09` | Effect |
|---|---|---|
| Target database | line 7 `DB=kiorly_provider`; line 11 `P() { docker exec ... psql -U postgres -d "$1" ... }`; every `CA` catalog check calls `P` with no fifth argument, so it defaults to `$DB` (`kiorly_provider`); line 9 sets `default_transaction_read_only=on` | `c20` can only read `kiorly_provider`; view `catalog` is read-only |
| `MONEY` list | line 32 lists 14 tables (PaymentIntent ... PspSettlementLine); there is no `GUARDED` variable in the script yet | drives `c10`, `c25`, `c26`, `m-`, `mu-`, `mt-` |
| `c20` | line 59 `CA c20 g 14 "select count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and t.tgname like 'pay_ledger_guard\_%' and t.tgenabled='O' and (t.tgtype & 31) = 31"` | expects **14** enabled (O) BEFORE ROW INSERT/UPDATE/DELETE triggers on public tables |
| `c25`, `c26` | line 63 `c25 g 14` (runtime SELECT on the 14 money tables); line 64 `c26 d 0` (no runtime/jobs write on those 14) | stay on 14 because grant document 6b does not make `RefundDestinationChoice` read-only for runtime (Q-409 doc §2, §5) |
| `mt-` loop | line 121 `for t in $MONEY; do T "mt-$t" deny $R_MIG ... P0001 ...; done` | 14 guard probes today; the later c20 change extends only this guard loop (`GUARDED`) |
| Matrix (offline) | Clinic PR 922 merged `04341db03` (28 Dec): `scripts/separation/rolecheck-matrix.mjs:33` `guardOnly: ['RefundDestinationChoice']`, `:47` `guardedTables = money + guardOnly`, `:84` `mt-` over `guardedTables`; test pins `rolecheck-matrix.test.mjs:32,39-40,44-58` (14 `m-`, 15 `mt-`) | matrix is ready for 15; it does NOT change the SSM check script or its `c20 = 14` |

**Provider side (CODE_READ at `c1063c65`, 27 Dec 2026 22:03:06Z = 23:03:06 +0100, squash of PR 196).** The migration directory `apps/api/prisma/migrations/20271228900001_pay_ledger_write_guard_refund_destination_choice/migration.sql` exists on Provider main; its line 16 is:

```sql
CREATE TRIGGER pay_ledger_guard_refunddestinationchoice BEFORE INSERT OR UPDATE OR DELETE ON "RefundDestinationChoice" FOR EACH ROW EXECUTE FUNCTION kiorly_pay_ledger_write_guard();
```

The trigger name matches `pay_ledger_guard\_%`, `CREATE TRIGGER` enables it as `O`, and BEFORE ROW INSERT/UPDATE/DELETE = `(tgtype & 31) = 31`. **If this migration is applied, the `c20` query returns 15 and `c20 expect=[14]` fails.** Provider main has 12 migration directories (`local=12` in row 6); migration B was committed to main only at 27 Dec 22:03:06Z, after the last measured `kiorly_provider` state of 14 triggers (25 Dec) and after the Provider ledger of 8 rows was created (25 Dec).

## 3. Why the 15th trigger is absent from `kiorly_provider` on the evidence

1. Migration `20271228900001` entered Provider main at **27 Dec 22:03:06Z** (PR 196 squash `c1063c65`), after every MEASURED state of `kiorly_provider` (ledger 8 rows, 14 guard triggers, 25 Dec UTC).
2. The migrate wrapper resolves `DATABASE_URL` from `/opt/kx/env/platform.env` only (row 5), so its target is `platform`, not `kiorly_provider`. The only post-merge Provider migrate run on TEST was the 28 Dec **dry-run** run 52295434723: `database=platform`, `SKIPPED_SHARED_LEDGER`, release skipped, running `platform-provider` image unchanged, nothing written to any database (row 6; coordinator ANSWER `20261228T1400Z`).
3. No `apply`, release, rolecheck or SQL write has been run on TEST by an agent; apply and release on TEST remain NOT approved (coordinator ANSWER `20261228T1248Z`), and the fix path is the separate Provider-row Q-475 wrapper change (add `provider-database.env` after `platform.env` and use a MIGRATOR login, because `kiorly_provider_runtime` is DML-only and cannot run DDL). Provider PR 198 (Q-475) is not merged; Provider main is still `c1063c65`.
4. The 28 Dec 01:31:37Z `kiorly_provider` daily dump exists (Q-381 note), but it is a possibly protected provider dataset and was **not** fetched, read or hashed; it is not evidence for this note.

**Therefore:** read-only evidence places `kiorly_provider` at **14** triggers, so `c20 = 14` stays correct and the `c20` 14 to 15 PR is not prepared. Today's on-host count stays **UNVERIFIED** until the requested coordinator window runs the read-only rolecheck. No `TEST_VERIFIED` label is claimed.

## 4. Window request (requested from claude-coordinator; not run by an agent)

**One read-only coordinator-window SSM run on TEST**, fixed document `kiorly-test-provider-split-rolecheck` with parameter `view=catalog` (`providersplit-roles.tf:46-60`), plus a paired read-only `current_database()` print because the `view=catalog` text does not print it explicitly (the `c20` query uses `P` with the default `$DB = kiorly_provider`, script lines 7, 11, 59).

Record from the run (run id and UTC time):
- the `c20 cat g expect=[14] PASS` or `c20 cat g expect=[14] FAIL(got=N)` line, and the closing `SUMMARY view=catalog ...` / `RESULT ...` lines;
- `current_database()` and `current_user` from one read-only connection using the same helper context: `PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=20000' docker exec -i -e PGOPTIONS kx-test-postgres-1 psql -U postgres -d kiorly_provider -X -A -t -F '|' -v ON_ERROR_STOP=1 -c "select current_database(), current_user"` (superuser catalog read; no write);
- recommended alongside (Q-474 request): `kiorly-test-db-split-read view=provsnap` again, database name only, to confirm the running `platform-provider` still names `kiorly_provider` on the day.

**Not requested / not approved here:** `view=negative` or `view=all`, `kiorly-test-provider-split-rolesplit apply`, Provider migrate `apply`, any release or deploy. `view=catalog` runs SELECTs only under `default_transaction_read_only=on`.

Interpretation of the observed line:

| Observed (current_database = `kiorly_provider`) | Meaning | Next action |
|---|---|---|
| `c20 cat g expect=[14] PASS` | 14 enabled pay-ledger guard triggers; migration B absent | Blocker confirmed; `c20 = 14` stays correct; no `c20` PR; fix path is Q-475 wrapper + MIGRATOR role + coordinator apply/release window, then a fresh `view=catalog` read |
| `c20 cat g expect=[14] FAIL(got=15)` | 15 triggers; migration B present | Per coordinator ANSWER `20261228T1248Z`, the `c20` 14 to 15 PR opens (red-first test, tier 3 review, no skip-ci token in commits/title/head; change `c20` to 15 and the `mt-` guard loop to `GUARDED = MONEY + RefundDestinationChoice`; `c10`/`c25`/`c26` stay on `MONEY` 14) |
| `FAIL(got=N)` with N other than 15, any other `FAIL`, or `current_database()` not `kiorly_provider` | unexpected | stop; investigate with coordinator before any PR |

## 5. What was not done

No PR opened, no repository code or script edited, no test executed against TEST, no AWS/SSM call, no workflow dispatch, no credential read or written, no `kiorly_provider` dump read. Only docs (this note, queue row, mailbox file) were written and pushed. The `c20` 14 to 15 change waits on the window above, per the row's amended scope (Q-475 / coordinator ANSWER `20261228T1248Z`).
