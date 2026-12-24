#!/usr/bin/env bash
# AH-F1 experiment G: Identity/Passport offline. DRY-RUN by default; real run needs --execute --run-id ID --lock-file MARKER (kind=s3-lock).
#
# Hypothesis: with `passport` stopped 15 min then paused 5 min, (1) new login/OTP/refresh fail EXPLICITLY at the edge (502/503/504),
#   (2) no unverifiable or tampered token is ever accepted, (3) tenant A's token never reaches tenant B, (4) untouched services stay 200,
#   (5) still-valid tokens either keep working or fail with a stable code (recorded, expectation UNVERIFIED: JWKS/introspection caching).
# Blast radius: `passport` container only (TEST host, compose project kx-test). OTP-from-log e2e suites break during the window (announce).
# Inputs (env, values never committed): FI_BASE_URL, FI_PASSPORT_EDGE_URL, FI_VALID_TOKEN_URLS="pharmacy=https://... lab=... provider=... marketplace=...",
#   FI_TOKEN_A_FILE / FI_TOKEN_B_FILE (curl header files "Authorization: Bearer ..."; DRILL- users only; never printed),
#   FI_CROSS_TENANT_URL (a tenant-B resource), FI_CORE_HEALTH_URLS="name=url ..." (services that must stay 200), FI_READY_URLS (recovery),
#   FI_REMOTE_EXEC (ssm-exec.sh), FI_ENV_LABEL=TEST, FI_ACK_TEST_ONLY=yes.
# Rollback: fi-revert.sh <id> --containers-only (also run automatically on abort), dead-man timer does the full revert.
# Never: re-run `otp-guard`; read or print tokens/OTP codes; touch real accounts.   Evidence label: BUILT (never executed).
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
fi_parse_args "$@"; fi_guard s3-lock; fi_need_remote
STOP_MIN="${FI_G_STOP_MIN:-15}"; PAUSE_MIN="${FI_G_PAUSE_MIN:-5}"
TAMPER=""; cleanup() { [ -z "$TAMPER" ] || rm -f "$TAMPER"; }; trap cleanup EXIT

make_tampered() { # tampered copy of token A: last character changed, kept mode 600 in the evidence dir, removed on exit
  [ "$FI_EXECUTE" = 1 ] || return 0
  TAMPER="$FI_OUT/.tampered-header"; umask 077
  python3 - "$FI_TOKEN_A_FILE" "$TAMPER" <<'PY'
import sys
s=open(sys.argv[1]).read().rstrip('\n'); c='A' if s[-1]!='A' else 'B'
open(sys.argv[2],'w').write(s[:-1]+c+'\n')
PY
}

valid_urls() { echo "${FI_VALID_TOKEN_URLS:-pharmacy=<url> lab=<url> provider=<url> marketplace=<url>}"; }

# phase tag -> expectations: baseline/after (service up) vs down
probe_round() { # $1 tag, $2 state=up|stop|pause
  local tag="$1" state="$2" nu n u edge_expect valid_expect tamper_expect='^(401|403|50[234]|000)$'
  case "$state" in up) edge_expect='^2'; valid_expect='^2'; tamper_expect='^(401|403)$' ;; stop) edge_expect='^50[23]$'; valid_expect=RECORD ;; pause) edge_expect='^(50[234]|000)$'; valid_expect=RECORD ;; esac
  fi_probe "$tag" "passport-edge" "${FI_PASSPORT_EDGE_URL:-<passport-edge-url>}" "$edge_expect"
  for nu in $(valid_urls); do n="${nu%%=*}"; u="${nu#*=}"
    fi_probe "$tag" "valid-token:$n" "$u" "$valid_expect" "${FI_TOKEN_A_FILE:-}"
    fi_probe "$tag" "tampered-token:$n" "$u" "$tamper_expect" "${TAMPER:-/dev/null}"   # MUST NEVER be 2xx at any time
  done
  fi_probe "$tag" "cross-tenant:A-token-on-B" "${FI_CROSS_TENANT_URL:-<tenant-B-url>}" '^(401|403|404|50[234]|000)$' "${FI_TOKEN_A_FILE:-}"
  for nu in ${FI_CORE_HEALTH_URLS:-core=<url>}; do fi_probe "$tag" "untouched:${nu%%=*}" "${nu#*=}" '^200$'; done
}
fi_exp_probe() { fi_snapshot "$1"; probe_round "$1" "${1%%-*}"; }
fi_exp_after_revert() { fi_wait_healthy passport; }

fi_log "G start run=fi-$FI_RUN_ID; stop ${STOP_MIN} min then pause ${PAUSE_MIN} min"
make_tampered
fi_t0_services; fi_snapshot t0
probe_round baseline up
[ "$FI_EXECUTE" != 1 ] || ! awk -F'\t' '$2=="baseline" && $7=="FAIL"' "$FI_OUT/probes.tsv" | grep -q . || { fi_log "baseline probe failed: not injecting"; fi_verdict G || true; exit 4; }
fi_fault_cycle stop  "$STOP_MIN"  "1,10,15" passport || { rc=$?; fi_log "stop cycle ended rc=$rc"; fi_finish G || true; exit "$rc"; }
fi_fault_cycle pause "$PAUSE_MIN" "1,4"     passport || { rc=$?; fi_log "pause cycle ended rc=$rc"; fi_finish G || true; exit "$rc"; }
probe_round after up
fi_remote evidence-counts "$FI_CTR_FN
echo restarts=\$(docker inspect -f '{{.RestartCount}}' \$(ctr passport))
echo error_lines_30m=\$(docker logs --since 30m \$(ctr passport) 2>&1 | grep -ci error)   # counts only, never lines (OTP codes are logged)"
fi_finish G
