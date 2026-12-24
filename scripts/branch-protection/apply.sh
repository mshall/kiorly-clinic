#!/usr/bin/env bash
# Staged branch protection for ONE Kiorly repo (W75, founder decision 23 Dec 2026). See _docs/governance/BRANCH_PROTECTION_ROLLOUT.md.
# Usage: apply.sh --repo mshall/kiorly-pay-contract [--check ci-required] [--strict true|false] [--branch main]
#                  [--apply] | [--rollback <saved.json>] | [--verify]
# Default is DRY-RUN: read-only GETs, prints the exact payloads, writes nothing to GitHub. --apply is a live change: coordinator authorises it per repo.
# Idempotent: PUT of the same payload is a no-op. Before --apply the previous protection (or the "unprotected" marker) is saved under $BP_BACKUP_DIR.
# Never changes: visibility, billing, merge queue, required checks of other tools. enforce_admins stays false (emergency path).
set -euo pipefail
REPO=""; CHECK="ci-required"; STRICT="false"; BRANCH="main"; MODE="dry"; ROLLBACK_FILE=""
BACKUP_DIR="${BP_BACKUP_DIR:-$HOME/.kiorly-branch-protection-backups}"
APP_ID=15368   # GitHub Actions app: the required check must come from Actions, no other app can satisfy it
while [ $# -gt 0 ]; do case "$1" in
  --repo) REPO="$2"; shift 2;; --check) CHECK="$2"; shift 2;; --strict) STRICT="$2"; shift 2;; --branch) BRANCH="$2"; shift 2;;
  --apply) MODE="apply"; shift;; --verify) MODE="verify"; shift;; --rollback) MODE="rollback"; ROLLBACK_FILE="$2"; shift 2;;
  *) echo "unknown arg $1" >&2; exit 2;; esac; done
[ -n "$REPO" ] || { echo "--repo owner/name required" >&2; exit 2; }
command -v gh >/dev/null && command -v jq >/dev/null || { echo "need gh and jq" >&2; exit 2; }
case "$REPO" in */kiorly-clinic) echo "REFUSED: kiorly-clinic main push deploys the live pilot; excluded from the pilot (founder 23 Dec). Needs a separate decision." >&2; exit 3;; esac
[ "$STRICT" = true ] || [ "$STRICT" = false ] || { echo "--strict true|false" >&2; exit 2; }

PAYLOAD="$(jq -n --arg c "$CHECK" --argjson app "$APP_ID" --argjson strict "$STRICT" '{
  required_status_checks: {strict: $strict, checks: [{context: $c, app_id: $app}]},
  enforce_admins: false,
  required_pull_request_reviews: {required_approving_review_count: 0, dismiss_stale_reviews: true, require_code_owner_reviews: false, require_last_push_approval: false},
  restrictions: null,
  required_linear_history: false,
  allow_force_pushes: false,
  allow_deletions: false,
  block_creations: false,
  required_conversation_resolution: false,
  lock_branch: false,
  allow_fork_syncing: true }')"
API="repos/$REPO/branches/$BRANCH/protection"

