#!/usr/bin/env bash
# S04 Demo-only reviewer: founder helper (W596). Runs in the FOUNDER'S OWN terminal with the founder's own scoped AWS session. An agent never runs `ensure`.
#
#   founder-s04-reviewer.sh plan                 # default: prints the steps, calls nothing
#   founder-s04-reviewer.sh dry                  # validates the request against the function (dryRun): shows the plan, writes nothing
#   founder-s04-reviewer.sh status               # read-only: booleans and counts from the Demo seed function (no password involved)
#   founder-s04-reviewer.sh ensure               # you type the reviewer password twice (hidden); it goes into a mode-600 temp file, is sent once, and the file is destroyed
#   founder-s04-reviewer.sh retire               # deactivate the reviewer, replace its password with an unknown value, remove the authenticator, revoke sessions
#
# Payload (seed contract protocol 2, W597): {protocol:2, operation:"fixture.kx-s04-reviewer", target, artifactVersion, args}. The target and version are READ from the function's own configuration, and the
# script REFUSES unless the function declares SEED_HANDLER_PROTOCOL=2 and allows this operation: an image from before the contract ignores unknown keys and could run a full seed, so it never receives a payload.
# Guards: not in CI; the AWS identity must be the scoped e2e-seed role session (the MFA-gated session you opened yourself); the target must be the Demo stack's seed function
# (exact name pattern kiorly-clinics-management-demo-DbSeedFn*), never the pilot or LIVE one. The password is never put in argv, never echoed, never logged, never written outside the
# temp file (mode 600, removed on every exit path). The function itself refuses unless it is the Demo stack (DEMO_SEED_ALLOWED, non-production tag, synthetic fixture present).
set -uo pipefail
REGION="${AWS_REGION:-eu-central-1}"
FN_RE='^kiorly-clinics-management-demo-DbSeedFn[A-Za-z0-9]+-[A-Za-z0-9]+$'
ROLE_RE=':assumed-role/kiorly-test-e2e-seed/kx-e2e-[A-Za-z0-9._@=,+-]+$'
cmd="${1:-plan}"
die() { echo "REFUSED: $*" >&2; exit 3; }

plan() {
  cat <<'TXT'
DRY-RUN (nothing is called). The Demo stack only: https://d1ah2uwlpk1js0.cloudfront.net
 1. Open your scoped session yourself (your helper, your MFA prompt) as the e2e-seed role; run this script in the same terminal.
 2. `ensure`: type the new reviewer password twice (hidden). Nothing is shown or stored by an agent.
 3. Open the Demo site, sign in as the reviewer address printed below with that password. The first screen forces authenticator enrolment (privileged MFA is not bypassed): scan the code, enter the code yourself.
 4. Menu "Doctor verification": review the synthetic applicants (names start with [TEST_ONLY]); approve one with the four checklist items, reject another with a reason.
 5. `retire` when finished (also run it if you stop early). `status` shows whether the account is active. `dry` validates the request against the function without writing.
Reviewer address: s04.reviewer@kx-test-only.kiorly.test (synthetic, Demo only)
TXT
}

guards() {
  [ -z "${CI:-}" ] && [ -z "${GITHUB_ACTIONS:-}" ] || die "not in CI"
  command -v aws >/dev/null || die "aws CLI not found"
  command -v node >/dev/null || die "node not found"
  local arn; arn="$(aws sts get-caller-identity --query Arn --output text 2>/dev/null)" || die "no AWS session; open your scoped e2e-seed session first"
  [[ "$arn" =~ $ROLE_RE ]] || die "the AWS identity is not the scoped e2e-seed role session (kx-e2e-*); open it with your helper and your MFA"
  if [ -n "${KX_DEMO_SEED_FN:-}" ]; then FN="$KX_DEMO_SEED_FN"; else
    FN="$(aws lambda list-functions --region "$REGION" --query "Functions[?starts_with(FunctionName, 'kiorly-clinics-management-demo-DbSeedFn')].FunctionName" --output text 2>/dev/null)" || die "cannot list functions"
  fi
  [[ "$FN" =~ $FN_RE ]] || die "the target function is not exactly one Demo seed function (got '${FN:0:80}')"
  local cfg; cfg="$(aws lambda get-function-configuration --function-name "$FN" --region "$REGION" --query 'Environment.Variables' --output json 2>/dev/null)" || die "cannot read the function configuration (needs lambda:GetFunctionConfiguration on the Demo function)"
  local parsed; parsed="$(printf '%s' "$cfg" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const v=JSON.parse(s)||{};const ops=String(v.SEED_ALLOWED_OPERATIONS||"").split(",").map(x=>x.trim());const env=String(v.SEED_TARGET_ENV||"").toLowerCase();const bad=["prod","production","prd","live"].includes(env)||["prod","production","prd","live"].includes(String(v.KIORLY_ENV||"").toLowerCase());if(String(v.SEED_HANDLER_PROTOCOL)!=="2"){console.log("ERR protocol");return}if(!ops.includes("fixture.kx-s04-reviewer")){console.log("ERR operation");return}if(bad||!env||v.DEMO_SEED_ALLOWED!=="true"){console.log("ERR environment");return}if(!v.SEED_EXPECTED_DB_NAME||!v.SEED_ARTIFACT_VERSION){console.log("ERR identity");return}console.log(["OK",env,v.SEED_EXPECTED_DB_NAME,v.SEED_ARTIFACT_VERSION].join(" "))})')"
  case "$parsed" in
    "ERR protocol") die "this function does not declare SEED_HANDLER_PROTOCOL=2: its image predates the seed contract (an unknown payload could run a full seed); deploy the contract image through the governed path first" ;;
    "ERR operation") die "this function does not allow the operation fixture.kx-s04-reviewer (SEED_ALLOWED_OPERATIONS); deploy the Demo image that includes it first" ;;
    "ERR environment") die "the function does not declare a non-production Demo environment with DEMO_SEED_ALLOWED=true" ;;
    "ERR identity") die "the function does not declare its database identity and artifact version" ;;
    OK\ *) read -r _ T_ENV T_DB T_VER <<<"$parsed" ;;
    *) die "unreadable function configuration" ;;
  esac
}
payload() { # $1 action, $2 dryRun true|false  (no password here; ensure adds it separately)
  node -e 'const [a,d,e,db,v]=process.argv.slice(1);console.log(JSON.stringify({protocol:2,operation:"fixture.kx-s04-reviewer",dryRun:d==="true",target:{environment:e,database:db},artifactVersion:v,args:{action:a}}))' "$1" "$2" "$T_ENV" "$T_DB" "$T_VER"
}

