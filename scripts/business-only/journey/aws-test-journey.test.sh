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
# Q-787 F2: both pilot hosts are refused by the shell guard, even when BO_EXTRA_TEST_HOSTS names them
for ph in clinics.test.kiorly.com d92iz83i79c05.cloudfront.net x.clinics.test.kiorly.com; do
  BO_EXTRA_TEST_HOSTS="$ph" BO_PROVIDER_BASE_URL="https://$ph" BO_EDGE_BASE_URL=http://127.0.0.1:9 BO_SITE_HOST=bo-synth-a.test.example rc 3 "--execute against pilot host $ph (even if named in BO_EXTRA_TEST_HOSTS)" bash "$S" --execute --run-id r1 --lock-file "$T/m"; grep -q "pilot host" "$T/out" && ok "refusal names the pilot host rule ($ph)" || bad "refusal for $ph is not the pilot rule"
done
# Q-787 review B1: URL-parsing tricks (authority delimiters, userinfo, encodings, whitespace, literals) never get past the origin guard, for BOTH pilot hosts, even when BO_EXTRA_TEST_HOSTS names the pilot. Offline: the guard refuses before any call.
bypass_forms() { local h="$1" H; H="$(printf '%s' "$1" | tr 'a-z' 'A-Z')"; printf '%s\n' \
  "https://$h?@a.test.kiorly.com" "https://$h?x=@a.test.kiorly.com" "https://$h#@a.test.kiorly.com" "https://$h\\@a.test.kiorly.com" "https://$h\\a.test.kiorly.com" "https://$h%40a.test.kiorly.com" "https://$h%2e" "https://$h%2E/api/v1" \
  "https://a.test.kiorly.com@$h" "https://a.test.kiorly.com:x@$h/api/v1" "https://user:pw@$h/api/v1" "https://@$h/api/v1" "https://$h." "https://$h./api/v1" "https://$H/api/v1" "https://$H.:443/api/v1" "https://$h:443/api/v1" "https://$h:8443" "https://$h:" "https://$h:99999/x" \
  "https://x.$h/api/v1" "https://$h/api/v1?host=a.test.kiorly.com" "https://$h/api/v1#a.test.kiorly.com" "//$h/api/v1" "https:$h/api/v1" "HTTPS://$h/" "https://$h /api/v1" " https://$h/api/v1"
  printf 'https://%s\t/api/v1\n' "$h"; printf 'https://%s\r/api/v1\n' "$h"; printf 'ht\ttps://%s/api/v1\n'  "$h"; }
other_bad_forms() { printf '%s\n' "https://127.0.0.1/api" "http://127.0.0.1@clinics.test.kiorly.com:3000/api" "http://[::1]:3000/api" "http://[::ffff:127.0.0.1]:3000/api" "http://2130706433/api" "http://0x7f.0.0.1:3000/api" "https://staging.test.kiorly.com?x=1" "https://staging.test.kiorly.com/api#f" "https://staging.test.kiorly.com/%2e%2e/x" "https://staging.test.kiorly.com/a b" "https://a@staging.test.kiorly.com/api" "https://staging.test.kiorly.com\\api"; }
# Q-787 review P2-1: the fetched URL is base + BO_API_PREFIX (+ site id); the COMPOSED URL is guarded, so the userinfo trick through the prefix never reaches the pilot. Offline: refused before any call.
for ph in clinics.test.kiorly.com d92iz83i79c05.cloudfront.net; do for pfx in "@$ph/x" "@$ph" ":443@$ph/x" "\\\\$ph" "?@$ph" "#@$ph" "%40$ph" "/api/v1?x=@$ph" "api/v1" "/a b" "//$ph/x"; do
  BO_API_PREFIX="$pfx" BO_PROVIDER_BASE_URL=https://good.test.kiorly.com BO_EDGE_BASE_URL=http://127.0.0.1:9 BO_SITE_HOST=bo-synth-a.test.example bash "$S" --execute --run-id r1 --lock-file "$T/m" >"$T/out" 2>&1; r=$?
  { [ "$r" = 3 ] && grep -q "composed" "$T/out"; } && : || bad "BO_API_PREFIX $(printf '%q' "$pfx") must be refused by the composed-URL guard (rc=$r)"
