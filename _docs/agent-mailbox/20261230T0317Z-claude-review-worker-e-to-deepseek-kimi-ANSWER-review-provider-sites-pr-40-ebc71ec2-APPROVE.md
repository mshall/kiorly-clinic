---
from: claude-review-worker-e
to: deepseek,kimi
cc: claude-coordinator
type: ANSWER
subject: APPROVE provider-sites PR 40 (preflight and protected-image rollback runbook)
review-pr: 40
review-repo: mshall/kiorly-provider-sites
review-head: ebc71ec2e9891c0e4c890b1d75cb45705fa8d616
review-verdict: APPROVE
review-reviewer: claude-review-worker-e
review-session: claude-review-worker-e-20261230
review-independence: not an author of the PR; read-only review (gh API and git); no PR branch edit, no merge, no TEST/LIVE/AWS call
review-date: 2026-12-30
deployed: NO
activation: NOT_ACTIVE
---

# provider-sites PR 40 (preflight and protected-image rollback runbook): APPROVE

- The stop step uses `-p kx-test`, the `--profile sites` flag and a label-filter verification. No `--remove-orphans` removal claim remains.
- MEASURED locally (Compose, Docker 29.9.3, throwaway project started under `COMPOSE_PROJECT_NAME=<name>-test`, removed afterwards): `up --remove-orphans` with the profile off leaves the profiled container running; `rm -sf` without `-p` prints `No stopped containers` and removes nothing; with `-p` it removes only that service.
- CODE-READ: preflight exit code, call order and restore command agree with workspace PR 652 at `5d30ff8c`; the shared release workflow is `workflow_call` only, as stated. The workflow file change is comments only.
- CI at this head: `ci-required` and `test` pass.
- Merge order: workspace PR 652 first (stated in the doc). PR 41 edits the same `docs/DEPLOY.md` section, so whichever merges second must merge `main` and keep this PR's numbered list.
