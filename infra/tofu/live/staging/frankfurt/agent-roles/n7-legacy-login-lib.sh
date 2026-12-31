# N7 shared prelude (prepended into both documents by n7-legacy-login.tf; no shebang because it is embedded). SEP-N7-H0: retire and restore of the three legacy per-database LOGIN roles. DRAFT, INERT: merging applies nothing.
# Names, counts, words and exit codes only: no secret, URL, row value, account id or host id is ever printed, and this prelude never reads the secret bag.
# Double-brace words in the scripts are SSM parameters; there is NO other double brace anywhere.
# Test hooks (environment, defaults are the real TEST host values): KX_LIB KX_DOCKER KX_PG_CONTAINER KX_LOCK KX_RUN KX_N7_RECENT_SECS.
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
# database and legacy login | runtime role | jobs role of each service pair (platform-api and platform-jobs, provider, marketplace)
SERVICE_ROWS="platform:platform:kiorly_platform_runtime:kiorly_platform_jobs kiorly_provider:kiorly_provider:kiorly_provider_runtime:kiorly_provider_jobs kiorly_marketplace:kiorly_marketplace:kiorly_marketplace_runtime:kiorly_marketplace_jobs"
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
# gates only for the retirement: every service runs on its own independent credentials and no legacy session is needed
retire_gates() {
  local row db leg run job n
  for row in $SERVICE_ROWS; do
    IFS=: read -r db leg run job <<<"$row"
    want "service_runtime_connected_$db" "$(num postgres "select (count(*) > 0)::int from pg_stat_activity where usename='$run' and datname='$db'")" 1 connected
    want "service_jobs_connected_$db" "$(num postgres "select (count(*) > 0)::int from pg_stat_activity where usename='$job' and datname='$db'")" 1 connected
    want "legacy_owns_no_table_$db" "$(num "$db" "select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','S') and pg_get_userbyid(c.relowner)='$leg'")" 0 owned
  done
  want legacy_no_inflight_session "$(num postgres "select count(*) from pg_stat_activity where usename in ($LEG_ALL) and pid <> pg_backend_pid() and state is distinct from 'idle'")" 0 not_idle
  want legacy_no_recent_connection "$(num postgres "select count(*) from pg_stat_activity where usename in ($LEG_ALL) and pid <> pg_backend_pid() and backend_start > now() - ($RECENT_SECS * interval '1 second')")" 0 younger_than_window
  echo "legacy_idle_sessions_to_end=$(num postgres "select count(*) from pg_stat_activity where usename in ($LEG_ALL) and pid <> pg_backend_pid()")"
}
# one transaction: BEGIN, the pinned file, then ROLLBACK (mode rollback) or COMMIT (mode commit). ON_ERROR_STOP: an error ends psql before the closing statement, which leaves nothing committed.
run_txn() { # file mode
  local f="$1" m="$2"
  { echo "BEGIN;"; cat "$f"; if [ "$m" = commit ]; then echo "COMMIT;"; else echo "ROLLBACK;"; fi; } | "$DK" exec -i "$C" psql -U postgres -d postgres -X -q -A -t -F '|' -v ON_ERROR_STOP=1 2>&1
}
