#!/bin/bash
# A5 (31 Dec 2026, pre-H0, TEST only): shared prelude of the three platform switch documents (write-env, remove-env, verify). Prepended to each script by platformsplit-switch.tf. INERT: merging applies nothing.
# What the switch is: `platform-api` and `platform-jobs` stop using the shared login `platform` (platform.env) and run on their own independent logins `kiorly_platform_runtime` and `kiorly_platform_jobs` of the same
# database `platform`, through two OPTIONAL per-service env files that the compose file reads after platform.env (the later file wins): platform-database.env (api) and platform-jobs-database.env (jobs).
# Nothing here revokes, alters or drops a login: the old login keeps working until the founder-authorized N7 step. No data moves (same database), so there is no snapshot, freeze or replay step.
# Public-safe: names, counts, words and UTC times only; no secret, URL, row value, account id or host id is ever printed.
# Double-brace words in these files are SSM document parameters; there is NO other double brace anywhere, so docker templates are built from two single-brace pieces (GT and GE) at run time.
# Test hooks (environment variables, defaults are the real TEST host values): KX_LIB KX_DOCKER KX_PG_CONTAINER KX_PLATFORM_DB KX_PLATFORM_OLD_LOGIN KX_PLATFORM_API_ENV_FILE KX_PLATFORM_JOBS_ENV_FILE KX_PLATFORM_ENV
# KX_PLATFORM_SWITCH_STATE KX_LOCK KX_RUN KX_PLATFORM_API_CTR KX_PLATFORM_JOBS_CTR.
set -euo pipefail
. "${KX_LIB:-/usr/local/lib/kx/kx-lib.sh}"
[ "$KX_ENV" = "test" ] || { echo "refused: not the TEST host"; exit 2; }
[ "$KX_DB_MODE" = "host" ] || { echo "refused: not a host-mode database"; exit 2; }
DK="${KX_DOCKER:-docker}"
PGC="${KX_PG_CONTAINER:-kx-test-postgres-1}"
# kernel database name (O-1): `platform`; the old name stays accepted, anything else is refused (never interpolated unchecked)
DB="${KX_PLATFORM_DB:-platform}"
case "$DB" in platform|kiorly_platform) ;; *) echo "refused: database name not in the allowlist"; exit 2;; esac
# old LOGIN role (A2): the real host login is `platform`; `kiorly_platform` still accepted; anything else refused before any docker call
OLD="${KX_PLATFORM_OLD_LOGIN:-platform}"
case "$OLD" in platform|kiorly_platform) ;; *) echo "refused: old login name not in the allowlist"; exit 2;; esac
ENVF_API="${KX_PLATFORM_API_ENV_FILE:-/opt/kx/env/platform-database.env}"
ENVF_JOBS="${KX_PLATFORM_JOBS_ENV_FILE:-/opt/kx/env/platform-jobs-database.env}"
PLATFORM_ENV="${KX_PLATFORM_ENV:-/opt/kx/env/platform.env}"
SW="${KX_PLATFORM_SWITCH_STATE:-/var/lib/kx-platform-switch}"
LOCKF="${KX_LOCK:-/var/lock/kx-deploy.lock}"
RUNDIR="${KX_RUN:-/run}"
CTR_API="${KX_PLATFORM_API_CTR:-kx-test-platform-api-1}"
CTR_JOBS="${KX_PLATFORM_JOBS_CTR:-kx-test-platform-jobs-1}"
GT='{''{'; GE='}''}'
# ONE run directory, created here in the parent shell. mkt only makes paths INSIDE it, so the single `rm -rf` of cleanup removes every temp file on success and on every failure exit.
# A document never sets its own EXIT trap; it defines on_exit instead.
WORK="$(mktemp -d "$RUNDIR/kx-a5sw.XXXXXX")"; chmod 700 "$WORK"
cleanup() { local rc=$?; if declare -F on_exit >/dev/null; then on_exit || { echo "cleanup_failed=yes"; [ "$rc" != 0 ] || rc=9; }; fi; rm -rf "$WORK"; exit $rc; }
trap cleanup EXIT
mkt() { local f; f="$(mktemp "$WORK/f.XXXXXX")"; chmod 600 "$f"; printf '%s' "$f"; }

# --- the two services: the independent role, the bag key of its password, its container and its optional env file ---
svc_role() { case "$1" in api) echo kiorly_platform_runtime;; jobs) echo kiorly_platform_jobs;; *) return 1;; esac; }
svc_key() { printf '%s_password' "$(svc_role "$1")"; }
svc_ctr() { case "$1" in api) echo "$CTR_API";; jobs) echo "$CTR_JOBS";; *) return 1;; esac; }
svc_file() { case "$1" in api) echo "$ENVF_API";; jobs) echo "$ENVF_JOBS";; *) return 1;; esac; }
# role and database of a DATABASE_URL value (names only, never the URL)
url_role() { local rest="${1#*://}"; printf '%s' "${rest%%:*}"; }
url_db() { local rest="${1#*://}" d; d="${rest##*/}"; printf '%s' "${d%%\?*}"; }
file_url() { [ -r "$1" ] && sed -n 's/^DATABASE_URL=//p' "$1" | tail -1 || true; }

# --- host facts ---
lock_free() { ( exec 8>"$LOCKF"; flock -n 8 ) 2>/dev/null; }
take_lock() { exec 9>"$LOCKF"; flock -n 9 || { echo "refused: a deploy is running (host lock held)"; exit 75; }; }
# FAIL CLOSED container state: a known docker state, `absent` ONLY when inspect itself says "No such object/container", otherwise `unreadable`.
ctr_state() { local s rc=0; s="$("$DK" inspect -f "$GT.State.Status$GE" "$1" 2>&1)" || rc=$?
  if [ "$rc" = 0 ]; then case "$s" in running|restarting|paused|exited|created|dead|removing) echo "$s";; *) echo unreadable;; esac
  else s="$(printf '%s' "$s" | tr 'A-Z' 'a-z')"
    case "$s" in *"no such object"*|*"no such container"*) echo absent;; *) echo unreadable;; esac; fi; }
# value of one variable of the environment a container was really created with (Config.Env); empty when the variable is not set. The caller reads ctr_state first.
ctr_env() { "$DK" inspect -f "${GT}json .Config.Env${GE}" "$1" 2>/dev/null | jq -r --arg k "$2" '.[]? | select(startswith($k + "=")) | .[($k | length) + 1:]' 2>/dev/null | tail -1 || true; }
# true when the file exists with mode exactly 0600 (find -perm is exact and works on GNU and BSD)
mode600() { [ -n "$(find "$1" -maxdepth 0 -perm 600 2>/dev/null)" ]; }
