#!/bin/bash
# N7 verifier (SEP-N7-H0 closure prerequisite). READ ONLY: only catalog reads and `select 1` logins; nothing is created, changed or ended. DRAFT, INERT: merging runs nothing; the founder window runs it on the TEST host after retire (or restore).
# Usage: n7-verify.sh --expect retired|restored
#   retired   each legacy login cannot authenticate (negative login test: SQLSTATE 28000 "not permitted to log in" with the CORRECT secret; a rejected secret, 28P01, proves nothing and is "could not check"), has no session, and
#   restored  each legacy login authenticates again (after the restore document);
# in both: every independent service role (migrator, runtime, jobs of platform, provider, marketplace) still authenticates to its own database, runtime and jobs of each database hold a live session, and NO independent role can connect to any other database (catalog privilege AND a real connect attempt per pair).
# Secrets: read from the host secret bag, handed to psql only through the environment of the docker exec (never in argv, never printed). Output: names, SQLSTATE words and counts only.
# Exit: 0 RESULT PASS, 1 RESULT FAIL (at least one finding), 2 RESULT INCONCLUSIVE (could not check: usage, not the TEST host, docker or database unreachable, a secret missing, the legacy secret rejected). Never 0 without RESULT PASS.
# Test hooks: KX_LIB KX_DOCKER KX_PG_CONTAINER KX_PG_HOST (default postgres).
set -Eeu
trap 'echo "could not check: unexpected error (line $LINENO)"; echo "RESULT INCONCLUSIVE"; exit 2' ERR
EXP=""
if [ "$#" = 2 ] && [ "$1" = "--expect" ]; then EXP="$2"; fi
case "$EXP" in retired|restored) ;; *) echo "usage: n7-verify.sh --expect retired|restored"; echo "RESULT INCONCLUSIVE"; exit 2;; esac
. "${KX_LIB:-/usr/local/lib/kx/kx-lib.sh}"
[ "$KX_ENV" = "test" ] || { echo "refused: not the TEST host"; echo "RESULT INCONCLUSIVE"; exit 2; }
DK="${KX_DOCKER:-docker}"
C="${KX_PG_CONTAINER:-kx-test-postgres-1}"
PGH="${KX_PG_HOST:-postgres}"
export PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=20000'
P() { "$DK" exec -i -e PGOPTIONS "$C" psql -U postgres -d "$1" -X -A -t -F '|' -v ON_ERROR_STOP=1 -c "$2"; }
command -v "$DK" >/dev/null 2>&1 || { echo "could not check: docker is not available"; echo "RESULT INCONCLUSIVE"; exit 2; }
command -v jq >/dev/null 2>&1 || { echo "could not check: jq is not available"; echo "RESULT INCONCLUSIVE"; exit 2; }
[ "$(P postgres 'select 1' 2>/dev/null | head -1)" = 1 ] || { echo "could not check: the database server is not reachable"; echo "RESULT INCONCLUSIVE"; exit 2; }
# fixed lists: database | legacy login | migrator | runtime | jobs
ROWS="platform:platform:kiorly_platform_migrator:kiorly_platform_runtime:kiorly_platform_jobs kiorly_provider:kiorly_provider:kiorly_provider_migrator:kiorly_provider_runtime:kiorly_provider_jobs kiorly_marketplace:kiorly_marketplace:kiorly_marketplace_migrator:kiorly_marketplace_runtime:kiorly_marketplace_jobs"
LEG_ALL="'platform','kiorly_provider','kiorly_marketplace'"
pg="$(kx_secret_get postgres)"
jq -e 'type=="object"' >/dev/null <<<"$pg" || { echo "could not check: the postgres secret bag is unreadable"; echo "RESULT INCONCLUSIVE"; exit 2; }
secret() { jq -r --arg k "$1" '.[$k] // empty' <<<"$pg"; }
N=0; FAIL=0; INC=0
note() { printf '%s\n' "$*"; }
ok() { N=$((N+1)); note "$1 PASS $2"; }
bad() { N=$((N+1)); FAIL=$((FAIL+1)); note "$1 FAIL $2"; }
inc() { N=$((N+1)); INC=$((INC+1)); note "$1 INCONCLUSIVE $2"; }
num() { local v; v="$(P "$1" "$2" 2>/dev/null | head -1 | tr -d '[:space:]')" || true; if [[ "$v" =~ ^[0-9]+$ ]]; then printf '%s' "$v"; else printf '%s' -1; fi; }
# probe role secret database : one real login (select 1); prints ok | 28000 | 28P01 | CONNECT_DENIED | other
probe() {
  local out code
  out="$(printf 'select 1;\n' | PGPASSWORD="$2" "$DK" exec -i -e PGPASSWORD -e PGCONNECT_TIMEOUT=8 "$C" psql -h "$PGH" -U "$1" -d "$3" -X -q -t -A -v ON_ERROR_STOP=1 2>&1 >/dev/null | head -3 | tr '\n' ' ')" || true
  if printf '%s' "$out" | grep -q 'is not permitted to log in'; then code=28000
  elif printf '%s' "$out" | grep -qE 'does not have CONNECT privilege|permission denied for database'; then code=CONNECT_DENIED
  elif printf '%s' "$out" | grep -qE 'password authentication failed|28P01'; then code=28P01
  elif [ -z "$out" ]; then code=ok
  else code=other; fi
  printf '%s' "$code"
}
ALLDB="$(P postgres "select string_agg(datname, ' ' order by datname) from pg_database where not datistemplate and datname <> 'postgres'")"
note "expect=$EXP databases=$(wc -w <<<"$ALLDB")"
for row in $ROWS; do
  IFS=: read -r db leg mig run job <<<"$row"
  # 1. the legacy login: catalog state, then the real login attempt with the stored secret
  cl="$(P postgres "select rolcanlogin from pg_roles where rolname='$leg'" | head -1)"
  lk="$leg"; [ "$leg" = platform ] && lk="platform_password"; [ "$leg" = kiorly_provider ] && lk="kiorly_provider_password"; [ "$leg" = kiorly_marketplace ] && lk="kiorly_marketplace_password"
  lpw="$(secret "$lk")"; [ "$leg" = platform ] && [ -z "$lpw" ] && lpw="$(secret kiorly_platform_password)"
  if [ "$EXP" = retired ]; then
    if [ "$cl" = f ]; then ok "legacy_$leg catalog" "(rolcanlogin=f)"; else bad "legacy_$leg catalog" "(rolcanlogin=$cl expected f)"; fi
    if [ -z "$lpw" ]; then inc "legacy_$leg negative_login" "(legacy secret not in the bag: the login test cannot run)"
    else
      # mut:negativeLogin:begin
      code="$(probe "$leg" "$lpw" "$db")"
      case "$code" in
        28000) ok "legacy_$leg negative_login" "(SQLSTATE 28000 not permitted to log in)";;
        28P01) inc "legacy_$leg negative_login" "(secret rejected, 28P01: NOLOGIN is not observable, was the secret rotated?)";;
        ok) bad "legacy_$leg negative_login" "(the legacy login AUTHENTICATED)";;
        *) bad "legacy_$leg negative_login" "(unexpected result $code)";;
      esac
      # mut:negativeLogin:end
    fi
    ls="$(num postgres "select count(*) from pg_stat_activity where usename='$leg'")"
    if [ "$ls" = 0 ]; then ok "legacy_$leg sessions" "(0)"; else bad "legacy_$leg sessions" "($ls expected 0)"; fi
  else
    if [ "$cl" = t ]; then ok "legacy_$leg catalog" "(rolcanlogin=t)"; else bad "legacy_$leg catalog" "(rolcanlogin=$cl expected t)"; fi
    if [ -z "$lpw" ]; then inc "legacy_$leg login" "(legacy secret not in the bag)"
    else code="$(probe "$leg" "$lpw" "$db")"
      case "$code" in ok) ok "legacy_$leg login" "(authenticated)";; 28P01) inc "legacy_$leg login" "(secret rejected, 28P01)";; *) bad "legacy_$leg login" "(result $code)";; esac
    fi
  fi
  # 2. every independent role still authenticates to its own database, and the service pair holds a live session
  for r in $mig $run $job; do
    pw="$(secret "${r}_password")"
    if [ -z "$pw" ]; then inc "independent_$r login" "(secret ${r}_password not in the bag)"; continue; fi
    code="$(probe "$r" "$pw" "$db")"
    if [ "$code" = ok ]; then ok "independent_$r login_own_db" "($db)"; else bad "independent_$r login_own_db" "($db result $code)"; fi
  done
  for r in $run $job; do
    s="$(num postgres "select count(*) from pg_stat_activity where usename='$r' and datname='$db'")"
    if [ "$s" -ge 1 ]; then ok "independent_$r service_connected" "(sessions=$s)"; else bad "independent_$r service_connected" "(sessions=$s, the service is not connected through its own role)"; fi
  done
  # 3. no cross database access: catalog first, then a real connect attempt to every other database
  for r in $mig $run $job; do
    pw="$(secret "${r}_password")"
    for d in $ALLDB; do
      [ "$d" = "$db" ] && continue
      cp="$(P postgres "select has_database_privilege('$r', '$d', 'CONNECT')" | head -1)"
      if [ "$cp" = f ]; then ok "cross_db_$r catalog" "($d CONNECT=f)"; else bad "cross_db_$r catalog" "($d CONNECT=$cp)"; fi
      if [ -z "$pw" ]; then inc "cross_db_$r connect" "($d secret missing)"; continue; fi
      code="$(probe "$r" "$pw" "$d")"
      if [ "$code" = CONNECT_DENIED ]; then ok "cross_db_$r connect" "($d denied)"; else bad "cross_db_$r connect" "($d result $code expected CONNECT_DENIED)"; fi
    done
  done
done
echo "SUMMARY expect=$EXP checks=$N failures=$FAIL inconclusive=$INC"
if [ "$FAIL" != 0 ]; then echo "RESULT FAIL"; exit 1; fi
if [ "$INC" != 0 ]; then echo "could not check: $INC check(s) inconclusive"; echo "RESULT INCONCLUSIVE"; exit 2; fi
echo "RESULT PASS"; exit 0
