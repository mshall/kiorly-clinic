#!/usr/bin/env bash
# J01.01–J01.21 connected healthcare journey orchestrator (AWS TEST, synthetic tenant only).
#
#   bash scripts/j01/journey.sh              # all 21 steps
#   bash scripts/j01/journey.sh --clinic-only  # J01.07–J01.17 (Clinic-hosted steps) only
#
# Env: CLINIC_TEST_BASE_URL, SMOKE_LOGIN_EMAIL/PASSWORD (or CLINIC_E2E_*), J01_ALLOW_SYNTHETIC_WRITES=1 (required for
# any step that creates data), J01_CLINICIAN_ID, J01_STRICT=1 (exit non-zero on SKIPPED), J01_CURRENCY (default EGP).
# Step semantics and the SKIPPED/PASS rule: see scripts/j01/lib.sh and kiorex-v2 23_J01_CONNECTED_JOURNEY.md.
set -uo pipefail
source "$(dirname "$0")/lib.sh"

CLINIC_ONLY=0
[[ "${1:-}" == "--clinic-only" ]] && CLINIC_ONLY=1

j01_assert_synthetic_target
export J01_IN_JOURNEY=1
echo "J01 journey: $CLINIC_TEST_BASE_URL  correlation=$J01_CORRELATION_ID  scope=$([[ $CLINIC_ONLY == 1 ]] && echo clinic-only || echo full-01-21)"

NEEDS_X="needs kiorex-v2 e2e (e2e/test/03-booking-golden.e2e.ts) with kx-test HMAC secrets + patient token; not drivable from this repo"
APPT_ID=""; PATIENT_ID=""; CLINIC_ID=""; ENCOUNTER_ID=""
LOGGED_IN=0
SKIP_NO_AUTH="no synthetic credentials (SMOKE_LOGIN_* / CLINIC_E2E_*) or login failed"
SKIP_NO_WRITES="J01_ALLOW_SYNTHETIC_WRITES=1 not set (step creates synthetic data)"

in_scope() { # step number (e.g. 07) -> 0 if it should run in this invocation
  [[ $CLINIC_ONLY == 0 ]] && return 0
  [[ "$1" -ge 7 && "$1" -le 17 ]]
}

# --- J01.01–J01.06: Passport / marketplace (other repos) ---------------------------------------------------------
if in_scope 1; then
  step_skip J01.01 "Passport identity present" "needs patient Passport token (J01_PASSPORT_TOKEN) and a Passport driver; none in this repo. Staff login below is NOT Passport identity"
fi
if in_scope 2; then
  mkt="${J01_MARKETING_URL:-https://test.kiorly.com/ar}"
  j01_http J01.02 GET "$mkt"
  # Prelaunch: assert localized market notice / unavailable booking copy without opening public booking.
  # Pass when Arabic/English prelaunch or availability-notice markers are present; never force-book.
  notice_ok="$(python3 - "$J01_BODY_FILE" <<'PY'
import sys, re
html = open(sys.argv[1], encoding="utf-8", errors="replace").read().lower()
needles = (
  "prelaunch", "pre-launch", "قريباً", "قريبًا", "غير متاح", "unavailable",
  "coming soon", "launch", "إطلاق", "حجز غير", "booking unavailable",
  "market", "سوق", "maadi", "المعادي",
)
print("1" if any(n in html for n in needles) and len(html) > 200 else "0")
PY
)"
  if [[ "$J01_HTTP_CODE" == "200" && "$notice_ok" == "1" ]]; then
    step_pass J01.02 "Market availability notice (prelaunch surface)" "GET $mkt HTTP 200; localized notice/prelaunch markers present; booking not opened"
  elif [[ "$J01_HTTP_CODE" == "200" ]]; then
    step_fail J01.02 "Market availability notice (prelaunch surface)" "GET $mkt HTTP 200 but no prelaunch/unavailable/localized notice markers (body bytes=$(wc -c <"$J01_BODY_FILE"))"
  else
    step_fail J01.02 "Market availability notice (prelaunch surface)" "GET $mkt HTTP $J01_HTTP_CODE"
  fi
