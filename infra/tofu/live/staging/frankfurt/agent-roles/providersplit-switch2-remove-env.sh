M="{{mode}}"
case "$M" in dry|apply) ;; *) echo "refused: unknown mode"; exit 2;; esac
# W554 switch step `remove-env` (the rollback step R5): deletes /opt/kx/env/provider-database.env so that the next Provider release runs on `platform` again. It never touches a database, never starts anything.
# Refusals: 8 the Provider is running (stop it first: freeze), 11 the Provider ran on kiorly_provider after the env file was written and no replay of its writes into `platform` was VERIFIED after it stopped
# (that would lose the rows it wrote), 75 a deploy holds the host lock. A file that is already absent is a success ("nothing to remove"). dry = checks and plan only.
echo "mode=$M provider_container=$(ctr_status) env_file=$([ -e "$ENVF" ] && echo present || echo absent)"
fails=""; code=0
chk() { if [ "$2" = PASS ]; then echo "check $1: PASS $3"; else echo "check $1: REFUSED $3"; fails="$fails $1"; [ "$code" != 0 ] || code="$4"; fi; }
if [ ! -e "$ENVF" ]; then echo "check env_file: nothing to remove (already absent)"; echo "switch_remove_env=NOTHING_TO_DO"; exit 0; fi
# N7 rollback guard (the equivalent of the platform switch remove-env exit 8): removing the file points the next release back at the OLD login(s) platform kiorly_provider. If N7 has retired them (NOLOGIN) the rollback target is dead: refuse, restore them first (kiorly-test-n7-legacy-login-restore). Exit 8 NOLOGIN, 9 not readable.
nl=""; unk=""
for lg in platform kiorly_provider; do
  cl="$(pgq postgres "select rolcanlogin from pg_roles where rolname = '$lg'" 2>/dev/null | head -1 || true)"
  case "$cl" in t) ;; f) nl="$nl $lg";; *) unk="$unk $lg";; esac
done
if [ -n "$nl" ]; then chk rollback_target REFUSED "(the old login(s)$nl are NOLOGIN: the next release would point at a dead login; run the N7 restore document first)" 8
elif [ -n "$unk" ]; then chk rollback_target REFUSED "(the login state of$unk cannot be read: not shown to be a live target)" 9
else chk rollback_target PASS "(the old login(s) platform kiorly_provider can log in: the rollback has a live target)"; fi
if ctr_up; then chk provider_stopped REFUSED "(the Provider is running on kiorly_provider: stop it with the freeze first)" 8; else chk provider_stopped PASS "(status=$(ctr_status))"; fi
if lock_free; then chk no_deploy_running PASS ""; else chk no_deploy_running REFUSED "(host lock held)" 75; fi
# did the Provider run after the env file was written? (container start time later than the write time) then its rows in kiorly_provider need a verified replay that finished after it stopped
wr="$(st_get env.state written_utc)"; started="$(insp .State.StartedAt "$PROVIDER")"; fin="$(insp .State.FinishedAt "$PROVIDER")"
we="$(epoch "${wr:-1970-01-01 00:00:00}")"; se="$(epoch "${started:-1970-01-01T00:00:00Z}")"; fe="$(epoch "${fin:-1970-01-01T00:00:00Z}")"
if [ -z "$wr" ]; then
  chk replay_needed REFUSED "(no env.state: the write time of the file is unknown, so it cannot be shown that the Provider never ran on it; run the replay verify or remove the file by hand under the owner's decision)" 11
elif [ "$se" -gt "$we" ]; then
  rv="$(st_get replay-verify.pass verified_utc)"; re="$(epoch "${rv:-1970-01-01 00:00:00}")"
  if [ -n "$rv" ] && [ "$re" -ge "$fe" ]; then chk replay_needed PASS "(the Provider ran after the write; replay verified at $rv, after it stopped)"
  else chk replay_needed REFUSED "(the Provider ran on kiorly_provider after the file was written: run replay mode=apply then mode=verify first; its rows would be lost)" 11; fi
else chk replay_needed PASS "(the Provider has not started since the file was written: nothing to replay)"; fi
if [ "$M" = dry ]; then
  echo "would_delete=$ENVF and $SW/delta-final.pass; would_keep=the state files for the record"
  if [ -n "$fails" ]; then echo "switch_remove_env=DRY_NOT_READY blockers=$fails"; else echo "switch_remove_env=DRY_READY"; fi
  exit 0
fi
[ -z "$fails" ] || { echo "switch_remove_env=REFUSED blockers=$fails"; exit "$code"; }
take_lock
rm -f "$ENVF" "$SW/delta-final.pass"
[ ! -e "$ENVF" ] || { echo "switch_remove_env=FAILED (file still present)"; exit 4; }
st_put rollback.state "removed_utc=$(date -u '+%Y-%m-%d %H:%M:%S')" "provider_container=$(ctr_status)"
echo "env_file=absent"
echo "next: release the same pinned Provider image (it starts on platform.env only), then kiorly-test-provider-split-read view=platformhash"
echo "switch_remove_env=APPLIED"
