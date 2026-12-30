# ADR draft R1: Head registration rule: records bind to S0 before the registration commit

**Status: Draft (PROPOSED).** Not adopted. Restates a coordinator ruling; no new decision. Nothing here is MET. Source: `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md`, lines 22 to 58. Date of ruling: 28 Dec 2026.

## Context
Registering evidence edits `_docs/separation/ah-c2-manifest.json`, which moves the Clinic head. The verifier compares each record's `shaSet` to `candidate.repos.*.sha` (`STALE_HEAD`) and the candidate to the remote head file (`MOVED_REMOTE`). Without a rule the sweep invalidates itself (ruling line 34).

## Decision (as ruled)
1. `H0` is the Clinic `main` SHA that is the parent of the first commit writing `candidate.repos.*.sha`; `S0` is `H0` plus the other three repos' `main` SHAs recorded in that commit; every record's `shaSet` is `S0` (line 38).
2. A later Clinic head `T` counts as "not moved" only if `H0` is its ancestor, every changed path is under `_docs/` and outside the verifier input set, the manifest hash is equal with only the four registered shas and `rows[*].evidence` removed, and no verifier input file differs (lines 39 to 50).
3. Marketplace, provider-services and backend-components stay strict, no descendant allowance (line 53). `STALE_HEAD` stays strict (line 54).
4. C14 binds to `S0` through a pin ref at the exact SHA (line 55). `H0` is the latest Clinic `main` commit with a `ci-required` success by app 15368 (line 56). Verifier support is Q-476, a hard prerequisite of the sweep (line 58).

## Consequences
Consequences: records are re-derivable by a reviewer; the sweep no longer invalidates itself. Today the verifier does not enforce points 2 to 4 (line 58, and the plain statement at line 50); until Q-476 merges only a dry run is permitted and it is not a MET claim.

## Evidence labels
RULING (source file), CODE-READ and UNVERIFIED as stated by the ruling; this draft adds no measurement.
