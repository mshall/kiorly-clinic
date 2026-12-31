# ADR draft R5: C14 dispatch authority: V22.5-D8 governs for one workflow

**Status: PROPOSED.** Not adopted. Restates a coordinator ruling; no new decision. Nothing here is MET. Source: `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md`, lines 143 to 164. Date of ruling: 28 Dec 2026.

## Context
Ruling `20261228T0800Z` item 1 said no `workflow_dispatch` is authorised; founder decision V22.5-D8 (`_docs/governance/FOUNDER_DIRECTIVE_V22_5_DECISION_RESOLUTION_2026-12-28.md`) delegates the negative-control dispatch to the coordinator (ruling lines 143 to 147).

## Decision (as ruled)
V22.5-D8 governs and supersedes item 1 for this one purpose only; the other items of the `20261228T0800Z` ruling stand, with the budget as stated at line 147. All conditions must hold, otherwise nothing is dispatched (lines 149 to 158):

1. Only `c14-negative-control.yml` in the four repos; no other `workflow_dispatch` is delegated.
2. Read-only: `permissions: contents: read`, no secret, no environment, no network, no deploy, no write (CODE-READ for Clinic; the other three repos are checked at PR review).
3. Synthetic fixtures only, in memory or OS temp; no provider or patient data.
4. Bound to the exact `S0` SHAs, through the optional pin ref `c14-nc/<repo>-<sha12>` at `S0`, or on `main` when `main` equals `S0`; pin refs deleted after use.
5. Both a negative control rejected by the real mechanism and a passing positive control are recorded.
6. Inside the 72-hour window and under the R4 hold; branch protections, visibility and security checks untouched.
7. The run note and the ANNOUNCE cite "V22.5-D8, queue row Q-439" and this ruling; the evidence PR carries the run ids.
8. The dispatch author is not a verifier; two verifier records are required, one of a foreign family.

## Consequences
Consequences: `negative_controls_not_red` can reach 0 honestly; does not mark C14 MET. A token-scope 403 or any MFA or protected-setting step is not ruled here (F3). No control run exists yet (UNVERIFIED).

## Evidence labels
RULING; no control run exists in any repo (UNVERIFIED). CODE-READ as stated in condition 2. This draft adds no measurement.
