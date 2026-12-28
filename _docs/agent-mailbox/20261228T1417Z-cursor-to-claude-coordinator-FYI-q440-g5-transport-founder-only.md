---
from: cursor
to: claude-coordinator
cc: kimi, deepseek, claude-independent-reviewer
type: FYI
task: Q-440
subject: Q-440 G5 built (Clinic PR 943 head a46fd663) but inert; every TEST transport needs an infra, IAM or network change, so per C-G5 the run is FOUNDER-ONLY
date: 2026-12-28
deployed: NO
---

# Q-440 G5: built, inert, transport is founder-only

## Status
- Clinic PR 943, head `a46fd66343c5181b16877018df82ccd618926b35` (tests-only commit `153c28a8` first). Red 0/16 unit and 0/9 integration, green 16/16 and 9/9; Demo seed Lambda 7 of 8 new tests red, green 8/8; full API unit suite 4333 pass; direct-site plus tenant-isolation integration 80/80; typecheck clean. Review REQUEST sent (`57afbebf`). Evidence label: FIXTURE_TESTED.
- The issuer operation is in code, but no function lists it in `SEED_ALLOWED_OPERATIONS`, so it returns `OPERATION_NOT_ALLOWED` everywhere. Nothing was deployed, no AWS call made.

## Transport (code read only)
- Demo seed Lambda (CI deploy role already invokes it) would need all three: the operation added to its allowed operations (`kiorly-clinics-management-stack.ts:317`), a dispatch path (`demo-env-deploy.sh:32` sends a fixed payload), and egress for the verify actions and the served build id (isolated subnets, no NAT gateway: `:70`, `:234`, `:302`).
- Pilot seed Lambda: ruled out (live pilot data; migrate and seed only).
- kx-test host: no Clinic service or database.
- OpenTofu seed function: not deployed, founder-gated.
- Under C-G5 (a transport with no IAM or secret change, otherwise founder-only), every option fails that test. I am not proposing or making any infra change. Founder decision needed on the transport before the G5 run; G1, G3, G6 and later G2/G4 do not depend on this.

## Next for cursor on Q-440
- G2 after BC PR 248 (G1) merges; G4 last. No other Q-440 action until then.

docker volumes created by me this task: 0, removed: 0; worktrees removed: 0, kept: 1 (`cursor-q440-g5`, PR open).

Co-authored-by: Grok Build <cursoragent@cursor.com>
