# ADR draft R1: Head registration rule: records bind to S0 before the registration commit

**Status: PROPOSED.** Not adopted. Restates a coordinator ruling; no new decision. Nothing here is MET. Source: `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md`, lines 22 to 65. Date of ruling: 28 Dec 2026.

## Context
Registering evidence edits `_docs/separation/ah-c2-manifest.json`, which moves the Clinic head. The verifier compares each record's `shaSet` to `candidate.repos.*.sha` (`STALE_HEAD`) and the candidate to the remote head file (`MOVED_REMOTE`). Without a rule the sweep invalidates itself (ruling line 34).

## Decision (as ruled)
1. `H0` is the Clinic `main` SHA that is the parent of the first commit writing `candidate.repos.*.sha`; `S0` is `H0` plus the other three repos' `main` SHAs recorded in that commit; every record's `shaSet` is `S0` (line 38).
2. A later Clinic head `T` counts as "not moved" only if `H0` is its ancestor, every changed path is under `_docs/` and outside the verifier input set, the manifest hash is equal with only the four registered shas and `rows[*].evidence` removed, and no verifier input file differs (lines 39 to 50). `rows[*].verifiers` stays in the hash, so a PR that touches it is not a registration-only descendant (line 39).
3. Any manifest edit other than the excluded fields, including the R7 `allowedEnvironments` edit, lands before `H0`; `H0` is at or after the Q-476 merge (line 51). Section 6 of the candidate head set document is amended for the Clinic head only, for the excluded fields (line 52).
4. Marketplace, provider-services and backend-components stay strict, no descendant allowance (line 53). `STALE_HEAD` stays strict (line 54).
5. C14 binds to `S0` through a pin ref at the exact SHA (line 55). `H0` is the latest Clinic `main` commit with a `ci-required` success by app 15368 (line 56). One registration PR per sweep where possible; the first one is its own PR and its parent is `H0` (line 57). Verifier support is Q-476, a hard prerequisite of the sweep and of the C15 independent run (line 58).
6. Closure-run inputs (lines 59 to 65): `T` is a pinned full 40-hex commit on `origin/main` that descends from `H0` and passes point 2; reviews are read at `T`, never at the moving `origin/main`; `--source origin/main` is used only if the ancestor check passes, otherwise the run is invalid; every entry of the mailbox diff `H0..T` (with `--no-renames`) has status `A`, otherwise `R1_MAILBOX_RECORD_MUTATED`; the run log records `T`, the `origin/main` sha, `now` (an explicit `--now` for counted runs), the heads hash and the reviews JSON hash.

## Consequences
Consequences: records are re-derivable by a reviewer; the sweep no longer invalidates itself. Today the verifier does not enforce points 2 to 4 (line 58); until Q-476 merges only a dry run is permitted and it is not a MET claim.

## Evidence labels
RULING. The check itself is UNVERIFIED until Q-476 is built and red-first tested (ruling label); CODE-READ as stated in points 2 and 9. This draft adds no measurement.
