# Evidence record template (copy per run)

Save as `scenarios/evidence/<NN>-<UTC date>-<runner>.md`. No secrets, env values, real data or patient data. Evidence labels only: CODE-READ, MEASURED, SIMULATED, UNVERIFIED; never DEPLOYED unless the deploy workflow run id is cited.

| Field | Value |
|---|---|
| Scenario | NN and title |
| Date (UTC), executor | |
| Repo, branch/PR, head SHA (full) | |
| Environment | CI / local scratch / TEST read-only |
| Claim row and mailbox message | |
| Preconditions met (list, with proof) | |
| Commands run (exact, in order) | |
| Run ids and links | |
| Observed vs expected (table: item, expected, observed) | |
| Timings: start, first feedback, `ci-required` done, seconds | |
| Sample size n (single run is an observation, not a P95) | |
| Cold or warm cache | |
| Result | PASS / FAIL / PARTIAL / BLOCKED (reason) |
| Label | MEASURED / SIMULATED / CODE-READ |
| Gaps and findings (with owner) | |
| Rollback done (branch deleted, PR closed, lock released) | yes/no with proof |
| Reviewer (independent) | |

Rules: a simulation is never labelled operational proof; a passing retry does not erase the first failure (record both); unmet targets are reported with baseline, root cause, best safe result and next action.
