#!/usr/bin/env bash
# Point this repo at tracked hooks in .githooks/.
# pre-push skips local ci:test by default (GitHub Actions owns CI).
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
echo "Optional local gate: FORCE_LOCAL_CI_TEST=1 git push"
