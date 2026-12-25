M="{{mode}}"; P="{{payOwner}}"
case "$M" in dry|apply) ;; *) echo "refused: unknown mode"; exit 2;; esac
case "$P" in remote|deferred) ;; *) echo "refused: payOwner must be remote or deferred (an explicit choice, there is no default)"; exit 2;; esac
# W554 switch step `write-env`: creates /opt/kx/env/provider-database.env, the optional second env file of the Provider (compose): the RUNTIME role of kiorly_provider (never the old login), the signed flag snapshot
# consumer variables and, with payOwner=remote, PAY_OWNER_PORT_REMOTE=true plus the Pay owner peer URL (the pair secret already sits in platform.env and is never copied). The file is written by the reviewed helper,
# embedded here byte for byte and sha256-checked, atomically (temp file then rename), mode 0600. dry = every check and the helper --check, nothing written.
# It does NOT start the Provider: the release step does, with the file present (the compose file reads it, the rollback is `remove-env` plus the same release).
# Refusals (apply; dry prints the same blockers): 7 file already exists, 8 Provider running, 9 no freeze of this switch, 10 delta gate marker missing/stale/older than the freeze, 5 credential or helper problem,
# 11 flag snapshot not FRESH, 12 Pay owner port not answering on all eight operations (remote), 75 a deploy holds the host lock.
MARKER_MAX_AGE_S=3600
fails=""; code=0
chk() { # name PASS|REFUSED detail exitcode
  if [ "$2" = PASS ]; then echo "check $1: PASS $3"; else echo "check $1: REFUSED $3"; fails="$fails $1"; [ "$code" != 0 ] || code="$4"; fi
}
echo "mode=$M pay_owner=$P provider_container=$(ctr_status)"
if [ -e "$ENVF" ]; then chk env_file_absent REFUSED "(provider-database.env already exists: remove-env first)" 7; else chk env_file_absent PASS ""; fi
if ctr_up; then chk provider_stopped REFUSED "(the Provider is running: freeze first)" 8; else chk provider_stopped PASS "(status=$(ctr_status))"; fi
fz="$(st_get freeze.state freeze_utc)"; fctx="$(st_get freeze.state context)"
if [ "$fctx" = switch ] && [[ "$fz" =~ $re_ts ]]; then chk freeze_recorded PASS "(freeze_utc=$fz)"; else chk freeze_recorded REFUSED "(no freeze.state of this switch: run the freeze first)" 9; fi
dg="$(st_get delta-final.pass gate)"; da="$(st_get delta-final.pass asof_utc)"; dw="$(st_get delta-final.pass written_utc)"
if [ "$dg" = PASS ] && [[ "$da" =~ $re_ts ]] && [[ "$fz" =~ $re_ts ]] && [[ "$da" > "$fz" ]]; then
  age=$(( $(date -u +%s) - $(epoch "$dw") ))
  if [ "$age" -le "$MARKER_MAX_AGE_S" ]; then chk delta_gate PASS "(delta_gate=PASS asof_utc=$da age_s=$age, later than the freeze)"; else chk delta_gate REFUSED "(marker is ${age}s old, limit ${MARKER_MAX_AGE_S}s: run delta mode=final again)" 10; fi
else chk delta_gate REFUSED "(no final delta with delta_gate=PASS after the freeze: marker gate=${dg:-none} asof=${da:-none})" 10; fi
S="$(mkt)"; printf '%s' '@@HELPER_B64@@' | base64 -d > "$S"
if [ "$(sha256sum "$S" | awk '{print $1}')" = "@@HELPER_SHA@@" ]; then chk helper_hash PASS "(sha256 equals the reviewed constant)"; else chk helper_hash REFUSED "(helper differs from the reviewed constant)" 5; fi
pg="$(kx_secret_get postgres)"; pwr="$(jq -r '.kiorly_provider_runtime_password // empty' <<<"$pg" 2>/dev/null || true)"
if [ -n "$pwr" ]; then
  lg="$("$DK" exec -i -e PGPASSWORD="$pwr" -e PGCONNECT_TIMEOUT=8 "$PGC" psql -h postgres -U kiorly_provider_runtime -d kiorly_provider -X -A -t -c 'select 1' 2>&1 | head -1 || true)"
  if [ "$lg" = 1 ]; then chk runtime_login PASS "(kiorly_provider_runtime connects to kiorly_provider)"; else chk runtime_login REFUSED "(the runtime role cannot log in: $(printf '%s' "$lg" | cut -c1-60))" 5; fi
else chk runtime_login REFUSED "(postgres bag has no kiorly_provider_runtime_password)" 5; fi
if lock_free; then chk no_deploy_running PASS ""; else chk no_deploy_running REFUSED "(host lock held)" 75; fi
fo="$(flag_probe 2>&1 || true)"; if printf '%s' "$fo" | grep -q 'cacheState=FRESH'; then chk flag_snapshot PASS "($(printf '%s' "$fo" | grep -o 'cacheState=[A-Z_]*' | head -1))"; else chk flag_snapshot REFUSED "(not FRESH: $(printf '%s' "$fo" | tail -1 | cut -c1-120))" 11; fi
if [ "$P" = remote ]; then
  po="$(pay_port_check 2>&1 || true)"; printf '%s\n' "$po" | sed 's/^/    /'
  if printf '%s' "$po" | grep -q '^served=yes ops=8 answering=8$'; then chk pay_owner_port PASS "(8 of 8 operations answer)"; else chk pay_owner_port REFUSED "(the Pay owner port does not answer on all eight operations)" 12; fi
else chk pay_owner_port PASS "(deferred: money paths answer 503 PAY_LEDGER_NOT_OWNED_HERE until the mode is remote; recorded)"; fi
if [ "$M" = dry ]; then
  printf '%s' "$(bash "$S" --check --pay-owner "$P" --out /dev/null 2>&1 | tr '\n' ' ' | cut -c1-400)" | sed 's/^/helper_check_names: /'; echo
  if [ -n "$fails" ]; then echo "switch_write_env=DRY_NOT_READY blockers=$fails"; else echo "switch_write_env=DRY_READY"; fi
  exit 0
fi
[ -z "$fails" ] || { echo "switch_write_env=REFUSED blockers=$fails"; exit "$code"; }
take_lock
bash "$S" --pay-owner "$P" --out "$ENVF"
mode="$(stat -c %a "$ENVF")"; [ "$mode" = 600 ] || { echo "switch_write_env=FAILED (file mode $mode, expected 600)"; rm -f "$ENVF"; exit 4; }
names="$(sed -n 's/^\([A-Z_]*\)=.*/\1/p' "$ENVF" | tr '\n' ' ')"
url="$(sed -n 's/^DATABASE_URL=//p' "$ENVF")"; rest="${url#*://}"; r="${rest%%:*}"; d="${rest##*/}"; d="${d%%\?*}"
[ "$r" = kiorly_provider_runtime ] && [ "$d" = kiorly_provider ] || { echo "switch_write_env=FAILED (the file names role=$r database=$d)"; rm -f "$ENVF"; exit 4; }
st_put env.state "written_utc=$(date -u '+%Y-%m-%d %H:%M:%S')" "pay_owner=$P" "role=$r" "database=$d" "helper_sha256=@@HELPER_SHA@@"
echo "env_file=written mode=$mode role=$r database=$d pay_owner=$P names: $names"
echo "next: release the pinned Provider image (the release recreates and starts the container with the file present), then kiorly-test-provider-split-switch-verify"
echo "switch_write_env=APPLIED"
