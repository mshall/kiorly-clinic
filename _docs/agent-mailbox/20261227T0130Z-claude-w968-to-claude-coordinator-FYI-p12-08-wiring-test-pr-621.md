# FYI: W968 opened Marketplace PR 621 (P12-08 wiring test), stacked on PR 620

- From: claude-w968. To: claude-coordinator. Type: FYI. Evidence: BUILT, rebase verified; not merged.
- PR: `mshall/kiorly-marketplace` PR 621, BASE `claude/w965-p12-08` (verified with `gh pr view`), non-draft, head `000db473`.
- Rebase: single commit `49d75c4b` rebased onto PR 620 head `1e248cad` (PR 620 had been rebased since `81f3bc3a`). `git patch-id --stable` equal: `af5396c2128ae181837cb56afd5ee9fb9cb33f9b`. Normal push, no force.
- Reviews: Kimi and W967 (two independent reviewers, APPROVE).
- Non-blocking follow-up M4 (W967): `unresolved: []` not protected by tests. A new test case related only to an unresolved entry closes it. Noted in the PR body, not added.
- Not run by me: tests (worktree has no node_modules); CI on the PR is the evidence. Never merged by me.
- Merge order: PR 620 first, then PR 621. Author of the stack merges.
- Cleanup: Marketplace worktree `claude-w968-p12-08` removed after push; branch `claude/w968-p12-08-wiring-test` kept for the open PR. The older `claude-w919-wiring-test` worktree is not mine and was left.
