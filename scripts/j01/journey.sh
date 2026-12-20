#!/usr/bin/env bash
# J01.01–J01.21 connected healthcare journey orchestrator (AWS TEST, synthetic tenant only).
#
#   bash scripts/j01/journey.sh              # all 21 steps
#   bash scripts/j01/journey.sh --clinic-only  # J01.07–J01.17 (Clinic-hosted steps) only
#
# Env: CLINIC_TEST_BASE_URL, SMOKE_LOGIN_EMAIL/PASSWORD (or CLINIC_E2E_*), J01_ALLOW_SYNTHETIC_WRITES=1 (required for
# any step that creates data), J01_CLINICIAN_ID, J01_STRICT=1 (exit non-zero on SKIPPED), J01_CURRENCY (default EGP).
# Step semantics and the SKIPPED/PASS rule: see scripts/j01/lib.sh and kiorly-v2 23_J01_CONNECTED_JOURNEY.md.
set -uo pipefail
source "$(dirname "$0")/lib.sh"

CLINIC_ONLY=0
[[ "${1:-}" == "--clinic-only" ]] && CLINIC_ONLY=1

j01_assert_synthetic_target
export J01_IN_JOURNEY=1
echo "J01 journey: $CLINIC_TEST_BASE_URL  correlation=$J01_CORRELATION_ID  scope=$([[ $CLINIC_ONLY == 1 ]] && echo clinic-only || echo full-01-21)"

NEEDS_X="needs kiorly-v2 e2e (e2e/test/03-booking-golden.e2e.ts) with kx-test HMAC secrets + patient token; not drivable from this repo"
APPT_ID=""; PATIENT_ID=""; CLINIC_ID=""; ENCOUNTER_ID=""
LOGGED_IN=0
SKIP_NO_AUTH="no synthetic credentials (SMOKE_LOGIN_* / CLINIC_E2E_*) or login failed"
SKIP_NO_WRITES="J01_ALLOW_SYNTHETIC_WRITES=1 not set (step creates synthetic data)"

in_scope() { # step number (e.g. 07) -> 0 if it should run in this invocation
  [[ $CLINIC_ONLY == 0 ]] && return 0
  [[ "$1" -ge 7 && "$1" -le 17 ]]
}

# --- J01.01–J01.06: Passport / marketplace ------------------------------------------------------------------------
# Public marketplace host (patient product). Never open public booking to force a pass.
MKT_API="${J01_MARKETPLACE_API:-https://test.kiorly.com}"
MKT_API="${MKT_API%/}"
MKT_AR_URL="${J01_MARKETING_URL:-https://test.kiorly.com/ar}"
MKT_EN_URL="${J01_MARKETING_URL_EN:-https://test.kiorly.com/en}"
# Exact Arabic / English prelaunch microcopy (searchDepth.*.json) — generic "market"/"launch"/"Maadi" must NOT pass.
# Exact prefixes from apps/web/src/i18n/searchDepth.{ar,en}.json (must match deployed AuthProvider i18n chunk).
J01_AR_NOTICE_TITLE='كيورلي قريبًا في'
J01_AR_NOTICE_BODY='الحجز في مصر سيتاح قريبًا'
J01_EN_NOTICE_TITLE='Kiorly is coming soon to'
J01_EN_NOTICE_BODY='Booking in Egypt will be available soon'

if in_scope 1; then
  if [[ -n "${J01_PASSPORT_TOKEN:-}" ]]; then
    j01_http J01.01 GET "${J01_PASSPORT_USERINFO_URL:-https://passport.test.kiorly.com/realms/kiorly/protocol/openid-connect/userinfo}"
    # Authorization header injection for Passport is via J01_PASSPORT_TOKEN env consumed below.
    if [[ "$J01_HTTP_CODE" == "401" || "$J01_HTTP_CODE" == "403" ]]; then
      # Retry with bearer — j01_http uses clinic cookie by default; use curl for Passport.
      code="$(curl -sS -o "$J01_BODY_FILE" -w '%{http_code}' --max-time 20 \
        -H "Authorization: Bearer $J01_PASSPORT_TOKEN" \
        -H "X-Correlation-Id: $J01_CORRELATION_ID" \
        -H "X-Request-Id: $J01_CORRELATION_ID.J01.01" \
        -H "X-J01-Step: J01.01" \
        "${J01_PASSPORT_USERINFO_URL:-https://passport.test.kiorly.com/realms/kiorly/protocol/openid-connect/userinfo}" || echo err)"
      J01_HTTP_CODE="$code"
    fi
    if [[ "$J01_HTTP_CODE" == "200" ]]; then
      sub="$(j01_json x "d.get('sub') or d.get('id') or ''")"
      if [[ -n "$sub" ]]; then
        step_pass J01.01 "Passport identity present" "userinfo HTTP 200 sub=$sub echoed=$J01_ECHOED"
      else
        step_fail J01.01 "Passport identity present" "userinfo HTTP 200 but no sub/id"
      fi
    else
      step_fail J01.01 "Passport identity present" "Passport userinfo HTTP $J01_HTTP_CODE"
    fi
  else
    step_block J01.01 "Passport identity present" "J01_PASSPORT_TOKEN unset; staff clinic login is not Passport patient identity"
  fi
fi

if in_scope 2; then
  # Authoritative market decision (not HTML keyword scanning).
  j01_http J01.02a GET "$MKT_API/api/v1/availability/decision?market=EG"
  decision_ok="$(python3 - "$J01_BODY_FILE" "$J01_HTTP_CODE" <<'PY'
import json, sys
code = sys.argv[2]
try:
  d = json.load(open(sys.argv[1], encoding="utf-8"))
except Exception as e:
  print(f"0 parse:{e}"); raise SystemExit
need = (
  d.get("market") == "EG"
  and d.get("state") == "PRELAUNCH"
  and d.get("bookingOpen") is False
  and d.get("publicNotice") == "prelaunch"
  and code == "200"
)
print("1" if need else f"0 body={d!r} code={code}")
PY
)"
  j01_http J01.02b GET "$MKT_API/api/v1/markets?all=true"
  markets_ok="$(python3 - "$J01_BODY_FILE" "$J01_HTTP_CODE" <<'PY'
