#!/usr/bin/env bash
# Q-879 / Q-616 Option A: gated migration of the provider-sites OpenTofu state to KMS client-side encryption.
#
#   bash scripts/separation/q879-kms-state-migration.sh [--dry-run] [--step STEP]            (default; NEVER touches AWS)
#   Q879_APPROVED_WINDOW_ID=<window> bash ... --apply --step STEP [--restore-version ID] [--force-head-mismatch]   (AWS; founder shell, approved window)
#   STEP = preflight (default) | backup | migrate | verify | rollback | finalize
#   finalize is the read-only gate the founder runs before the edge apply: it requires a passed verify marker (q879-verify.txt) and an unchanged head; the head must be an encrypted envelope and versions.tf must be in the
#   FINAL shape (no fallback, state.enforced = true); it also prints the residual plaintext copies for a founder retention decision.
#
# Founder or coordinator-approved window only. Agents never pass --apply.
# Nothing is done against AWS unless --apply AND Q879_APPROVED_WINDOW_ID are both present. Dry-run runs only local checks
# (git tree, env shape, versions.tf shape, `tofu init -backend=false` + `tofu validate` in a scratch copy) and prints the commands it would run.
#
# Required environment (all modes unless noted; nothing is defaulted that identifies an account, a key or a bucket):
#   TF_VAR_state_kms_key_id   key alias, key id, or key ARN used by the encryption block (must be non-empty)
#   --apply only: Q879_APPROVED_WINDOW_ID, STATE_BUCKET, EXPECTED_ACCOUNT_ID, PRIVATE_DIR (absolute, mode 700, outside the repo),
#                 TF_VAR_origin_domain, TF_VAR_wildcard_zone_id
#   optional: STATE_KEY (default staging/frankfurt/provider-sites/terraform.tfstate), AWS_REGION (default eu-central-1),
#             EXPECTED_ADD (if set, the plan must show exactly that many adds; Q-736 expects 11)
#
# Steps (each is a stop point; later steps refuse without the earlier marker in PRIVATE_DIR):
#   preflight  read-only AWS: account id, bucket versioning, state object + version id, no lock, state is plaintext v4,
#              key usable (enabled, customer-managed, symmetric, rotation on), tofu validate, plan -refresh=false with a placeholder
#              secret (counts only; 0 change / 0 destroy). Writes q879-preflight.txt.
#   backup     copies the exact preflight state version to backups/provider-sites/pre-kms-<stamp>/ (S3 write, new key only).
#   migrate    applies the exact saved refresh-only plan (`tofu plan -refresh-only -out`, then `tofu apply <plan file>`) (the ONLY state write; creates nothing)
#              then proves the head object is an encrypted envelope.
#   verify     head unchanged since migrate, head object encrypted, plan -refresh=false counts equal the preflight counts, no unintended change; writes q879-verify.txt.
#   rollback   copies the pre-migration VERSION back as the current object (S3 versioning keeps every version; nothing is deleted).
#
# Stop conditions (exit immediately): dirty git tree; empty/malformed key variable; --apply without a window id; wrong account;
#   versioning not Enabled; lock object present; state version changed since preflight; state already encrypted; key unsuitable;
#   plan with change/destroy or unexpected add count; migrate without preflight+backup markers or without the migration-shaped versions.tf;
#   any AWS error (exit 2, never read as "absent"); migrate result that is not an encrypted envelope (exit 1 with rollback pointers).
#
# Rollback path: S3 versioning keeps the plaintext version recorded in q879-preflight.txt; `--apply --step rollback` restores that version
#   as the current object, then re-checks the sha256. Afterwards revert versions.tf (git revert) or the next write re-encrypts.
#   Manual equivalent: aws s3api copy-object --bucket $STATE_BUCKET --key $STATE_KEY --copy-source "$STATE_BUCKET/$STATE_KEY?versionId=<id>"
#
# Exit codes: 0 clean | 1 findings (a check ran and found a problem) | 2 could not check (tool, AWS or parse error) | 3 precondition mismatch.
# No secret is read, printed or put on argv: every tofu plan/apply uses a fixed placeholder for origin_edge_secret; TF_ENCRYPTION is unset.
# Raw tool output goes to files under PRIVATE_DIR; only booleans, counts, version ids and marker lines are printed.
set -uo pipefail  # no -e on purpose: every failure path is an explicit cant/pre/finding; marker writes carry `|| cant` (L1)
umask 077

SELF_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(git -C "$SELF_DIR" rev-parse --show-toplevel 2>/dev/null)" || { echo "PRECONDITION: not inside a git work tree" >&2; exit 3; }
STACK_REL="infra/tofu/live/staging/frankfurt/provider-sites"
STACK="$ROOT/$STACK_REL"
STATE_KEY="${STATE_KEY:-staging/frankfurt/provider-sites/terraform.tfstate}"
AWS_REGION="${AWS_REGION:-eu-central-1}"; export AWS_REGION
PLACEHOLDER="PLACEHOLDER-NOT-A-REAL-SIGNING-KEY-Q879"
unset TF_ENCRYPTION TF_VAR_origin_edge_secret

