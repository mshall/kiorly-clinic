#!/usr/bin/env bash
# Business-only journey, the steps that need AWS TEST (S10 site publish, S11 direct booking, TEST variants of S19/S20 and the Marketplace-stopped
# precondition). Founder directive V20.2 s09, W163. Evidence label: BUILT (never executed against any environment by its author).
#
# DRY-RUN IS THE DEFAULT: it prints the exact preconditions and what it would call, and touches nothing.
# A real run needs ALL of:  --execute --run-id <id> --lock-file <marker kind=deploy-slot|none>  (a marker from scripts/failure-isolation/fi-window.sh after the mailbox
# approval; NOT s3-lock: that kind holds the S3 deploy lock for the whole window and would block the Marketplace hold workflow and the S19/S20 release, see
# kiorly-workspace infra/tofu/docs/MARKETPLACE_HOLD_S0.md "Ordering rule": hold first, then open the window with deploy-slot or none; W264), FI_ENV_LABEL=TEST, FI_ACK_TEST_ONLY=yes, BO_APPROVAL_FILE=<coordinator approval mailbox file>, and the BO_* inputs below.
# It refuses (exit 3) in CI, against a non-TEST URL, without approval, or while any Marketplace address still answers.
# W568: the synthetic Demo TEST stack of the Clinic is served from its own CloudFront name (no `.test.` label). The operator names that exact host in BO_EXTRA_TEST_HOSTS (comma list, exact match, never a pattern; same rule as lib.mjs isTestBaseUrl). The prod/huawei/live/pilot name refusal still applies.
bo_extra_test_host() { local h="${1#https://}"; h="${h%%/*}"; h="${h%%:*}"; h="$(printf '%s' "$h" | tr 'A-Z' 'a-z')"; [ -n "$h" ] || return 1; local x; for x in $(printf '%s' "${BO_EXTRA_TEST_HOSTS:-}" | tr ',A-Z' ' a-z'); do [ "$x" = "$h" ] && return 0; done; return 1; }
bo_pilot_host() { local h="${1#*://}"; h="${h%%/*}"; h="${h##*@}"; h="${h%%:*}"; h="$(printf '%s' "$h" | tr 'A-Z' 'a-z')"; h="${h%.}"; local p; for p in clinics.test.kiorly.com d92iz83i79c05.cloudfront.net; do { [ "$h" = "$p" ] || [ "${h%.$p}" != "$h" ]; } && return 0; done; return 1; }  # Q-787: same deny list as lib.mjs PILOT_HOSTS (Dr Ahmed's live tenant); evaluated before every accept branch
set -euo pipefail
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=../../failure-isolation/lib.sh
source "$D/../../failure-isolation/lib.sh"
fi_parse_args "$@"
# BO_STEPS (comma list of s0,edge,release,rollback; default all) lets test-window.sh interleave the Clinic API phases between them (W264). BO_LOCK_KIND: deploy-slot (default) or none.
BO_STEPS="${BO_STEPS:-s0,edge,release,rollback}"; BO_LOCK_KIND="${BO_LOCK_KIND:-deploy-slot}"
case "$BO_LOCK_KIND" in deploy-slot|none) ;; *) fi_die "BO_LOCK_KIND must be deploy-slot or none (s3-lock would block the hold and the release)" ;; esac
want() { case ",$BO_STEPS," in *",$1,"*) return 0 ;; *) return 1 ;; esac; }