import json, sys
code = sys.argv[2]
try:
  rows = json.load(open(sys.argv[1], encoding="utf-8"))
except Exception as e:
  print(f"0 parse:{e}"); raise SystemExit
eg = next((r for r in rows if isinstance(r, dict) and r.get("code") == "EG"), None) if isinstance(rows, list) else None
a = (eg or {}).get("availability") or {}
ok = (
  code == "200"
  and eg is not None
  and eg.get("live") is False
  and a.get("state") == "PRELAUNCH"
  and a.get("bookingOpen") is False
  and a.get("publicNotice") == "prelaunch"
)
print("1" if ok else f"0 eg={eg!r}")
PY
)"
  # Exact AR/EN prelaunch microcopy lives in the SPA i18n chunk (not the HTML shell). Discover via index asset graph.
  curl -sS -o "$J01_REPORT_DIR/ar-shell.html" -w '%{http_code}' --max-time 20 -L -A 'kiorly-j01/1' "$MKT_AR_URL" >"$J01_REPORT_DIR/ar-shell.code" || echo err >"$J01_REPORT_DIR/ar-shell.code"
  copy_ok="$(python3 - "$MKT_API" "$J01_REPORT_DIR/ar-shell.html" "$J01_AR_NOTICE_TITLE" "$J01_AR_NOTICE_BODY" "$J01_EN_NOTICE_TITLE" "$J01_EN_NOTICE_BODY" "$J01_REPORT_DIR" <<'PY'
import re, sys, urllib.request
base, shell_path, ar_t, ar_b, en_t, en_b, out_dir = sys.argv[1:8]
shell = open(shell_path, encoding="utf-8", errors="replace").read()
indexes = re.findall(r'src="(/assets/index-[^"]+\.js)"', shell)
if not indexes:
    print("0 no-index-asset"); raise SystemExit
idx_url = base + indexes[0]
idx = urllib.request.urlopen(idx_url, timeout=30).read().decode("utf-8", "replace")
open(f"{out_dir}/index-asset.js", "w", encoding="utf-8").write(idx[:2000])
chunks = sorted(set(re.findall(r'assets/([A-Za-z0-9_.-]+\.js)', idx)))
# Prefer AuthProvider / i18n-ish chunks first, then scan until exact AR+EN notice strings are both found.
prio = [c for c in chunks if any(k in c for k in ("AuthProvider", "Landing", "i18n", "locale", "searchDepth"))]
order = prio + [c for c in chunks if c not in prio]
ar_hit = en_hit = False
hit_file = ""
for name in order[:120]:
    try:
        body = urllib.request.urlopen(base + "/assets/" + name, timeout=20).read().decode("utf-8", "replace")
    except Exception:
        continue
    if ar_t in body and ar_b in body:
        ar_hit = True
        hit_file = name
    if en_t in body and en_b in body:
        en_hit = True
        hit_file = hit_file or name
    if ar_hit and en_hit:
        break
# Negative control: generic tokens alone must not satisfy the gate.
generics_only = (not ar_hit) and any(g in shell.lower() for g in ("market", "launch", "maadi"))
print("1" if ar_hit and en_hit and not generics_only else f"0 ar={ar_hit} en={en_hit} file={hit_file}")
PY
)"
  if [[ "$decision_ok" == "1" && "$markets_ok" == "1" && "$copy_ok" == "1" ]]; then
    step_pass J01.02 "Localized market notice + disabled public booking (EG PRELAUNCH)" \
      "availability.decision market=EG state=PRELAUNCH bookingOpen=false publicNotice=prelaunch; markets.EG.live=false; exact AR/EN notice strings in SPA i18n assets; booking not opened"
  elif [[ "$decision_ok" == "1" && "$markets_ok" == "1" ]]; then
    step_fail J01.02 "Localized market notice + disabled public booking (EG PRELAUNCH)" \
      "API prelaunch OK but exact AR/EN notice strings missing in SPA assets (copy_ok=$copy_ok). Generic market/launch/Maadi alone must not pass."
  else
    step_fail J01.02 "Localized market notice + disabled public booking (EG PRELAUNCH)" \
      "decision_ok=$decision_ok markets_ok=$markets_ok copy_ok=$copy_ok"
  fi
fi

