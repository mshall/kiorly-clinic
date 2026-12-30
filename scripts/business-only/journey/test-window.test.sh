#!/usr/bin/env bash
# Self-test of test-window.sh (W264). Local doubles only (127.0.0.1 stubs); nothing touches TEST or any network. Evidence label: FIXTURE_TESTED (guards, phases and evidence wiring).
set -uo pipefail
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; T="$(mktemp -d)"; PASS=0; FAILN=0; SRV=0
trap 'kill $SRV 2>/dev/null; rm -rf "$T"' EXIT
ok() { PASS=$((PASS+1)); echo "ok   $1"; }; bad() { FAILN=$((FAILN+1)); echo "FAIL $1"; }
rc() { local want="$1" name="$2"; shift 2; "$@" >"$T/out" 2>&1; local r=$?; [ "$r" = "$want" ] && ok "$name (rc=$r)" || { bad "$name (rc=$r, want $want)"; sed 's/^/     /' "$T/out" | tail -6; }; }
W="$D/test-window.sh"
export FI_EVIDENCE_DIR="$T/evidence"
unset CI GITHUB_ACTIONS

# stub: answers 200 everywhere except the paths in $T/codes (path-prefix=code lines); logs every request line to $T/seen
cat > "$T/stub.mjs" <<'JS'
import { createServer } from "node:http"; import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
const dir = process.argv[2];
const srv = createServer((req, res) => {
  appendFileSync(`${dir}/seen`, `${req.method} ${req.url}\n`);
  let code = 200;
  try { for (const l of readFileSync(`${dir}/codes`, "utf8").split("\n").filter(Boolean)) { const [p, c] = l.split("="); if (req.url.startsWith(p)) code = Number(c); } } catch {}
  res.statusCode = code; res.end("{}");
});
srv.listen(0, "127.0.0.1", () => writeFileSync(`${dir}/port`, String(srv.address().port)));
JS
: > "$T/codes"; : > "$T/seen"
node "$T/stub.mjs" "$T" & SRV=$!; for _ in $(seq 1 30); do [ -s "$T/port" ] && break; sleep 0.1; done; PORT=$(cat "$T/port"); U="http://127.0.0.1:$PORT"