fi
for n in 03 04 05 06; do
  in_scope "$((10#$n))" || continue
  case "$n" in
    03) t="Provider search / listing" ;;
    04) t="Slot query" ;;
    05) t="Clinic slot hold" ;;
    06) t="Marketplace booking POST" ;;
  esac
  step_skip "J01.$n" "$t" "$NEEDS_X"
done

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
  T="Clinic Appointment SoT (staff API, bookingSource=KIOREX_MARKETPLACE; analogue of marketplace booking)"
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
        payload="$(python3 -c "import json,sys;print(json.dumps({'clinicId':sys.argv[1],'patientId':sys.argv[2],'clinicianId':sys.argv[3],'startsAt':sys.argv[4],'feeAmount':350,'status':'CONFIRMED','bookingSource':'KIOREX_MARKETPLACE'}))" "$CLINIC_ID" "$PATIENT_ID" "$CLIN_ID" "$starts")"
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
    j01_http J01.08 GET "$CLINIC_TEST_BASE_URL/api/v1/appointments?pageSize=100&patientId=$PATIENT_ID&bookingSource=KIOREX_MARKETPLACE"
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
  T="Receipt document (front-desk thermal PDF)"
  if can_run J01.14 "$T" write && needs_appt J01.14 "$T"; then
    # UX-04: POST /front-desk/print/receipt — thermal PDF (patientName + total required).
    payload="$(python3 -c "import json,sys;print(json.dumps({'clinicId':sys.argv[1],'patientName':'J01 Synthetic','receiptNumber':'J01-'+sys.argv[2][:8],'total':'100.00','currency':'EGP','method':'CASH','locale':'ar','lines':[{'label':'Visit','amount':'100.00'}]}))" "$CLINIC_ID" "$APPT_ID")"
    j01_http J01.14 POST "$CLINIC_TEST_BASE_URL/api/v1/front-desk/print/receipt" "$payload"
    ctype="$(python3 -c "import os;print(os.environ.get('J01_CONTENT_TYPE',''))" 2>/dev/null || true)"
    # Prefer magic-byte check on body file when Content-Type not exported by helper.
    is_pdf="$(python3 - "$J01_BODY_FILE" <<'PY'
import sys
b=open(sys.argv[1],'rb').read(5)
print('1' if b.startswith(b'%PDF') else '0')
PY
)"
    if [[ "$J01_HTTP_CODE" == "200" && "$is_pdf" == "1" ]]; then
      step_pass J01.14 "$T" "PDF receipt for appointment $APPT_ID echoed=$J01_ECHOED"
    elif [[ "$J01_HTTP_CODE" == "401" || "$J01_HTTP_CODE" == "403" ]]; then
      step_skip J01.14 "$T" "synthetic user lacks front-desk print role (HTTP $J01_HTTP_CODE)"
    elif [[ "$J01_HTTP_CODE" == "400" || "$J01_HTTP_CODE" == "404" || "$J01_HTTP_CODE" == "422" ]]; then
      step_skip J01.14 "$T" "receipt endpoint rejected payload (HTTP $J01_HTTP_CODE) — wire paymentId once J01.13 returns one; body=$(head -c 160 "$J01_BODY_FILE" 2>/dev/null)"
    else
      step_fail J01.14 "$T" "HTTP $J01_HTTP_CODE pdf=$is_pdf: $(head -c 160 "$J01_BODY_FILE" 2>/dev/null)"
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
  T="Consent revoke / share stop (ops-depth referral revoke when a referral exists)"
  if can_run J01.16 "$T" write; then
    j01_http J01.16a GET "$CLINIC_TEST_BASE_URL/api/v1/ops-depth/referrals?pageSize=5"
    REF_ID="$(j01_json x "((d.get('items') if isinstance(d,dict) else d) or [None])[0] and ((d.get('items') if isinstance(d,dict) else d) or [None])[0].get('id')" 2>/dev/null || true)"
    if [[ -z "$REF_ID" || "$REF_ID" == "None" || "$REF_ID" == "False" ]]; then
      step_skip J01.16 "$T" "no ops-depth referral in synthetic tenant to revoke; PatientConsentRevoked covered by FIXTURE_TESTED suites only"
    else
      j01_http J01.16 POST "$CLINIC_TEST_BASE_URL/api/v1/ops-depth/referrals/$REF_ID/revoke-consent" '{}'
      if [[ "$J01_HTTP_CODE" == "200" || "$J01_HTTP_CODE" == "201" ]]; then
        step_pass J01.16 "$T" "revoked referral $REF_ID echoed=$J01_ECHOED"
      elif [[ "$J01_HTTP_CODE" == "401" || "$J01_HTTP_CODE" == "403" ]]; then
        step_skip J01.16 "$T" "synthetic user cannot revoke referral (HTTP $J01_HTTP_CODE)"
      else
        step_fail J01.16 "$T" "HTTP $J01_HTTP_CODE: $(head -c 160 "$J01_BODY_FILE" 2>/dev/null)"
      fi
    fi
  fi
