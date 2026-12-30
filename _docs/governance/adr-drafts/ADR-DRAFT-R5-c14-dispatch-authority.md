# ADR draft R5: C14 dispatch authority: V22.5-D8 governs for one workflow

**Status: Draft (PROPOSED).** Not adopted. Restates a coordinator ruling; no new decision. Nothing here is MET. Source: `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md`, lines 143 to 164. Date of ruling: 28 Dec 2026.

## Context
Ruling `20261228T0800Z` item 1 said no `workflow_dispatch` is authorised; founder decision V22.5-D8 (`_docs/governance/FOUNDER_DIRECTIVE_V22_5_DECISION_RESOLUTION_2026-12-28.md`) delegates the negative-control dispatch to the coordinator (ruling lines 143 to 147).

## Decision (as ruled)
V22.5-D8 governs and supersedes item 1 for this one purpose only, under all conditions: only `c14-negative-control.yml` in the four repos; read-only, no secret, no environment, no deploy; synthetic fixtures; bound to the exact `S0`; both a negative and a positive control recorded; inside the 72 hour window and under the R4 hold; delegation cited in the run note; the dispatch author is not a verifier and two verifier records are required (lines 149 to 158).

## Consequences
Consequences: `negative_controls_not_red` can reach 0 honestly; does not mark C14 MET. A token-scope 403 or any MFA or protected-setting step is not ruled here (F3). No control run exists yet (UNVERIFIED).

## Evidence labels
RULING (source file), CODE-READ and UNVERIFIED as stated by the ruling; this draft adds no measurement.
