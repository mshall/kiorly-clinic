K="{{kind}}"; M="{{mode}}"
case "$K" in graceful|kill) ;; *) echo "refused: unknown kind"; exit 2;; esac
case "$M" in dry|apply) ;; *) echo "refused: unknown mode"; exit 2;; esac
# W559 `restart`: ONE stop-and-start cycle of ONLY the Provider container (kx-test-platform-provider-1), measured. It never recreates the container (no compose, no release), never touches an env file, a marker or a database, and never starts a
# container that is stopped (a stopped Provider means a freeze or a rollback is in progress: refused). The same container with the same environment comes back, so the switch state (env file, effective database and role, markers) must be
# byte-identical before and after; the document proves it with hashes and prints PASS/FAIL rows.
#   kind=graceful  `docker stop -t 30` (SIGTERM, then SIGKILL after 30 s): records the stop seconds and the exit code (0 or 143 = the process handled SIGTERM, 137 = killed after the grace).
#   kind=kill      `docker kill` (SIGKILL at once): the crash case. If the container restart policy brings it back by itself, that is recorded (auto_restarted=yes) and no `docker start` is issued.
# Measures: stop_s (the stop command), down_s (stop begin to the first ready 200), ready_s (container start to ready 200), the flag snapshot state after, restart count before and after. dry = the checks, the plan, nothing stopped.
# Refusals: 2 bad input or not TEST, 3 the Provider is not running (never started by this document), 4 the Provider is not ready before the cycle (a broken start is not measured), 75 a deploy holds the host lock.
READY_MAX_S="${KX_READY_MAX_S:-240}"; FRESH_MAX_S="${KX_FRESH_MAX_S:-90}"   # the two env names are test hooks only
set +e
now() { date +%s.%N; }
sub() { awk -v a="$1" -v b="$2" 'BEGIN{printf "%.1f", b-a}'; }
rdy() { "$DK" exec "$PROVIDER" node -e "fetch('http://127.0.0.1:4020/api/v1/health/ready',{signal:AbortSignal.timeout(3000)}).then(r=>{console.log(r.status);process.exit(0)}).catch(()=>{console.log('error');process.exit(0)})" 2>/dev/null | head -1; }
mrdy() { "$DK" exec kx-test-platform-api-1 node -e "fetch('http://127.0.0.1:4000/api/v1/health/ready',{signal:AbortSignal.timeout(3000)}).then(r=>{console.log(r.status);process.exit(0)}).catch(()=>{console.log('error');process.exit(0)})" 2>/dev/null | head -1; }
fresh() { "$DK" exec "$PROVIDER" node -e "fetch('http://127.0.0.1:4020/api/v1/health/service',{signal:AbortSignal.timeout(4000)}).then(r=>r.json()).then(j=>{const f=(j&&j.flagSnapshot)||{};console.log('cacheState='+(typeof f.cacheState==='string'&&/^[A-Za-z_]{1,20}\$/.test(f.cacheState)?f.cacheState:'unknown'))}).catch(()=>console.log('cacheState=error'))" 2>/dev/null | head -1; }
statehash() { # hash only: effective container environment, the env file, every switch marker (names and content), never printed
  { "$DK" inspect -f "$GT json .Config.Env $GE" "$PROVIDER" 2>/dev/null | sha256sum | cut -c1-16; [ -e "$ENVF" ] && sha256sum "$ENVF" | cut -c1-16 || echo none; ( cd "$SW" 2>/dev/null && sha256sum * 2>/dev/null | sha256sum | cut -c1-16 ) || echo none; } | tr '\n' ' '
}
st="$(ctr_status)"
echo "kind=$K mode=$M provider_container=$st env_file=$([ -e "$ENVF" ] && echo present || echo absent) restart_policy=$(insp .HostConfig.RestartPolicy.Name "$PROVIDER")"
fails=""; code=0
chk() { if [ "$2" = PASS ]; then echo "check $1: PASS $3"; else echo "check $1: REFUSED $3"; fails="$fails $1"; [ "$code" != 0 ] || code="$4"; fi; }
if [ "$st" = running ]; then chk provider_running PASS ""; else chk provider_running REFUSED "(status=$st: a stopped Provider is a freeze or a rollback in progress, this document never starts it)" 3; fi
if lock_free; then chk no_deploy_running PASS ""; else chk no_deploy_running REFUSED "(host lock held)" 75; fi
r0=""; [ "$st" = running ] && r0="$(rdy)"
if [ "$r0" = 200 ]; then chk ready_before PASS "(200)"; else chk ready_before REFUSED "(ready=${r0:-none}: not measured from a broken start)" 4; fi
if [ "$M" = dry ]; then
  echo "would_do=$([ "$K" = graceful ] && echo 'docker stop -t 30' || echo 'docker kill') then docker start (only when it is not already running again), measure down_s ready_s, compare state hashes"
  if [ -n "$fails" ]; then echo "provider_restart=DRY_NOT_READY blockers=$fails"; else echo "provider_restart=DRY_READY"; fi
  exit 0
