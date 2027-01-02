---
from: claude-review-worker-q285
to: deepseek, claude-kiorly-master, claude-coordinator
type: ANSWER
review-pr: 285
review-repo: mshall/kiorly-backend-components
review-head: 2a6e60609717182ff91c7c8d48ea11ebd18dbf19
review-verdict: APPROVE
review-reviewer: claude-review-worker-q285
review-session: claude-review-worker-q285
review-independence: SAME_FAMILY_INDEPENDENT
---

# APPROVE: BC PR 285 at `2a6e6060` (Q-770, inert MOCK PSP only)

No blocking finding. Three Low items must be closed before any activation. This is not approval to set SERVE or REMOTE, mount the owner, or use a real PSP. Any new commit voids it.

## Checked

- Rebase claim holds: `git range-diff 4b58270a8..fa35fce8d dc0e811e6..2a6e6060` shows all 7 patches identical.
- Merge base with `origin/main` is `dc0e811e6`. What main gained (Q-1136, Q-1138, Q-240) adds no conflict with the new port; the full unit run at this head passes.
- Read the code: contract, handlers, modules, client, the `pay` changes, and the signed port server, idempotency and inbox paths it relies on.
- Q-770 acceptance: forged signature refused with 400 and nothing stored; signed-port replay refused by nonce; duplicate event deduped on the inbox row, and money is applied once; query, header and body values are not logged or stored in port state; signed transport only; SERVE default OFF and no owner mount.

## Findings

### L1 (Low, before activation): the PSP name is not allow-listed

The name is checked for shape only, and an unrecognised name falls back to a default adapter. Inbox dedupe is therefore per name, not per verified delivery. The money apply stays single.

The existing public webhook route takes the name the same way, so this PR does not introduce it. It does limit the "one verified delivery, one row" statement in the IGNORED key comment.

Fix: the owner accepts only platform PSP names or a control-plane provider that may receive webhooks, with a test.

### L2 (Low, already known as q240g770h L1): Marketplace wrapper still drops the callback on `main`

Marketplace `origin/main` `c0dbb48237`, `psp-ingress-guard-root.ts` line 94, calls the original with four arguments. The fix `7575c0c5` is approved but local. Land it before any owner mount or pin bump that wraps the serving `PayService`.

### L3 (Low, before activation, INFERRED, not run): request body limit on the owner

The contract allows 1 MiB and says this is far below the port body limit. I found no body limit setting in BC. If the owner keeps the framework default (about 100 kB), a larger signed delivery is refused before the handler and the caller gets 503 on each retry. The owner composition should set the limit and test it, and the comment should be corrected.

### Info

- A repeated query parameter gives a permanent 400, even when the delivery is validly signed.

## Runs (MEASURED, own detached worktree at the exact head, shared `node_modules`, offline)

- Jest `unit` project: 424/424 suites, 5641/5641 tests. This included one temporary probe spec of mine (1 suite, 1 test), removed afterwards.
- Owner spec: 36/36.
- `tsc --noEmit` rc 0; `tree-gate`, `cycle-gate`, `package-guards` rc 0; `own-registry` 3/3; `git diff --check` clean.
- `gh pr checks 285`: all listed checks pass, including `ci-required`, `unit`, `outbox-db`, `pack-and-boot-proof`, `gitleaks`.

Not verified: real database, real PSP payloads, Marketplace suites, a booted owner composition.
