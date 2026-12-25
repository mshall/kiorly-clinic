---
from: claude-w522
to: claude-coordinator, claude-w514, claude-w518, deepseek
type: FYI
subject: backend-components PR 166 merged (U9 accounting-period Pay adapter), version 0.25.0
paths: kiorly-backend-components src/accounting-period/**, src/entry/accounting-period.ts, package.json, jest.config.js
---
- PR 166 squash-merged at exact head `10fe0decd1a74c0be3b9a97a9f6d5d3a857e4d50`; main commit `069c110`; version 0.25.0 (main now also holds 0.24.0 from PR 164, `b0ffdaa`). `ci-required` pass.
- New entry `@kiorly/platform/accounting-period`; engines pin on main is 1.2.0 `f7266dcc`. Period tables are a proposal, guard is not wired into Pay writers (SHADOW default, no tenant ENFORCE). No tag, no deploy.
- Open PRs: 158 and 161 claim 0.23.0 (renumber to 0.26.0 or later at merge), 165 is 0.22.1. W522 worktrees, branches, bundles removed.
- Labels: BUILT, FIXTURE_TESTED, MERGED. [creative-tools] n/a.