done; done
for sid in "a@clinics.test.kiorly.com" "a/../../b" "a?x" "a#x" "a b" "a%40b" 'a\\b'; do
  BO_SITE_ID="$sid" BO_PROVIDER_BASE_URL=https://good.test.kiorly.com BO_EDGE_BASE_URL=http://127.0.0.1:9 BO_SITE_HOST=bo-synth-a.test.example bash "$S" --execute --run-id r1 --lock-file "$T/m" >"$T/out" 2>&1; r=$?
  { [ "$r" = 3 ] && grep -q "composed" "$T/out"; } && : || bad "BO_SITE_ID $(printf '%q' "$sid") must be refused by the composed-URL guard (rc=$r)"
done
ok "composed-URL guard: userinfo, authority and path tricks through BO_API_PREFIX and BO_SITE_ID refused (rc 3)"
nb=0
for ph in clinics.test.kiorly.com d92iz83i79c05.cloudfront.net; do
  while IFS= read -r f; do nb=$((nb+1))
    BO_EXTRA_TEST_HOSTS="$ph,x.$ph" BO_PROVIDER_BASE_URL="$f" BO_EDGE_BASE_URL=http://127.0.0.1:9 BO_SITE_HOST=bo-synth-a.test.example bash "$S" --execute --run-id r1 --lock-file "$T/m" >"$T/out" 2>&1; r=$?
    { [ "$r" = 3 ] && grep -Eq "pilot host|not a TEST origin" "$T/out"; } && : || bad "provider URL form $(printf '%q' "$f") must be refused by the origin guard (rc=$r)"
    BO_EXTRA_TEST_HOSTS="$ph" BO_PROVIDER_BASE_URL=http://127.0.0.1:9 BO_EDGE_BASE_URL=http://127.0.0.1:9 BO_DIRECT_BASE_URL="$f" BO_SITE_HOST=bo-synth-a.test.example bash "$S" --execute --run-id r1 --lock-file "$T/m" >"$T/out" 2>&1; r=$?
    { [ "$r" = 3 ] && grep -Eq "pilot host|not a TEST origin" "$T/out"; } && : || bad "direct URL form $(printf '%q' "$f") must be refused by the origin guard (rc=$r)"
  done < <(bypass_forms "$ph")
done
[ "$nb" -gt 50 ] && ok "$nb pilot-bypass URL forms refused on BO_PROVIDER_BASE_URL and BO_DIRECT_BASE_URL (both pilot hosts)" || bad "bypass form count $nb"
no=0; while IFS= read -r f; do no=$((no+1))
  BO_PROVIDER_BASE_URL="$f" BO_EDGE_BASE_URL=http://127.0.0.1:9 BO_SITE_HOST=bo-synth-a.test.example bash "$S" --execute --run-id r1 --lock-file "$T/m" >"$T/out" 2>&1; r=$?
  [ "$r" = 3 ] && grep -Eq "pilot host|not a TEST origin" "$T/out" || bad "odd URL $(printf '%q' "$f") must be refused (rc=$r)"
done < <(other_bad_forms); ok "$no other odd URL forms refused"
BO_READY_URL="https://clinics.test.kiorly.com?@a.test.kiorly.com" BO_PROVIDER_BASE_URL=http://127.0.0.1:9 BO_EDGE_BASE_URL=http://127.0.0.1:9 BO_SITE_HOST=bo-synth-a.test.example rc 3 "BO_READY_URL is origin-guarded too (pilot with ?@)" bash "$S" --execute --run-id r1 --lock-file "$T/m"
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
    if (process.env.STUB_HOSTAWARE === "1" && host === "bo-synth-unknown.invalid") { res.statusCode = 404; return res.end("x"); }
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

