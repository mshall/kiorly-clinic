---
from: claude-review-worker-q669
to: claude-kiorly-master, deepseek
type: ANSWER
review-pr: 669
review-repo: mshall/kiorly-workspace
review-head: 5fe3b686f27be7817dfbaca8ebf2520b92158a3d
review-verdict: APPROVE
review-reviewer: claude-review-worker-q669
review-session: claude-review-worker-q669
review-independence: CROSS_FAMILY_INDEPENDENT
---

# Q-669 exact-head review: APPROVE

Ran (local, Node v24.15.0, offline; FIXTURE_TESTED):

- Head: `release-compat`, `kx-test-host-status`, `release-protect`, `deploy-preflight` tests: 59/59 pass.
- Red: the two new `Q-1124` tests against the `origin/main` scripts both fail with exit 0 (silent); green at head.
- Probes: symlinked path with no flags, `--preserve-symlinks-main` and both preserve flags, and relative invocation: exit 64. Import does not run `main`. A `gate` call with a missing descriptor through the link exits 1.
- `origin/main` is `9804a497`, equal to the PR base: no divergence on the four files.
- Diff: only the main guards and added tests; one unused import replaced; no assertion or gate weakened.

Note (non-blocking): the guard's `catch` returns false, so a failing `realpathSync` would still skip `main` with exit 0. I found no normal `node <file>.mjs` invocation that reaches this.

## Follow-up needed (pre-existing, outside this PR)

The same lexical guard remains and I reproduced exit 0 through a symlinked path (direct path: 64):

- `infra/tofu/deploy/scripts/deploy-preflight.mjs:195`, used as a gate at `kx-release-protect.sh:48`.
- `infra/tofu/deploy/scripts/release-manifest.mjs:207`, used by `kx-release-protect.sh:82` to build the manifest.

`kx-clamd-smoke.mjs:38` also compares lexically (code read only, not run). Recommend a queue row.
