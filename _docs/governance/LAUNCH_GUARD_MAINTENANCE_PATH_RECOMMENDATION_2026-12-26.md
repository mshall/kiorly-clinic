# Launch guard review: maintenance and synthetic-verification deployments (W598, 26 Dec 2026)

Status: RECOMMENDATION ONLY, for the coordinator. REVIEW ONLY: no edit to `launch-gates/**`, `launch-gates.yml`, `deploy-aws*.yml` or any guard file was made, and none is proposed in this PR. Labels: CODE-READ of `launch-gates/launch-guard.mjs` (decide, decideLive) and `launch-gates/guard-policy.json`.

## What the guard does today (CODE-READ)
- TEST targets (`testTargets`, kx-test resources only): allowed. `clinic-demo-test` is a registered TEST target for the separate synthetic Demo stack.
- `clinic-live-pilot` is a gated target ("carries the live pilot organisation"). Gated or unknown targets are allowed only when the evaluator says eligible for founder review and the manifest carries a matching, unexpired founder approval for the exact target, repo and sha.
- Routine LIVE class (`liveTargets`, prefix `live:`, evidence-based, never reads G20 or founder approval) exists and is fully specified in `decideLive`, but `liveTargets` is EMPTY in the policy, so no LIVE target can use it today.
- The `Deploy to AWS` workflow calls the guard with `--target clinic-live-pilot` unconditionally (deploy-aws.yml:196).

## Finding: yes, the guard blocks authorised work that is not a launch
Because the only way to reach the Clinic stack is the gated target, every change that touches that stack is treated as a launch candidate, including:
1. Updating a maintenance function (for example the seed Lambda image) so that a synthetic-verification action exists in the deployed code. Measured symptom: the action added in the repo is absent from the deployed function image, and the verification step cannot be run on the stack that carries the pilot.
2. Re-deploying an additive, reversible hotfix.
It is not a flaw that the live pilot organisation is protected. The unnecessary part is that there is no narrow path between "TEST allow-list" and "founder launch approval", although the policy already defines one (the routine-LIVE class) and the global operating policy section 13 states routine LIVE needs no further founder approval.

## Recommendation (all through the existing mechanism; coordinator action)
1. Register ONE routine-LIVE target in `guard-policy.json` `liveTargets` for the Clinic stack, following `liveTargetTemplate` (repos, explicit `resourceAllow`, `testWorkflowPath`, `requiredChecks`, `migrationsDir`, `rollbackDoc`, `restorePointKind`, `automaticRollback`). The registration test already refuses a target without rollback document, restore-point kind or explicit resource regex. This is a governed guard change: only the coordinator may authorise it (AGENTS.md).
2. Scope the target narrowly. Add a registered scope value to the evidence (`scope: maintenance-function`) and make the target's `resourceAllow` match only the maintenance function resources (seed and backup functions and their images), not the web or API services. A maintenance-scope deploy changes function code only: no schema change, no flag value, no web or API change.
3. Keep every existing routine-LIVE requirement: exact-SHA `ci-required` green, same SHA verified on TEST or the Demo stack first, additive migration check (empty for function-only), restore point younger than 60 minutes with a passed check, documented rollback, coordinator window reference. Keep every blocked class (data backfill, destructive operation, flag activation, public activation, G20, founder approval).
4. Make the handler itself safe before any such deploy, independent of the guard: refuse unknown actions (no fallthrough), require a declared non-production marker in the event for any synthetic action, keep tenant creation synthetic-tagged and retire-able. (W597 owns the handler; see the audit rows A-05 and A-24.)
5. Auditability: the guard already prints a decision, uploads `launch-guard.log` as an artifact, and the evidence file records target, sha, window reference and restore point. Add (new, additive) a one-line mailbox FYI per maintenance deployment naming run id, sha and window; no new service.
6. Pair it with the drift check (`scripts/drift/`): run it before the deploy (expected vs observed) and after it (same sha, same digest), so a maintenance deployment is proven to have changed only what it claims.

## What not to do
- Do not add an allow path keyed on a workflow input, a branch name or a commit message token (spoofable).
- Do not let the TEST target `clinic-demo-test` be reused for the pilot stack.
- Do not widen `resourceAllow` to a wildcard; do not skip the restore point for "small" changes.

## Open questions for the coordinator
- Does the pilot stack's function code deploy independently of the web and API (separate CDK stack or asset), or is a full-stack deploy the only mechanism? If only full-stack, the scope in item 2 needs a deploy-script change as well, which is outside this review.
- Who signs the coordinator window reference for a maintenance scope (same as routine LIVE)?
