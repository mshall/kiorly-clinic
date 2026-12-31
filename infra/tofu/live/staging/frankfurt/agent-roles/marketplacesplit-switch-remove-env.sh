M="{{mode}}"
case "$M" in dry|apply) ;; *) echo "refused: unknown mode"; exit 2;; esac
# B3 switch step `remove-env` (the ROLLBACK step): deletes /opt/kx/env/marketplace-split.env so the container no longer points at kiorly_marketplace. DRAFT, INERT, TEST only.
# It never writes to a database (its one database access is a READ-ONLY pg_dump --data-only into a pipe when the container is absent, Q-228), never starts anything, never drops the dump. The shared copy in `platform` is never deleted, so the rollback is the pointer.
# Refusals: 8 the container is running (stop it first), 11 the container ran on kiorly_marketplace after the file was written and no VERIFIED replay of its writes into the shared copy exists after it stopped (those rows would be lost),
# 9 the stored pre-switch dump no longer matches its recorded hash, 75 deploy running. Absent file = success ("nothing to remove"). dry = checks and plan.
echo "mode=$M marketplace_container=$(ctr_status) env_file=$([ -e "$ENVF" ] && echo present || echo absent)"
fails=""; code=0
chk() { if [ "$2" = PASS ]; then echo "check $1: PASS $3"; else echo "check $1: REFUSED $3"; fails="$fails $1"; [ "$code" != 0 ] || code="$4"; fi; }
if [ ! -e "$ENVF" ]; then echo "check env_file: nothing to remove (already absent)"; echo "switch_remove_env=NOTHING_TO_DO"; exit 0; fi
# N7 rollback guard (the equivalent of the platform switch remove-env exit 8): removing the file points the next release back at the OLD login(s) platform. If N7 has retired them (NOLOGIN) the rollback target is dead: refuse, restore them first (kiorly-test-n7-legacy-login-restore). Exit 8 NOLOGIN, 9 not readable.
nl=""; unk=""
for lg in platform; do
  cl="$(pgq postgres "select rolcanlogin from pg_roles where rolname = '$lg'" 2>/dev/null | head -1 || true)"
  case "$cl" in t) ;; f) nl="$nl $lg";; *) unk="$unk $lg";; esac
done
if [ -n "$nl" ]; then chk rollback_target REFUSED "(the old login(s)$nl are NOLOGIN: the next release would point at a dead login; run the N7 restore document first)" 8
elif [ -n "$unk" ]; then chk rollback_target REFUSED "(the login state of$unk cannot be read: not shown to be a live target)" 9
else chk rollback_target PASS "(the old login(s) platform can log in: the rollback has a live target)"; fi
if ctr_up; then chk marketplace_stopped REFUSED "(running on kiorly_marketplace: stop it first)" 8; else chk marketplace_stopped PASS "(status=$(ctr_status))"; fi
if lock_free; then chk no_deploy_running PASS ""; else chk no_deploy_running REFUSED "(host lock held)" 75; fi
f="$(st_get snapshot.ok file)"; want="$(st_get snapshot.ok dump_sha256)"
if [ -n "$f" ] && [ -r "$f" ] && [ "$(sha256sum "$f" | awk '{print $1}')" = "$want" ]; then chk dump_hash PASS "(pre-switch dump sha256 still equals the recorded value)"; else chk dump_hash REFUSED "(pre-switch dump missing or changed)" 9; fi
wr="$(st_get env.state written_utc)"; cst="$(ctr_status)"; started="$(insp .State.StartedAt "$MP")"; fin="$(insp .State.FinishedAt "$MP")"
# FAIL CLOSED: an unreadable container state or start/stop time, or an unreadable env.state time, is a REFUSAL (exit 11), never "the container has not started"
if [ -z "$wr" ]; then chk replay_needed REFUSED "(no env.state: it cannot be shown that the container never ran on the file; owner decision needed)" 11
elif ! we="$(epoch "$wr")" || [ "$we" -le 0 ]; then chk replay_needed REFUSED "(env.state written_utc is unreadable: it cannot be shown that the container never ran on the file)" 11
else
  case "$cst" in
    created) chk replay_needed PASS "(the container was created and has never started)";;
    exited|dead)
      if ! se="$(epoch "$started")" || [ "$se" -le 0 ] || ! fe="$(epoch "$fin")" || [ "$fe" -le 0 ] || [ "$fe" -lt "$se" ]; then
        chk replay_needed REFUSED "(the container start or stop time is unreadable: it cannot be shown that it never ran on the file)" 11
      elif [ "$se" -gt "$we" ]; then
        rv="$(st_get replay-verify.pass verified_utc)"; re="$(epoch "${rv:-1970-01-01 00:00:00}")" || re=0
        if [ -n "$rv" ] && [ "$re" -ge "$fe" ]; then chk replay_needed PASS "(ran after the write; replay verified at $rv, after it stopped)"
        else chk replay_needed REFUSED "(it ran on kiorly_marketplace after the file was written: replay and verify first; its rows would be lost)" 11; fi
      else chk replay_needed PASS "(the container has not started since the file was written)"; fi;;
    absent)
      # Q-228 (G8): a dormant profile whose container was never created (or was removed) cannot show its history from docker. The data itself can: a READ-ONLY plain data dump of kiorly_marketplace, hashed with the \restrict lines removed,
      # equal to the hash recorded in snapshot.ok means nothing was written after the snapshot, so no row can be lost by removing the pointer. Anything else (no hash, an unreadable dump, a different hash) stays a refusal (exit 11).
      want="$(st_get snapshot.ok data_only_sha256)"
      if [ -z "$want" ]; then chk replay_needed REFUSED "(the container is absent and snapshot.ok has no data_only_sha256: it cannot be shown that nothing was written; owner decision needed)" 11
      else
        got="$("$DK" exec -i "$PGC" pg_dump -U postgres -d "$DB" --data-only --no-owner | strip_restrict | sha256sum | awk '{print $1}')" || got=""
        if [ -n "$got" ] && [ "$got" = "$want" ]; then chk replay_needed PASS "(the container is absent and the data of $DB equals the pre-switch data hash: nothing was written, nothing to replay)"
        else chk replay_needed REFUSED "(the container is absent and the data of $DB differs from the pre-switch hash or cannot be read: replay needed or owner decision)" 11; fi
      fi;;
    *) chk replay_needed REFUSED "(the container state is unknown or missing: it cannot be shown that it never ran on the file)" 11;;
  esac
fi
if [ "$M" = dry ]; then
  echo "would_delete=$ENVF and $SW/write-env.pass; would_keep=state files and the dump"
  if [ -n "$fails" ]; then echo "switch_remove_env=DRY_NOT_READY blockers=$fails"; else echo "switch_remove_env=DRY_READY"; fi
  exit 0
fi
[ -z "$fails" ] || { echo "switch_remove_env=REFUSED blockers=$fails"; exit "$code"; }
take_lock
rm -f "$ENVF" "$SW/write-env.pass"
[ ! -e "$ENVF" ] || { echo "switch_remove_env=FAILED (file still present)"; exit 4; }
st_put rollback.state "removed_utc=$(date -u '+%Y-%m-%d %H:%M:%S')" "marketplace_container=$(ctr_status)"
echo "env_file=absent"
echo "next: release the same pinned image without the marketplace-split profile, then kiorly-test-marketplace-split-switch-verify"
echo "switch_remove_env=APPLIED"
