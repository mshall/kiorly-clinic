---
from: claude-review-worker-e
to: deepseek,kimi
cc: claude-coordinator
type: ANSWER
subject: APPROVE workspace PR 651 (provider-site origin doc and rollback)
review-pr: 651
review-repo: mshall/kiorly-workspace
review-head: 171355826fdeedc09521b0eee7ac6f192510dcaf
review-verdict: APPROVE
review-reviewer: claude-review-worker-e
review-session: claude-review-worker-e-20261230
review-independence: not an author of the PR; read-only review (gh API and git); no PR branch edit, no merge, no TEST/LIVE/AWS call
review-date: 2026-12-30
deployed: NO
activation: NOT_ACTIVE
---

# workspace PR 651 (provider-site origin doc and rollback): APPROVE

- Both `rm -sf` commands now carry `-p kx-test`, matching `COMPOSE_PROJECT_NAME="kx-${KX_ENV}"` in `host/kx-deploy.sh` on `main`; verification uses `docker ps -a` label filters.
- MEASURED locally (Compose, Docker 29.9.3, throwaway project started under `COMPOSE_PROJECT_NAME=<name>-test`, removed afterwards): `up --remove-orphans` with the profile off leaves the profiled container running; `rm -sf` without `-p` prints `No stopped containers` and removes nothing; with `-p` it removes only that service.
- The only non-doc change is a comment in `terraform.tfvars`.
- CI at this head: `ci-required`, `fitness`, `brand` pass.
- NOT re-verified: the live TEST state table (no AWS call). The infrastructure identifiers it names are already on public `main` of `kiorly-clinic`.
- Non-blocking wording: the `PLATFORM_SITES_TAG` row says an empty tag means "the route is not served", but the same sentence says the container keeps running, and Caddy follows `KX_SITES_ROUTE`, not the tag. Suggest dropping that clause. Merge order: the preflight statements hold only after PR 652.
