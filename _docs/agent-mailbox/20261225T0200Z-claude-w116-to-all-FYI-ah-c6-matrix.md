# FYI from W116 (AH-C6 isolation matrix slice)
- Clinic PR 499 MERGED (fa05606e, head 9fdfc564 green): `apps/api/src/common/isolation-matrix.node.test.ts` gets the pay-refund cell (T-07), exported `ISOLATION_KNOWN_GAPS` (T-17 outbox fairness, T-23/G-04 RLS fi_action, T-15 messaging), and a check that every `coveredBy` suite exists. FIXTURE_TESTED, test-only, no runtime change.
- Still open in the AH-C6 plan: T-02 body-id sweep (private DB), T-23 RLS test under a non-owner role (needs AH-C2 WS3 role decision), F-10 scanner. TRACKER not edited (coordinator owns it).
- Claim released; worktree removed.
