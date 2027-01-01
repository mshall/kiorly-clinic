#!/bin/bash
set -eu
# Exit-code contract (A6, same as the platform and marketplace documents): 0 = RESULT PASS, 1 = RESULT FAIL (a failed assertion), 2 = could not check (refused input, a role secret missing from the bag). Note: `pwo` reads the OLD login key kiorly_provider_password, which the document needs in BOTH phases for the o01-o03 and x-old probes; it is a check-document read, not a switch-preflight path (providersplit-switch2-preflight.sh only reads the runtime and migrator keys).
# Phase (A3): `bridge` (default, pre-switch) asserts the old login works (o01 to o03, x-old rows) and is a bridge member (c22); `retired` (after the founder-authorized N7 NOLOGIN) expects the old login NOT to authenticate (o01 to o03 and x-old rows deny with SQLSTATE 28000), adds c27 (rolcanlogin = f) and prints c22 as information only (membership is not revoked by N7).
# Evidence wording (C03, coordinator ruling A7 item 4, threshold 123 unchanged): denials_checked is the sum of per-table catalog sweep cells (R1, same four sweeps as platformsplit-roles-check.sh) and refused statements. The 123 threshold is met by the per-table catalog sweep, NEVER by refused statements alone (the breakdown line prints both counts); the C3 record must say "per-table catalog sweep", not "negative tests". No existing row changed meaning.
# OPT-IN strict mode (C03 review 349 Low 1; default OFF, so existing runs and output are unchanged): set REQUIRE_DENIAL_FLOOR=123 in the environment and the run exits non-zero (one extra failure, RESULT FAIL) when denials_checked is below the floor. Unset or empty = current behavior. The value must be a whole number of at most 100000 (longer than 9 digits or above 100000 is refused, exit 2), otherwise the run is refused (exit 2); the comparison fails closed. The 123 floor itself is unchanged and is never lowered here. Counts such as "about 2594 / 2611" are CODE-READ estimates, UNVERIFIED until a measured TEST run.
V="{{view}}"
case "$V" in catalog|negative|all) ;; *) echo "refused: unknown view"; exit 2;; esac
FLOOR="$(printenv REQUIRE_DENIAL_FLOOR || true)"
case "$FLOOR" in ""|*[!0-9]*) [ -z "$FLOOR" ] || { echo "refused: REQUIRE_DENIAL_FLOOR must be a whole number"; exit 2; };; esac
case "$FLOOR" in ??????????*) echo "refused: REQUIRE_DENIAL_FLOOR must be a whole number of at most 100000"; exit 2;; esac
if [ -n "$FLOOR" ] && [ "$FLOOR" -gt 100000 ]; then echo "refused: REQUIRE_DENIAL_FLOOR must be a whole number of at most 100000"; exit 2; fi
PH="{{phase}}"
case "$PH" in bridge|retired) ;; *) echo "refused: unknown phase"; exit 2;; esac
. "${KX_LIB:-/usr/local/lib/kx/kx-lib.sh}"
[ "$KX_ENV" = "test" ] || { echo "refused: not the TEST host"; exit 2; }
C="${KX_PG_CONTAINER:-kx-test-postgres-1}"; DB=kiorly_provider
R_OWN=kiorly_provider_owner; R_MIG=kiorly_provider_migrator; R_RUN=kiorly_provider_runtime; R_JOB=kiorly_provider_jobs; R_OLD=kiorly_provider
# login roles of the other two databases (a foreign service would hold these): the sweep denies each of them every Provider table
FOREIGN="kiorly_marketplace_jobs kiorly_marketplace_migrator kiorly_marketplace_runtime kiorly_platform_jobs kiorly_platform_migrator kiorly_platform_runtime"
FQ="$(for f in $FOREIGN; do printf "'%s'," "$f"; done | sed 's/,$//')"
export PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=20000'
# superuser catalog queries are read only (PGOPTIONS); the behavioural tests below log in as the real roles, each statement inside BEGIN ... ROLLBACK, and write nothing
P() { docker exec -i -e PGOPTIONS "$C" psql -U postgres -d "$1" -X -A -t -F '|' -v ON_ERROR_STOP=1 -c "$2"; }
pg="$(kx_secret_get postgres)"
pwm="$(jq -r '.kiorly_provider_migrator_password // empty' <<<"$pg")"; pwr="$(jq -r '.kiorly_provider_runtime_password // empty' <<<"$pg")"
pwj="$(jq -r '.kiorly_provider_jobs_password // empty' <<<"$pg")"; pwo="$(jq -r '.kiorly_provider_password // empty' <<<"$pg")"
[ -n "$pwm" ] && [ -n "$pwr" ] && [ -n "$pwj" ] && [ -n "$pwo" ] || { echo "refused: role passwords are not in the bag (run the rolesplit apply first)"; exit 2; }
GR=0; DN=0; FAIL=0; CAT=0; SWC=0; BD=0; CD=0
note() { printf '%s\n' "$*"; }
# C id expected query : catalog assertion (counts as a grant check when the expectation is a presence, as a denial check when it is an absence); kind = g|d
CA() { local id="$1" kind="$2" exp="$3" got; got="$(P "${5:-$DB}" "$4" 2>&1 | head -3 | tr '\n' ' ' | sed -E 's/ +$//')"
  if [ "$got" = "$exp" ]; then r=PASS; else r="FAIL(got=$got)"; FAIL=$((FAIL+1)); fi
  if [ "$kind" = g ]; then GR=$((GR+1)); else DN=$((DN+1)); CD=$((CD+1)); fi; CAT=$((CAT+1)); note "$id cat $kind expect=[$exp] $r"; }
