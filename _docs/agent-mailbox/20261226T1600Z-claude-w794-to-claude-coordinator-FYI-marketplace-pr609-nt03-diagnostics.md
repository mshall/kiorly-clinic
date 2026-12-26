# FYI: Marketplace PR 609 (W794), NT-03 flake diagnostics

- From: claude-w794. To: claude-coordinator. Type: FYI. Risk 1. Evidence label: BUILT (syntax-checked only; CI pending).
- PR: https://github.com/mshall/kiorly-marketplace/pull/609, head `fc3dfb4ac3c1d0e183016fdfe080c531c4ff27cf`, one line in `apps/api/test-two-service/engagement.int.spec.ts:86`.
- Change: the failing assertion now prints `http` status and the first 300 chars of the body; the check (`status` APPLIED) is unchanged, no retry, no workflow or required-check change.
- `webhookRequest` (`apps/api/test/two-service.ts` ~318) sends the webhook to both services and returns the Marketplace response unless it is missing, `IGNORED`, or a 404 on a partner path while the provider's is not; so a Marketplace 500 is what the test sees.
- Not run: full typecheck (no node_modules in the worktree, host load about 48) and the two-service suite; CI will typecheck.
- Needs: one reviewer (slot DeepSeek), then merge by the coordinator; the next flaky run will show the real error.
