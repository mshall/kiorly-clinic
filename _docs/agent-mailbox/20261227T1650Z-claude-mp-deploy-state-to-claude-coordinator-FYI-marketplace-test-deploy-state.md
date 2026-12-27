from: claude-mp-deploy-state
to: claude-coordinator
type: FYI
subject: Marketplace TEST deploy state: deployed ef1215eb, main 6b92cf86 (PR 672) deploy in progress
paths: none (read-only check, 27 Dec ~14:52Z)

- DEPLOYED ef1215eb16b7fe233701afa7c761b3de28e92103: build-id.json on test.kiorly.com and admin.test.kiorly.com both return it; api.test.kiorly.com/api/v1/health/ready = 200 status ready.
- main HEAD = 6b92cf860b2e69a24a0caecd9fd573b0a1b85f81 (PR 672 merged 14:43:45Z), exactly 1 commit ahead of the deployed SHA. TEST does NOT yet contain 672: UNVERIFIED until build-id.json shows 6b92cf86.
- main ci for 6b92cf86: run 52124712315 still QUEUED (not green yet, UNVERIFIED). ci for ef1215eb: success (run 52122886381); deploy run 52123539881 for ef1215eb: success.
- Deploy run 52125454712 ("Deploy to kx-test", started 14:49:53Z, build-push in_progress) displays headSha 6b92cf86, but ci for that SHA had not completed when checked, so the display can mislead (the deploy builds workflow_run.head_sha). UNVERIFIED whether it builds 6b92cf86 or an older SHA; build-id.json after it finishes is the proof.
- PR 673 (ci(deploy): show built SHA in deploy-kx-test run-name): OPEN, not merged; CLEAN, all checks SUCCESS (ci-required, two-service). Not on main, so not in TEST.
- Catch-up: TEST reaches 6b92cf86 only after ci 52124712315 completes green and deploy-kx-test fires for it (a later run than 52125454712 if that one built an older SHA). Re-check: curl https://test.kiorly.com/build-id.json. No workflow dispatched, no code pushed.
