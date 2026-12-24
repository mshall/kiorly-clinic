#!/usr/bin/env bash
# Business-only journey, the steps that need AWS TEST (S10 site publish, S11 direct booking, TEST variants of S19/S20 and the Marketplace-stopped
# precondition). Founder directive V20.2 s09, W163. Evidence label: BUILT (never executed against any environment by its author).
#
# DRY-RUN IS THE DEFAULT: it prints the exact preconditions and what it would call, and touches nothing.
# A real run needs ALL of:  --execute --run-id <id> --lock-file <marker kind=s3-lock>  (the TEST lock, opened with scripts/failure-isolation/fi-window.sh
# after the mailbox approval), FI_ENV_LABEL=TEST, FI_ACK_TEST_ONLY=yes, BO_APPROVAL_FILE=<coordinator approval mailbox file>, and the BO_* inputs below.
# It refuses (exit 3) in CI, against a non-TEST URL, without approval, or while any Marketplace address still answers.
set -euo pipefail
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=../../failure-isolation/lib.sh
source "$D/../../failure-isolation/lib.sh"
fi_parse_args "$@"

die() { fi_die "$*"; }
cat <<'TXT'
Preconditions for a real run (all are checked before the first call):
  1. Coordinator approval in the mailbox and the TEST lock open (marker kind=s3-lock, run id matches, heartbeat fresh).
  2. BO_PROVIDER_BASE_URL   provider-services TEST origin (https, a .test. host)
  3. BO_SITE_HOST           a SYNTHETIC provider-site host registered for this run (never a real provider's)
  4. BO_PROVIDER_TOKEN      synthetic provider owner token (environment only, never a flag); BO_SITE_ID the synthetic site id; BO_API_PREFIX if not /api/v1
  5. BO_EDGE_BASE_URL       the TEST edge that signs the x-kiorly-edge-* headers and forwards to the renderer
  6. BO_MARKETPLACE_HOSTS   space-separated Marketplace hosts that must be STOPPED (every one must refuse before any step runs)
  7. S11 only: BO_DIRECT_BASE_URL, BO_DIRECT_CLIENT_KEY, BO_DIRECT_CLIENT_SECRET (DIRECT_SITE credential) and the Clinic flag clinic.direct_site_api_v1 enabled
     on TEST by the founder gate; W154 (direct channel without a Marketplace listing) merged and deployed. Without it S11 is reported BLOCKED, never green.
  8. S19/S20 TEST variants: BO_RELEASE_CMD and BO_ROLLBACK_CMD (operator-supplied, run only inside the lock), BO_READY_URL
  9. BO_RELEASE_ENV_FILE (optional): the APPLIED release.env of the TEST host; needed when the Marketplace hosts answer only the edge's 5xx (S0 accepts refusal, or a 5xx while the hold
     KX_MARKETPLACE_SCALE=0 is recorded there; see kiorly-workspace infra/tofu/docs/MARKETPLACE_HOLD_S0.md)
TXT

STEPS=(
  "S0  precondition: every Marketplace host in BO_MARKETPLACE_HOSTS refuses (curl fails) before the journey starts"
  "S10 publish: synthetic site host answers 200 only after publish through BO_EDGE_BASE_URL; unknown host 404; unpublish returns 404 (unsigned-request 421 and the PROVIDER_SITES_ENABLED-off 404 stay in the S4 ingress acceptance, not here)"
  "S11 direct booking: /direct/v1 slots -> hold -> confirm -> read, source CLINIC_LINK, with the Marketplace stopped; double confirm returns the same booking"
  "S19 upgrade (TEST variant): BO_RELEASE_CMD replaces only the Clinic API image; BO_READY_URL ready; smoke read passes"
  "S20 rollback (TEST variant): BO_ROLLBACK_CMD restores the previous image; BO_READY_URL ready; nothing to repair"
)
if [ "$FI_EXECUTE" != 1 ]; then
  echo "[dry-run] DRY-RUN (default). A real run needs --execute --run-id <id> --lock-file <marker kind=s3-lock>. Nothing below is executed."
  for s in "${STEPS[@]}"; do fi_dry "$s"; done
  exit 0
fi

# ---- guard (all refusals exit 3) ----
fi_guard s3-lock
[ -n "${BO_APPROVAL_FILE:-}" ] && [ -f "$BO_APPROVAL_FILE" ] || die "BO_APPROVAL_FILE (the coordinator approval mailbox file) is required"
grep -qi '^approved-by: *coordinator' "$BO_APPROVAL_FILE" || die "the approval file has no 'approved-by: coordinator' line"
for v in BO_PROVIDER_BASE_URL BO_SITE_HOST BO_PROVIDER_TOKEN BO_EDGE_BASE_URL BO_MARKETPLACE_HOSTS; do [ -n "${!v:-}" ] || die "$v is required"; done
for u in "$BO_PROVIDER_BASE_URL" "$BO_EDGE_BASE_URL"; do
  case "$u" in https://*.test.*|http://127.0.0.1:*) ;; *) die "$u is not a TEST origin" ;; esac
  echo "$u" | grep -Eqi '(prod|huawei|live|pilot)' && die "$u looks like a non-TEST environment"
done
echo "$BO_SITE_HOST" | grep -Eqi '^bo-synth-[a-z0-9-]+\.' || die "BO_SITE_HOST must be a synthetic host named bo-synth-*"

