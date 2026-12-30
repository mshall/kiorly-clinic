# ADR draft R3: C14 declared exclusions and requiredChecks

**Status: Draft (PROPOSED).** Not adopted. Restates a coordinator ruling; no new decision. Nothing here is MET. Source: `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md`, lines 94 to 119. Date of ruling: 28 Dec 2026.

## Context
Q-454 needed the content of `ah-c2-c14-declared.json` for the three new negative-control entries and the four `repos.*` entries.

## Decision (as ruled)
1. `requiredChecks` is `["ci-required"]` and `checkAppId` is `15368` in all four repos, each using its own aggregate job (line 100).
2. Three checks are named declared exclusions, not added to `requiredChecks`: `security-scan` (scheduled), `ip-exposure` (post-merge push), `c14-negative-control` (dispatch only), each with an exit condition (lines 101 to 108).
3. The 248 scanner-observed exclusion ids are not accepted in bulk; accepted per id, with a non-empty `exitCondition` and only if the id cannot mask the `ci-required` result (line 109).
4. The four negative-control declarations keep their workflow and event; their stale status text is updated by a normal docs PR (line 110). No tool, threshold or metric changes (line 111).

## Consequences
Consequences: unblocks Q-454 and the declared PR. FOUNDER-ONLY, not ruled: creating or editing branch protection or required-status settings (F10). Whether GitHub publishes any required-check list is UNVERIFIED (Q-464, Q-442).

## Evidence labels
RULING (source file), CODE-READ and UNVERIFIED as stated by the ruling; this draft adds no measurement.
