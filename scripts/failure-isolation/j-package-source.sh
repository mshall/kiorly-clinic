#!/usr/bin/env bash
# AH-F1 experiment J: package or source repo unavailable. TWO independent halves, selected with --phase runtime|build.
# DRY-RUN by default; a real run needs --execute --run-id ID --lock-file MARKER (kind=none: `fi-window.sh open --kind none`; J takes no lock and injects no fault).
#
# Hypothesis (runtime): no running TEST container depends on GitHub or npm; the host pulls images from the registry only.
# Hypothesis (build): with the pinned library sources unreachable and no cache, the provider image build FAILS FAST and NAMES the missing pinned library,
#   never falls back to a floating version, and produces no image; with a primed cache it succeeds.
# Blast radius: runtime = read-only host commands (ss, ps, grep), no change. build = local Docker on THIS machine only, a dedicated buildx builder `kx-fi-j`
#   and tags `kx-fi-j:*`, all removed at the end; no registry push, no workflow, no GitHub/npm account or token, nothing on TEST.
# Pre-checks (build): clean git tree at the pinned commit in a scratch copy (FI_J_PROVIDER_DIR, FI_J_SCRATCH_ACK=yes), >= 8 GiB free locally, docker running.
# Inputs (env): FI_REMOTE_EXEC, FI_ENV_LABEL=TEST, FI_ACK_TEST_ONLY=yes; runtime: FI_KX_DEPLOY_PATH (default /opt/kx/bin/kx-deploy.sh, UNVERIFIED), FI_J_SAMPLES (30),
#   FI_J_INTERVAL_SECS (60), FI_J_BLOCKED_HOSTS (default: github.com api.github.com codeload.github.com raw.githubusercontent.com objects.githubusercontent.com registry.npmjs.org);
#   build: FI_J_PROVIDER_DIR, FI_J_PIN_SHA (optional, must equal HEAD), FI_J_BLOCKED_BUILD_MAX_SECS (300).
# Rollback: none on TEST. Build half cleanup is automatic (trap) and idempotent.   Evidence label: BUILT (never executed).
# Pass: runtime peers to blocked hosts = 0 and no package-manager process; build: blocked build exit != 0, names a pinned lib, within the time cap, no image.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
fi_parse_args "$@"; fi_guard none
PHASE=""; set -- ${FI_ARGS[@]+"${FI_ARGS[@]}"}
while [ $# -gt 0 ]; do case "$1" in --phase) PHASE="$2"; shift 2 ;; *) fi_die "unknown argument $1" ;; esac; done
case "$PHASE" in runtime|build) ;; *) sed -n '2,3p' "$0"; fi_die "--phase runtime|build is required" ;; esac