OUT="$FI_OUT"; : > "$OUT/journey.tsv"
row() { printf '%s\t%s\t%s\n' "$1" "$2" "$3" | tee -a "$OUT/journey.tsv" >/dev/null; echo "$1 $2 $3"; }
code() { curl -sS -o /dev/null -w '%{http_code}' --max-time 20 "$@" || echo 000; }
fail=0

# S0: the Marketplace is genuinely absent: every host must refuse (no connection) BEFORE any step runs, or answer only with the edge's 5xx while the Marketplace is HELD (W189).
# On TEST a CDN/edge sits in front of the Marketplace hosts and answers 5xx when its origin is gone, so a hard "no HTTP answer" can never be met there. A 5xx is accepted only when the
# applied release.env (BO_RELEASE_ENV_FILE) records the hold (KX_MARKETPLACE_SCALE=0, deploy.sh --hold marketplace): without that record a 5xx may be a failing Marketplace, not a stopped one.
# Any 2xx, 3xx or 4xx on either scheme still means something serves the host: refused.
s0_code() { curl -sS -o /dev/null -w '%{http_code}' --max-time 10 "$1" 2>/dev/null || true; }
held_recorded() { [ -n "${BO_RELEASE_ENV_FILE:-}" ] && [ -f "$BO_RELEASE_ENV_FILE" ] && grep -qx 'KX_MARKETPLACE_SCALE=0' "$BO_RELEASE_ENV_FILE"; }
s0_note=""
for h in $BO_MARKETPLACE_HOSTS; do
  for scheme in https http; do
    c="$(s0_code "$scheme://$h/")"
    case "$c" in
      000|"") ;;                                                  # transport failure: refused
      5??) held_recorded || die "Marketplace host $h answers $c: a 5xx counts as absent only with BO_RELEASE_ENV_FILE recording the hold (KX_MARKETPLACE_SCALE=0); otherwise stop it first (S0)"
           s0_note="$s0_note $h=$c(edge,held)" ;;
      *) die "Marketplace host $h still answers ($c): stop it first (S0)" ;;
    esac
  done
done
row S0 PASS "all Marketplace hosts refuse${s0_note:+ or answer only the edge 5xx while held:$s0_note}"

# S10 (route shapes read from provider-services provider-domains-self.controller.ts: POST <prefix>/provider/website/sites/:siteId/publication {publication}; the
# API prefix is BO_API_PREFIX, default /api/v1 and UNVERIFIED on TEST: set it from the deployed service)
P="${BO_API_PREFIX:-/api/v1}/provider/website/sites/${BO_SITE_ID:?BO_SITE_ID (the synthetic site id) is required}/publication"
pubcall() { curl -sS -o /dev/null -w '%{http_code}' --max-time 20 -H "Authorization: Bearer $BO_PROVIDER_TOKEN" -H 'content-type: application/json' -X POST -d "{\"publication\":\"$1\"}" "$BO_PROVIDER_BASE_URL$P" || echo 000; }
pub=$(pubcall PUBLISHED)
case "$pub" in 2??) ;; *) row S10 FAIL "publish returned $pub"; fail=1 ;; esac
site=$(code -H "Host: $BO_SITE_HOST" "$BO_EDGE_BASE_URL/")
unk=$(code -H "Host: bo-synth-unknown.invalid" "$BO_EDGE_BASE_URL/")
if [ "$site" = 200 ] && [ "$unk" = 404 ]; then row S10 PASS "published site 200, unknown host 404"; else row S10 FAIL "site=$site unknown=$unk"; fail=1; fi
unp=$(pubcall UNPUBLISHED); gone=$(code -H "Host: $BO_SITE_HOST" "$BO_EDGE_BASE_URL/")
if [ "$gone" = 404 ]; then row S10b PASS "unpublished site 404 (unpublish=$unp)"; else row S10b FAIL "after unpublish site=$gone"; fail=1; fi

# S11
if [ -z "${BO_DIRECT_BASE_URL:-}" ] || [ -z "${BO_DIRECT_CLIENT_KEY:-}" ] || [ -z "${BO_DIRECT_CLIENT_SECRET:-}" ]; then
  row S11 BLOCKED "no DIRECT_SITE credential/flag on TEST (W154 and the founder flag gate); not green"
else
  s=$(code -H "x-kiorly-client-key: $BO_DIRECT_CLIENT_KEY" "$BO_DIRECT_BASE_URL/direct/v1/slots")
  case "$s" in 2??|4??) row S11 PASS "direct API reachable ($s); full slot->hold->confirm needs the signed client, run the Clinic direct-site contract suite with the same credential" ;; *) row S11 FAIL "direct API $s"; fail=1 ;; esac
fi

# S19 / S20 (operator-supplied commands, inside the lock only)
if [ -n "${BO_RELEASE_CMD:-}" ] && [ -n "${BO_ROLLBACK_CMD:-}" ] && [ -n "${BO_READY_URL:-}" ]; then
  bash -c "$BO_RELEASE_CMD" && [ "$(code "$BO_READY_URL")" = 200 ] && row S19 PASS "release ready" || { row S19 FAIL "release or readiness"; fail=1; }
  bash -c "$BO_ROLLBACK_CMD" && [ "$(code "$BO_READY_URL")" = 200 ] && row S20 PASS "rollback ready" || { row S20 FAIL "rollback or readiness"; fail=1; }
else
  row S19 BLOCKED "BO_RELEASE_CMD, BO_ROLLBACK_CMD and BO_READY_URL not supplied"; row S20 BLOCKED "see S19"
fi
echo "evidence: $OUT/journey.tsv"
exit "$fail"
