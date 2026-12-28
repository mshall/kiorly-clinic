C="{{checks}}"; M="{{mode}}"; SC="{{scale}}"; RUNID="{{run}}"
case "$M" in dry|apply) ;; *) echo "refused: unknown mode"; exit 2;; esac
case "$SC" in smoke|full) ;; *) echo "refused: unknown scale"; exit 2;; esac
printf '%s' "$RUNID" | grep -Eq '^[a-z0-9]{4,12}$' || { echo "refused: bad run id"; exit 2; }
printf '%s' "$C" | grep -Eq '^(v1|v2|v4|v8|v11|v12)(,(v1|v2|v4|v8|v11|v12)){0,5}$' || { echo "refused: bad check list"; exit 2; }
# W561 `p5-run` (P5 intensive validation, TEST only, synthetic data, MOCK partner, no money). Runs the embedded driver (scripts/separation/p5-ivg-driver.mjs, gzip+base64, sha256-checked here) in ONE one-shot container made from the
# image the TEST Provider runs. The driver starts its own copy of the Provider service (VERTICALS_MODE=mock, no background jobs, a throwaway identity key) and drives the real HTTP routes against the real Provider database with
# synthetic patients named p5ivg_<run>_*. Host actions are NOT free-form: the driver writes a request file and THIS script executes only the allow-listed verbs below, with watchdogs and exit traps that always undo them.
#   verbs: db-terminate|db-block|db-unblock provider|platform   (pg_terminate_backend / ALLOW_CONNECTIONS on those two databases only; a block lifts itself after 75 s)
#          mp-stop|mp-start                                      (docker stop -t 30 / docker start of the Marketplace container only; an unstarted Marketplace is started again at exit, and after 300 s)
# dry = preflight only (nothing written, the clone starts and answers one read route, no booking). apply = the run. Refusals: 2 input or not TEST, 3 Provider or Marketplace not ready, 4 host too busy, 75 a deploy holds the host lock.
DRV_SHA="@@DRV_SHA@@"; DRV_B64="@@DRV_B64@@"
set +e
MKT=kx-test-platform-api-1
P5W=/run/kx-p5ivg-$RUNID
now() { date +%s.%N; }
rdy_c() { "$DK" exec "$1" node -e "fetch('http://127.0.0.1:'+process.argv[1]+'/api/v1/health/ready',{signal:AbortSignal.timeout(3000)}).then(r=>{console.log(r.status);process.exit(0)}).catch(()=>{console.log('error');process.exit(0)})" "$2" 2>/dev/null | head -1; }
rdy() { rdy_c "$PROVIDER" 4020; }
mrdy() { rdy_c "$MKT" 4000; }
fresh() { "$DK" exec "$PROVIDER" node -e "fetch('http://127.0.0.1:4020/api/v1/health/service',{signal:AbortSignal.timeout(4000)}).then(r=>r.json()).then(j=>{const f=(j&&j.flagSnapshot)||{};console.log('cacheState='+(typeof f.cacheState==='string'&&/^[A-Z_]{1,20}\$/.test(f.cacheState)?f.cacheState:'unknown'));process.exit(0)}).catch(()=>{console.log('cacheState=error');process.exit(0)})" 2>/dev/null | head -1; }
dbname() { case "$1" in provider) echo kiorly_provider;; platform) echo platform;; *) echo "";; esac; }
psql_super() { "$DK" exec -i "$PGC" psql -U postgres -d postgres -X -A -t -v ON_ERROR_STOP=1 -c "$1" >/dev/null 2>&1; }
unblock_all() { for d in kiorly_provider platform; do psql_super "alter database $d allow_connections true"; done; }
# W602: the Marketplace copy of the table can be QUARANTINED (renamed by P5a). The run must never be the reader that makes the database log "relation does not exist" (W588 attributed three such lines
# to exactly these host-side counts). Ask the catalog first (`to_regclass` never raises); only a present relation is queried, otherwise (renamed, or the database not readable) the word NOT_QUERIED is printed in its place.
plat_q() { [ "$(pgq platform "select to_regclass('public.\"VerticalBooking\"') is not null" 2>/dev/null)" = t ] && pgq platform "$1" || echo NOT_QUERIED; }
mkt_start_if_down() { s="$("$DK" inspect -f "$GT.State.Status$GE" "$MKT" 2>/dev/null)"; [ "$s" = running ] || "$DK" start "$MKT" >/dev/null 2>&1; }
CNAME=kx-test-p5ivg-$RUNID
cleanup_run() {
  unblock_all; mkt_start_if_down
  "$DK" rm -f "$CNAME" >/dev/null 2>&1
  rm -rf "$P5W"
}
IMG="$(provider_image)"; NET="$(netname)"
echo "p5_run run=$RUNID checks=$C scale=$SC mode=$M provider_container=$(ctr_status) image_present=$([ -n "$IMG" ] && echo yes || echo no) network=$([ -n "$NET" ] && echo found || echo missing)"
fails=""; code=0
chk() { if [ "$2" = PASS ]; then echo "check $1: PASS $3"; else echo "check $1: REFUSED $3"; fails="$fails $1"; [ "$code" != 0 ] || code="$4"; fi; }
[ "$(ctr_status)" = running ] && chk provider_running PASS "" || chk provider_running REFUSED "(a stopped Provider is a freeze or rollback in progress)" 3
P0="$(rdy)"; [ "$P0" = 200 ] && chk provider_ready PASS "(200)" || chk provider_ready REFUSED "(${P0:-none})" 3
M0="$(mrdy)"; [ "$M0" = 200 ] && chk marketplace_ready PASS "(200)" || chk marketplace_ready REFUSED "(${M0:-none})" 3
FR0="$(fresh)"; [ "$FR0" = cacheState=FRESH ] && chk flag_snapshot_fresh PASS "" || chk flag_snapshot_fresh REFUSED "(${FR0:-none})" 3
if lock_free; then chk no_deploy_running PASS ""; else chk no_deploy_running REFUSED "(host lock held)" 75; fi
LOAD="$(cut -d' ' -f1 /proc/loadavg)"; awk -v l="$LOAD" 'BEGIN{exit !(l<10)}' && chk host_load PASS "(load1=$LOAD, limit 10)" || chk host_load REFUSED "(load1=$LOAD)" 4
FREE_GB="$(df -BG --output=avail / | tail -1 | tr -dc 0-9)"; [ "${FREE_GB:-0}" -ge 8 ] && chk root_disk PASS "(${FREE_GB} GiB free, need 8)" || chk root_disk REFUSED "(${FREE_GB:-0} GiB free)" 4
MEM_MB="$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo)"; MEM_TOT="$(awk '/MemTotal/{print int($2/1024)}' /proc/meminfo)"; SWAP_MB="$(awk '/SwapFree/{print int($2/1024)}' /proc/meminfo)"; MEM_NEED="${KX_P5_MIN_MEM_MB:-600}"
[ "${MEM_MB:-0}" -ge "$MEM_NEED" ] && chk host_memory PASS "(${MEM_MB} MB available of ${MEM_TOT} MB, swap free ${SWAP_MB} MB, need ${MEM_NEED}; the container is capped at 450 MB, no swap)" || chk host_memory REFUSED "(${MEM_MB:-0} MB available of ${MEM_TOT} MB, swap free ${SWAP_MB} MB, need ${MEM_NEED})" 4
[ -n "$IMG" ] && [ -n "$NET" ] && chk image_and_network PASS "" || chk image_and_network REFUSED "" 3
DB_NAME="$(eff_db "$PROVIDER")"; case "$DB_NAME" in *"database=kiorly_provider"*) chk provider_on_own_database PASS "($DB_NAME)";; *) chk provider_on_own_database REFUSED "(${DB_NAME:-none}: this run measures the split topology)" 3;; esac
if [ -n "$fails" ]; then echo "p5_run=REFUSED blockers=$fails"; exit "$code"; fi
on_exit() { cleanup_run; return 0; }   # called by the library cleanup on exit, before its run directory is removed; never changes the exit code
take_lock
umask 077; mkdir -p "$P5W/ctl"; chmod 755 "$P5W"; chmod 777 "$P5W/ctl"
printf '%s' "$DRV_B64" | base64 -d | gunzip > "$P5W/driver.mjs" 2>/dev/null; chmod 644 "$P5W/driver.mjs"
GOT="$(sha256sum "$P5W/driver.mjs" | cut -d' ' -f1)"
[ "$GOT" = "$DRV_SHA" ] || { echo "refused: embedded driver hash differs ($GOT)"; exit 6; }
echo "driver_sha256=$GOT bytes=$(wc -c < "$P5W/driver.mjs")"
# environment of the real Provider (names and values stay inside a 0600 file): the clone gets the same database role, flag credentials and Pay owner settings; the driver overrides identity, port, jobs and partner mode
ENVF="$P5W/env"; : > "$ENVF"; chmod 600 "$ENVF"
"$DK" inspect -f "$GT json .Config.Env $GE" "$PROVIDER" | jq -r '.[]' | grep -Ev '^(PATH|HOSTNAME|HOME|NODE_VERSION|YARN_VERSION|PORT|OIDC_ISSUER|JOBS_ENABLED|VERTICALS_MODE|P5_[A-Z0-9_]*)=' > "$ENVF"
if [ "$SC" = full ]; then V1C=64; V1O=20000; V2R=2000; V11N=100; RATE=60; MAXRUN=3300; else V1C=16; V1O=800; V2R=100; V11N=30; RATE=60; MAXRUN=900; fi
{ echo "P5_RUN=$RUNID"; echo "P5_CHECKS=$C"; echo "P5_V1_CLIENTS=$V1C"; echo "P5_V1_OPS=$V1O"; echo "P5_V2_RACES=$V2R"; echo "P5_V11_PER_TENANT=$V11N"; echo "P5_RATE=$RATE"; echo "P5_LOAD_MAX=14"
  echo "P5_APP_DIR=/app/apps/api"; echo "P5_CTL_DIR=/ctl"; echo "P5_REAL_PROVIDER_URL=http://kx-test-platform-provider-1:4020"; echo "P5_REAL_MARKETPLACE_URL=http://$MKT:4000"; [ "$M" = dry ] && echo "P5_DRY=1"; } >> "$ENVF"