die() { fi_die "$*"; }
cat <<'TXT'
Preconditions for a real run (all are checked before the first call):
  1. Coordinator approval in the mailbox and the TEST lock open (marker kind=s3-lock, run id matches, heartbeat fresh).
  2. BO_PROVIDER_BASE_URL   provider-services TEST origin (https, a .test. host)
  3. BO_SITE_HOST           a SYNTHETIC provider-site host registered for this run (never a real provider's)
  4. BO_PROVIDER_TOKEN      synthetic provider owner token (environment only, never a flag); BO_SITE_ID the synthetic site id; BO_API_PREFIX if not /api/v1
  5. BO_EDGE_BASE_URL       the TEST edge that signs the x-kiorly-edge-* headers and forwards to the renderer
  6. BO_MARKETPLACE_HOSTS   space-separated Marketplace hosts that must be STOPPED (every one must refuse before any step runs)
  7. S11 only: BO_DIRECT_BASE_URL (Clinic API TEST origin including /api/v1), BO_DIRECT_CLIENT_KEY, BO_DIRECT_CLIENT_SECRET (synthetic DIRECT_SITE credential,
     environment only, never printed), BO_DIRECT_CLINIC_A, BO_DIRECT_CLINICIAN_A, BO_DIRECT_TYPE_A ([TEST] tenant A, allowlisted), BO_DIRECT_CLINIC_B ([TEST]
     tenant B, allowlisted, org OFF), BO_DIRECT_PATIENT_PHONE (reserved synthetic phone), @kiorly/contracts installed (npm ci). BO_DIRECT_PHASE=n0 BEFORE the
     founder gate on clinic.direct_site_api_v1 (row S11-N0), then BO_DIRECT_PHASE=booking after it with the same run id. Missing inputs: BLOCKED, never green.
  8. S19/S20 TEST variants: BO_RELEASE_CMD and BO_ROLLBACK_CMD (operator-supplied, run only inside the lock), BO_READY_URL
  9. BO_RELEASE_ENV_FILE (optional): the APPLIED release.env of the TEST host; needed when the Marketplace hosts answer only the edge's 5xx (S0 accepts refusal, or a 5xx while the hold
     KX_MARKETPLACE_SCALE=0 is recorded there; see kiorly-workspace infra/tofu/docs/MARKETPLACE_HOLD_S0.md)
TXT

STEPS=(
  "S0  precondition: every Marketplace host in BO_MARKETPLACE_HOSTS refuses (curl fails) before the journey starts"
  "S10 publish: synthetic site host answers 200 only after publish through BO_EDGE_BASE_URL; unknown host 404; unpublish returns 404 (unsigned-request 421 and the PROVIDER_SITES_ENABLED-off 404 stay in the S4 ingress acceptance, not here)"
  "S11 direct booking (s11-direct.mjs, every call signed): N0 before the gate 403 FEATURE_DISABLED scope global; then slots 200 -> hold 201 x2 (same hold) -> confirm 201 x2 (one CLINIC_LINK booking) -> read by ref 200, N1 tenant B 403 scope org, cancel 200; any other answer FAIL"
  "S19 upgrade (TEST variant): BO_RELEASE_CMD replaces only the Clinic API image; BO_READY_URL ready; smoke read passes"
  "S20 rollback (TEST variant): BO_ROLLBACK_CMD restores the previous image; BO_READY_URL ready; nothing to repair"
)
if [ "$FI_EXECUTE" != 1 ]; then
  echo "[dry-run] DRY-RUN (default). A real run needs --execute --run-id <id> --lock-file <marker kind=$BO_LOCK_KIND>. Nothing below is executed."
  for s in "${STEPS[@]}"; do fi_dry "$s"; done
  exit 0
fi

# ---- guard (all refusals exit 3) ----
fi_guard "$BO_LOCK_KIND"
[ -n "${BO_APPROVAL_FILE:-}" ] && [ -f "$BO_APPROVAL_FILE" ] || die "BO_APPROVAL_FILE (the coordinator approval mailbox file) is required"
grep -qi '^approved-by: *coordinator' "$BO_APPROVAL_FILE" || die "the approval file has no 'approved-by: coordinator' line"
for v in BO_PROVIDER_BASE_URL BO_SITE_HOST BO_PROVIDER_TOKEN BO_EDGE_BASE_URL BO_MARKETPLACE_HOSTS; do [ -n "${!v:-}" ] || die "$v is required"; done
for u in "$BO_PROVIDER_BASE_URL" "$BO_EDGE_BASE_URL" ${BO_DIRECT_BASE_URL:+"$BO_DIRECT_BASE_URL"}; do
  bo_pilot_host "$u" && die "$u is a pilot host (the live pilot tenant is never a TEST origin, even if named in BO_EXTRA_TEST_HOSTS)"
  case "$u" in https://*.test.*|http://127.0.0.1:*) ;; *) bo_extra_test_host "$u" || die "$u is not a TEST origin" ;; esac
  echo "$u" | grep -Eqi '(prod|huawei|live|pilot)' && die "$u looks like a non-TEST environment"
done
echo "$BO_SITE_HOST" | grep -Eqi '^bo-synth-[a-z0-9-]+\.' || die "BO_SITE_HOST must be a synthetic host named bo-synth-*"

