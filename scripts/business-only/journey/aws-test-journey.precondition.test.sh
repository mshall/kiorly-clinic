#!/usr/bin/env bash
# Q-799 precondition hint test. Local only, no network. Runs the journey self-test against a fake repo-root view where
# @kiorly/contracts is NOT resolvable and asserts the self-test names the real cause once (npm ci) instead of leaving ten opaque failures.
# Evidence label: FIXTURE_TESTED.
set -uo pipefail
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
out="$(KIORLY_JOURNEY_CONTRACTS_PROBE=missing bash "$D/aws-test-journey.test.sh" 2>&1)"; rc=$?
fail=0
[ "$rc" != 0 ] && echo "ok   self-test exits non-zero when the signer dependency is missing (rc=$rc)" || { echo "FAIL expected non-zero"; fail=1; }
n="$(printf '%s\n' "$out" | grep -c '^PRECONDITION: @kiorly/contracts is not resolvable from apps/api; run npm ci')"
[ "$n" = 1 ] && echo "ok   exactly one PRECONDITION line" || { echo "FAIL PRECONDITION line count=$n"; fail=1; }
out2="$(KIORLY_JOURNEY_CONTRACTS_PROBE=present bash "$D/aws-test-journey.test.sh" 2>&1)"
printf '%s\n' "$out2" | grep -q '^PRECONDITION:' && { echo "FAIL hint printed although probe says present"; fail=1; } || echo "ok   no hint when the probe says present"
exit $fail
