#!/bin/bash
# W554 (AH-C2, TEST only): shared prelude of the five switch documents (freeze, write-env, remove-env, verify, preflight). Prepended to each script by providersplit-switch2.tf.
# Public-safe: names, counts, words and UTC times only; no secret, URL, row value, account id or host id is ever printed.
# Double-brace words in these files are SSM document parameters, filled by SSM before the script runs; there is NO other double brace anywhere (SSM would treat it as a parameter), so docker templates are built
# from two single-brace pieces (GT and GE) at run time.
# Test hooks (environment variables, defaults are the real TEST host values): KX_LIB KX_DOCKER KX_PG_CONTAINER KX_PROVIDER_ENV_FILE KX_PLATFORM_ENV KX_SWITCH_STATE KX_LOCK KX_RUN.
set -eu
. "${KX_LIB:-/usr/local/lib/kx/kx-lib.sh}"
[ "$KX_ENV" = "test" ] || { echo "refused: not the TEST host"; exit 2; }
[ "$KX_DB_MODE" = "host" ] || { echo "refused: not a host-mode database"; exit 2; }
DK="${KX_DOCKER:-docker}"
PGC="${KX_PG_CONTAINER:-kx-test-postgres-1}"
ENVF="${KX_PROVIDER_ENV_FILE:-/opt/kx/env/provider-database.env}"
PLATFORM_ENV="${KX_PLATFORM_ENV:-/opt/kx/env/platform.env}"
SW="${KX_SWITCH_STATE:-/var/lib/kx-provider-switch}"
LOCKF="${KX_LOCK:-/var/lock/kx-deploy.lock}"
RUNDIR="${KX_RUN:-/run}"
PROVIDER=kx-test-platform-provider-1
GT='{''{'; GE='}''}'
# ONE run directory, created here in the parent shell (never inside a command substitution, whose subshell would lose the bookkeeping). mkt and mkd only make paths INSIDE it,
# so the single `rm -rf` of cleanup removes every temp file on success and on every failure exit. A document never sets its own EXIT trap; it defines on_exit instead.
WORK="$(mktemp -d "$RUNDIR/kx-w554.XXXXXX")"; chmod 700 "$WORK"
cleanup() { local rc=$?; if declare -F on_exit >/dev/null; then on_exit || { echo "cleanup_failed=yes"; [ "$rc" != 0 ] || rc=9; }; fi; rm -rf "$WORK"; return $rc; }
trap cleanup EXIT
mkt() { local f; f="$(mktemp "$WORK/f.XXXXXX")"; chmod 600 "$f"; printf '%s' "$f"; }
mkd() { local f; f="$(mktemp -d "$WORK/d.XXXXXX")"; chmod 700 "$f"; printf '%s' "$f"; }

# --- table output: one line per check, INFO never counts as a failure ---
NT=0; NF=0; BLOCK=""
row() { # name verdict detail
  case "$2" in INFO) ;; PASS) NT=$((NT+1));; *) NT=$((NT+1)); NF=$((NF+1)); BLOCK="$BLOCK $1";; esac
  printf '%-36s %-5s %s\n' "$1" "$2" "$3"
}

# --- host facts ---
insp() { "$DK" inspect -f "$GT$1$GE" "$2" 2>/dev/null || true; }          # field of one container, empty when it does not exist
ctr_status() { local s; s="$(insp .State.Status "$PROVIDER")"; case "$s" in running|restarting|paused|exited|created|dead|removing) echo "$s";; *) echo missing;; esac; }
ctr_up() { case "$(ctr_status)" in running|restarting|paused) return 0;; *) return 1;; esac; }
lock_free() { ( exec 8>"$LOCKF"; flock -n 8 ) 2>/dev/null; }
take_lock() { exec 9>"$LOCKF"; flock -n 9 || { echo "refused: a deploy is running (host lock held)"; exit 75; }; }
pgq() { "$DK" exec -i "$PGC" psql -U postgres -d "$1" -X -A -t -v ON_ERROR_STOP=1 -c "$2"; }
dbnow() { pgq platform "select to_char(clock_timestamp() at time zone 'utc','YYYY-MM-DD HH24:MI:SS.MS')"; }
re_ts='^20[0-9]{2}-[01][0-9]-[0-3][0-9] [0-2][0-9]:[0-5][0-9]:[0-5][0-9]\.[0-9]{3}$'
epoch() { date -u -d "$1" +%s 2>/dev/null || echo 0; }
st_get() { [ -r "$SW/$1" ] && sed -n "s/^$2=//p" "$SW/$1" | tail -1 || true; }
st_put() { # file key=value ... (atomic, 0600)
  local f="$1"; shift; mkdir -p "$SW"; chmod 700 "$SW"
  ( umask 077; : > "$SW/$f.new"; for kv in "$@"; do printf '%s\n' "$kv" >> "$SW/$f.new"; done; mv "$SW/$f.new" "$SW/$f" )
}
netname() { "$DK" network ls | awk 'NR>1 && $2=="kx-test_default"{print $2}'; }
# database name and role of the DATABASE_URL a container really runs with (names only, never the URL); empty when the container is not running
eff_db() { local u; u="$("$DK" exec "$1" printenv DATABASE_URL 2>/dev/null || true)"; [ -n "$u" ] || return 0
  local rest="${u#*://}" role="" db=""; role="${rest%%:*}"; db="${rest##*/}"; db="${db%%\?*}"; printf 'role=%s database=%s' "$role" "$db"; }

