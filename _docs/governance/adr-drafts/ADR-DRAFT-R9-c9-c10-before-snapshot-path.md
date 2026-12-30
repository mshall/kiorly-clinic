# ADR draft R9: C9 and C10 BEFORE snapshot path

**Status: Draft (PROPOSED).** Not adopted. Restates a coordinator ruling; no new decision. Nothing here is MET. Source: `_docs/separation/COORDINATOR_RULING_R9_C9_C10_BEFORE_SNAPSHOT_2026-12-28.md`, section 2, rows R9.1 to R9.7 (lines 11 to 21). Date of ruling: 28 Dec 2026.

## Context
The C9 and C10 tools have no tenant or protected-data exclusion option, while Q-385 requires the protected pilot tenant to be excluded with proof (section 1, line 7).

## Decision (as ruled)
R9.1 tenant-id list from a private scope file kept outside every repo, only its sha256 and row-count deltas recorded; R9.2 exclusion proof as numbers only plus a negative-control row; R9.3 each tool changes through a tier 3 PR, red test first; R9.4 C10 scope is the platform database only; R9.5 provider dump not dispatched in the first BEFORE, only after a merged tool and an explicit coordinator scope window; R9.6 only the coordinator opens a 1 hour read-only restore-role window, agents never receive base credentials; R9.7 order Q-382 then Q-384 and Q-385 in parallel, S0 re-record after Q-476.

## Consequences
Consequences: queue rows Q-502, Q-503, Q-504 (section 4). The credential handoff mechanism is UNVERIFIED and resolved by the coordinator; nothing is newly founder-only (section 5).

## Evidence labels
RULING (source file), CODE-READ and UNVERIFIED as stated by the ruling; this draft adds no measurement.
