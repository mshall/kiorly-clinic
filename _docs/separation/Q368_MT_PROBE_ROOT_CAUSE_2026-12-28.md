# Q-368: root cause of the 14 `mt-<MoneyTable>` rolecheck probe failures (28 Dec 2026)

Queue row Q-368 (cursor; risk 3; SEPARATION-CRITERION C3; scratch only). Evidence label: **FIXTURE_TESTED** (scratch `postgres:16-alpine`, server 16.13, synthetic data, no TEST, LIVE or AWS contact). C3 is **not** marked MET. Statuses: implementation BUILT (local branch, not pushed); TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE.

## 1. Cause (one line)
The provider scratch fixture in `scripts/separation/rolecheck-matrix.mjs` (`scratchDoc`) never set the database default `kiorly.pay_ledger_guard = 'deny'`, which `provider-migrate --apply` sets on an own Provider database. The Provider guard trigger raises P0001 only under that setting, so the `insert ... default values` probe passed the guard and then failed NOT NULL on `"id"` (23502). Trigger order is not the cause, and filling the NOT NULL columns would not fix it.

## 2. Inputs
| Item | Value |
|---|---|
| Probe | Clinic `origin/main` `722cf0bfc`, `scripts/separation/rolecheck-matrix.mjs` line 79: `D('mt-<T>', 'migrator', 'P0001', 'insert into public."<T>" default values')`, run as the migrator inside `BEGIN ... ROLLBACK` |
| Provider schema | `mshall/kiorly-provider-services` `origin/main` `c1063c65`, `apps/api/prisma/migrations` (12 migrations, 297 tables) |
| Guard | migration `20271225900001_pay_ledger_write_guard`: function `kiorly_pay_ledger_write_guard()`, `IF current_setting('kiorly.pay_ledger_guard', true) = 'deny' THEN RAISE ... USING ERRCODE = 'P0001'`; "Unset or any other value = allowed" |
| Where the setting comes from | Provider `scripts/provider-migrate.mjs` `payGuardStatement(db)` = `ALTER DATABASE "<db>" SET kiorly.pay_ledger_guard = 'deny'`, run on an EMPTY own database (superuser only, SQLSTATE 42501 otherwise) |
| Grant document | `infra/tofu/live/staging/frankfurt/agent-roles/providersplit-roles-apply.sql`, sha256 `cde9344810b0c7c49c80d2434d3ad597889a630d38c9b59933fd2611d82cf378` |

## 3. SQL evidence (scratch container `cursor-q368-pg`, Provider migrations applied as superuser, every write rolled back)
E1, the 14 guard triggers: `pg_trigger` for all 14 probe tables shows `pay_ledger_guard_<t>`, timing **BEFORE**, level **ROW**, function `kiorly_pay_ledger_write_guard`. A BEFORE ROW trigger runs before `ExecConstraints`, so trigger order would put P0001 first.

E2, the setting after the migrations: `select coalesce(current_setting('kiorly.pay_ledger_guard', true), '<unset>')` returns `<unset>`, and `pg_db_role_setting` has no row for `kiorly_provider`. The migrations never set it, by design.

E3, NOT NULL columns without a default: `PaymentIntent` has `id, clinicId, amountMinor, psp, updatedAt`; `PayWebhookInbox` has `id, psp, eventId, eventType, state, eventEnc`.

E4, the probe statement with the setting unset:
```
BEGIN; insert into public."PaymentIntent" default values; ROLLBACK;
ERROR:  23502: null value in column "id" of relation "PaymentIntent" violates not-null constraint
LOCATION:  ExecConstraints, execMain.c:2057
```

E5, the "fill the NOT NULL columns" alternative with the setting unset (synthetic row):
```
BEGIN; insert into public."PayWebhookInbox" (id, psp, "eventId", "eventType", state, "eventEnc") values ('q368-syn','mock','q368-evt','synthetic','RECEIVED','x'); ROLLBACK;
INSERT 0 1
```
The guard lets the row through, so a filled fixture would get `ok` rather than P0001. The probe would still fail, and passing it would require loosening the assertion.

