T="{{tag}}"
[[ "$T" =~ ^[0-9a-f]{8}-provider-migrate$ ]] || { echo "refused: tag form"; exit 2; }
# W554 `switch-preflight` (READ ONLY): every precondition of the switch window as ONE table of PASS / FAIL rows, with the measured detail. It writes nothing on the host except two 0600 temp files that are deleted on
# exit, starts and stops no container (one-shot probes run from the Provider image and end), and pulls the migrate image only to run the dry delta (removed again when it was not there before).
# It is the gate in front of the window: every row must be PASS before `freeze`. The restore point is taken INSIDE the window (the snapshot document) and is only shown here.
set +e   # a report: every row is evaluated, a failing probe is a FAIL row, never an early exit
echo "switch_preflight tag=$T"
printf '%-36s %-5s %s\n' CHECK RESULT DETAIL
row host_is_test_host_mode PASS "KX_ENV=test db_mode=host"
if lock_free; then row no_deploy_running PASS "host deploy lock free"; else row no_deploy_running FAIL "host deploy lock is held"; fi
fk="$(df -Pk / | awk 'NR==2{print $4}')"; fg="$(awk -v k="$fk" 'BEGIN{printf "%.1f", k/1048576}')"
if [ "$fk" -gt 8388608 ]; then row disk_free_root_gib PASS "$fg GiB free on / (needs more than 8)"; else row disk_free_root_gib FAIL "$fg GiB free on / (needs more than 8)"; fi
row host_load INFO "$(cut -d' ' -f1-3 /proc/loadavg)"
st="$(ctr_status)"
if [ "$st" = running ]; then row provider_running_on_platform PASS "container running"; else row provider_running_on_platform INFO "container is $st (the pay owner and flag probes need the container to exist)"; fi
if [ -e "$ENVF" ]; then row provider_env_file_absent FAIL "provider-database.env already exists (already switched, or a rollback is not finished)"; else row provider_env_file_absent PASS "pre-switch state"; fi
ed=""; [ "$st" = running ] && ed="$(eff_db "$PROVIDER")"
case "$ed" in *"database=platform") row provider_effective_database PASS "$ed";; "") row provider_effective_database INFO "not running";; *) row provider_effective_database FAIL "$ed (expected database=platform before the switch)";; esac
# --- credentials of the new roles ---
pg="$(kx_secret_get postgres)"
for k in kiorly_provider_runtime_password kiorly_provider_migrator_password; do
  if [ -n "$(jq -r --arg k "$k" '.[$k] // empty' <<<"$pg" 2>/dev/null || true)" ]; then row "bag_key_$k" PASS "present (value not read out)"; else row "bag_key_$k" FAIL "missing in the postgres bag"; fi
done
pwr="$(jq -r '.kiorly_provider_runtime_password // empty' <<<"$pg" 2>/dev/null || true)"
if [ -n "$pwr" ]; then
  lg="$("$DK" exec -i -e PGPASSWORD="$pwr" -e PGCONNECT_TIMEOUT=8 "$PGC" psql -h postgres -U kiorly_provider_runtime -d kiorly_provider -X -A -t -c 'select 1' 2>&1 | head -1 || true)"
  [ "$lg" = 1 ] && row runtime_role_login PASS "kiorly_provider_runtime connects to kiorly_provider" || row runtime_role_login FAIL "$(printf '%s' "$lg" | cut -c1-80)"
else row runtime_role_login FAIL "no runtime password key"; fi
# --- helper ---
H="$(mkt)"; printf '%s' '@@HELPER_B64@@' | base64 -d > "$H"
if [ "$(sha256sum "$H" | awk '{print $1}')" = "@@HELPER_SHA@@" ]; then row helper_hash PASS "embedded helper equals the reviewed constant"; else row helper_hash FAIL "embedded helper differs from the reviewed constant"; fi
for pm in deferred remote; do
  ho="$(bash "$H" --check --pay-owner "$pm" --out /dev/null 2>&1 | tr '\n' ' ' | cut -c1-300 || true)"
  case "$ho" in *DATABASE_URL*) row "helper_check_$pm" PASS "names: $ho";; *) row "helper_check_$pm" FAIL "$ho";; esac
