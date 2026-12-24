#!/usr/bin/env bash
# AH-F1 experiment K: mixed service versions (spends a deploy slot). DRY-RUN by default; real run needs --execute --run-id ID --lock-file MARKER
# (kind=deploy-slot: `fi-window.sh open --kind deploy-slot --mailbox-approval <file>`). K takes NO manual lock: the release workflow takes the S3 lock itself.
# Never run K in the same window as B, G or A.
#
# Hypothesis: with ONE service on the previous tag (default platform-provider) and the other on the current one, both stay `ready`, signed port calls
#   work across versions (unknown fields ignored), an op unknown to the older side answers a stable 4xx/501 that does not open the breaker, and an
#   additive migration set never lets old code write rows new code cannot read.
# Blast radius: that one service's container is replaced (a real TEST deploy) and replaced back. Other services untouched; shared DB must only see additive migrations.
# Pre-checks (phase preflight, read-only): migrations between the two commits additive only (k-migration-check.mjs), previous tag exists in the registry, host disk >= 8 GiB,
#   no deploy lock held, FI_K_RELEASE_CMD provided.
# Inputs (env, never committed): FI_K_PROVIDER_REPO (git dir), FI_K_PREV_SHA, FI_K_CURRENT_SHA, FI_K_PREV_TAG, FI_K_CURRENT_TAG, FI_K_SERVICE (default platform-provider),
#   FI_ECR_REPO (registry repository name), FI_DEPLOY_BUCKET, FI_READY_URLS="name=url ..." (BOTH services' ready URLs), FI_SERVICE_HEALTH_URLS (optional, /health/service of both, recorded),
#   FI_K_RELEASE_CMD = the operator's wrapper over the EXISTING release path (the reusable kx-test release workflow is workflow_call only, so the dispatch input is UNVERIFIED);
#   it is evaluated with FI_K_TAGS="<service>=<tag>" in its environment. FI_K_DRILL_CMD (optional, the marketplace service-failure-drill probes; flags UNVERIFIED).
# Rollback (automatic if either service fails ready 3 times in a row, or the release step fails): re-release the original tag via FI_K_RELEASE_CMD;
#   fallback `--rollback-mode host` runs the host's kx-deploy.sh --rollback (install path UNVERIFIED).
# Evidence: both image tags, migration list, probe table, health/service of both, verdict file.   Evidence label: BUILT (never executed).
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
fi_parse_args "$@"; fi_guard deploy-slot
MODE=release; set -- ${FI_ARGS[@]+"${FI_ARGS[@]}"}
while [ $# -gt 0 ]; do case "$1" in --rollback-mode) MODE="$2"; shift 2 ;; *) fi_die "unknown argument $1" ;; esac; done
SVC="${FI_K_SERVICE:-platform-provider}"; PREV="${FI_K_PREV_TAG:-<prev-tag>}"; CUR="${FI_K_CURRENT_TAG:-<current-tag>}"
READY=(${FI_READY_URLS:-marketplace=<url> provider=<url>})

release() { # $1 = tag
  if [ "$FI_EXECUTE" != 1 ]; then fi_dry "FI_K_TAGS='$SVC=$1' eval \"\$FI_K_RELEASE_CMD\"   (the existing release path; takes the S3 lock itself)"; return 0; fi
  [ -n "${FI_K_RELEASE_CMD:-}" ] || fi_die "FI_K_RELEASE_CMD is required"
  FI_K_TAGS="$SVC=$1" bash -c "$FI_K_RELEASE_CMD" > "$FI_OUT/release-$1.log" 2>&1
}
rollback() {
  fi_log "re-release original tag $CUR (rollback / end of experiment)"
  if [ "$MODE" = host ]; then fi_remote host-rollback "bash /opt/kx/bin/kx-deploy.sh --rollback"; else release "$CUR"; fi
}
ready_round() { # $1 phase, $2 expect
  local nu; for nu in "${READY[@]}"; do fi_probe "$1" "ready:${nu%%=*}" "${nu#*=}" "$2"; done
}

fi_log "K start run=fi-$FI_RUN_ID: $SVC=$PREV (current $CUR)"
# --- preflight (read-only)
if [ "$FI_EXECUTE" = 1 ]; then
  [ -d "${FI_K_PROVIDER_REPO:-}/.git" ] || [ -f "${FI_K_PROVIDER_REPO:-}/.git" ] || fi_die "FI_K_PROVIDER_REPO must be a git checkout (read-only use)"
  mig="$(node "$FI_DIR/k-migration-check.mjs" "$FI_K_PROVIDER_REPO" "$FI_K_PREV_SHA" "$FI_K_CURRENT_SHA")" && mrc=0 || mrc=$?
  echo "$mig" > "$FI_OUT/migrations.json"
  [ "$mrc" -eq 0 ] && fi_row preflight "migrations-additive-only" "$mig" "additive only" OK || { fi_row preflight "migrations-additive-only" "$mig" "additive only" FAIL; fi_log "non-additive migrations: K must not run"; fi_verdict K || true; exit 4; }
  aws ecr describe-images --repository-name "${FI_ECR_REPO:?FI_ECR_REPO required}" --image-ids "imageTag=$PREV" >/dev/null 2>&1 \
    && fi_row preflight "previous-tag-in-registry" "$PREV" "exists" OK || { fi_row preflight "previous-tag-in-registry" "$PREV missing" "exists" FAIL; fi_verdict K || true; exit 4; }
  aws s3api head-object --bucket "${FI_DEPLOY_BUCKET:?}" --key locks/gha-deploy.lock >/dev/null 2>&1 && fi_die "deploy lock is held: reschedule"
else
  fi_dry "node k-migration-check.mjs \$FI_K_PROVIDER_REPO \$FI_K_PREV_SHA \$FI_K_CURRENT_SHA   (additive only, else stop)"
  fi_dry "aws ecr describe-images --repository-name \$FI_ECR_REPO --image-ids imageTag=$PREV   (read-only)"
  fi_dry "aws s3api head-object lock key (expect 404; the release workflow takes the lock itself)"
fi
fi_remote preflight-disk 'free_gib=$(df -BG --output=avail / | tail -1 | tr -dc 0-9); echo free_gib=$free_gib; [ "$free_gib" -ge 8 ] && echo DISK_OK || echo DISK_LOW'
[ "$FI_EXECUTE" != 1 ] || grep -q DISK_OK "$FI_OUT/host-preflight-disk.log" || fi_die "host disk below 8 GiB: one image pull is not safe"
fi_t0_services; fi_snapshot t0
ready_round baseline '^200$'
[ "$FI_EXECUTE" != 1 ] || ! grep -q $'\tFAIL$' <(awk -F'\t' '$2=="baseline"' "$FI_OUT/probes.tsv") || { fi_log "baseline not ready: not deploying"; fi_verdict K || true; exit 4; }

# --- inject: deploy the previous tag of ONE service
fi_log "INJECT: release $SVC=$PREV"
release "$PREV" || { fi_log "release step failed"; fi_row inject "release-previous-tag" "failed" "ok" FAIL; rollback; fi_finish K || true; exit 5; }
for r in 1 2 3; do
  ready_round "mixed-$r" '^200$'
  [ "$FI_EXECUTE" != 1 ] || sleep "${FI_K_PAUSE_SECS:-30}"
done
fails=0; if [ "$FI_EXECUTE" = 1 ]; then for nu in "${READY[@]}"; do c="$(awk -F'\t' -v n="ready:${nu%%=*}" '$2 ~ /^mixed-/ && $3==n && $7=="FAIL"' "$FI_OUT/probes.tsv" | wc -l)"; [ "$c" -lt 3 ] || fails=1; done; fi
if [ "$fails" = 1 ]; then fi_log "ABORT: a service failed ready 3 times: rolling back"; rollback; fi_finish K || true; exit 5; fi
for nu in ${FI_SERVICE_HEALTH_URLS:-}; do fi_probe mixed "health-service:${nu%%=*}" "${nu#*=}" RECORD; done
if [ -n "${FI_K_DRILL_CMD:-}" ]; then
  if [ "$FI_EXECUTE" = 1 ]; then bash -c "$FI_K_DRILL_CMD" > "$FI_OUT/drill.log" 2>&1 && fi_row mixed "port-contract-drill" "exit 0" "exit 0" OK || fi_row mixed "port-contract-drill" "exit != 0 (read drill.log)" "exit 0" FAIL; else fi_dry "FI_K_DRILL_CMD (signed booking.statusByReference probes)"; fi
else fi_row mixed "port-contract-drill" "FI_K_DRILL_CMD not set (UNVERIFIED)" "exit 0" RECORD; fi
fi_remote logs-counts "$FI_CTR_FN
echo breaker_open_lines=\$(docker logs --since 20m \$(ctr platform-api) 2>&1 | grep -ci 'breaker.*open')   # counts only; a 4xx for an unknown op must not open it"

# --- end: re-release the original tag
fi_log "END: re-release $SVC=$CUR"
rollback
ready_round after '^200$'
fi_wait_healthy "$SVC" || true
fi_finish K
