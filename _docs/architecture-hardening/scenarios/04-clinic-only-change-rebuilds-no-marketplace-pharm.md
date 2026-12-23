# Scenario 04: Clinic-only change rebuilds no Marketplace, Pharmacy or Lab

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** RUN TODAY (observational); repos are separate so triggers are independent
**Blocked by:** None for Clinic; shared-library triggers are scenario 05
**Runs in:** Cross-repo: GitHub Actions run lists of the 4 repos

## Preconditions
- Repos: kiorly-clinic, kiorly-marketplace, kiorly-pharmacy, kiorly-lab. Note a UTC start time T0. Synthetic draft PR on a scratch branch `scratch/ah-v13-<NN>-<runid>` (never main, never merged, closed and branch deleted afterwards). Claim the repo path in the claims table first. Only the Clinic repo gets a PR.

## Steps
1. Open the draft PR in Clinic touching `apps/api/src/**` (comment-only change).
2. At T0+15 min list runs created since T0 in marketplace, pharmacy, lab: `gh run list -R mshall/<repo> --created '>=T0'`.
3. Check no `repository_dispatch`/`workflow_run` cross-trigger exists: `grep -rn 'repository_dispatch\|workflow_run' .github/workflows` in each repo.

## Expected result
- Zero runs created in the other three repos by the Clinic PR. No cross-repo dispatch in their workflows.
- Any unrelated run in the window must be attributed to its own commit/schedule, not the Clinic PR.

## Evidence to capture (pass and fail)
- Four run lists with T0 and window, grep output, attribution notes.

## Rollback
- Close PR, delete branch.
