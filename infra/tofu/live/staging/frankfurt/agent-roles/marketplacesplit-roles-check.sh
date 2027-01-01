#!/bin/bash
set -eu
# Phase (A3): `bridge` (default, pre-switch) is unchanged. `retired` (after the founder-authorized N7 NOLOGIN) adds c32 (the old login `kiorly_marketplace` cannot log in: rolcanlogin = f) and, when the bag holds its password, the probe o04 (SQLSTATE 28000 not permitted to log in). The old Marketplace login is not a bridge member, so no existing row changes meaning.
# Evidence wording (C03, coordinator ruling A7 item 4, threshold 123 unchanged): denials_checked is the sum of per-table catalog sweep cells (R1, same four sweeps as platformsplit-roles-check.sh) and refused statements. The 123 threshold is met by the per-table catalog sweep, NEVER by refused statements alone (the breakdown line prints both counts); the C3 record must say "per-table catalog sweep", not "negative tests". On the empty B1 database the sweep prints SKIP_TABLE_ABSENT (counted in skipped_table_absent, never a pass); B2 must show no skipped sweep. No existing row changed meaning.
# OPT-IN strict mode (C03 review 349 Low 1; default OFF, so existing runs and output are unchanged): set REQUIRE_DENIAL_FLOOR=123 in the environment and the run exits non-zero (one extra failure, RESULT FAIL) when denials_checked is below the floor or when skipped_table_absent is above 0 (an empty B1 database can no longer end RESULT PASS at 60; B2 must run strict). Unset or empty = current behavior. The value must be a whole number of at most 100000 (longer than 9 digits or above 100000 is refused, exit 2), otherwise the run is refused (exit 2); the comparison fails closed. The 123 floor itself is unchanged and is never lowered here. Counts such as "about 2594 / 2611" are CODE-READ estimates, UNVERIFIED until a measured TEST run.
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
C="${KX_PG_CONTAINER:-kx-test-postgres-1}"; DB=kiorly_marketplace
R_OWN=kiorly_marketplace_owner; R_MIG=kiorly_marketplace_migrator; R_RUN=kiorly_marketplace_runtime; R_JOB=kiorly_marketplace_jobs; R_OLD=kiorly_marketplace
# login roles of the other two databases (a foreign service would hold these): the sweep denies each of them every Marketplace table
FOREIGN="kiorly_platform_jobs kiorly_platform_migrator kiorly_platform_runtime kiorly_provider_jobs kiorly_provider_migrator kiorly_provider_runtime"
FQ="$(for f in $FOREIGN; do printf "'%s'," "$f"; done | sed 's/,$//')"
export PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=20000'
# AH-C2 Phase B window B1 (Marketplace), mirror of providersplit-roles-check.sh. DRAFT, NOT RUN. Differences from the Provider document:
#   * B1 runs on an EMPTY database (no tables, no ledger yet): every check that needs a table runs only when the table exists and is otherwise printed as SKIP_TABLE_ABSENT (counted separately, never as a pass).
#     The B2 run (after the data copy) must show skipped=0 for the table checks; the review of B2 reads that number.
#   * No money-table rule and no pay_ledger_guard trigger check: the 19 Pay-owner ledger tables are PLATFORM-owned and absent here. Instead c30 asserts that none of them is present (expected 0).
#   * jobs holds DML on OutboxEvent and InboxEvent only (C3-F1); the Provider extra tables do not apply.
#   * R_OLD is the host-created login `kiorly_marketplace` (create-db), not a bridge member: it must hold no CONNECT on the database after the apply.
# Names, SQLSTATE codes and counts only; no value is printed; every behavioural statement runs inside BEGIN ... ROLLBACK.
P() { docker exec -i -e PGOPTIONS "$C" psql -U postgres -d "$1" -X -A -t -F '|' -v ON_ERROR_STOP=1 -c "$2"; }
pg="$(kx_secret_get postgres)"
pwm="$(jq -r '.kiorly_marketplace_migrator_password // empty' <<<"$pg")"; pwr="$(jq -r '.kiorly_marketplace_runtime_password // empty' <<<"$pg")"
pwj="$(jq -r '.kiorly_marketplace_jobs_password // empty' <<<"$pg")"
[ -n "$pwm" ] && [ -n "$pwr" ] && [ -n "$pwj" ] || { echo "refused: role passwords are not in the bag (run the rolesplit apply first)"; exit 5; }
[ "$(P postgres "select count(*) from pg_database where datname='$DB'")" = 1 ] || { echo "refused: database $DB does not exist"; exit 3; }
GR=0; DN=0; FAIL=0; CAT=0; SKIP=0; SWC=0; BD=0; CD=0
note() { printf '%s\n' "$*"; }
# HAS note (review 349 Low 2): a failed P (dead connection, error text) reads as "table absent" here and the check is SKIPPED, never passed. Under `set -eu` the command substitution does not abort, so that skip is only visible in skipped_table_absent; strict mode (REQUIRE_DENIAL_FLOOR) turns any skip into a failure. The sweep path (SW) does not use HAS and fails first.
HAS() { [ "$(P "$DB" "select to_regclass('public.\"$1\"') is not null")" = t ]; }
CA() { local id="$1" kind="$2" exp="$3" got; got="$(P "${5:-$DB}" "$4" 2>&1 | head -3 | tr '\n' ' ' | sed -E 's/ +$//')"
  if [ "$got" = "$exp" ]; then r=PASS; else r="FAIL(got=$got)"; FAIL=$((FAIL+1)); fi
  if [ "$kind" = g ]; then GR=$((GR+1)); else DN=$((DN+1)); CD=$((CD+1)); fi; CAT=$((CAT+1)); note "$id cat $kind expect=[$exp] $r"; }