APPLY=0; STEP="preflight"; RESTORE_VERSION=""; FORCE_HEAD_MISMATCH=0; FINDINGS=0
die() { local rc="$1"; shift; echo "$*" >&2; exit "$rc"; }
pre() { die 3 "PRECONDITION: $*"; }
cant() { die 2 "COULD_NOT_CHECK: $*"; }
finding() { echo "FINDING: $*" >&2; FINDINGS=$((FINDINGS + 1)); }
stop_on_findings() { [ "$FINDINGS" -eq 0 ] || die 1 "STOP: $FINDINGS finding(s); nothing further was run"; }

while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) APPLY=0 ;;
    --apply) APPLY=1 ;;
    --step) shift; STEP="${1:-}" ;;
    --restore-version) shift; RESTORE_VERSION="${1:-}" ;;
    --force-head-mismatch) FORCE_HEAD_MISMATCH=1 ;;
    -h|--help) sed -n '2,45p' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) pre "unknown argument: $1" ;;
  esac
  shift
done
case "$STEP" in preflight|backup|migrate|verify|rollback|finalize) ;; *) pre "unknown step: $STEP" ;; esac

# ---- portable octal mode (feature probe, not OS name): GNU `stat -f` means filesystem status and prints junk on stdout, so probe `-c` once ----
if stat -c '%a' / >/dev/null 2>&1; then _mode_of() { stat -c '%a' "$1" 2>/dev/null || true; }
else _mode_of() { stat -f '%Lp' "$1" 2>/dev/null || true; }; fi

# ---- L1/L2 (Q-1100): a verify attempt clears any earlier pass BEFORE the early gates, and a failed removal stops ----
if [ "$APPLY" = 1 ] && [ "$STEP" = "verify" ]; then
  _pd="${PRIVATE_DIR:-}"; _pm=""
  case "$_pd" in /*) [ -d "$_pd" ] && [ ! -L "$_pd" ] && _pm="$(_mode_of "$_pd")";; esac
  if [ "$_pm" = "700" ] && [ -e "${_pd%/}/q879-verify.txt" ]; then
    rm -f "${_pd%/}/q879-verify.txt" 2>/dev/null || true
    [ ! -e "${_pd%/}/q879-verify.txt" ] || pre "cannot clear the earlier q879-verify.txt; refusing to continue with a stale pass"
  fi
fi

# ---- gates common to every mode (no AWS, no tofu) ----
[ -z "$(git -C "$ROOT" status --porcelain 2>/dev/null)" ] || pre "git working tree is not clean; commit or stash first (the script refuses to run on a dirty tree)"
KEY="${TF_VAR_state_kms_key_id:-}"
[ -n "$KEY" ] || pre "TF_VAR_state_kms_key_id is empty; set it to the approved key alias, key id or key ARN"
printf '%s' "$KEY" | grep -Eq '^(alias/[A-Za-z0-9/_-]+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|mrk-[0-9a-f]{32}|arn:aws:kms:[a-z0-9-]+:[0-9]{12}:(key|alias)/[A-Za-z0-9/_:-]+)$' \
  || pre "TF_VAR_state_kms_key_id is not an alias, key id or key ARN"
if [ "$APPLY" = 1 ]; then
  WINDOW="${Q879_APPROVED_WINDOW_ID:-}"
  [ -n "$WINDOW" ] || pre "--apply requires Q879_APPROVED_WINDOW_ID (the approved window id); nothing was done"
  printf '%s' "$WINDOW" | grep -Eq '^[A-Za-z0-9._-]{3,64}$' || pre "Q879_APPROVED_WINDOW_ID has an invalid shape"
  for v in STATE_BUCKET EXPECTED_ACCOUNT_ID PRIVATE_DIR TF_VAR_origin_domain TF_VAR_wildcard_zone_id; do
    [ -n "${!v:-}" ] || pre "$v is not set (required with --apply; never guessed)"
  done
  printf '%s' "$EXPECTED_ACCOUNT_ID" | grep -Eq '^[0-9]{12}$' || pre "EXPECTED_ACCOUNT_ID must be 12 digits"
  if [ -n "${TF_VAR_state_kms_region:-}" ] && [ "$TF_VAR_state_kms_region" != "$AWS_REGION" ]; then pre "TF_VAR_state_kms_region ($TF_VAR_state_kms_region) differs from AWS_REGION ($AWS_REGION); the key checked must be the key tofu uses"; fi
  case "$KEY" in arn:aws:kms:*) KR="$(printf '%s' "$KEY" | cut -d: -f4)"; [ "$KR" = "$AWS_REGION" ] || pre "key ARN region ($KR) differs from AWS_REGION ($AWS_REGION)";; esac
  case "$PRIVATE_DIR" in /*) ;; *) pre "PRIVATE_DIR must be an absolute path" ;; esac
  [ -d "$PRIVATE_DIR" ] || pre "PRIVATE_DIR does not exist (create it with mktemp -d under \$HOME)"
  P="${PRIVATE_DIR%/}"
  MODE="$(_mode_of "$P")"
  [ "$MODE" = "700" ] || pre "PRIVATE_DIR must be mode 700 (got ${MODE:-unknown})"
  P_REAL="$(cd "$P" && pwd -P)"; ROOT_REAL="$(cd "$ROOT" && pwd -P)"
  case "$P_REAL" in "$ROOT_REAL"|"$ROOT_REAL"/*) pre "PRIVATE_DIR must be outside the repo" ;; esac
  for t in aws tofu node; do command -v "$t" >/dev/null 2>&1 || cant "$t is not on PATH"; done
  : >> "$P/aws.err" 2>/dev/null || true
fi

# ---- helpers ----
aws_run() { # the only place AWS is called; unreachable unless --apply
  [ "$APPLY" = 1 ] || die 3 "internal error: AWS call attempted in dry-run"
  aws "$@" 2>>"$P/aws.err"
}
tofu_run() { # L4: TF_DATA_DIR/TF_WORKSPACE are unset so tofu always uses $STACK/.terraform, the backend state require_backend_bound checked
  ( cd "$STACK" && env -u TF_ENCRYPTION -u TF_DATA_DIR -u TF_WORKSPACE TF_VAR_origin_edge_secret="$PLACEHOLDER" tofu "$@" )
}
audit() { if [ "$APPLY" = 1 ]; then printf '%s window=%s step=%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$WINDOW" "$STEP" "$*" >> "$P/q879-audit.log" || cant "cannot write the audit log"; fi; return 0; }
sha256() { node -e 'const c=require("crypto"),f=require("fs");process.stdout.write(c.createHash("sha256").update(f.readFileSync(process.argv[1])).digest("hex"))' "$1"; }
mark_get() { sed -n "s/^$2=//p" "$1" | head -1; }
plan_counts() { sed -n 's/^Plan: \([0-9]*\) to add, \([0-9]*\) to change, \([0-9]*\) to destroy\..*/\1 \2 \3/p' "$1" | head -1; }
strip_hcl() { # L3: strip #, // and /* */ comments so commented HCL cannot flip the shape or trip the literal check
  node -e 'const fs=require("fs");let t=fs.readFileSync(process.argv[1],"utf8");t=t.replace(/\/\*[\s\S]*?\*\//g,"").replace(/\/\/[^\n]*/g,"").replace(/#[^\n]*/g,"");process.stdout.write(t)' "$STACK/versions.tf"; }
