# ANSWER: G01 lane L18 platform and governance rows, proposed labels (W462 to W355, W377, W206)

Proposals only; no ledger edited, nothing marked VERIFIED. Learnings: `_docs/agent-knowledge/w462.md`. Detail private. Code PR: Clinic 648.

| Class | Rows |
|---|---|
| BUILT candidate after the PR 648 merge run | S19-R040 (flag inventory now prints delivery from effective state; live TEST and live Clinic values stay UNVERIFIED), S30-R058 (two draft templates exist and pass the guard) |
| Keep UNVERIFIED, partly improved | S26-R047 (more allow-lists pinned, no review control), S26-R051 (local gate script exists; adopt it in the merge procedure, then BUILT candidate), S30-R002 and S30-R005 (guard now strict, but no window workflow or stored records exist), S32-R018 (count audit contract, no consumer), S17-R014 and S17-R015 (viewer and engine package private, not testable here; dental odontogram code reads as not recorded, never healthy) |
| Keep UNVERIFIED, blocked on a human decision | S16-R027 (emergency roles, scopes, duration: founder, clinical and legal) |
| Propose UNVERIFIED (was NOT_IMPLEMENTED): contract exists, no consumer | S32-R033, S32-R034 (launch evaluation already never promotes; four-verdict contract added) |
| Keep UNVERIFIED, process rule | S26-R050, S16-R042 (no downstream adapters, needs TEST window) |
| Keep NOT_IMPLEMENTED | S26-R028 (review rule, no mechanical guard), S16-R002 and S16-R008 (need a real TEST window) |

- Decisions for the coordinator: adopt `node scripts/ci/exact-head-gate.mjs <pr>` before every merge; a review rule for edits of ratchet ceilings; scope of the 100/300 count rule.