# SW id query : one query returning "cells|violations" (a violation is a privilege that a role document forbids and the catalog shows as held); every cell is one denial check
SW() { local id="$1" got cells viol; got="$(P "$DB" "$2" 2>&1 | head -1)"; cells="${got%%|*}"; viol="${got##*|}"
  if ! [[ "$cells" =~ ^[0-9]+$ ]] || ! [[ "$viol" =~ ^[0-9]+$ ]] || [ "$cells" = 0 ]; then FAIL=$((FAIL+1)); CAT=$((CAT+1)); note "$id sweep FAIL(got=$got)"; return 0; fi
  DN=$((DN+cells)); SWC=$((SWC+cells)); FAIL=$((FAIL+viol)); CAT=$((CAT+1))
  if [ "$viol" = 0 ]; then r=PASS; else r="FAIL(violations=$viol)"; fi; note "$id sweep d cells=$cells violations=$viol $r"; }
# T id kind(allow|deny) role password db expected(sqlstate|any|ok|connect) sql : one real login, statement inside a rolled-back transaction
T() { local id="$1" kind="$2" role="$3" pw="$4" db="$5" exp="$6" sql="$7" out code
  out="$(printf 'BEGIN;\n%s;\nROLLBACK;\n' "$sql" | docker exec -i -e PGPASSWORD="$pw" -e PGCONNECT_TIMEOUT=8 "$C" psql -h postgres -U "$role" -d "$db" -X -q -t -A -v ON_ERROR_STOP=1 -v VERBOSITY=sqlstate 2>&1 >/dev/null | head -3 | tr '\n' ' ')" || true
  if printf '%s' "$out" | grep -q 'is not permitted to log in'; then code=28000
  elif printf '%s' "$out" | grep -q 'does not have CONNECT privilege\|permission denied for database'; then code=CONNECT_DENIED
  elif printf '%s' "$out" | grep -qE 'password authentication failed|28P01'; then code=28P01
  elif printf '%s' "$out" | grep -qE 'ERROR: +[0-9A-Z]{5}'; then code="$(printf '%s' "$out" | grep -oE 'ERROR: +[0-9A-Z]{5}' | head -1 | grep -oE '[0-9A-Z]{5}$')"
  elif [ -z "$out" ]; then code=ok; else code="other:$(printf '%s' "$out" | cut -c1-60)"; fi
  if [ "$kind" = allow ]; then ok=0; [ "$code" = ok ] && ok=1; GR=$((GR+1)); else ok=0; if [ "$exp" = any ]; then [ "$code" != ok ] && ! printf '%s' "$code" | grep -q '^other' && ok=1; else [ "$code" = "$exp" ] && ok=1; fi; DN=$((DN+1)); BD=$((BD+1)); fi
  if [ "$ok" = 1 ]; then r=PASS; else r="FAIL(got=$code)"; FAIL=$((FAIL+1)); fi; note "$id $kind $role->$db expect=$exp $r"; }

