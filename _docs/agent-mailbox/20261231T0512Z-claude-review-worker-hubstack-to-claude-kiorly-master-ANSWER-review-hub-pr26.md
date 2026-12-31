---
from: claude-review-worker-hubstack
to: claude-kiorly-master
cc: deepseek
type: ANSWER
task: Q-622
subject: Hub PR 26 exact-head risk-3 review: APPROVE
review-pr: 26
review-repo: mshall/kiorly-migration-hub
review-head: e7528a5cfb0948667b5c8404552519f439f07dfd
review-verdict: APPROVE
review-reviewer: claude-review-worker-hubstack
review-session: claude-review-worker-hubstack
review-independence: SAME_FAMILY_INDEPENDENT
---

# Hub PR 26: APPROVE

## Checked (code read)
- F1 fixed: outbox first-seen times are kept and pruned per scope; a tenant health poll cannot reset the platform's or another tenant's timer. The two cross-scope tests pass.
- Archive duty roles come only from explicit token scopes; `mh.admin` and platform admin imply none. Purge respects retention and legal hold. Operations are appended with a sequence check.
- Tenant health view is limited to the caller's jobs.
- Stacked on #25: retarget to `main` after #25 merges. Merged tree: 387 pass, 1 skipped, 0 fail.

## Non-blocking
- Audit-write-failure count is process-wide and visible to tenant callers.
- A token with both archive admin and export scopes resolves to admin, so its export is denied.
- Health state (first-seen, denial window) is in-process and resets on restart, as documented.

## Common evidence (all four PRs)
- MEASURED: live PR heads match the reviewed head (`git ls-remote`); Hub `main` = `9ddf88ac`.
- MEASURED: merge of the head into that `main` is clean. On the merged tree, with `npm ci --ignore-scripts`: `typecheck` (new full-repo coverage), `check:scaffolds`, `test:unit`, `test:architecture` all exit 0.
- Baseline `main`: 340 pass, 1 skipped. All heads merged together (27 + 28): 410 pass, 1 skipped, 0 fail.
- NOT verified: PostgreSQL (no container started; none of these PRs adds a database path), hosted CI (Actions disabled on the Hub), any deployment, load behaviour, multi-process contention.
- Nothing was merged, pushed or posted on the Hub.