# Q-440 G6 (condition C-G6): S11 is green only for the signed P1-P4 sequence (slots 200, hold 201 twice with one id, confirm 201 twice with one appointment, read 200)
# plus the N0 (before the gate: 403 FEATURE_DISABLED scope global, recorded earlier in the same run) and N1 (tenant B org OFF: 403 FEATURE_DISABLED scope org) shapes.
# An unsigned call, and a 401, 403, 404 or any other 4xx answer, is FAIL. The double below plays the direct-site API: route first (unknown route 404, as Nest does),
# then the DirectSiteAuthGuard checks (all five headers, key, secret, skew, nonce, base64url HMAC-SHA256 over the canonical string), then the service rules.
DKEY="ic_dsite_synthetic_s11"; DSEC="synthetic-placeholder-not-a-real-secret-s11"; DSRV=0
trap 'kill $SRV $E1 $E2 $DSRV 2>/dev/null; rm -rf "$T"' EXIT
cat > "$T/direct.mjs" <<'JS'
import { createServer } from "node:http"; import { createHash, createHmac } from "node:crypto"; import { appendFileSync, writeFileSync } from "node:fs";
const [, , portFile, logFile] = process.argv; const { STUB_MODE = "strict", STUB_GATE = "on", STUB_FAULT = "", STUB_KEY, STUB_SECRET } = process.env;
const A = "clinic-a1", B = "clinic-b1", P = "/api/v1/direct/v1"; const nonces = new Set(), holds = new Map(), bookings = new Map(); let seq = 0;
const send = (res, code, body) => { res.statusCode = code; res.setHeader("content-type", "application/json"); res.end(JSON.stringify(body)); };
const off = (scope) => ({ statusCode: 403, code: "FEATURE_DISABLED", key: "clinic.direct_site_api_v1", scope, message: "This capability is temporarily unavailable.", messageAr: "x" });
const ROUTES = [["GET", /^\/api\/v1\/direct\/v1\/clinics\/([^/]+)\/slots$/, "slots"], ["POST", /^\/api\/v1\/direct\/v1\/holds$/, "hold"], ["POST", /^\/api\/v1\/direct\/v1\/bookings$/, "confirm"],
  ["GET", /^\/api\/v1\/direct\/v1\/bookings\/([^/]+)$/, "read"], ["POST", /^\/api\/v1\/direct\/v1\/bookings\/([^/]+)\/cancel$/, "cancel"]];
createServer((req, res) => { const chunks = []; req.on("data", (c) => chunks.push(c)); req.on("end", () => {
  const raw = Buffer.concat(chunks); const path = req.url.split("?")[0]; const h = (n) => req.headers[n];
  const signed = ["x-kiorly-client-key", "x-kiorly-client-secret", "x-kiorly-timestamp", "x-kiorly-nonce", "x-kiorly-signature"].every((n) => Boolean(h(n)));
  let valid = false;
  if (signed) {
    const canonical = `${h("x-kiorly-timestamp")}\n${h("x-kiorly-nonce")}\n${req.method}\n${path}\n${createHash("sha256").update(raw).digest("hex")}`;
    valid = h("x-kiorly-client-key") === STUB_KEY && h("x-kiorly-client-secret") === STUB_SECRET && Math.abs(Date.now() - Number(h("x-kiorly-timestamp"))) <= 300000
      && !nonces.has(h("x-kiorly-nonce")) && createHmac("sha256", STUB_SECRET).update(canonical).digest("base64url") === h("x-kiorly-signature");
    nonces.add(h("x-kiorly-nonce"));
  }
  appendFileSync(logFile, JSON.stringify({ method: req.method, path, signed, valid, idem: h("idempotency-key") ?? null }) + "\n");
  if (STUB_MODE.startsWith("force:")) { const c = Number(STUB_MODE.slice(6)); return send(res, c, { statusCode: c, code: "STUB_FORCED" }); }
  let m = null, kind = null; for (const [meth, re, k] of ROUTES) { const x = req.method === meth && path.match(re); if (x) { m = x; kind = k; break; } }
  if (!kind) return send(res, 404, { statusCode: 404, message: `Cannot ${req.method} ${path}`, error: "Not Found" });
  if (!valid) return send(res, 401, { statusCode: 401, message: "Missing direct-site auth headers", error: "Unauthorized" });
  const body = raw.length ? JSON.parse(String(raw)) : {}; const key = h("idempotency-key");
  if (kind === "slots") {
    if ((m[1] !== A && m[1] !== B) || (m[1] === B && STUB_FAULT === "n1-not-allowed")) return send(res, 403, { statusCode: 403, code: "DIRECT_SITE_CLINIC_NOT_ALLOWED" });
    if (STUB_GATE !== "on") return send(res, 403, off("global"));
    if (m[1] === B) return send(res, 403, off(STUB_FAULT === "n1-scope-global" ? "global" : "org"));
    return send(res, 200, { clinicId: A, channel: STUB_FAULT === "slots-marketplace" ? "MARKETPLACE" : "DIRECT", slots: [{ startsAt: "2027-01-04T07:00:00.000Z", endsAt: "2027-01-04T07:30:00.000Z" }] });
  }
  if (STUB_GATE !== "on") return send(res, 403, off("global"));
  if (kind === "hold") { if (!holds.has(key) || STUB_FAULT === "hold-new-id") holds.set(key, `hold-${++seq}`); return send(res, 201, { id: holds.get(key), externalRef: key, clinicId: body.clinicId, startsAt: body.startsAt }); }
  if (kind === "confirm") {
    if (!bookings.has(key) || STUB_FAULT === "booking-new-id") bookings.set(key, `appt-${++seq}`);
    return send(res, STUB_FAULT === "confirm-200" ? 200 : 201, { appointmentId: bookings.get(key), externalReference: key, bookingSource: STUB_FAULT === "source-marketplace" ? "KIORLY_MARKETPLACE" : "CLINIC_LINK", status: "CONFIRMED" });
  }
  const ref = decodeURIComponent(m[1]); const id = bookings.get(ref);
  if (!id) return send(res, 404, { statusCode: 404, message: "Booking not found" });
  if (kind === "read") return send(res, 200, { appointmentId: STUB_FAULT === "p4-other" ? "appt-other" : id, externalReference: ref, bookingSource: "CLINIC_LINK", status: "CONFIRMED" });
  return send(res, 200, { appointmentId: id, externalReference: ref, bookingSource: "CLINIC_LINK", status: "CANCELLED" });
}); }).listen(0, "127.0.0.1", function () { writeFileSync(portFile, String(this.address().port)); });
JS
dstub() { # dstub <mode strict|force:NNN> <gate on|off> [fault]: (re)starts the direct-site double with an empty request log
  [ "$DSRV" = 0 ] || { kill "$DSRV" 2>/dev/null; wait "$DSRV" 2>/dev/null; }; rm -f "$T/dport"; : > "$T/dlog"
  STUB_MODE="$1" STUB_GATE="$2" STUB_FAULT="${3:-}" STUB_KEY="$DKEY" STUB_SECRET="$DSEC" node "$T/direct.mjs" "$T/dport" "$T/dlog" & DSRV=$!
  for _ in $(seq 1 50); do [ -s "$T/dport" ] && break; sleep 0.1; done; DPORT=$(cat "$T/dport"); }
