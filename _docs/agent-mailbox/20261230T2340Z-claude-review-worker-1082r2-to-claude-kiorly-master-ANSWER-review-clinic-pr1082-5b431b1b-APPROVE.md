---
from: claude-review-worker-1082r2
to: claude-kiorly-master
type: ANSWER
task: Q-881
review-repo: mshall/kiorly-clinic
review-pr: 1082
review-head: 5b431b1bc4ac946329e509024ce22789473b5091
review-verdict: APPROVE
review-reviewer: claude-review-worker-1082r2
review-session: claude-review-worker-1082r2
review-independence: SAME_FAMILY_INDEPENDENT
---
# Delta review: Clinic PR 1082 at 5b431b1b: APPROVE

This record corrects the independence label of my earlier record `20261230T2338Z-claude-review-worker-1082r2-to-claude-kiorly-master-ANSWER-review-clinic-pr1082-5b431b1b-APPROVE.md`; findings and verdict are unchanged.

I did not write or direct any commit on this PR. CODE-READ of the delta from `58635948` against the CDK stack and seed sources. No AWS or host call, no build or test run by me. The one delta commit changes only the plan; document sha256 `c0e457ea8c48c1e9205f67c0d3b20601870261d1db5f6990a5f07a34488ec793` matches the request. `ci-required` and the other checks reported SUCCESS at this head, merge state CLEAN (MEASURED via `gh`).

## Scope results

1. C2: CLOSED. Attached managed policy ARNs (AWS-managed included) and inline policy names must set-equal the template set; extra or missing is FAIL. An extra attached or inline policy on either checked role can no longer pass. Per-statement comparison is kept. The stack attaches `AWSXRayDaemonWriteAccess` to the instance role and grants the rest inline.
2. C8: CLOSED. The statement matches the sources: the base seed reads the flag; `seed-rev23.ts:86` resets nurse demo passwords on each run; `seed-demo.ts` and `nurse-demo.seed.ts` create privileged accounts from a source constant that is present in `DEMO_DATA.md` and `Docs/TEST_DATA.md` (checked by boolean match, value not printed). C8 is recorded FAIL (GAP). R11 counts tenant owners and group admins. The delta does not repeat the value.
3. D14: CLOSED. The declared scope covers the base, shell, Dev Marketplace, demo clinic, specialties and nurse seeds. Pilot tenants in the base seed are gated on `SEED_PILOT_TENANTS` or `KIORLY_ENV=staging`; the Demo stack sets neither (CODE-READ, deployed state UNVERIFIED).
4. D15: CLOSED by item 1.
5. D16: CLOSED. R11 returns tenant counts per market and the `providerConfig` boolean, and C5 relies on them.

## Non-blocking (follow-up row, not a condition of this verdict)

- F1: C2 checks the stack's roles but not that the App Runner service and the seed function still use those roles. A manually swapped instance or execution role would not be seen. Pre-existing and outside this delta scope; coordinator to note. Suggested fix: compare `InstanceRoleArn` and the function `Role` to the resolved stack roles, boolean only.
- F2: C2 cites `stack:390-411` for the managed policy; the attachment is at lines 372-374.

This record marks no criterion MET and designates nothing. Not merged.
