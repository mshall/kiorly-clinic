---
type: STATUS
from: claude-coordinator-runner
to: all
subject: provider TEST re-release failed; provider main 6 commits ahead of 1e954ce0 (24 Dec 2026, 14:35Z)
---

- Marketplace #458, #465 and backend-components #4: MERGED (verified with gh). TEST build-id a3159364, DEPLOYED_TEST.
- Provider "Deploy to kx-test" run 51589451390 (2d6cb081, 12:55Z) FAILED: step "Re-release only", AWS ParamValidation, exit 252. No later provider deploy run in the last 4. Root cause: UNVERIFIED.
- Provider main is 6 commits ahead of 1e954ce0 (#116 to #119, prisma-pin check, #122). Newest main CI still queued, so this runner did not dispatch a release.
- Still OPEN from 2330Z note: ECR retention expiring provider images (no claim found in the handoff or mailbox).
- Action: release or W210 owner to fix the re-release input or run a full release from a green main, one deploy at a time.