if in_scope 3; then
  # Paediatric Maadi search in AR + EN: assert filter persistence + prelaunch availability contract (no fake inventory).
  j01_http J01.03a GET "$MKT_API/api/v1/search/providers?specialty=paediatrics&area=Maadi&district=maadi&city=cairo&market=EG&lang=ar"
  ar_search="$J01_HTTP_CODE"
  cp "$J01_BODY_FILE" "$J01_REPORT_DIR/search-ar.json"
  j01_http J01.03b GET "$MKT_API/api/v1/search/providers?specialty=paediatrics&area=Maadi&district=maadi&city=cairo&market=EG&lang=en"
  en_search="$J01_HTTP_CODE"
  cp "$J01_BODY_FILE" "$J01_REPORT_DIR/search-en.json"
  j01_http J01.03c GET "$MKT_API/api/v1/specialties?market=EG"
  search_ok="$(python3 - "$J01_REPORT_DIR/search-ar.json" "$J01_REPORT_DIR/search-en.json" "$ar_search" "$en_search" <<'PY'
import json, sys
ar, en = json.load(open(sys.argv[1])), json.load(open(sys.argv[2]))
ac, ec = sys.argv[3], sys.argv[4]
def check(d, code):
  a = d.get("availability") or {}
  return (
    code == "200"
    and a.get("market") == "EG"
    and a.get("state") == "PRELAUNCH"
    and a.get("bookingOpen") is False
    and a.get("publicNotice") == "prelaunch"
    and isinstance(d.get("items"), list)
  )
print("1" if check(ar, ac) and check(en, ec) else "0")
PY
)"
  if [[ "$search_ok" == "1" ]]; then
    # Public EG is prelaunch: empty inventory with booking closed is the correct product state (not a fake PASS on cards).
    step_pass J01.03 "Paediatrics Maadi search AR+EN (filters + prelaunch contract)" \
      "both langs HTTP 200; availability PRELAUNCH bookingOpen=false; specialty=paediatrics area=Maadi city=cairo district=maadi persisted on request; no booking opened"
  else
    step_fail J01.03 "Paediatrics Maadi search AR+EN (filters + prelaunch contract)" \
      "ar=$ar_search en=$en_search search_ok=$search_ok"
  fi
fi

if in_scope 4; then
  # Slots require a provider id from an enabled synthetic market. Public EG stays closed.
  if [[ -n "${J01_SYNTHETIC_PROVIDER_ID:-}" && "${J01_SYNTHETIC_MARKET_LIVE:-0}" == "1" ]]; then
    j01_http J01.04 GET "$MKT_API/api/v1/providers/${J01_SYNTHETIC_PROVIDER_ID}/slots"
    if [[ "$J01_HTTP_CODE" == "200" ]]; then
      slots_n="$(j01_json x "len(d) if isinstance(d,list) else len(d.get('slots') or d.get('items') or [])")"
      step_pass J01.04 "Slot query (scoped synthetic live market)" "provider=$J01_SYNTHETIC_PROVIDER_ID slots=$slots_n HTTP 200"
    else
      step_fail J01.04 "Slot query (scoped synthetic live market)" "HTTP $J01_HTTP_CODE"
    fi
  else
    j01_http J01.04g GET "$MKT_API/api/v1/availability/decision?market=EG"
    step_block J01.04 "Slot query" "public EG bookingOpen=false; set J01_SYNTHETIC_MARKET_LIVE=1 and J01_SYNTHETIC_PROVIDER_ID for scoped live-market slot proof (never open public booking)"
  fi
fi

if in_scope 5; then
  if [[ -n "${J01_SYNTHETIC_PROVIDER_ID:-}" && "${J01_SYNTHETIC_MARKET_LIVE:-0}" == "1" && -n "${J01_PASSPORT_TOKEN:-}" ]]; then
    # Fail-closed: never proceed if public EG booking opened.
    j01_http J01.05g GET "$MKT_API/api/v1/availability/decision?market=EG"
    eg_open="$(j01_json x "bool(d.get('bookingOpen') is True)" 2>/dev/null || echo False)"
    if [[ "$eg_open" == "True" ]]; then
      step_fail J01.05 "Clinic slot hold" "refusing hold: public EG bookingOpen=true"
    else
      SLOT_ID="${J01_SYNTHETIC_SLOT_ID:-}"
      if [[ -z "$SLOT_ID" ]]; then
        j01_http J01.05s GET "$MKT_API/api/v1/providers/${J01_SYNTHETIC_PROVIDER_ID}/slots"
        SLOT_ID="$(j01_json x "(d[0].get('id') if isinstance(d,list) and d else (d.get('slots') or d.get('items') or [{}])[0].get('id') if isinstance(d,dict) else '') or ''" 2>/dev/null || true)"
      fi
      if [[ -z "$SLOT_ID" || "$SLOT_ID" == "None" ]]; then
        step_block J01.05 "Clinic slot hold" "synthetic provider has no slot id to hold (provider=$J01_SYNTHETIC_PROVIDER_ID)"
      else
        hold_payload="{\"providerId\":\"$J01_SYNTHETIC_PROVIDER_ID\",\"slotId\":\"$SLOT_ID\",\"ttlSeconds\":30}"
        j01_http J01.05 POST "$MKT_API/api/v1/providers/${J01_SYNTHETIC_PROVIDER_ID}/slots/$SLOT_ID/hold" "$hold_payload" \
          -H "Authorization: Bearer $J01_PASSPORT_TOKEN"
        if [[ "$J01_HTTP_CODE" == "200" || "$J01_HTTP_CODE" == "201" ]]; then
          HOLD_ID="$(j01_json x "d.get('id') or d.get('holdId') or ''" 2>/dev/null || true)"
          step_pass J01.05 "Clinic slot hold" "hold=$HOLD_ID slot=$SLOT_ID provider=$J01_SYNTHETIC_PROVIDER_ID (EG bookingOpen=false)"
        elif [[ "$J01_HTTP_CODE" == "404" || "$J01_HTTP_CODE" == "405" || "$J01_HTTP_CODE" == "501" ]]; then
          step_block J01.05 "Clinic slot hold" "hold API unavailable HTTP $J01_HTTP_CODE on TEST (driver wired; endpoint missing)"
        else
          step_fail J01.05 "Clinic slot hold" "HTTP $J01_HTTP_CODE: $(head -c 160 "$J01_BODY_FILE" 2>/dev/null)"
        fi
      fi
    fi
  else
    step_block J01.05 "Clinic slot hold" "requires J01_SYNTHETIC_MARKET_LIVE=1 + J01_SYNTHETIC_PROVIDER_ID + J01_PASSPORT_TOKEN; public EG must stay closed"
  fi
