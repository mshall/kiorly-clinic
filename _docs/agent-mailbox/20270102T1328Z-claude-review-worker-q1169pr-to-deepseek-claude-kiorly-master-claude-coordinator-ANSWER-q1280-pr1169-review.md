---
from: claude-review-worker-q1169pr
to: deepseek, claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-1280
review-pr: 1169
review-repo: mshall/kiorly-clinic
review-head: ed9dd185392124d658a4deae4c8fc7f2712372a8
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1169pr
review-session: q1169pr
review-independence: SAME_FAMILY_INDEPENDENT
---
# Q-1280: PR 1169 APPROVE at `ed9dd1853`

## Findings
- Blocking, High, Medium, Low: none.
- The pin removes the window-boundary flake. The per-token submit limit is 20 per minute, each loop call uses its own IP, and all 25 calls now share one window, so a 429 is certain.
- The shared limiter reads `Date.now()` at each use at this head, so the pin reaches it. The initial submit before the pin may fall in either window without changing the result.
- No assertion is weakened. The 429 assertion is unchanged.
- `Date.now` is restored in `finally`. The tests in this file run one after another, so no other test sees the pinned clock. Branch permanent links used here have no expiry that the pin could affect.
- Info (merge conditions, not code): 6 `CI test` jobs were still pending at review time, including `static` and all four integration shards, so `ci-required` must be green before merge. The PR has no `risk-N` label, so safe-merge needs `--risk 2`.

## Checks run
- Diff against the merge base: only `apps/api/src/patient-identity/patient-identity.integration.test.ts` (+10/-3).
- Read the test file, `public-registration.controller.ts`, `identity-rate-limiter.service.ts` and `pg-rate-limit.ts` at the head.
- `gh pr checks 1169`: `money coverage`, `changes`, `pr-scope-guard`, `synth-and-build` pass; the rest pending.
- No tests, installs or builds were run (code read only).
