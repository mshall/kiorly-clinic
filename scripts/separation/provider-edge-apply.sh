#!/usr/bin/env bash
# Q-736 (S10-G1, Q-448): founder-run wrapper for the provider-sites edge apply.
#
# WHY A SCRIPT: the founder command used to be pasted into an interactive shell. In default zsh a `#` comment is a parse error, `set -e`
# closes the founder's shell on a checker STOP, and an EXIT trap fires only when the shell exits; and a saved plan file applies with no
# confirmation, so the required pre-apply records were skipped. Run this file with `bash` (its own process): comments are safe, `set -e` stops
# only this script (the STOP report stays on screen), the private temp dir is removed on exit, and the apply waits for a typed confirmation.
#
# FOUNDER ONLY, own TEST MFA session. An agent never runs this. No secret is read, printed or passed on argv by this script; tofu and the
# founder's exported environment carry it.
#
# PREREQUISITES (runbook _docs/provider-domains/FOUNDER_APPLY_COMMANDS.md "Plan"):
#   - export AWS_PROFILE, STATE_BUCKET, TF_VAR_origin_domain, TF_VAR_wildcard_zone_id and TF_VAR_origin_edge_secret (founder secret store),
#     and `unset TF_ENCRYPTION` (runbook Plan section);
#   - `tofu init` was already run ONCE in infra/tofu/live/staging/frankfurt/provider-sites with the TEST state backend (this script does NOT run init);
#   - the pre-apply records below can be written (F9 state protection, PASS line + hash, wildcard/distribution checks, Q-613/Q-615 decisions).
#   - Q-879 M6: versions.tf must be in the FINAL encryption shape (no unencrypted fallback, state.enforced = true) and the migration script's `finalize` step must have passed (head encrypted) before this edge apply.
#
# Exit: 0 = the checked plan file was applied; 1 = checker STOP / re-hash mismatch / apply failed; 2 = prerequisites or environment invalid;
#       3 = confirmation not given (NOTHING WAS APPLIED).
set -euo pipefail
umask 077

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
STACK="$ROOT/infra/tofu/live/staging/frankfurt/provider-sites"
CHECKER="$ROOT/scripts/separation/provider-edge-plan-check.mjs"
cd "$STACK"

fail() { echo "STOP: $*" >&2; exit 2; }
for v in STATE_BUCKET TF_VAR_origin_domain TF_VAR_wildcard_zone_id TF_VAR_origin_edge_secret; do
  [ -n "${!v:-}" ] || fail "$v is not set (export it in the founder session as in the runbook; never put a secret on argv)"
done
command -v tofu >/dev/null 2>&1 || fail "tofu is not on PATH"
command -v aws >/dev/null 2>&1 || fail "aws CLI is not on PATH (needed for the read-only pre-apply checks)"
[ -f "$CHECKER" ] || fail "checker not found: $CHECKER"
[ -d "$STACK/.terraform" ] || fail "tofu init has not been run in $STACK with the TEST state backend; run it once first (this script does not run init)"
# Q-879 M6: the edge apply must not run while the stack is still in the unencrypted-fallback (migration) shape.
# Order: q879-kms-state-migration.sh --apply --step finalize (head encrypted, versions.tf final) -> then this wrapper.
FINAL_STATE="$(node -e 'const fs=require("fs");let t=fs.readFileSync(process.argv[1],"utf8");t=t.replace(/\/\*[\s\S]*?\*\//g,"").replace(/\/\/[^\n]*/g,"").replace(/#[^\n]*/g,"");const st=(t.match(/state\s*\{[\s\S]*?\n\s*\}/)||[""])[0];process.stdout.write((!/method\s+"unencrypted"/.test(t)&&!/fallback\s*\{/.test(st)&&/enforced\s*=\s*true/.test(st))?"ok":"migration")' "$STACK/versions.tf" 2>/dev/null || echo unreadable)"
[ "$FINAL_STATE" = "ok" ] || fail "versions.tf is not in the FINAL state-encryption shape (Q-879: $FINAL_STATE): remove the unencrypted fallback and set state.enforced = true, and run q879-kms-state-migration.sh --apply --step finalize before the edge apply"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "State list (must show the 5 instances already applied: certificate, SNS topic, 3 alarms):"
tofu state list | sort

