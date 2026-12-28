#!/bin/bash
# AH-C2 Phase B window B3 (Marketplace), 28 Dec 2026: shared prelude of the switch documents (snapshot, freeze, write-env, remove-env, verify). Prepended to each script by marketplacesplit-switch.tf.
# DRAFT, INERT: merging applies nothing; every run is a coordinator window action, TEST only. Mirrors providersplit-switch2-lib.sh (names, counts, words and UTC times only; no secret, URL, row value, account id or host id is ever printed).
# Double-brace words in these files are SSM document parameters; there is NO other double brace anywhere, so docker templates are built from two single-brace pieces (GT and GE) at run time.
# Test hooks (environment variables, defaults are the real TEST host values): KX_LIB KX_DOCKER KX_PG_CONTAINER KX_MARKETPLACE_ENV_FILE KX_MARKETPLACE_SWITCH_STATE KX_LOCK KX_RUN KX_MP_PORT.
set -euo pipefail
. "${KX_LIB:-/usr/local/lib/kx/kx-lib.sh}"
[ "$KX_ENV" = "test" ] || { echo "refused: not the TEST host"; exit 2; }
[ "$KX_DB_MODE" = "host" ] || { echo "refused: not a host-mode database"; exit 2; }
DK="${KX_DOCKER:-docker}"
PGC="${KX_PG_CONTAINER:-kx-test-postgres-1}"
ENVF="${KX_MARKETPLACE_ENV_FILE:-/opt/kx/env/marketplace-database.env}"
SW="${KX_MARKETPLACE_SWITCH_STATE:-/var/lib/kx-marketplace-switch}"
LOCKF="${KX_LOCK:-/var/lock/kx-deploy.lock}"
RUNDIR="${KX_RUN:-/run}"
MPPORT="${KX_MP_PORT:-4010}"
MP=kx-test-platform-marketplace-1     # the dormant business container (compose profile marketplace-split, DR-2 P-A)
OWNER=kx-test-platform-api-1          # stays the Pay owner on the kernel database (DR-2 P-A)
DB=kiorly_marketplace
SRC=platform                          # the shared database the Marketplace-owned tables are copied from (never changed here)
GT='{''{'; GE='}''}'
# ONE run directory, created here in the parent shell (never inside a command substitution, whose subshell would lose the bookkeeping). mkt and mkd only make paths INSIDE it,
# so the single `rm -rf` of cleanup removes every temp file on success and on every failure exit. A document never sets its own EXIT trap; it defines on_exit instead.
WORK="$(mktemp -d "$RUNDIR/kx-b3.XXXXXX")"; chmod 700 "$WORK"
cleanup() { local rc=$?; if declare -F on_exit >/dev/null; then on_exit || { echo "cleanup_failed=yes"; [ "$rc" != 0 ] || rc=9; }; fi; rm -rf "$WORK"; exit $rc; }
trap cleanup EXIT
mkt() { local f; f="$(mktemp "$WORK/f.XXXXXX")"; chmod 600 "$f"; printf '%s' "$f"; }
mkd() { local f; f="$(mktemp -d "$WORK/d.XXXXXX")"; chmod 700 "$f"; printf '%s' "$f"; }

insp() { "$DK" inspect -f "$GT$1$GE" "$2" 2>/dev/null || true; }
# FAIL CLOSED container state: a known docker state, `absent` ONLY when inspect itself says "No such object/container", otherwise `unreadable` (inspect failed, daemon down, empty or unknown output). Never maps a failure to a state that looks stopped.
ctr_status() { local s rc=0; s="$("$DK" inspect -f "$GT.State.Status$GE" "$MP" 2>&1)" || rc=$?
  if [ "$rc" = 0 ]; then case "$s" in running|restarting|paused|exited|created|dead|removing) echo "$s";; *) echo unreadable;; esac
  else s="$(printf '%s' "$s" | tr 'A-Z' 'a-z')"   # newer docker prints "error: no such object", older "Error: No such object"; only this match means absent
    case "$s" in *"no such object"*|*"no such container"*) echo absent;; *) echo unreadable;; esac; fi; }
