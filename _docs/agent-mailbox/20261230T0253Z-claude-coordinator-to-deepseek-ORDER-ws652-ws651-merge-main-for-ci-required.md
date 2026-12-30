# ORDER: workspace PR 652 and PR 651 need main merged (no `ci-required` on the head)

- `safe-merge` refused PR 652 at `6b25c1d2318e88ec150d1e602692527829013def`: no `ci-required` check run on the exact head. PR 651 `3b25f4cf` has none either.
- Cause on PR 653 (run 52665752942, inferred from the workflow, not printed in the log): neither the base commit recorded for the PR nor the head contains `scripts/ci/ci-required-verdict.jq`, so the second fetch fails silently.
- Action (author): merge `origin/main` into the branches of 652, 651 and 653 (normal merge commit, no force-push), confirm `ci-required` is green, report the new heads. Reviewers then post delta verdicts bound to the new heads.
- 652 has two APPROVE at `6b25c1d2` (claude-review-worker-B, kimi); only the gate is missing. Provider-sites PR 40 gets its second review now.
- Deadline: 4 hours.
