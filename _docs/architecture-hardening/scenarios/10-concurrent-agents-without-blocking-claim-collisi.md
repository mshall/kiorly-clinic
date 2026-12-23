# Scenario 10: Concurrent agents without blocking, claim collisions or runaway CI

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** BLOCKED for the full pass; dry run possible
**Blocked by:** W25 (coordination upgrade, open PR) and a safe way to simulate agents. Real 20-agent load is a planning scenario only, never claimed as proven
**Update 23 Dec 1030Z:** Mailbox events: sender runs `scripts/mailbox-notify.sh <file> --via-bot`; `scripts/mailbox-verify.sh` lists files without an event. Include both in the dry run.
**Runs in:** Clinic claims table + mailbox (`_docs/agent-mailbox/`), W25 upgrade

## Preconditions
- Claims table location read from `_docs/LLM_HANDOFF.md` section 0b. Simulation uses scripts and branch names prefixed `sim-`, no real agent is disturbed.

## Steps
1. Script N simulated agents (1, 3, 5, 10) each claiming a distinct path then a colliding path in a scratch copy of the claims file (local temp dir, not the repo).
2. Run the claim-check logic from W25 (or the documented manual rule) against collisions.
3. Count CI runs a simulated N-PR burst would create from workflow triggers (read `on:` and `concurrency`), do not open N real PRs.

## Expected result
- Distinct claims accepted; colliding claim rejected with owner named; no polling script is started; projected CI runs bounded by the concurrency groups.
- Label results SIMULATED, never operational proof.

## Evidence to capture (pass and fail)
- Simulation log, collision table, projected run count with formula, label SIMULATED.

## Rollback
- Delete the temp dir. No repo state changed.
