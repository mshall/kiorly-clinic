#!/usr/bin/env bash
# Business-without-Marketplace TEST window runner (W264). One entry point for the whole window; DRY-RUN IS THE DEFAULT and prints the plan, touching nothing.
# Evidence label: BUILT (never executed against TEST by its author; the same phases ran locally against a private stack: local-rehearsal.mjs, FIXTURE_TESTED).
#
#   test-window.sh plan                                        print the window plan (same as no --execute)
#   test-window.sh preflight --execute --run-id R              READ-ONLY checks of every precondition; writes the first evidence file
#   test-window.sh run       --execute --run-id R --lock-file M   S0..S20 in order, one evidence file; always attempts the rollback after a release
#   test-window.sh rollback  --execute --run-id R --lock-file M   operator rollback command + readiness (abort path, safe to repeat)
#   test-window.sh restore   --execute --run-id R              verify the Marketplace is back after the `unhold` workflow (readiness 200, hold key gone)
#   test-window.sh cleanup   --execute --run-id R --lock-file M   retire the synthetic organisation (operator command), confirm the synthetic site is unpublished
#
# The Marketplace is HELD (and later restored) ONLY by the existing workflow, run by the operator after the coordinator grants the window:
#   hold:    gh workflow run kx-test-marketplace-hold.yml --repo mshall/kiorly-workspace -f action=hold      (S3 deploy lock + SSM release, same as any release)
#   restore: gh workflow run kx-test-marketplace-hold.yml --repo mshall/kiorly-workspace -f action=unhold
# This script never edits the host, never takes the S3 deploy lock (use a marker of kind deploy-slot or none: s3-lock would block the hold and the release), never
# touches IAM, flags or data except through the operator-supplied BO_RELEASE_CMD / BO_ROLLBACK_CMD / BO_CLEANUP_CMD and the journey's own public API calls.
# Never from CI, never against anything that looks like prod/Huawei/live/pilot, synthetic data only (`bo-synth-*` host, [TEST] organisation from the existing seed path).
# W568: the synthetic Demo TEST stack of the Clinic is served from its own CloudFront name (no `.test.` label). The operator names that exact host in BO_EXTRA_TEST_HOSTS (comma list, exact match, never a pattern; same rule as lib.mjs isTestBaseUrl). The prod/huawei/live/pilot name refusal still applies.
bo_extra_test_host() { local h="${1#https://}"; h="${h%%/*}"; h="${h%%:*}"; h="$(printf '%s' "$h" | tr 'A-Z' 'a-z')"; [ -n "$h" ] || return 1; local x; for x in $(printf '%s' "${BO_EXTRA_TEST_HOSTS:-}" | tr ',A-Z' ' a-z'); do [ "$x" = "$h" ] && return 0; done; return 1; }
bo_pilot_host() { local h="${1#*://}"; h="${h%%/*}"; h="${h##*@}"; h="${h%%:*}"; h="$(printf '%s' "$h" | tr 'A-Z' 'a-z')"; h="${h%.}"; local p; for p in clinics.test.kiorly.com d92iz83i79c05.cloudfront.net; do { [ "$h" = "$p" ] || [ "${h%.$p}" != "$h" ]; } && return 0; done; return 1; }  # Q-787: same deny list as lib.mjs PILOT_HOSTS (Dr Ahmed's live tenant); evaluated before every accept branch
set -euo pipefail
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=../../failure-isolation/lib.sh
source "$D/../../failure-isolation/lib.sh"
PHASE="${1:-plan}"; [ $# -gt 0 ] && shift || true
fi_parse_args "$@"
BO_LOCK_KIND="${BO_LOCK_KIND:-deploy-slot}"; export BO_LOCK_KIND
case "$BO_LOCK_KIND" in deploy-slot|none) ;; *) fi_die "BO_LOCK_KIND must be deploy-slot or none" ;; esac
case "$PHASE" in plan|preflight|run|rollback|restore|cleanup) ;; *) sed -n '2,12p' "$0"; exit 2 ;; esac
die() { fi_die "$*"; }