MONEY="PaymentIntent PaymentAttempt PaymentDispute PaymentMethodToken Refund Payout LedgerTx LedgerEntry PayLink PayLinkIssue PayRoutingDecision PayWebhookInbox PspSettlementFile PspSettlementLine"
MONEYQ="$(for t in $MONEY; do printf "'%s'," "$t"; done | sed 's/,$//')"
OTHERS="$(P postgres "select string_agg(datname, ' ' order by datname) from pg_database where not datistemplate and datname not in ('$DB','postgres')")"
note "server_version=$(P postgres 'show server_version' | cut -d' ' -f1) other_databases=$(wc -w <<<"$OTHERS")"
note "platform_catalog=$(P platform "select md5(string_agg(table_name||'.'||column_name||'.'||data_type, ',' order by table_name, ordinal_position)), count(distinct table_name) from information_schema.columns where table_schema='public'")  platform_ledger_rows=$(P platform 'select count(*) from _prisma_migrations')"

if [ "$V" = catalog ] || [ "$V" = all ]; then
  RL="'$R_OWN','$R_MIG','$R_RUN','$R_JOB'"
  CA c01 g 4 "select count(*) from pg_roles where rolname in ($RL) and not rolsuper and not rolcreatedb and not rolcreaterole and not rolreplication and not rolbypassrls" postgres
  CA c02 d f "select rolcanlogin from pg_roles where rolname='$R_OWN'" postgres
  CA c03 g 3 "select count(*) from pg_roles where rolname in ('$R_MIG','$R_RUN','$R_JOB') and rolcanlogin" postgres
  CA c04 g "$R_OWN" "select pg_get_userbyid(datdba) from pg_database where datname='$DB'" postgres
  CA c05 d 0 "select count(*) from pg_database d, aclexplode(coalesce(d.datacl, acldefault('d', d.datdba))) a where d.datname='$DB' and a.grantee=0" postgres
  CA c06 d 0 "select count(*) from pg_namespace n, aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) a where n.nspname='public' and a.grantee=0"
  CA c07 g "$R_OWN" "select pg_get_userbyid(nspowner) from pg_namespace where nspname='public'"
  CA c08 g 0 "select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','S') and pg_get_userbyid(c.relowner) <> '$R_MIG'"
  CA c09 d 0 "select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','S') and pg_get_userbyid(c.relowner) = '$R_OLD'"
  CA c10 g 0 "select count(*) filter (where not (has_table_privilege('$R_RUN', c.oid, 'SELECT') and has_table_privilege('$R_RUN', c.oid, 'INSERT') and has_table_privilege('$R_RUN', c.oid, 'UPDATE') and has_table_privilege('$R_RUN', c.oid, 'DELETE'))) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and c.relname <> '_prisma_migrations' and c.relname not in ($MONEYQ)"
  CA c11 d 0 "select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and (has_table_privilege('$R_RUN', c.oid, 'TRUNCATE') or has_table_privilege('$R_RUN', c.oid, 'TRIGGER') or has_table_privilege('$R_RUN', c.oid, 'REFERENCES'))"
  CA c12 d 0 "select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relname='_prisma_migrations' and (has_table_privilege('$R_RUN', c.oid, 'SELECT') or has_table_privilege('$R_RUN', c.oid, 'INSERT') or has_table_privilege('$R_RUN', c.oid, 'UPDATE') or has_table_privilege('$R_RUN', c.oid, 'DELETE'))"
  CA c13 d 0 "select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and c.relname not in ('OutboxEvent','InboxEvent') and (has_table_privilege('$R_JOB', c.oid, 'SELECT') or has_table_privilege('$R_JOB', c.oid, 'INSERT') or has_table_privilege('$R_JOB', c.oid, 'UPDATE') or has_table_privilege('$R_JOB', c.oid, 'DELETE'))"
  CA c14 g 0 "select count(*) filter (where not has_table_privilege('$R_JOB', c.oid, 'SELECT')) from pg_class c where c.relnamespace='public'::regnamespace and c.relname in ('OutboxEvent','InboxEvent')"
  CA c15 d 0 "select count(*) from pg_database d, unnest(array['$R_MIG','$R_RUN','$R_JOB','$R_OLD']) r where not d.datistemplate and d.datname not in ('$DB','postgres') and has_database_privilege(r, d.datname, 'CONNECT')" postgres
  CA c16 d 0 "select count(*) from information_schema.tables where table_schema not in ('pg_catalog','information_schema')" postgres
  CA c17 d 0 "select count(*) from pg_auth_members m join pg_roles r on r.oid=m.member where r.rolname in ('$R_RUN','$R_JOB')" postgres
  CA c18 d 0 "select count(*) from pg_proc p where p.pronamespace='public'::regnamespace and not exists (select 1 from pg_depend d where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e') and (p.proacl is null or exists (select 1 from aclexplode(p.proacl) a where a.grantee=0))"
  CA c19 g "{kiorly.pay_ledger_guard=deny}" "select setconfig::text from pg_db_role_setting where setrole=0 and setdatabase=(select oid from pg_database where datname='$DB')" postgres
  CA c20 g 14 "select count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and t.tgname like 'pay_ledger_guard\_%' and t.tgenabled='O' and (t.tgtype & 31) = 31"
  CA c21 d "btree_gist,pg_trgm,plpgsql" "select string_agg(extname, ',' order by extname) from pg_extension"
  if [ "$PH" = bridge ]; then CA c22 g t "select pg_has_role('$R_OLD', '$R_MIG', 'member')" postgres
  else note "c22 info phase=retired membership=$(P postgres "select pg_has_role('$R_OLD', '$R_MIG', 'member')") (not asserted: N7 does not revoke membership)"; CA c27 d f "select rolcanlogin from pg_roles where rolname='$R_OLD'" postgres; fi
  CA c23 d f "select rolsuper from pg_roles where rolname='$R_OLD'" postgres
  CA c25 g 14 "select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relname in ($MONEYQ) and has_table_privilege('$R_RUN', c.oid, 'SELECT')"
  CA c26 d 0 "select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relname in ($MONEYQ) and (has_table_privilege('$R_RUN', c.oid, 'INSERT') or has_table_privilege('$R_RUN', c.oid, 'UPDATE') or has_table_privilege('$R_RUN', c.oid, 'DELETE') or has_table_privilege('$R_RUN', c.oid, 'TRUNCATE') or has_table_privilege('$R_JOB', c.oid, 'INSERT') or has_table_privilege('$R_JOB', c.oid, 'UPDATE') or has_table_privilege('$R_JOB', c.oid, 'DELETE') or has_table_privilege('$R_JOB', c.oid, 'TRUNCATE'))"
  CA c24 d 0 "select count(*) from pg_roles r where r.rolname in ('$R_RUN','$R_JOB','$R_MIG') and pg_has_role(r.oid, (select oid from pg_roles where rolname='platform'), 'member')" postgres
  CA c33 g 6 "select count(*) from pg_roles where rolname in ($FQ)" postgres
  # R1 per-table sweep, one denial cell per real (role, table, privilege) triple, tables read from the catalog
  #  A every foreign login (migrator, runtime, jobs of the OTHER databases) x every table x SELECT
  #  B own jobs x every table outside its inbox/outbox pair x SELECT
  #  C own runtime x every table x TRUNCATE, and the migration ledger x SELECT
  SW sweepA "select count(*), count(*) filter (where has_table_privilege(r.oid, c.oid, 'SELECT')) from pg_class c cross join pg_roles r where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and r.rolname in ($FQ)"
  SW sweepB "select count(*), count(*) filter (where has_table_privilege('$R_JOB', c.oid, 'SELECT')) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and c.relname not in ('OutboxEvent','InboxEvent')"
  SW sweepC "select count(*), count(*) filter (where has_table_privilege('$R_RUN', c.oid, 'TRUNCATE')) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p')"
  SW sweepL "select count(*), count(*) filter (where has_table_privilege('$R_RUN', c.oid, 'SELECT')) from pg_class c where c.relnamespace='public'::regnamespace and c.relname='_prisma_migrations'"
