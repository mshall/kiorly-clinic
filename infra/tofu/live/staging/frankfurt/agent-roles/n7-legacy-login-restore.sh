#!/bin/bash
# N7 restore (the rollback of the retirement): `kiorly-test-n7-legacy-login-restore` action=dry|restore. DRAFT, INERT: merging applies nothing; every run is a founder-authorized TEST window action.
#   dry      the same guards, then the restore SQL inside a transaction that is ROLLED BACK; proves nothing changed.
#   restore  ALTER ROLE ... LOGIN for the three fixed legacy roles (one transaction, COMMIT). Ends no session, changes no secret (retire never changed one), so the old credentials work as before.
# Never DROP, never a password change. Idempotent: a role that already has LOGIN stays so.
A="{{action}}"
case "$A" in dry|restore) ;; *) echo "refused: unknown action"; exit 2;; esac
@@LIB@@
exec 9>"$LOCKF"
flock -n 9 || { echo "refused: a deploy is running (host lock held)"; exit 75; }
S="$(mktemp -d "$RUNDIR/kx-n7.XXXXXX")"; chmod 700 "$S"; trap 'rm -rf "$S"' EXIT
cat > "$S/restore.sql" <<'__N7_RESTORE__'
@@RESTORE_SQL@@
__N7_RESTORE__
[ "$(sha256sum "$S/restore.sql" | cut -d' ' -f1)" = "@@RESTORE_SHA@@" ] || { echo "refused: restore sql hash differs from the pinned constant"; exit 6; }
echo "sql_hashes=match"
echo "action=$A"
restore_gates
before="$(role_state)"
echo "legacy_state_before=$before"
if [ "$FAILS" != 0 ]; then echo "plan_blocked=yes failed_gates=$FAILS (nothing was changed)"; exit 4; fi
echo "gates_passed=$PASSES failed=0"
case "$A" in
  dry)
    echo "mode=dry (the restore sql runs in one transaction that is rolled back)"
    run_txn "$S/restore.sql" rollback
    after="$(role_state)"
    echo "legacy_state_after_rollback=$after"
    [ "$after" = "$before" ] || { echo "FAILED: the dry run changed the role state"; exit 7; }
    echo "dry_run_changed_nothing=yes"
    echo "plan: ALTER ROLE LOGIN for platform, kiorly_provider, kiorly_marketplace; no session is touched, no secret is changed"
    ;;
  restore)
    echo "mode=restore"
    run_txn "$S/restore.sql" commit
    after="$(role_state)"
    echo "legacy_state_after=$after"
    [ "$(num postgres "select count(*) from pg_roles where rolname in ($LEG_ALL) and rolcanlogin")" = 3 ] || { echo "FAILED: a legacy role still cannot log in"; exit 7; }
    echo "restored=yes (next: run n7-verify.sh --expect restored)"
    ;;
esac
exit 0
