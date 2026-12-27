M="{{mode}}"
case "$M" in dry|apply) ;; *) echo "refused: unknown mode"; exit 2;; esac
# B3 switch step `freeze`: the WRITE FREEZE of the Marketplace-owned tables in the shared database. DRAFT, INERT, TEST only.
# The Pay owner container `platform-api` is never stopped (DR-2 P-A: it is the Pay owner and the kernel). The freeze (1) stops the dormant Marketplace container if it is up, (2) proves the shared copy is quiet:
# the newest updatedAt of the Marketplace-owned tables in the shared database must not move across two reads 10 s apart (a moving watermark means a writer is still active: the edge default and
# `*_MARKETPLACE_SERVE=false` on the owner must be in force first, decision doc risk 7), (3) records freeze time and watermark, (4) invalidates earlier write-env markers.
# Refusals: 2 not TEST or bad mode, 7 marketplace-database.env exists (use remove-env), 9 no restore point from this window, 10 shared copy still moving, 12 the container state cannot be read (a failed inspect is never treated as stopped), 75 a deploy holds the host lock.
RESTORE_MAX_AGE_S=14400
st="$(ctr_status)"
echo "mode=$M marketplace_container=$st env_file=$([ -e "$ENVF" ] && echo present || echo absent)"
fails=""; code=0
chk() { if [ "$2" = PASS ]; then echo "check $1: PASS $3"; else echo "check $1: REFUSED $3"; fails="$fails $1"; [ "$code" != 0 ] || code="$4"; fi; }
if [ "$st" = unreadable ]; then chk container_status REFUSED "(the Marketplace container state cannot be read: it cannot be shown to be stopped)" 12; else chk container_status PASS "(status=$st)"; fi
if [ -e "$ENVF" ]; then chk env_file_absent REFUSED "(marketplace-database.env exists: rollback path is remove-env)" 7; else chk env_file_absent PASS ""; fi
sv="$(st_get snapshot.ok verified_utc)"; se="$(epoch "${sv:-1970-01-01 00:00:00}")" || se=0; now="$(date -u +%s)"
if [ -z "$sv" ]; then chk restore_point REFUSED "(no snapshot.ok: run kiorly-test-marketplace-split-switch-snapshot first)" 9
elif [ $((now - se)) -gt "$RESTORE_MAX_AGE_S" ]; then chk restore_point REFUSED "(older than ${RESTORE_MAX_AGE_S}s: take a new snapshot)" 9
else chk restore_point PASS "(age_s=$((now - se)))"; fi
if lock_free; then chk no_deploy_running PASS ""; else chk no_deploy_running REFUSED "(host lock held)" 75; fi
# fail closed: a failed or empty watermark read is a REFUSAL (no stop, no marker), never "unchanged"
w1=""; w2=""
if ! w1="$(src_watermark)"; then chk shared_copy_quiet REFUSED "(the watermark read failed: quiet cannot be proven)" 10
elif sleep 10 && ! w2="$(src_watermark)"; then chk shared_copy_quiet REFUSED "(the second watermark read failed: quiet cannot be proven)" 10
elif [ "$w1" = "$w2" ]; then chk shared_copy_quiet PASS "(watermark ${w1%% *} unchanged over 10 s)"; else chk shared_copy_quiet REFUSED "(watermark moved: a writer is still active on the shared copy)" 10; fi
if [ "$M" = dry ]; then
  echo "would_stop=$([ "$st" = running ] && echo "$MP" || echo nothing)"; echo "would_write=$SW/freeze.state; would_delete=$SW/write-env.pass"
  if [ -n "$fails" ]; then echo "switch_freeze=DRY_NOT_READY blockers=$fails"; else echo "switch_freeze=DRY_READY"; fi
  exit 0
fi
[ -z "$fails" ] || { echo "switch_freeze=REFUSED blockers=$fails"; exit "$code"; }
take_lock
case "$st" in running|restarting|paused) "$DK" stop -t 30 "$MP" >/dev/null;; esac
[ "$(ctr_status)" != unreadable ] || { echo "switch_freeze=FAILED (the Marketplace container state cannot be read after the stop)"; exit 12; }
ctr_up && { echo "switch_freeze=FAILED (the Marketplace container is still running after docker stop)"; exit 4; }
fz="$(dbnow)"; [[ "$fz" =~ $re_ts ]] || { echo "refused: database clock text"; exit 9; }
st_put freeze.state "freeze_utc=$fz" "last_write_watermark_utc=${w2%% *}" "source_tables_skipped=${w2##*=}" "recorded_utc=$(date -u +%FT%TZ)"
rm -f "$SW/write-env.pass" "$SW/replay-verify.pass"
echo "marketplace_container_now=$(ctr_status) freeze_utc=$fz last_write_watermark_utc=${w2%% *}"
echo "switch_freeze=PASS"