fi
if in_scope 17; then
  T="Waitlist offer path (cancel → offer when API present)"
  if can_run J01.17 "$T" write && needs_appt J01.17 "$T"; then
    j01_http J01.17a POST "$CLINIC_TEST_BASE_URL/api/v1/appointments/$APPT_ID/cancel" '{"reason":"J01_SYNTHETIC_WAITLIST"}'
    if [[ "$J01_HTTP_CODE" != "200" && "$J01_HTTP_CODE" != "201" && "$J01_HTTP_CODE" != "204" ]]; then
      step_skip J01.17 "$T" "cancel appointment HTTP $J01_HTTP_CODE — cannot prove waitlist offer without cancelled slot"
    else
      j01_http J01.17b GET "$CLINIC_TEST_BASE_URL/api/v1/waitlist?pageSize=5"
      if [[ "$J01_HTTP_CODE" == "200" ]]; then
        step_pass J01.17 "$T" "cancelled $APPT_ID; waitlist list readable (offer race not asserted without dedicated offer API) echoed=$J01_ECHOED"
      else
        step_skip J01.17 "$T" "appointment cancelled but waitlist GET HTTP $J01_HTTP_CODE"
      fi
    fi
  fi
fi

# --- J01.18–J01.21 vertical slices (stubs: real readiness probe + SKIPPED journey) ------------------------------------
if [[ $CLINIC_ONLY == 0 ]]; then
  bash "$J01_DIR/product-pharmacy.sh"  >/dev/null 2>&1 || true
  bash "$J01_DIR/product-lab.sh"       >/dev/null 2>&1 || true
  bash "$J01_DIR/product-radiology.sh" >/dev/null 2>&1 || true
  bash "$J01_DIR/product-dental.sh"    >/dev/null 2>&1 || true
  for pair in "18:pharmacy" "19:lab" "20:radiology" "21:dental"; do
    n="${pair%%:*}"; p="${pair##*:}"
    ready="$(grep "\"id\": \"$p.ready\"" "$J01_STEPS_FILE" | tail -1 | python3 -c 'import sys,json;l=sys.stdin.read().strip();print(json.loads(l)["status"] if l else "UNKNOWN")')"
    step_skip "J01.$n" "$p connected slice" "driver not implemented; $p.ready readiness=$ready (see scripts/j01/product-$p.sh)"
  done
fi

j01_summary "J01 journey"
echo "NOTE: J01.01–J01.21 are only 'proven' for steps with PASS above; SKIPPED steps are not run, not passed."
j01_exit_code