ctr_up() { case "$(ctr_status)" in running|restarting|paused) return 0;; *) return 1;; esac; }
lock_free() { ( exec 8>"$LOCKF"; flock -n 8 ) 2>/dev/null; }
take_lock() { exec 9>"$LOCKF"; flock -n 9 || { echo "refused: a deploy is running (host lock held)"; exit 75; }; }
# Q-228 (G6): pg_dump 16.x plain output starts and ends with a random `\restrict <token>` / `\unrestrict <token>` line, so two dumps of the same data differ; drop exactly those two lines before hashing a plain dump.
strip_restrict() { sed -E '/^\\(un)?restrict( |$)/d'; }
pgq() { "$DK" exec -i "$PGC" psql -U postgres -d "$1" -X -A -t -v ON_ERROR_STOP=1 -c "$2"; }
dbnow() { pgq "$SRC" "select to_char(clock_timestamp() at time zone 'utc','YYYY-MM-DD HH24:MI:SS.MS')"; }
re_ts='^20[0-9]{2}-[01][0-9]-[0-3][0-9] [0-2][0-9]:[0-5][0-9]:[0-5][0-9]\.[0-9]{3}$'
# epoch seconds of a timestamp; a text date cannot parse is a FAILURE (non-zero), never 0. Callers decide what an unreadable time means (always: refuse).
epoch() { local e; e="$(date -u -d "$1" +%s 2>/dev/null)" || return 1; [[ "$e" =~ ^-?[0-9]+$ ]] || return 1; printf '%s' "$e"; }
st_get() { [ -r "$SW/$1" ] && sed -n "s/^$2=//p" "$SW/$1" | tail -1 || true; }
st_put() { # file key=value ... (atomic, 0600)
  local f="$1"; shift; mkdir -p "$SW"; chmod 700 "$SW"
  ( umask 077; : > "$SW/$f.new"; for kv in "$@"; do printf '%s\n' "$kv" >> "$SW/$f.new"; done; mv "$SW/$f.new" "$SW/$f" )
}
# database name and role of the DATABASE_URL a container really runs with (names only, never the URL)
eff_db() { local u; u="$("$DK" exec "$1" printenv DATABASE_URL 2>/dev/null || true)"; [ -n "$u" ] || return 0
  local rest="${u#*://}" role="" db=""; role="${rest%%:*}"; db="${rest##*/}"; db="${db%%\?*}"; printf 'role=%s database=%s' "$role" "$db"; }
# tables of the target database that carry an updatedAt column (names from the catalog, one per line): the Marketplace-owned set that was copied in B2
mp_tables() { pgq "$DB" "select table_name from information_schema.columns where table_schema='public' and column_name='updatedAt' order by 1"; }
# newest updatedAt among those tables in the SHARED source database (a table absent there is skipped and counted).
# FAIL CLOSED: any query error, an empty table list, an unparseable value or zero successful reads returns non-zero (never a quiet "none"); an empty table is the explicit sentinel EMPTY, not an error.
# Call it as `x="$(src_watermark)" || ...`: inside an if/|| context errexit is off, so every step here returns explicitly.
src_watermark() { local t has v tbls wm="" skipped=0 reads=0
  tbls="$(mp_tables)" || return 1
  [ -n "$tbls" ] || return 1
  for t in $tbls; do
    has="$(pgq "$SRC" "select count(*) from information_schema.columns where table_schema='public' and table_name='$t' and column_name='updatedAt'")" || return 1
    case "$has" in 0) skipped=$((skipped+1)); continue;; 1) ;; *) return 1;; esac
    v="$(pgq "$SRC" "select coalesce(to_char(max(\"updatedAt\"), 'YYYY-MM-DD HH24:MI:SS.MS'), 'EMPTY') from public.\"$t\"")" || return 1
    if [ "$v" = EMPTY ]; then reads=$((reads+1)); continue; fi
    [[ "$v" =~ $re_ts ]] || return 1
    reads=$((reads+1))
    if [ -z "$wm" ] || [[ "$v" > "$wm" ]]; then wm="$v"; fi
  done
  [ "$reads" -ge 1 ] || return 1
  printf '%s skipped=%s' "${wm:-none}" "$skipped"
}