OUT="$FI_OUT"; touch "$OUT/journey.tsv" "$OUT/requests.tsv"   # appended to by every invocation of one window (one file set per run id)
STEP=""; row() { printf '%s\t%s\t%s\n' "$1" "$2" "$3" | tee -a "$OUT/journey.tsv" >/dev/null; echo "$1 $2 $3"; }
# req <method> <route-without-host> <status> <ms>: status of every call is evidence; bodies, headers and tokens are never recorded
req() { printf '%s\t%s\t%s\t%s\t%s\n' "$STEP" "$1" "$2" "$3" "$4" >> "$OUT/requests.tsv"; }
code() { # curl status code of the LAST argument (a URL); records method/route/status/ms into requests.tsv
  local last="" a out c t; for a in "$@"; do last="$a"; done
  out="$(curl -sS -o /dev/null -w '%{http_code} %{time_total}' --max-time 20 "$@" 2>/dev/null || echo '000 0')"; c="${out%% *}"; t="${out##* }"
  req GET "$(printf '%s' "$last" | sed -E 's#^https?://[^/]+##; s#[?].*##')" "$c" "$(awk -v t="$t" 'BEGIN{printf "%d", t*1000}')"; echo "$c"; }
fail=0

# S0: the Marketplace is genuinely absent: every host must refuse (no connection) BEFORE any step runs, or answer only with the edge's 5xx while the Marketplace is HELD (W189).
# On TEST a CDN/edge sits in front of the Marketplace hosts and answers 5xx when its origin is gone, so a hard "no HTTP answer" can never be met there. A 5xx is accepted only when the
# applied release.env (BO_RELEASE_ENV_FILE) records the hold (KX_MARKETPLACE_SCALE=0, deploy.sh --hold marketplace): without that record a 5xx may be a failing Marketplace, not a stopped one.
# Any 2xx, 3xx or 4xx on either scheme still means something serves the host: refused.
s0_code() { local out c; out="$(curl -sS -o /dev/null -w '%{http_code} %{time_total}' --max-time 10 "$1" 2>/dev/null || echo '000 0')"; c="${out%% *}"; req GET "/ (Marketplace host, $2)" "$c" "$(awk -v t="${out##* }" 'BEGIN{printf "%d", t*1000}')"; echo "$c"; }
held_recorded() { [ -n "${BO_RELEASE_ENV_FILE:-}" ] && [ -f "$BO_RELEASE_ENV_FILE" ] && grep -qx 'KX_MARKETPLACE_SCALE=0' "$BO_RELEASE_ENV_FILE"; }
s0_note=""
s0_refuse() { row S0 FAIL "$1"; die "$1"; }
if want s0; then
  STEP=S0
  for h in $BO_MARKETPLACE_HOSTS; do
    for scheme in https http; do
      c="$(s0_code "$scheme://$h/" "$scheme")"
      case "$c" in
        000|"") ;;                                                  # transport failure: refused
        5??) held_recorded || s0_refuse "Marketplace host $h answers $c: a 5xx counts as absent only with BO_RELEASE_ENV_FILE recording the hold (KX_MARKETPLACE_SCALE=0); otherwise stop it first (S0)"
             s0_note="$s0_note $h=$c(edge,held)" ;;
        *) s0_refuse "Marketplace host $h still answers ($c): stop it first (S0)" ;;
      esac
    done
  done
  row S0 PASS "all Marketplace hosts refuse${s0_note:+ or answer only the edge 5xx while held:$s0_note}"
fi