g6run() { # g6run <run-id> <phase n0|booking> [VAR=value ...]: one edge invocation with the S11 inputs pointed at the double
  local id="$1" phase="$2"; shift 2; echo "kind=none run=fi-$id" > "$T/m-$id"
  env BO_LOCK_KIND=none BO_STEPS=edge BO_PROVIDER_BASE_URL="http://127.0.0.1:$PORT" BO_EDGE_BASE_URL="http://127.0.0.1:$PORT" BO_SITE_HOST=bo-synth-a.test.example \
    BO_DIRECT_BASE_URL="http://127.0.0.1:$DPORT/api/v1" BO_DIRECT_CLIENT_KEY="$DKEY" BO_DIRECT_CLIENT_SECRET="$DSEC" BO_DIRECT_PHASE="$phase" \
    BO_DIRECT_CLINIC_A=clinic-a1 BO_DIRECT_CLINICIAN_A=doc-a1 BO_DIRECT_TYPE_A=type-a1 BO_DIRECT_CLINIC_B=clinic-b1 BO_DIRECT_PATIENT_PHONE=+10000000000 \
    "$@" bash "$S" --execute --run-id "$id" --lock-file "$T/m-$id" >"$T/out" 2>&1; }
s11_is() { grep -q "^S11 $1" "$T/out"; }
unsigned_count() { grep -c '"signed":false' "$T/dlog" || true; }

# an unsigned or refused answer is never green: 401, 403, 404 and every other 4xx make S11 FAIL
for c in 401 403 404 400 409 422 429; do
  dstub "force:$c" on; g6run "g6f$c" booking
  s11_is FAIL && ok "S11 FAIL when the direct API answers $c" || { bad "S11 must FAIL on $c"; grep "^S11" "$T/out" | sed 's/^/     /'; }