current_json() { local o; if o="$(gh api "$API" 2>/dev/null)"; then echo "$o"; else echo '{"protected":false}'; fi; }
# GET shape -> PUT shape, so a saved protection can be restored exactly.
to_put() { jq '{
  required_status_checks: (if .required_status_checks then {strict: .required_status_checks.strict, checks: (.required_status_checks.checks // [])} else null end),
  enforce_admins: (.enforce_admins.enabled // false),
  required_pull_request_reviews: (if .required_pull_request_reviews then {required_approving_review_count: .required_pull_request_reviews.required_approving_review_count, dismiss_stale_reviews: .required_pull_request_reviews.dismiss_stale_reviews, require_code_owner_reviews: .required_pull_request_reviews.require_code_owner_reviews, require_last_push_approval: (.required_pull_request_reviews.require_last_push_approval // false)} else null end),
  restrictions: null,
  required_linear_history: (.required_linear_history.enabled // false),
  allow_force_pushes: (.allow_force_pushes.enabled // false),
  allow_deletions: (.allow_deletions.enabled // false),
  block_creations: (.block_creations.enabled // false),
  required_conversation_resolution: (.required_conversation_resolution.enabled // false),
  lock_branch: (.lock_branch.enabled // false),
  allow_fork_syncing: (.allow_fork_syncing.enabled // true)}'; }

preflight() {
  echo "== preflight (read-only) $REPO@$BRANCH"
  local meta; meta="$(gh api "repos/$REPO" --jq '{private,default_branch,allow_auto_merge,allow_squash_merge,delete_branch_on_merge,admin:.permissions.admin}')"
  echo "$meta"
  [ "$(echo "$meta" | jq -r .private)" = false ] || { echo "FAIL: private repo, protection needs Pro (zero spend rule)"; return 1; }
  [ "$(echo "$meta" | jq -r .default_branch)" = "$BRANCH" ] || { echo "FAIL: default branch is not $BRANCH"; return 1; }
  [ "$(echo "$meta" | jq -r .admin)" = true ] || { echo "FAIL: no admin permission"; return 1; }
  AUTO="$(echo "$meta" | jq -r .allow_auto_merge)"
  local sha; sha="$(gh api "repos/$REPO/commits/$BRANCH" --jq .sha)"
  local seen; seen="$(gh api "repos/$REPO/commits/$sha/check-runs?per_page=100" --jq "[.check_runs[]|select(.name==\"$CHECK\")|.app.id]|unique|join(\",\")")"
  echo "check '$CHECK' reported on $BRANCH head ${sha:0:8} by app ids: ${seen:-NONE}"
  if [ -z "$seen" ]; then echo "WARN: head commit has no '$CHECK' run (docs [skip ci] head?). Verify on a PR with --verify before --apply."; fi
  echo "-- deadlock heuristic: workflows defining '$CHECK' must not path-filter pull_request"
  local f; for f in $(gh api "repos/$REPO/contents/.github/workflows" --jq '.[].name' | grep -E '\.ya?ml$'); do
    local body; body="$(gh api "repos/$REPO/contents/.github/workflows/$f" --jq .content | base64 -d)"
    if echo "$body" | grep -q "name: $CHECK\|^  $CHECK:"; then
      echo "   $f defines $CHECK"
      echo "$body" | grep -nE '^\s*(paths|paths-ignore):' && echo "   WARN: paths filter present in $f: required check may never report (deadlock)"
      echo "$body" | grep -q 'if: always()' && echo "   ok: aggregate job has if: always()" || echo "   WARN: no if: always() found"
    fi
  done
}

case "$MODE" in
dry)
  preflight || true
  echo "== current protection"; current_json | jq -c .
  echo "== PLANNED (dry-run, nothing written)"
  [ "${AUTO:-false}" = true ] || echo "gh api -X PATCH repos/$REPO -F allow_auto_merge=true   # repo setting, currently false"
  echo "gh api -X PUT $API --input - <<'JSON'"; echo "$PAYLOAD" | jq .; echo JSON
  echo "rollback: previous protection is saved to $BACKUP_DIR/<repo>-<utc>.json on --apply; restore with --rollback <file> (unprotected marker => DELETE $API)"
  ;;
apply)
  preflight
  mkdir -p "$BACKUP_DIR"; OUT="$BACKUP_DIR/$(echo "$REPO" | tr / _)-$(date -u +%Y%m%dT%H%M%SZ).json"
  current_json > "$OUT"; echo "saved previous protection: $OUT"
  [ "${AUTO:-false}" = true ] || { gh api -X PATCH "repos/$REPO" -F allow_auto_merge=true >/dev/null; echo "allow_auto_merge enabled (rollback restores false: gh api -X PATCH repos/$REPO -F allow_auto_merge=false)"; }
  echo "$PAYLOAD" | gh api -X PUT "$API" --input - >/dev/null && echo "APPLIED to $REPO@$BRANCH"
  ;;
rollback)
  [ -f "$ROLLBACK_FILE" ] || { echo "file not found" >&2; exit 2; }
  if [ "$(jq -r '.protected // empty' "$ROLLBACK_FILE")" = false ]; then gh api -X DELETE "$API" >/dev/null && echo "protection removed (restored unprotected state)"
  else to_put < "$ROLLBACK_FILE" | gh api -X PUT "$API" --input - >/dev/null && echo "previous protection restored from $ROLLBACK_FILE"; fi
  ;;
verify)
  current_json | jq '{checks:.required_status_checks, strict:.required_status_checks.strict, enforce_admins:.enforce_admins.enabled, reviews:.required_pull_request_reviews.required_approving_review_count, force_push:.allow_force_pushes.enabled, deletions:.allow_deletions.enabled}'
  ;;
esac
