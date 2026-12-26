#!/usr/bin/env bash
# Self-test of founder-s04-reviewer.sh (W596). Local doubles only: a stub `aws` on PATH, a python pty to stand in for the founder's terminal. No network, no AWS, no real secret.
set -uo pipefail
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; T="$(mktemp -d)"; PASS=0; FAILN=0
trap 'rm -rf "$T"' EXIT
ok() { PASS=$((PASS+1)); echo "ok   $1"; }; bad() { FAILN=$((FAILN+1)); echo "FAIL $1"; }
S="$D/founder-s04-reviewer.sh"
command -v python3 >/dev/null || { echo "SKIP: python3 missing"; exit 0; }
mkdir -p "$T/bin"
cat > "$T/bin/aws" <<'STUB'
#!/usr/bin/env bash
echo "$*" >> "$AWS_STUB_DIR/argv.log"
case "$1 $2" in
  "sts get-caller-identity") echo "${STUB_ARN:-arn:aws:sts::000000000000:assumed-role/kiorly-test-e2e-seed/kx-e2e-founder}" ;;
  "lambda get-function-configuration") if [ -n "${STUB_CFG:-}" ]; then echo "$STUB_CFG"; else echo '{"SEED_HANDLER_PROTOCOL":"2","SEED_TARGET_ENV":"demo","KIORLY_ENV":"demo","DEMO_SEED_ALLOWED":"true","SEED_EXPECTED_DB_NAME":"clinic","SEED_ARTIFACT_VERSION":"abc123","SEED_ALLOWED_OPERATIONS":"demo.seed,fixture.kx-s04-reviewer"}'; fi ;;
  "lambda list-functions") echo "${STUB_FN:-kiorly-clinics-management-demo-DbSeedFn00D53A35-kU07N0kXvYAX}" ;;
  "lambda invoke")
    args=("$@"); out=""; payload=""
    for i in "${!args[@]}"; do [ "${args[$i]}" = "--payload" ] && payload="${args[$((i+1))]#fileb://}"; done
    for a in "${args[@]}"; do case "$a" in --*|fileb://*|lambda|invoke) ;; esac; done
    out="${args[$(( ${#args[@]} - 3 ))]}"   # <outfile> --output json
    cp "$payload" "$AWS_STUB_DIR/payload.captured"; stat -c '%a' "$payload" > "$AWS_STUB_DIR/mode" 2>/dev/null || stat -f '%Lp' "$payload" > "$AWS_STUB_DIR/mode"
    echo "$payload" > "$AWS_STUB_DIR/payload.path"
    echo '{"ok":true,"steps":[{"name":"kx-s04-reviewer","exit":0}]}' > "$out"
    LOG="$(printf 'START\nkx-s04-reviewer status: {"reviewerExists":true}\n[demo-seed] noise\nEND\n' | base64 | tr -d '\n')"
    echo "{\"StatusCode\":200,\"LogResult\":\"$LOG\"}" ;;
esac
STUB
chmod +x "$T/bin/aws"
export AWS_STUB_DIR="$T"; export PATH="$T/bin:$PATH"; unset CI GITHUB_ACTIONS KX_DEMO_SEED_FN

rc() { local want="$1" name="$2"; shift 2; "$@" >"$T/out" 2>&1; local r=$?; [ "$r" = "$want" ] && ok "$name (rc=$r)" || { bad "$name (rc=$r, want $want)"; sed 's/^/    /' "$T/out" | head -8; }; }
# pty driver: runs the script under a pseudo-terminal and types the given lines at the prompts
cat > "$T/drive_tty.py" <<'PY'
import os, pty, sys, time, select
cmd = sys.argv[1:-1]; lines = sys.argv[-1].split("\\n") if sys.argv[-1] else []
pid, fd = pty.fork()
if pid == 0:
    os.execvp(cmd[0], cmd)
out = b""; sent = 0; deadline = time.time() + 30
while time.time() < deadline:
    r, _, _ = select.select([fd], [], [], 0.3)
    if r:
        try: d = os.read(fd, 4096)
        except OSError: break
        if not d: break
        out += d
        if (out.endswith(b": ") or out.endswith(b":    ") ) and sent < len(lines):
            os.write(fd, (lines[sent] + "\n").encode()); sent += 1
