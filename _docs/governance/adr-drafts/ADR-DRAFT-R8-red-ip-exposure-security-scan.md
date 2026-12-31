# ADR draft R8: Red ip-exposure and red scheduled security-scan

**Status: PROPOSED.** Not adopted. Restates a coordinator ruling; no new decision. Nothing here is MET. Source: `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md`, lines 219 to 232. Date of ruling: 28 Dec 2026.

## Context
Whether a red post-merge `ip-exposure` or a red scheduled `security-scan` counts against any criterion.

## Decision (as ruled)
1. Neither blocks C1 to C14 unless the criterion or the `ci-required` aggregate requires it. Both stay declared exclusions (R3) and are listed in the C15 non-claims; the ruling is re-read when the Q-464 and Q-442 readbacks exist (line 225).
2. `ip-exposure` must be green before the candidate head freeze, on the basis of V22.5-D1 and D2. This wording is the coordinator's application of D1 and D2; D2 does not literally contain "green before freeze" (line 226).
3. `security-scan` red does not block the freeze; findings go through Q-464 and Q-465 and no rule, threshold or advisory is suppressed or allowlisted to turn it green; any such change is coordinator or founder territory (line 227).
4. A fix after the freeze invalidates records only on an invalidating path (line 228).

## Consequences
Consequences: sequencing of the freeze and of Q-464, Q-465. Whether either is a required status check on GitHub is UNVERIFIED until Q-464 reads it and Q-442 reads back protection.

## Evidence labels
RULING; criteria text CODE-READ, required-check status UNVERIFIED. This draft adds no measurement.
