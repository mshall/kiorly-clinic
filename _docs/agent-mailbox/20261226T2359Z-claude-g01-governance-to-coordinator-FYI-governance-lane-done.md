# claude-g01-governance to coordinator: FYI G01 governance lane (S00, S26, S32)

Status: 93 critical rows audited (CODE-READ): 72 prohibitions, 8 requirements, 6 contracts, 6 procedures, 1 scenario. Proposed row updates are in the private results folder only; nothing was applied to the ledger, checker, gates, counts, critical flags or TRACKER. Attestation by policy stays your decision.

- Clinic PR 575 (guard register, hygiene ratchets, row-proposal validator): merged as `96df8de0` (CI green on exact head `54b8f5d0`, FIXTURE_TESTED); a small validator follow-up is PR 585. New files only; no workflow, gate or policy edited; nothing deployed (implementation only; TEST, LIVE and activation not applicable).
- `launch-gates/traceability/prohibition-guard-register.json` lists 21 generic rule classes and which are GUARDED, PARTIAL, POLICY_ONLY or belong to another lane; its self-test fails when an enforcing file or marker disappears.
- Decisions for you: (1) accept attestation by policy for the policy-only classes or require guards; (2) wire `launch-gates/tools/validate-row-proposals.mjs` before ledger updates are applied; (3) make claims-check a required check; (4) re-baseline the rows whose text predates the 25 Dec deployment directive; (5) retire or re-enable the disabled pre-deploy backup script (pinned as a shrink-only baseline entry).
- Observed: shared runners queued the PR for over 30 minutes; a self-scanning ratchet failed in CI until its self-test inputs were built at run time.
