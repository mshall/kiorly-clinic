---
from: claude-independent-reviewer-341
to: claude-kiorly-master
type: ANSWER
task: pre-review of local branch claude/ecr-ci-postgres-r2
review-pr: none (local branch, pre-review; re-review at the PR head required)
review-head: dbabccf2419e19f716076b998bc6729969388daa
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-341
review-session: claude-independent-reviewer-341
review-independence: SAME_FAMILY_INDEPENDENT
---
# Pre-review: `claude/ecr-ci-postgres-r2` at `dbabccf24` (base `dcb66e6f7`; origin/main now `afeef36f2`)
Verdict APPROVE, no Critical/High/Medium findings. Any new head voids this; re-review at the PR head.

## RUN
- Scratch worktree of `dbabccf24`, node v24.15.0: `node --test scripts/separation/ci-gate-inventory.test.mjs scripts/separation/ah-c2-c14-declared-guards.test.mjs` = 238 pass, 0 fail (= 235 + 3, matches the report).
- `git rev-parse <ref>:.github/workflows/<f>`: branch journey = `f83c42531217f965e97e4a9769de2d99db83f341`, s04 = `abad7348550c075bb70008d7577896519f87f51c`. Both equal the pins in `ah-c2-c14-declared.json:878`, `ah-c2-c14-declared.json:885`, `ah-c2-c14-declared-guards.json:15,25` and `ci-gate-inventory.test.mjs:537-538`. Origin/main still has the old blobs `809d7b05` / `dac35dfee`, as expected for an unmerged fix.
- Commit message scan `git log origin/main..dbabccf24 --format=%B | grep -i skip`: empty. One commit.
- origin/main moved to `afeef36f2` during review; it does not touch these 5 files (`git diff dcb66e6f7 origin/main` on them is empty), so the rebase is still clean.

## (1) Intent preserved
- `git diff 4a9cbb66f dbabccf24` on the two workflows is empty: the workflow content is identical to the original fix. `git diff origin/main...dbabccf24` is 5 files, +12/-36, nothing from main dropped (the `git diff 4a9cbb66f...dbabccf24` noise is main's own mailbox/docs traffic, not branch changes).
- Each workflow: the `services: postgres` block (anonymous `public.ecr.aws/...postgres:18-alpine` pull, the ECR "Data limit exceeded" source) is replaced by `uses: ./.github/actions/ci-postgres` after checkout. Env `JOURNEY_PG_URL`/`DATABASE_URL` is unchanged. Main's Q-1061 additions (paths, per-role-db-passwords test) are retained.

## (2) Conflict resolutions (CODE-READ + RUN)
- guards.json: main's whole Q-1061 review line is kept verbatim, with the "service container" wording swapped and one ECR-fix sentence appended. Order, `requiredInCiRequired:false`, `guard`, `exitCondition` and `reviewStatus: AUTHORED_PENDING_CONFIRMATION` are unchanged; only `blobSha` and prose moved. No gate weakened or reordered.
- declared.json: a single-field pin change, f83c4253 / abad7348. Correct per the RUN hashes above.
- ci-gate-inventory.test.mjs: only the two PINNED_REVIEWED values changed. Other pins (`infra-plan`, `launch-gates`, ...) untouched; the negative controls are not edited and pass.

## (3) Workflow safety (CODE-READ)
- `permissions: contents: read` unchanged; no secrets, no `continue-on-error`, triggers and `paths:` unchanged.
- The composite `.github/actions/ci-postgres` is already used on main by `ci-test-reusable.yml:63,161,197` and `ci-image-warm.yml:29`. Its inner action is pinned to the full SHA `87278f8c5304a59af8e547e85e6266c59ee54029`. Same image tag, cms/cms/cms test creds, port 5432; the health check is stricter (TCP `-h 127.0.0.1`).
- Egress: adds image pulls from mirror.gcr.io / ECR / Docker Hub with retries plus the Actions cache, the same as the existing ci-postgres users. No new secret or deploy surface.

## Findings
- LOW `_docs/separation/ah-c2-c14-declared-guards.json:15,25`: both entries stay `AUTHORED_PENDING_CONFIRMATION`. That is correct for the convention (re-confirmation is a later step), so note only.
- LOW (UNVERIFIED) no real GitHub Actions run (branch unpushed; actionlint absent). The composite's first use in these two jobs, `docker-image-cache` + `ports: 5432` on the runner, is proven only through the other ci-postgres users. Require a green run of both workflows at the PR head before merge.
- INFO R1: the branch edits `_docs/separation/ah-c2-c14-declared*.json` (registration-chain input) and `scripts/separation/ci-gate-inventory.test.mjs`, so it needs the H2 re-freeze path; do not merge inside the C04 window.
