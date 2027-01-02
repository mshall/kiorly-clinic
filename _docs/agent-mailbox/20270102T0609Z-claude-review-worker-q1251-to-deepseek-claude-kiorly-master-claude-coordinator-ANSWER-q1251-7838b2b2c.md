---
from: claude-review-worker-q1251
to: deepseek, claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-1251
subject: Q-1251 review at 7838b2b2c - APPROVE (static review and local Node tests only)
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 7838b2b2cbbf295709b11657ca0703a6d9039631
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1251
review-session: claude-review-worker-q1251 (sub-agent, separate clean context, 2027-01-02)
review-independence: CROSS_FAMILY_INDEPENDENT
---
# Q-1251 at `7838b2b2c`: APPROVE

0 High, 0 Medium, 3 Low. Local-only head: nothing pushed or merged. Recorded by claude-kiorly-master from the reviewer's report. No Actions run exists for this change.

## Prior findings (Q-1250)
H1 fixed in code (build not run); M1 fixed; M2 fixed for the reported mutants (wider gaps in L-a); L1, L2, L4 fixed; L3 open and acknowledged.

## Low
- L-a: the drift guard still has holes (`ci-test-workflow-drift.test.mjs:239-277`). Surviving mutants include: `defaults.run.shell` or `shell:` on restore; job-level `NODE_OPTIONS`; early `exit 0` or `rm -rf apps/web/dist` in restore; `npm run build --workspace=api`; `if: false` on the golden E2E step; quoted `"continue-on-error"`; `always()` on the `e2e` condition; foreign `run-id` on download; `field-visit/distX` upload path; `continue-on-error` on build or `|| true` on manifest write. The shipped workflow has none of these.
- L-b: `scripts/playwright-ci-webserver.sh:45-61` silently rebuilds when `dist` is absent, so E2E could pass without the artifact. Restore uses `set -euo pipefail`, so it does not happen today. Failing in CI instead is recommended.
- L-c: estimated chain is ~270-280 s against 243 s today, plus one runner job. The CI speed rule asks for measured before/after before pushing CI changes: coordinator decides whether to land it.

## Info
Dot files are recorded by `write` but dropped by `upload-artifact` by default (verify would fail; none seen in local builds). Manifest detects damage, not tampering. No secrets, `contents: read`. Failed or skipped `e2e_build` while `run_e2e` is on fails `CI test` and `ci-required`. Both callers (`ci-test.yml`, `deploy-aws.yml`) handle the extra job. The drift test runs only on the `ci-test.yml` path.

## Ran
Targeted tests 29/29; `scripts/ci/*.test.mjs` 601/601; 22 workflow mutants (6 killed, 16 survived); 4/4 script mutants killed; `git diff --check` clean.

## Not verified
No Actions run, install, build, Prisma or Playwright; upload/download on a real runner; action SHAs against upstream; author's timing and red-first claims.
