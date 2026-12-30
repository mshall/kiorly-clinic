# ADR draft R7: TEST_SNAPSHOT_VERIFIED manifest text for rows 9 and 10

**Status: Draft (PROPOSED).** Not adopted. Restates a coordinator ruling; no new decision. Nothing here is MET. Source: `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md`, lines 187 to 217. Date of ruling: 28 Dec 2026.

## Context
A loopback restore must be able to satisfy rows 9 and 10 for reconciliation while never carrying a runtime class (Q-387, Clinic PR 920).

## Decision (as ruled)
Register in rows 9 and 10 exactly `"allowedEnvironments": ["TEST", "TEST_SNAPSHOT"]` in place of `["TEST"]`, changing nothing else (lines 191 to 201). `TEST_SNAPSHOT` is accepted only for a record of class `TEST_SNAPSHOT_VERIFIED`; a `LOCAL_LOOPBACK` record can never carry `TEST_VERIFIED` or `TEST_RUNTIME_VERIFIED` (line 204). Conditions: PR 920 merged; verifier-side class enforcement landed first (part of Q-476); a reviewed PR by the coordinator; MET only from the verifier over a set that includes runtime items on `TEST` (lines 208 to 211).

## Consequences
Consequences: unblocks Q-387 registration then Q-384 and Q-385 records. Whether the verifier enforces the snapshot plus runtime mix is UNVERIFIED (line 211).

## Evidence labels
RULING (source file), CODE-READ and UNVERIFIED as stated by the ruling; this draft adds no measurement.