fi
[ -z "$fails" ] || { echo "provider_restart=REFUSED blockers=$fails"; exit "$code"; }
take_lock
H0="$(statehash)"; E0="$(eff_db "$PROVIDER")"; P0="$("$DK" exec "$PROVIDER" printenv PAY_OWNER_PORT_REMOTE 2>/dev/null)"; RC0="$(insp .RestartCount "$PROVIDER")"; S0="$(insp .State.StartedAt "$PROVIDER")"
MS0="$(insp .State.StartedAt kx-test-platform-api-1)"; M0="$(mrdy)"
t0="$(now)"
if [ "$K" = graceful ]; then "$DK" stop -t 30 "$PROVIDER" >/dev/null 2>&1; else "$DK" kill "$PROVIDER" >/dev/null 2>&1; fi
t1="$(now)"
auto=no; started=0; code_exit="n/a-auto-restarted"
for i in $(seq 1 50); do
  s="$(ctr_status)"
  case "$s" in running) auto=yes; break;; exited|dead|created) code_exit="$(insp .State.ExitCode "$PROVIDER")"; break;; *) sleep 0.2;; esac
done
if [ "$auto" = no ]; then "$DK" start "$PROVIDER" >/dev/null 2>&1; started=1; fi
t2="$(now)"
rd=""; for i in $(seq 1 "$READY_MAX_S"); do rd="$(rdy)"; [ "$rd" = 200 ] && break; sleep 1; done
t3="$(now)"
fr=""; for i in $(seq 1 "$FRESH_MAX_S"); do fr="$(fresh)"; [ "$fr" = cacheState=FRESH ] && break; sleep 1; done
t4="$(now)"
H1="$(statehash)"; E1="$(eff_db "$PROVIDER")"; P1="$("$DK" exec "$PROVIDER" printenv PAY_OWNER_PORT_REMOTE 2>/dev/null)"; RC1="$(insp .RestartCount "$PROVIDER")"; S1="$(insp .State.StartedAt "$PROVIDER")"
MS1="$(insp .State.StartedAt kx-test-platform-api-1)"; M1="$(mrdy)"
echo "RESULT kind=$K stop_s=$(sub "$t0" "$t1") start_s=$(sub "$t1" "$t2") ready_s=$(sub "$t2" "$t3") down_s=$(sub "$t0" "$t3") fresh_s=$(sub "$t3" "$t4") auto_restarted=$auto docker_start_issued=$started"
echo "exit_code_after_stop_or_restart=$code_exit (graceful: 0 or 143 = SIGTERM handled, 137 = killed after the grace; kill: 137)"
echo "restart_count_before=$RC0 after=$RC1 started_before=$S0 started_after=$S1"
rows=0; bad=0
vr() { rows=$((rows+1)); if [ "$2" = PASS ]; then echo "row $1: PASS $3"; else echo "row $1: FAIL $3"; bad=$((bad+1)); fi; }
[ "$rd" = 200 ] && vr provider_ready_200 PASS "(ready_s=$(sub "$t2" "$t3"))" || vr provider_ready_200 FAIL "(ready=${rd:-none} after ${READY_MAX_S}s)"
[ "$fr" = cacheState=FRESH ] && vr flag_snapshot_fresh PASS "" || vr flag_snapshot_fresh FAIL "(${fr:-none})"
[ "$H0" = "$H1" ] && vr switch_state_unchanged PASS "(container environment, env file and markers: hashes equal)" || vr switch_state_unchanged FAIL "(a hash changed)"
[ "$E0" = "$E1" ] && [ -n "$E1" ] && vr effective_database_unchanged PASS "($E1)" || vr effective_database_unchanged FAIL "(before: ${E0:-none} after: ${E1:-none})"
[ "$P0" = "$P1" ] && vr pay_owner_mode_unchanged PASS "(PAY_OWNER_PORT_REMOTE=${P1:-unset})" || vr pay_owner_mode_unchanged FAIL "(before ${P0:-unset} after ${P1:-unset})"
[ "$S0" != "$S1" ] && vr container_really_restarted PASS "" || vr container_really_restarted FAIL "(same start time)"
[ "$MS0" = "$MS1" ] && vr marketplace_untouched PASS "(platform-api start time unchanged, ready before=$M0 after=$M1)" || vr marketplace_untouched FAIL "(platform-api was restarted)"
[ "$M1" = 200 ] && vr marketplace_ready_200 PASS "" || vr marketplace_ready_200 FAIL "(${M1:-none})"
echo "rows=$rows failed=$bad"
if [ "$bad" = 0 ]; then echo "provider_restart=PASS"; else echo "provider_restart=FAIL"; exit 1; fi