cat <<'TXT'
WINDOW PLAN (Business without Marketplace, 20 steps) and PRECONDITIONS
 Services that must be UP on TEST: Clinic API (BO_CLINIC_API_URL), Passport, Identity, provider-services (BO_PROVIDER_BASE_URL), provider-sites + edge (BO_EDGE_BASE_URL),
   one Postgres. Marketplace (platform-api, platform-jobs) must be HELD: S0 verifies it. Nothing else is stopped, no container is touched by this script.
 Before `run` (operator, after the coordinator grants the window; one window at a time, no other deploy in flight):
   1. mailbox approval file with an `approved-by: coordinator` line (BO_APPROVAL_FILE); claims row; FI_ENV_LABEL=TEST FI_ACK_TEST_ONLY=yes
   2. hold the Marketplace (workflow above, `action=hold`), then fetch the APPLIED release.env of the host into BO_RELEASE_ENV_FILE (it must contain KX_MARKETPLACE_SCALE=0)
   3. marker file:  scripts/failure-isolation/fi-window.sh open --kind deploy-slot --run-id R --lock-file M   (deploy-slot or none; hold FIRST, then the marker)
   4. synthetic tenant through the EXISTING seed path (db-seed Lambda {"kxE2eOrg":"ensure","kxE2eBusinessOnly":true} (W287: no Marketplace listing; omit the flag for the original seed), owner password from the secret store, never typed here):
        BO_OWNER_EMAIL (owner@kx-e2e.kiorly.test) and BO_OWNER_PASSWORD or BO_OWNER_PASSWORD_FILE; a synthetic provider site: BO_SITE_HOST (bo-synth-*), BO_SITE_ID, BO_PROVIDER_TOKEN
   5. S19/S20: BO_RELEASE_CMD (existing Deploy workflow of ONE product, blocks until done), BO_ROLLBACK_CMD (re-release of the previous pin), BO_READY_URL (Clinic readiness)
   6. optional S11: BO_DIRECT_BASE_URL, BO_DIRECT_CLIENT_KEY, BO_DIRECT_CLIENT_SECRET (else S11 is BLOCKED, never green)
   7. BO_CLEANUP_CMD (the Lambda `kxE2eOrg: retire` invocation) for the clean-up phase
 Order inside `run`: S0 hold check -> S01-S09 (Clinic API) -> S10/S11 (site publish, direct booking) -> S12-S18 (Clinic API) -> snapshot -> S19 release -> verify -> S20 rollback -> verify -> evidence.
 After `run`: `restore` (after `gh workflow run ... action=unhold`), then `cleanup`. Abort at any time: `rollback`, then unhold, then cleanup.
 Duration (estimate, UNVERIFIED on TEST): 35-60 min including hold, release and rollback; the local rehearsal of the Clinic phases took about 1 minute.
 Evidence: <FI_EVIDENCE_DIR or ~/kiorly-fi-evidence>/<run id>/evidence-<run>-<UTC>.json (+ .tsv): status per step and method, route (ids redacted), HTTP status and ms per call; no body, header, token, password or e-mail.
TXT

if [ "$FI_EXECUTE" != 1 ]; then
  echo "[dry-run] DRY-RUN (default). Phase '$PHASE' would run with --execute --run-id <id> --lock-file <marker kind=$BO_LOCK_KIND>. Nothing was called."
  for s in "preflight: read-only health, hold-record, no-deploy-in-flight and credential checks" "run: S0, A, edge, B, snapshot, release, verify, rollback, verify, finalize" "restore: Marketplace readiness 200 and hold key gone" "cleanup: BO_CLEANUP_CMD, synthetic site unpublished, state file removed" "rollback: BO_ROLLBACK_CMD and readiness"; do fi_dry "$s"; done
  exit 0
fi

# ---- guards (all refusals exit 3) ------------------------------------------------------------------------------------------------------------
[ -z "${CI:-}${GITHUB_ACTIONS:-}" ] || die "never run from CI"
[ "$FI_RUN_ID" != dry ] || die "--run-id is required with --execute"
[ "${FI_ENV_LABEL:-}" = TEST ] && [ "${FI_ACK_TEST_ONLY:-}" = yes ] || die "set FI_ENV_LABEL=TEST and FI_ACK_TEST_ONLY=yes"
[ -n "${BO_APPROVAL_FILE:-}" ] && [ -f "$BO_APPROVAL_FILE" ] && grep -qi '^approved-by: *coordinator' "$BO_APPROVAL_FILE" || die "BO_APPROVAL_FILE with an 'approved-by: coordinator' line is required (no TEST contact before the window is granted)"
for v in BO_CLINIC_API_URL BO_PROVIDER_BASE_URL BO_EDGE_BASE_URL BO_MARKETPLACE_HOSTS BO_RELEASE_ENV_FILE; do [ -n "${!v:-}" ] || die "$v is required"; done
for u in "$BO_CLINIC_API_URL" "$BO_PROVIDER_BASE_URL" "$BO_EDGE_BASE_URL"; do
  bo_pilot_host "$u" && die "$u is a pilot host (the live pilot tenant is never a TEST origin, even if named in BO_EXTRA_TEST_HOSTS)"
  case "$u" in https://*.test.*|http://127.0.0.1:*) ;; *) bo_extra_test_host "$u" || die "$u is not a TEST origin" ;; esac
  echo "$u" | grep -Eqi '(prod|huawei|live|pilot)' && die "$u looks like a non-TEST environment"