# SW id query absent_fn : one query returning "cells|violations" (a violation is a privilege that a role document forbids and the catalog shows as held); every cell is one denial check.
# Same helper as platformsplit-roles-check.sh (field split with cut instead of parameter expansion, because the B1 static pin forbids shell parameter expansion here); the only difference is the empty B1 database: cells=0 with no violation is SKIP_TABLE_ABSENT (counted in $SKIP, never a pass) when absent_fn says the table set is absent, otherwise it is a finding.
noTables() { [ "$UT" = 0 ]; }
noLedger() { ! HAS _prisma_migrations; }
SW() { local id="$1" got cells viol; got="$(P "$DB" "$2" 2>&1 | head -1)"; cells="$(printf '%s' "$got" | cut -d'|' -f1)"; viol="$(printf '%s' "$got" | cut -d'|' -f2)"
  if ! [[ "$cells" =~ ^[0-9]+$ ]] || ! [[ "$viol" =~ ^[0-9]+$ ]]; then FAIL=$((FAIL+1)); CAT=$((CAT+1)); note "$id sweep FAIL(got=$got)"; return 0; fi
  if [ "$cells" = 0 ]; then if [ "$viol" = 0 ] && "$3"; then SKIP=$((SKIP+1)); note "$id SKIP_TABLE_ABSENT sweep cells=0"; else FAIL=$((FAIL+1)); CAT=$((CAT+1)); note "$id sweep FAIL(got=$got)"; fi; return 0; fi
  DN=$((DN+cells)); SWC=$((SWC+cells)); FAIL=$((FAIL+viol)); CAT=$((CAT+1))
  if [ "$viol" = 0 ]; then r=PASS; else r="FAIL(violations=$viol)"; fi; note "$id sweep d cells=$cells violations=$viol $r"; }
# T id kind(allow|deny) role password db expected(sqlstate|any|ok|CONNECT_DENIED) sql : one real login over the network, statement inside a rolled-back transaction
T() { local id="$1" kind="$2" role="$3" pw="$4" db="$5" exp="$6" sql="$7" out code
  out="$(printf 'BEGIN;\n%s;\nROLLBACK;\n' "$sql" | docker exec -i -e PGPASSWORD="$pw" -e PGCONNECT_TIMEOUT=8 "$C" psql -h postgres -U "$role" -d "$db" -X -q -t -A -v ON_ERROR_STOP=1 -v VERBOSITY=sqlstate 2>&1 >/dev/null | head -3 | tr '\n' ' ')" || true
  if printf '%s' "$out" | grep -q 'is not permitted to log in'; then code=28000
  elif printf '%s' "$out" | grep -q 'does not have CONNECT privilege\|permission denied for database'; then code=CONNECT_DENIED
  elif printf '%s' "$out" | grep -qE 'password authentication failed|28P01'; then code=28P01
  elif printf '%s' "$out" | grep -qE 'ERROR: +[0-9A-Z]{5}'; then code="$(printf '%s' "$out" | grep -oE 'ERROR: +[0-9A-Z]{5}' | head -1 | grep -oE '[0-9A-Z]{5}$')"
  elif [ -z "$out" ]; then code=ok; else code="other:$(printf '%s' "$out" | cut -c1-60)"; fi
  if [ "$kind" = allow ]; then ok=0; [ "$code" = ok ] && ok=1; GR=$((GR+1)); else ok=0; if [ "$exp" = any ]; then [ "$code" != ok ] && ! printf '%s' "$code" | grep -q '^other' && ok=1; else [ "$code" = "$exp" ] && ok=1; fi; DN=$((DN+1)); BD=$((BD+1)); fi
  if [ "$ok" = 1 ]; then r=PASS; else r="FAIL(got=$code)"; FAIL=$((FAIL+1)); fi; note "$id $kind $role->$db expect=$exp $r"; }
