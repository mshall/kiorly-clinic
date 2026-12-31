M="{{mode}}"
case "$M" in dry|apply) ;; *) echo "refused: unknown mode"; exit 2;; esac
# A5 platform switch step `remove-env` (rollback): deletes the two per-service env files so that the next release runs platform-api and platform-jobs on platform.env (the old login) again. It never touches a database,
# a role or platform.env, never starts or stops anything. No data moved, so there is nothing to replay. A file that is already absent is fine ("nothing to remove").
# Refusals (apply; dry prints the same blockers): 8 the old login cannot log in any more (N7 applied: the rollback target is dead, run the N7 restore document first), 9 the login state cannot be read, 75 a deploy holds the host lock.
echo "mode=$M old_login=$OLD api_file=$([ -e "$ENVF_API" ] && echo present || echo absent) jobs_file=$([ -e "$ENVF_JOBS" ] && echo present || echo absent)"
fails=""; code=0
chk() { if [ "$2" = PASS ]; then echo "check $1: PASS $3"; else echo "check $1: REFUSED $3"; fails="$fails $1"; [ "$code" != 0 ] || code="$4"; fi; }
if [ ! -e "$ENVF_API" ] && [ ! -e "$ENVF_JOBS" ]; then echo "check env_files: nothing to remove (both already absent)"; echo "switch_remove_env=NOTHING_TO_DO"; exit 0; fi
cl="$("$DK" exec -i "$PGC" psql -U postgres -d postgres -X -A -t -v ON_ERROR_STOP=1 -c "select rolcanlogin from pg_roles where rolname = '$OLD'" 2>/dev/null | head -1 || true)"
case "$cl" in
  t) chk rollback_target PASS "(the old login $OLD can log in: the rollback has a live target)";;
  f) chk rollback_target REFUSED "(the old login $OLD is NOLOGIN: platform.env would point at a dead login; restore it first)" 8;;
  *) chk rollback_target REFUSED "(the login state of $OLD cannot be read: not shown to be a live target)" 9;;
esac
if lock_free; then chk no_deploy_running PASS ""; else chk no_deploy_running REFUSED "(host lock held)" 75; fi
if [ "$M" = dry ]; then
  echo "would_delete=$ENVF_API and $ENVF_JOBS; would_keep=platform.env, the state directory for the record"
  if [ -n "$fails" ]; then echo "switch_remove_env=DRY_NOT_READY blockers=$fails"; else echo "switch_remove_env=DRY_READY"; fi
  exit 0
fi
[ -z "$fails" ] || { echo "switch_remove_env=REFUSED blockers=$fails"; exit "$code"; }
take_lock
rm -f "$ENVF_API" "$ENVF_JOBS"
if [ -e "$ENVF_API" ] || [ -e "$ENVF_JOBS" ]; then echo "switch_remove_env=FAILED (a file is still present)"; exit 4; fi
mkdir -p "$SW"; chmod 700 "$SW"
( umask 077; printf 'removed_utc=%s\n' "$(date -u '+%Y-%m-%d %H:%M:%S')" > "$SW/rollback.state.new" && mv "$SW/rollback.state.new" "$SW/rollback.state" )
echo "env_files=absent"
echo "next: release the same pinned platform image (platform-api and platform-jobs then start on platform.env only), then kiorly-test-platform-split-switch-verify phase=preflight"
echo "switch_remove_env=APPLIED"