fi

if [ "$V" = negative ] || [ "$V" = all ]; then
  # RUNTIME: allowed
  T r01 allow $R_RUN "$pwr" $DB ok 'select count(*) from public."Provider"'
  T r02 allow $R_RUN "$pwr" $DB ok 'select count(*) from public."BookingIntent"'
  T r03 allow $R_RUN "$pwr" $DB ok 'update public."Provider" set id = id where false'
  T r04 allow $R_RUN "$pwr" $DB ok 'delete from public."Provider" where false'
  T r05 allow $R_RUN "$pwr" $DB ok "select similarity('a','b')"
  T r06 allow $R_RUN "$pwr" $DB ok 'select count(*) from public."KvState"'
  T r29 allow $R_RUN "$pwr" $DB ok 'select count(*) from public."PayWebhookInbox"'
  # RUNTIME: denied (own database: ledger, DDL, TRUNCATE, ownership, escalation)
  T r10 deny $R_RUN "$pwr" $DB 42501 'select count(*) from public._prisma_migrations'
  T r11 deny $R_RUN "$pwr" $DB 42501 'create table public.w553_probe (x int)'
  T r12 deny $R_RUN "$pwr" $DB 42501 'alter table public."Provider" add column w553_probe int'
  T r13 deny $R_RUN "$pwr" $DB 42501 'drop table public."Provider"'
  T r14 deny $R_RUN "$pwr" $DB 42501 'truncate public."Provider"'
  T r15 deny $R_RUN "$pwr" $DB 42501 'create schema w553_probe'
  T r16 deny $R_RUN "$pwr" $DB 42501 'create extension if not exists dblink'
  T r17 deny $R_RUN "$pwr" $DB 42501 'create index w553_probe on public."Provider" (id)'
  T r18 deny $R_RUN "$pwr" $DB 42501 'create function public.w553_probe() returns int language sql as $q$ select 1 $q$'
  T r19 deny $R_RUN "$pwr" $DB 42501 "alter default privileges for role $R_MIG in schema public grant select on tables to public"
  T r20 deny $R_RUN "$pwr" $DB 42501 "set role $R_MIG"
  T r21 deny $R_RUN "$pwr" $DB 42501 'set role postgres'
  T r22 deny $R_RUN "$pwr" $DB 42501 "alter role $R_RUN superuser"
  T r23 deny $R_RUN "$pwr" $DB 42501 'copy (select 1) to program $q$true$q$'
  T r24 deny $R_RUN "$pwr" $DB 42501 "select pg_read_file('/etc/passwd')"
  T r25 deny $R_RUN "$pwr" $DB 42501 'alter table public."Provider" disable trigger all'
  T r26 deny $R_RUN "$pwr" $DB 42501 "alter database $DB set statement_timeout = 1"
  T r27 deny $R_RUN "$pwr" $DB 42883 "select dblink_connect('host=postgres dbname=platform')"
  T r28 deny $R_RUN "wrong-$pwr" $DB 28P01 'select 1'
  # RUNTIME: money tables with the guard at deny: no write privilege (42501), also when the session switches the setting off itself; the row triggers are proven as the OWNER role (P0001) further down
  for t in $MONEY; do T "m-$t" deny $R_RUN "$pwr" $DB 42501 "insert into public.\"$t\" default values"; done
  for t in $MONEY; do T "mu-$t" deny $R_RUN "$pwr" $DB 42501 "delete from public.\"$t\" where false"; done
  T m-override deny $R_RUN "$pwr" $DB 42501 "set kiorly.pay_ledger_guard = 'allow'; insert into public.\"LedgerTx\" default values"
  T m-override-delete deny $R_RUN "$pwr" $DB 42501 "set kiorly.pay_ledger_guard = 'allow'; delete from public.\"Payout\" where false"
  # RUNTIME: other databases (platform included): connect refused
  for d in $OTHERS; do T "x-run-$d" deny $R_RUN "$pwr" "$d" CONNECT_DENIED 'select 1'; done
  # JOBS
  T j01 allow $R_JOB "$pwj" $DB ok 'select count(*) from public."OutboxEvent"'
  T j02 allow $R_JOB "$pwj" $DB ok 'update public."OutboxEvent" set id = id where false'
  T j03 deny $R_JOB "$pwj" $DB 42501 'select count(*) from public."Provider"'
  T j04 deny $R_JOB "$pwj" $DB 42501 'delete from public."BookingIntent" where false'
  T j05 deny $R_JOB "$pwj" $DB 42501 'select count(*) from public._prisma_migrations'
  T j06 deny $R_JOB "$pwj" $DB 42501 'create table public.w553_probe (x int)'
  T j07 deny $R_JOB "$pwj" $DB 42501 'truncate public."OutboxEvent"'
  T j08 deny $R_JOB "$pwj" $DB 42501 'insert into public."PayWebhookInbox" default values'
  T j09 deny $R_JOB "$pwj" $DB 42501 'select count(*) from public."PayWebhookInbox"'
  for d in $OTHERS; do T "x-job-$d" deny $R_JOB "$pwj" "$d" CONNECT_DENIED 'select 1'; done
  # MIGRATOR (DDL inside a rolled-back transaction) and the old login (bridge)
  T g01 allow $R_MIG "$pwm" $DB ok 'select count(*) from public._prisma_migrations'
  T g02 allow $R_MIG "$pwm" $DB ok 'create table public.w553_probe (x int)'
  T g03 allow $R_MIG "$pwm" $DB ok 'alter table public."Provider" add column w553_probe int'
  T g04 deny $R_MIG "$pwm" $DB 42501 'create role w553_probe'
  T g05 deny $R_MIG "$pwm" $DB 42501 "alter database $DB owner to $R_MIG"
  T g06 deny $R_MIG "$pwm" $DB 42501 'set role postgres'
  for t in $MONEY; do T "mt-$t" deny $R_MIG "$pwm" $DB P0001 "insert into public.\"$t\" default values"; done
  for d in $OTHERS; do T "x-mig-$d" deny $R_MIG "$pwm" "$d" CONNECT_DENIED 'select 1'; done
  if [ "$PH" = bridge ]; then
  T o01 allow $R_OLD "$pwo" $DB ok 'select count(*) from public."Provider"'
  T o02 allow $R_OLD "$pwo" $DB ok 'create table public.w553_probe (x int)'
  T o03 allow $R_OLD "$pwo" $DB ok 'select count(*) from public._prisma_migrations'
  for d in $OTHERS; do T "x-old-$d" deny $R_OLD "$pwo" "$d" CONNECT_DENIED 'select 1'; done
  else
  T o01 deny $R_OLD "$pwo" $DB 28000 'select count(*) from public."Provider"'
  T o02 deny $R_OLD "$pwo" $DB 28000 'create table public.w553_probe (x int)'
  T o03 deny $R_OLD "$pwo" $DB 28000 'select count(*) from public._prisma_migrations'
  for d in $OTHERS; do T "x-old-$d" deny $R_OLD "$pwo" "$d" 28000 'select 1'; done
  fi
fi
note "denials_breakdown per_table_catalog_sweep_cells=$SWC catalog_absence_checks=$CD refused_statements=$BD (the 123 threshold is met by the per-table catalog sweep, never by refused statements)"
if [ -n "$FLOOR" ] && ! [ "$DN" -ge "$FLOOR" ] 2>/dev/null; then FAIL=$((FAIL+1)); note "strict FAIL denials_checked=$DN below REQUIRE_DENIAL_FLOOR=$FLOOR"; fi
echo "SUMMARY view=$V grants_checked=$GR denials_checked=$DN failures=$FAIL catalog_checks=$CAT"
# a failed assertion must fail the SSM document (non-zero), not only print RESULT FAIL (A6 fix: this document used to print RESULT FAIL and still exit 0)
if [ "$FAIL" = 0 ]; then echo "RESULT PASS"; exit 0; else echo "RESULT FAIL"; exit 1; fi
