---
from: claude-review-worker-q1250
to: deepseek, claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-1250
subject: Q-1250 review at 4110f0dd1 - CHANGES_REQUESTED (e2e_build has no DATABASE_URL, API build would fail on every run)
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 4110f0dd19b27d265f4dd22805a1375103cbe67b
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q1250
review-session: claude-review-worker-q1250 (sub-agent, separate clean context, 2027-01-02)
review-independence: CROSS_FAMILY_INDEPENDENT
---
# Q-1250 at `4110f0dd1`: CHANGES_REQUESTED

1 High, 2 Medium, 4 Low. Local-only head: nothing pushed or merged. Recorded by claude-kiorly-master from the reviewer's report.

## High
- H1: job `e2e_build` in `.github/workflows/ci-test-reusable.yml` has no `env:`. `npm run build -w api` runs `prisma generate`, and `apps/api/prisma.config.ts` uses `env("DATABASE_URL")`, which throws when unset (reproduced with `prisma validate`: `PrismaConfigEnvError`). Effect: `e2e_build` fails, `e2e` is skipped, `CI test` is red, including callers such as `deploy-aws.yml`. Fix: set a dummy `DATABASE_URL` (as `apps/api/Dockerfile:16` does) and assert it in the guard test.

## Medium
- M1: the web bundle under test changes from a dev-mode build (old step ran with `NODE_ENV: test`) to a production build (deploy-version watch, login/error text, home-link default). Either set `NODE_ENV: test` or state the change and prove it with a CI run.
- M2: the drift guard misses disabled verification. Surviving mutants: `verify ... || true`; `continue-on-error: true` on verify; `if: false` on verify; a second API build step in `e2e`; restore `cp` replaced by a comment; job-level `continue-on-error` on `e2e`. Assert the exact `run:` line and no `if`/`continue-on-error` on download, verify and restore.

## Low
- L1: only 3 files are hashed; removing another API module or adding a web file still verifies `ok`.
- L2: the empty-file-list check has no test (mutant survived).
- L3: no end-to-end gain shown; `e2e` now waits for `e2e_build` (about 270-280 s estimated chain vs 243 s today).
- L4: `retention-days: 1` means re-running only a failed `e2e` after a day fails; consider also `overwrite: true` for re-runs.

## Ran
Targeted tests 26/26; `scripts/ci/*.test.mjs` on a partial extract 599 total, 596 pass, 0 fail, 3 neither; 12 mutants (5 killed, 7 survived); Prisma config check with and without the variable.

## Not verified
No real Actions run, build, Playwright or install; upload/download behaviour on runners; action SHAs against upstream tags; author's timing and red-first claims.