rc 0 "dry-run is the default (plan)" bash "$W" plan; grep -q "DRY-RUN" "$T/out" && grep -q "PRECONDITIONS" "$T/out" && ok "prints the plan and the preconditions" || bad "plan text"
rc 0 "no arguments = plan" bash "$W"
[ ! -e "$FI_EVIDENCE_DIR" ] && ok "dry-run created nothing" || bad "dry-run created files"
rc 2 "unknown phase" bash "$W" frobnicate
rc 3 "--execute without a run id" bash "$W" run --execute
rc 3 "--execute without the TEST acknowledgement" bash "$W" run --execute --run-id w1
export FI_ENV_LABEL=TEST FI_ACK_TEST_ONLY=yes
CI=true rc 3 "--execute in CI" bash "$W" run --execute --run-id w1
rc 3 "--execute without the approval file" bash "$W" run --execute --run-id w1
echo "note" > "$T/appr"; BO_APPROVAL_FILE="$T/appr" rc 3 "approval file without the coordinator line" bash "$W" run --execute --run-id w1
echo "approved-by: coordinator" > "$T/appr"; export BO_APPROVAL_FILE="$T/appr"
rc 3 "missing BO_* inputs" bash "$W" run --execute --run-id w1
echo "PLATFORM_TAG=x" > "$T/held.env"; echo "PLATFORM_TAG=x
KX_MARKETPLACE_SCALE=0" > "$T/held.env"
export BO_CLINIC_API_URL="$U/api/v1" BO_PROVIDER_BASE_URL="$U" BO_EDGE_BASE_URL="$U" BO_MARKETPLACE_HOSTS="127.0.0.1:1" BO_RELEASE_ENV_FILE="$T/held.env" BO_LOCAL_STACK=1
BO_CLINIC_API_URL="https://api.prod.example.invalid/api/v1" rc 3 "a prod-looking Clinic URL is refused" bash "$W" preflight --execute --run-id w1
BO_EDGE_BASE_URL="https://edge.example.com" rc 3 "a non-TEST edge URL is refused" bash "$W" preflight --execute --run-id w1
# W568: exact extra TEST host (the synthetic Demo stack CloudFront name): accepted only when named exactly, never a pattern, prod-like names still refused
BO_CLINIC_API_URL="https://d1abc.cloudfront.net/api/v1" rc 3 "an unnamed CloudFront Clinic URL is refused" bash "$W" preflight --execute --run-id w1
BO_EXTRA_TEST_HOSTS="d1abc.cloudfront.net" BO_CLINIC_API_URL="https://d2xyz.cloudfront.net/api/v1" rc 3 "another CloudFront host than the named one is refused" bash "$W" preflight --execute --run-id w1
BO_EXTRA_TEST_HOSTS="live.example.com" BO_CLINIC_API_URL="https://live.example.com/api/v1" rc 3 "a live-looking host is refused even when named" bash "$W" preflight --execute --run-id w1
BO_EXTRA_TEST_HOSTS="d1abc.demo.invalid" BO_CLINIC_API_URL="https://d1abc.demo.invalid/api/v1" rc 1 "the exact named host passes the origin guard (preflight then fails on the unreachable host, not on the guard)" bash "$W" preflight --execute --run-id w1; ! grep -q "is not a TEST origin" "$T/out" && ok "no origin refusal for the exact named host" || bad "origin refusal for the exact named host"
# Q-787 F2: the shell origin guard denies both pilot hosts (and sub-hosts) even when BO_EXTRA_TEST_HOSTS names them
for ph in clinics.test.kiorly.com d92iz83i79c05.cloudfront.net x.clinics.test.kiorly.com; do
  BO_CLINIC_API_URL="https://$ph/api/v1" rc 3 "pilot host $ph is refused by the shell guard" bash "$W" preflight --execute --run-id w1; grep -q "pilot host" "$T/out" && ok "refusal names the pilot host rule ($ph)" || bad "refusal for $ph is not the pilot rule"
  BO_EXTRA_TEST_HOSTS="$ph" BO_EDGE_BASE_URL="https://$ph" rc 3 "pilot host $ph named in BO_EXTRA_TEST_HOSTS is still refused (edge)" bash "$W" preflight --execute --run-id w1; grep -q "pilot host" "$T/out" && ok "extra-host refusal is the pilot rule ($ph)" || bad "extra-host refusal for $ph is not the pilot rule"
done
# Q-787 review B1: URL-parsing tricks (authority delimiters, userinfo, encodings, whitespace, literals) never get past the origin guard, for BOTH pilot hosts, even when BO_EXTRA_TEST_HOSTS names the pilot. Offline: the guard refuses before any call.
bypass_forms() { local h="$1" H; H="$(printf '%s' "$1" | tr 'a-z' 'A-Z')"; printf '%s\n' \
  "https://$h?@a.test.kiorly.com" "https://$h?x=@a.test.kiorly.com" "https://$h#@a.test.kiorly.com" "https://$h\\@a.test.kiorly.com" "https://$h\\a.test.kiorly.com" "https://$h%40a.test.kiorly.com" "https://$h%2e" "https://$h%2E/api/v1" \
  "https://a.test.kiorly.com@$h" "https://a.test.kiorly.com:x@$h/api/v1" "https://user:pw@$h/api/v1" "https://@$h/api/v1" "https://$h." "https://$h./api/v1" "https://$H/api/v1" "https://$H.:443/api/v1" "https://$h:443/api/v1" "https://$h:8443" "https://$h:" "https://$h:99999/x" \
  "https://x.$h/api/v1" "https://$h/api/v1?host=a.test.kiorly.com" "https://$h/api/v1#a.test.kiorly.com" "//$h/api/v1" "https:$h/api/v1" "HTTPS://$h/" "https://$h /api/v1" " https://$h/api/v1"
  printf 'https://%s\t/api/v1\n' "$h"; printf 'https://%s\r/api/v1\n' "$h"; printf 'ht\ttps://%s/api/v1\n'  "$h"; }