MAXRUN="${KX_P5_MAXRUN_S:-$MAXRUN}"; BLOCK_MAX="${KX_P5_BLOCK_MAX_S:-75}"; MP_MAX="${KX_P5_MP_MAX_S:-300}"   # the three names are test hooks only
echo "scale=$SC v1_clients=$V1C v1_ops=$V1O v2_races=$V2R v11_per_tenant=$V11N rate_cap=$RATE/s max_run_s=$MAXRUN"
B0="$(pgq kiorly_provider "select count(*) from \"VerticalBooking\"")"; BP0="$(plat_q "select count(*) from \"VerticalBooking\"")"
OB0="$(pgq kiorly_provider "select status||'='||count(*) from \"OutboxEvent\" group by status order by 1" | tr '\n' ' ')"
echo "before: kiorly_provider VerticalBooking rows=$B0 platform VerticalBooking rows=$BP0 outbox: ${OB0:-none}"
T0="$(now)"
"$DK" run -d --name "$CNAME" --network "$NET" --memory 450m --memory-swap 450m --cpus 2 --pids-limit 512 --env-file "$ENVF" -v "$P5W:/work:ro" -v "$P5W/ctl:/ctl" --entrypoint node "$IMG" --max-old-space-size=80 /work/driver.mjs >/dev/null 2>&1 || { echo "refused: the driver container did not start"; exit 5; }
# host loop: executes only the allow-listed verbs, writes an ack file for each, bounded by MAXRUN
BLOCKTS=0; MPSTOP=0
while :; do
  st="$("$DK" inspect -f "$GT.State.Status$GE" "$CNAME" 2>/dev/null)"; [ "$st" = running ] || break
  el="$(awk -v a="$T0" -v b="$(now)" 'BEGIN{printf "%d", b-a}')"
  if [ "$el" -ge "$MAXRUN" ]; then echo "run exceeded max_run_s=$MAXRUN: the driver container is stopped"; "$DK" stop -t 20 "$CNAME" >/dev/null 2>&1; break; fi
  [ "$BLOCKTS" != 0 ] && [ "$(( $(date +%s) - BLOCKTS ))" -ge "$BLOCK_MAX" ] && { unblock_all; BLOCKTS=0; echo "watchdog: database block lifted after $BLOCK_MAX s"; }
  [ "$MPSTOP" != 0 ] && [ "$(( $(date +%s) - MPSTOP ))" -ge "$MP_MAX" ] && { mkt_start_if_down; MPSTOP=0; echo "watchdog: Marketplace started after $MP_MAX s"; }
  for f in "$P5W"/ctl/req.*; do
    [ -e "$f" ] || continue; case "$f" in *.tmp) continue;; esac; id="${f##*/req.}"; line="$(head -c 80 "$f" | head -1)"; rm -f "$f"
    verb="${line%% *}"; arg="${line#* }"; [ "$arg" = "$line" ] && arg=""; res="ERR refused"; t1="$(now)"
    case "$verb $arg" in
      "db-terminate provider"|"db-terminate platform") d="$(dbname "$arg")"; psql_super "select count(pg_terminate_backend(pid)) from pg_stat_activity where datname='$d' and pid<>pg_backend_pid()" && res="OK";;
      "db-block provider"|"db-block platform") d="$(dbname "$arg")"; psql_super "alter database $d allow_connections false" && psql_super "select count(pg_terminate_backend(pid)) from pg_stat_activity where datname='$d' and pid<>pg_backend_pid()" && { res="OK"; BLOCKTS="$(date +%s)"; };;
      "db-unblock provider"|"db-unblock platform") d="$(dbname "$arg")"; psql_super "alter database $d allow_connections true" && { res="OK"; BLOCKTS=0; };;
      "mp-stop "|"mp-stop") "$DK" stop -t 30 "$MKT" >/dev/null 2>&1 && { res="OK"; MPSTOP="$(date +%s)"; };;
      "mp-start "|"mp-start") "$DK" start "$MKT" >/dev/null 2>&1 && { res="OK"; MPSTOP=0; };;
    esac
    printf '%s' "$verb${arg:+ $arg}" | grep -Eq '^[a-z-]{1,12}( [a-z]{1,10})?$' || { verb="verb"; arg="not-printed"; }
    echo "host_verb $verb ${arg:-none}: $res $(awk -v a="$t1" -v b="$(now)" 'BEGIN{printf "%.1fs", b-a}')"
    printf '%s\n' "$res" > "$P5W/ctl/ack.$id.tmp"; chmod 644 "$P5W/ctl/ack.$id.tmp"; mv "$P5W/ctl/ack.$id.tmp" "$P5W/ctl/ack.$id"
  done
  sleep 0.3
