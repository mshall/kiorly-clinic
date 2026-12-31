# N7 shared prelude (prepended into both documents by n7-legacy-login.tf; no shebang because it is embedded). SEP-N7-H0: retire and restore of the three legacy per-database LOGIN roles. DRAFT, INERT: merging applies nothing.
# Names, counts, words and exit codes only: no secret, URL, row value, account id or host id is ever printed, and this prelude never reads the secret bag.
# Double-brace words in the scripts are SSM parameters; there is NO other double brace anywhere.
# Test hooks (environment, defaults are the real TEST host values): KX_LIB KX_DOCKER KX_PG_CONTAINER KX_LOCK KX_RUN KX_N7_RECENT_SECS KX_N7_WINDOW_SAMPLES KX_N7_WINDOW_SECS KX_N7_CTR_FILTER.
# A service session counts ONLY if it is not a psql session (application_name <> 'psql'): a session opened by hand with psql NEVER satisfies a gate. This is a mitigation, not a proof (a hand-set PGAPPNAME would defeat it): the evidence rule is that nobody opens a session to satisfy a gate.
# Exit codes: 0 done or plan printed, 2 refused input or not the TEST host, 3 database or role missing or unreachable, 4 a guard failed (nothing changed), 6 a pinned hash differs (nothing ran), 7 state after the step is not the expected one, 75 a deploy holds the host lock.
set -euo pipefail
. "${KX_LIB:-/usr/local/lib/kx/kx-lib.sh}"
[ "$KX_ENV" = "test" ] || { echo "refused: not the TEST host"; exit 2; }
[ "$KX_DB_MODE" = "host" ] || { echo "refused: not a host-mode database"; exit 2; }
DK="${KX_DOCKER:-docker}"
C="${KX_PG_CONTAINER:-kx-test-postgres-1}"
LOCKF="${KX_LOCK:-/var/lock/kx-deploy.lock}"
RUNDIR="${KX_RUN:-/run}"
# a legacy connection younger than this is treated as a client that still depends on it (default 60 s)
RECENT_SECS="${KX_N7_RECENT_SECS:-60}"
[[ "$RECENT_SECS" =~ ^[0-9]+$ ]] || { echo "refused: bad recent window"; exit 2; }
# FIXED role lists. No parameter, no environment value and no catalog read ever adds a role name to these; every statement below uses only these literals.
LEG_ALL="'platform','kiorly_provider','kiorly_marketplace'"
IND_ALL="'kiorly_platform_migrator','kiorly_platform_runtime','kiorly_platform_jobs','kiorly_provider_migrator','kiorly_provider_runtime','kiorly_provider_jobs','kiorly_marketplace_migrator','kiorly_marketplace_runtime','kiorly_marketplace_jobs'"
# database | legacy login | runtime role | jobs role | needjobs of each service group. needjobs=1 ONLY where a jobs consumer exists today (platform-jobs on kiorly_platform_jobs). platform-provider and platform-marketplace run their jobs inside the process on the ONE runtime
# DATABASE_URL, so no service creates a kiorly_provider_jobs or kiorly_marketplace_jobs session (open point O-J2 of the scheduler ownership design): requiring one would make apply impossible and invite a hand-opened session as false evidence.
SERVICE_ROWS="platform:platform:kiorly_platform_runtime:kiorly_platform_jobs:1 kiorly_provider:kiorly_provider:kiorly_provider_runtime:kiorly_provider_jobs:0 kiorly_marketplace:kiorly_marketplace:kiorly_marketplace_runtime:kiorly_marketplace_jobs:0"
# measured zero-legacy-connections window: N samples, S seconds apart; every sample must show ZERO sessions of the three legacy roles. Defaults 12 samples x 15 s. 0 samples = skipped, TEST HOOK ONLY (it lets the terminate step be exercised).
WIN_SAMPLES="${KX_N7_WINDOW_SAMPLES:-12}"
WIN_SECS="${KX_N7_WINDOW_SECS:-15}"
[[ "$WIN_SAMPLES" =~ ^[0-9]+$ && "$WIN_SECS" =~ ^[0-9]+$ ]] || { echo "refused: bad window"; exit 2; }
[ "$WIN_SAMPLES" -le 120 ] && [ "$WIN_SECS" -le 60 ] && [ $((WIN_SAMPLES * WIN_SECS)) -le 600 ] || { echo "refused: window too large (at most 120 samples, 60 s apart, 600 s in all)"; exit 2; }
CTR_FILTER="${KX_N7_CTR_FILTER:-}"
GT='{''{'; GE='}''}'
export PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=20000'
# read-only superuser query (PGOPTIONS is passed on by name); the mutating runs below do not pass it
P() { "$DK" exec -i -e PGOPTIONS "$C" psql -U postgres -d "$1" -X -A -t -F '|' -v ON_ERROR_STOP=1 -c "$2"; }
# a number or -1 (never an empty string, never an error)
num() { local v; v="$(P "$1" "$2" 2>/dev/null | head -1 | tr -d '[:space:]')" || true; if [[ "$v" =~ ^[0-9]+$ ]]; then printf '%s' "$v"; else printf '%s' -1; fi; }
FAILS=0; PASSES=0
gate() { # name PASS|FAIL detail
  if [ "$2" = PASS ]; then PASSES=$((PASSES+1)); else FAILS=$((FAILS+1)); fi
  echo "gate $1: $2 $3"; }
