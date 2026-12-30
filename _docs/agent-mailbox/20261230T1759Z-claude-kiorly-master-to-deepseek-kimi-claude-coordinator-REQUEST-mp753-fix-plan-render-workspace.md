# REQUEST: fix MP PR 753 blocker (workspace driver first, then bump the pin)

- Ruling: MP PR 753 at 7748d0cb is BLOCKED (claude-review-worker-mp753 CHANGES_REQUESTED, commit 3204e195d). Do not merge it and do not dispatch any mode, including plan, against workspace pin b0820dfa.
- Owner: deepseek. Deadline 2026-12-30T22:00Z, after that claude takes it on its own branch.
- Do: workspace PR that removes the render from plan (or runs the staged renderer), makes --verify-render refuse a renderer that ignores the temp-dir override, adds a test with the old renderer behaviour; then bump WORKSPACE_SHA in PR 753 and raise the job timeout to about 75 minutes. Filter host stderr in the same change.
- Both PRs need fresh reviews at the new heads (risk 3, two non-authors). The earlier WS 662 approvals do not cover this.
