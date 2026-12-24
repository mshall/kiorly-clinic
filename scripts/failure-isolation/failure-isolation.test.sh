#!/usr/bin/env bash
# Self-test of the AH-F1 G-L harness. Runs ONLY local doubles (a 127.0.0.1 stub server, a fake host executor, a fake aws): nothing touches TEST or any network.
# Usage: bash scripts/failure-isolation/failure-isolation.test.sh   (exit 0 = all checks pass). Evidence label: FIXTURE_TESTED (harness logic only).
set -uo pipefail
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; T="$(mktemp -d)"; PASS=0; FAILN=0
SRV=0; trap 'kill $SRV 2>/dev/null; rm -rf "$T"' EXIT
ok()   { PASS=$((PASS+1)); echo "ok   $1"; }
bad()  { FAILN=$((FAILN+1)); echo "FAIL $1"; }
expect_rc() { local want="$1" name="$2"; shift 2; "$@" >"$T/out" 2>&1; local rc=$?; [ "$rc" = "$want" ] && ok "$name (rc=$rc)" || { bad "$name (rc=$rc, want $want)"; sed 's/^/     | /' "$T/out" | tail -5; }; }
export FI_EVIDENCE_DIR="$T/evidence"
SCRIPTS=(g-passport-offline.sh h-tenant-overload.sh i-region-failure.sh j-package-source.sh k-mixed-versions.sh l-optional-product.sh)
KINDS=(s3-lock s3-lock none none deploy-slot s3-lock)

echo "== 1. dry-run is the default and touches nothing"
for i in "${!SCRIPTS[@]}"; do s="${SCRIPTS[$i]}"; extra=(); [ "$s" = j-package-source.sh ] && extra=(--phase runtime)
  expect_rc 0 "$s dry-run" bash "$D/$s" ${extra[@]+"${extra[@]}"}; grep -q DRY-RUN "$T/out" && ok "$s says DRY-RUN" || bad "$s says DRY-RUN"
done
[ ! -e "$FI_EVIDENCE_DIR" ] && ok "no evidence dir created by dry-runs" || bad "dry-run created files"
expect_rc 0 "j build dry-run" bash "$D/j-package-source.sh" --phase build
expect_rc 0 "fi-window open dry-run" bash "$D/fi-window.sh" open --run-id t1 --lock-file "$T/m"
[ ! -e "$T/m" ] && ok "dry-run wrote no marker" || bad "dry-run wrote a marker"

echo "== 2. --execute is refused without the full guard"
for i in "${!SCRIPTS[@]}"; do s="${SCRIPTS[$i]}"; k="${KINDS[$i]}"; extra=(); [ "$s" = j-package-source.sh ] && extra=(--phase runtime)
  expect_rc 3 "$s --execute, no run id/lock" bash "$D/$s" --execute ${extra[@]+"${extra[@]}"}
  expect_rc 3 "$s --execute, missing marker file" bash "$D/$s" --execute --run-id r1 --lock-file "$T/nope" ${extra[@]+"${extra[@]}"}
  echo "kind=wrong run=fi-r1" > "$T/m1"; expect_rc 3 "$s --execute, wrong marker kind" bash "$D/$s" --execute --run-id r1 --lock-file "$T/m1" ${extra[@]+"${extra[@]}"}
  echo "kind=$k run=fi-other" > "$T/m2"; expect_rc 3 "$s --execute, marker run id mismatch" bash "$D/$s" --execute --run-id r1 --lock-file "$T/m2" ${extra[@]+"${extra[@]}"}
  echo "kind=$k run=fi-r1" > "$T/m3"; expect_rc 3 "$s --execute, no TEST acknowledgement" bash "$D/$s" --execute --run-id r1 --lock-file "$T/m3" ${extra[@]+"${extra[@]}"}
  CI=true FI_ENV_LABEL=TEST FI_ACK_TEST_ONLY=yes expect_rc 3 "$s --execute in CI" bash "$D/$s" --execute --run-id r1 --lock-file "$T/m3" ${extra[@]+"${extra[@]}"}
  FI_ENV_LABEL=TEST FI_ACK_TEST_ONLY=yes FI_BASE_URL=https://api.prod.example.invalid expect_rc 3 "$s --execute against a prod-looking URL" bash "$D/$s" --execute --run-id r1 --lock-file "$T/m3" ${extra[@]+"${extra[@]}"}
  FI_ENV_LABEL=TEST FI_ACK_TEST_ONLY=yes FI_EVIDENCE_DIR="$D/ev" expect_rc 3 "$s --execute with evidence dir inside the repo" bash "$D/$s" --execute --run-id r1 --lock-file "$T/m3" ${extra[@]+"${extra[@]}"}
  if [ "$k" = s3-lock ]; then echo "kind=$k run=fi-r1" > "$T/m4"; touch -t 202001010000 "$T/m4"
    FI_ENV_LABEL=TEST FI_ACK_TEST_ONLY=yes expect_rc 3 "$s --execute with a stale lock marker" bash "$D/$s" --execute --run-id r1 --lock-file "$T/m4"; fi
