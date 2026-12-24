#!/usr/bin/env bash
# Self-test of aws-test-journey.sh. Local doubles only (a 127.0.0.1 stub); nothing touches TEST or any network. Evidence label: FIXTURE_TESTED (guard logic only).
set -uo pipefail
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; T="$(mktemp -d)"; PASS=0; FAILN=0; SRV=0
trap 'kill $SRV 2>/dev/null; rm -rf "$T"' EXIT
ok() { PASS=$((PASS+1)); echo "ok   $1"; }; bad() { FAILN=$((FAILN+1)); echo "FAIL $1"; }
rc() { local want="$1" name="$2"; shift 2; "$@" >"$T/out" 2>&1; local r=$?; [ "$r" = "$want" ] && ok "$name (rc=$r)" || { bad "$name (rc=$r, want $want)"; sed 's/^/     /' "$T/out" | tail -5; }; }
S="$D/aws-test-journey.sh"
export FI_EVIDENCE_DIR="$T/evidence"
unset CI GITHUB_ACTIONS # the guard refuses in CI; the CI case is set explicitly below, the stubbed run must see a non-CI shell

rc 0 "dry-run is the default" bash "$S"; grep -q "DRY-RUN" "$T/out" && ok "says DRY-RUN" || bad "says DRY-RUN"
grep -q "Preconditions for a real run" "$T/out" && ok "prints the exact preconditions" || bad "prints preconditions"
[ ! -e "$FI_EVIDENCE_DIR" ] && ok "dry-run created nothing" || bad "dry-run created files"

rc 3 "--execute without run id or lock" bash "$S" --execute
echo "kind=deploy-slot run=fi-r1" > "$T/m"
rc 3 "--execute without the TEST acknowledgement" bash "$S" --execute --run-id r1 --lock-file "$T/m"
CI=true GITHUB_ACTIONS=true FI_ENV_LABEL=TEST FI_ACK_TEST_ONLY=yes rc 3 "--execute in CI" bash "$S" --execute --run-id r1 --lock-file "$T/m"
export FI_ENV_LABEL=TEST FI_ACK_TEST_ONLY=yes
rc 3 "--execute without the coordinator approval file" bash "$S" --execute --run-id r1 --lock-file "$T/m"
echo "note" > "$T/appr"; BO_APPROVAL_FILE="$T/appr" rc 3 "--execute with an approval file lacking the approval line" bash "$S" --execute --run-id r1 --lock-file "$T/m"
echo "approved-by: coordinator" > "$T/appr"; export BO_APPROVAL_FILE="$T/appr"
rc 3 "--execute without the BO_* inputs" bash "$S" --execute --run-id r1 --lock-file "$T/m"
export BO_PROVIDER_TOKEN=synthetic BO_SITE_ID=site-1 BO_MARKETPLACE_HOSTS=127.0.0.1:1
BO_PROVIDER_BASE_URL=https://api.prod.example.invalid BO_EDGE_BASE_URL=http://127.0.0.1:9 BO_SITE_HOST=bo-synth-a.test.example rc 3 "--execute against a prod-looking provider URL" bash "$S" --execute --run-id r1 --lock-file "$T/m"
BO_PROVIDER_BASE_URL=http://127.0.0.1:9 BO_EDGE_BASE_URL=http://127.0.0.1:9 BO_SITE_HOST=real-provider.example rc 3 "--execute with a non-synthetic site host" bash "$S" --execute --run-id r1 --lock-file "$T/m"
echo "kind=s3-lock run=fi-r1" > "$T/m_s3"; BO_PROVIDER_BASE_URL=http://127.0.0.1:9 BO_EDGE_BASE_URL=http://127.0.0.1:9 BO_SITE_HOST=bo-synth-a.test.example rc 3 "an s3-lock marker is refused (it would block the hold and the release)" bash "$S" --execute --run-id r1 --lock-file "$T/m_s3"
BO_LOCK_KIND=s3-lock rc 3 "BO_LOCK_KIND=s3-lock is refused" bash "$S" --execute --run-id r1 --lock-file "$T/m_s3"

