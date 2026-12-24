#!/usr/bin/env bash
# AH-F1 fault-window protocol (runbook section 1): open / heartbeat / close / status. DRY-RUN by default.
# THIS SCRIPT TAKES THE TEST DEPLOY LOCK when run with --execute. Do that only after the mailbox REQUEST (>= 4 h ahead), a claims row
# "TEST host fault window", and founder/coordinator go-ahead. Never run it from CI or against anything but the TEST host.
#
# open  --run-id ID --lock-file F [--kind s3-lock|deploy-slot|none] [--minutes N] [--mailbox-approval FILE]
#   s3-lock    (G, H, L, B): preflight, create-only S3 lock, host flock, install fi-revert.sh, arm dead-man (minutes+10), write marker.
#   deploy-slot (K): preflight + mailbox approval file must exist + lock must be ABSENT; takes no lock (the release workflow does); marker only.
#   none       (I, J): marker only (no lock, no fault).
# heartbeat --run-id ID --lock-file F   : overwrite the same lock body (refreshes LastModified) and touch the marker. Run every 15 min if the window > 15 min.
# close     --run-id ID --lock-file F [--abort]
#   normal: needs $FI_EVIDENCE_DIR/ID/recovery-ok (written by the experiment after recovery verification); cancels dead-man, ends flock, deletes lock if ours.
#   --abort: runs the full host revert at once (containers, flock, lock if ours).
# Env (values supplied by the operator, never committed): FI_DEPLOY_BUCKET, FI_INSTANCE_ID, FI_REMOTE_EXEC, FI_ENV_LABEL=TEST, FI_ACK_TEST_ONLY=yes.
# Evidence label: BUILT (never executed).
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
CMD="${1:-}"; shift || true
KIND=s3-lock; MIN=20; APPROVAL=""; ABORT=0
fi_parse_args "$@"
set -- "${FI_ARGS[@]+"${FI_ARGS[@]}"}"
while [ $# -gt 0 ]; do case "$1" in
  --kind) KIND="$2"; shift 2 ;; --minutes) MIN="$2"; shift 2 ;; --mailbox-approval) APPROVAL="$2"; shift 2 ;; --abort) ABORT=1; shift ;;
  *) fi_die "unknown argument $1" ;; esac; done
case "$CMD" in open|heartbeat|close|status) ;; *) sed -n '2,19p' "$0"; exit 2 ;; esac
case "$KIND" in s3-lock|deploy-slot|none) ;; *) fi_die "bad --kind" ;; esac
KEY="locks/gha-deploy.lock"; BODY="run=fi-$FI_RUN_ID repo=failure-isolation at=$(date -u +%FT%TZ)"
if [ "$FI_EXECUTE" = 1 ]; then
  [ -z "${CI:-}${GITHUB_ACTIONS:-}" ] || fi_die "never run from CI"
  [ "$FI_RUN_ID" != dry ] || fi_die "--run-id required"
  [ -n "$FI_LOCK_FILE" ] || fi_die "--lock-file required"
  [ "${FI_ENV_LABEL:-}" = TEST ] && [ "${FI_ACK_TEST_ONLY:-}" = yes ] || fi_die "set FI_ENV_LABEL=TEST and FI_ACK_TEST_ONLY=yes"
  if [ "$KIND" != none ]; then [ -n "${FI_DEPLOY_BUCKET:-}" ] || fi_die "FI_DEPLOY_BUCKET required"; fi
  FI_OUT="${FI_EVIDENCE_DIR:-$HOME/kiorly-fi-evidence}/$FI_RUN_ID"; mkdir -p "$FI_OUT"; export FI_OUT
else
  echo "[dry-run] DRY-RUN (default): fi-window.sh $CMD kind=$KIND run=fi-$FI_RUN_ID. Nothing below is executed."
fi

lock_present() { aws s3api head-object --bucket "$FI_DEPLOY_BUCKET" --key "$KEY" >/dev/null 2>&1; }
lock_is_ours() { aws s3 cp "s3://$FI_DEPLOY_BUCKET/$KEY" - 2>/dev/null | grep -q "run=fi-$FI_RUN_ID"; }

preflight() {
  fi_log "preflight 1/3: no in-progress deploy/verification run in any repo (read-only)"
  local repos="mshall/kiorly-marketplace mshall/kiorly-provider-services mshall/kiorly-workspace mshall/kiorly-clinic" r hits
  for r in $repos; do
    if [ "$FI_EXECUTE" != 1 ]; then fi_dry "gh run list --repo $r --status in_progress (match kx-test|deploy|cutover|smoke|e2e) must be empty"; continue; fi
    hits="$(gh run list --repo "$r" --status in_progress --json workflowName --jq '.[].workflowName' | grep -Ei 'kx-test|deploy|cutover|smoke|e2e' || true)"
    [ -z "$hits" ] || fi_die "in-progress run in $r ($hits): reschedule, never run during a deploy"
  done
  fi_log "preflight 2/3: S3 deploy lock must be absent (head-object answers 404)"
  if [ "$FI_EXECUTE" = 1 ]; then lock_present && fi_die "deploy lock is held by someone: stop, reschedule"; else fi_dry "aws s3api head-object --bucket \$FI_DEPLOY_BUCKET --key $KEY (expect 404)"; fi
  fi_log "preflight 3/3: host disk >= 10 GiB free and available memory >= 400 MB (no prune flag, ever)"
  fi_remote preflight-host 'free_gib=$(df -BG --output=avail / | tail -1 | tr -dc 0-9); avail=$(free -m | awk "/^Mem:/{print \$7}")
echo "free_gib=$free_gib avail_mb=$avail"; [ "$free_gib" -ge 10 ] && [ "$avail" -ge 400 ] && echo PREFLIGHT_OK || echo PREFLIGHT_FAIL
docker ps --format "{{.Label \"com.docker.compose.service\"}} {{.Status}}" | sort'
  if [ "$FI_EXECUTE" = 1 ]; then grep -q PREFLIGHT_OK "$FI_OUT/host-preflight-host.log" || fi_die "host preflight failed (disk or memory)"; fi
}