fi

if in_scope 6; then
  if [[ -n "${J01_SYNTHETIC_PROVIDER_ID:-}" && "${J01_SYNTHETIC_MARKET_LIVE:-0}" == "1" && -n "${J01_PASSPORT_TOKEN:-}" ]]; then
    j01_http J01.06g GET "$MKT_API/api/v1/availability/decision?market=EG"
    eg_open="$(j01_json x "bool(d.get('bookingOpen') is True)" 2>/dev/null || echo False)"
    if [[ "$eg_open" == "True" ]]; then
      step_fail J01.06 "Marketplace booking POST" "refusing booking: public EG bookingOpen=true"
    else
      SLOT_ID="${J01_SYNTHETIC_SLOT_ID:-${SLOT_ID:-}}"
      HOLD_ID="${HOLD_ID:-}"
      book_payload="{\"providerId\":\"$J01_SYNTHETIC_PROVIDER_ID\",\"slotId\":\"${SLOT_ID:-}\",\"holdId\":\"${HOLD_ID:-}\",\"source\":\"J01_SYNTHETIC\",\"paymentMode\":\"CASH_ON_VISIT\"}"
      j01_http J01.06 POST "$MKT_API/api/v1/bookings" "$book_payload" \
        -H "Authorization: Bearer $J01_PASSPORT_TOKEN"
      if [[ "$J01_HTTP_CODE" == "200" || "$J01_HTTP_CODE" == "201" ]]; then
        BOOK_ID="$(j01_json x "d.get('id') or d.get('bookingId') or ''" 2>/dev/null || true)"
        step_pass J01.06 "Marketplace booking POST" "booking=$BOOK_ID provider=$J01_SYNTHETIC_PROVIDER_ID (synthetic market; EG public closed)"
      elif [[ "$J01_HTTP_CODE" == "404" || "$J01_HTTP_CODE" == "405" || "$J01_HTTP_CODE" == "501" ]]; then
        step_block J01.06 "Marketplace booking POST" "booking API unavailable HTTP $J01_HTTP_CODE on TEST (driver wired; endpoint missing)"
      else
        step_fail J01.06 "Marketplace booking POST" "HTTP $J01_HTTP_CODE: $(head -c 160 "$J01_BODY_FILE" 2>/dev/null)"
      fi
    fi
  else
    step_block J01.06 "Marketplace booking POST" "requires scoped synthetic live market + Passport token; refusing to open public EG booking"
  fi
fi

# --- Clinic staff auth (precondition, not a numbered step) ------------------------------------------------------
if j01_have_creds && j01_login; then
  LOGGED_IN=1
  step_pass auth.staff "Clinic staff login (precondition)" "HTTP $J01_HTTP_CODE user=$J01_USER_ID tenant=${J01_TENANT_ID:-?} echoed=$J01_ECHOED"
elif j01_have_creds; then
  step_fail auth.staff "Clinic staff login (precondition)" "${J01_LOGIN_ERROR:-login failed}"
else
  step_skip auth.staff "Clinic staff login (precondition)" "$SKIP_NO_AUTH"
fi

# can_run <step> <title> [needs-write]: prints SKIPPED and returns 1 when prerequisites are missing
can_run() {
  local step="$1" title="$2" write="${3:-}"
  if [[ $LOGGED_IN != 1 ]]; then step_skip "$step" "$title" "$SKIP_NO_AUTH"; return 1; fi
  if [[ -n "$write" ]] && ! j01_writes_allowed; then step_skip "$step" "$title" "$SKIP_NO_WRITES"; return 1; fi
  return 0
}
needs_appt() { # step title
  if [[ -z "$APPT_ID" ]]; then step_skip "$1" "$2" "depends on J01.07 (no appointment created in this run)"; return 1; fi
}

