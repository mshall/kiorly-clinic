M="{{mode}}"
case "$M" in dry|apply) ;; *) echo "refused: unknown mode"; exit 2;; esac
# B3 switch step `write-env`: creates /opt/kx/env/marketplace-database.env, the env file of the dormant `platform-marketplace` container (compose profile marketplace-split, port 4010). DRAFT, INERT, TEST only.
# Content (names only here, values are built on the host): DATABASE_URL of the RUNTIME role of kiorly_marketplace (never the host-created login, never the migrator or owner), SERVICE_ROLE=marketplace, PORT=4010,
# JOBS_ENABLED=false, PAY_OWNER_PORT_REMOTE=true. The pair secret already sits in platform.env and is never copied. The password comes from the postgres bag key kiorly_marketplace_runtime_password and is never printed.
# Written atomically (temp file then rename), mode 0600. It does NOT start the container (the release does, with `--profile marketplace-split`).
# Refusals: 7 file exists, 8 container running, 9 no freeze of this window, 5 role login or bag problem, 6 the database holds no tables (B2 not done), 75 deploy running.
fails=""; code=0
chk() { if [ "$2" = PASS ]; then echo "check $1: PASS $3"; else echo "check $1: REFUSED $3"; fails="$fails $1"; [ "$code" != 0 ] || code="$4"; fi; }
echo "mode=$M marketplace_container=$(ctr_status)"
if [ -e "$ENVF" ]; then chk env_file_absent REFUSED "(marketplace-database.env already exists: remove-env first)" 7; else chk env_file_absent PASS ""; fi
if ctr_up; then chk marketplace_stopped REFUSED "(the container is running)" 8
elif [ "$(ctr_status)" = unreadable ]; then chk marketplace_stopped REFUSED "(the container state cannot be read: it cannot be shown to be stopped)" 8
else chk marketplace_stopped PASS "(status=$(ctr_status))"; fi
fz="$(st_get freeze.state freeze_utc)"
if [[ "$fz" =~ $re_ts ]]; then chk freeze_recorded PASS "(freeze_utc=$fz)"; else chk freeze_recorded REFUSED "(no freeze.state: run freeze first)" 9; fi
sv="$(st_get snapshot.ok verified_utc)"; [ -n "$sv" ] && chk restore_point PASS "(snapshot at $sv)" || chk restore_point REFUSED "(no snapshot.ok)" 9
nt="$(pgq "$DB" "select count(*) from information_schema.tables where table_schema='public' and table_name <> '_prisma_migrations'" 2>/dev/null || echo 0)"
if [ "${nt:-0}" -gt 0 ]; then chk tables_present PASS "(tables=$nt)"; else chk tables_present REFUSED "(kiorly_marketplace has no tables: B2 copy not done)" 6; fi
pg="$(kx_secret_get postgres)"; pwr="$(jq -r '.kiorly_marketplace_runtime_password // empty' <<<"$pg" 2>/dev/null || true)"
if [ -n "$pwr" ]; then
  lg="$("$DK" exec -i -e PGPASSWORD="$pwr" -e PGCONNECT_TIMEOUT=8 "$PGC" psql -h postgres -U kiorly_marketplace_runtime -d "$DB" -X -A -t -c 'select 1' 2>&1 | head -1 || true)"
  if [ "$lg" = 1 ]; then chk runtime_login PASS "(kiorly_marketplace_runtime connects to $DB)"; else chk runtime_login REFUSED "(runtime role cannot log in: $(printf '%s' "$lg" | cut -c1-60))" 5; fi
else chk runtime_login REFUSED "(postgres bag has no kiorly_marketplace_runtime_password)" 5; fi
if lock_free; then chk no_deploy_running PASS ""; else chk no_deploy_running REFUSED "(host lock held)" 75; fi
if [ "$M" = dry ]; then
  echo "would_write=$ENVF (0600) names: DATABASE_URL SERVICE_ROLE PORT JOBS_ENABLED PAY_OWNER_PORT_REMOTE"
  if [ -n "$fails" ]; then echo "switch_write_env=DRY_NOT_READY blockers=$fails"; else echo "switch_write_env=DRY_READY"; fi
  exit 0
fi
[ -z "$fails" ] || { echo "switch_write_env=REFUSED blockers=$fails"; exit "$code"; }
take_lock
( umask 077; printf 'DATABASE_URL=postgresql://kiorly_marketplace_runtime:%s@postgres:5432/%s\nSERVICE_ROLE=marketplace\nPORT=%s\nJOBS_ENABLED=false\nPAY_OWNER_PORT_REMOTE=true\n' "$pwr" "$DB" "$MPPORT" > "$ENVF.new" && mv "$ENVF.new" "$ENVF" )
mode="$(stat -c %a "$ENVF")"; [ "$mode" = 600 ] || { echo "switch_write_env=FAILED (file mode $mode, expected 600)"; rm -f "$ENVF"; exit 4; }
url="$(sed -n 's/^DATABASE_URL=//p' "$ENVF")"; rest="${url#*://}"; r="${rest%%:*}"; d="${rest##*/}"; d="${d%%\?*}"
[ "$r" = kiorly_marketplace_runtime ] && [ "$d" = "$DB" ] || { echo "switch_write_env=FAILED (the file names role=$r database=$d)"; rm -f "$ENVF"; exit 4; }
names="$(sed -n 's/^\([A-Z_]*\)=.*/\1/p' "$ENVF" | tr '\n' ' ')"
st_put env.state "written_utc=$(date -u '+%Y-%m-%d %H:%M:%S')" "role=$r" "database=$d" "port=$MPPORT"
st_put write-env.pass "gate=PASS" "written_utc=$(date -u '+%Y-%m-%d %H:%M:%S')"
echo "env_file=written mode=$mode role=$r database=$d names: $names"
echo "next: release the pinned image with the marketplace-split profile, then kiorly-test-marketplace-split-switch-verify"
echo "switch_write_env=APPLIED"