write_marker() { if [ "$FI_EXECUTE" = 1 ]; then echo "kind=$KIND run=fi-$FI_RUN_ID at=$(date -u +%FT%TZ) minutes=$MIN" > "$FI_LOCK_FILE"; fi; fi_log "marker $FI_LOCK_FILE kind=$KIND"; }

case "$CMD" in
open)
  case "$KIND" in
  none) write_marker ;;
  deploy-slot)
    [ -n "$APPROVAL" ] || { [ "$FI_EXECUTE" != 1 ] || fi_die "--mailbox-approval <file> required for a deploy slot"; }
    [ "$FI_EXECUTE" != 1 ] || [ -f "$APPROVAL" ] || fi_die "approval file not found"
    preflight; write_marker ;;
  s3-lock)
    preflight
    REVERT_B64="$(base64 < "$FI_DIR/fi-revert.sh" | tr -d '\n')"
    fi_log "acquire: create-only put of the deploy lock (fails if held), then host flock, revert script, dead-man"
    if [ "$FI_EXECUTE" = 1 ]; then
      printf '%s\n' "$BODY" > "$FI_OUT/lock-body.txt"
      aws s3api put-object --bucket "$FI_DEPLOY_BUCKET" --key "$KEY" --body "$FI_OUT/lock-body.txt" --if-none-match '*' >/dev/null || fi_die "could not create the lock (held): stop"
    else fi_dry "aws s3api put-object --bucket \$FI_DEPLOY_BUCKET --key $KEY --if-none-match '*' --body <'$BODY'>"; fi
    fi_remote install-and-arm "set -e
install -d -m 0750 /usr/local/lib/kx /run/kx-fi
echo $REVERT_B64 | base64 -d > /usr/local/lib/kx/fi-revert.sh; chmod 0750 /usr/local/lib/kx/fi-revert.sh
printf 'FI_BUCKET=%s\n' '${FI_DEPLOY_BUCKET:-<bucket>}' > /run/kx-fi/$FI_RUN_ID.env
systemd-run --unit kx-fi-flock-$FI_RUN_ID flock /var/lock/kx-deploy.lock sleep $(( (MIN + 10) * 60 ))
systemd-run --unit kx-fi-revert-$FI_RUN_ID --on-active=$(( MIN + 10 ))m /usr/local/lib/kx/fi-revert.sh $FI_RUN_ID
systemctl is-active kx-fi-flock-$FI_RUN_ID.service kx-fi-revert-$FI_RUN_ID.timer"
    write_marker
    fi_log "NEXT: announce to TEST e2e owners (OTP-from-log suite); run heartbeat every 15 min if the window exceeds 15 min" ;;
  esac ;;
heartbeat)
  if [ "$FI_EXECUTE" = 1 ]; then
    [ -f "$FI_LOCK_FILE" ] || fi_die "marker missing"; lock_is_ours || fi_die "lock is not ours any more: ABORT the experiment"
    printf 'run=fi-%s repo=failure-isolation at=%s\n' "$FI_RUN_ID" "$(date -u +%FT%TZ)" > "$FI_OUT/lock-body.txt"
    aws s3 cp "$FI_OUT/lock-body.txt" "s3://$FI_DEPLOY_BUCKET/$KEY" >/dev/null   # plain overwrite refreshes LastModified; never rm and re-create
    touch "$FI_LOCK_FILE"; fi_log "heartbeat ok"
  else fi_dry "verify lock is ours, overwrite the same key with a fresh body, touch the marker"; fi ;;
close)
  if [ "$KIND" = s3-lock ]; then
    if [ "$ABORT" = 1 ]; then
      fi_remote abort-full-revert "/usr/local/lib/kx/fi-revert.sh $FI_RUN_ID"
    else
      if [ "$FI_EXECUTE" = 1 ]; then [ -f "$FI_OUT/recovery-ok" ] || fi_die "no recovery-ok in evidence: do not cancel the dead-man before recovery verification passes (use --abort to revert now)"; else fi_dry "require $FI_RUN_ID/recovery-ok"; fi
      fi_remote cancel-deadman "systemctl stop kx-fi-revert-$FI_RUN_ID.timer 2>/dev/null || true
/usr/local/lib/kx/fi-revert.sh $FI_RUN_ID
echo leftover_units=\$(systemctl list-units --all --no-legend 'kx-fi-*' | wc -l)"
    fi
    if [ "$FI_EXECUTE" = 1 ]; then
      if lock_present && lock_is_ours; then aws s3 rm "s3://$FI_DEPLOY_BUCKET/$KEY" >/dev/null && fi_log "lock released (was ours)"; else fi_log "lock absent or not ours: left untouched"; fi
    else fi_dry "delete $KEY only if its body names run=fi-$FI_RUN_ID"; fi
  fi
  if [ "$FI_EXECUTE" = 1 ]; then rm -f "$FI_LOCK_FILE"; else fi_dry "remove marker $FI_LOCK_FILE"; fi
  fi_log "closed. NEXT: send the mailbox FYI with results (scripts/mailbox-notify.sh <file>)" ;;
status)
  if [ "$FI_EXECUTE" = 1 ]; then lock_present && { lock_is_ours && echo "lock: OURS" || echo "lock: HELD BY SOMEONE ELSE"; } || echo "lock: absent"; else fi_dry "report lock state"; fi ;;
esac