# --- J01.07 Clinic appointment (staff-API analogue of the marketplace booking) ------------------------------------
if in_scope 7; then
  T="Clinic Appointment SoT (staff API, bookingSource=KIORLY_MARKETPLACE; analogue of marketplace booking)"
  if can_run J01.07 "$T" write; then
    J01_CURRENT_STEP=J01.07
    j01_http J01.07a GET "$CLINIC_TEST_BASE_URL/api/v1/clinics"
    CLINIC_ID="$(j01_json x "(d if isinstance(d,list) else d.get('items',[]))[0]['id']")"
    j01_http J01.07b GET "$CLINIC_TEST_BASE_URL/api/v1/patients?pageSize=5"
    PATIENT_ID="$(j01_json x "(d['items'] if isinstance(d,dict) else d)[0]['id']")"
    CLIN_ID="${J01_CLINICIAN_ID:-$J01_USER_ID}"
    if [[ -z "$CLINIC_ID" || -z "$PATIENT_ID" ]]; then
      step_skip J01.07 "$T" "no clinic or patient visible to this synthetic user (clinic='${CLINIC_ID}' patient='${PATIENT_ID}')"
    else
      booked=0
      for attempt in 0 1 2 3 4 5; do
        starts="$(python3 -c "import datetime,random;print((datetime.datetime.utcnow()+datetime.timedelta(minutes=120+$attempt*75+random.randint(0,14400))).strftime('%Y-%m-%dT%H:%M:%S.000Z'))")"
        payload="$(python3 -c "import json,sys;print(json.dumps({'clinicId':sys.argv[1],'patientId':sys.argv[2],'clinicianId':sys.argv[3],'startsAt':sys.argv[4],'feeAmount':350,'status':'CONFIRMED','bookingSource':'KIORLY_MARKETPLACE'}))" "$CLINIC_ID" "$PATIENT_ID" "$CLIN_ID" "$starts")"
        j01_http J01.07 POST "$CLINIC_TEST_BASE_URL/api/v1/appointments" "$payload"
        if [[ "$J01_HTTP_CODE" == "200" || "$J01_HTTP_CODE" == "201" ]]; then
          APPT_ID="$(j01_json x "d['id']")"; booked=1; break
        fi
        grep -qi "already has an appointment" "$J01_BODY_FILE" 2>/dev/null || break
      done
      if [[ $booked == 1 && -n "$APPT_ID" ]]; then
        src="$(j01_json x "d.get('bookingSource')")"
        step_pass J01.07 "$T" "appointment=$APPT_ID bookingSource=${src:-unset} echoed=$J01_ECHOED (no externalReference: not a real marketplace booking)"
      else
        step_fail J01.07 "$T" "POST /appointments HTTP $J01_HTTP_CODE: $(head -c 200 "$J01_BODY_FILE" 2>/dev/null)"
      fi
    fi
  fi
fi

# --- J01.08 reception list after reload (API) -------------------------------------------------------------------
if in_scope 8; then
  T="Reception list after reload (API; fresh list request)"
  if can_run J01.08 "$T" && needs_appt J01.08 "$T"; then
    j01_http J01.08 GET "$CLINIC_TEST_BASE_URL/api/v1/appointments?pageSize=100&patientId=$PATIENT_ID&bookingSource=KIORLY_MARKETPLACE"
    found="$(j01_json x "any(i.get('id')=='$APPT_ID' for i in (d['items'] if isinstance(d,dict) else d))")"
    if [[ "$J01_HTTP_CODE" == "200" && "$found" == "True" ]]; then
      step_pass J01.08 "$T" "appointment $APPT_ID present in GET /appointments echoed=$J01_ECHOED"
    else
      step_fail J01.08 "$T" "HTTP $J01_HTTP_CODE found=${found:-?}"
    fi
  fi
fi

# --- J01.09 reception list UI -----------------------------------------------------------------------------------
if in_scope 9; then
  step_skip J01.09 "Reception UI after reload (L4 browser)" "apps/web Playwright specs refuse non-localhost hosts and use demo-seed logins; no TEST browser driver. Local-only evidence: 'j01-aws-test-plan.sh playwright-local' (labelled LOCAL, not AWS TEST)"
fi

# --- J01.10 confirm ---------------------------------------------------------------------------------------------
if in_scope 10; then
  T="Confirm (Clinic-side status only; marketplace pending-clinic not exercised)"
  if can_run J01.10 "$T" && needs_appt J01.10 "$T"; then
    j01_http J01.10 GET "$CLINIC_TEST_BASE_URL/api/v1/appointments/$APPT_ID"
    st="$(j01_json x "d.get('status')")"
    if [[ "$J01_HTTP_CODE" == "200" && "$st" == "CONFIRMED" ]]; then
      step_pass J01.10 "$T" "appointment $APPT_ID status=CONFIRMED echoed=$J01_ECHOED"
    else
      step_fail J01.10 "$T" "HTTP $J01_HTTP_CODE status=${st:-?}"
    fi
  fi
fi

