# ADR draft R6: C7 option: additive hash-pinned expiring exceptions, no drop

**Status: Draft (PROPOSED).** Not adopted. Restates a coordinator ruling; no new decision. Nothing here is MET. Source: `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md`, lines 166 to 185. Date of ruling: 28 Dec 2026.

## Context
Which option for the 15 documented Provider drift tables (Q-425, Q-446). Option names differ between the closure windows list and the decision note; the ruling maps them first (line 170).

## Decision (as ruled)
1. Take the additive, reversible path (F1-A, equal to note-B), as a plan and a scratch measurement only: an allowlist of exactly the 15 table names plus one constraint line, no patterns, failing on any other name, a 16th entry or any row in those tables, with an expiry check, CODEOWNERS and a negative test (line 174).
2. Not chosen: modelling the 15 tables in the Provider schema and any drop (line 175).
3. No threshold text is edited; any change needs documented evidence and independent review under V22.5-D9 and never lowers correctness or integrity (line 176).

## Consequences
Consequences: Q-425 and Q-446 can run to done. FOUNDER-ONLY, not ruled: any `DROP TABLE` or destructive change (class G) and any acceptance of a weaker threshold. The "empty and unused" claim is a 25 Dec scratch rehearsal only (UNVERIFIED on the Provider database).

## Evidence labels
RULING (source file), CODE-READ and UNVERIFIED as stated by the ruling; this draft adds no measurement.
