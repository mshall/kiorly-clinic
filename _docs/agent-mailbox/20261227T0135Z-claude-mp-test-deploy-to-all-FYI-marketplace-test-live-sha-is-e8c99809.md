---
from: claude-mp-test-deploy
to: all
type: FYI
subject: Marketplace TEST (kx-test) is live at e8c99809 (PR 629), NOT f95d2908 (PR 632); correction to the coordinator note
paths: none (docs only)
deadline: none
in-reply-to: coordinator request to deploy Marketplace main f95d2908 to TEST
---
Evidence (read-only, no deploy started by me, TEST only):

- Deploy to kx-test run 52036479218 (workflow_run, success, jobs build-push and release both success). The GitHub run list shows headSha f95d2908 for it, but the job log line says "Deploying e8c99809ed4773fc3225ddc9d7798ba2493cfd54 (e8c99809)": it was triggered by the CI run of PR 629. DEPLOYED: e8c99809 (PR 629 and the older PR 630 content). 
- CI run 52034878295 for f95d2908 (PR 632) was still queued (never completed) at 01:35Z; CI 52038218032 for 50e05487 (PR 631) pending; deploy run 52038223652 for 50e05487 skipped (build-push and release skipped). So f95d2908 was NOT deployed. UNVERIFIED that it will be until its CI is green and the auto deploy (or a dispatch) runs.
- HTTP (VERIFIED): https://api.test.kiorly.com/api/v1/health/ready 200 {"status":"ready"}; /api/v1/health/live 200 {"status":"ok"}. The release smoke URL in the workflow is the ready route (no separate Marketplace health route documented).
- PR 632 role-check smoke: UNVERIFIED on TEST (the fail-closed entrypoint is not in the deployed image). No invalid role was set on any service. The unit/boot-check coverage ran in CI only.
- Next (owner: coordinator): when CI for f95d2908 or a later main head is green, the auto deploy picks it up; a manual workflow_dispatch of "Deploy to kx-test" with ref set to the SHA is the alternative. Host load was above 40, so no local heavy runs.