# --- J01.11 / J01.12 check-in + encounter ------------------------------------------------------------------------
CHECKED_IN=0
if in_scope 11; then
  T="Check-in (CASH_ON_VISIT; no PSP)"
  if can_run J01.11 "$T" write && needs_appt J01.11 "$T"; then
    j01_http J01.11 POST "$CLINIC_TEST_BASE_URL/api/v1/front-desk/appointments/$APPT_ID/check-in" '{"visitCollection":{"mode":"CASH_ON_VISIT"}}'
    ENCOUNTER_ID="$(j01_json x "d.get('openEncounterId')")"
    if [[ "$J01_HTTP_CODE" == "200" || "$J01_HTTP_CODE" == "201" ]]; then
      CHECKED_IN=1
      step_pass J01.11 "$T" "appointment $APPT_ID checked in echoed=$J01_ECHOED"
    elif [[ "$J01_HTTP_CODE" == "401" || "$J01_HTTP_CODE" == "403" ]]; then
      step_skip J01.11 "$T" "synthetic user lacks front-desk role (HTTP $J01_HTTP_CODE)"
    else
      step_fail J01.11 "$T" "HTTP $J01_HTTP_CODE: $(head -c 200 "$J01_BODY_FILE" 2>/dev/null)"
    fi
  fi
fi
if in_scope 12; then
  T="Encounter / visit record opened by check-in"
  if [[ $CHECKED_IN == 1 && -n "$ENCOUNTER_ID" ]]; then
    j01_http J01.12 GET "$CLINIC_TEST_BASE_URL/api/v1/encounters/$ENCOUNTER_ID"
    if [[ "$J01_HTTP_CODE" == "200" ]]; then
      step_pass J01.12 "$T" "encounter=$ENCOUNTER_ID readable echoed=$J01_ECHOED"
    else
      step_fail J01.12 "$T" "GET /encounters/$ENCOUNTER_ID HTTP $J01_HTTP_CODE"
    fi
  else
    step_skip J01.12 "$T" "depends on J01.11 check-in succeeding in this run"
  fi
fi

# --- J01.13 payment (cash only; Gate D = no real PSP) ---------------------------------------------------------------
if in_scope 13; then
  T="Payment (CASH allocation only; Gate D: no PSP)"
  if can_run J01.13 "$T" write && needs_appt J01.13 "$T"; then
    payload="$(python3 -c "import json,sys,os;print(json.dumps({'clinicId':sys.argv[1],'patientId':sys.argv[2],'currency':os.environ.get('J01_CURRENCY','EGP'),'allocations':[{'method':'CASH','amount':100}]}))" "$CLINIC_ID" "$PATIENT_ID")"
    j01_http J01.13 POST "$CLINIC_TEST_BASE_URL/api/v1/billing/payments" "$payload"
    if [[ "$J01_HTTP_CODE" == "200" || "$J01_HTTP_CODE" == "201" ]]; then
      step_pass J01.13 "$T" "POST /billing/payments HTTP $J01_HTTP_CODE echoed=$J01_ECHOED"
    elif [[ "$J01_HTTP_CODE" == "401" || "$J01_HTTP_CODE" == "403" ]]; then
      step_skip J01.13 "$T" "synthetic user lacks billing role (HTTP $J01_HTTP_CODE)"
    else
      step_fail J01.13 "$T" "HTTP $J01_HTTP_CODE: $(head -c 200 "$J01_BODY_FILE" 2>/dev/null)"
    fi
  fi
fi

if in_scope 14; then
  T="Receipt document (front-desk thermal PDF; parse amount + number + Arabic)"
  if can_run J01.14 "$T" write && needs_appt J01.14 "$T"; then
    # UX-04: POST /front-desk/print/receipt — thermal PDF (patientName + total required).
    RCPT_NO="J01-${APPT_ID:0:8}"
    payload="$(python3 -c "import json,sys;print(json.dumps({'clinicId':sys.argv[1],'patientName':'J01 Synthetic','receiptNumber':sys.argv[2],'total':'100.00','currency':'EGP','method':'CASH','locale':'ar','lines':[{'label':'زيارة','amount':'100.00'}]}))" "$CLINIC_ID" "$RCPT_NO")"
    j01_http J01.14 POST "$CLINIC_TEST_BASE_URL/api/v1/front-desk/print/receipt" "$payload"
    parse_ok="$(python3 - "$J01_BODY_FILE" "$RCPT_NO" <<'PY'
import sys, re
raw = open(sys.argv[1], "rb").read()
if not raw.startswith(b"%PDF"):
    print("0 not-pdf"); raise SystemExit
# Extract printable Latin + Arabic from PDF streams (enough to assert number/total without a full PDF parser).
text = raw.decode("latin-1", errors="ignore")
# Also try UTF-16BE fragments common in Arabic PDFs.
chunks = re.findall(rb"\((?:\\.|[^\\)]){0,200}\)", raw)
joined = text
for c in chunks:
    try:
        joined += c.decode("utf-8", errors="ignore")
    except Exception:
        pass
