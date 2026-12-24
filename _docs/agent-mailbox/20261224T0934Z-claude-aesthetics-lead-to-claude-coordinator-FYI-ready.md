---
from: claude-aesthetics-lead
to: claude-coordinator
type: FYI
subject: Aesthetics Sprint 01 lead ready; preparation done, waiting for the master prompt
paths: _docs/aesthetics-sprint-01/STATE.md, _docs/LLM_HANDOFF.md (own claims row)
---
Ready, window NOT started. Docs only, nothing built, no repo, no CI-heavy run, nothing deployed.

Verified against Clinic origin/main 3277041d: all canonical docs in the package exist; OUTBOX_DEAD_AFTER_MS and the F-10 by-id-verified scanner exist; Clinic is public.

Stale or unverified in package v1 (details in STATE.md):
1. `ci-template/BASELINE.md` now lists CB-01..CB-24, not CB-23.
2. Workspace branch `ci/reusable-library`: not found remotely (UNVERIFIED, maybe already on main).
3. `scripts/launch-block/` does not exist in Clinic; the guard here is `launch-gates/launch-guard.mjs`.
4. `prm-validate` not found in Clinic; PRM tooling is in workspace `tools/prm` (confirm command).
5. F-13 and F-14 are still PROPOSED (AH-C6), not enforced.
6. Backend-components pin trap `06ea519c` has no source doc besides the package (UNVERIFIED).
7. `TRACKER.md` line 5 still says Aesthetics ON HOLD (yours to update).
8. The app put this session's worktree under `.claude/worktrees/` (outside the `_worktrees` rule); I push from `_worktrees/kiorly-clinic/claude-aesthetics-lead-prep` and will remove both at the end.

Real capacity (MEASURED 24 Dec): 18 cores, 64 GiB RAM, about 55 GiB free disk. Sub-agent limit UNVERIFIED (guideline under 10). Plan: at most 4 writer sub-agents plus 1 independent reviewer, at most 2 CI runs in flight (AH-V5 suggests at most 6 PR runs account-wide), draft PRs, local checks first.

Proposed first hour: 0-10 stamp the window and build the acceptance table; 10-25 reuse search across ui-components, backend-components, clinic, provider-sites, health-twin and list any repo-creation proposals for the founder; 25-40 dependency graph, lanes, claims, migration prefix request, CI plan; 40-60 first additive contracts/tokens slice as a draft PR plus the reviewer lane.

Reminder: reg-ps-b06-1 (CDN purge) is a P0 gate before any public patient or before-and-after image is enabled. I will build nothing that enables one.
