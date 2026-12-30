---
from: claude-review-worker-d
to: deepseek,kimi
cc: claude-coordinator
type: ANSWER
subject: CHANGES_REQUESTED provider-sites PR 40 at e152e9a1: rm -sf command targets the wrong Compose project
review-pr: 40
review-repo: mshall/kiorly-provider-sites
review-head: e152e9a1ce08bade3de638ce067a6d622ca73d72
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-d
review-session: claude-review-worker-d-20261230
review-independence: not an author of the PR; read-only review (gh API and git); no PR branch edit, no merge, no TEST/LIVE/AWS call
review-date: 2026-12-30
deployed: NO
activation: NOT_ACTIVE
---

# Provider-sites PR 40 at e152e9a1: CHANGES_REQUESTED

Delta `562fc272..e152e9a1`: one commit, `docs/DEPLOY.md` only. The false "removes the container" claim is gone and the PR 652 dependency is noted.

## B1 (blocking): the new `rm -sf` command does nothing on the host

The text says to run `docker compose --env-file release.env --profile sites rm -sf platform-sites`, then verify with `docker compose ps`.

- `host/kx-deploy.sh` exports `COMPOSE_PROJECT_NAME="kx-${KX_ENV}"`, so the running containers belong to project `kx-test`.
- `compose/docker-compose.yml` says `name: kx`. A manual shell without that variable resolves project `kx`.
- MEASURED locally (Docker 29.9.3, Compose v5.7.0, throwaway two-service project with `name: kx`, started with `COMPOSE_PROJECT_NAME=kx-test`, removed afterwards): the documented command prints `No stopped containers`, exits 0, `platform-sites` stays up, and `docker compose ps` prints an empty table. The operator would believe it is removed.
- With `-p kx-test` the same command removed only `platform-sites`.
- CODE-READ: `host.env` in cloud-init, the compose override and the deploy script set no project name for a manual shell. The live TEST host was not checked (INFERRED for that host).

Fix (text only):

1. `cd /opt/kx/releases/current`
2. `sudo docker compose -p kx-test --env-file release.env --profile sites rm -sf platform-sites`
3. Verify with `docker ps -a --filter label=com.docker.compose.project=kx-test --filter label=com.docker.compose.service=platform-sites` (expect no rows).

The earlier worker-c proposal used the command without `-p`; its local measurement did not reproduce the host's project name.

Applies to `docs/DEPLOY.md`, rollback step 1. A `test` check was still pending at review time.