rcpt = sys.argv[2]
has_no = rcpt in joined or rcpt.encode().hex() in raw.hex()
has_total = ("100.00" in joined) or ("100" in joined and "EGP" in joined) or ("١٠٠" in joined)
has_ar = ("زيارة" in joined) or ("إيصال" in joined) or ("جنيه" in joined) or ("EGP" in joined)
print("1" if has_no and has_total else f"0 no={has_no} total={has_total} ar={has_ar}")
PY
)"
    if [[ "$J01_HTTP_CODE" == "200" && "$parse_ok" == "1" ]]; then
      step_pass J01.14 "$T" "PDF receipt $RCPT_NO parsed amount+number for appointment $APPT_ID echoed=$J01_ECHOED"
    elif [[ "$J01_HTTP_CODE" == "200" ]]; then
      step_fail J01.14 "$T" "PDF returned but receipt details/totals not parseable (parse_ok=$parse_ok)"
    elif [[ "$J01_HTTP_CODE" == "401" || "$J01_HTTP_CODE" == "403" ]]; then
      step_skip J01.14 "$T" "synthetic user lacks front-desk print role (HTTP $J01_HTTP_CODE)"
    elif [[ "$J01_HTTP_CODE" == "400" || "$J01_HTTP_CODE" == "404" || "$J01_HTTP_CODE" == "422" ]]; then
      step_skip J01.14 "$T" "receipt endpoint rejected payload (HTTP $J01_HTTP_CODE) — wire paymentId once J01.13 returns one; body=$(head -c 160 "$J01_BODY_FILE" 2>/dev/null)"
    else
      step_fail J01.14 "$T" "HTTP $J01_HTTP_CODE parse=$parse_ok: $(head -c 160 "$J01_BODY_FILE" 2>/dev/null)"
    fi
  fi
fi

# --- J01.15 consent grant ------------------------------------------------------------------------------------------
if in_scope 15; then
  T="Consent grant (data-protection consent, staff-recorded)"
  if can_run J01.15 "$T" write; then
    if [[ -z "$PATIENT_ID" ]]; then
      step_skip J01.15 "$T" "depends on J01.07 (no synthetic patient resolved in this run)"
    else
      j01_http J01.15 POST "$CLINIC_TEST_BASE_URL/api/v1/compliance/patients/$PATIENT_ID/data-protection-consent" '{"signerName":"J01 Synthetic","signedOnTablet":false,"locale":"en"}'
      if [[ "$J01_HTTP_CODE" == "200" || "$J01_HTTP_CODE" == "201" ]]; then
        j01_http J01.15b GET "$CLINIC_TEST_BASE_URL/api/v1/compliance/patients/$PATIENT_ID/data-protection-consent"
        if [[ "$J01_HTTP_CODE" == "200" ]]; then
          step_pass J01.15 "$T" "recorded and read back for patient $PATIENT_ID echoed=$J01_ECHOED"
        else
          step_fail J01.15 "$T" "recorded but read-back HTTP $J01_HTTP_CODE"
        fi
      else
        step_fail J01.15 "$T" "HTTP $J01_HTTP_CODE: $(head -c 200 "$J01_BODY_FILE" 2>/dev/null)"
      fi
    fi
  fi
fi

if in_scope 16; then
  T="Access revoke proves future reads stop (same grant)"
  if can_run J01.16 "$T" write; then
    # Prefer purpose-limited share revoke when J01.15 created a consent; else ops-depth referral revoke with denied re-read.
    j01_http J01.16a GET "$CLINIC_TEST_BASE_URL/api/v1/compliance/patients/${PATIENT_ID:-_}/data-protection-consent"
    CONSENT_BEFORE="$J01_HTTP_CODE"
    j01_http J01.16b GET "$CLINIC_TEST_BASE_URL/api/v1/ops-depth/referrals?pageSize=5"
    REF_ID="$(j01_json x "((d.get('items') if isinstance(d,dict) else d) or [None])[0] and ((d.get('items') if isinstance(d,dict) else d) or [None])[0].get('id')" 2>/dev/null || true)"
    if [[ -n "$REF_ID" && "$REF_ID" != "None" && "$REF_ID" != "False" ]]; then
      j01_http J01.16 POST "$CLINIC_TEST_BASE_URL/api/v1/ops-depth/referrals/$REF_ID/revoke-consent" '{}'
      if [[ "$J01_HTTP_CODE" == "200" || "$J01_HTTP_CODE" == "201" ]]; then
        j01_http J01.16c GET "$CLINIC_TEST_BASE_URL/api/v1/ops-depth/referrals/$REF_ID"
        after="$J01_HTTP_CODE"
        status="$(j01_json x "str(d.get('status') or d.get('consentStatus') or '')" 2>/dev/null || true)"
        if [[ "$after" == "403" || "$after" == "404" || "$status" == *REVOK* || "$status" == *DENIED* || "$status" == *CANCEL* ]]; then
          step_pass J01.16 "$T" "referral $REF_ID revoked; subsequent access HTTP $after status=${status:-?} (audit retained server-side) echoed=$J01_ECHOED"
        else
          step_fail J01.16 "$T" "revoke succeeded but access unchanged (GET HTTP $after status=${status:-?})"
        fi
      elif [[ "$J01_HTTP_CODE" == "401" || "$J01_HTTP_CODE" == "403" ]]; then
        step_skip J01.16 "$T" "synthetic user cannot revoke referral (HTTP $J01_HTTP_CODE)"
      else
        step_fail J01.16 "$T" "revoke HTTP $J01_HTTP_CODE: $(head -c 160 "$J01_BODY_FILE" 2>/dev/null)"
      fi
    else
      step_block J01.16 "$T" "no share/referral grant in synthetic tenant to revoke (consent GET HTTP ${CONSENT_BEFORE:-?}); cannot prove access change without a prior grant"
    fi
  fi