done
T1="$(now)"
XC="$("$DK" inspect -f "$GT.State.ExitCode$GE" "$CNAME" 2>/dev/null)"
echo "---- driver output ----"
"$DK" logs "$CNAME" 2>&1 | sed -E 's/https?:\/\/[^ "]+/<url>/g' | grep -v '^EVIDENCE ' | cut -c1-1100 | head -150
echo "---- evidence lines ----"
"$DK" logs "$CNAME" 2>&1 | sed -E 's/https?:\/\/[^ "]+/<url>/g' | grep '^EVIDENCE ' | cut -c1-1400 | head -12
echo "---- end driver output ----"
unblock_all; mkt_start_if_down
# end state: both real services ready, flags fresh, rows and outbox after
P1="$(rdy)"; M1="$(mrdy)"; FR1="$(fresh)"
for i in $(seq 1 60); do [ "$P1" = 200 ] && [ "$M1" = 200 ] && [ "$FR1" = cacheState=FRESH ] && break; sleep 2; P1="$(rdy)"; M1="$(mrdy)"; FR1="$(fresh)"; done
B1="$(pgq kiorly_provider "select count(*) from \"VerticalBooking\"")"; BP1="$(plat_q "select count(*) from \"VerticalBooking\"")"
OB1="$(pgq kiorly_provider "select status||'='||count(*) from \"OutboxEvent\" group by status order by 1" | tr '\n' ' ')"
BS="$(pgq kiorly_provider "select status||'='||count(*) from \"VerticalBooking\" where sub like 'p5ivg_${RUNID}_%' group by status order by 1" | tr '\n' ' ')"
BPS="$(plat_q "select status||'='||count(*) from \"VerticalBooking\" where sub like 'p5ivg_${RUNID}_%' group by status order by 1" | tr '\n' ' ')"
echo "after: kiorly_provider VerticalBooking rows=$B1 (this run: ${BS:-none}) platform VerticalBooking rows=$BP1 (this run: ${BPS:-none})"
echo "outbox kiorly_provider before: ${OB0:-none} after: ${OB1:-none}"
echo "end_state provider_ready=$P1 marketplace_ready=$M1 flag_snapshot=${FR1#cacheState=} driver_exit=$XC total_s=$(awk -v a="$T0" -v b="$T1" 'BEGIN{printf "%.0f", b-a}') load1=$(cut -d' ' -f1 /proc/loadavg)"
bad=0; [ "$P1" = 200 ] || bad=1; [ "$M1" = 200 ] || bad=1; [ "$FR1" = cacheState=FRESH ] || bad=1
if [ "$bad" != 0 ]; then echo "p5_run=END_STATE_BAD"; exit 1; fi
case "$XC" in 0) echo "p5_run=DONE";; 1) echo "p5_run=DONE_WITH_FAILURES"; exit 1;; *) echo "p5_run=DRIVER_ERROR exit=$XC"; exit 1;; esac