# S10 (route shapes read from provider-services provider-domains-self.controller.ts: POST <prefix>/provider/website/sites/:siteId/publication {publication}; the
# API prefix is BO_API_PREFIX, default /api/v1 and UNVERIFIED on TEST: set it from the deployed service)
PUBLISHED_NOW=0
pubcall() { # records the call; the TEST token never appears in evidence
  local out c; out="$(curl -sS -o /dev/null -w '%{http_code} %{time_total}' --max-time 20 -H "Authorization: Bearer $BO_PROVIDER_TOKEN" -H 'content-type: application/json' -X POST -d "{\"publication\":\"$1\"}" "$BO_PROVIDER_BASE_URL$P" 2>/dev/null || echo '000 0')"; c="${out%% *}"
  printf '%s\tPOST\t%s\t%s\t%s\n' "$STEP" "${P/$BO_SITE_ID/:id}" "$c" "$(awk -v t="${out##* }" 'BEGIN{printf "%d", t*1000}')" >> "$OUT/requests.tsv"; echo "$c"; }
# Whatever happens below, a site this run published is unpublished again on exit (clean-up of the synthetic site).
cleanup_site() { if [ "$PUBLISHED_NOW" = 1 ]; then STEP=S10; local u; u="$(pubcall UNPUBLISHED)"; echo "[cleanup] synthetic site unpublished on exit ($u)"; fi; }
trap cleanup_site EXIT
if want edge; then
  STEP=S10
  P="${BO_API_PREFIX:-/api/v1}/provider/website/sites/${BO_SITE_ID:?BO_SITE_ID (the synthetic site id) is required}/publication"
  pub=$(pubcall PUBLISHED)
  case "$pub" in 2??) PUBLISHED_NOW=1 ;; *) row S10 FAIL "publish returned $pub"; fail=1 ;; esac
  site=$(code -H "Host: $BO_SITE_HOST" "$BO_EDGE_BASE_URL/")
  unk=$(code -H "Host: bo-synth-unknown.invalid" "$BO_EDGE_BASE_URL/")
  if [ "$site" = 200 ] && [ "$unk" = 404 ]; then row S10 PASS "published site 200, unknown host 404"; else row S10 FAIL "site=$site unknown=$unk"; fail=1; fi
  unp=$(pubcall UNPUBLISHED); case "$unp" in 2??) PUBLISHED_NOW=0 ;; esac
  gone=$(code -H "Host: $BO_SITE_HOST" "$BO_EDGE_BASE_URL/")
  if [ "$gone" = 404 ]; then row S10b PASS "unpublished site 404 (unpublish=$unp)"; else row S10b FAIL "after unpublish site=$gone"; fail=1; fi

  # S11 (Q-440 G6): the signed direct-site sequence in s11-direct.mjs; an unsigned call is never made and no 4xx other than the N0/N1 403 shapes counts as green.
  STEP=S11
  if [ -z "${BO_DIRECT_BASE_URL:-}" ] || [ -z "${BO_DIRECT_CLIENT_KEY:-}" ] || [ -z "${BO_DIRECT_CLIENT_SECRET:-}" ]; then
    row S11 BLOCKED "no DIRECT_SITE credential/flag on TEST (W154 and the founder flag gate); not green"; fail=1
  else
    s11out="$(FI_RUN_ID="$FI_RUN_ID" node "$D/s11-direct.mjs" || true)"; s11rows=0
    while IFS=$'\t' read -r tag sid sst sdetail; do
      [ "$tag" = ROW ] || continue; s11rows=$((s11rows+1)); row "$sid" "$sst" "$sdetail"; [ "$sst" = PASS ] || fail=1   # BLOCKED or anything else is never green
    done <<< "$s11out"
    [ "$s11rows" -gt 0 ] || { row S11 FAIL "s11-direct.mjs returned no verdict"; fail=1; }
  fi
fi

# S19 / S20 (operator-supplied commands, inside the window only; the release itself goes through the existing Deploy workflow, never a host edit)
if want release; then
  STEP=S19
  if [ -n "${BO_RELEASE_CMD:-}" ] && [ -n "${BO_READY_URL:-}" ]; then
    bash -c "$BO_RELEASE_CMD" >/dev/null 2>&1 && [ "$(code "$BO_READY_URL")" = 200 ] && row S19 PASS "release ready" || { row S19 FAIL "release or readiness"; fail=1; }
  else row S19 BLOCKED "BO_RELEASE_CMD and BO_READY_URL not supplied"; fi
fi
if want rollback; then
  STEP=S20
  if [ -n "${BO_ROLLBACK_CMD:-}" ] && [ -n "${BO_READY_URL:-}" ]; then
    bash -c "$BO_ROLLBACK_CMD" >/dev/null 2>&1 && [ "$(code "$BO_READY_URL")" = 200 ] && row S20 PASS "rollback ready" || { row S20 FAIL "rollback or readiness"; fail=1; }
  else row S20 BLOCKED "BO_ROLLBACK_CMD and BO_READY_URL not supplied"; fi
fi
echo "evidence: $OUT/journey.tsv and $OUT/requests.tsv"
exit "$fail"