config_shape() { # prints: migration | final | invalid:<reason>
  local t; t="$(strip_hcl)"
  printf '%s' "$t" | grep -Eq 'encryption[[:space:]]*\{' || { echo "invalid:no encryption block"; return; }
  printf '%s' "$t" | grep -q 'key_provider "aws_kms"' || { echo "invalid:no aws_kms key provider"; return; }
  printf '%s' "$t" | grep -q 'method "aes_gcm"' || { echo "invalid:no aes_gcm method"; return; }
  printf '%s' "$t" | grep -q 'var.state_kms_key_id' || { echo "invalid:key id is not taken from var.state_kms_key_id"; return; }
  printf '%s' "$t" | grep -Eq 'arn:aws:kms|[^0-9][0-9]{12}[^0-9]' && { echo "invalid:literal ARN or account id in versions.tf"; return; }
  node -e '
const t=require("fs").readFileSync(0,"utf8");
const blk=(n)=>{const m=new RegExp("(^|\\n)\\s*"+n+"\\s*\\{").exec(t);if(!m)return null;let i=t.indexOf("{",m.index),d=0,s=i;for(;i<t.length;i++){if(t[i]==="{")d++;else if(t[i]==="}"){d--;if(!d)break}}return t.slice(s,i+1)};
const st=blk("state"),pl=blk("plan");
if(!st||!pl){console.log("invalid:state or plan block missing");process.exit(0)}
if(!/enforced\s*=\s*true/.test(pl)){console.log("invalid:plan encryption is not enforced");process.exit(0)}
const fb=/fallback\s*\{/.test(st), un=/method\s+"unencrypted"/.test(t), enf=/enforced\s*=\s*true/.test(st);
if(fb&&un&&!enf)console.log("migration");else if(!fb&&!un&&enf)console.log("final");else console.log("invalid:state block is neither the migration nor the final shape");
' <<<"$t"
}
validate_stack() { # local only: scratch copy, init without backend, validate
  local tmp rc=0; tmp="$(mktemp -d "${TMPDIR:-/tmp}/q879-validate.XXXXXX")" || cant "cannot create scratch dir"
  mkdir -p "$tmp/$STACK_REL" && cp "$STACK"/*.tf "$tmp/$STACK_REL/" && [ ! -f "$STACK/.terraform.lock.hcl" ] || cp "$STACK/.terraform.lock.hcl" "$tmp/$STACK_REL/"
  ln -s "$ROOT/infra/tofu/modules" "$tmp/infra/tofu/modules" 2>/dev/null || true
  ( cd "$tmp/$STACK_REL" && tofu init -backend=false -input=false -no-color >"$tmp/init.log" 2>&1 && tofu validate -no-color >"$tmp/validate.log" 2>&1 ) || rc=$?
  if [ "$rc" -ne 0 ]; then tail -n 20 "$tmp/init.log" "$tmp/validate.log" 2>/dev/null | sed 's/^/  | /' >&2; rm -rf "$tmp"; return 1; fi
  rm -rf "$tmp"; return 0
}
inspect_state() { # $1 file -> "encrypted" | "plain <managed instances>" | "invalid"
  node -e '
const d=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));
if("encrypted_data" in d){console.log("encrypted");process.exit(0)}
if(d.version!==4){console.log("invalid");process.exit(0)}
let n=0;for(const r of (d.resources||[])){if((r.mode||"managed")!=="data")n+=(r.instances||[]).length}
console.log("plain "+n)' "$1" 2>/dev/null || echo invalid
}
aws_capture() { [ "$APPLY" = 1 ] || die 3 "internal error: AWS call attempted in dry-run"; aws "$@"; }
lock_absent() { # exit 2 on any answer other than a clear 404; routed through the APPLY guard (L2), narrower match
  local err rc=0; err="$(aws_capture "$@" 2>&1 >/dev/null)" || rc=$?; [ "$rc" -ne 0 ] || return 1
  case "$err" in *"An error occurred (404)"*|*NoSuchKey*) return 0 ;; esac
  if [ "$rc" = 254 ]; then case "$err" in *"Not Found"*) return 0 ;; esac; fi
  return 2
}
require_lock_absent() {
  local r=0; lock_absent s3api head-object --bucket "$STATE_BUCKET" --key "$STATE_KEY.tflock" || r=$?
  [ "$r" -ne 1 ] || { finding "state lock object present: another run is active"; return; }
  [ "$r" -eq 0 ] || cant "cannot tell whether a state lock exists (needs s3:ListBucket so a missing key answers 404)"
}
require_marker() { [ -f "$P/$1" ] || pre "$1 missing in PRIVATE_DIR: run the earlier step first"; [ "$(mark_get "$P/$1" window)" = "$WINDOW" ] || pre "$1 was written for another window id"; }
head_attr() { aws_run s3api head-object --bucket "$STATE_BUCKET" --key "$STATE_KEY" --query "$1" --output text; }
fetch_version() { # $1 version id (or empty = head) $2 outfile -> prints version id
  if [ -n "$1" ]; then aws_run s3api get-object --bucket "$STATE_BUCKET" --key "$STATE_KEY" --version-id "$1" "$2" --query VersionId --output text
  else aws_run s3api get-object --bucket "$STATE_BUCKET" --key "$STATE_KEY" "$2" --query VersionId --output text; fi
}
require_backend_bound() { # H1: the tofu backend must be the bucket/key/region this script backs up, reads and verifies
  local f="$STACK/.terraform/terraform.tfstate" r
  [ -f "$f" ] || pre "tofu backend state .terraform/terraform.tfstate is missing under $STACK_REL: run tofu init with the reviewed -backend-config for STATE_BUCKET/STATE_KEY first (H1)"
  if [ -f "$STACK/.terraform/environment" ]; then
    local wsn; wsn="$(tr -d '[:space:]' < "$STACK/.terraform/environment" 2>/dev/null || true)"
    { [ -z "$wsn" ] || [ "$wsn" = "default" ]; } || pre "tofu workspace selected by .terraform/environment is '$wsn', not the default workspace: this script only handles the default workspace (refusing)"
  fi
  r="$(node -e '
const fs=require("fs");const [f,wb,wk,wr]=process.argv.slice(1);
let d;try{d=JSON.parse(fs.readFileSync(f,"utf8"))}catch(e){console.log("invalid: cannot parse .terraform/terraform.tfstate");process.exit(0)}
const b=d.backend||{},c=b.config||{};
if(b.type!=="s3"){console.log("invalid: backend type is "+String(b.type)+", expected s3");process.exit(0)}
const bad=[];if(c.bucket!==wb)bad.push("bucket "+String(c.bucket)+" != STATE_BUCKET");if(c.key!==wk)bad.push("key "+String(c.key)+" != STATE_KEY");if(String(c.region||"")!==wr)bad.push("region "+String(c.region||"(unset)")+" != AWS_REGION");
 if(String(c.workspace_key_prefix||"")!=="")bad.push("workspace_key_prefix is set");
 for(const k of ["role_arn","assume_role","assume_role_with_web_identity","external_id","session_name","access_key","secret_key","token"])if(String(c[k]||"")!=="")bad.push(k+" is set");
console.log(bad.length?"invalid: backend "+bad.join("; "):"ok")' "$f" "$STATE_BUCKET" "$STATE_KEY" "$AWS_REGION" 2>/dev/null)" || cant "cannot read the tofu backend state under $STACK_REL/.terraform"
  case "$r" in ok) return 0 ;; *) pre "tofu backend is not bound to STATE_BUCKET/STATE_KEY/AWS_REGION: ${r#invalid: } (re-run tofu init for this bucket/key, or fix STATE_BUCKET/STATE_KEY/AWS_REGION)";; esac
}
require_key_pinned() { # M5: re-check the key resolved at preflight is still the same, enabled key
  local kid0 karn0 en id arn
  kid0="$(mark_get "$P/q879-preflight.txt" key_id)"; karn0="$(mark_get "$P/q879-preflight.txt" key_arn)"
  [ -n "$kid0" ] && [ -n "$karn0" ] || pre "q879-preflight.txt has no recorded key id/arn; re-run preflight"
  en="$(aws_run kms describe-key --key-id "$KEY" --region "$AWS_REGION" --query KeyMetadata.Enabled --output text)" || cant "kms describe-key (Enabled) failed during the key re-check"
  id="$(aws_run kms describe-key --key-id "$KEY" --region "$AWS_REGION" --query KeyMetadata.KeyId --output text)" || cant "kms describe-key (KeyId) failed during the key re-check"
  arn="$(aws_run kms describe-key --key-id "$KEY" --region "$AWS_REGION" --query KeyMetadata.Arn --output text)" || cant "kms describe-key (Arn) failed during the key re-check"
  [ "$en" = "True" ] || pre "the KMS key is not Enabled at this step (key id $id)"
  { [ "$id" = "$kid0" ] && [ "$arn" = "$karn0" ]; } || pre "KMS key identity changed since preflight (recorded $kid0, now $id); the alias may have been retargeted; re-run preflight"
}

# ---- local checks (always) ----
SHAPE="$(config_shape)"
case "$SHAPE" in invalid:*) finding "versions.tf encryption config: ${SHAPE#invalid:}" ;; esac
validate_stack || finding "tofu init -backend=false / validate failed for the stack (no AWS call was made)"

if [ "$APPLY" = 0 ]; then
  echo "DRY-RUN (no AWS call, no state read): step=$STEP config_shape=$SHAPE key_variable=set tree=clean"
  cat <<PLAN
Would run with --apply and Q879_APPROVED_WINDOW_ID set:
  preflight: sts get-caller-identity; s3api get-bucket-versioning; head-object (state, .tflock); get-object (exact version -> PRIVATE_DIR);
             kms describe-key / get-key-rotation-status; tofu validate; tofu plan -refresh=false -lock=false -out (placeholder secret)
  backup:    s3api copy-object (exact version -> backups/provider-sites/pre-kms-<stamp>/terraform.tfstate)
  migrate:   tofu apply -input=false <saved migrate-drift.plan>   (applies the exact refresh-only plan that showed No changes; requires migration-shaped versions.tf)
  verify:    get-object (head) must be an encrypted envelope; tofu plan -refresh=false counts equal the preflight counts
  rollback:  s3api copy-object (pre-migration version -> current object); sha256 re-check
PLAN
  stop_on_findings
  exit 0
fi

stop_on_findings
audit "start shape=$SHAPE"

case "$STEP" in
preflight)
  A="$(aws_run sts get-caller-identity --query Account --output text)" || cant "sts get-caller-identity failed"
  [ "$A" = "$EXPECTED_ACCOUNT_ID" ] || pre "caller identity is not EXPECTED_ACCOUNT_ID (wrong profile or account)"
  VS="$(aws_run s3api get-bucket-versioning --bucket "$STATE_BUCKET" --query Status --output text)" || cant "cannot read bucket versioning"
  [ "$VS" = "Enabled" ] || finding "state bucket versioning is not Enabled (rollback would not exist)"
  stop_on_findings
  require_lock_absent; stop_on_findings
  V="$(head_attr VersionId)" || cant "state object head-object failed (missing object or no s3:ListBucket)"
  [ -n "$V" ] && [ "$V" != "None" ] || { finding "state object has no VersionId"; stop_on_findings; }
  fetch_version "$V" "$P/pre-kms.tfstate" >/dev/null || cant "cannot download the state version"
  SH="$(sha256 "$P/pre-kms.tfstate")"; LEN="$(wc -c < "$P/pre-kms.tfstate" | tr -d ' ')"
  IS="$(inspect_state "$P/pre-kms.tfstate")"
  case "$IS" in
    encrypted) finding "state is already an encrypted envelope; nothing to migrate" ;;
    invalid) finding "state is not plaintext JSON version 4" ;;
  esac
  stop_on_findings
  KARN="$(aws_run kms describe-key --key-id "$KEY" --region "$AWS_REGION" --query KeyMetadata.Arn --output text)" || cant "cannot resolve key ARN"
  KM="$(aws_run kms describe-key --key-id "$KEY" --region "$AWS_REGION" --query 'KeyMetadata.[Enabled,KeyState,KeyManager,KeySpec,KeyUsage]' --output text)" || cant "kms describe-key failed (AccessDenied is not evidence the key is missing)"
  KM="$(printf '%s' "$KM" | tr '\t' ' ' | tr -s ' ')"
  [ "$KM" = "True Enabled CUSTOMER SYMMETRIC_DEFAULT ENCRYPT_DECRYPT" ] || finding "key is not an enabled customer-managed symmetric ENCRYPT_DECRYPT key"
  KID="$(aws_run kms describe-key --key-id "$KEY" --region "$AWS_REGION" --query KeyMetadata.KeyId --output text)" || cant "cannot resolve key id"
  ROT="$(aws_run kms get-key-rotation-status --key-id "$KID" --region "$AWS_REGION" --query KeyRotationEnabled --output text)" || cant "cannot read key rotation status"
  [ "$ROT" = "True" ] || finding "key rotation is not enabled"
  stop_on_findings
  [ "$SHAPE" = "migration" ] || finding "preflight expects the migration-shaped versions.tf (found: $SHAPE); a final-shaped config cannot read plaintext state"
  stop_on_findings
  require_backend_bound
  tofu_run plan -refresh=false -lock=false -input=false -no-color -out="$P/preflight.plan" > "$P/preflight-plan.txt" 2>"$P/preflight-plan.err" || cant "tofu plan failed (details in PRIVATE_DIR/preflight-plan.err; KMS AccessDenied lands here)"
  C="$(plan_counts "$P/preflight-plan.txt")"; [ -n "$C" ] || { grep -q 'No changes' "$P/preflight-plan.txt" && C="0 0 0"; }
  [ -n "$C" ] || cant "cannot parse the plan summary"
  set -- $C; ADD="$1"; CHG="$2"; DST="$3"
  [ "$CHG" = 0 ] && [ "$DST" = 0 ] || finding "plan shows $CHG change / $DST destroy; expected 0/0"
  [ -z "${EXPECTED_ADD:-}" ] || [ "$ADD" = "$EXPECTED_ADD" ] || finding "plan shows $ADD add; EXPECTED_ADD=$EXPECTED_ADD"
  stop_on_findings
  printf 'window=%s\nversion_id=%s\nsha256=%s\nlength=%s\nmanaged_instances=%s\nplan_add=%s\nplan_change=%s\nplan_destroy=%s\nkey_id=%s\nkey_arn=%s\nkey_region=%s\nok=true\n' "$WINDOW" "$V" "$SH" "$LEN" "${IS#plain }" "$ADD" "$CHG" "$DST" "$KID" "$KARN" "$AWS_REGION" > "$P/q879-preflight.txt" || cant "cannot write q879-preflight.txt"
  audit "preflight ok version=$V"
  echo "PREFLIGHT_OK version_id=$V sha256=$SH managed_instances=${IS#plain } plan=$ADD/$CHG/$DST config=$SHAPE"
  ;;
backup)
  require_marker q879-preflight.txt
  V="$(mark_get "$P/q879-preflight.txt" version_id)"; LEN="$(mark_get "$P/q879-preflight.txt" length)"
  CUR="$(head_attr VersionId)" || cant "head-object failed"
  [ "$CUR" = "$V" ] || pre "state version changed since preflight (current differs); re-run preflight"
  require_lock_absent; stop_on_findings
  STAMP="$(date -u +%Y%m%dT%H%M%SZ)"; BK="backups/provider-sites/pre-kms-$STAMP/terraform.tfstate"
  aws_run s3api copy-object --bucket "$STATE_BUCKET" --key "$BK" --copy-source "$STATE_BUCKET/$STATE_KEY?versionId=$V" >/dev/null || cant "copy-object (backup) failed"
  BL="$(aws_run s3api head-object --bucket "$STATE_BUCKET" --key "$BK" --query ContentLength --output text)" || cant "cannot verify backup"
  [ "$BL" = "$LEN" ] || finding "backup length $BL differs from preflight length $LEN"
  aws_run s3api get-object --bucket "$STATE_BUCKET" --key "$BK" "$P/backup-check.tfstate" --query VersionId --output text >/dev/null || cant "cannot download the backup object to verify its sha256"
  BSH="$(sha256 "$P/backup-check.tfstate")"; [ "$BSH" = "$(mark_get "$P/q879-preflight.txt" sha256)" ] || finding "backup sha256 $BSH differs from preflight sha256 (wrong or truncated copy)"
  stop_on_findings
  printf 'window=%s\nbackup_key=%s\nlength=%s\nsha256=%s\nok=true\n' "$WINDOW" "$BK" "$BL" "$BSH" > "$P/q879-backup.txt" || cant "cannot write q879-backup.txt"
  audit "backup ok key=$BK"
  echo "BACKUP_OK backup_key=$BK length=$BL"
  ;;
migrate)
  require_marker q879-preflight.txt; require_marker q879-backup.txt
  [ ! -f "$P/q879-migrate.txt" ] || pre "q879-migrate.txt exists: migration already attempted; use verify or rollback"
  [ "$SHAPE" = "migration" ] || pre "versions.tf is not migration-shaped (found: $SHAPE)"
  V="$(mark_get "$P/q879-preflight.txt" version_id)"
  CUR="$(head_attr VersionId)" || cant "head-object failed"
  [ "$CUR" = "$V" ] || pre "state version changed since preflight; re-run preflight and backup"
  require_lock_absent; stop_on_findings
  require_backend_bound
  require_key_pinned
  tofu_run plan -refresh-only -lock=false -input=false -no-color -out="$P/migrate-drift.plan" > "$P/migrate-drift.txt" 2>"$P/migrate-drift.err" || cant "tofu plan -refresh-only failed (details in PRIVATE_DIR/migrate-drift.err)"
  grep -q 'No changes' "$P/migrate-drift.txt" || die 1 "MIGRATE_DRIFT: refresh-only plan shows drift; refusing to auto-apply (see PRIVATE_DIR/migrate-drift.txt); no state was written"
  printf 'window=%s\nstarted=true\nok=false\n' "$WINDOW" > "$P/q879-migrate.txt" || cant "cannot write q879-migrate.txt"
  audit "migrate start"
  tofu_run apply -input=false -no-color "$P/migrate-drift.plan" > "$P/migrate-apply.txt" 2>"$P/migrate-apply.err"; RC=$?  # L5: apply the exact saved refresh-only plan that showed No changes (no plan/apply window)
  grep -q 'Apply complete! Resources: 0 added, 0 changed, 0 destroyed\.' "$P/migrate-apply.txt" || RC=1
  if [ "$RC" -ne 0 ]; then die 1 "MIGRATE_FAILED: apply did not report 0/0/0 (see PRIVATE_DIR/migrate-apply.*). Rollback: --apply --step rollback restores version $V (if migrate wrote a new head, pass --force-head-mismatch after review)"; fi
  fetch_version "" "$P/post-kms.tfstate" >/dev/null || die 1 "MIGRATE_FAILED: cannot read the head object. Rollback: --apply --step rollback restores version $V (if migrate wrote a new head, pass --force-head-mismatch after review)"
  [ "$(inspect_state "$P/post-kms.tfstate")" = "encrypted" ] || die 1 "MIGRATE_FAILED: head object is not an encrypted envelope. Rollback: --apply --step rollback restores version $V (if migrate wrote a new head, pass --force-head-mismatch after review)"
  NV="$(head_attr VersionId)" || NV="unknown"
  printf 'window=%s\nstarted=true\nnew_version_id=%s\nok=true\n' "$WINDOW" "$NV" > "$P/q879-migrate.txt" || cant "cannot write q879-migrate.txt"
  audit "migrate ok new_version=$NV"
  echo "MIGRATE_OK new_version_id=$NV apply=0/0/0 head=encrypted; next: --apply --step verify"
  ;;
verify)
  require_marker q879-preflight.txt; require_marker q879-migrate.txt
  [ "$(mark_get "$P/q879-migrate.txt" ok)" = "true" ] || pre "migration did not complete; use rollback"
  [ ! -e "$P/q879-verify.txt" ] || pre "earlier q879-verify.txt still present; refusing to continue with a stale pass"  # N1/L1: the earlier pass was cleared before the early gates
  require_backend_bound
  require_key_pinned
  VH="$(fetch_version "" "$P/verify-head.tfstate")" || cant "cannot read the head object"
  [ -n "$VH" ] || cant "cannot read the head version id"
  MNEW="$(mark_get "$P/q879-migrate.txt" new_version_id)"
  [ "$VH" = "$MNEW" ] || finding "head version $VH differs from the migrate new_version_id $MNEW: state moved after the migration"
  [ "$(inspect_state "$P/verify-head.tfstate")" = "encrypted" ] || finding "head object is not an encrypted envelope"
  stop_on_findings
  tofu_run plan -refresh=false -lock=false -input=false -no-color -out="$P/verify.plan" > "$P/verify-plan.txt" 2>"$P/verify-plan.err" || cant "tofu plan failed after migration (key access?)"
  if [ "$SHAPE" = "final" ] && grep -q 'Unencrypted method configured' "$P/verify-plan.txt" "$P/verify-plan.err"; then finding "unencrypted-method warning present under the final config"; fi
  C="$(plan_counts "$P/verify-plan.txt")"; [ -n "$C" ] || { grep -q 'No changes' "$P/verify-plan.txt" && C="0 0 0"; }
  [ -n "$C" ] || cant "cannot parse the plan summary"
  EXP="$(mark_get "$P/q879-preflight.txt" plan_add) $(mark_get "$P/q879-preflight.txt" plan_change) $(mark_get "$P/q879-preflight.txt" plan_destroy)"
  [ "$C" = "$EXP" ] || finding "plan counts '$C' differ from preflight '$EXP'"
  stop_on_findings
  rm -f "$P/preflight.plan" "$P/verify.plan" "$P/migrate-drift.plan" 2>/dev/null || true  # L4: never keep a plan made with the placeholder secret
  printf 'window=%s\nok=true\nhead_version=%s\nconfig=%s\n' "$WINDOW" "$VH" "$SHAPE" > "$P/q879-verify.txt" || cant "cannot write q879-verify.txt"
  audit "verify ok"
  echo "VERIFY_OK head=encrypted plan=$C (equals preflight) config=$SHAPE"
  ;;
rollback)
  require_marker q879-preflight.txt
  V="${RESTORE_VERSION:-$(mark_get "$P/q879-preflight.txt" version_id)}"
  [ -n "$V" ] || pre "no version id to restore"
  [ "$V" = "$(mark_get "$P/q879-preflight.txt" version_id)" ] || pre "--restore-version must equal the pre-migration version recorded in q879-preflight.txt"
  CURH="$(head_attr VersionId)" || cant "head-object failed"
  if [ -f "$P/q879-migrate.txt" ] && [ "$(mark_get "$P/q879-migrate.txt" ok)" = "true" ]; then
    MNEW="$(mark_get "$P/q879-migrate.txt" new_version_id)"
    if [ "$CURH" != "$MNEW" ] && [ "$FORCE_HEAD_MISMATCH" != "1" ]; then pre "current head version $CURH differs from the migrate new_version_id $MNEW: something wrote state after the migration; rollback would lose it (pass --force-head-mismatch to override after review)"; fi
  else
    { [ "$CURH" = "$V" ] || [ "$FORCE_HEAD_MISMATCH" = "1" ]; } || pre "current head version $CURH differs from the preflight version $V: state moved; pass --force-head-mismatch after review or re-run preflight"
  fi
  require_backend_bound
  require_key_pinned
  require_lock_absent; stop_on_findings
  aws_run s3api copy-object --bucket "$STATE_BUCKET" --key "$STATE_KEY" --copy-source "$STATE_BUCKET/$STATE_KEY?versionId=$V" >/dev/null || cant "copy-object (restore) failed"
  fetch_version "" "$P/rollback-head.tfstate" >/dev/null || cant "cannot read the restored head"
  [ "$(sha256 "$P/rollback-head.tfstate")" = "$(mark_get "$P/q879-preflight.txt" sha256)" ] || die 1 "ROLLBACK_MISMATCH: restored object differs from the preflight sha256; stop and escalate (all versions are still in S3)"
  audit "rollback ok restored=$V"
  echo "ROLLBACK_OK restored_version=$V sha256 matches preflight. Revert versions.tf (git revert) or the next state write re-encrypts."
  ;;
finalize) # M6: read-only gate before the edge apply (L2: needs a passed verify marker and an unchanged head)
  require_marker q879-preflight.txt; require_marker q879-verify.txt
  [ "$(mark_get "$P/q879-verify.txt" ok)" = "true" ] || pre "verify did not pass; use rollback or re-run verify"
  V="$(mark_get "$P/q879-preflight.txt" version_id)"
  VH="$(mark_get "$P/q879-verify.txt" head_version)"; MNEW="$(mark_get "$P/q879-migrate.txt" new_version_id)"
  [ -n "$VH" ] && [ "$VH" = "$MNEW" ] || finding "verify head_version ($VH) differs from the migrate new_version_id ($MNEW)"
  require_backend_bound
  require_key_pinned
  require_lock_absent; stop_on_findings
  CURH="$(fetch_version "" "$P/finalize-head.tfstate")" || cant "cannot read the head object"
  [ -n "$CURH" ] || cant "cannot read the head version id"
  [ "$CURH" = "$VH" ] || finding "head version $CURH differs from the verified head $VH: state moved after verify"
  [ "$(inspect_state "$P/finalize-head.tfstate")" = "encrypted" ] || finding "head object is not an encrypted envelope"
  [ "$SHAPE" = "final" ] || finding "versions.tf is not in the final shape (found: $SHAPE): remove the unencrypted fallback and set state.enforced = true before the edge apply"
  stop_on_findings
  audit "finalize ok"
  echo "FINALIZE_OK head=encrypted config=final"
  echo "RESIDUAL_DATA (plaintext copies persist; removal is a deletion, a founder decision, NOT scripted):"
  echo "  - S3 previous version of $STATE_KEY (pre-migration version $V, recorded in q879-preflight.txt)"
  echo "  - S3 backups under backups/provider-sites/pre-kms-*/"
  echo "  - PRIVATE_DIR: pre-kms.tfstate, pre-kms plan files, migrate-drift.plan, verify.plan, migrate-apply.*, aws.err, q879-audit.log"
  echo "FOUNDER_DECISION: retention/expiry of the plaintext backup and old versions (Q-879 M6)."
  ;;
esac
exit 0