E6, after `ALTER DATABASE kiorly_provider SET kiorly.pay_ledger_guard = 'deny'`, new session, same probe statement:
```
deny
ERROR:  P0001: PAY_LEDGER_NOT_OWNED_HERE: INSERT on PaymentIntent refused, the Pay ledger is not owned by this database
CONTEXT:  PL/pgSQL function kiorly_pay_ledger_write_guard() line 4 at RAISE
```
E7 and E8: under `deny`, the filled synthetic row also gets P0001, and `insert ... default values` gets **P0001 on all 14 tables**. The BEFORE ROW guard fires before the NOT NULL check.

## 4. Fix (local branch, not pushed)
Clinic branch `cursor/q368-mt-probe-fixture` on `722cf0bfc`, not pushed because of the founder no-new-PR rule. PR body: cursor mailbox `q368-pr-body.md`.
- `641de926`: `scratchDoc` runs `payGuardStatement(cfg)` as superuser before the grant document. The statement text is the same as Provider `provider-migrate`, and it is set only for configs with money tables (provider). Unit tests pin the text, the order, and `mt-*` = 14 × deny / P0001 / migrator. The assertion is unchanged.
- `19f961a2`: scratch cleanup uses `docker rm -fv`. `postgres:16` and `17` images declare `VOLUME /var/lib/postgresql/data` under the tool's tmpfs, so `rm -f` left one dangling anonymous volume per run. That was measured on run 1; the volume was attributed (PG 16, 13 databases) and removed by name.
- Overlap: Clinic PR 916 (claude, open, `560fa699`) makes the same functional change inline. Merge only one of the two (see the PR body).

## 5. Counts (fresh container per run, real Provider migrations and grant document, `--sweep --detail`)
| Run | Code | Failures | Check digest (sha256/16, 3656 sorted lines) |
|---|---|---|---|
| before 1 | `722cf0bfc` as is | **14** (`mt-*` 23502) | `8ec39af35062e229` |
| before 2, 3 | `722cf0bfc` + `rm -fv` only | 14, 14 | `8ec39af35062e229` |
| after 1, 2, 3 | branch head `19f961a2` | **0, 0, 0** (RESULT PASS; 2488 denials, 1168 grants) | `aae2e3596ecbf5ae` (identical in all 3) |
| negative control | head + temporary mutation `alter table "<T>" disable trigger user` on the 14 money tables | **14** (`mt-*` back to 23502); MUTATION KILLED | `8ec39af35062e229` |

Before and after differ in exactly 28 sorted lines (14 out, 14 in), all of them `mt-*`. No other cell changed. The `c13` jobs finding of the earlier baseline measurement is already fixed on `main` (grant document 6a). Unit tests: 70, 69 pass, 0 fail, 1 skipped (pre-existing docker-gated).

## 6. Run commands
```
git -C <provider-services checkout> archive origin/main apps/api/prisma/migrations | tar -x -C /tmp/q368-provider
node scripts/separation/rolecheck-matrix.mjs --scratch-doc --db provider \
  --baseline-dir /tmp/q368-provider/apps/api/prisma/migrations \
  --grant-doc infra/tofu/live/staging/frankfurt/agent-roles/providersplit-roles-apply.sql \
  --image postgres:16-alpine --sweep --detail
```
The negative control is an out-of-repo wrapper. It imports the module, adds `MUTATIONS.money_guard_disabled` (the `disable trigger user` statements above), and calls `scratchDoc({ ..., mutate: 'money_guard_disabled' })`.

## 7. Scratch hygiene
Containers: `cursor-q368-pg` (tmpfs data, no mounts, `docker stop`, auto-removed) plus one tool container per run (`--rm`, tmpfs, removed). Dangling volumes: 44 before, 45 after run 1 (the leak described in section 4, removed by name), and 44 at the end. Volumes I created: 1, removed: 1. No prune, no shared checkout edited.

## 8. Not covered
The 15th guarded table `RefundDestinationChoice` (Provider migration `20271228900001`) is not in the matrix `money` list. Adding it would raise the probe count and is a separate decision. C3 stays NOT MET until the TEST run (window B4).