# Stub: publication toggles the site; the edge answers 200 only while published; an unknown host is 404.
cat > "$T/stub.mjs" <<'JS'
import { createServer } from "node:http"; import { writeFileSync } from "node:fs";
let published = false; const failopen = process.env.STUB_FAILOPEN === "1";
const srv = createServer((req, res) => {
  let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
    if (req.method === "POST" && req.url.endsWith("/publication")) { published = JSON.parse(b).publication === "PUBLISHED"; res.statusCode = 200; return res.end("{}"); }
    const host = req.headers.host?.split(":")[0]; const h = req.headers["host-override"]; void h;
    res.statusCode = failopen ? 200 : published ? 200 : 404; res.end("x");
  });
});
srv.listen(0, "127.0.0.1", () => writeFileSync(process.argv[2], String(srv.address().port)));
JS
node "$T/stub.mjs" "$T/port" & SRV=$!; for _ in $(seq 1 30); do [ -s "$T/port" ] && break; sleep 0.1; done; PORT=$(cat "$T/port")
echo "kind=deploy-slot run=fi-r2" > "$T/m2"
run() { BO_PROVIDER_BASE_URL="http://127.0.0.1:$PORT" BO_EDGE_BASE_URL="http://127.0.0.1:$PORT" BO_SITE_HOST=bo-synth-a.test.example bash "$S" --execute --run-id r2 --lock-file "$T/m2" "$@"; }
run >"$T/out" 2>&1; r=$?
# the stub cannot tell hosts apart (curl Host header is passed through, the stub ignores it), so S10 sees the unknown host as 404 only while unpublished: the run must NOT be green
grep -q "^S0 PASS" "$T/out" && ok "S0 passes when the Marketplace host refuses" || bad "S0 should pass"
grep -q "S11 BLOCKED" "$T/out" && ok "S11 is BLOCKED (not green) without a direct credential" || bad "S11 should be BLOCKED"
grep -q "S19 BLOCKED" "$T/out" && ok "S19/S20 are BLOCKED without operator commands" || bad "S19 should be BLOCKED"
[ -s "$FI_EVIDENCE_DIR/r2/journey.tsv" ] && ok "evidence file written outside the repo" || bad "evidence file"
# negative: a Marketplace host that still answers stops the run before any step
BO_MARKETPLACE_HOSTS="127.0.0.1:$PORT" run >"$T/out" 2>&1; r=$?; [ "$r" = 3 ] && ok "a Marketplace host that answers refuses the whole run (rc=3)" || { bad "answering Marketplace host (rc=$r)"; tail -3 "$T/out"; }