other_bad_forms() { printf '%s\n' "https://127.0.0.1/api" "http://127.0.0.1@clinics.test.kiorly.com:3000/api" "http://[::1]:3000/api" "http://[::ffff:127.0.0.1]:3000/api" "http://2130706433/api" "http://0x7f.0.0.1:3000/api" "https://staging.test.kiorly.com?x=1" "https://staging.test.kiorly.com/api#f" "https://staging.test.kiorly.com/%2e%2e/x" "https://staging.test.kiorly.com/a b" "https://a@staging.test.kiorly.com/api" "https://staging.test.kiorly.com\\api"; }
# Q-787 review P2-1: the preflight fetches BO_PROVIDER_BASE_URL + BO_API_PREFIX + /health/ready; the COMPOSED URL is guarded (userinfo trick through the prefix).
for ph in clinics.test.kiorly.com d92iz83i79c05.cloudfront.net; do for pfx in "@$ph/x" "@$ph" ":443@$ph/x" "\\\\$ph" "?@$ph" "#@$ph" "%40$ph" "api/v1" "/a b" "//$ph/x"; do
  : > "$T/seen"; env BO_PROVIDER_BASE_URL=https://good.test.kiorly.com BO_API_PREFIX="$pfx" bash "$W" preflight --execute --run-id w1 >"$T/out" 2>&1; r=$?
  { [ "$r" = 3 ] && grep -q "composed" "$T/out" && [ ! -s "$T/seen" ]; } && : || bad "BO_API_PREFIX $(printf '%q' "$pfx") must be refused by the composed-URL guard before any request (rc=$r)"
done; done
ok "composed-URL guard: userinfo and authority tricks through BO_API_PREFIX refused (rc 3, no request recorded)"
nb=0
for ph in clinics.test.kiorly.com d92iz83i79c05.cloudfront.net; do
  while IFS= read -r f; do nb=$((nb+1))
    for var in BO_CLINIC_API_URL BO_PROVIDER_BASE_URL BO_EDGE_BASE_URL BO_DIRECT_BASE_URL BO_PROVIDER_HEALTH_URL BO_EDGE_HEALTH_URL BO_READY_URL BO_MARKETPLACE_READY_URL; do
      env BO_EXTRA_TEST_HOSTS="$ph,x.$ph" "$var=$f" bash "$W" preflight --execute --run-id w1 >"$T/out" 2>&1; r=$?
      { [ "$r" = 3 ] && grep -Eq "pilot host|not a TEST origin" "$T/out"; } || bad "$var form $(printf '%q' "$f") must be refused by the origin guard (rc=$r)"
    done
  done < <(bypass_forms "$ph")
done
[ "$nb" -gt 50 ] && ok "$nb pilot-bypass URL forms refused on all 8 URL variables (both pilot hosts)" || bad "bypass form count $nb"
no=0; while IFS= read -r f; do no=$((no+1))
  BO_CLINIC_API_URL="$f" bash "$W" preflight --execute --run-id w1 >"$T/out" 2>&1; r=$?
  [ "$r" = 3 ] && grep -Eq "pilot host|not a TEST origin" "$T/out" || bad "odd URL $(printf '%q' "$f") must be refused (rc=$r)"
done < <(other_bad_forms); ok "$no other odd URL forms refused"
rc 3 "run without a marker" bash "$W" run --execute --run-id w1
echo "kind=s3-lock run=fi-w1" > "$T/m_s3"; rc 3 "an s3-lock marker is refused (would block the hold and the release)" bash "$W" run --execute --run-id w1 --lock-file "$T/m_s3"
echo "kind=deploy-slot run=fi-other" > "$T/m_bad"; rc 3 "a marker for another run id is refused" bash "$W" run --execute --run-id w1 --lock-file "$T/m_bad"
FI_EVIDENCE_DIR="$D/inside-repo-check" rc 3 "an evidence dir inside the repo is refused" bash "$W" preflight --execute --run-id w1
[ ! -e "$D/inside-repo-check" ] && ok "nothing was created inside the repo" || { bad "inside-repo dir created"; rm -rf "$D/inside-repo-check"; }

