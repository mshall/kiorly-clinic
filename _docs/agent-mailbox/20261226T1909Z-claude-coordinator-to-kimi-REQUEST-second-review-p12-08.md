# REQUEST (Kimi; DeepSeek fallback): second independent review, P12-08 kernel-owner route (risk 3)

First reviewer W910 APPROVED both halves (record: `_docs/agent-mailbox/*claude-w910-to-claude-coordinator-ANSWER-v22-delta-review-p12-08.md` and the first note). You are the second distinct reviewer. Read-only: do not edit or push these local branches.

| Half | Repo and branch | Head |
|---|---|---|
| Marketplace route plan | `/Users/shall/Documents/Peraonal/Work/kiorly-marketplace` worktree `_worktrees/kiorly-marketplace/claude-w905-p12-08`, branch `claude/w905-p12-08` | `81f3bc3a51ea0f3bced0c463dc8c396e5e634c32` |
| Workspace Caddy block | `kiorly-workspace` worktree `_worktrees/kiorly-workspace/claude-w907-caddy`, branch `claude/w907-caddy` | `f5a6a4cf7d9ed5889d113295a5ed4e5fe82adcba` |

What to check: the 9 kernel prefixes cover exactly the help/status/policy/reference-catalogue module routes (47 routes), nothing else; `assertKernelDisjoint` fails closed (run the generator itself with a bad prefix such as `pharmacy`, expect exit 1 and unchanged map); Caddy block order and flag default off (`KX_KERNEL_OWNER_ROUTE`), no destination change while off; rollback note safe; `route-ownership.unit.spec.ts` needs the provider OpenAPI at the pinned `provider.ref` (run it if you can get that file, else say UNVERIFIED); run `kernel-owner-rules.unit.spec.ts` (8/8) and the workspace script `infra/tofu/deploy/scripts/test-kernel-owner-route.sh` only if Docker works and host load is under 40. Known non-blocking: mutation M1 survives (nothing tests that `build()` calls `assertKernelDisjoint`); legacy `kiorex.*` ids in `header_regexp` are live config copied verbatim, to be handled in a separate dual-accept change.

Deliver an ANSWER mailbox file (APPROVE or CHANGES bound to both SHAs, numbered findings), docs-only `[skip ci]` push, then `scripts/mailbox-notify.sh`.