# TT table id kind role pw exp sql : like T, but only when the table exists (B1: empty database)
TT() { local tb="$1"; shift; if HAS "$tb"; then T "$@"; else SKIP=$((SKIP+1)); note "$1 SKIP_TABLE_ABSENT table=$tb"; fi; }

OTHERS="$(P postgres "select string_agg(datname, ' ' order by datname) from pg_database where not datistemplate and datname not in ('$DB','postgres')")"
note "server_version=$(P postgres 'show server_version' | cut -d' ' -f1) other_databases=$(wc -w <<<"$OTHERS")"
UT="$(P "$DB" "select count(*) from information_schema.tables where table_schema not in ('pg_catalog','information_schema')")"
note "user_tables=$UT ledger_present=$(P "$DB" "select to_regclass('public._prisma_migrations') is not null")"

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
  CA c10 g 0 "select count(*) filter (where not (has_table_privilege('$R_RUN', c.oid, 'SELECT') and has_table_privilege('$R_RUN', c.oid, 'INSERT') and has_table_privilege('$R_RUN', c.oid, 'UPDATE') and has_table_privilege('$R_RUN', c.oid, 'DELETE'))) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and c.relname <> '_prisma_migrations'"
  CA c11 d 0 "select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and (has_table_privilege('$R_RUN', c.oid, 'TRUNCATE') or has_table_privilege('$R_RUN', c.oid, 'TRIGGER') or has_table_privilege('$R_RUN', c.oid, 'REFERENCES'))"
  CA c12 d 0 "select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relname='_prisma_migrations' and (has_table_privilege('$R_RUN', c.oid, 'SELECT') or has_table_privilege('$R_RUN', c.oid, 'INSERT') or has_table_privilege('$R_RUN', c.oid, 'UPDATE') or has_table_privilege('$R_RUN', c.oid, 'DELETE'))"
  CA c13 d 0 "select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and c.relname not in ('OutboxEvent','InboxEvent') and (has_table_privilege('$R_JOB', c.oid, 'SELECT') or has_table_privilege('$R_JOB', c.oid, 'INSERT') or has_table_privilege('$R_JOB', c.oid, 'UPDATE') or has_table_privilege('$R_JOB', c.oid, 'DELETE'))"
  # c14: after B2 jobs holds DML on exactly the two tables. On the empty B1 database the expectation is 0 present tables (printed as the table count, not as a pass of the grant).
  CA c14 g 0 "select count(*) filter (where not (has_table_privilege('$R_JOB', c.oid, 'SELECT') and has_table_privilege('$R_JOB', c.oid, 'INSERT') and has_table_privilege('$R_JOB', c.oid, 'UPDATE') and has_table_privilege('$R_JOB', c.oid, 'DELETE'))) from pg_class c where c.relnamespace='public'::regnamespace and c.relname in ('OutboxEvent','InboxEvent')"
  CA c15 d 0 "select count(*) from pg_database d, unnest(array['$R_MIG','$R_RUN','$R_JOB']) r where not d.datistemplate and d.datname not in ('$DB','postgres') and has_database_privilege(r, d.datname, 'CONNECT')" postgres
  CA c16 d 0 "select count(*) from pg_auth_members m join pg_roles r on r.oid=m.member where r.rolname in ('$R_RUN','$R_JOB','$R_MIG','$R_OWN')" postgres
  CA c17 d 0 "select count(*) from pg_proc p where p.pronamespace='public'::regnamespace and not exists (select 1 from pg_depend d where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e') and (p.proacl is null or exists (select 1 from aclexplode(p.proacl) a where a.grantee=0))"
  CA c18 d f "select has_database_privilege('$R_OLD', '$DB', 'CONNECT')" postgres
  CA c19 d f "select rolsuper from pg_roles where rolname='$R_OLD'" postgres
  if [ "$PH" = retired ]; then CA c32 d f "select rolcanlogin from pg_roles where rolname='$R_OLD'" postgres; fi
  CA c20 d 0 "select count(*) from pg_roles r where r.rolname in ('$R_RUN','$R_JOB','$R_MIG') and (pg_has_role(r.oid, (select oid from pg_roles where rolname='platform'), 'member') or pg_has_role(r.oid, (select oid from pg_roles where rolname='kiorly_provider'), 'member'))" postgres
  # c30 (criterion 5 guard): none of the 19 PLATFORM-owned Pay ledger tables may exist in this database
  CA c30 d 0 "select count(*) from pg_tables where schemaname='public' and tablename in ('LedgerEntry','LedgerTx','Payout','PaymentIntent','PaymentAttempt','PaymentDispute','PaymentMethodToken','Refund','PayLink','PayLinkIssue','PayRoutingDecision','PayWebhookInbox','PspSettlementFile','PspSettlementLine','PspSetting','PayKillSwitch','PayMatchSignal','PayOrgProviderPref','PayFraudAssessment')"
  CA c31 d "" "select string_agg(extname, ',' order by extname) from pg_extension where extname not in ('plpgsql','btree_gist','pg_trgm')"
  CA c33 g 6 "select count(*) from pg_roles where rolname in ($FQ)" postgres
  # R1 per-table sweep, one denial cell per real (role, table, privilege) triple, tables read from the catalog
  #  A every foreign login (migrator, runtime, jobs of the OTHER databases) x every table x SELECT
  #  B own jobs x every table outside its inbox/outbox pair x SELECT
  #  C own runtime x every table x TRUNCATE, and the migration ledger x SELECT
  SW sweepA "select count(*), count(*) filter (where has_table_privilege(r.oid, c.oid, 'SELECT')) from pg_class c cross join pg_roles r where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and r.rolname in ($FQ)" noTables
  SW sweepB "select count(*), count(*) filter (where has_table_privilege('$R_JOB', c.oid, 'SELECT')) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and c.relname not in ('OutboxEvent','InboxEvent')" noTables
  SW sweepC "select count(*), count(*) filter (where has_table_privilege('$R_RUN', c.oid, 'TRUNCATE')) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p')" noTables
  SW sweepL "select count(*), count(*) filter (where has_table_privilege('$R_RUN', c.oid, 'SELECT')) from pg_class c where c.relnamespace='public'::regnamespace and c.relname='_prisma_migrations'" noLedger