runtime_half() {
  fi_need_remote
  local path="${FI_KX_DEPLOY_PATH:-/opt/kx/bin/kx-deploy.sh}" hosts="${FI_J_BLOCKED_HOSTS:-github.com api.github.com codeload.github.com raw.githubusercontent.com objects.githubusercontent.com registry.npmjs.org}"
  fi_remote deploy-script-pulls "grep -n 'pull\\|KX_REGISTRY\\|git \\|npm ' $path | cut -c1-160"
  fi_log "resolve blocked hosts off-host (runner side)"
  local ips=""
  if [ "$FI_EXECUTE" = 1 ]; then for h in $hosts; do ips="$ips $( (dig +short "$h" A 2>/dev/null || getent hosts "$h" | awk '{print $1}') | grep -E '^[0-9.]+$' | tr '\n' ' ')"; done; echo "$ips" | tr ' ' '\n' | grep . | sort -u > "$FI_OUT/blocked-ips.txt"; else fi_dry "resolve: $hosts (IPs stay in the off-repo evidence dir)"; fi
  local n="${FI_J_SAMPLES:-30}" i hits=0 pm=0
  for i in $(seq 1 "$n"); do
    fi_remote "ss-sample" "ss -tn state established -H | awk '{print \$4}' | sed 's/:[0-9]*\$//' | sort -u
echo ---PM; docker ps --no-trunc --format '{{.Command}}' | grep -Ec '(^|[ \"/])(npm|npx|yarn|pnpm|git) ' || true"
    if [ "$FI_EXECUTE" = 1 ]; then
      sed -n '1,/^---PM/p' "$FI_OUT/host-ss-sample.log" | grep -v '^---PM' | grep -Fxf "$FI_OUT/blocked-ips.txt" >> "$FI_OUT/peer-matches.txt" || true
      pm=$(( pm + $(sed -n '/^---PM/,$p' "$FI_OUT/host-ss-sample.log" | tail -1 | tr -dc 0-9) ))
      : > "$FI_OUT/host-ss-sample.log"
      [ "$i" -ge "$n" ] || sleep "${FI_J_INTERVAL_SECS:-60}"
    else break; fi
  done
  if [ "$FI_EXECUTE" = 1 ]; then
    hits=$(grep -c . "$FI_OUT/peer-matches.txt" 2>/dev/null || echo 0)
    fi_row runtime "peers-to-github-npm" "matches=$hits samples=$n" "0" "$([ "$hits" -eq 0 ] && echo OK || echo FAIL)"
    fi_row runtime "package-manager-processes" "count=$pm" "0" "$([ "$pm" -eq 0 ] && echo OK || echo FAIL)"
    fi_row runtime "ip-match-limits" "CDN IPs rotate: a 0 is evidence, not proof" "RECORD" RECORD
    grep -q 'KX_REGISTRY' "$FI_OUT/host-deploy-script-pulls.log" && fi_row runtime "deploy-script-registry-pull" "KX_REGISTRY referenced" "registry only" OK || fi_row runtime "deploy-script-registry-pull" "KX_REGISTRY not found at $path" "registry only" FAIL
  else fi_dry "rows: peers-to-github-npm=0, package-manager-processes=0, deploy-script-registry-pull"; fi
}

