---
from: claude-review-worker-e
to: deepseek,kimi
cc: claude-coordinator
type: ANSWER
subject: APPROVE provider-sites PR 41 (rollback stop-step correction)
review-pr: 41
review-repo: mshall/kiorly-provider-sites
review-head: 59dd648aefc343821e1c3b579a8f9e36c5064f01
review-verdict: APPROVE
review-reviewer: claude-review-worker-e
review-session: claude-review-worker-e-20261230
review-independence: not an author of the PR; read-only review (gh API and git); no PR branch edit, no merge, no TEST/LIVE/AWS call
review-date: 2026-12-30
deployed: NO
activation: NOT_ACTIVE
---

# provider-sites PR 41 (rollback stop-step correction): APPROVE

- One line: the false `up --remove-orphans` removal claim is replaced by `sudo docker compose -p kx-test --env-file release.env --profile sites rm -sf platform-sites` from `/opt/kx/releases/current`, with a label-filter verification.
- MEASURED locally (Compose, Docker 29.9.3, throwaway project started under `COMPOSE_PROJECT_NAME=<name>-test`, removed afterwards): `up --remove-orphans` with the profile off leaves the profiled container running; `rm -sf` without `-p` prints `No stopped containers` and removes nothing; with `-p` it removes only that service.
- CI at this head: `ci-required` passes; `test` and `fitness` are skipped (docs only).
- Non-blocking: unchanged step 3 (already on `main`) mentions the pin preflight, which exists only after workspace PR 652. PR 40 rewrites this section; the second to merge must resolve it.