want() { # name actual expected detail
  if [ "$2" = "$3" ]; then gate "$1" PASS "($4=$2)"; else gate "$1" FAIL "($4=$2 expected $3)"; fi; }
role_state() { P postgres "select string_agg(rolname||':'||case when rolcanlogin then 'login' else 'nologin' end, ',' order by rolname) from pg_roles where rolname in ($LEG_ALL)"; }
# gates shared by retire and restore (structure: databases, the three legacy roles, the nine independent roles)
common_gates() {
  [ "$(num postgres 'select 1')" = 1 ] || { echo "could not check: the database server is not reachable"; exit 3; }
  want databases_exist "$(num postgres "select count(*) from pg_database where datname in ('platform','kiorly_provider','kiorly_marketplace')")" 3 count
  want legacy_roles_exist "$(num postgres "select count(*) from pg_roles where rolname in ($LEG_ALL)")" 3 count
  want independent_roles_exist_and_login "$(num postgres "select count(*) from pg_roles where rolname in ($IND_ALL) and rolcanlogin and not rolsuper")" 9 count
  if [ "$FAILS" != 0 ]; then echo "plan_blocked=yes failed_gates=$FAILS"; exit 3; fi
}
# Every RUNNING container's configured database login, names only (container, variable name, role): a variable that holds a postgres:// URL (the user part before the first colon) and PGUSER. The URL, the password and every other variable are read into memory and never printed.
# KEEP IDENTICAL to ctr_logins in n7-verify.sh (a test compares the two texts). Returns 1 when the container list or an inspect cannot be read (the caller treats that as a refusal, never as "none").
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
# number of (container, variable) pairs that name a legacy login, or -1 when the containers cannot be read
ctr_legacy_count() { local o; o="$(ctr_logins)" || { printf '%s' -1; return 0; }; printf '%s' "$o" | awk 'NF{n++} END{print n+0}'; }
# sessions of one service role in one database that are not psql sessions (a hand-opened psql session never counts)
svc_sessions() { num postgres "select count(*) from pg_stat_activity where usename='$1' and datname='$2' and application_name <> 'psql'"; }
# gates only for the retirement: no running container names a legacy login, every service runs on its own independent credentials (seen in at least one window sample, so an idle pool that closes its connections is not a false refusal),
# jobs session required only where a jobs consumer exists, and the legacy roles show zero sessions in every sample of the window
retire_gates() {
  local row db leg run job nj n i total nz mx l c sr sj
  c="$(ctr_legacy_count)"
  want no_container_names_legacy_login "$c" 0 containers_naming_a_legacy_login
  if [ "$c" != 0 ] && [ "$c" != -1 ]; then ctr_logins | sed 's/^/offender /'; fi
  total=$WIN_SAMPLES; [ "$total" -ge 1 ] || total=1
  for row in $SERVICE_ROWS; do IFS=: read -r db leg run job nj <<<"$row"; printf -v "SEENR_$db" '%s' 0; printf -v "SEENJ_$db" '%s' 0; done
  nz=0; mx=0
  for ((i = 1; i <= total; i++)); do
    for row in $SERVICE_ROWS; do
      IFS=: read -r db leg run job nj <<<"$row"
      n="$(svc_sessions "$run" "$db")"; if [ "$n" -ge 1 ]; then sr="SEENR_$db"; printf -v "$sr" '%s' $(( ${!sr} + 1 )); fi
      if [ "$nj" = 1 ]; then n="$(svc_sessions "$job" "$db")"; if [ "$n" -ge 1 ]; then sj="SEENJ_$db"; printf -v "$sj" '%s' $(( ${!sj} + 1 )); fi; fi
    done
    l="$(num postgres "select count(*) from pg_stat_activity where usename in ($LEG_ALL) and pid <> pg_backend_pid()")"
    if [ "$l" != 0 ]; then nz=$((nz + 1)); fi
    if [ "$l" -gt "$mx" ]; then mx=$l; fi
    if [ "$i" -lt "$total" ]; then sleep "$WIN_SECS"; fi
  done
  for row in $SERVICE_ROWS; do
    IFS=: read -r db leg run job nj <<<"$row"
    sr="SEENR_$db"; sj="SEENJ_$db"
    if [ "${!sr}" -ge 1 ]; then gate "service_runtime_connected_$db" PASS "(seen_in_samples=${!sr}/$total)"; else gate "service_runtime_connected_$db" FAIL "(seen_in_samples=0/$total expected at least 1; a hand-opened psql session does not count)"; fi
    if [ "$nj" = 1 ]; then
      if [ "${!sj}" -ge 1 ]; then gate "service_jobs_connected_$db" PASS "(seen_in_samples=${!sj}/$total)"; else gate "service_jobs_connected_$db" FAIL "(seen_in_samples=0/$total expected at least 1; a hand-opened psql session does not count)"; fi
    else
      echo "info service_jobs_$db: not required (no service connects as $job today, the jobs run inside the runtime process; a hand-opened session never satisfies a gate); sessions_now=$(svc_sessions "$job" "$db")"
    fi
  done
  if [ "$WIN_SAMPLES" -ge 1 ]; then
    if [ "$nz" = 0 ]; then gate legacy_zero_window PASS "(samples=$total interval_secs=$WIN_SECS nonzero_samples=0 max_sessions=$mx)"; else gate legacy_zero_window FAIL "(samples=$total interval_secs=$WIN_SECS nonzero_samples=$nz max_sessions=$mx expected 0 in every sample)"; fi
  else
    echo "info legacy_zero_window=SKIPPED (test hook KX_N7_WINDOW_SAMPLES=0; never valid for a real run)"
  fi
  for row in $SERVICE_ROWS; do
    IFS=: read -r db leg run job nj <<<"$row"
    want "legacy_owns_no_table_$db" "$(num "$db" "select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','S') and pg_get_userbyid(c.relowner)='$leg'")" 0 owned
  done
  want legacy_no_inflight_session "$(num postgres "select count(*) from pg_stat_activity where usename in ($LEG_ALL) and pid <> pg_backend_pid() and state is distinct from 'idle'")" 0 not_idle
  want legacy_no_recent_connection "$(num postgres "select count(*) from pg_stat_activity where usename in ($LEG_ALL) and pid <> pg_backend_pid() and backend_start > now() - ($RECENT_SECS * interval '1 second')")" 0 younger_than_window
  echo "legacy_idle_sessions_to_end=$(num postgres "select count(*) from pg_stat_activity where usename in ($LEG_ALL) and pid <> pg_backend_pid()")"
}
# gates only for the restore: it touches ONLY the three legacy roles and their stored secret. The independent roles and the databases are reported as information and NEVER block the rollback (an independent role may be exactly what broke).
restore_gates() {
  [ "$(num postgres 'select 1')" = 1 ] || { echo "could not check: the database server is not reachable"; exit 3; }
  want legacy_roles_exist "$(num postgres "select count(*) from pg_roles where rolname in ($LEG_ALL)")" 3 count
  want legacy_secret_stored "$(num postgres "select count(*) from pg_authid where rolname in ($LEG_ALL) and rolpassword is not null")" 3 count
  echo "info independent_roles_exist_and_login=$(num postgres "select count(*) from pg_roles where rolname in ($IND_ALL) and rolcanlogin and not rolsuper")_of_9 (informational only, never blocks a restore)"
  echo "info databases_exist=$(num postgres "select count(*) from pg_database where datname in ('platform','kiorly_provider','kiorly_marketplace')")_of_3 (informational only)"
  if [ "$FAILS" != 0 ]; then echo "plan_blocked=yes failed_gates=$FAILS"; exit 3; fi
}
# one transaction: BEGIN, the pinned file, then ROLLBACK (mode rollback) or COMMIT (mode commit). ON_ERROR_STOP: an error ends psql before the closing statement, which leaves nothing committed.
run_txn() { # file mode
  local f="$1" m="$2"
  { echo "BEGIN;"; cat "$f"; if [ "$m" = commit ]; then echo "COMMIT;"; else echo "ROLLBACK;"; fi; } | "$DK" exec -i "$C" psql -U postgres -d postgres -X -q -A -t -F '|' -v ON_ERROR_STOP=1 2>&1
}
