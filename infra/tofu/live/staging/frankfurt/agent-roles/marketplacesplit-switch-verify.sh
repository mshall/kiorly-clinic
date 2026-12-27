# B3 switch step `verify` (READ ONLY, any time): database and role NAME each container really runs on, health, readiness, port, switch state. DRAFT, INERT, TEST only. Names, words and numbers only (never a URL or a value).
set +e   # a report: every row is evaluated, a failing probe is a row, never an early exit
echo "env_file=$([ -e "$ENVF" ] && echo present || echo absent) mode=$([ -e "$ENVF" ] && stat -c %a "$ENVF" || echo -)"
for c in "$MP" "$OWNER" kx-test-platform-jobs-1; do
  s="$(insp .State.Status "$c")"; h="$(insp .State.Health.Status "$c")"; case "$h" in healthy|unhealthy|starting) ;; *) h=none;; esac
  rs="$(insp .RestartCount "$c")"; st="$(insp .State.StartedAt "$c")"
  printf 'container=%s state=%s health=%s restarts=%s started=%s %s\n' "${c#kx-test-}" "${s:-missing}" "$h" "${rs:--}" "${st:--}" "$([ "$s" = running ] && eff_db "$c" || true)"
done
rdy() { "$DK" exec "$1" node -e "fetch('http://127.0.0.1:$2/api/v1/health/ready').then(r=>{console.log(r.status);process.exit(0)}).catch(()=>{console.log('error');process.exit(0)})" 2>/dev/null | head -1 || true; }
if [ "$(insp .State.Status "$MP")" = running ]; then
  echo "marketplace_ready_http=$(rdy "$MP" "$MPPORT")"
  pr="$("$DK" exec "$MP" printenv PAY_OWNER_PORT_REMOTE 2>/dev/null || true)"; echo "marketplace_pay_owner_port_remote=${pr:-unset}"
  jb="$("$DK" exec "$MP" printenv JOBS_ENABLED 2>/dev/null || true)"; echo "marketplace_jobs_enabled=${jb:-unset}"
fi
echo "row_counts_target_tables=$(pgq "$DB" "select count(*) from information_schema.tables where table_schema='public'" 2>/dev/null || echo error)"
echo "switch_state: snapshot=$([ -e "$SW/snapshot.ok" ] && echo present || echo absent) freeze=$(st_get freeze.state freeze_utc || true) write_env=$([ -e "$SW/write-env.pass" ] && echo present || echo absent) env_state=$([ -e "$SW/env.state" ] && echo present || echo absent) replay_verified=$([ -e "$SW/replay-verify.pass" ] && echo yes || echo no)"
echo "switch_verify=DONE"