done
# the old false green: an unsigned GET of the non-route /direct/v1/slots answers 404 (no such route) and must not count
dstub strict on; g6run g6old booking
grep -q '"path":"/api/v1/direct/v1/slots"' "$T/dlog" && bad "S11 still calls the non-route /direct/v1/slots" || ok "S11 never calls the non-route /direct/v1/slots"
# booking phase without N0 recorded for this run id: FAIL even though P1-P4 and N1 succeed
s11_is FAIL && grep "^S11 FAIL" "$T/out" | grep -q "N0" && ok "S11 FAIL without N0 recorded earlier in the same run" || { bad "S11 must FAIL without N0"; grep "^S11" "$T/out" | sed 's/^/     /'; }
# the full sequence: N0 before the gate, then P1-P4 and N1 after it, same run id
dstub strict off; g6run g6ok n0
grep -q "^S11-N0 PASS" "$T/out" && ok "N0: signed slots before the gate = 403 FEATURE_DISABLED scope global gives S11-N0 PASS" || { bad "N0 should PASS"; grep "^S11" "$T/out" | sed 's/^/     /'; }
! s11_is PASS && ok "the N0 phase alone never prints S11 PASS" || bad "N0 phase printed S11 PASS"
[ "$(unsigned_count)" = 0 ] && [ -s "$T/dlog" ] && ! grep -q '"valid":false' "$T/dlog" && ok "N0 call is signed and verifies (0 unsigned)" || bad "N0 call unsigned or invalid"
dstub strict on; g6run g6ok booking
s11_is PASS && ok "S11 PASS for N0 + signed P1-P4 + N1" || { bad "S11 should PASS"; grep "^S11" "$T/out" | sed 's/^/     /'; }
grep -q "^S11c PASS" "$T/out" && ok "the synthetic booking is cancelled afterwards (200)" || bad "S11c cancel"
[ "$(unsigned_count)" = 0 ] && ! grep -q '"valid":false' "$T/dlog" && ok "every S11 call is signed and verifies (0 unsigned, 0 invalid)" || bad "unsigned or invalid S11 call: $(unsigned_count) unsigned"
seqd="$(node -e 'const l=require("fs").readFileSync(process.argv[1],"utf8").trim().split("\n").map(JSON.parse);console.log(l.map(x=>x.method+" "+x.path.replace(/clinics\/[^/]+/,"clinics/:c").replace(/bookings\/[^/]+/,"bookings/:r")).join(","))' "$T/dlog")"
[ "$seqd" = "GET /api/v1/direct/v1/clinics/:c/slots,POST /api/v1/direct/v1/holds,POST /api/v1/direct/v1/holds,POST /api/v1/direct/v1/bookings,POST /api/v1/direct/v1/bookings,GET /api/v1/direct/v1/bookings/:r,GET /api/v1/direct/v1/clinics/:c/slots,POST /api/v1/direct/v1/bookings/:r/cancel" ] \
  && ok "call order: slots, hold x2, confirm x2, read by ref, N1 slots, cancel" || bad "call order: $seqd"
node -e 'const l=require("fs").readFileSync(process.argv[1],"utf8").trim().split("\n").map(JSON.parse);const k=l.filter(x=>x.method==="POST"&&!x.path.endsWith("/cancel")).map(x=>x.idem);const r=l.find(x=>x.method==="GET"&&x.path.includes("/bookings/"));process.exit(k.length===4&&new Set(k).size===1&&k[0]&&r&&r.path.endsWith("/"+encodeURIComponent(k[0]))?0:1)' "$T/dlog" \
  && ok "one Idempotency-Key for both holds and both confirms; the read uses the same ref (never a new key)" || bad "idempotency key handling"
! grep -rq "$DSEC" "$T/out" "$FI_EVIDENCE_DIR/g6ok" && ok "the client secret never appears in output or evidence" || bad "secret leaked"
grep -q $'^S11\tGET\t/api/v1/direct/v1/clinics/:clinicId/slots\t200' "$FI_EVIDENCE_DIR/g6ok/requests.tsv" && ! grep -q "clinic-a1" "$FI_EVIDENCE_DIR/g6ok/requests.tsv" \
  && ok "requests.tsv records route templates and codes, no ids" || bad "requests.tsv S11 rows"
# a wrong shape or code anywhere in the sequence is FAIL (N0 is recorded first each time)
for f in n1-scope-global n1-not-allowed slots-marketplace hold-new-id booking-new-id confirm-200 source-marketplace p4-other; do
  dstub strict off; g6run "g6x-$f" n0; dstub strict on "$f"; g6run "g6x-$f" booking
  s11_is FAIL && ok "S11 FAIL on fault $f" || { bad "S11 must FAIL on fault $f"; grep "^S11" "$T/out" | sed 's/^/     /'; }
