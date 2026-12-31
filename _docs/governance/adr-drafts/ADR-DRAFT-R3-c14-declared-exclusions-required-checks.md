# ADR draft R3: C14 declared exclusions and requiredChecks

**Status: PROPOSED.** Not adopted. Restates a coordinator ruling; no new decision. Nothing here is MET. Source: `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md`, lines 94 to 119. Date of ruling: 28 Dec 2026.

## Context
Q-454 needed the content of `ah-c2-c14-declared.json` for the three new negative-control entries and the four `repos.*` entries.

## Decision (as ruled)
1. `requiredChecks` is `["ci-required"]` and `checkAppId` is `15368` in all four repos, each using its own aggregate job; the name is verified in each repo's own file before the declared file is edited (line 100).
2. Three checks are named declared exclusions, not added to `requiredChecks`: `security-scan` (scheduled), `ip-exposure` (post-merge push), `c14-negative-control` (dispatch only), each with its stated exit condition or none (lines 101 to 108).
3. The 248 scanner-observed exclusion ids are not accepted in bulk. The coordinator decides per id after the three control PRs (Q-451 to Q-453) exist and after the independent review; an id is accepted only with a non-empty `exitCondition` and only if it cannot mask the `ci-required` result (line 109).
4. The four negative-control declarations keep their workflow and event; their stale status text is updated by a normal docs PR (line 110). No tool, threshold or metric changes (line 111).

## Consequences
Consequences: unblocks Q-454 (PARTIAL), the declared PR and the acceptance criteria of the three control PRs (line 117). FOUNDER-ONLY, not ruled: creating or editing branch protection or required-status settings (F10). Whether GitHub publishes any required-check list is UNVERIFIED (Q-464, Q-442).

## Evidence labels
RULING (names CODE-READ from the declared draft); whether GitHub publishes any required-check list is UNVERIFIED. This draft adds no measurement.
