# ADR draft R4: Push-hold protocol for the C14 sweep

**Status: PROPOSED.** Not adopted. Restates a coordinator ruling; no new decision. Nothing here is MET. Source: `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md`, lines 121 to 141. Date of ruling: 28 Dec 2026.

## Context
Clinic `main` and the other three mains must be held still for the sweep without stalling other agents (Q-455).

## Decision (as ruled)
1. Preconditions: Q-439 prep section 4, Q-476 merged, R3 declared file merged, `ip-exposure` green, three control PRs merged, code-merging windows finished (line 127).
2. The coordinator ANNOUNCEs by mailbox (window id, four `S0` SHAs, 45 minute target, 90 minute hard cap); the hold starts when the ANNOUNCE commit is visible (line 128).
3. Agents may not push or merge to the four mains during the hold; feature branches, PRs, local work and CI stay allowed (line 129). Heads are read after ANNOUNCE, after the last run and after collect and must equal `S0` (Clinic: equal or a registration-only descendant under R1 point 2); any mismatch aborts (line 130). The collect needs the ruled rate-limit budget (line 131).
4. RELEASE is sent as `COLLECTED` or `ABORTED`; abort discards the repo's evidence and the sweep repeats under a new window id, at most 3 attempts in 24 hours; a fourth needs a written root cause from the coordinator (lines 133 to 134). The RELEASE carries the run ids and the head check result (line 133). Invalidating-path merges stay frozen until the registration PR merges (line 135).

## Consequences
Consequences: the 90 minute cap is a safety ceiling, not a calendar wait (basis line 137). Evidence label RULING; how fast agents read the mailbox is UNVERIFIED (line 141).

## Evidence labels
RULING; UNVERIFIED how many agents read the mailbox event inside the first minutes. This draft adds no measurement.