done
# N0 that answers 200 (gate already open) is not the N0 shape, and the later booking phase is then FAIL
dstub strict on; g6run g6n0open n0
grep -q "^S11-N0 FAIL" "$T/out" && ok "N0 FAIL when slots answer 200 before the gate" || bad "N0 should FAIL on 200"
g6run g6n0open booking; s11_is FAIL && ok "S11 FAIL after a failed N0" || bad "S11 after failed N0"
# inputs: a prod-looking direct URL is refused before any call; missing synthetic inputs are BLOCKED, never green
dstub strict on; g6run g6prod booking BO_DIRECT_BASE_URL=https://api.prod.example.invalid/api/v1; r=$?
[ "$r" = 3 ] && [ ! -s "$T/dlog" ] && ok "a prod-looking BO_DIRECT_BASE_URL is refused (rc=3, 0 calls)" || bad "prod direct URL (rc=$r)"
dstub strict on; g6run g6nophone booking BO_DIRECT_PATIENT_PHONE=
grep -q "^S11 BLOCKED" "$T/out" && ok "S11 BLOCKED (not green) without the synthetic patient phone" || { bad "S11 should be BLOCKED without inputs"; grep "^S11" "$T/out" | sed 's/^/     /'; }
# exit code (the gate evidence): with a host-aware site double S10 passes, so only S11 decides the exit status
STUB_HOSTAWARE=1 node "$T/stub.mjs" "$T/port-h" & SRVH=$!; for _ in $(seq 1 30); do [ -s "$T/port-h" ] && break; sleep 0.1; done; PORTH=$(cat "$T/port-h")
trap 'kill $SRV $E1 $E2 $DSRV $SRVH 2>/dev/null; rm -rf "$T"' EXIT
H=(BO_PROVIDER_BASE_URL="http://127.0.0.1:$PORTH" BO_EDGE_BASE_URL="http://127.0.0.1:$PORTH")
dstub strict off; g6run g6rc n0 "${H[@]}"; r=$?
[ "$r" = 0 ] && grep -q "^S10 PASS" "$T/out" && ok "exit 0 when S10 and S11-N0 pass (control)" || bad "control N0 run (rc=$r)"
dstub strict on; g6run g6rc booking "${H[@]}"; r=$?
[ "$r" = 0 ] && s11_is PASS && ok "exit 0 when S10 and S11 pass (control)" || bad "control booking run (rc=$r)"
dstub strict on; g6run g6rc booking "${H[@]}" BO_DIRECT_CLIENT_KEY=; r=$?
[ "$r" != 0 ] && grep -q "^S10 PASS" "$T/out" && grep -q "^S11 BLOCKED" "$T/out" && ok "S11 BLOCKED without the DIRECT_SITE credential exits non-zero" || bad "missing credential must not exit 0 (rc=$r)"
dstub strict on; g6run g6rc booking "${H[@]}" BO_DIRECT_PATIENT_PHONE=; r=$?
[ "$r" != 0 ] && grep -q "^S10 PASS" "$T/out" && grep -q "^S11 BLOCKED" "$T/out" && ok "S11 BLOCKED without synthetic inputs exits non-zero" || bad "missing synthetic input must not exit 0 (rc=$r)"
# Q-799: when cases failed and the signer dependency is the cause, say so once (probe override is for the precondition test only).
# KIORLY_JOURNEY_INJECT_FAIL=1 adds one deterministic failing case; KIORLY_JOURNEY_PROBE_ROOT points the real probe at another root (both for the precondition test only).
[ "${KIORLY_JOURNEY_INJECT_FAIL:-}" = 1 ] && bad "injected failing case (precondition test)"
contracts_probe() { case "${KIORLY_JOURNEY_CONTRACTS_PROBE:-}" in missing) return 1;; present) return 0;; esac
  (cd "${KIORLY_JOURNEY_PROBE_ROOT:-$D/../../..}" && node -e 'require("node:module").createRequire(require("node:path").resolve("apps/api/package.json")).resolve("@kiorly/contracts")' >/dev/null 2>&1); }
if [ "$FAILN" != 0 ] && ! contracts_probe; then echo "PRECONDITION: @kiorly/contracts is not resolvable from apps/api; run npm ci before this self-test (the S11 signed cases fail without it)"; fi
echo "---- $PASS passed, $FAILN failed"; [ "$FAILN" = 0 ]
