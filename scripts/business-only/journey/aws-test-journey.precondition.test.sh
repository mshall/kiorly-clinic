#!/usr/bin/env bash
# Q-799 precondition hint test. Local only, no network; hermetic: passes with and without @kiorly/contracts installed.
# A failing case is injected (KIORLY_JOURNEY_INJECT_FAIL=1) because the hint only appears when cases fail; the dependency state is forced
# either by the probe override or by pointing the REAL probe at an empty root. Every check depends on the Q-799 change (on the old script the
# injection is ignored, so the exit code and the hint both differ). Evidence label: FIXTURE_TESTED.
set -uo pipefail
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; E="$(mktemp -d)"; trap 'rm -rf "$E"' EXIT
fail=0; H='^PRECONDITION: @kiorly/contracts is not resolvable from apps/api; run npm ci'
chk() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (got $3, want $2)"; fail=1; fi; }
run() { env "$@" bash "$D/aws-test-journey.test.sh" 2>&1; }
# 1. real probe against an empty root (dependency truly unresolvable) + one failing case: non-zero, hint exactly once, injected failure still reported
out="$(run KIORLY_JOURNEY_INJECT_FAIL=1 KIORLY_JOURNEY_PROBE_ROOT="$E")"; rc=$?
chk "empty root: self-test exits 1" 1 "$rc"
chk "empty root: exactly one PRECONDITION line" 1 "$(printf '%s\n' "$out" | grep -c "$H")"
chk "empty root: injected failure is not masked" 1 "$(printf '%s\n' "$out" | grep -c '^FAIL injected failing case')"
# 2. dependency present (probe forced) + a genuine failing case: non-zero, no PRECONDITION, summary reports the failure
out="$(run KIORLY_JOURNEY_INJECT_FAIL=1 KIORLY_JOURNEY_CONTRACTS_PROBE=present)"; rc=$?
chk "present: genuine failure exits 1" 1 "$rc"
chk "present: no PRECONDITION line" 0 "$(printf '%s\n' "$out" | grep -c "$H")"
chk "present: summary reports failures" 1 "$(printf '%s\n' "$out" | grep -c '^---- [0-9]* passed, [1-9][0-9]* failed$')"
# 3. probe forced missing + failing case: hint precedes the summary line, exit code unchanged
out="$(run KIORLY_JOURNEY_INJECT_FAIL=1 KIORLY_JOURNEY_CONTRACTS_PROBE=missing)"; rc=$?
chk "missing: exits 1" 1 "$rc"
hl="$(printf '%s\n' "$out" | grep -n "$H" | cut -d: -f1)"; sl="$(printf '%s\n' "$out" | grep -n '^---- [0-9]* passed, [1-9][0-9]* failed$' | cut -d: -f1)"
chk "missing: hint is the line right before the summary" "$((hl+1))" "$sl"
exit $fail
