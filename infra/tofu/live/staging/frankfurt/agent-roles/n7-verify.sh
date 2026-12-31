#!/bin/bash
# N7 verifier (SEP-N7-H0 closure prerequisite). READ ONLY: only catalog reads and `select 1` logins; nothing is created, changed or ended. DRAFT, INERT: merging runs nothing; the founder window runs it on the TEST host after retire (or restore).
# Usage: n7-verify.sh --expect retired|restored --head <40 hex: the Clinic candidate head the script file was taken from>
# WHO RUNS IT: a person with a TEST host role (the founder window; nobody else has access), with this exact file copied to the host (not piped: the script hashes its own file). The first output line records `script_sha256` (of this file) and `candidate_head` (as given); anyone can recompute the hash of the file at that head with `git show <head>:<path> | sha256sum`.
# A SECOND INDEPENDENT RUN means the same file (same script_sha256) executed again on the TEST host by a different person or role. Reading the first run's output is output-reading verification: it is NOT a second run.
#   retired   each legacy login cannot authenticate (negative login test: SQLSTATE 28000 "not permitted to log in" with the CORRECT secret; a rejected secret, 28P01, proves nothing and is "could not check"), has no session, NO running container still names a legacy login in a database URL or PGUSER, and
#   restored  each legacy login authenticates again (after the restore document);
# in both: every independent service role (migrator, runtime, jobs of platform, provider, marketplace) still authenticates to its own database, the runtime role of each database holds a live NON-psql session (the jobs role too, ONLY for platform: platform-jobs is the one jobs consumer today; provider and marketplace run their jobs inside the runtime process),
# and NO independent role can connect to any other database (catalog privilege AND a real connect attempt per pair). A session opened by hand with psql NEVER satisfies a check. A role is "connected" if a session is seen in at least one of KX_N7_VERIFY_SAMPLES samples (so an idle pool that closed its connections is not a false failure).
# Secrets: read from the host secret bag, handed to psql only through the environment of the docker exec (never in argv, never printed). Output: names, SQLSTATE words and counts only.
# Exit: 0 RESULT PASS, 1 RESULT FAIL (at least one finding), 2 RESULT INCONCLUSIVE (could not check: usage, not the TEST host, docker or database unreachable, a secret missing, the legacy secret rejected). Never 0 without RESULT PASS.
# Test hooks: KX_LIB KX_DOCKER KX_PG_CONTAINER KX_PG_HOST (default postgres) KX_N7_VERIFY_SAMPLES (default 6) KX_N7_VERIFY_SECS (default 5) KX_N7_CTR_FILTER.
set -Eeu
trap 'echo "could not check: unexpected error (line $LINENO)"; echo "RESULT INCONCLUSIVE"; exit 2' ERR
EXP=""; HEAD_SHA=""
if [ "$#" = 4 ] && [ "$1" = "--expect" ] && [ "$3" = "--head" ]; then EXP="$2"; HEAD_SHA="$4"; fi
case "$EXP" in retired|restored) ;; *) echo "usage: n7-verify.sh --expect retired|restored --head <40 hex candidate head>"; echo "RESULT INCONCLUSIVE"; exit 2;; esac
[[ "$HEAD_SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "usage: --head must be the 40 hex characters of the candidate head"; echo "RESULT INCONCLUSIVE"; exit 2; }
# the header binds this run to the exact bytes and the candidate head (a record can then name both)
if command -v sha256sum >/dev/null 2>&1; then SELF_SHA="$(sha256sum "$0" 2>/dev/null | cut -d' ' -f1)"; elif command -v shasum >/dev/null 2>&1; then SELF_SHA="$(shasum -a 256 "$0" 2>/dev/null | cut -d' ' -f1)"; else SELF_SHA=""; fi
[[ "$SELF_SHA" =~ ^[0-9a-f]{64}$ ]] || { echo "could not check: the hash of this script file cannot be computed (run the file, do not pipe it)"; echo "RESULT INCONCLUSIVE"; exit 2; }
echo "n7-verify script_sha256=$SELF_SHA candidate_head=$HEAD_SHA expect=$EXP"
. "${KX_LIB:-/usr/local/lib/kx/kx-lib.sh}"
[ "$KX_ENV" = "test" ] || { echo "refused: not the TEST host"; echo "RESULT INCONCLUSIVE"; exit 2; }
DK="${KX_DOCKER:-docker}"
C="${KX_PG_CONTAINER:-kx-test-postgres-1}"
PGH="${KX_PG_HOST:-postgres}"
VS="${KX_N7_VERIFY_SAMPLES:-6}"; VW="${KX_N7_VERIFY_SECS:-5}"
[[ "$VS" =~ ^[1-9][0-9]*$ && "$VW" =~ ^[0-9]+$ ]] && [ "$VS" -le 60 ] && [ "$VW" -le 30 ] || { echo "could not check: bad sample settings"; echo "RESULT INCONCLUSIVE"; exit 2; }
CTR_FILTER="${KX_N7_CTR_FILTER:-}"
GT='{''{'; GE='}''}'
export PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=20000'
P() { "$DK" exec -i -e PGOPTIONS "$C" psql -U postgres -d "$1" -X -A -t -F '|' -v ON_ERROR_STOP=1 -c "$2"; }
command -v "$DK" >/dev/null 2>&1 || { echo "could not check: docker is not available"; echo "RESULT INCONCLUSIVE"; exit 2; }
command -v jq >/dev/null 2>&1 || { echo "could not check: jq is not available"; echo "RESULT INCONCLUSIVE"; exit 2; }
[ "$(P postgres 'select 1' 2>/dev/null | head -1)" = 1 ] || { echo "could not check: the database server is not reachable"; echo "RESULT INCONCLUSIVE"; exit 2; }
# fixed lists: database | legacy login | migrator | runtime | jobs | needjobs (1 only where a jobs consumer exists today: platform-jobs)
ROWS="platform:platform:kiorly_platform_migrator:kiorly_platform_runtime:kiorly_platform_jobs:1 kiorly_provider:kiorly_provider:kiorly_provider_migrator:kiorly_provider_runtime:kiorly_provider_jobs:0 kiorly_marketplace:kiorly_marketplace:kiorly_marketplace_migrator:kiorly_marketplace_runtime:kiorly_marketplace_jobs:0"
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
# Every RUNNING container's configured database login, names only (container, variable name, role). KEEP IDENTICAL to ctr_logins in n7-legacy-login-lib.sh (a test compares the two texts). Returns 1 when it cannot be read.
ctr_logins() {
  local ids id name envs line key val rest cred u
  if [ -n "$CTR_FILTER" ]; then ids="$("$DK" ps -q --filter "$CTR_FILTER" 2>/dev/null)" || return 1; else ids="$("$DK" ps -q 2>/dev/null)" || return 1; fi
  for id in $ids; do
    name="$("$DK" inspect -f "$GT.Name$GE" "$id" 2>/dev/null)" || return 1
    envs="$("$DK" inspect -f "${GT}range .Config.Env$GE${GT}println .$GE${GT}end$GE" "$id" 2>/dev/null)" || return 1
    while IFS= read -r line; do
      [[ "$line" == *=* ]] || continue
      key="${line%%=*}"; val="${line#*=}"
      case "$val" in
        postgres://*|postgresql://*) rest="${val#*://}"; [[ "$rest" == *@* ]] || continue; cred="${rest%%@*}"; u="${cred%%:*}";;
        *) [ "$key" = PGUSER ] || continue; u="$val";;
      esac
      case "$u" in platform|kiorly_provider|kiorly_marketplace) echo "${name#/} $key $u";; esac
    done <<<"$envs"
  done
}
# a session of the role in the database that is not a psql session (a hand-opened psql session never counts), seen in at least one of the samples; prints the sessions of the last sample that saw one, else 0
seen_service_session() {
  local i n=0
  for ((i = 1; i <= VS; i++)); do
    n="$(num postgres "select count(*) from pg_stat_activity where usename='$1' and datname='$2' and application_name <> 'psql'")"
    if [ "$n" -ge 1 ]; then printf '%s' "$n"; return 0; fi
    if [ "$i" -lt "$VS" ]; then sleep "$VW"; fi
  done
  printf '%s' 0
}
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
if [ "$EXP" = retired ]; then
  # no running container may still name a legacy login (an idle pooled consumer that holds no session now would otherwise pass unseen)
  if cl_out="$(ctr_logins)"; then
    cn="$(printf '%s' "$cl_out" | awk 'NF{n++} END{print n+0}')"
    if [ "$cn" = 0 ]; then ok "containers no_legacy_login_named" "(0)"; else bad "containers no_legacy_login_named" "($cn expected 0)"; printf '%s\n' "$cl_out" | sed 's/^/offender /'; fi
  else inc "containers no_legacy_login_named" "(the running containers cannot be read)"; fi
fi
for row in $ROWS; do
  IFS=: read -r db leg mig run job nj <<<"$row"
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
  sv="$run"; [ "$nj" = 1 ] && sv="$run $job"
  for r in $sv; do
    s="$(seen_service_session "$r" "$db")"
    if [ "$s" -ge 1 ]; then ok "independent_$r service_connected" "(sessions=$s)"; else bad "independent_$r service_connected" "(sessions=$s, the service is not connected through its own role; a hand-opened psql session does not count)"; fi
  done
  [ "$nj" = 1 ] || note "info independent_$job service_connected: not required (no service connects as $job today, the jobs run inside the runtime process)"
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