fi

if [ "$V" = negative ] || [ "$V" = all ]; then
  # RUNTIME: denied, no table needed (own database: DDL, ownership, escalation)
  T r11 deny $R_RUN "$pwr" $DB 42501 'create table public.b1_probe (x int)'
  T r15 deny $R_RUN "$pwr" $DB 42501 'create schema b1_probe'
  T r16 deny $R_RUN "$pwr" $DB 42501 'create extension if not exists dblink'
  T r18 deny $R_RUN "$pwr" $DB 42501 'create function public.b1_probe() returns int language sql as $q$ select 1 $q$'
  T r19 deny $R_RUN "$pwr" $DB 42501 "alter default privileges for role $R_MIG in schema public grant select on tables to public"
  T r20 deny $R_RUN "$pwr" $DB 42501 "set role $R_MIG"
  T r21 deny $R_RUN "$pwr" $DB 42501 'set role postgres'
  T r22 deny $R_RUN "$pwr" $DB 42501 "alter role $R_RUN superuser"
  T r23 deny $R_RUN "$pwr" $DB 42501 'copy (select 1) to program $q$true$q$'
  T r24 deny $R_RUN "$pwr" $DB 42501 "select pg_read_file('/etc/passwd')"
  T r26 deny $R_RUN "$pwr" $DB 42501 "alter database $DB set statement_timeout = 1"
  T r27 deny $R_RUN "$pwr" $DB 42883 "select dblink_connect('host=postgres dbname=platform')"
  T r28 deny $R_RUN "wrong-$pwr" $DB 28P01 'select 1'
  # RUNTIME: allowed (needs the migrated tables; skipped on the empty B1 database)
  TT OutboxEvent r01 allow $R_RUN "$pwr" $DB ok 'select count(*) from public."OutboxEvent"'
  TT OutboxEvent r03 allow $R_RUN "$pwr" $DB ok 'update public."OutboxEvent" set id = id where false'
  TT OutboxEvent r04 allow $R_RUN "$pwr" $DB ok 'delete from public."OutboxEvent" where false'
  TT OutboxEvent r14 deny $R_RUN "$pwr" $DB 42501 'truncate public."OutboxEvent"'
  TT OutboxEvent r13 deny $R_RUN "$pwr" $DB 42501 'drop table public."OutboxEvent"'
  TT OutboxEvent r12 deny $R_RUN "$pwr" $DB 42501 'alter table public."OutboxEvent" add column b1_probe int'
  TT OutboxEvent r25 deny $R_RUN "$pwr" $DB 42501 'alter table public."OutboxEvent" disable trigger all'
  TT _prisma_migrations r10 deny $R_RUN "$pwr" $DB 42501 'select count(*) from public._prisma_migrations'
  # RUNTIME and JOBS and MIGRATOR: no other database (platform and kiorly_provider included): connect refused
  for d in $OTHERS; do T "x-run-$d" deny $R_RUN "$pwr" "$d" CONNECT_DENIED 'select 1'; done
  for d in $OTHERS; do T "x-job-$d" deny $R_JOB "$pwj" "$d" CONNECT_DENIED 'select 1'; done
  for d in $OTHERS; do T "x-mig-$d" deny $R_MIG "$pwm" "$d" CONNECT_DENIED 'select 1'; done
  # JOBS
  T j06 deny $R_JOB "$pwj" $DB 42501 'create table public.b1_probe (x int)'
  T j10 deny $R_JOB "$pwj" $DB 42501 "set role $R_MIG"
  TT OutboxEvent j01 allow $R_JOB "$pwj" $DB ok 'select count(*) from public."OutboxEvent"'
  TT OutboxEvent j02 allow $R_JOB "$pwj" $DB ok 'update public."OutboxEvent" set id = id where false'
  TT InboxEvent j11 allow $R_JOB "$pwj" $DB ok 'select count(*) from public."InboxEvent"'
  TT OutboxEvent j07 deny $R_JOB "$pwj" $DB 42501 'truncate public."OutboxEvent"'
  TT _prisma_migrations j05 deny $R_JOB "$pwj" $DB 42501 'select count(*) from public._prisma_migrations'
  # MIGRATOR (DDL inside a rolled-back transaction)
  T g02 allow $R_MIG "$pwm" $DB ok 'create table public.b1_probe (x int)'
  T g04 deny $R_MIG "$pwm" $DB 42501 'create role b1_probe'
  T g05 deny $R_MIG "$pwm" $DB 42501 "alter database $DB owner to $R_MIG"
  T g06 deny $R_MIG "$pwm" $DB 42501 'set role postgres'
  TT _prisma_migrations g01 allow $R_MIG "$pwm" $DB ok 'select count(*) from public._prisma_migrations'