done
# --- roles: the whole negative matrix as the real roles ---
RC="$(mkt)"; cat > "$RC" <<'__W554_ROLECHECK__'
@@ROLECHECK@@
__W554_ROLECHECK__
ro="$(bash "$RC" 2>&1 || true)"; sm="$(printf '%s\n' "$ro" | grep '^SUMMARY' | tail -1)"
if printf '%s' "$sm" | grep -q 'failures=0 ' && printf '%s' "$sm" | grep -q 'grants_checked=[1-9]'; then row rolecheck_all PASS "$sm"; else row rolecheck_all FAIL "${sm:-no summary: $(printf '%s' "$ro" | tail -1 | cut -c1-120)}"; fi
# --- final delta, dry: the real tool from the hash-checked migrate image, plan only ---
had="$("$DK" image ls 2>/dev/null | awk -v t="$T" 'NR>1 && $2==t{print "yes"; exit}')"
DD="$(mkt)"; cat > "$DD" <<'__W554_DELTA__'
@@DELTA_DRY@@
__W554_DELTA__
do_="$(bash "$DD" 2>&1 || true)"
sh="$(printf '%s\n' "$do_" | grep -c '^script_hashes=match' || true)"; cx="$(printf '%s\n' "$do_" | grep -o 'copy_exit=[0-9]*' | tail -1)"; vx="$(printf '%s\n' "$do_" | grep -o 'verify_exit=[0-9]*' | tail -1)"
cs="$(printf '%s\n' "$do_" | grep -o '"status":"[A-Z_]*"' | head -1)"; cf="$(printf '%s\n' "$do_" | grep -c 'conflict' || true)"
if [ "$sh" = 1 ] && [ "$cx" = copy_exit=0 ] && { [ "$cs" = '"status":"PLANNED"' ] || [ "$cs" = '"status":"UP_TO_DATE"' ]; } && [ "$cf" = 0 ]; then
  row delta_dry PASS "script_hashes=match $cx copy_status=${cs#*:} conflicts=none (verify: $vx is expected to differ from 0 until the delta is applied)"
else row delta_dry FAIL "script_hashes_match=$sh ${cx:-copy_exit=?} copy_status=${cs:-none} conflict_lines=$cf $(printf '%s\n' "$do_" | grep -E '^refused' | head -1)"; fi
[ "$had" = yes ] || "$DK" image rm "$KX_REGISTRY_URL/platform:$T" >/dev/null 2>&1 || true
# --- flag snapshot of the Provider on its own credentials, read from the Provider image ---
fo="$(flag_probe 2>&1 || true)"
if printf '%s' "$fo" | grep -q 'cacheState=FRESH'; then row flag_snapshot_fresh PASS "$(printf '%s' "$fo" | grep -o 'cacheState=[A-Z_]*' | head -1) $(printf '%s' "$fo" | grep -o 'refresh_ms=[0-9]*' | head -1)"; else row flag_snapshot_fresh FAIL "$(printf '%s' "$fo" | tail -1 | cut -c1-140)"; fi
# --- Pay owner: the pair secret and the port answers (eight operations, signed from the Provider image) ---
if pair_secret_ok; then row pay_owner_pair_secret PASS "SEPARATION_PORT_SECRET present, 32+ characters (not printed)"; else row pay_owner_pair_secret FAIL "missing or shorter than 32 characters in the platform env file"; fi
po="$(pay_port_check 2>&1 || true)"
served="$(printf '%s\n' "$po" | grep -o '^served=[a-z]*' | head -1)"
if [ "$served" = served=yes ]; then row pay_owner_port_served PASS "the Marketplace serves the pay-owner port ($served)"; else row pay_owner_port_served FAIL "$(printf '%s\n' "$po" | grep -E '^served=|reason' | head -1 | cut -c1-160)"; fi
for op in getIntent createIntent refund release capture hold requestPayout createPayLink; do
  l="$(printf '%s\n' "$po" | grep "^op=$op " | head -1)"
  case "$l" in *" PASS") row "pay_owner_op.$op" PASS "${l#op=$op }";; "") row "pay_owner_op.$op" FAIL "no answer recorded";; *) row "pay_owner_op.$op" FAIL "${l#op=$op }";; esac
done
row restore_point INFO "$([ -e "$SW/snapshot.ok" ] && echo "marker present: $(st_get snapshot.ok verified_utc)" || echo 'none yet (the snapshot document is the first step INSIDE the window)')"
echo "switch_preflight=$([ "$NF" = 0 ] && echo PASS || echo FAIL) passed=$((NT-NF)) failed=$NF total=$NT blockers=${BLOCK:- none}"
