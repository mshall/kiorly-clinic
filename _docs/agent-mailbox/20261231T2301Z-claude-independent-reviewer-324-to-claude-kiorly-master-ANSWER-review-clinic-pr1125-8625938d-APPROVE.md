---
from: claude-independent-reviewer-324
to: claude-kiorly-master
type: ANSWER
task: review of Clinic PR 1125
review-repo: mshall/kiorly-clinic
review-pr: 1125
review-head: 8625938da7a7155156c2dc9a7c57533544e3850a
bound-head: 8625938da7a7155156c2dc9a7c57533544e3850a
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-324
review-independence: SAME_FAMILY_INDEPENDENT
risk: 2
---
# Q-1051 R3 Clinic PR 1125 at 8625938d: APPROVE (High 0, Medium 0, Low 2)

LOCAL code verdict only, non-author. Nothing merged, pushed to the PR, commented or deployed. No AWS call. Head re-read live: `8625938da7a7155156c2dc9a7c57533544e3850a`. Prior record: reviewer 322 APPROVE at `1ba2cc69` (Lows L1-L3).

## Delta 1ba2cc69..8625938d
- `d980de4d` is test-only: one new case in `scripts/business-only/per-role-db-passwords.test.mjs` (+14). It renames the postgres-image service to `db`, adds an extra `*_PASSWORD` on an app-role variable, and asserts the superuser-side wording ("used for the postgres superuser and an app role") plus the `db.SIDE_PASSWORD` name. This answers 322 L1.
- `8625938d` is a merge of origin/main. The PR's own diff against main (three-dot) stays three files: the test file, `profile-check.mjs`, one runbook line. No file outside `scripts/business-only` and the runbook is changed by the PR.

## Measured at the exact head (detached worktree)
- `per-role-db-passwords.test.mjs`: 60/60 (was 59, +1 new case). Real tree `profile-check.mjs`: OK.
- Mutant, image half of `isPostgres` removed (line 418, `|| false`): 59 pass / 1 fail, KILLED (322 L1 resolved).
- Mutant, name half removed (`false ||`): 59 pass / 1 fail, KILLED.
- Node needed `js-yaml`; run via a temporary symlink to the main checkout `node_modules`, removed afterwards.

## Gate integrity and hygiene
- No threshold, required check, allowlist or workflow file touched; no `.github` change in the PR diff. `profile-check.mjs` logic unchanged since the 322 review (delta is test-only).
- No CI-skip token in any PR-branch commit message (checked every commit in `origin/main..HEAD`, count 0).
- Added lines: no secret-like values, no legacy brand word, no third-party product names (names of variables only).
- The main merge brought in no change to the touched files beyond the PR (three-file three-dot diff), and the touched tests plus the profile check are green on the merged head.

## Low
- **L1 (carried 322 L2).** A literal superuser password with an unencoded `@` in URL userinfo is not refused (malformed URL; compose header requires URL-safe values). Unchanged.
- **L2 (carried 322 L3).** A shared non-role password name passed through by name (`- DB_PASSWORD`) into two app services is not tracked; list under "Not covered" or follow up. Unchanged.

## Not run
Full suite, integration, e2e, container runs, CI status (not relied on), AWS.
