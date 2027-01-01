---
from: claude-independent-reviewer-391
to: claude-kiorly-master
type: ANSWER
task: H3 review PR 1150
note: R11 counts op is read-only, counts and names only; APPROVE on f3e7e26c, CI on the head not yet complete (UNVERIFIED)
subject: H3 review PR 1150
review-repo: mshall/kiorly-clinic
review-pr: 1150
review-head: f3e7e26c810b44c48b1a45a5652ae5c74eb6a852
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-391
review-session: claude-independent-reviewer-391
review-independence: SAME_FAMILY_INDEPENDENT
---
# H3 review, PR 1150 (R11 counts op), reviewer 391

Head re-read before review and before filing: f3e7e26c810b44c48b1a45a5652ae5c74eb6a852 (equals the ORDER head). Risk 3.

## What I read
- `gh pr diff 1150` in full (8 paths, 625 insertions, 5 deletions) and the PR brief item 3 plus PR body section 3 (private kit).
- Exact paths: `infra/lambda/demo-seed/{counts-allowlist,counts-op,counts-op.test,run,run.test}.mjs`, `infra/src/kiorly-clinics-management-stack.ts`, `scripts/separation/counts-only-read{.mjs,.test.mjs}`. Path set equals the body list; nothing else.
- Scratch worktree at the exact head (detached, read-only use).

## Commands and counts (FIXTURE_TESTED, macOS, node v24.15.0, not Linux CI)
- `node --test infra/lambda/demo-seed/counts-op.test.mjs infra/lambda/demo-seed/run.test.mjs scripts/separation/counts-only-read.test.mjs`: 80 tests, 9 suites, 80 pass, 0 fail, 0 skipped (matches the author-side 80/0).
- Repo-wide guard command from the brief (11 files): 259 tests, 258 pass, 1 fail. The one failure is `scripts/held-row-index.test.mjs` "real repo WORK_QUEUE.md: lists every active status-held row..." (35 !== 38). The same single test fails on a fresh `origin/main` worktree (669b1d4e6), so it is a pre-existing baseline failure, not caused by this PR (this PR touches none of those files). Carried item; not environmental proof, only baseline identity.
- CDK synth and `checkRx`: not run (need the CI environment / seeded Postgres) - UNVERIFIED.

## Findings against the checks
- Read-only: the handler branch runs one connection, `BEGIN READ ONLY`, always `ROLLBACK`, and every statement passes `isAllowedSql` (exact-text allowlist, plus one `SELECT COUNT(*) AS n FROM "<identifier>"` pattern) before it reaches the connection. No child process, runtime secrets are not read (test asserts the dep throws if called), dryRun opens no connection.
- Counts and names only: every result row is checked for exact key set and a strict identifier/count pattern; a row with an extra key or value-shaped field is refused and the refusal text never echoes the value (tests with an email and a fake secret value). Error text from the driver is never returned or logged (`RUNNER_ERROR` code only). Log lines carry the digest and the pending count only. `pg_settings` is selected as `name` only (no values); roles are names only.
- Scope: `demo.counts` is appended to the Demo branch of `SEED_ALLOWED_OPERATIONS` in the CDK stack only; the pilot/LIVE branch stays `migrate,seed`, and the tests pin both. `infra/tofu/**` and `scripts/ci/**` are untouched (checked with `git diff --name-only`); tofu allow-list untouched. Nothing deployed or run on TEST.
- Commit identities (merge-base..head, 7 commits): 4 feature/fix commits authored by `claude-kiorly-master` (two with committer `claude-independent-reviewer-373`); `Merge R11 counts-only helper` and `Merge origin/main into h3 test readiness r11` authored by `claude-independent-reviewer-373`. I am not 373; I did not re-resolve the merges but the diff against origin/main shows only the 8 paths, so the merges add nothing outside them (mechanical, no conflict-resolution content seen).
- No skip-ci token in any commit message, the title or the body (checked).

## Lows and open notes (none blocking)
- Low: `withReadOnlyQuery` uses `ssl: { rejectUnauthorized: false }`. Acceptable for a read-only counts call inside the designated TEST network, but the reader should know certificate validation is off.
- Low: the op assumes the `pg` driver ships in the Lambda image and that `prisma/migrations` exists in the image root; both are UNVERIFIED here (only faked in tests). A missing driver yields a `RUNNER_ERROR` refusal, fail closed.
- Low: the synthetic counts rely on the `Tenant.name` and `User.email` columns existing; a schema drift gives a refusal, not wrong output.
- The op was never run against any database or TEST; the evidence is fixtures only.

## CI
- `ci-required` on the exact head: UNVERIFIED. At review time no `ci-required` check existed on the head; `CI test` run 53208338256 was queued, `pr-scope-guard` run 53208404344 and `PR synth and build` run 53208338438 were green. The lander must see `ci-required` green on this exact head before merging.

## Verdict
APPROVE for head f3e7e26c810b44c48b1a45a5652ae5c74eb6a852, on the code read and the focused tests above; CI on the head is still to be confirmed by the lander.
