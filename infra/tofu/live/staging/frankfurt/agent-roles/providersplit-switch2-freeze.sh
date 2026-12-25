M="{{mode}}"
case "$M" in dry|apply) ;; *) echo "refused: unknown mode"; exit 2;; esac
# W554 switch step `freeze`: the WRITE FREEZE. Stops the Provider container (the only writer of the Provider group into `platform`), records the freeze time and the last-write watermark in the switch state,
# and invalidates any earlier final-delta marker (a new freeze needs a new final delta). Nothing is deleted, no database is touched (reads only). dry = the same checks and the plan, nothing stopped.
# Refusals: 2 not TEST or bad mode, 3 the Provider container does not exist, 7 provider-database.env exists (use the rollback path: remove-env), 9 no restore point from this window, 75 a deploy holds the host lock.
RESTORE_MAX_AGE_S=14400
st="$(ctr_status)"; fin="$(insp .State.FinishedAt "$PROVIDER")"
echo "mode=$M provider_container=$st env_file=$([ -e "$ENVF" ] && echo present || echo absent)"
fails=""
[ "$st" != missing ] || { echo "refused: the Provider container does not exist"; exit 3; }
if [ -e "$ENVF" ]; then ctx=rollback; else ctx=switch; fi
echo "context=$ctx"
# a restore point of this window (written by the snapshot document after the host restore proof) must be younger than 4 hours: the freeze is the first irreversible-in-time step
if [ "$ctx" = switch ]; then
  sv="$(st_get snapshot.ok verified_utc)"; se="$(epoch "${sv:-1970-01-01 00:00:00}")"; now="$(date -u +%s)"
  if [ -z "$sv" ]; then echo "check restore_point: REFUSED (no snapshot marker: run kiorly-test-provider-split-snapshot first)"; fails="$fails restore_point"
  elif [ $((now - se)) -gt "$RESTORE_MAX_AGE_S" ]; then echo "check restore_point: REFUSED (older than ${RESTORE_MAX_AGE_S}s: take a new snapshot)"; fails="$fails restore_point"
  else echo "check restore_point: PASS (age_s=$((now - se)) key=$(st_get snapshot.ok key | sed -E 's#.*/##'))"; fi
fi
if lock_free; then echo "check no_deploy_running: PASS"; else echo "check no_deploy_running: REFUSED (host lock held)"; fails="$fails deploy_running"; fi
if [ "$M" = dry ]; then
  [ "$st" = running ] && echo "would_stop=$PROVIDER (docker stop, 30 s grace)" || echo "would_stop=nothing (already $st; the freeze is recorded anyway)"
  echo "would_write=$SW/freeze.state or freeze-rollback.state (freeze_utc, container_finished_utc, last_write_watermark_utc, context); would_delete=$SW/delta-final.pass"
  if [ -n "$fails" ]; then echo "switch_freeze=DRY_NOT_READY blockers=$fails"; else echo "switch_freeze=DRY_READY"; fi
  exit 0
fi
[ -z "$fails" ] || { echo "switch_freeze=REFUSED blockers=$fails"; case "$fails" in *deploy_running*) exit 75;; *) exit 9;; esac; }
take_lock
if [ "$st" = running ] || [ "$st" = restarting ] || [ "$st" = paused ]; then
  "$DK" stop -t 30 "$PROVIDER" >/dev/null
fi
ctr_up && { echo "switch_freeze=FAILED (the Provider is still running after docker stop)"; exit 4; }
fin="$(insp .State.FinishedAt "$PROVIDER")"; code="$(insp .State.ExitCode "$PROVIDER")"
fz="$(dbnow)"; [[ "$fz" =~ $re_ts ]] || { echo "refused: database clock text"; exit 9; }
# last write watermark: the newest updatedAt among the Provider-group tables that hold rows in kiorly_provider (names fixed here, a table or column that does not exist in platform is skipped and named)
wm=""; skipped=""
for t in BookingEvent BookingIntent KiorlyPatientLink KiorlyPlanPriceProposal LabBooking PartnerEnrolment PartnerRegistration PharmacyOrder ReconciliationRun SitePlanSetting; do
  has="$(pgq platform "select count(*) from information_schema.columns where table_schema='public' and table_name='$t' and column_name='updatedAt'" 2>/dev/null || echo 0)"
  if [ "$has" = 1 ]; then
    v="$(pgq platform "select to_char(max(\"updatedAt\"), 'YYYY-MM-DD HH24:MI:SS.MS') from public.\"$t\"" 2>/dev/null || true)"
    [ -z "$v" ] || { [[ "$v" =~ $re_ts ]] && { [ -z "$wm" ] || [[ "$v" > "$wm" ]]; } && wm="$v"; } || true
  else skipped="$skipped $t"; fi
done
echo "last_write_watermark_utc=${wm:-none} (tables without updatedAt skipped:${skipped:- none})"
fs=freeze.state; [ "$ctx" = rollback ] && fs=freeze-rollback.state
st_put "$fs" "context=$ctx" "freeze_utc=$fz" "container_finished_utc=$fin" "container_exit_code=$code" "last_write_watermark_utc=${wm:-none}" "recorded_utc=$(date -u +%FT%TZ)"
[ "$ctx" = switch ] && rm -f "$SW/delta-final.pass" "$SW/replay-verify.pass" || true
echo "provider_container_now=$(ctr_status) freeze_utc=$fz container_finished_utc=$fin exit_code=$code"
echo "next: kiorly-test-provider-split-delta mode=final (its asof_utc must be later than freeze_utc)"
echo "switch_freeze=PASS"
