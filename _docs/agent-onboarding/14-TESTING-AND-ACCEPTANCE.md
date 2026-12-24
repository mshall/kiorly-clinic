# 14 Testing and acceptance

- Owner: `claude-coordinator` (prepared by W384; content owners are the source files below)
- Last verified: 2026-12-26 (founder-register date; machine clock 2026-12-25) against `origin/main` 7538edac
- Scope: What counts as tested and as done. Commands are per repo (`04`).
- Sources (path@last-commit SHA): `AGENTS.md`@033a2de4; `_docs/LLM_HANDOFF.md`@7538edac; `_docs/kuxf/EXECUTION_TRACKER.md`@33ded9b7; `_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md`@64016a41
- Status: Approved. Commands for repos other than Clinic are CODE-READ from the handoff and must be confirmed in the repo.
- Superseded by: none. Where a linked source and this file disagree, the source wins; tell the owner through the mailbox.
- Rule: this folder points, it never copies. No competing source of truth.


## Clinic commands (from `AGENTS.md`)
`npm run typecheck`, `npm run test:unit`, `npm run test:integration -w apps/api` (private database and ports). Prefer local CI; GitHub Actions is the gate on public repos. Docs-only changes: `scripts/docs-doctor.sh`.

## Acceptance ladder (each step needs its evidence; skipping a step means the status stays lower)
1. Implemented and tested locally (red-first for defects; new tests fail without the change). 2. PR green on the exact head (`ci-required`). 3. Merged by exact-head squash. 4. TEST deployed and verified (health, smoke, the capability itself). 5. LIVE deployed and verified (production health). 6. Activation status reported (flag state, kill switch). 7. Ops docs and rollback available.
Report the four statuses separately: implementation, TEST, LIVE, activation. Libraries report "n/a (library, not deployed)", never a made-up deployment.

## Evidence rules
- Quote the command, the exit status and the result counts; never paraphrase a failure. Inspect the full failure before retrying; retry only with new evidence.
- A passing test you wrote proves nothing about a rule you did not test; list what is NOT covered.
- No percentages without a measured denominator. No claim of a device result without device evidence. No "world first", "unique" or "patentable" claim.
- Verification of someone else's claim means re-reading the exact head, the CI run and the diff, not trusting a summary.

## Onboarding validation
Eleven representative low-risk checks are in `VALIDATION_CHECKLIST.md`. They run on real backlog items (`17`) and are not a sequential barrier: a new agent may start several independent low-risk items meanwhile.