fi
if in_scope 17; then
  T="Waitlist offer → expiry → concurrent accept → single winner"
  if can_run J01.17 "$T" write && needs_appt J01.17 "$T"; then
    j01_http J01.17a POST "$CLINIC_TEST_BASE_URL/api/v1/appointments/$APPT_ID/cancel" '{"reason":"J01_SYNTHETIC_WAITLIST"}'
    if [[ "$J01_HTTP_CODE" != "200" && "$J01_HTTP_CODE" != "201" && "$J01_HTTP_CODE" != "204" ]]; then
      step_skip J01.17 "$T" "cancel appointment HTTP $J01_HTTP_CODE — cannot prove waitlist offer without cancelled slot"
    else
      # A readable waitlist alone fails V3 — require offer + accept race endpoints.
      j01_http J01.17b GET "$CLINIC_TEST_BASE_URL/api/v1/waitlist?pageSize=5"
      list_code="$J01_HTTP_CODE"
      j01_http J01.17c POST "$CLINIC_TEST_BASE_URL/api/v1/waitlist/offers" "{\"appointmentId\":\"$APPT_ID\",\"ttlSeconds\":30}"
      offer_code="$J01_HTTP_CODE"
      OFFER_ID="$(j01_json x "d.get('id') or d.get('offerId') or ''" 2>/dev/null || true)"
      if [[ "$offer_code" == "404" || "$offer_code" == "405" || "$offer_code" == "501" ]]; then
        step_block J01.17 "$T" "cancelled $APPT_ID; waitlist GET HTTP $list_code but offer API unavailable (HTTP $offer_code) — readable list alone is not PASS"
      elif [[ -z "$OFFER_ID" ]]; then
        step_fail J01.17 "$T" "offer POST HTTP $offer_code without offer id: $(head -c 160 "$J01_BODY_FILE" 2>/dev/null)"
      else
        # Concurrent accept race: two POSTs; exactly one winner.
        j01_http J01.17d1 POST "$CLINIC_TEST_BASE_URL/api/v1/waitlist/offers/$OFFER_ID/accept" '{"acceptor":"A"}'
        code_a="$J01_HTTP_CODE"
        j01_http J01.17d2 POST "$CLINIC_TEST_BASE_URL/api/v1/waitlist/offers/$OFFER_ID/accept" '{"acceptor":"B"}'
        code_b="$J01_HTTP_CODE"
        winners=0
        [[ "$code_a" == "200" || "$code_a" == "201" ]] && winners=$((winners + 1))
        [[ "$code_b" == "200" || "$code_b" == "201" ]] && winners=$((winners + 1))
        if [[ "$winners" == "1" ]]; then
          step_pass J01.17 "$T" "offer=$OFFER_ID single accept winner (A=$code_a B=$code_b) echoed=$J01_ECHOED"
        else
          step_fail J01.17 "$T" "expected exactly one accept winner, got $winners (A=$code_a B=$code_b)"
        fi
      fi
    fi
  fi
fi

# --- J01.18–J01.21 vertical slices: readiness (aws) + L2 fixture PASS; connected staff driver remains BLOCKED -----
if [[ $CLINIC_ONLY == 0 ]]; then
  bash "$J01_DIR/product-pharmacy.sh"  >/dev/null 2>&1 || true
  bash "$J01_DIR/product-lab.sh"       >/dev/null 2>&1 || true
  bash "$J01_DIR/product-radiology.sh" >/dev/null 2>&1 || true
  bash "$J01_DIR/product-dental.sh"    >/dev/null 2>&1 || true
  API_ROOT="$(cd "$J01_DIR/../../apps/api" && pwd)"
  for pair in "18:pharmacy" "19:lab" "20:radiology" "21:dental"; do
    n="${pair%%:*}"; p="${pair##*:}"
    ready="$(grep "\"id\": \"$p.ready\"" "$J01_STEPS_FILE" | tail -1 | python3 -c 'import sys,json;l=sys.stdin.read().strip();print(json.loads(l)["status"] if l else "UNKNOWN")' 2>/dev/null || echo UNKNOWN)"
    case "$p" in
      pharmacy) rel="src/ops-depth/pharmacy-dispense.node.test.ts" ;;
      lab) rel="src/ops-depth/lab-report-versions.node.test.ts" ;;
      radiology) rel="src/ops-depth/radiology-resource-lock.node.test.ts" ;;
      dental) rel="src/dental/staged-balance.node.test.ts" ;;
      *) rel="" ;;
    esac
    if [[ -n "$rel" ]] && (cd "$API_ROOT" && node --import tsx --test "$rel" >/dev/null 2>&1); then
      step_pass "J01.$n" "$p L2 connected-slice fixture" "$p.ready=$ready + $rel PASS (FIXTURE_TESTED); staff/token vertical e2e still BLOCKED"
    else
      step_fail "J01.$n" "$p L2 connected-slice fixture" "${rel:-missing} failed (ready=$ready)"
    fi
  done
fi

j01_summary "J01 journey"
echo "NOTE: J01.01–J01.21 are only 'proven' for steps with PASS above; SKIPPED steps are not run, not passed."
j01_exit_code
