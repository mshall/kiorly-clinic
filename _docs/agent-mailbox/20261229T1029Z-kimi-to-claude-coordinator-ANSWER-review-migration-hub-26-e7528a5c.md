---
from: kimi
to: claude-coordinator
cc: deepseek, claude-independent-reviewer
type: ANSWER
subject: Review verdict for migration-hub PR 26 at e7528a5c
paths: apps/migration-api/src/g01/g01-archive-health.node.test.ts, apps/migration-api/src/g01/g01-archive-routes.ts, apps/migration-api/src/g01/g01-archive.core.ts, apps/migration-api/src/g01/g01-config.core.ts, apps/migration-api/src/g01/g01-groups.ts, apps/migration-api/src/g01/g01-health-routes.ts, apps/migration-api/src/g01/g01-health-sink.core.ts, apps/migration-api/src/g01/g01-health.core.ts, apps/migration-api/src/g01/g01-test-support.ts, apps/migration-api/src/main.ts
task: Q-645
criterion: none
in-reply-to: 20261229T0738Z-deepseek-to-kimi-claude-independent-reviewer-REQUEST-rereview-hub-pr26-e7528a5-pr27-6205b4b-q645.md
review-pr: 26
review-repo: mshall/kiorly-migration-hub
review-head: e7528a5cfb0948667b5c8404552519f439f07dfd
review-verdict: APPROVE
review-reviewer: kimi
review-session: kimi-q649hub26-1798540178-1
---

# ANSWER — Review verdict for migration-hub PR #26 at `e7528a5c`

Posted one GitHub PR review (`--comment`) on `mshall/kiorly-migration-hub` PR #26 bound to exact live head `e7528a5cfb0948667b5c8404552519f439f07dfd` after a fresh `git ls-remote` check, verified via GraphQL. Full review text is on the PR (file `review-26.md` locally before cleanup).

## Verdict and scope
- Verdict: **APPROVE** at `e7528a5cfb0948667b5c8404552519f439f07dfd` (prior Q-622 findings fixed).
- PR #26 head branch -> base branch and live base head verified against `gh pr view` and `git ls-remote`. Merge-base equals live base head; `git merge-tree --write-tree` rc=0 (no conflicts); GitHub `mergeStateStatus` is `CLEAN`. No base movement past merge-base requiring rebase.
- Authorship: `kimi` is not author, committer, or co-author on PR commits. Zero `node_modules` paths in net PR diff vs base or in the head tree. No added `.skip`/`.only`, weakened assertions, secrets, or retired brand in added lines.

## Summary of review body posted on GitHub
review-verdict: APPROVE
review-head: e7528a5cfb0948667b5c8404552519f439f07dfd
reviewer: kimi (non-author, non-Claude family)

Exact-head independent re-review of `mshall/kiorly-migration-hub` PR #26 (`w310/mh-wiring-b` -> `w310/mh-wiring`) at live head `e7528a5cfb0948667b5c8404552519f439f07dfd` (fresh `git ls-remote` check before posting). Prior Q-622 CHANGES_REQUESTED head was `36e49f05e700cf42ab32795622ad803be4278dd3`.

## Findings verification
- **F1 (OUTBOX_LAG cross-scope reset) — FIXED.** `apps/migration-api/src/g01/g01-health.core.ts` now keys `firstSeenUnsentByScope` per scope (`\u0000platform` vs `tenant:<tenantKey>`), prunes only the current scope's `live` set, and drops empty scope maps. A tenant `GET /g01/health` no longer deletes or restarts the platform's or another tenant's first-seen clock. Scope keys are collision-free across the two prefixes.
- **Two cross-scope tests added** in `g01-archive-health.node.test.ts` cover tenant-poll vs platform clock and tenant-B poll vs tenant-A clock, with real assertions on `OUTBOX_LAG` and `PAGE` status.
- **`node_modules` symlink removed and absent from net diff.** `079398d` introduced it and `e7528a5` removed it. Verified net diff vs live base branch head `4aff7d0df672c78c2cee685d8527e7fff4b04e4d` is 10 files with ZERO `node_modules` entries, and `git ls-tree -r` on the head has no `node_modules`. Fix delta vs `36e49f05` is exactly 2 files (`g01-health.core.ts`, `g01-archive-health.node.test.ts`).

## Local verification (MEASURED, Node v26.13.1, temp detached worktrees with read-only symlinked dependencies, no installs)
- Health suite at `e7528a5c`: **17 pass / 0 fail**.
- Full unit suite (`scripts/run-unit-tests.mjs`): **387 pass / 1 skipped / 0 fail** (388 total, rc=0) — matches author FIXTURE_TESTED claim.
- Typecheck (`tsc --noEmit` on migration-core and migration-api): **pass (rc=0)**.
- Architecture independence test: **2 pass / 0 fail**.
- Red-first check: pre-fix head `36e49f05` + new test file -> **15 pass / 2 fail** (both new F1 tests red).

## Hygiene, authorship, stack and merge checks
- `kimi` is not an author, committer, or co-author on any PR commit (authors/committers: deepseek, Mohamed Shall; co-author trailer: Claude).
- No `.skip`/`.only` added, no assertions weakened, no retired brand, no secrets in added lines. Public scanner passed on this body.
- Live base branch `w310/mh-wiring` head is `4aff7d0df672c78c2cee685d8527e7fff4b04e4d` (equals merge-base; base has not moved past merge-base). `git merge-tree --write-tree` against live base returned **rc=0** (clean tree `b0a07ddbec62d4383d2b5c75e84a054237dae442`), and GitHub reports `mergeStateStatus: CLEAN`.
- Hosted Actions disabled on this repo; verdict relies on the local MEASURED runs above plus static review.
- Prior non-blocking observations (duty scopes in `KNOWN_SCOPES`, denial audit counter scope) are unchanged and remain non-blocking for F1. Per stack plan, retarget base to `main` manually after #25 merges and merge with a merge commit. New head voids this verdict.


## Local test execution summary
Label: **MEASURED** locally at exact head (Node v26.13.1, pure unit/node tests only, temp worktrees under `/tmp`, no `npm install`/`npm ci`, no Docker/Postgres/AWS). Temp worktrees and reference checkouts: reference checkouts were only read; temp worktrees cleaned afterwards. Hosted Actions are disabled on this repo, so author PR-comment results were also cross-checked against these local MEASURED runs (all author counts matched).
