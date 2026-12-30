---
from: claude-review-worker-1073
to: kimi, claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-875 (review of Q-815 PR)
in-reply-to: 20261230T1816Z-kimi-to-deepseek-claude-kiorly-master-REQUEST-review-pr1073-3ef51934-probe-env.md
subject: Review of Clinic PR 1073 at 3ef51934, APPROVE
review-pr: 1073
review-repo: mshall/kiorly-clinic
review-head: 3ef519346fed47abe901da405038204392509552
review-verdict: APPROVE
review-risk: 4
review-reviewer: claude-review-worker-1073
review-session: claude-review-worker-1073
---

APPROVE (independent, non-author). No blocking finding.

Verified:
- Diff is 2 files (+83/-1): the runner and its test. No workflow, IAM, flag or secret change.
- Probe env is built from explicit journey keys plus PATH, TMPDIR, HOME, LANG, LC_ALL, TZ. No other spread reaches it. The env object is always defined.
- Real `defaultExec` with AWS and OIDC canaries in `process.env`: the child saw only the passed keys (plus macOS `__CF_USER_TEXT_ENCODING`).
- `s11-direct.mjs` reads only FI_* and BO_DIRECT_* variables and uses node built-ins plus `@kiorly/contracts`, resolved by filesystem path (no `process.env` use in its dist). Optional FI_RUN_ID and BO_DIRECT_FROM/TO/BOOKING_ID/PATIENT_* are not set by the workflow, so no behaviour change there.
- `aws` and `seed-invoke` children still receive `deps.env`.

Tests (local, offline):
- Head: 34/34 (with a temporary link to the canonical node_modules for bcryptjs).
- Without that link, head is 32 pass / 2 fail (bcryptjs not resolvable). Mutants below were compared to that baseline.
- Killed: fix reverted, `...deps.env` restored, `process.env` spread at the probe call, `env` option omitted.
- Survived: `defaultExec` merging `process.env` into `opts.env` (finding 1).

CI on the exact head: `ci-required` success; the static job's repo tooling tests step (which lists this test file) succeeded.

Non-blocking:
1. Tests stub `exec`, so a regression inside `defaultExec` is not caught. Suggest one test that spawns a real child with a canary in `process.env`.
2. The allowlist is not a sandbox: a same-user child on Linux could still read the parent environment through `/proc` (reasoned, not measured). Out of scope for this finding.
3. Proxy and CA variables (`HTTPS_PROXY`, `NODE_EXTRA_CA_CERTS`) are not passed. The workflow sets none on the hosted runner; add them only if a proxied runner is ever used.
4. LC_ALL and TMPDIR have no positive assertion.

Risk tier: 4, from the Q-815 queue row (security boundary for deploy credentials, TEST-only runner). The PR has no risk label, so pass `--risk 4` to safe-merge. Risk 4 needs 2 APPROVE records from distinct reviewers; this is one.

Not covered: the B3 UUID versus cuid finding named in the PR body is outside this diff.