done
if [ "$PHASE" != preflight ] && [ "$PHASE" != restore ]; then
  [ -n "$FI_LOCK_FILE" ] && [ -f "$FI_LOCK_FILE" ] || die "--lock-file <marker kind=$BO_LOCK_KIND> is required (fi-window.sh open --kind $BO_LOCK_KIND, after the hold)"
  [ "$(fi_marker_value kind)" = "$BO_LOCK_KIND" ] || die "marker kind must be '$BO_LOCK_KIND' (an s3-lock marker holds the deploy lock and would block the hold and the release)"
  [ "$(fi_marker_value run)" = "fi-$FI_RUN_ID" ] || die "marker run id does not match --run-id fi-$FI_RUN_ID"
fi
root="$(git rev-parse --show-toplevel 2>/dev/null || true)"
FI_OUT="${FI_EVIDENCE_DIR:-$HOME/kiorly-fi-evidence}/$FI_RUN_ID"
if [ -n "$root" ]; then case "$FI_OUT/" in "$root"/*) die "evidence dir must be outside the repo" ;; esac; fi
mkdir -p "$FI_OUT"; export FI_OUT FI_GUARDED=1
EVJ="node $D/evidence.mjs"; RJ="node $D/remote-journey.mjs"
EVF_FILE="$FI_OUT/evidence.path"
STATE="$FI_OUT/journey-state.json"
if [ -s "$EVF_FILE" ]; then EVF="$(cat "$EVF_FILE")"; else
  meta="{\"clinicCommit\":\"$(git -C "$D" rev-parse --short=12 HEAD 2>/dev/null || echo unknown)\",\"holdRecorded\":\"$([ -f "$BO_RELEASE_ENV_FILE" ] && grep -qx 'KX_MARKETPLACE_SCALE=0' "$BO_RELEASE_ENV_FILE" && echo yes || echo no)\",\"lockKind\":\"$BO_LOCK_KIND\"}"
  EVF="$($EVJ init --dir "$FI_OUT" --run-id "$FI_RUN_ID" --environment "${BO_EVIDENCE_ENVIRONMENT:-TEST}" --meta "$meta")"; echo "$EVF" > "$EVF_FILE"
fi
echo "evidence file: $EVF"
log() { echo "[window] $(date -u +%FT%TZ) $*"; }
stepdone() { $EVJ step --file "$EVF" --id "$1" --status "$2" --detail "$3" --title "${4:-}" >/dev/null; log "$1 $2 $3"; }
http_code() { curl -sS -o /dev/null -w '%{http_code}' --max-time 20 "$1" 2>/dev/null || echo 000; }
journey_args=(--base-url "$BO_CLINIC_API_URL" --evidence-dir "$FI_OUT" --run-id "$FI_RUN_ID" --evidence-file "$EVF" --state "$STATE" --environment "${BO_EVIDENCE_ENVIRONMENT:-TEST}" --execute)
clinic_phase() { RJ_OUT=0; $RJ "$1" "${journey_args[@]}" || RJ_OUT=$?; [ "$RJ_OUT" = 0 ] || FAILED="$FAILED $1"; }
NIMP=0
aws_phase() { # aws_phase <BO_STEPS value>: run the TEST driver for those steps, then fold its rows into the evidence file in order
  local steps="$1"
  BO_STEPS="$steps" bash "$D/aws-test-journey.sh" --execute --run-id "$FI_RUN_ID" --lock-file "$FI_LOCK_FILE" || { local rc=$?; if [ "$rc" = 3 ]; then AWS_REFUSED=1; FAILED="$FAILED $steps(refused)"; else FAILED="$FAILED $steps"; fi; }
  NIMP=$((NIMP+1))
  $EVJ import-tsv --file "$EVF" --journey "$FI_OUT/journey.tsv" --requests "$FI_OUT/requests.tsv" >/dev/null
  mv "$FI_OUT/journey.tsv" "$FI_OUT/journey.$NIMP.tsv" 2>/dev/null || true; mv "$FI_OUT/requests.tsv" "$FI_OUT/requests.$NIMP.tsv" 2>/dev/null || true
}
FAILED=""; AWS_REFUSED=0

case "$PHASE" in
preflight)
  miss=0
  chk() { if [ "$2" = ok ]; then log "preflight OK   $1"; else log "preflight MISSING $1"; miss=1; fi; }
  [ "$(http_code "$BO_CLINIC_API_URL/health/ready")" = 200 ] && chk "Clinic API ready" ok || chk "Clinic API ready (GET /health/ready 200)" no
  for u in "${BO_PROVIDER_HEALTH_URL:-${BO_PROVIDER_BASE_URL%/}${BO_API_PREFIX:-/api/v1}/health/ready}" "${BO_EDGE_HEALTH_URL:-${BO_EDGE_BASE_URL%/}/__health}"; do [ "$(http_code "$u")" = 200 ] && chk "up: ${u##*/}" ok || chk "up: ${u##*/} (UNVERIFIED path: set BO_PROVIDER_HEALTH_URL / BO_EDGE_HEALTH_URL if it differs)" no; done
  grep -qx 'KX_MARKETPLACE_SCALE=0' "$BO_RELEASE_ENV_FILE" 2>/dev/null && chk "hold recorded in the applied release.env (KX_MARKETPLACE_SCALE=0)" ok || chk "hold recorded in the applied release.env (run the hold workflow, then fetch the applied release.env)" no
  [ -n "${BO_OWNER_EMAIL:-}" ] && { [ -n "${BO_OWNER_PASSWORD:-}" ] || [ -f "${BO_OWNER_PASSWORD_FILE:-/nonexistent}" ]; } && chk "synthetic owner credential present (value never printed)" ok || chk "synthetic owner credential (BO_OWNER_EMAIL + BO_OWNER_PASSWORD[_FILE])" no
  echo "${BO_SITE_HOST:-}" | grep -Eqi '^bo-synth-[a-z0-9-]+\.' && [ -n "${BO_SITE_ID:-}" ] && [ -n "${BO_PROVIDER_TOKEN:-}" ] && chk "synthetic site host, id and token present" ok || chk "synthetic site (BO_SITE_HOST bo-synth-*, BO_SITE_ID, BO_PROVIDER_TOKEN)" no
  [ -n "${BO_RELEASE_CMD:-}" ] && [ -n "${BO_ROLLBACK_CMD:-}" ] && [ -n "${BO_READY_URL:-}" ] && chk "release and rollback commands present" ok || chk "BO_RELEASE_CMD, BO_ROLLBACK_CMD, BO_READY_URL" no
  [ -n "${BO_CLEANUP_CMD:-}" ] && chk "clean-up command present" ok || chk "BO_CLEANUP_CMD" no
  if [ "${BO_LOCAL_STACK:-}" = 1 ] && case "$BO_CLINIC_API_URL" in http://127.0.0.1:*) true ;; *) false ;; esac; then chk "no deploy in flight (skipped: local private stack)" ok
  elif command -v gh >/dev/null; then
    for r in mshall/kiorly-marketplace mshall/kiorly-provider-services mshall/kiorly-workspace mshall/kiorly-clinic; do
      hits="$(gh run list --repo "$r" --status in_progress --json workflowName --jq '.[].workflowName' 2>/dev/null | grep -Ei 'kx-test|deploy|cutover|smoke|e2e' || true)"
      [ -z "$hits" ] && chk "no deploy/e2e run in progress in $r" ok || chk "a run is in progress in $r ($hits): reschedule" no
    done
  else chk "gh CLI available for the no-deploy-in-flight check" no; fi
  if [ "$miss" = 0 ]; then stepdone PREFLIGHT PASS "all preconditions present"; echo PREFLIGHT_OK; else stepdone PREFLIGHT FAIL "one or more preconditions missing (see the log above)"; echo PREFLIGHT_FAIL; exit 1; fi
  ;;
run)
  : "${BO_OWNER_EMAIL:?BO_OWNER_EMAIL is required}"; { [ -n "${BO_OWNER_PASSWORD:-}" ] || [ -f "${BO_OWNER_PASSWORD_FILE:-/nonexistent}" ]; } || die "BO_OWNER_PASSWORD or BO_OWNER_PASSWORD_FILE is required"
  trap 'rc=$?; $EVJ finalize --file "$EVF" || true; log "evidence finalized: $EVF"; exit $rc' EXIT
  aws_phase s0
  [ "$AWS_REFUSED" = 0 ] || { log "S0 refused: a Marketplace host still answers; NOTHING else ran. Hold the Marketplace first."; exit 3; }
  clinic_phase A
  aws_phase edge
  clinic_phase B
  clinic_phase snapshot
  RELEASED=0
  if [ -n "${BO_RELEASE_CMD:-}" ]; then RELEASED=1; aws_phase release; clinic_phase verify:after-release; else aws_phase release; fi
  # the rollback is attempted whenever a release was attempted, whatever the release or its verification said (restores the previous pin)
  aws_phase rollback
  [ "$RELEASED" = 0 ] || clinic_phase verify:after-rollback
  [ -z "$FAILED" ] || { log "FAILED phases:$FAILED"; exit 1; }
  log "run finished: no failed phase (non-green steps, if any, are listed in the evidence verdict)"
  ;;