# --- the Pay owner pair secret: only checked and passed to a one-shot container through a 0600 file, never printed ---
pair_secret_ok() { [ -r "$PLATFORM_ENV" ] && [ "$(sed -n 's/^SEPARATION_PORT_SECRET=//p' "$PLATFORM_ENV" | tail -1 | wc -c | tr -d ' ')" -ge 33 ]; }

# --- one-shot probes run from the image of the Provider container (it exists while the container is stopped), 256 MB, TEST network, never touch the Provider process ---
provider_image() { insp .Image "$PROVIDER"; }
flag_probe() { # prints the consumer state words; returns 0 only when cacheState=FRESH
  local img net S secret="" pkey="" cp="" b bag out
  img="$(provider_image)"; [ -n "$img" ] || { echo "probe_error=no-provider-container"; return 3; }
  net="$(netname)"; [ -n "$net" ] || { echo "probe_error=no-compose-network"; return 3; }
  for b in kiorly_provider platform; do
    bag="$(kx_secret_get "$b" 2>/dev/null || true)"; [ -n "$bag" ] || continue
    [ -n "$secret" ] || secret="$(jq -r '.KIORLY_FLAGS_SECRET // empty' <<<"$bag" 2>/dev/null)"
    [ -n "$pkey" ] || pkey="$(jq -r '.KIORLY_FLAGS_PRODUCT_KEY // empty' <<<"$bag" 2>/dev/null)"
    [ -n "$cp" ] || cp="$(jq -r '.KIORLY_CONTROL_PLANE_URL // empty' <<<"$bag" 2>/dev/null)"
  done
  [ -n "$secret" ] && [ -n "$pkey" ] || { echo "probe_error=no-flag-credentials"; return 5; }
  cp="${cp:-http://platform-api:4000}"
  S="$(mkt)"; printf 'KIORLY_CONTROL_PLANE_URL=%s\nKIORLY_FLAGS_SECRET=%s\nKIORLY_FLAGS_PRODUCT=kiorly\nKIORLY_FLAGS_PRODUCT_KEY=%s\nKIORLY_FLAGS_SNAPSHOT_MODE=and\n' "$cp" "$secret" "$pkey" > "$S"
  out="$("$DK" run --rm -i --network "$net" --memory 256m --env-file "$S" --entrypoint node "$img" --input-type=commonjs - 2>&1 <<'JS' | sed -E 's/https?:\/\/[^ ]+/<url>/g' | cut -c1-300 | head -6 || true
(async () => {
  try {
    const { MemoryFlagSnapshotStore } = require('@kiorly/platform/flag-snapshot/flag-snapshot-public');
    const { createProviderFlagSnapshotConsumer } = require('/app/apps/api/dist/provider-flag-snapshot/provider-flag-snapshot.factory.js');
    const c = createProviderFlagSnapshotConsumer(new MemoryFlagSnapshotStore(), process.env);
    const t0 = Date.now(); await c.refresh('manual');
    const m = c.meta();
    const show = Object.entries(m).filter(([k, v]) => typeof v === 'number' || typeof v === 'boolean' || (typeof v === 'string' && /^[A-Za-z0-9_.-]{1,40}$/.test(v)));
    console.log('consumer_meta ' + show.map(([k, v]) => k + '=' + v).join(' '));
    console.log('refresh_ms=' + (Date.now() - t0) + ' cacheState=' + m.cacheState);
    if (typeof c.stop === 'function') c.stop();
    process.exit(0);
  } catch (e) { console.log('probe_error=' + String((e && (e.code || e.name)) || 'error').slice(0, 60) + ' ' + String((e && e.message) || '').replace(/https?:\/\/\S+/g, '<url>').slice(0, 120)); process.exit(1); }
})();
JS
)"
  printf '%s\n' "$out"
  printf '%s' "$out" | grep -q 'cacheState=FRESH'
}