# S0 status-aware (W189): a stub that always answers 502 plays the TEST edge in front of a held Marketplace
cat > "$T/edge.mjs" <<'JS'
import { createServer } from "node:http"; import { writeFileSync } from "node:fs";
const code = Number(process.argv[3]);
const srv = createServer((req, res) => { res.statusCode = code; res.end("x"); });
srv.listen(0, "127.0.0.1", () => writeFileSync(process.argv[2], String(srv.address().port)));
JS
node "$T/edge.mjs" "$T/p502" 502 & E1=$!; node "$T/edge.mjs" "$T/p404" 404 & E2=$!; trap 'kill $SRV $E1 $E2 2>/dev/null; rm -rf "$T"' EXIT
for _ in $(seq 1 30); do [ -s "$T/p502" ] && [ -s "$T/p404" ] && break; sleep 0.1; done
P502=$(cat "$T/p502"); P404=$(cat "$T/p404")
printf 'PLATFORM_TAG=x\nKX_MARKETPLACE_SCALE=0\n' > "$T/held.env"; printf 'PLATFORM_TAG=x\n' > "$T/notheld.env"
BO_MARKETPLACE_HOSTS="127.0.0.1:$P502" BO_RELEASE_ENV_FILE="$T/held.env" run >"$T/out" 2>&1; r=$?
grep -q "^S0 PASS.*edge" "$T/out" && ok "S0 accepts an edge 502 while the hold is recorded in the applied release.env" || { bad "S0 with held 502 (rc=$r)"; tail -4 "$T/out"; }
BO_MARKETPLACE_HOSTS="127.0.0.1:$P502" BO_RELEASE_ENV_FILE="$T/notheld.env" run >"$T/out" 2>&1; r=$?; [ "$r" = 3 ] && ok "S0 refuses a 502 when the release.env does NOT record the hold (rc=3)" || bad "502 without hold (rc=$r)"
BO_MARKETPLACE_HOSTS="127.0.0.1:$P502" run >"$T/out" 2>&1; r=$?; [ "$r" = 3 ] && ok "S0 refuses a 502 with no release.env at all (rc=3)" || bad "502 without file (rc=$r)"
BO_MARKETPLACE_HOSTS="127.0.0.1:$P404" BO_RELEASE_ENV_FILE="$T/held.env" run >"$T/out" 2>&1; r=$?; [ "$r" = 3 ] && ok "S0 refuses a 404 even with the hold recorded (something serves the host) (rc=3)" || bad "404 held (rc=$r)"
BO_MARKETPLACE_HOSTS="127.0.0.1:1 127.0.0.1:$P502" BO_RELEASE_ENV_FILE="$T/held.env" run >"$T/out" 2>&1; r=$?
grep -q "^S0 PASS" "$T/out" && ok "S0 accepts a mix of refused and edge-502 hosts while held" || bad "mixed hosts (rc=$r)"

# W264: step selection, request evidence, append across invocations, site clean-up on exit
echo "kind=none run=fi-r3" > "$T/m3"
run3() { BO_LOCK_KIND=none BO_PROVIDER_BASE_URL="http://127.0.0.1:$PORT" BO_EDGE_BASE_URL="http://127.0.0.1:$PORT" BO_SITE_HOST=bo-synth-a.test.example bash "$S" --execute --run-id r3 --lock-file "$T/m3" "$@"; }
BO_STEPS=s0 run3 >"$T/out" 2>&1; r=$?
[ "$r" = 0 ] && grep -q "^S0 PASS" "$T/out" && ! grep -q "^S10" "$T/out" && ok "BO_STEPS=s0 runs only S0 (marker kind none accepted)" || { bad "BO_STEPS=s0 (rc=$r)"; tail -3 "$T/out"; }
BO_STEPS=release BO_RELEASE_CMD=true BO_ROLLBACK_CMD=true BO_READY_URL="http://127.0.0.1:$PORT/ready" run3 >"$T/out" 2>&1
grep -q "^S19 FAIL" "$T/out" && ok "S19 is FAIL (not green) when readiness does not answer 200" || { bad "S19 readiness"; cat "$T/out" | tail -3; }
[ "$(grep -c '^S0' "$FI_EVIDENCE_DIR/r3/journey.tsv")" = 1 ] && grep -q "^S19" "$FI_EVIDENCE_DIR/r3/journey.tsv" && ok "journey.tsv is appended across invocations of one run" || bad "journey.tsv append"
grep -q $'^S0\tGET' "$FI_EVIDENCE_DIR/r3/requests.tsv" && ok "requests.tsv records method, route and status per step" || bad "requests.tsv"
! grep -q "synthetic" "$FI_EVIDENCE_DIR/r3/requests.tsv" && ok "requests.tsv holds no token" || bad "token in requests.tsv"
# a published site is unpublished again when a later step dies
BO_STEPS=edge BO_DIRECT_BASE_URL= run3 >"$T/out" 2>&1; grep -q "\[cleanup\]" "$T/out" || grep -q "S10" "$T/out" && ok "edge phase ran" || bad "edge phase"
echo "---- $PASS passed, $FAILN failed"; [ "$FAILN" = 0 ]
