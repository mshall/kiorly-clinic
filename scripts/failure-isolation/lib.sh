#!/usr/bin/env bash
# AH-F1 failure-isolation harness: shared library (SOURCE it, do not run it). Evidence label: BUILT (never executed against TEST).
# Contract for every experiment script that sources this file:
#   * default is DRY-RUN: prints exactly what it would do, touches nothing;
#   * a real run needs BOTH --execute AND a lock/marker file (see fi_guard); anything missing = refuse, exit 3;
#   * TEST host only, synthetic DRILL- data only, container-level faults only (stop/pause), never CI, never production.
set -euo pipefail

FI_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FI_EXECUTE=0
FI_RUN_ID="${FI_RUN_ID:-}"
FI_LOCK_FILE="${FI_LOCK_FILE:-}"
FI_ARGS=()
FI_LOCK_MAX_AGE_MIN=35        # lock marker must have been refreshed (heartbeat) within this many minutes
FI_BAD_URL_RE='(prod|huawei|live|pilot|kiorly\.com|clinic\.kiorly)'

fi_die()  { echo "[fi] REFUSED: $*" >&2; exit 3; }
fi_log()  { local m; m="[fi] $(date -u +%FT%TZ) $*"; echo "$m"; if [ "$FI_EXECUTE" = 1 ] && [ -n "${FI_OUT:-}" ]; then echo "$m" >> "$FI_OUT/timeline.log"; fi; }
fi_dry()  { echo "[dry-run] would: $*"; }

# fi_parse_args "$@": sets FI_EXECUTE, FI_RUN_ID, FI_LOCK_FILE; leftovers in FI_ARGS.
fi_parse_args() {
  FI_ARGS=()
  while [ $# -gt 0 ]; do
    case "$1" in
      --execute) FI_EXECUTE=1; shift ;;
      --run-id) FI_RUN_ID="${2:?--run-id needs a value}"; shift 2 ;;
      --lock-file) FI_LOCK_FILE="${2:?--lock-file needs a path}"; shift 2 ;;
      *) FI_ARGS+=("$1"); shift ;;
    esac
  done
  FI_RUN_ID="${FI_RUN_ID:-dry}"
  case "$FI_RUN_ID" in *[!a-zA-Z0-9-]*) fi_die "run id may only contain letters, digits and dashes" ;; esac
  FI_RUN_ID="${FI_RUN_ID#fi-}"
}

# fi_marker_value <key>: value of "key=..." in the marker/lock file.
fi_marker_value() { tr ' ' '\n' < "$FI_LOCK_FILE" | sed -n "s/^$1=//p" | head -1; }