# Pay owner port: the eight operations, signed with the Provider's own library, pair secret and caller name, from the Provider image. Every mutating call carries an EMPTY command (the owner validates
# the command before it does anything, so it is refused with a 4xx and writes nothing; a header key that differs from the command key is a second refusal) and getIntent reads a synthetic unknown id.
# requestPayout (the owner-wide sweep) is therefore never executed. Verdict per operation: any definitive answer (200 or a 4xx other than 401, 403 and PORT_NOT_SERVED); a 501 (not wired) or 5xx fails.
pay_port_check() { # prints `served=` and one line per operation; returns 0 only when all eight pass
  local img net S sec out rc
  img="$(provider_image)"; [ -n "$img" ] || { echo "served=unknown reason=no-provider-container"; return 3; }
  net="$(netname)"; [ -n "$net" ] || { echo "served=unknown reason=no-compose-network"; return 3; }
  pair_secret_ok || { echo "served=unknown reason=pair-secret-missing-or-short"; return 5; }
  sec="$(sed -n 's/^SEPARATION_PORT_SECRET=//p' "$PLATFORM_ENV" | tail -1)"
  S="$(mkt)"; printf 'SEPARATION_PORT_SECRET=%s\nSEPARATION_PEER_SHARED_URL=%s\nSEPARATION_PORT_CALLER=provider\n' "$sec" "${KX_PAY_PEER_URL:-http://platform-api:4000}" > "$S"
  set +e
  out="$("$DK" run --rm -i --network "$net" --memory 256m --env-file "$S" --entrypoint node "$img" - 2>&1 <<'JS' | sed -E 's/https?:\/\/[^ ]+/<url>/g' | cut -c1-200 | head -20
const path = require('path'); const { createRequire } = require('module');
const req = createRequire(process.cwd() + '/');
let S, D, DEF;
try {
  const root = path.dirname(req.resolve('@kiorly/platform/package.json'));
  S = require(root + '/dist/service-ports/service-ports-public.js'); D = require(root + '/dist/common/ports/port-definitions.js'); DEF = D.PORT_DEFS['pay-owner'];
} catch (e) { console.log('served=unknown reason=client-library-missing-in-provider-image code=' + String(e && e.code).slice(0, 40)); process.exit(3); }
if (!DEF) { console.log('served=unknown reason=pay-owner-definition-missing'); process.exit(3); }
const T = new S.HttpPortTransport({ env: process.env });
const ops = Object.keys(DEF.ops);
const wait = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej({ status: 0, code: 'CLIENT_TIMEOUT' }), ms))]);
(async () => {
  let pass = 0, notServed = 0;
  for (const op of ops) {
    const mut = !!DEF.ops[op].mutating;
    const input = op === 'getIntent' ? { product: 'provider', tenantRef: 'w554-preflight', paymentId: 'w554-none' } : {};
    let status = 200, code = 'OK';
    try { await wait(T.call(DEF, op, input, mut ? 'w554-pf-' + op : undefined), 25000); } catch (e) { status = (e && e.status) | 0; code = String((e && e.code) || 'ERR').replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 40); }
    if (code === 'PORT_NOT_SERVED') notServed++;
    const ok = status === 200 || (status >= 400 && status < 500 && status !== 401 && status !== 403 && code !== 'PORT_NOT_SERVED');
    if (ok) pass++;
    console.log('op=' + op + ' status=' + status + ' code=' + code + ' ' + (ok ? 'PASS' : 'FAIL'));
  }
  console.log('served=' + (notServed === 0 ? 'yes' : 'no') + ' ops=' + ops.length + ' answering=' + pass);
  process.exit(pass === 8 && ops.length === 8 ? 0 : 1);
})();
JS
)"; rc=$?
  set -e
  printf '%s\n' "$out"
  printf '%s' "$out" | grep -q '^served=yes ops=8 answering=8$'
}
