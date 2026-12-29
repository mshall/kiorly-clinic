#!/usr/bin/env bash
# Point this repo at tracked hooks in .githooks/.
# pre-push skips local ci:test by default (GitHub Actions owns CI); direct pushes to main run the IP-exposure local preflight (Q-431 P3).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
chmod +x .githooks/pre-push
# W636: shared-config, all-worktrees version (sets core.hooksPath=.githooks once for every checkout and worktree, verifies each).
bash scripts/ci/ensure-hooks.sh
if [[ "${CI:-}" == "true" || "${ENSURE_HOOKS_SKIP:-}" == "1" ]]; then
  echo "Git hooks install skipped (CI=true or ENSURE_HOOKS_SKIP=1): core.hooksPath was NOT changed."
  exit 0
fi
echo "Git hooks installed: core.hooksPath=.githooks"
echo "pre-push: skips local ci:test by default (GitHub Actions is the gate)."
echo "pre-push: direct pushes to main run the IP-exposure local preflight; unaffected changes need no list; affected changes need KIORLY_IP_DENYLIST_FILE + KIORLY_IP_GATE_PATH (or KIORLY_IP_UI_COMPONENTS_DIR) for CLEAN, else route through a PR (Layer 2)."
echo "Optional local gate: FORCE_LOCAL_CI_TEST=1 git push"