_, status = os.waitpid(pid, 0)
open(os.environ["PTY_OUT"], "wb").write(out)
sys.exit(os.waitstatus_to_exitcode(status))
PY
PTY() { PTY_OUT="$T/ptyout" python3 "$T/drive_tty.py" "$@"; }
SECRET='Totally-Synthetic-Founder-Choice-77'

rc 0 "plan is the default and calls nothing" bash "$S"; [ ! -e "$T/argv.log" ] && ok "plan made no AWS call" || bad "plan called aws"
grep -q 'Demo stack only' "$T/out" && ok "plan names the Demo stack" || bad "plan text"
rc 3 "unknown command refused" bash "$S" frobnicate
CI=true rc 3 "refused in CI" bash "$S" status
STUB_ARN="arn:aws:iam::000000000000:user/some-base-user" rc 3 "the base IAM user (no MFA session) is refused" bash "$S" status
STUB_ARN="arn:aws:sts::000000000000:assumed-role/kiorly-test-tofu-apply/kx-test-apply-x" rc 3 "another role is refused" bash "$S" status
STUB_FN="kiorly-clinics-management-DbSeedFn00D53A35-sfJyOINf6PM7" rc 3 "the pilot seed function is refused" bash "$S" status
STUB_FN="kiorly-clinics-management-demo-DbSeedFn00D53A35-aaaa kiorly-clinics-management-DbSeedFn00D53A35-sfJyOINf6PM7" rc 3 "two functions are refused" bash "$S" status
KX_DEMO_SEED_FN="kiorly-clinics-management-prod-DbSeedFnX-y" rc 3 "an override outside the Demo pattern is refused" bash "$S" status
: > "$T/argv.log"
rc 0 "status invokes the Demo function read-only and prints only the status line" bash "$S" status
grep -q '^kx-s04-reviewer status:' "$T/out" && ! grep -q 'noise' "$T/out" && ok "only kx-s04-reviewer log lines are shown" || bad "log filtering"
[ "$(cat "$T/payload.captured")" = '{"protocol":2,"operation":"fixture.kx-s04-reviewer","dryRun":false,"target":{"environment":"demo","database":"clinic"},"artifactVersion":"abc123","args":{"action":"status"}}' ] && ok "status payload is protocol 2 with the function's own target and version" || bad "status payload: $(cat "$T/payload.captured")"
rc 0 "dry validates without writing" bash "$S" dry; grep -q '"dryRun":true' "$T/payload.captured" && ok "dry payload sets dryRun" || bad "dry payload"
# the old-image protection: a function without the contract (or without the operation, or without a Demo declaration) is never sent anything
: > "$T/argv.log"; rm -f "$T/payload.captured"
STUB_CFG='{"KIORLY_ENV":"demo","DEMO_SEED_ALLOWED":"true"}' rc 3 "an image that predates the seed contract is refused" bash "$S" status; grep -q "predates the seed contract" "$T/out" && ok "names the reason" || { bad "reason"; cat "$T/out"; }
STUB_CFG='{"SEED_HANDLER_PROTOCOL":"2","SEED_TARGET_ENV":"demo","DEMO_SEED_ALLOWED":"true","SEED_EXPECTED_DB_NAME":"clinic","SEED_ARTIFACT_VERSION":"v","SEED_ALLOWED_OPERATIONS":"demo.seed"}' rc 3 "a function that does not allow the operation is refused" bash "$S" status
STUB_CFG='{"SEED_HANDLER_PROTOCOL":"2","SEED_TARGET_ENV":"production","DEMO_SEED_ALLOWED":"true","SEED_EXPECTED_DB_NAME":"clinic","SEED_ARTIFACT_VERSION":"v","SEED_ALLOWED_OPERATIONS":"fixture.kx-s04-reviewer"}' rc 3 "a production declaration is refused" bash "$S" status
STUB_CFG='{"SEED_HANDLER_PROTOCOL":"2","SEED_TARGET_ENV":"demo","SEED_EXPECTED_DB_NAME":"clinic","SEED_ARTIFACT_VERSION":"v","SEED_ALLOWED_OPERATIONS":"fixture.kx-s04-reviewer"}' rc 3 "a function without DEMO_SEED_ALLOWED is refused" bash "$S" status
! grep -q 'lambda invoke' "$T/argv.log" && ok "none of the refusals reached lambda invoke" || bad "invoke reached on refusal"
rc 0 "retire" bash "$S" retire; grep -q '"action":"retire"' "$T/payload.captured" && ! grep -q reviewerPassword "$T/payload.captured" && ok "retire payload carries no password" || bad "retire payload"
rc 3 "ensure without a terminal is refused" bash "$S" ensure </dev/null
: > "$T/argv.log"; rm -f "$T/payload.captured"
PTY bash "$S" ensure "$SECRET\\n$SECRET"; r=$?
[ "$r" = 0 ] && ok "ensure succeeds under a terminal (rc=0)" || { bad "ensure rc=$r"; cat "$T/ptyout" | head -20; }
grep -q '"action":"ensure"' "$T/payload.captured" && grep -q '"reviewerPassword"' "$T/payload.captured" && grep -q "$SECRET" "$T/payload.captured" && ok "the payload file carried the chosen password to the invoke call" || bad "payload content"
[ "$(cat "$T/mode")" = 600 ] && ok "payload file mode was 600 at invoke time" || bad "payload mode $(cat "$T/mode")"
[ -s "$T/argv.log" ] && ! grep -q "$SECRET" "$T/argv.log" && ok "the password is not in any aws argument" || bad "password in argv"
[ -s "$T/ptyout" ] && ! grep -q "$SECRET" "$T/ptyout" && ok "the password is not echoed to the terminal" || bad "password echoed"
[ -s "$T/payload.path" ] && [ ! -e "$(cat "$T/payload.path")" ] && ok "the payload file and its directory are gone after the run" || bad "payload file left behind"
[ -s "$T/payload.path" ] && [ ! -d "$(dirname "$(cat "$T/payload.path")")" ] && ok "the temp directory is gone" || bad "temp directory left"
grep -q 'Next: sign in' "$T/ptyout" && ok "prints next steps without any secret" || bad "next steps"
PTY bash "$S" ensure "$SECRET\\nsomething-else-entirely-1"; [ "$?" = 3 ] && ok "mismatched entries are refused" || bad "mismatch accepted"
PTY bash "$S" ensure "short\\nshort"; [ "$?" = 3 ] && ok "a short password is refused" || bad "short accepted"
PTY bash "$S" ensure "My-Reviewer-Pass-12345\\nMy-Reviewer-Pass-12345"; [ "$?" = 3 ] && grep -q "account or product name" "$T/ptyout" && ok "a password containing 'reviewer' is refused with a reason" || bad "reviewer substring accepted"
PTY bash "$S" ensure "Pass-KiOrLy-1234567890\\nPass-KiOrLy-1234567890"; [ "$?" = 3 ] && grep -q "account or product name" "$T/ptyout" && ok "a password containing 'kiorly' (any case) is refused with a reason" || bad "kiorly substring accepted"
PTY bash "$S" ensure " leading-space-pass-123\\n leading-space-pass-123"; [ "$?" = 3 ] && grep -q "whitespace" "$T/ptyout" && ok "leading whitespace is refused with a reason" || bad "leading whitespace accepted"
PTY bash "$S" ensure "trailing-space-pass-123 \\ntrailing-space-pass-123 "; [ "$?" = 3 ] && grep -q "whitespace" "$T/ptyout" && ok "trailing whitespace is refused with a reason" || bad "trailing whitespace accepted"
[ -s "$T/ptyout" ] && ! grep -q "$SECRET" "$T/ptyout" && ok "refusals do not echo the entry" || bad "echo on refusal"
echo; echo "founder-s04-reviewer.test.sh: $PASS passed, $FAILN failed"; [ "$FAILN" = 0 ]