TMPD=""
cleanup() { if [ -n "$TMPD" ] && [ -d "$TMPD" ]; then for f in "$TMPD"/*; do [ -f "$f" ] && { rm -P "$f" 2>/dev/null || shred -u "$f" 2>/dev/null || rm -f "$f"; }; done; rmdir "$TMPD" 2>/dev/null; fi; unset PW PW2; }
trap cleanup EXIT INT TERM

invoke() { # $1 payload file, $2 want-log (yes|no)
  local out="$TMPD/response.json" logflag=(--log-type None)
  [ "$2" = yes ] && logflag=(--log-type Tail)
  local meta; meta="$(aws lambda invoke --function-name "$FN" --region "$REGION" --cli-binary-format raw-in-base64-out --cli-read-timeout 900 "${logflag[@]}" --payload "fileb://$1" "$out" --output json 2>/dev/null)" || die "the Lambda invoke call failed"
  if [ "$2" = yes ]; then
    printf '%s' "$meta" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s);const t=Buffer.from(j.LogResult||"","base64").toString("utf8");for(const l of t.split("\n"))if(/^kx-s04-reviewer/.test(l))console.log(l)})'
  fi
  local ok; ok="$(node -e 'try{const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const f=JSON.parse(process.argv[2]).FunctionError;console.log(f?"FUNCTION_ERROR":(j.ok===true?"OK":"NOT_OK"))}catch{console.log("UNREADABLE")}' "$out" "$meta")"
  echo "result: $ok (HTTP-level and function-level, response body not printed)"
  [ "$ok" = OK ]
}

case "$cmd" in
  plan|"") plan; exit 0 ;;
  dry|status|retire)
    guards; umask 077; TMPD="$(mktemp -d)"
    case "$cmd" in dry) payload status true > "$TMPD/payload.json" ;; *) payload "$cmd" false > "$TMPD/payload.json" ;; esac
    echo "target: $FN (Demo, environment $T_ENV, artifact $T_VER)"; invoke "$TMPD/payload.json" yes; exit $? ;;
  ensure)
    [ -t 0 ] && [ -t 1 ] || die "ensure needs your interactive terminal (you type the password)"
    guards; umask 077; TMPD="$(mktemp -d)"
    echo "target: $FN (Demo). Choose the reviewer password (at least 16 characters, not shown)."
    IFS= read -rs -p "password: " PW; echo; IFS= read -rs -p "again:    " PW2; echo
    [ "$PW" = "$PW2" ] || die "the two entries differ"
    # the same rules the CLI enforces (assertAcceptablePassword), checked here without echoing anything, so a refusal comes with its reason
    [ "${#PW}" -ge 16 ] || die "at least 16 characters are required"
    pwl="$(printf '%s' "$PW" | tr '[:upper:]' '[:lower:]')"
    case "$pwl" in *reviewer*|*kiorly*) unset PW PW2 pwl; die "the password must not contain the account or product name (no 'reviewer', no 'kiorly', any case)" ;; esac
    unset pwl
    [[ "$PW" =~ ^[[:space:]] || "$PW" =~ [[:space:]]$ ]] && die "the password must not start or end with whitespace"
    payload ensure false > "$TMPD/base.json"
    printf '%s' "$PW" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));j.args.reviewerPassword=s;require("fs").writeFileSync(process.argv[2],JSON.stringify(j),{mode:0o600})})' "$TMPD/base.json" "$TMPD/payload.json"
    unset PW PW2
    invoke "$TMPD/payload.json" yes; rc=$? # the tail shows only the CLI's own "kx-s04-reviewer ..." lines (never the password) so a refusal comes with its reason
    [ "$rc" = 0 ] && echo "Next: sign in as s04.reviewer@kx-test-only.kiorly.test on the Demo site; enrol your authenticator when asked; then review. Run 'retire' when done."
    exit $rc ;;
  *) die "unknown command '$cmd' (plan|dry|status|ensure|retire)" ;;
esac
