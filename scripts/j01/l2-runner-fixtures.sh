#!/usr/bin/env bash
# Proves the L2 runner semantics with deliberately failing fixtures. Exit 0 only if every fixture
# is classified exactly as expected.   bash scripts/j01/l2-runner-fixtures.sh
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../../apps/api" && pwd)"   # reuse tsx from the real api package
FX="$ROOT/.l2-fixtures-tmp"; rm -rf "$FX"; mkdir -p "$FX"; trap 'rm -rf "$FX"' EXIT
export J01_REPORT_DIR="$(mktemp -d)" J01_CORRELATION_ID="l2fx-$$" CLINIC_TEST_BASE_URL=http://localhost:1
source "$HERE/lib.sh"
API_ROOT="$ROOT"; MATRIX_JSON="$J01_REPORT_DIR/m.jsonl"; : >"$MATRIX_JSON"
source "$HERE/l2.sh"
REL=".l2-fixtures-tmp"
cat >"$FX/pass.node.test.ts" <<'T'
import { it } from "node:test"; it("ok", () => {});
T
cat >"$FX/fail.node.test.ts" <<'T'
import { it } from "node:test"; it("bad", () => { throw new Error("x"); });
T
echo '// no tests' >"$FX/zero.node.test.ts"
cat >"$FX/skipped.node.test.ts" <<'T'
import { it } from "node:test"; it("a", () => {}); it.skip("b", () => {});
T
bad=0
expect() { # id expected
  local got; got="$(python3 -c 'import json,sys; r=[json.loads(l) for l in open(sys.argv[1])]; print([x for x in r if x["id"]==sys.argv[2]][-1]["status"])' "$MATRIX_JSON" "$2")"
  if [[ "$got" == "$3" ]]; then echo "fixture ok  $2 => $got"; else echo "fixture BAD $2 expected $3 got $got"; bad=1; fi
}
try_l2 F-PASS "pass" "$REL/pass.node.test.ts" >/dev/null;                          expect x F-PASS PASS
try_l2 F-FAIL "fail" "$REL/fail.node.test.ts" >/dev/null;                          expect x F-FAIL FAIL
try_l2 F-NOFALLBACK "fail then pass" "$REL/fail.node.test.ts" "$REL/pass.node.test.ts" >/dev/null; expect x F-NOFALLBACK FAIL
try_l2 F-MISSING "gone" "$REL/nope.node.test.ts" >/dev/null;                       expect x F-MISSING MISSING
try_l2 F-ZERO "zero" "$REL/zero.node.test.ts" >/dev/null;                          expect x F-ZERO FAIL
try_l2 F-SKIPHIDES "skip" "$REL/skipped.node.test.ts" >/dev/null;                  expect x F-SKIPHIDES FAIL
try_l2 F-PASS "dup" "$REL/pass.node.test.ts" >/dev/null;                           expect x F-PASS FAIL
l2_record F-SKIP-NOREASON SKIPPED "" >/dev/null;                                   expect x F-SKIP-NOREASON FAIL
J01_EXPECT_SHA=deadbeef l2_gate_preflight >/dev/null;                              expect x GATE.SHA FAIL
J01_EXPECT_ENV=test J01_ENV=prod l2_gate_preflight >/dev/null;                     expect x GATE.ENV FAIL
j01_exit_code && { echo "gate should have FAILED"; bad=1; } || echo "gate exits non-zero on failures: ok"
exit $bad