echo
echo "1/5 plan -> one saved plan file (private temp dir, mode 0700, umask 077)"
tofu plan -out="$TMP/plan.tfplan"
echo "2/5 plan JSON (plain text: contains variable values, including the ingress signing key) -> private temp dir"
tofu show -json "$TMP/plan.tfplan" > "$TMP/plan.json"
echo "3/5 hash the saved plan file and run the read-only checker"
HASH="$(node -e 'const c=require("node:crypto"),f=require("node:fs");process.stdout.write(c.createHash("sha256").update(f.readFileSync(process.argv[1])).digest("hex"))' "$TMP/plan.tfplan")"
echo "plan-sha256=$HASH"
if ! node "$CHECKER" --plan-json "$TMP/plan.json" --plan-file "$TMP/plan.tfplan"; then
  echo >&2
  echo "STOP: the checker refused this plan. NOTHING WAS APPLIED." >&2
  exit 1
fi

echo
echo "4/5 read-only pre-apply checks (runbook FOUNDER_APPLY_COMMANDS.md, before 'create_wildcard_dns = true'; wildcard matched as Route 53's \\052. form and as a literal *):"
WILD="$(aws route53 list-resource-record-sets --hosted-zone-id "$TF_VAR_wildcard_zone_id" --query "ResourceRecordSets[?contains(Name, '052.') || starts_with(Name, '*')].Name" --output text)"
DIST="$(aws cloudfront list-distributions --query "DistributionList.Items[?Aliases.Items && contains(Aliases.Items, '*.test.kiorly.com')].Id" --output text)"
if [ -n "$WILD" ]; then echo "STOP: a wildcard record already exists in the zone: $WILD; NOTHING WAS APPLIED." >&2; exit 1; fi
if [ -n "$DIST" ]; then echo "STOP: a distribution already claims *.test.kiorly.com: $DIST; NOTHING WAS APPLIED." >&2; exit 1; fi
echo "  wildcard record: none; distribution claiming *.test.kiorly.com: none."

cat <<'CHECKLIST'
5/5 STOP — record these in the session evidence BEFORE applying (nothing has been applied yet):
  - the PASS line above and plan-sha256 (the hash binds the saved plan file);
  - the pre-apply wildcard record + distribution checks just printed (none / none) and the www/mail reserved-name check from the runbook;
  - the F9 state-protection decision: this apply writes the ingress signing key into plaintext (SSE-S3) provider-sites state;
  - the Q-613 (unmonitored alarm topic) and Q-615 (unknown-host 404 for www/mail) decisions.
Applying a saved plan asks no confirmation; the only confirmation is the line you type next.
CHECKLIST
WANT="RECORDED-F9-AND-CHECKS:${HASH:0:12}"
echo "Type exactly: $WANT   (anything else stops with nothing applied)"
IFS= read -r CONFIRM || CONFIRM=""
if [ "$CONFIRM" != "$WANT" ]; then
  echo "STOP: confirmation not given; NOTHING WAS APPLIED." >&2
  exit 3
fi

echo "Re-hash immediately before apply (the saved file must equal the hash the PASS bound)."
NOW="$(node -e 'const c=require("node:crypto"),f=require("node:fs");process.stdout.write(c.createHash("sha256").update(f.readFileSync(process.argv[1])).digest("hex"))' "$TMP/plan.tfplan")"
if [ "$NOW" != "$HASH" ]; then echo "STOP: the saved plan file changed since PASS; NOTHING WAS APPLIED." >&2; exit 1; fi
tofu apply "$TMP/plan.tfplan"
echo "Applied the checked plan file (plan-sha256=$HASH). The private temp dir is removed on exit."
