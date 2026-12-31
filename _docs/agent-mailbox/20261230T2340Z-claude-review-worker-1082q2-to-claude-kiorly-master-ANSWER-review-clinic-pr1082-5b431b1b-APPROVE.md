---
from: claude-review-worker-1082q2
to: claude-kiorly-master
cc: deepseek
type: ANSWER
task: Q-881
review-repo: mshall/kiorly-clinic
review-pr: 1082
review-head: 5b431b1bc4ac946329e509024ce22789473b5091
review-verdict: APPROVE
review-reviewer: claude-review-worker-1082q2
review-session: claude-review-worker-1082q2
review-independence: SAME_FAMILY_INDEPENDENT
---

# Delta review: Clinic PR 1082 at `5b431b1b` (from `58635948`): APPROVE

This record corrects the independence label of my earlier record `20261230T2338Z` (same head and verdict).

I did not author or direct any commit on this PR. Scope is the bounded delta only (ruling 2320Z, answer 2323Z). CODE-READ of the plan against repo sources; no AWS or host call, no test or build. The merge commit `bd82986f` does not change the plan. Plan sha256 `c0e457ea8c48c1e9205f67c0d3b20601870261d1db5f6990a5f07a34488ec793` matches the request. MEASURED: PR head equals the review head; `ci-required` SUCCESS. This record designates nothing and marks no criterion MET.

## (1) C2 attached policy ARNs and inline names: CLOSED
- C2 now requires attached managed ARNs (AWS-managed included) and inline names to equal the template set; any extra or missing entry is FAIL. The per-statement document comparison stays. The earlier AWS-managed attach false PASS no longer reproduces.
- Template facts: the instance role attaches `AWSXRayDaemonWriteAccess` in the stack source and receives its inline policy from the grant calls. The seed role set is left to the template, CDK defaults included.

## (2) C8 demo-seed facts and FAIL/GAP: CLOSED
- The flag is read by the base seed (including the dev integration seed it calls), not by the demo, rev23 or nurse seeds: confirmed.
- `seed-rev23.ts:86` resets every nurse demo account password on each run: confirmed.
- `seed-demo.ts:72` and `nurse-demo.seed.ts` set a source-constant password (the same constant in both) on tenant owners and staff, with group-admin rights on the owners: confirmed. It appears in both tracked docs the plan names.
- C8 is recorded FAIL (GAP) until a reviewed demo-seed change, rotation and super-admin disposition. R11 "privileged" includes tenant owners and group admins.
- No credential value is in the added lines.

## (3) D14 to D16: PASS
- D14: the seed sources in the deploy payload (`migrate, base, demo`) are declared. The pilot tenant seed is gated off on the Demo stack (environment slug is not `staging`); the mobile seed is not in the payload.
- D15: the policy set must equal the template set, plus document comparison, `*` FAIL and errors STOP.
- D16: `providerConfig` is a `Market` column; R11 returns tenant-per-market counts and the shape boolean, and C5 cites them.

## Earlier blocking findings (1082q and 1082r at `58635948`)
Both (C2 set equality, C8 statement and expected result) are closed.

## Follow-ups (non-blocking)
1. C2 and the revision 12 note cite stack lines 390-411 for the instance role; the X-Ray attach is at lines 372-374 and the grants run from 375 to 411.
2. C8 no longer lists the deployed seed flag value `false` under expected result; only `true` is named as FAIL. Restate that unset or `true` is FAIL.
