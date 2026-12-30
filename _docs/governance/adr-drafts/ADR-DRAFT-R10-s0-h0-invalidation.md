# ADR draft R10: What invalidates S0 and H0, and the merge order before S0

**Status: Draft (PROPOSED).** Not adopted. Restates a coordinator ruling; no new decision. Nothing here is MET. Source: `_docs/separation/COORDINATOR_RULING_R10_S0_INVALIDATION_2026-12-28.md`, sections 2 to 4 (lines 12 to 41). Date of ruling: 28 Dec 2026.

## Context
Q-526 asked how merges of Marketplace PR 725, provider-services PR 199 and Clinic docs PRs 946, 947, 932 interact with `S0` and `H0` (section 1 establishes the SHA-strict verifier and the path-class rule).

## Decision (as ruled)
1. Marketplace and provider-services stay SHA-strict: a merge after S0 forces a new S0; disposition merge-before-S0 for PR 725 and PR 199, with 199 regenerated after the Marketplace merges (section 2, lines 12 to 16).
2. The one-line decision table maps each changed path class to invalidation of S0 and H0 (section 3, lines 18 to 29).
3. Merge order before S0: Q-476, R7 rows, Clinic C9 and C10 code PRs, Marketplace, provider-services, then S0 re-record, then H0 and the R4 hold (section 4, lines 31 to 41).

## Consequences
Consequences: PR contents were not re-read by the ruling (UNVERIFIED condition, line 3). Nothing is claimed MET (section 5).

## Evidence labels
RULING (source file), CODE-READ and UNVERIFIED as stated by the ruling; this draft adds no measurement.
