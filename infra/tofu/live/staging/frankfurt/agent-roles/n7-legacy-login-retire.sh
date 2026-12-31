#!/bin/bash
# N7 retire (SEP-N7-H0): `kiorly-test-n7-legacy-login-retire` action=dry|apply. DRAFT, INERT: merging applies nothing; every run is a founder-authorized TEST window action.
#   dry    guards, then the retire SQL inside a transaction that is ROLLED BACK; prints the plan; proves nothing changed. Never ends a session.
#   apply  guards, then ALTER ROLE ... NOLOGIN for the three fixed legacy roles (one transaction, COMMIT), then ends every session of those roles (NOLOGIN does not), then proves the end state.
# Never DROP, never a password change (a rotation would make SCRAM fail with 28P01 before NOLOGIN could be observed). Undo: kiorly-test-n7-legacy-login-restore.
A="{{action}}"
case "$A" in dry|apply) ;; *) echo "refused: unknown action"; exit 2;; esac
@@LIB@@
exec 9>"$LOCKF"
flock -n 9 || { echo "refused: a deploy is running (host lock held)"; exit 75; }
S="$(mktemp -d "$RUNDIR/kx-n7.XXXXXX")"; chmod 700 "$S"; trap 'rm -rf "$S"' EXIT
# the SQL travels inside this document; its sha256 must equal the constants pinned in n7-legacy-login.tf (reviewed with the files); otherwise nothing runs (exit 6)
cat > "$S/retire.sql" <<'__N7_RETIRE__'
@@RETIRE_SQL@@
__N7_RETIRE__
cat > "$S/terminate.sql" <<'__N7_TERMINATE__'
@@TERMINATE_SQL@@
__N7_TERMINATE__
[ "$(sha256sum "$S/retire.sql" | cut -d' ' -f1)" = "@@RETIRE_SHA@@" ] || { echo "refused: retire sql hash differs from the pinned constant"; exit 6; }
[ "$(sha256sum "$S/terminate.sql" | cut -d' ' -f1)" = "@@TERMINATE_SHA@@" ] || { echo "refused: terminate sql hash differs from the pinned constant"; exit 6; }
echo "sql_hashes=match"
echo "action=$A"
common_gates
retire_gates
before="$(role_state)"
echo "legacy_state_before=$before"
if [ "$FAILS" != 0 ]; then echo "plan_blocked=yes failed_gates=$FAILS (nothing was changed)"; exit 4; fi
echo "gates_passed=$PASSES failed=0"
case "$A" in
  dry)
    echo "mode=dry (the retire sql runs in one transaction that is rolled back; no session is ended)"
    run_txn "$S/retire.sql" rollback
    after="$(role_state)"
    echo "legacy_state_after_rollback=$after"
    [ "$after" = "$before" ] || { echo "FAILED: the dry run changed the role state"; exit 7; }
    echo "dry_run_changed_nothing=yes"
    echo "plan: ALTER ROLE NOLOGIN for platform, kiorly_provider, kiorly_marketplace; then end their sessions; never DROP, never a secret change"
    ;;
  apply)
    echo "mode=apply"
    run_txn "$S/retire.sql" commit
    echo "nologin_committed=yes"
    "$DK" exec -i "$C" psql -U postgres -d postgres -X -q -A -t -F '|' -v ON_ERROR_STOP=1 < "$S/terminate.sql" 2>&1
    left=-1
    for _ in 1 2 3 4 5 6 7 8 9 10; do
      left="$(num postgres "select count(*) from pg_stat_activity where usename in ($LEG_ALL) and pid <> pg_backend_pid()")"
      [ "$left" = 0 ] && break
      sleep 1
    done
    echo "legacy_sessions_left=$left"
    after="$(role_state)"
    echo "legacy_state_after=$after"
    [ "$left" = 0 ] || { echo "FAILED: legacy sessions remain; restore with kiorly-test-n7-legacy-login-restore action=restore if needed"; exit 7; }
    [ "$(num postgres "select count(*) from pg_roles where rolname in ($LEG_ALL) and not rolcanlogin")" = 3 ] || { echo "FAILED: a legacy role can still log in"; exit 7; }
    echo "independent_runtime_sessions=$(num postgres "select count(*) from pg_stat_activity where usename like 'kiorly\_%\_runtime'") independent_jobs_sessions=$(num postgres "select count(*) from pg_stat_activity where usename like 'kiorly\_%\_jobs'")"
    echo "retired=yes (next: run n7-verify.sh --expect retired; undo with kiorly-test-n7-legacy-login-restore action=restore)"
    ;;
esac
exit 0
