#!/usr/bin/env bash
# AH-F1 experiment L: optional product unavailable (dental, radiology; NEVER Aesthetics). DRY-RUN by default;
# real run needs --execute --run-id ID --lock-file MARKER (kind=s3-lock, open the window with --minutes >= 55 for both products, heartbeats run automatically).
#
# Hypothesis: stopping dental-api+dental-web (then radiology-api+radiology-web) for 15 min each leaves every core path untouched
#   (marketplace, provider, passport, pharmacy, lab: all 200, p95 within tolerance of baseline), the product's own edge route answers 502
#   explicitly, and no core-to-product referral is dropped silently (queue count never decreases; it waits as PENDING_REFERRAL).
# Blast radius: only the named product containers. `orthanc` (dormant) and every core service are never touched. Skips a product that is not running.
# Inputs (env, never committed): FI_BASE_URL, FI_CORE_URLS="name=url ..." (core health/read paths, expect 200), FI_PRODUCT_URL_DENTAL, FI_PRODUCT_URL_RADIOLOGY
#   (edge URL carrying the product service id), optional FI_CORE_HEADER_FILE (DRILL- user header file), FI_REFERRAL_COUNT_CMD (host-side READ-ONLY command
#   printing one integer: PENDING_REFERRAL rows for DRILL- ids), FI_P95_TOL (default 0.5), FI_READY_URLS, FI_REMOTE_EXEC, FI_ENV_LABEL=TEST, FI_ACK_TEST_ONLY=yes.
# Rollback: fi-revert.sh <id> --containers-only (automatic on abort); dead-man = window minutes + 10.   Evidence label: BUILT (never executed).
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
fi_parse_args "$@"; fi_guard s3-lock; fi_need_remote
MIN="${FI_L_MIN:-15}"
CORE=(${FI_CORE_URLS:-core-a=<url> core-b=<url>})
CORE_NAMES=(); for nu in "${CORE[@]}"; do CORE_NAMES+=("${nu%%=*}"); done
CUR=""   # product under test

referral_count() { # $1 phase
  [ -n "${FI_REFERRAL_COUNT_CMD:-}" ] || { fi_dry "referral count (FI_REFERRAL_COUNT_CMD unset: row recorded as UNVERIFIED)"; return 0; }
  fi_remote "referral-$1" "$FI_REFERRAL_COUNT_CMD"
  [ "$FI_EXECUTE" != 1 ] || tail -1 "$FI_OUT/host-referral-$1.log" | tr -dc 0-9 > "$FI_OUT/referral-$1.n"
}
referral_check() { # after revert: count must be >= before (never silently dropped)
  [ "$FI_EXECUTE" = 1 ] || { fi_dry "referral queue after >= before"; return 0; }
  if [ -z "${FI_REFERRAL_COUNT_CMD:-}" ]; then fi_row "$CUR" "referral-queue" "UNVERIFIED:no-cmd" "after>=before" RECORD; return 0; fi
  local b a; b=$(cat "$FI_OUT/referral-before-$CUR.n" 2>/dev/null || echo -1); a=$(cat "$FI_OUT/referral-$CUR-after.n" 2>/dev/null || echo -1)
  if [ "$b" -ge 0 ] && [ "$a" -ge "$b" ]; then fi_row "$CUR" "referral-queue" "before=$b after=$a" "after>=before" OK; else fi_row "$CUR" "referral-queue" "before=$b after=$a" "after>=before" FAIL; fi
}

fi_exp_probe() { # $1 = "<mode>-T+<n>"
  fi_snapshot "$CUR-$1"
  fi_core_samples "$CUR-$1" 5 "${CORE[@]}"
  fi_probe "$CUR-$1" "product-edge:$CUR" "$PRODUCT_URL" '^502$'   # explicit unavailable, never a hang or a silent 200
}
fi_exp_after_revert() { fi_wait_healthy "$CUR-api" "$CUR-web"; }

for CUR in dental radiology; do
  case "$CUR" in dental) PRODUCT_URL="${FI_PRODUCT_URL_DENTAL:-<dental-edge-url>}" ;; radiology) PRODUCT_URL="${FI_PRODUCT_URL_RADIOLOGY:-<radiology-edge-url>}" ;; esac
  fi_log "L product=$CUR run=fi-$FI_RUN_ID"
  fi_t0_services
  if [ "$FI_EXECUTE" = 1 ] && ! grep -qx "$CUR-api" "$FI_OUT/services-t0.txt"; then fi_log "SKIP $CUR: not running on this release"; continue; fi
  fi_snapshot "$CUR-t0"
  fi_core_samples "$CUR-baseline" 20 "${CORE[@]}"
  fi_probe "$CUR-baseline" "product-edge:$CUR" "$PRODUCT_URL" '^(2|3|401)'
  referral_count "before-$CUR"
  fi_fault_cycle stop "$MIN" "1,8,15" "$CUR-api" "$CUR-web" || { rc=$?; fi_log "cycle ended rc=$rc"; fi_finish L || true; exit "$rc"; }
  fi_core_p95_check "$CUR-baseline" "$CUR-stop-T+8" "${CORE_NAMES[@]}"
  fi_core_p95_check "$CUR-baseline" "$CUR-stop-T+15" "${CORE_NAMES[@]}"
  referral_count "$CUR-after"
  referral_check
  fi_probe "$CUR-after" "product-edge:$CUR" "$PRODUCT_URL" '^(2|3|401)'
  fi_core_samples "$CUR-after" 10 "${CORE[@]}"
  fi_core_p95_check "$CUR-baseline" "$CUR-after" "${CORE_NAMES[@]}"
done
fi_finish L
