# W554 switch step `verify` (READ ONLY, any time): what each service really runs on. Names, words and numbers only: database and role NAME of the DATABASE_URL inside each container (never the URL), container and health state,
# readiness answers from inside the container, the Provider flag snapshot words, the Pay owner mode word. Used after the release (runbook step 9 and 10), after a rollback, and as a before picture.
set +e   # a report: every row is evaluated, a failing probe is a FAIL row, never an early exit
echo "env_file=$([ -e "$ENVF" ] && echo present || echo absent) mode=$([ -e "$ENVF" ] && stat -c %a "$ENVF" || echo -)"
for c in kx-test-platform-provider-1 kx-test-platform-api-1 kx-test-platform-jobs-1; do
  s="$(insp .State.Status "$c")"; h="$(insp .State.Health.Status "$c")"; case "$h" in healthy|unhealthy|starting) ;; *) h=none;; esac
  rs="$(insp .RestartCount "$c")"; st="$(insp .State.StartedAt "$c")"
  printf 'container=%s state=%s health=%s restarts=%s started=%s %s\n' "${c#kx-test-}" "${s:-missing}" "$h" "${rs:--}" "${st:--}" "$([ "$s" = running ] && eff_db "$c" || true)"
done
rdy() { "$DK" exec "$1" node -e "fetch('http://127.0.0.1:$2/api/v1/health/ready').then(r=>{console.log(r.status);process.exit(0)}).catch(()=>{console.log('error');process.exit(0)})" 2>/dev/null | head -1 || true; }
if [ "$(insp .State.Status kx-test-platform-provider-1)" = running ]; then
  echo "provider_ready_http=$(rdy kx-test-platform-provider-1 4020)"
  "$DK" exec kx-test-platform-provider-1 node -e "fetch('http://127.0.0.1:4020/api/v1/health/service').then(r=>r.json()).then(j=>{const f=(j&&j.flagSnapshot)||{};const o=Object.entries(f).filter(([k,v])=>typeof v==='number'||typeof v==='boolean'||(typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,40}$/.test(v))).map(([k,v])=>k+'='+v);console.log('provider_flag_snapshot '+(o.join(' ')||'none'))}).catch(e=>console.log('provider_flag_snapshot=error'))" 2>/dev/null | head -2 || true
  pr="$("$DK" exec kx-test-platform-provider-1 printenv PAY_OWNER_PORT_REMOTE 2>/dev/null || true)"; echo "provider_pay_owner_port_remote=${pr:-unset}"
fi
for c in kx-test-platform-api-1:4000; do n="${c%%:*}"; [ "$(insp .State.Status "$n")" = running ] && echo "marketplace_ready_http=$(rdy "$n" "${c##*:}")" || true; done
echo "switch_state: freeze=$(st_get freeze.state freeze_utc || true) delta_marker=$([ -e "$SW/delta-final.pass" ] && echo present || echo absent) env_state=$([ -e "$SW/env.state" ] && echo present || echo absent) replay_verified=$([ -e "$SW/replay-verify.pass" ] && echo yes || echo no) restore_point=$([ -e "$SW/snapshot.ok" ] && echo present || echo absent)"
echo "switch_verify=DONE"