# fi_guard <kind> : kind is s3-lock (G, H, L), deploy-slot (K) or none (I, J: observation or local only).
# Dry-run never fails here (it only prints what a real run would require).
fi_guard() {
  local kind="$1"
  FI_KIND="$kind"
  if [ "$FI_EXECUTE" != 1 ]; then
    echo "[dry-run] DRY-RUN (default). A real run needs --execute --run-id <id> --lock-file <marker>; marker kind=$kind. Nothing below is executed."
    return 0
  fi
  [ -z "${CI:-}${GITHUB_ACTIONS:-}" ] || fi_die "never run from CI"
  [ "$FI_RUN_ID" != dry ] || fi_die "--run-id is required with --execute"
  [ -n "$FI_LOCK_FILE" ] || fi_die "--execute needs --lock-file <marker> (open one with fi-window.sh open, after the mailbox approval)"
  [ -f "$FI_LOCK_FILE" ] || fi_die "lock/marker file not found: $FI_LOCK_FILE"
  [ "$(fi_marker_value kind)" = "$kind" ] || fi_die "marker kind must be '$kind' for this experiment"
  [ "$(fi_marker_value run)" = "fi-$FI_RUN_ID" ] || fi_die "marker run id does not match --run-id fi-$FI_RUN_ID"
  [ "${FI_ENV_LABEL:-}" = TEST ] && [ "${FI_ACK_TEST_ONLY:-}" = yes ] || fi_die "set FI_ENV_LABEL=TEST and FI_ACK_TEST_ONLY=yes (TEST host, synthetic DRILL- data only)"
  if [ "$kind" = s3-lock ]; then
    local age_min; age_min=$(( ( $(date +%s) - $(stat -c %Y "$FI_LOCK_FILE" 2>/dev/null || stat -f %m "$FI_LOCK_FILE") ) / 60 ))
    [ "$age_min" -le "$FI_LOCK_MAX_AGE_MIN" ] || fi_die "lock marker is $age_min min old (limit $FI_LOCK_MAX_AGE_MIN): heartbeat missed, the S3 lock may be stale"
  fi
  if [ -n "${FI_BASE_URL:-}" ]; then
    echo "$FI_BASE_URL" | grep -Eqi "$FI_BAD_URL_RE" && fi_die "FI_BASE_URL looks like a non-TEST environment"
  fi
  local root; root="$(git rev-parse --show-toplevel 2>/dev/null || true)"
  FI_OUT="${FI_EVIDENCE_DIR:-$HOME/kiorly-fi-evidence}/$FI_RUN_ID"
  if [ -n "$root" ]; then case "$FI_OUT/" in "$root"/*) fi_die "evidence dir must be outside the repo" ;; esac; fi
  mkdir -p "$FI_OUT"; : > "$FI_OUT/probes.tsv"
  export FI_OUT FI_GUARDED=1   # FI_GUARDED tells the node helpers that the --execute and marker checks passed
}

# fi_need_remote: execute mode needs a host executor (reference: ssm-exec.sh). Reads the script on stdin.
fi_need_remote() { [ "$FI_EXECUTE" != 1 ] || { [ -n "${FI_REMOTE_EXEC:-}" ] || fi_die "FI_REMOTE_EXEC (e.g. $FI_DIR/ssm-exec.sh) is required"; }; }

# fi_remote <label> <script-text>: run a script on the TEST host. Dry-run prints it.
fi_remote() {
  local label="$1" script="$2"
  if [ "$FI_EXECUTE" != 1 ]; then echo "[dry-run] host step: $label"; printf '%s\n' "$script" | cut -c1-170 | sed 's/^/    | /'; return 0; fi
  fi_need_remote
  fi_log "host step: $label"
  printf '%s\n' "$script" | $FI_REMOTE_EXEC | tee -a "$FI_OUT/host-$label.log"
}

# Host-side helper text, prepended to host scripts. Resolves containers by compose label, never by guessed name.
FI_CTR_FN='ctr() { docker ps -q -f label=com.docker.compose.project=kx-test -f label=com.docker.compose.service="$1"; }
ctra() { docker ps -aq -f label=com.docker.compose.project=kx-test -f label=com.docker.compose.service="$1"; }'

# fi_probe <phase> <name> <url> <expect-regex|RECORD> [header-file] [method]
# Appends: ts, phase, name, status, seconds, expected, ok(OK|FAIL|RECORD). Header file is passed to curl, never printed.
fi_probe() {
  local phase="$1" name="$2" url="$3" expect="$4" hf="${5:-}" method="${6:-GET}"
  if [ "$FI_EXECUTE" != 1 ]; then fi_dry "probe [$phase] $name $method <url> expect=$expect"; return 0; fi
  local out code secs ok
  local args=(-sS -o /dev/null -w '%{http_code} %{time_total}' --max-time 10 -X "$method")
  [ -z "$hf" ] || args+=(-H "@$hf")
  out="$(curl "${args[@]}" "$url" 2>/dev/null || echo '000 10')"
  code="${out%% *}"; secs="${out##* }"
  if [ "$expect" = RECORD ]; then ok=RECORD; elif echo "$code" | grep -Eq "$expect"; then ok=OK; else ok=FAIL; fi
  printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$(date -u +%FT%TZ)" "$phase" "$name" "$code" "$secs" "$expect" "$ok" >> "$FI_OUT/probes.tsv"
  fi_log "probe [$phase] $name -> $code ${secs}s ($ok)"
}

# fi_p95 <phase> <name>: p95 latency (seconds) of recorded probes, empty when none.
fi_p95() {
  awk -F'\t' -v p="$1" -v n="$2" '$2==p && $3==n && $4 ~ /^2/ {print $5}' "$FI_OUT/probes.tsv" | sort -n | awk '{a[NR]=$1} END{ if(NR){i=int(NR*0.95); if(i<1)i=1; print a[i]} }'
}

# fi_sleep_min <minutes>: dry-run never sleeps. FI_SECS_PER_MIN (default 60) exists only for the local tests.
fi_sleep_min() { if [ "$FI_EXECUTE" != 1 ]; then fi_dry "wait $1 min"; else sleep $(( $1 * ${FI_SECS_PER_MIN:-60} )); fi; }

# fi_abort_check: host-side common abort criteria (disk < 6 GiB, available memory < 300 MB, swapping, restart loop, non-DRILL identity).
# Prints OK or ABORT:<reason> via host; the caller reverts on ABORT. DRILL identity check counts non-DRILL user markers only by number, never content.
fi_abort_check() {
  local script='avail=$(free -m | awk "/^Mem:/{print \$7}"); free_gib=$(df -BG --output=avail / | tail -1 | tr -dc 0-9)
swap=$(free -m | awk "/^Swap:/{print \$3}")
[ "${avail:-0}" -ge 300 ] || { echo "ABORT:memory ${avail}MB"; exit 0; }
[ "${free_gib:-0}" -ge 6 ] || { echo "ABORT:disk ${free_gib}GiB"; exit 0; }
[ "${swap:-0}" -le 200 ] || { echo "ABORT:swapping ${swap}MB"; exit 0; }
for id in $(docker ps -q -f label=com.docker.compose.project=kx-test); do
  rc=$(docker inspect -f "{{.RestartCount}}" "$id"); [ "$rc" -le 2 ] || { echo "ABORT:restart-loop"; exit 0; }
done
echo OK'
  if [ "$FI_EXECUTE" != 1 ]; then fi_remote abort-check "$script"; return 0; fi
  local r; r="$(printf '%s\n' "$script" | $FI_REMOTE_EXEC | tail -1)"
  fi_log "abort-check: $r"
  case "$r" in OK*) return 0 ;; *) echo "$r" > "$FI_OUT/abort.txt"; return 1 ;; esac
}

# fi_revert: containers-only host revert (the dead-man timer runs the full one: containers, flock unit, S3 lock if ours).
fi_revert() { fi_remote revert "/usr/local/lib/kx/fi-revert.sh $FI_RUN_ID --containers-only"; }

# fi_snapshot <tag>: docker ps/stats/free/df snapshot (no env values, no logs).
fi_snapshot() {
  fi_remote "snapshot-$1" "docker ps --format '{{.Label \"com.docker.compose.service\"}} {{.Status}}' | sort
docker stats --no-stream --format '{{.Name}} {{.CPUPerc}} {{.MemUsage}}'
free -m; df -h /"
}

# fi_recovery_verify: runbook section 4. Fails the run (exit 4) when the service set or health differs from T0.
fi_recovery_verify() {
  local script='set -u
now=$(docker ps --format "{{.Label \"com.docker.compose.service\"}}" | sort)
echo "SERVICES_NOW:"; echo "$now"
unh=$(docker ps -f health=unhealthy -q | wc -l); echo "UNHEALTHY:$unh"
curl -fsS --max-time 5 http://127.0.0.1:80/__health >/dev/null && echo EDGE_OK || echo EDGE_BAD
left=$(docker ps -aq -f name=kx-fi- | wc -l); units=$(systemctl list-units --all --no-legend "kx-fi-*" 2>/dev/null | grep -v kx-fi-revert | wc -l)
echo "LEFTOVER_CONTAINERS:$left"; echo "LEFTOVER_UNITS:$units"'
  fi_remote recovery-verify "$script"
  if [ "$FI_EXECUTE" = 1 ]; then
    local f="$FI_OUT/host-recovery-verify.log"
    grep -q '^UNHEALTHY:0' "$f" && grep -q '^EDGE_OK' "$f" && grep -q '^LEFTOVER_CONTAINERS:0' "$f" || { fi_log "RECOVERY VERIFY FAILED"; return 4; }
    if [ -f "$FI_OUT/services-t0.txt" ]; then
      awk '/^SERVICES_NOW:/{f=1;next} /^UNHEALTHY/{f=0} f' "$f" | sort | diff -q - "$FI_OUT/services-t0.txt" >/dev/null || { fi_log "service set differs from T0"; return 4; }
    fi
  fi
}

# fi_t0_services: record the running service set before any injection.
fi_t0_services() {
  if [ "$FI_EXECUTE" != 1 ]; then fi_remote t0-services 'docker ps --format "{{.Label \"com.docker.compose.service\"}}" | sort'; return 0; fi
  printf '%s\n' 'docker ps --format "{{.Label \"com.docker.compose.service\"}}" | sort' | $FI_REMOTE_EXEC | sort > "$FI_OUT/services-t0.txt"
  fi_log "T0 services: $(tr '\n' ' ' < "$FI_OUT/services-t0.txt")"
}

# fi_verdict <scenario>: writes AH-F1-<scenario>-<date>.json via verdict.mjs.
fi_verdict() {
  if [ "$FI_EXECUTE" != 1 ]; then fi_dry "write verdict AH-F1-$1-<date>.json (label BUILT in dry-run, DEPLOYED_TEST only after a real run)"; return 0; fi
  node "$FI_DIR/verdict.mjs" "$FI_OUT/probes.tsv" "$1" "$FI_OUT" "${FI_RECOVERY_RC:-0}"
}

# fi_heartbeat_maybe: refresh the S3 lock when the last heartbeat is older than 12 min (stale threshold is 40 min).
fi_heartbeat_maybe() {
  [ "$FI_EXECUTE" = 1 ] || return 0
  local now last; now=$(date +%s); last=$(cat "$FI_OUT/.hb" 2>/dev/null || echo 0)
  if [ $(( now - last )) -ge $(( 12 * ${FI_SECS_PER_MIN:-60} )) ]; then
    "$FI_DIR/fi-window.sh" heartbeat --execute --run-id "$FI_RUN_ID" --lock-file "$FI_LOCK_FILE" && echo "$now" > "$FI_OUT/.hb"
  fi
}

# fi_fault_cycle <mode stop|pause> <minutes> <offsets-csv> <services...>
# inject -> probe rounds at offsets (needs fi_exp_probe <tag>) -> revert -> recovery. The dead-man timer must already be armed by fi-window.sh open.
fi_fault_cycle() {
  local mode="$1" minutes="$2" offsets="$3"; shift 3
  local svcs=("$@") inj
  [ "$mode" = stop ] && inj='docker stop -t 30' || inj='docker pause'
  local script="$FI_CTR_FN
mkdir -p /run/kx-fi; : > /run/kx-fi/$FI_RUN_ID.svcs
for s in ${svcs[*]}; do
  id=\$(ctr \$s); [ -n \"\$id\" ] || { echo \"SKIP \$s not running\"; continue; }
  echo \$s >> /run/kx-fi/$FI_RUN_ID.svcs; $inj \$id && echo \"INJECTED $mode \$s\"
done"
  fi_log "INJECT $mode on: ${svcs[*]} for $minutes min (UTC marker for the timeline)"
  fi_remote "inject-$mode" "$script"
  local last=0 o rc=0
  for o in ${offsets//,/ }; do
    [ "$o" -le "$minutes" ] || continue
    fi_sleep_min $(( o - last )); last=$o
    fi_heartbeat_maybe
    fi_abort_check || { fi_log "ABORT criterion met, reverting now"; fi_revert; return 5; }
    fi_exp_probe "$mode-T+$o"
  done
  [ "$minutes" -le "$last" ] || fi_sleep_min $(( minutes - last ))
  fi_log "REVERT $mode"
  fi_revert
  fi_exp_after_revert "$mode" || rc=$?
  return $rc
}

# fi_row <phase> <name> <status> <expected> <OK|FAIL|RECORD>: append a computed (non-HTTP) result row.
fi_row() {
  [ "$FI_EXECUTE" = 1 ] || { fi_dry "record row [$1] $2 = $3 (expected $4)"; return 0; }
  printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$(date -u +%FT%TZ)" "$1" "$2" "$3" "0" "$4" "$5" >> "$FI_OUT/probes.tsv"
  fi_log "row [$1] $2 = $3 ($5)"
}

# fi_wait_healthy <service...>: host-side wait (<= 150 s) until each labelled container is healthy (or running when it has no healthcheck).
fi_wait_healthy() {
  fi_remote wait-healthy "$FI_CTR_FN
for s in $*; do ok=0
  for i in \$(seq 1 30); do id=\$(ctr \$s); [ -n \"\$id\" ] && st=\$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' \$id) || st=none
    case \$st in healthy|running) ok=1; break ;; esac; sleep 5; done
  echo \"\$s healthy=\$ok\"
done"
  if [ "$FI_EXECUTE" = 1 ] && grep -q 'healthy=0' "$FI_OUT/host-wait-healthy.log"; then fi_log "service did not become healthy"; return 4; fi
}

# fi_core_samples <phase> <n> <name=url...>: n sequential latency samples per core URL (expect 200). Header file optional via FI_CORE_HEADER_FILE.
fi_core_samples() {
  local phase="$1" n="$2"; shift 2
  local nu u i
  for nu in "$@"; do
    for i in $(seq 1 "$n"); do fi_probe "$phase" "${nu%%=*}" "${nu#*=}" '^200$' "${FI_CORE_HEADER_FILE:-}"; done
  done
}

# fi_core_p95_check <baseline-phase> <phase> <name...>: FAIL when p95(phase) > p95(baseline) * (1+FI_P95_TOL) + 0.05 s.
fi_core_p95_check() {
  local b="$1" p="$2"; shift 2
  [ "$FI_EXECUTE" = 1 ] || { fi_dry "compare core p95 [$p] against [$b] (tolerance ${FI_P95_TOL:-0.5} + 50 ms)"; return 0; }
  local n pb pp lim
  for n in "$@"; do
    pb="$(fi_p95 "$b" "$n")"; pp="$(fi_p95 "$p" "$n")"
    [ -n "$pb" ] && [ -n "$pp" ] || { fi_row "$p" "p95:$n" "no-data" "p95<=baseline*tol" FAIL; continue; }
    lim="$(awk -v b="$pb" -v t="${FI_P95_TOL:-0.5}" 'BEGIN{printf "%.3f", b*(1+t)+0.05}')"
    if awk -v p="$pp" -v l="$lim" 'BEGIN{exit !(p<=l)}'; then fi_row "$p" "p95:$n" "${pp}s<=${lim}s" "p95<=baseline*tol" OK; else fi_row "$p" "p95:$n" "${pp}s>${lim}s" "p95<=baseline*tol" FAIL; fi
  done
}

# fi_finish <scenario>: recovery verification, verdict, recovery-ok marker (needed by fi-window.sh close).
fi_finish() {
  local rc=0
  fi_recovery_verify || rc=$?
  FI_RECOVERY_RC=$rc; export FI_RECOVERY_RC
  fi_verdict "$1" || true
  if [ "$FI_EXECUTE" = 1 ] && [ "$rc" = 0 ]; then date -u +%FT%TZ > "$FI_OUT/recovery-ok"; fi
  [ "$FI_EXECUTE" != 1 ] || fi_log "NEXT: fi-window.sh close --run-id $FI_RUN_ID --lock-file $FI_LOCK_FILE   (use --abort if recovery failed)"
  return $rc
}
