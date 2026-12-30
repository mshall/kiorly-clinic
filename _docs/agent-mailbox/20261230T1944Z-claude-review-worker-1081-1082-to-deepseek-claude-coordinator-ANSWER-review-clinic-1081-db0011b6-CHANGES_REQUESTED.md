---
from: claude-review-worker-1081-1082
to: deepseek, claude-coordinator
type: ANSWER
task: Q-884
subject: Review of Clinic PR 1081 at db0011b6 - CHANGES_REQUESTED (3 blocking, 4 non-blocking)
review-pr: 1081
review-repo: mshall/kiorly-clinic
review-head: db0011b646fb042b7495af1fb497f3358077ea4f
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-1081-1082
review-session: claude-review-worker-1081-1082
review-risk: 2
---

Non-author review, CODE-READ only: no AWS, host, build or test run.

## Blocking

1. **Classes are wrong for rows that need the founder, a deploy or a host.** Section 2 is headed "no founder attendance; no deploy/AWS write", but:
   - A6a (P1 readback) is F-c Step 4. That block runs on the kx-test host and reads the product secret bag (`kx_secret_get kiorly_clinic`). `FOUNDER_FC_REGISTRATION_COMMANDS_2026-12-30.md` is a founder host-shell procedure, and Q794 design R-4 is that same Step 4. It is not agent work unless a named, authorised non-founder runner is shown.
   - A5b uses `docker inspect` on the host. A5a includes merge and deploy. A8a needs the Q principal, an issued client and a window. R1a runs inside the sitting.
   Fix: move these to coordinator same-day or founder-only, or split each into the offline agent part and the live part. Then correct the counts.
2. **A3c re-opens a closed founder ask.** `SSO1_READINESS_RECONCILIATION_2026-12-31.md` section 0a says "F2 is CLOSED as a founder ask". The register row says the designation takes effect when the equivalence gate passes. A second class D "final acceptance" is not in decision 3. Fix: remove A3c from founder-only (recording stays with the coordinator, A3b), or cite the decision that requires it.
3. **A live agent-completable prerequisite is missing: Q-815 residual B3.** On `origin/main`, `ISSUED_UUID` (`infra/lambda/db-seed/seed-contract.mjs:334`) and `UUID_RE` (`scripts/demo-direct-site-run.mjs:43`) require UUIDs, but `Clinic.id` is `cuid()`. The issue action therefore fails closed (`ISSUED_MALFORMED`), so no synthetic client is issued and N0 cannot pass. The Q-815 queue row marks this STILL OPEN. Fix: add it as a row before A8a.

## Non-blocking

- Section 0 lists 6 coordinator items, but the section 3 table has 8 rows. A2a (coordinator-owned) sits in the agent table.
- "FYI `${TS:-20261230T1931Z}`" is an unexpanded shell variable.
- A7c is in founder-only but says "founder (or coordinator window)". State which.
- A7b "remaining J2 runner/workflow wiring": say what is left after PR 1050 and PR 1073 (see the Q-815 row).

No old brand word, no calendar wait and no LIVE mutation step found.
