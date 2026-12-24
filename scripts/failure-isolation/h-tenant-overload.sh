#!/usr/bin/env bash
# AH-F1 experiment H: tenant overload isolation (measurement only; capacity numbers belong to AH-F2). DRY-RUN by default;
# real run needs --execute --run-id ID --lock-file MARKER (kind=s3-lock; window 25 min; no container fault, so no dead-man revert is needed, but the lock still blocks deploys).
#
# Hypothesis: synthetic tenant DRILL-ORG-A ramping 5 -> 10 -> 20 rps (3 min each) against slot search and a booking-hold endpoint
#   does not degrade tenant DRILL-ORG-B (canary, constant 1 rps): B errors = 0, B p95 <= 1.5x baseline; A beyond its limit gets 429 with Retry-After
#   (per-tenant limit is the TARGET, not found in code read: UNVERIFIED). The shared DB pool / event loop / outbox are the suspects, not claimed.
# Blast radius: load only (no fault). Host memory is checked between steps (stop below 400 MB available). Load runs on the runner, never on the host.
# Stop at the FIRST of: B p95 > 2x baseline, any B 5xx or error, A reaching 20 rps (normal end), host available memory < 400 MB, abort criteria (lib.sh).
# Inputs (env, never committed): FI_H_A_URL (A slot search), FI_H_A_HOLD_URL (A booking hold, POST), FI_H_B_URL (B read), header files FI_H_A_HEADER_FILE / FI_H_B_HEADER_FILE
#   (DRILL- users), optional FI_H_A_BODY_FILE (JSON with {{n}} for unique DRILL- slot refs), FI_DB_CONN_COUNT_CMD and FI_OUTBOX_COUNT_CMD (host READ-ONLY commands printing one integer each),
#   FI_H_STEP_SECONDS (default 180), FI_REMOTE_EXEC, FI_ENV_LABEL=TEST, FI_ACK_TEST_ONLY=yes.
# Rollback: none needed (no state change); Ctrl-C ends the load. Evidence: per-step JSON + probes.tsv rows; DB connections and outbox lag counts (counts only).
# Evidence label: BUILT (never executed).
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
fi_parse_args "$@"; fi_guard s3-lock; fi_need_remote
SECS="${FI_H_STEP_SECONDS:-180}"; STEPS="${FI_H_STEPS:-5 10 20}"
E=(); [ "$FI_EXECUTE" != 1 ] || E=(--execute)
COMMON=(--a-label "${FI_H_A_LABEL:-DRILL-ORG-A}" --b-label "${FI_H_B_LABEL:-DRILL-ORG-B}" --b-url "${FI_H_B_URL:-<tenant-B-url>}" --a-url "${FI_H_A_URL:-<tenant-A-url>}" --run-id "$FI_RUN_ID")
[ -z "${FI_H_B_HEADER_FILE:-}" ] || COMMON+=(--b-header-file "$FI_H_B_HEADER_FILE")
[ -z "${FI_H_A_HEADER_FILE:-}" ] || COMMON+=(--a-header-file "$FI_H_A_HEADER_FILE")
STEPX=(); [ -z "${FI_H_A_BODY_FILE:-}" ] || STEPX+=(--a-body-file "$FI_H_A_BODY_FILE" --a-method POST --a-idem-header Idempotency-Key)
OUT="${FI_OUT:-/dev/null}"
# host counts only: available memory, optional DB connection count and outbox lag (operator-supplied READ-ONLY commands, FI_DB_CONN_COUNT_CMD / FI_OUTBOX_COUNT_CMD)
hn() { fi_remote "$1" "echo avail_mb=\$(free -m | awk '/^Mem:/{print \$7}')
echo conns=\$(${FI_DB_CONN_COUNT_CMD:-echo n/a})
echo outbox=\$(${FI_OUTBOX_COUNT_CMD:-echo n/a})"; }

fi_log "H start run=fi-$FI_RUN_ID steps: $STEPS (rps) x ${SECS}s"
fi_t0_services; fi_snapshot t0; hn host-t0
fi_log "baseline: B only, 60 s (A idle)"
node "$FI_DIR/h-load.mjs" --phase baseline --seconds 60 --b-rps 1 "${COMMON[@]}" --write-baseline "$OUT/baseline-b.json" --out-json "$OUT/h-steps.jsonl" ${E[@]+"${E[@]}"}
rc=0
for rps in $STEPS; do
  fi_heartbeat_maybe
  fi_abort_check || { fi_log "abort criterion met: load stopped"; rc=5; break; }
  fi_log "step A=${rps} rps, B=1 rps, ${SECS}s"
  node "$FI_DIR/h-load.mjs" --phase step --a-rps "$rps" --seconds "$SECS" --b-rps 1 "${COMMON[@]}" ${STEPX[@]+"${STEPX[@]}"} \
    --baseline-json "$OUT/baseline-b.json" --tsv "$OUT/probes.tsv" --out-json "$OUT/h-steps.jsonl" ${E[@]+"${E[@]}"} || { s=$?; fi_log "step ended rc=$s"; [ "$s" -eq 10 ] && rc=0 || rc=$s; break; }
  hn "host-after-${rps}rps"
  if [ "$FI_EXECUTE" = 1 ]; then av="$(sed -n 's/^avail_mb=//p' "$FI_OUT/host-host-after-${rps}rps.log" | tail -1)"; [ "${av:-0}" -ge 400 ] || { fi_log "host memory ${av}MB < 400: stop"; break; }; fi
done
fi_log "ramp ended; cooling 2 min then recovery probes"
fi_sleep_min 2
fi_finish H
