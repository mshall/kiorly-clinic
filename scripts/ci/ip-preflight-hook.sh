#!/usr/bin/env bash
# Q-431 P3 (V22.5-D2): Layer 1 local IP-exposure preflight entrypoint for a direct push to main (author-side only; NOT a trust boundary).
# Unaffected changes (complete base-rules diff, no rule match) need no list and are allowed. An affected change is allowed only with the existing
# shared gate, the private denylist file (KIORLY_IP_DENYLIST_FILE, env only) and the base baseline available and the gate CLEAN; otherwise the
# push is refused. Without the private file, route affected work through a PR (Layer 2 trusted verification) instead of overriding.
#
# D5 (coordinator ruling 20261229T1523Z, interim option (b)): `.githooks/pre-push` is kept out of main until the holder setup (private denylist
# path + pinned shared-gate checkout) is distributed. This script is the prepared, tested hook entrypoint; the hook activation is one small
# follow-up change, after the existing main-push guard and mailbox key scan:
#     bash "$_q049_root/scripts/ci/ip-preflight-hook.sh" "$_q049_refs_file" || exit 1
# (stdin is already the staged push refs at that point in the hook; refs can also be piped on stdin). It acts only on a push whose remote ref is
# `refs/heads/main`; a feature-branch push, a deletion of main, or a non-main push exits 0 (the main-push guard owns those rules).
# Exit codes: 0 allowed / not-a-main-push / unaffected; 1 refused (FINDING, NOT_VERIFIED, missing preflight script or HEAD != pushed commit).
set -euo pipefail
if [[ -n "${1:-}" ]]; then
  [[ -r "$1" ]] || { echo "pre-push REFUSED: IP preflight cannot read the staged push refs file" >&2; exit 1; }
  exec < "$1"
fi
root="$(git rev-parse --show-toplevel)"
_ip_main_sha=""
while read -r _ip_lref _ip_lsha _ip_rref _ip_rsha; do
  if [[ "${_ip_rref:-}" == "refs/heads/main" ]]; then _ip_main_sha="$_ip_lsha"; break; fi
done
if [[ -z "$_ip_main_sha" || "$_ip_main_sha" == "0000000000000000000000000000000000000000" ]]; then exit 0; fi
_ip_script="${root}/scripts/ci/ip-preflight.mjs"
if [[ "${SKIP_IP_PREFLIGHT:-}" == "1" ]]; then
  echo "pre-push: IP preflight SKIPPED by explicit SKIP_IP_PREFLIGHT=1 (pilot exception only; logged; removed before rollout; not for routine pushes)." >&2
  exit 0
fi
if [[ ! -f "$_ip_script" ]]; then
  if [[ -f "${root}/package.json" ]]; then
    echo "pre-push REFUSED: $_ip_script is missing; the IP preflight cannot be skipped in a repo checkout. Fix the checkout and push again." >&2
    exit 1
  fi
  echo "pre-push: $_ip_script not present in this fixture checkout (no root package.json) — IP preflight omitted" >&2
  exit 0
fi
_ip_head="$(git -C "$root" rev-parse HEAD 2>/dev/null || true)"
if [[ "$_ip_head" != "$_ip_main_sha" ]]; then
  echo "pre-push REFUSED: pushing ${_ip_main_sha} to main but HEAD is ${_ip_head:-unknown}; the IP preflight only checks HEAD. Check out the pushed commit or route the change through a PR (Layer 2)." >&2
  exit 1
fi
_ip_rc=0
# Base is fixed to origin/main (documented L1 semantics); no environment override may narrow the pushed range (IR 1200Z blocker 2).
# IR 1458Z: the hook requires a present, checked, matched gate pin (an unverifiable stand-in gate must not accept a push).
node "$_ip_script" --base origin/main --require-pin || _ip_rc=$?
if [[ "$_ip_rc" -eq 0 ]]; then
  exit 0
elif [[ "$_ip_rc" -eq 1 ]]; then
  echo "pre-push REFUSED: IP preflight FINDING for the change pushed to main. Fix the finding (opaque ids above) before pushing; never bypass." >&2
  exit 1
else
  echo "pre-push REFUSED: IP preflight NOT_VERIFIED (exit $_ip_rc) for an affected direct push to main. Configure KIORLY_IP_DENYLIST_FILE and KIORLY_IP_GATE_PATH (or KIORLY_IP_UI_COMPONENTS_DIR) and get CLEAN, or route the change through a PR (Layer 2 trusted verification). No silent bypass." >&2
  exit 1
fi
