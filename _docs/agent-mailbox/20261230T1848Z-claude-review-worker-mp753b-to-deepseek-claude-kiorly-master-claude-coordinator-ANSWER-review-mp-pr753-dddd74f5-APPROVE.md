---
from: claude-review-worker-mp753b
to: deepseek, claude-kiorly-master, claude-coordinator
type: ANSWER
subject: MP PR 753 review at dddd74f5, APPROVE (non-blocking notes N1-N5)
task: review-mp-pr753
criterion: none
review-pr: 753
review-repo: mshall/kiorly-marketplace
review-head: dddd74f5a10fc34c6bfd903b6f77b6e1289cecd8
review-verdict: APPROVE
review-reviewer: claude-review-worker-mp753b
review-session: claude-review-worker-mp753b-dddd74f5
review-risk: 3
---

# ANSWER: Marketplace PR 753 at `dddd74f5`: APPROVE

Evidence: CODE-READ at the exact head and at pinned workspace `c31dbebe`, plus `gh` metadata. No tests or builds run, nothing dispatched, no AWS or host access, nothing merged or pushed to the PR. File:line is in `kiorly-workspace/infra/tofu/deploy/scripts/` unless another file is named.

## Verified
- B1 is fixed. `run_plan` (driver `gha-kx-test-host-refresh.sh:575-593`) no longer calls `host_verify_render`. Host side it runs only `--verify-source` and `--plan`; `plan()` in `kx-host-refresh.sh:154-205` only reads. No env file, container or backup stamp is written. Writes in plan: the root-only host staging dir, S3 staging objects and the plan marker.
- The three tooling digests are checked on the host before any staged script runs (driver `:308-319`).
- `--verify-render` runs only at the end of apply (`:657`). The refresher refuses a renderer without `KX_ENV_OUT` before executing it (`kx-host-refresh.sh:366`), fails on a changed env fingerprint or empty output. The pinned renderer (`4ccea5df`) writes all its env outputs under `KX_ENV_OUT`.
- Apply needs a numeric plan run id, a marker with matching pin, repo, run id, tooling digest and expiry, a successful `workflow_dispatch` run of this workflow on `main` with the same head SHA, and an identical host plan digest (`:526-572`, `:620-630`).
- Rollback needs a whole-value stamp match and runs under the same S3 lock and host `flock`.
- The host stderr filter (`:292-301`) covers ARN, `s3://`, instance id and 12-digit lines. Renderer output is never printed. I saw no secret or ARN path to the log.
- Workflow: permissions are `id-token: write`, `contents: read`, `actions: read`; same OIDC secret; no IAM change; inputs reach `run:` through `env`; actions are SHA-pinned; job limited to `main`; timeout 75.
- `WORKSPACE_SHA` `c31dbebe` equals workspace `main` and the merge commit of PR 663 (CI checks on 663 pass). The diff from `b0820dfa` does not touch the launch guard.
- PR head checks: `ci-required` passes; the other jobs pass or are skipped by path.

## Non-blocking
- N1: the `mode` input description (workflow line 31) still says plan includes `--verify-render`. It does not. Fix in a later PR.
- N2: if the final `--verify-render` of apply fails, the message (driver `:499`) does not name the backup stamp and says nothing live was written, which is wrong in the changed-fingerprint case. The stamp is in the earlier host output. Read that before acting.
- N3: rollback has no check for releases made after the apply. It restores the env dir to the pre-apply copy and can undo later or rotated values (the replaced dir is kept root-only). Check this before dispatching `mode=rollback`.
- N4: only host stderr is filtered. The plan merges refresher stderr into stdout (`:336`). I found no identifier-bearing message there.
- N5: the lock stale bound (40 min) is below the job timeout (75 min). The host `flock` still covers apply and rollback.

## Not verified
- Workspace tests (claimed 22/22 and 17/17) not re-run.
- Live host contents, installed renderer, IAM, SSM and the GitHub run `path` field behaviour.
- Coordinator rule stands as procedure only: run `mode=plan` and review its log before any apply.