done
for s in g-passport-offline.sh h-tenant-overload.sh k-mixed-versions.sh l-optional-product.sh; do k=s3-lock; [ "$s" = k-mixed-versions.sh ] && k=deploy-slot
  echo "kind=$k run=fi-r1" > "$T/m5"; FI_ENV_LABEL=TEST FI_ACK_TEST_ONLY=yes expect_rc 3 "$s --execute without FI_REMOTE_EXEC" bash "$D/$s" --execute --run-id r1 --lock-file "$T/m5"
done
FI_ENV_LABEL=TEST FI_ACK_TEST_ONLY=yes expect_rc 3 "fi-window --execute needs a bucket" bash "$D/fi-window.sh" open --execute --run-id r1 --lock-file "$T/m6"
FI_ENV_LABEL=TEST FI_ACK_TEST_ONLY=yes FI_J_SCRATCH_ACK= expect_rc 3 "j build --execute needs scratch ack" bash -c "echo 'kind=none run=fi-r1' > $T/m7; bash $D/j-package-source.sh --execute --run-id r1 --lock-file $T/m7 --phase build"
expect_rc 3 "h-load.mjs --execute outside the wrapper" node "$D/h-load.mjs" --execute --a-label DRILL-A --b-label DRILL-B --a-url http://127.0.0.1:1/a --b-url http://127.0.0.1:1/b --a-rps 5
expect_rc 3 "h-load.mjs refuses non-DRILL labels" node "$D/h-load.mjs" --a-label ORG-A --b-label DRILL-B --a-url http://127.0.0.1:1/a --b-url http://127.0.0.1:1/b
expect_rc 3 "h-load.mjs refuses prod-looking url" node "$D/h-load.mjs" --a-label DRILL-A --b-label DRILL-B --a-url https://x.prod.invalid/a --b-url http://127.0.0.1:1/b
expect_rc 3 "i-region-sim.mjs --execute outside the wrapper" node "$D/i-region-sim.mjs" --execute

echo "== 3. mocked end-to-end (stub server + fake host + fake aws; no network)"
node "$D/test/stub-server.mjs" "$T/state" "$T/port" & SRV=$!
for _ in $(seq 1 50); do [ -s "$T/port" ] && break; sleep 0.1; done; PORT="$(cat "$T/port")"; B="http://127.0.0.1:$PORT"
printf 'Authorization: Bearer GOOD-DRILL-TOKEN\n' > "$T/tokenA"; chmod 600 "$T/tokenA"
export FI_ENV_LABEL=TEST FI_ACK_TEST_ONLY=yes FI_REMOTE_EXEC="$D/test/fake-remote.sh" FI_TEST_STATE="$T/state" FI_SECS_PER_MIN=0 FI_DEPLOY_BUCKET=fake-bucket FI_TEST_RUN=g1
export PATH="$D/test:$PATH"
run_g() { echo up > "$T/state"; echo "kind=s3-lock run=fi-g1" > "$T/lock"; rm -rf "$FI_EVIDENCE_DIR/g1"
  FI_BASE_URL="$B" FI_PASSPORT_EDGE_URL="$B/edge" FI_VALID_TOKEN_URLS="svc1=$B/valid svc2=$B/valid" FI_TOKEN_A_FILE="$T/tokenA" FI_CROSS_TENANT_URL="$B/cross" FI_CORE_HEALTH_URLS="core=$B/core" \
  bash "$D/g-passport-offline.sh" --execute --run-id g1 --lock-file "$T/lock" > "$T/g.out" 2>&1; }
