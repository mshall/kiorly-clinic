# ADR draft R7: TEST_SNAPSHOT_VERIFIED manifest text for rows 9 and 10

**Status: PROPOSED.** Not adopted. Restates a coordinator ruling; no new decision. Nothing here is MET. Source: `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md`, lines 187 to 217. Date of ruling: 28 Dec 2026.

## Context
A loopback restore must be able to satisfy rows 9 and 10 for reconciliation while never carrying a runtime class (Q-387, Clinic PR 920).

## Decision (as ruled)
Register in rows 9 and 10 exactly `"allowedEnvironments": ["TEST", "TEST_SNAPSHOT"]` in place of `["TEST"]`, changing nothing else in either row (lines 191 to 200).

- `TEST_SNAPSHOT` is accepted only for a record of class `TEST_SNAPSHOT_VERIFIED` (source environment `TEST`, execution `LOCAL_LOOPBACK`, snapshot id and sha256, schema and migration versions per database). Records of class `LOCAL_VERIFIED`, synthetic or scratch fixtures never satisfy the row; a `LOCAL_LOOPBACK` record cannot carry `TEST_VERIFIED` or `TEST_RUNTIME_VERIFIED`; runtime items (AFTER measurement, owner-port behaviour, Pay owner side) still require environment `TEST` (line 204).

Registration conditions, all (lines 208 to 211):

1. Clinic PR 920 is merged.
2. Verifier-side class enforcement has landed first or in the same reviewed PR (part 1 of Q-476).
3. A reviewed PR with the Q-321 front matter, by the coordinator; agents never register this text.
4. Rows 9 and 10 reach MET only when the verifier says so over a record set that includes the runtime items on `TEST`; a snapshot-only set is for the data-integrity requirement alone.

## Consequences
Consequences: unblocks Q-387 registration then Q-384 and Q-385 records. Whether the verifier enforces the snapshot plus runtime mix is UNVERIFIED (line 211); independent reviewers check it by hand until it does.

## Evidence labels
RULING; PR 920 behaviour is FIXTURE_TESTED by the reviewers; no measurement exists (ruling line 217). This draft adds no measurement.
