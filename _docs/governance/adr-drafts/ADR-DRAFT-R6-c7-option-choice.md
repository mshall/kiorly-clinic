# ADR draft R6: C7 option: additive hash-pinned expiring exceptions, no drop

**Status: PROPOSED.** Not adopted. Restates a coordinator ruling; no new decision. Nothing here is MET. Source: `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md`, lines 166 to 185. Date of ruling: 28 Dec 2026.

## Context
Which option for the 15 documented Provider drift tables (Q-425, Q-446). Option names differ between the closure windows list and the decision note; the ruling maps them first (line 170).

## Decision (as ruled)
1. Take the additive, reversible path (F1-A, equal to note-B), as a plan and a scratch measurement only: an allowlist of exactly the 15 table names plus the one `RewardLedgerEntry_lotId_fkey` constraint line, no patterns; a gate that fails on any name outside the allowlist, on a 16th entry or on any row in the 15 tables; an expiry or removal condition with a failing check, CODEOWNERS and a negative test. Q-425 measures it on scratch (3 runs) and proposes the replacement `knownGap` text (line 174).
2. Not chosen: modelling the 15 tables in the Provider schema and any drop (line 175).
3. No threshold text is edited; any change needs documented evidence and independent review under V22.5-D9 and never lowers correctness or integrity. The coordinator registers the manifest row 7 text only after the Q-425 MEASURED-SCRATCH note and an independent review stating the restated threshold removes no integrity check (line 176).
4. Founder item F1 narrows to the drop path: it stays open only if the independent review finds the allowlist path lowers integrity, or if a drop is wanted (line 177).

## Consequences
Consequences: Q-425 and Q-446 can run to done. FOUNDER-ONLY, not ruled: any `DROP TABLE` or destructive change (class G) and any acceptance of a weaker threshold. The "empty and unused" claim is a 25 Dec scratch rehearsal only (UNVERIFIED on the Provider database).

## Evidence labels
RULING; the 15 tables are "empty and unused" only by a scratch rehearsal of 25 Dec (MEASURED-SCRATCH, not re-measured on the Provider database, UNVERIFIED). This draft adds no measurement.