run_g; rc=$?
[ "$rc" = 0 ] && ok "G mocked run passes (rc=0)" || { bad "G mocked run (rc=$rc)"; tail -15 "$T/g.out"; }
V="$(ls "$FI_EVIDENCE_DIR"/g1/AH-F1-G-*.json 2>/dev/null | head -1)"
[ -n "$V" ] && node -e 'const v=JSON.parse(require("fs").readFileSync(process.argv[1]));process.exit(v.verdict==="PASS"&&v.counts.fail===0?0:1)' "$V" && ok "G verdict PASS, label $(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1])).evidence_label' "$V")" || bad "G verdict file"
[ -f "$FI_EVIDENCE_DIR/g1/recovery-ok" ] && ok "G wrote recovery-ok" || bad "G recovery-ok"
grep -q GOOD-DRILL-TOKEN "$FI_EVIDENCE_DIR"/g1/* 2>/dev/null && bad "token leaked into evidence" || ok "no token in evidence files"
[ ! -e "$FI_EVIDENCE_DIR/g1/.tampered-header" ] && ok "tampered header removed on exit" || bad "tampered header left behind"
# negative control: a fail-open edge must turn the verdict red
kill $SRV; wait $SRV 2>/dev/null; STUB_FAILOPEN=1 node "$D/test/stub-server.mjs" "$T/state" "$T/port2" & SRV=$!
for _ in $(seq 1 50); do [ -s "$T/port2" ] && break; sleep 0.1; done; B="http://127.0.0.1:$(cat "$T/port2")"
run_g; rc=$?
[ "$rc" != 0 ] && grep -q '"verdict": "FAIL"' "$FI_EVIDENCE_DIR"/g1/AH-F1-G-*.json && ok "G negative control: fail-open edge gives verdict FAIL" || { bad "G negative control (rc=$rc)"; tail -5 "$T/g.out"; }

echo "== 3b. L mocked end-to-end (dental stopped and restored; radiology skipped because not running)"
kill $SRV; wait $SRV 2>/dev/null; node "$D/test/stub-server.mjs" "$T/state" "$T/port3" & SRV=$!
for _ in $(seq 1 50); do [ -s "$T/port3" ] && break; sleep 0.1; done; B="http://127.0.0.1:$(cat "$T/port3")"
echo up > "$T/state"; echo "kind=s3-lock run=fi-l1" > "$T/lockl"
FI_TEST_RUN=l1 FI_BASE_URL="$B" FI_CORE_URLS="core-a=$B/core core-b=$B/core" FI_PRODUCT_URL_DENTAL="$B/product" FI_PRODUCT_URL_RADIOLOGY="$B/product" FI_P95_TOL=5 \
  bash "$D/l-optional-product.sh" --execute --run-id l1 --lock-file "$T/lockl" > "$T/l.out" 2>&1; rc=$?
[ "$rc" = 0 ] && ok "L mocked run passes (rc=0)" || { bad "L mocked run (rc=$rc)"; tail -12 "$T/l.out"; }
grep -q "SKIP radiology" "$T/l.out" && ok "L skips a product that is not running" || bad "L skip"
grep -q "product-edge:dental -> 502" "$T/l.out" && ok "L saw the explicit 502 for the stopped product" || bad "L 502 row"

echo "== 4. I simulation through its wrapper (in-process, local)"
echo "kind=none run=fi-i1" > "$T/lock-i"
bash "$D/i-region-failure.sh" --execute --run-id i1 --lock-file "$T/lock-i" > "$T/i.out" 2>&1 && ok "I assertions pass, gap recorded" || { bad "I run"; tail -5 "$T/i.out"; }
grep -q 'RECORD product:tenant-to-region-model-exists' "$T/i.out" && ok "I reports the product gap as RECORD, not pass" || bad "I gap row"
bash "$D/i-region-failure.sh" --execute --run-id i1 --lock-file "$T/lock-i" --naive > "$T/i2.out" 2>&1 && bad "I negative control should fail" || ok "I negative control (naive failover) fails"

kill $SRV 2>/dev/null; wait $SRV 2>/dev/null
echo; echo "passed=$PASS failed=$FAILN"; [ "$FAILN" = 0 ]