# preflight: missing credentials -> exit 1 and names the gaps; everything present -> PREFLIGHT_OK
rc 1 "preflight with missing credentials exits 1" bash "$W" preflight --execute --run-id p1; grep -q "MISSING synthetic owner credential" "$T/out" && ok "preflight names the missing precondition" || bad "preflight message"
export BO_OWNER_EMAIL=owner@kx-e2e.kiorly.test BO_OWNER_PASSWORD=synthetic-pw-not-printed BO_SITE_HOST=bo-synth-a.test.example BO_SITE_ID=s1 BO_PROVIDER_TOKEN=synthetic-token BO_RELEASE_CMD=true BO_ROLLBACK_CMD=true BO_READY_URL="$U/ready" BO_CLEANUP_CMD=true
rc 0 "preflight passes with every precondition present" bash "$W" preflight --execute --run-id p2; grep -q PREFLIGHT_OK "$T/out" && ok "prints PREFLIGHT_OK" || bad "PREFLIGHT_OK"
! grep -q "synthetic-pw-not-printed\|synthetic-token" "$T/out" && ok "no secret value in the output" || bad "secret in output"
echo "/api/v1/health/ready=503" > "$T/codes"; rc 1 "preflight fails when the Clinic API is not ready" bash "$W" preflight --execute --run-id p3; : > "$T/codes"
echo "PLATFORM_TAG=x" > "$T/notheld.env"; BO_RELEASE_ENV_FILE="$T/notheld.env" rc 1 "preflight fails when the hold is not recorded" bash "$W" preflight --execute --run-id p4

# run: a Marketplace host that still answers stops everything at S0 (exit 3), no Clinic call is made, evidence says S0 FAIL
echo "kind=deploy-slot run=fi-r1" > "$T/m1"; : > "$T/seen"
BO_MARKETPLACE_HOSTS="127.0.0.1:$PORT" rc 3 "run refuses when a Marketplace host answers (S0)" bash "$W" run --execute --run-id r1 --lock-file "$T/m1"
! grep -q "/auth/login\|/clinics" "$T/seen" && ok "no Clinic API call was made after the S0 refusal" || bad "Clinic calls after S0 refusal"
EVF="$(cat "$FI_EVIDENCE_DIR/r1/evidence.path")"
node -e 'const d=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")); const s=d.steps.map(x=>x.id+":"+x.status).join(" "); if(!/S0:FAIL/.test(s)||/S01/.test(s)) {console.error(s); process.exit(1)} if(d.verdict!=="FAIL"){console.error(d.verdict); process.exit(1)}' "$EVF" && ok "evidence records S0 FAIL, no later step, verdict FAIL" || bad "evidence after S0 refusal"
grep -q "evidence finalized" "$T/out" && ok "evidence is finalized even when the run is refused" || bad "evidence finalize on refusal"

# restore / rollback / cleanup
echo "kind=deploy-slot run=fi-c1" > "$T/mc"
export BO_MARKETPLACE_READY_URL="$U/mp-ready"
BO_RELEASE_ENV_FILE="$T/held.env" rc 1 "restore fails while the hold key is still in release.env" bash "$W" restore --execute --run-id c1
rc 0 "restore passes when the hold is gone and readiness is 200" env BO_RELEASE_ENV_FILE="$T/notheld.env" bash "$W" restore --execute --run-id c1
echo "/mp-ready=502" > "$T/codes"; rc 1 "restore fails while the Marketplace answers 502" env BO_RELEASE_ENV_FILE="$T/notheld.env" bash "$W" restore --execute --run-id c2; : > "$T/codes"
rc 1 "cleanup fails when the clean-up command fails" env BO_CLEANUP_CMD=false bash "$W" cleanup --execute --run-id c1 --lock-file "$T/mc"
echo "kind=deploy-slot run=fi-c3" > "$T/mc3"
echo "/=404" > "$T/codes"; rc 0 "cleanup passes: command ok and the synthetic site host answers 404" bash "$W" cleanup --execute --run-id c3 --lock-file "$T/mc3"; : > "$T/codes"
echo "/=200" > "$T/codes"; rc 1 "cleanup fails while the synthetic site is still served (200)" bash "$W" cleanup --execute --run-id c3 --lock-file "$T/mc3"; : > "$T/codes"
rc 0 "rollback command and readiness ok" bash "$W" rollback --execute --run-id c3 --lock-file "$T/mc3"
rc 1 "rollback fails when the command fails" env BO_ROLLBACK_CMD=false bash "$W" rollback --execute --run-id c3 --lock-file "$T/mc3"
echo "---- $PASS passed, $FAILN failed"; [ "$FAILN" = 0 ]
