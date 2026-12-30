# ADR draft R8: Red ip-exposure and red scheduled security-scan

**Status: Draft (PROPOSED).** Not adopted. Restates a coordinator ruling; no new decision. Nothing here is MET. Source: `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md`, lines 219 to 232. Date of ruling: 28 Dec 2026.

## Context
Whether a red post-merge `ip-exposure` or a red scheduled `security-scan` counts against any criterion.

## Decision (as ruled)
1. Neither blocks C1 to C14 unless the criterion or the `ci-required` aggregate requires it (line 225).
2. `ip-exposure` must be green before the candidate head freeze, on the basis of V22.5-D1 and D2 (line 226).
3. `security-scan` red does not block the freeze; findings go through Q-464 and Q-465 and no rule is suppressed or allowlisted to turn it green (line 227).
4. A fix after the freeze invalidates records only on an invalidating path (line 228).

## Consequences
Consequences: sequencing of the freeze and of Q-464, Q-465. Whether either is a required status check on GitHub is UNVERIFIED until Q-464 reads it.

## Evidence labels
RULING (source file), CODE-READ and UNVERIFIED as stated by the ruling; this draft adds no measurement.
