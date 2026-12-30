# B3 switch step `preflight` (READ ONLY, run before `switch-snapshot mode=apply`; runs as `kiorly-test-marketplace-split-switch-verify check=preflight`, no separate document): Q-833, spec `_docs/separation/B3_PREFLIGHT_PROCEDURE_2026-12-31.md` section 4. DRAFT, INERT, TEST only.
# Automated rows (names, words and numbers only; never a URL, a password or a value): 1 host_is_test_host_mode, 2 no_deploy_running, 3 disk_free_root_gib, 4 host_mem_available_mib,
# 5 marketplace_env_file_absent, 6 marketplace_container_state, 7 owner_platform_api_running_on_platform, 14 shared_copy_quiet, and INFO row 19 restore_point.
# NOT automated here (the method is UNVERIFIED, spec PF-2 and PF-3): rows 8 to 13 and 15 to 18. They are printed as `manual_pending` (10 rows, plus `manual_pending_rows` and `row16_subops`) and the window owner records them by hand, so the final line is
# `switch_preflight_automated=PASS|FAIL`, never a bare PASS. This document changes nothing: no state marker, no lock, no stop or start, no write to the database; a failed probe is a FAIL row, never a skipped one.
# Test hooks: KX_MEMINFO (default /proc/meminfo) on top of the lib hooks. Exit: 0 all automated rows PASS, 1 at least one FAIL.
set +e   # a report: every row is evaluated, a failing probe is a row, never an early exit
DISK_MIN_KIB=$((8 * 1024 * 1024))   # more than 8 GiB free on / (the snapshot needs the dump plus two plain dumps)
MEM_MIN_MIB=1024
passed=0; failed=0; blockers=""
row() { # name PASS|FAIL detail
  if [ "$2" = PASS ]; then passed=$((passed+1)); else failed=$((failed+1)); blockers="$blockers${blockers:+,}$1"; fi
  echo "check $1: $2 $3"
}
row host_is_test_host_mode PASS "(KX_ENV=$KX_ENV KX_DB_MODE=$KX_DB_MODE)"
if lock_free; then row no_deploy_running PASS ""; else row no_deploy_running FAIL "(host lock held: a deploy is running)"; fi
dk="$(df -Pk / 2>/dev/null | awk 'NR==2{print $4}')"
if [[ "$dk" =~ ^[0-9]+$ ]]; then
  if [ "$dk" -gt "$DISK_MIN_KIB" ]; then row disk_free_root_gib PASS "(free_gib=$((dk / 1048576)))"; else row disk_free_root_gib FAIL "(free_gib=$((dk / 1048576)) needs more than 8)"; fi
else row disk_free_root_gib FAIL "(unreadable)"; fi
mk="$(sed -n 's/^MemAvailable:[[:space:]]*\([0-9][0-9]*\) kB.*/\1/p' "${KX_MEMINFO:-/proc/meminfo}" 2>/dev/null | head -1)"
if [[ "$mk" =~ ^[0-9]+$ ]]; then
  if [ $((mk / 1024)) -ge "$MEM_MIN_MIB" ]; then row host_mem_available_mib PASS "(mib=$((mk / 1024)))"; else row host_mem_available_mib FAIL "(mib=$((mk / 1024)) needs at least $MEM_MIN_MIB or the recorded Q-019 mitigation)"; fi
else row host_mem_available_mib FAIL "(unreadable)"; fi
if [ -e "$ENVF" ]; then row marketplace_env_file_absent FAIL "(marketplace-split.env exists: not the pre-switch state)"; else row marketplace_env_file_absent PASS ""; fi
st="$(ctr_status)"
case "$st" in
  absent|created|exited) row marketplace_container_state PASS "(state=$st)";;
  *) row marketplace_container_state FAIL "(state=$st: must be absent, created or exited; unreadable is a FAIL)";;
esac
od="$(eff_db "$OWNER")"
case "$od" in
  *"database=$SRC") row owner_platform_api_running_on_platform PASS "($od)";;
  "") row owner_platform_api_running_on_platform FAIL "(the Pay owner database cannot be read)";;
  *) row owner_platform_api_running_on_platform FAIL "($od: the Pay owner must stay on $SRC)";;
esac
# row 14: the shared copy must not move across two reads 10 s apart (informational at this stage, authoritative at `freeze`); a failed read is a FAIL, never "quiet"
w1=""; w2=""
if ! w1="$(src_watermark)"; then row shared_copy_quiet FAIL "(the watermark read failed: quiet cannot be shown)"
elif sleep 10 && ! w2="$(src_watermark)"; then row shared_copy_quiet FAIL "(the second watermark read failed: quiet cannot be shown)"
elif [ "$w1" = "$w2" ]; then row shared_copy_quiet PASS "(watermark ${w1%% *} unchanged over 10 s)"
else row shared_copy_quiet FAIL "(watermark moved: a writer is still active on the shared copy)"; fi
echo "info restore_point: snapshot_ok=$([ -e "$SW/snapshot.ok" ] && echo present || echo absent) (INFO only: the snapshot is B3 step 1)"
echo "manual_pending_rows=8,9,10,11,12,13,15,16,17,18"
echo "manual_pending=bag_key_kiorly_marketplace_runtime_password,runtime_role_login,rolecheck_all,b2_verify_all,restore_verify_pass,edge_default_and_serve_flags,pay_owner_port_served,pay_owner_op,pay_owner_pair_secret,flag_snapshot_fresh"
echo "row16_subops=getIntent,createIntent,refund,release,capture,hold,requestPayout,createPayLink"
echo "manual_pending_note=10 rows, record by hand (spec section 4); they are not counted in passed or total"
total=$((passed + failed))
if [ "$failed" = 0 ]; then echo "switch_preflight_automated=PASS passed=$passed failed=0 total=$total blockers=none"; exit 0; fi
echo "switch_preflight_automated=FAIL passed=$passed failed=$failed total=$total blockers=$blockers"; exit 1
