M="{{mode}}"
case "$M" in dry|apply) ;; *) echo "refused: unknown mode"; exit 2;; esac
# A5 platform switch step `write-env`: creates the two OPTIONAL per-service env files that the compose file reads after platform.env (the later file wins): platform-database.env (platform-api) and
# platform-jobs-database.env (platform-jobs). Each file carries ONE variable, DATABASE_URL of that service's INDEPENDENT login (kiorly_platform_runtime resp. kiorly_platform_jobs) on the database `platform`;
# never the old login, never the migrator or owner. The password comes from the postgres bag key kiorly_platform_{runtime,jobs}_password and is never printed. Written atomically (temp file then rename), mode 0600.
# It does NOT start, stop or restart anything: the release recreates the containers with the files present; the rollback is `remove-env` plus the same release. It never touches the old login, platform.env or any role.
# Before it writes anything each independent login must connect and pass the probe (hash-checked SQL, rolled back). dry = every check, nothing written.
# Refusals (apply; dry prints the same blockers): 5 credential key or login problem, 6 probe hash (printed by the probe lib), 7 an env file already exists, 75 a deploy holds the host lock.
# GAP (documented, not fixed here): platform-api has PRISMA_MIGRATE_ON_BOOT=true in the compose `environment` block, which an env file cannot override and the runtime role cannot satisfy (no ledger access); the Workspace
# change that must land before the release (the Workspace repo, not this PR) sets it from a release variable and `verify phase=switched` fails while platform-api would migrate on boot with the runtime login.
fails=""; code=0
chk() { # name PASS|REFUSED detail exitcode
  if [ "$2" = PASS ]; then echo "check $1: PASS $3"; else echo "check $1: REFUSED $3"; fails="$fails $1"; [ "$code" != 0 ] || code="$4"; fi
}
probe_init
echo "mode=$M old_login=$OLD database=$DB api_file=$([ -e "$ENVF_API" ] && echo present || echo absent) jobs_file=$([ -e "$ENVF_JOBS" ] && echo present || echo absent)"
for s in api jobs; do
  f="$(svc_file "$s")"
  if [ -e "$f" ]; then chk "${s}_env_file_absent" REFUSED "(the $s env file already exists: remove-env first)" 7; else chk "${s}_env_file_absent" PASS ""; fi
  probe_login "$s"
  case "$PR_CLASS" in
    ok) if [ "$PR_USER" = "$(svc_role "$s")" ] && [ "$PR_DB" = "$DB" ] && [ "$PR_OLDM" != t ]; then chk "${s}_independent_login" PASS "($(svc_role "$s") connects to $DB, reads and writes as the service needs, not a member of the old login)"
        else chk "${s}_independent_login" REFUSED "(the probe ran as user=$PR_USER database=$PR_DB old_member=$PR_OLDM, not as the independent role)" 5; fi;;
    finding) chk "${s}_independent_login" REFUSED "(the independent login is refused or lacks a grant: sqlstate=$PR_CODE)" 5;;
    *) chk "${s}_independent_login" REFUSED "(could not check: $PR_CODE)" 5;;
  esac
done
if lock_free; then chk no_deploy_running PASS ""; else chk no_deploy_running REFUSED "(host lock held)" 75; fi
echo "note: platform-api must be released with PRISMA_MIGRATE_ON_BOOT=false before it runs on the runtime login (the runtime role has no ledger access); verify phase=switched checks it"
if [ "$M" = dry ]; then
  echo "would_write=$ENVF_API and $ENVF_JOBS (0600), one name each: DATABASE_URL"
  if [ -n "$fails" ]; then echo "switch_write_env=DRY_NOT_READY blockers=$fails"; else echo "switch_write_env=DRY_READY"; fi
  exit 0
fi
[ -z "$fails" ] || { echo "switch_write_env=REFUSED blockers=$fails"; exit "$code"; }
take_lock
written=""
for s in api jobs; do
  f="$(svc_file "$s")"; r="$(svc_role "$s")"; pw="$(jq -r --arg k "$(svc_key "$s")" '.[$k] // empty' <<<"$PGBAG")"
  ( umask 077; rm -f "$f.new"; printf 'DATABASE_URL=postgresql://%s:%s@postgres:5432/%s\n' "$r" "$pw" "$DB" > "$f.new" && mv "$f.new" "$f" )
  url="$(file_url "$f")"; if mode600 "$f"; then mode=600; else mode=other; fi
  if [ "$mode" != 600 ] || [ "$(url_role "$url")" != "$r" ] || [ "$(url_db "$url")" != "$DB" ]; then
    echo "switch_write_env=FAILED ($s file mode=$mode names role=$(url_role "$url") database=$(url_db "$url"))"; rm -f "$ENVF_API" "$ENVF_JOBS"; exit 4
  fi
  written="$written $s"; echo "env_file=written service=$s mode=$mode role=$r database=$DB names: DATABASE_URL"
done
mkdir -p "$SW"; chmod 700 "$SW"
( umask 077; printf 'written_utc=%s\nrole_api=kiorly_platform_runtime\nrole_jobs=kiorly_platform_jobs\ndatabase=%s\n' "$(date -u '+%Y-%m-%d %H:%M:%S')" "$DB" > "$SW/env.state.new" && mv "$SW/env.state.new" "$SW/env.state" )
echo "next: release the pinned platform image with the Workspace compose that reads the two optional files (platform-api with PRISMA_MIGRATE_ON_BOOT=false), then kiorly-test-platform-split-switch-verify phase=switched"
echo "switch_write_env=APPLIED"