fi
if [ "$PH" = retired ] && { [ "$V" = negative ] || [ "$V" = all ]; }; then
  pwo="$(jq -r '.kiorly_marketplace_password // empty' <<<"$pg")"
  if [ -n "$pwo" ]; then T o04 deny $R_OLD "$pwo" $DB 28000 'select 1'; else note "o04 SKIP_NO_BAG_PASSWORD old login probe not run (c32 rolcanlogin carries the evidence)"; fi
fi
note "denials_breakdown per_table_catalog_sweep_cells=$SWC catalog_absence_checks=$CD refused_statements=$BD (the 123 threshold is met by the per-table catalog sweep, never by refused statements)"
if [ -n "$FLOOR" ]; then
  if ! [ "$DN" -ge "$FLOOR" ] 2>/dev/null; then FAIL=$((FAIL+1)); note "strict FAIL denials_checked=$DN below REQUIRE_DENIAL_FLOOR=$FLOOR"; fi
  if [ "$SKIP" -gt 0 ]; then FAIL=$((FAIL+1)); note "strict FAIL skipped_table_absent=$SKIP above 0"; fi
fi
echo "SUMMARY view=$V grants_checked=$GR denials_checked=$DN failures=$FAIL catalog_checks=$CAT skipped_table_absent=$SKIP"
# a failed assertion must fail the SSM document (non-zero), not only print RESULT FAIL
if [ "$FAIL" = 0 ]; then echo "RESULT PASS"; exit 0; else echo "RESULT FAIL"; exit 1; fi
