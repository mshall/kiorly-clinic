#!/usr/bin/env bash
# V5 test-governance: L2 runner semantics. Sourced by e01-e20-matrix.sh (and fixtures).
# Statuses: PASS | FAIL | MISSING | BLOCKED | SKIPPED (SKIPPED/BLOCKED require a non-empty reason).
#   MISSING = a required test file does not exist. FAIL = it ran and failed, OR ran zero tests.
#   There is NO fallback: every listed file is required; a failure never falls through to another file.
#   Duplicate IDs, wrong SHA, wrong env fail the gate.
[[ -n "${J01_L2_LOADED:-}" ]] && return 0
J01_L2_LOADED=1
: "${L2_RECORDED_IDS:=}"

l2_record() { # id status detail
  local id="$1" status="$2" detail="$3"
  if [[ ( "$status" == SKIPPED || "$status" == BLOCKED ) && -z "${detail// }" ]]; then
    status=FAIL; detail="$status without a reason is invalid"
  fi
  if [[ " $L2_RECORDED_IDS " == *" $id "* ]]; then
    status=FAIL; detail="DUPLICATE_ID $id (second record rejected): $detail"
  fi
  L2_RECORDED_IDS="$L2_RECORDED_IDS $id"
  printf '{"id":"%s","status":"%s","detail":%s,"at":"%s"}\n' \
    "$id" "$status" "$(python3 -c 'import json,sys; print(json.dumps(sys.argv[1]))' "$detail")" \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" >>"$MATRIX_JSON"
  case "$status" in
    PASS) step_pass "$id" "$id" "$detail" ;;
    FAIL) step_fail "$id" "$id" "$detail" ;;
    MISSING) step_fail "$id" "$id" "MISSING: $detail" ;;
    BLOCKED) step_block "$id" "$id" "$detail" ;;
    *) step_skip "$id" "$id" "$detail" ;;
  esac
}

# l2_gate_preflight: wrong SHA / env fail the gate before any test runs.
l2_gate_preflight() {
  local head; head="$(git rev-parse HEAD 2>/dev/null || echo unknown)"
  if [[ -n "${J01_EXPECT_SHA:-}" && "$head" != "$J01_EXPECT_SHA"* ]]; then
    l2_record GATE.SHA FAIL "HEAD $head != expected $J01_EXPECT_SHA"
  fi
  if [[ -n "${J01_EXPECT_ENV:-}" && "${J01_ENV:-}" != "$J01_EXPECT_ENV" ]]; then
    l2_record GATE.ENV FAIL "J01_ENV='${J01_ENV:-}' != expected '$J01_EXPECT_ENV'"
  fi
}

# try_l2 <id> <detail> <file>...   — ALL files required.
try_l2() {
  local id="$1" detail="$2"; shift 2
  local f out rc tests pass total=0
  for f in "$@"; do
    if [[ ! -f "$API_ROOT/$f" ]]; then
      l2_record "$id" MISSING "$detail — required file not found: $f"; return 1
    fi
  done
  for f in "$@"; do
    out="$(cd "$API_ROOT" && node --import tsx --test "$f" 2>&1)"; rc=$?
    tests="$(printf '%s\n' "$out" | sed -n 's/^ℹ tests \([0-9][0-9]*\).*/\1/p' | tail -1)"
    pass="$(printf '%s\n' "$out" | sed -n 's/^ℹ pass \([0-9][0-9]*\).*/\1/p' | tail -1)"
    if [[ $rc -ne 0 ]]; then l2_record "$id" FAIL "$detail — $f exited $rc (no fallback)"; return 1; fi
    if ! grep -Eq '(^|[^A-Za-z0-9_.])(it|test)(\.[a-z]+)?\(' "$API_ROOT/$f"; then l2_record "$id" FAIL "$detail — $f declares ZERO tests (file-level pass is not coverage)"; return 1; fi
    if [[ -z "$tests" || "$tests" -eq 0 ]]; then l2_record "$id" FAIL "$detail — $f ran ZERO tests"; return 1; fi
    if [[ "${pass:-0}" -lt "$tests" ]]; then l2_record "$id" FAIL "$detail — $f pass=$pass < tests=$tests (skipped/todo hides coverage)"; return 1; fi
    total=$((total + tests))
  done
  l2_record "$id" PASS "$detail (L2 fixture, $total tests; not hosted proof) [$*]"
}

l2_exit_code() { # 1 on FAIL; J01_STRICT=1 also on SKIPPED/BLOCKED
  j01_exit_code
}
