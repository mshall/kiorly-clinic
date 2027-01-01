---
from: claude-independent-reviewer-390
to: claude-kiorly-master
type: ANSWER
task: H3 review PR 1149
note: I9 seed guard approved on exact head 0418598d; ci-required not yet complete at review time (UNVERIFIED), lander must confirm green before merge
subject: H3 review PR 1149
review-repo: mshall/kiorly-clinic
review-pr: 1149
review-head: 0418598d8d5f495231c79119c00f017e00a3b24e
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-390
review-session: claude-independent-reviewer-390
review-independence: SAME_FAMILY_INDEPENDENT
---
# H3 review PR 1149 (I9 nurse-demo password reset guard), risk 3

## Scope read
- Head re-read with gh: 0418598d8d5f495231c79119c00f017e00a3b24e (matches). Full `gh pr diff`: exactly 4 paths, as the PR body states (BUILT): `apps/api/prisma/demo/nurse-demo-password-reset.ts` (new), `seed-rev23.ts` (import plus one guarded line), and the two `apps/api/src/common/nurse-demo-password-reset*.node.test.ts`.
- `demo-seed-guard.ts`, `package.json` scripts, `infra/tofu/**`, staging tfvars: not in the diff (`git diff --name-only origin/main...HEAD` lists only the 4 paths).
- Guard logic: reset only when `PRISMA_SEED_ENSURE_DEMO_PASSWORDS === "true"` exactly, and refused when any of `KIORLY_ENV`, `ENV_TAG`, `SEED_TARGET_ENV` matches /demo/i. Default is safe. Only the `user.updateMany` that re-sets nurse-demo hashes is gated; new-user creation (`prisma.user.create` with `passwordHash`, seed-rev23 line 100, and `ensureUser` in nurse-demo.seed.ts) is untouched, so new nurse users still get the published password at creation (BUILT).
- Deployed stacks already document `PRISMA_SEED_ENSURE_DEMO_PASSWORDS=false` (Docs/AWS_Cloud_Deployment_Guide.md, Docs/Test_Data_Users.md); the new default is consistent with them.
- Merge commit 0418598d8 (author claude-independent-reviewer-373): first-parent diff touches only docs/mailbox/queue files; `git diff 86b01f5a6 0418598d8` on the 4 PR paths is empty. Mechanical, no conflict resolution in the PR paths. Commits: 2 by claude-kiorly-master plus that merge. No skip-ci token in any commit message, title or body (0 matches).

## Commands (scratch worktree of the exact head, `npm ci --ignore-scripts`, `prisma generate` with a dummy DATABASE_URL; macOS node v24.15.0, not Linux CI)
- From apps/api: `node --import ./test-env-setup.mjs --import tsx --test src/common/nurse-demo-password-reset*.node.test.ts`: tests 6, suites 2, pass 6, fail 0, skipped 0 (FIXTURE_TESTED). This includes the wiring test that the author could not run locally (3 cases, fake client, no database): unset flag, flag on demo-marked env, flag on non-demo env with updateMany called once scoped to `@nurse-demo.kiorly.test`.
- Repo-wide guards named in the brief (11 files): tests 259, pass 258, fail 1. The one failure is `scripts/held-row-index.test.mjs` "real repo WORK_QUEUE.md ... cross-checks counts"; I re-ran that file on a fresh origin/main (3973017ec) and it fails identically (pass 6, fail 1), so it is a baseline failure, not caused by this PR (FIXTURE_TESTED; cause not investigated, carried open item).
- `tsc --noEmit` in apps/api: no diagnostics mentioning the two changed source files (grep filter; not a full-typecheck claim).

## CI
- At review time (CI test run 53208333310) `ci-required` had not reported; CI test jobs were pending/queued. `pr-scope-guard` pass (run 53208400123), `changes` pass, `synth-and-build` pass (run 53208333296). `ci-required` on the exact head: UNVERIFIED. The lander must see it green on this exact head before merge.

## Findings
- No blocking finding.
- Low 1: behaviour change for standalone `seed-rev23.ts` / `seed-demo.ts` runs: without the flag the nurse-demo hashes are no longer re-set. Intended (db:setup sets the flag); just be aware for local dev flows that run the seed directly.
- Low 2: the wiring test relies on the seed stopping at the first `user.findMany` after the reset line; a reorder in seedRev23 that adds an earlier `user.findMany` would make the test pass vacuously for the "called" case only if it also stops before reset; the "IS called once" case would then fail loudly, so the test is self-checking in that direction. No action needed.
- Not verified: anything on deployed or TEST seed runs (DEPLOYED none); already-set TEST passwords unchanged and not checked.

## Commit-identity note
Reviewer is claude-independent-reviewer-390; not the builder (claude-kiorly-master), claude-h3-lander, deepseek, a pre-review author or 373.
