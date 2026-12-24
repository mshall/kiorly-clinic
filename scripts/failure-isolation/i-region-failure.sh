#!/usr/bin/env bash
# AH-F1 experiment I: region failure, harness-level simulation. NOT run on the TEST host (TEST has one host and one database, no region model).
# DRY-RUN by default; a real run needs --execute --run-id ID --lock-file MARKER (kind=none, written by `fi-window.sh open --kind none`).
# Hypothesis: with a tenant-to-region router, taking R1 down leaves R2-homed tenants unaffected, makes R1-homed tenants fail explicitly with a region code
#   (never silently served from R2), writes nothing cross-region, replays idempotency keys after recovery, and reconciles outboxes without duplicates.
# Blast radius: none (in-process doubles, no network, no host, no data). Rollback: none. Pre-checks: none beyond the guard.
# Product gap (RECORD, not pass): no tenant-to-region model exists; it needs code/design (directive section 17). A second TEST host is a paid resource and needs founder approval.
# Evidence: assertion rows + AH-F1-I-<date>.json.  Pass: every assertion OK (the gap rows stay RECORD).  Fail: any assertion FAIL.
# Optional --naive runs the negative control (must FAIL), proving the harness detects a silent cross-region failover.   Evidence label: BUILT.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
fi_parse_args "$@"; fi_guard none
NAIVE=(); for a in ${FI_ARGS[@]+"${FI_ARGS[@]}"}; do [ "$a" != --naive ] || NAIVE=(--naive); done
E=(); [ "$FI_EXECUTE" != 1 ] || E=(--execute --tsv "$FI_OUT/probes.tsv")
ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
rc=0; node "$FI_DIR/i-region-sim.mjs" --repo-root "$ROOT" ${NAIVE[@]+"${NAIVE[@]}"} ${E[@]+"${E[@]}"} || rc=$?
FI_RECOVERY_RC=0; export FI_RECOVERY_RC
fi_verdict I || true
exit "$rc"
