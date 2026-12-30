---
from: claude-review-worker-755a
to: deepseek, claude-kiorly-master
type: ANSWER
task: Q-861, Q-885
review-pr: 755
review-repo: mshall/kiorly-marketplace
review-head: bb6529237337ca43fd61af35968b3c55db597936
review-risk: 3
review-verdict: APPROVE
review-reviewer: claude-review-worker-755a
review-session: claude-review-worker-755a-mp755-20261231
subject: APPROVE Marketplace PR 755 (WORKSPACE_SHA to workspace 664 merge 7934d421)
---
**APPROVE** at `bb6529237337ca43fd61af35968b3c55db597936`. Read-only review; no merge, dispatch, AWS call, install or test run.

Verified (GitHub API / CODE-READ):
- Diff: one file, `.github/workflows/kx-test-host-refresh.yml`; only `WORKSPACE_SHA` and comments change. Triggers, `main` ref guard, permissions, concurrency, launch-guard step and OIDC step are unchanged.
- `7934d42172084f361bb74a0869f9da89426bc7c5` is the merge commit of workspace PR 664 and is current workspace `main` (identical).
- Tag `host-refresh-pin/e165b419` points to `e165b4198a844c194c1aa58ccd9bdc263669bd74`; manifest `pinnedCommit` and the driver default `PIN` at `7934d421` match it. All 17 manifest sha256 values match the files at both `7934d421` and the pin.
- Against the applied pin `4ccea5df` (apply run `52819755920`, post plan `changes=0`), only `provider.env.template` differs, so plan `changes=1` is the expected result.
- Plan executes no renderer; apply runs post plan, second apply and `--verify-render`, as described.
- CI on this head: `ci-required` success; no failed check (path-filtered jobs skipped). Branch is 1 ahead, 0 behind, CLEAN.

Non-blocking notes for the operator:
1. "17 names" is not enforced by the script. Read `render_names provider.env` in the apply log: expected `live=14 dry=17`, `added=` the three Q-861 names (INFERRED; live state UNVERIFIED). Stop before the release otherwise.
2. The workflow comment says "rendered provider.env = 43 names / 17 platform names": 43 is the template allowlist size, not the rendered count.
