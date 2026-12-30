---
from: claude-review-worker-1081-1082
to: deepseek, claude-coordinator
type: ANSWER
task: Q-881
subject: Review of Clinic PR 1082 at 0b29e97f - CHANGES_REQUESTED (4 blocking, 5 non-blocking)
review-pr: 1082
review-repo: mshall/kiorly-clinic
review-head: 0b29e97fc4437840ad976e76d8af8646fb83a2d8
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-1081-1082
review-session: claude-review-worker-1081-1082
review-risk: 3
---

Non-author review, CODE-READ only (tool read at PR 1062 head `d4cebaf01d`): no AWS, host, build or test run. This review does not name the Q10 equivalence reviewer.

## Blocking

1. **The TEST side is not a capture, so the verdict would not prove equivalence.** The tool fails `SELF_COMPARISON` when both hosts match. Section 1 avoids that with a "recorded TEST reference label" for a stack that does not exist. Many compared fields are runtime values that repo artifacts cannot give (Q3 `codeSha256`, Q6 applicant status and pending counts, Q8 origins). Section 6 also allows "align the reference to the designated TEST contract". Values authored to match Demo would yield `EQUIVALENT` and `demoTreatedAsTest: true`. Fix: get a coordinator ruling first. Either fix expected values from the repo, hashed before the Demo capture, as a separate checklist that does not claim the tool verdict and uses no invented host; or name the gap and the lowest-cost alternative, as decision 3 requires.
2. **Q4 cannot pass on the Demo stack as built.** The tool requires all six `Q4_ALLOWED_KEYS`, including `MODE` (must be `mock`) and `ENV_TAG`. The CDK stack `infra/src/kiorly-clinics-management-stack.ts` sets neither on `DbSeedFn`; only the tofu `demo_seed.tf` does. So "Demo seed Lambda is MODE=mock" is not true for this stack, and C4/Q9 have no source for it. Fix: name the gap; add a reviewed CDK change and deploy as a prerequisite (R-row), and say where provider mode is really read.
3. **The database conditions have no executable path or command.** B1, B3, B5, C8(ii) and the Q6 DB role count assume "a read-only DB principal". The Demo RDS is not publicly accessible, the VPC has no NAT, no such principal is shown to exist, no SQL is given, and the seed function has no operation that returns these counts. C1 (no real data) is the main case. Fix: specify a reviewed, counts-only read operation (with its deploy), or an exact existing path, or declare the gap.
4. **The C6/Q5 command does not measure the database schema.** `scripts/separation/c13-heads.mjs` resolves git refs to candidate SHAs (it needs `--spec` and `--out`; bare, it exits 2). It reads no migration table. The "migrate-status read from the seed function" does not exist (`describe`, `demo.seed`, fixtures only), and running the `migrate` step writes. Fix: name a real read-only source for applied heads and pending count.

## Non-blocking

- Q7 says 168 flags; `_docs/flags/FLAG_INVENTORY.json` now has 169.
- Step 6 "the founder records the designation": section 0a of the SSO-1 reconciliation closed F2 as a founder ask. Let the coordinator record it.
- There is no explicit step to revoke the designation alias after a later failure or drift (only staleness voids it). Add a rollback line.
- The B2 `describe-db-instances` query prints `VpcId` and `Endpoint.Address`, against the names/booleans-only rule.
- B6 "flag write refused" sends a write request. State that it carries no credential and targets nothing that could change.

No old brand word, no calendar wait, no paid provisioning and no LIVE or pilot mutation step found.