rollback)
  [ -n "${BO_ROLLBACK_CMD:-}" ] && [ -n "${BO_READY_URL:-}" ] || die "BO_ROLLBACK_CMD and BO_READY_URL are required"
  if bash -c "$BO_ROLLBACK_CMD" >/dev/null 2>&1 && [ "$(http_code "$BO_READY_URL")" = 200 ]; then stepdone ROLLBACK-OP PASS "rollback command done, readiness 200"; else stepdone ROLLBACK-OP FAIL "rollback command or readiness failed: escalate, do not release again"; exit 1; fi
  echo "next: gh workflow run kx-test-marketplace-hold.yml --repo mshall/kiorly-workspace -f action=unhold   then: test-window.sh restore"
  ;;
restore)
  url="${BO_MARKETPLACE_READY_URL:-}"; [ -n "$url" ] || die "BO_MARKETPLACE_READY_URL is required"
  ok=1; detail=""
  if grep -qx 'KX_MARKETPLACE_SCALE=0' "$BO_RELEASE_ENV_FILE" 2>/dev/null; then ok=0; detail="the applied release.env still records the hold (fetch it again after the unhold release); "; fi
  c="$(http_code "$url")"; [ "$c" = 200 ] || { ok=0; detail="${detail}Marketplace readiness answers $c, not 200; "; }
  if [ "$ok" = 1 ]; then stepdone RESTORE PASS "Marketplace readiness 200 and the hold key is gone"; else stepdone RESTORE FAIL "$detail run: gh workflow run kx-test-marketplace-hold.yml --repo mshall/kiorly-workspace -f action=unhold"; exit 1; fi
  ;;
cleanup)
  [ -n "${BO_CLEANUP_CMD:-}" ] || die "BO_CLEANUP_CMD is required (the db-seed Lambda invocation with kxE2eOrg=retire)"
  if bash -c "$BO_CLEANUP_CMD" >/dev/null 2>&1; then stepdone CLEANUP-ORG PASS "synthetic organisation retired through the seed path (rows stay, listings paused, users deactivated)"; else stepdone CLEANUP-ORG FAIL "clean-up command failed"; FAILED=1; fi
  if [ -n "${BO_SITE_HOST:-}" ]; then c="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 -H "Host: $BO_SITE_HOST" "$BO_EDGE_BASE_URL/" 2>/dev/null || echo 000)"; [ "$c" = 404 ] && stepdone CLEANUP-SITE PASS "synthetic site host answers 404 (unpublished)" || { stepdone CLEANUP-SITE FAIL "synthetic site host answers $c, expected 404: unpublish it"; FAILED=1; }; fi
  rm -f "$STATE"; log "journey state file removed (evidence kept at $EVF)"
  $EVJ finalize --file "$EVF" >/dev/null || true
  [ -z "$FAILED" ]
  ;;
plan) : ;;
esac