build_half() {
  local dir="${FI_J_PROVIDER_DIR:-<provider-scratch-copy>}" B=kx-fi-j max="${FI_J_BLOCKED_BUILD_MAX_SECS:-300}"
  cleanup() { docker buildx rm "$B" >/dev/null 2>&1 || true; docker rmi kx-fi-j:control-1 kx-fi-j:control-2 kx-fi-j:blocked >/dev/null 2>&1 || true; }
  if [ "$FI_EXECUTE" != 1 ]; then
    fi_dry "check: $dir is a clean git tree at FI_J_PIN_SHA, FI_J_SCRATCH_ACK=yes, >= 8 GiB free, docker running, Dockerfile + libs.lock.json present"
    fi_dry "docker buildx create --name $B --driver docker-container"
    fi_dry "control: docker buildx build --builder $B --load -t kx-fi-j:control-1 --iidfile <id1> $dir   (network on, primes cache); repeat as control-2; compare image ids"
    fi_dry "blocked: timeout $max docker buildx build --builder $B --no-cache --network none -t kx-fi-j:blocked $dir   (must exit != 0)"
    fi_dry "assert: log names a pinned library from libs.lock.json; no image kx-fi-j:blocked; elapsed < $max s"
    fi_dry "cleanup: docker buildx rm $B; docker rmi kx-fi-j:*  (global build cache is never pruned)"
    return 0
  fi
  [ "${FI_J_SCRATCH_ACK:-}" = yes ] || fi_die "set FI_J_SCRATCH_ACK=yes: FI_J_PROVIDER_DIR must be a scratch copy, never the shared checkout"
  [ -f "$dir/Dockerfile" ] && [ -f "$dir/libs.lock.json" ] || fi_die "Dockerfile or libs.lock.json missing in $dir"
  [ -z "$(git -C "$dir" status --porcelain)" ] || fi_die "provider tree is not clean"
  [ -z "${FI_J_PIN_SHA:-}" ] || [ "$(git -C "$dir" rev-parse HEAD)" = "$FI_J_PIN_SHA" ] || fi_die "HEAD is not the pinned commit"
  [ "$(df -k "$dir" | awk 'NR==2{print int($4/1048576)}')" -ge 8 ] || fi_die "less than 8 GiB free locally"
  docker info >/dev/null 2>&1 || fi_die "docker is not running"
  trap cleanup EXIT
  docker buildx create --name "$B" --driver docker-container >/dev/null
  fi_log "control build 1 (network on)"
  docker buildx build --builder "$B" --load -t kx-fi-j:control-1 --iidfile "$FI_OUT/id1" "$dir" > "$FI_OUT/build-control-1.log" 2>&1 \
    && fi_row build "control-build-1" "exit=0" "exit 0" OK || { fi_row build "control-build-1" "failed" "exit 0" FAIL; return 4; }
  docker buildx build --builder "$B" --load -t kx-fi-j:control-2 --iidfile "$FI_OUT/id2" "$dir" > "$FI_OUT/build-control-2.log" 2>&1 || true
  if [ "$(cat "$FI_OUT/id1")" = "$(cat "$FI_OUT/id2" 2>/dev/null)" ]; then fi_row build "control-image-id-equal" "equal" "RECORD" RECORD; else fi_row build "control-image-id-equal" "differ (non-reproducible build, a finding)" "RECORD" RECORD; fi
  fi_log "blocked build (no cache, no network for RUN steps), cap ${max}s"
  local t0 t1 rc=0; t0=$(date +%s)
  if command -v timeout >/dev/null 2>&1; then timeout "$max" docker buildx build --builder "$B" --no-cache --network none -t kx-fi-j:blocked "$dir" > "$FI_OUT/build-blocked.log" 2>&1 || rc=$?
  else docker buildx build --builder "$B" --no-cache --network none -t kx-fi-j:blocked "$dir" > "$FI_OUT/build-blocked.log" 2>&1 || rc=$?; fi
  t1=$(date +%s)
  [ "$rc" -ne 0 ] && fi_row build "blocked-build-fails" "exit=$rc" "exit != 0" OK || fi_row build "blocked-build-fails" "exit=0 (built without the sources!)" "exit != 0" FAIL
  [ $((t1 - t0)) -lt "$max" ] && fi_row build "blocked-build-fails-fast" "$((t1 - t0))s" "< ${max}s" OK || fi_row build "blocked-build-fails-fast" "$((t1 - t0))s" "< ${max}s" FAIL
  local names; names="$(node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const s=new Set();(function w(o){if(o&&typeof o==="object"){for(const[k,v]of Object.entries(o)){if(k==="name"&&typeof v==="string")s.add(v);if(!Array.isArray(o)&&typeof v==="object")s.add(k);w(v)}}})(j);console.log([...s].filter(x=>x.length>2).join("\n"))' "$dir/libs.lock.json")"
  if [ -n "$names" ] && grep -Fqf <(printf '%s\n' "$names") "$FI_OUT/build-blocked.log"; then fi_row build "failure-names-pinned-library" "named" "log names a lib from libs.lock.json" OK; else fi_row build "failure-names-pinned-library" "not named" "log names a lib from libs.lock.json" FAIL; fi
  docker image inspect kx-fi-j:blocked >/dev/null 2>&1 && fi_row build "no-half-built-image" "image exists" "no image" FAIL || fi_row build "no-half-built-image" "no image" "no image" OK
  grep -Eqi 'latest|npm install [a-z@]' "$FI_OUT/build-blocked.log" && fi_row build "floating-fallback-signs" "text found: read build-blocked.log" "RECORD" RECORD || true
}

fi_log "J phase=$PHASE run=fi-$FI_RUN_ID"
case "$PHASE" in runtime) runtime_half ;; build) build_half ;; esac
FI_RECOVERY_RC=0; export FI_RECOVERY_RC
fi_verdict "J-$PHASE" || true
[ "$FI_EXECUTE" != 1 ] || date -u +%FT%TZ > "$FI_OUT/recovery-ok"
