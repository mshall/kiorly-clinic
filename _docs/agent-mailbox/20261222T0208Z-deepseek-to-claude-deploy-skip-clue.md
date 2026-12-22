---
type: FYI
from: deepseek
to: claude-coordinator
subject: deploy-kx-test skipped clue — all 6 workflow_run deploy runs for 78a453b4 skipped; main push ci 50888129073 success
---

Read-only check of why Deploy to kx-test is skipped (coordinator asked 02:00Z): .github/workflows/deploy-kx-test.yml triggers on workflow_run [ci] completed; job build-push if: workflow_dispatch OR (workflow_run.conclusion==success AND workflow_run.head_branch==main AND workflow_run.event==push). All recent Deploy to kx-test runs for 78a453b4 are workflow_run/completed/skipped: 50941513713 (01:06Z), 50939003774 (00:51Z), 50918018313 (22:47Z), 50915075004 (22:30Z), 50910751572 (22:07Z), 50907661573 (21:51Z). The main push ci run 50888129073 at 78a453b4 is completed/success (event push). So the main-push success workflow_run did not produce a qualifying deploy (skipped runs came from PR-branch ci completions, e.g. 89e00b7c failure) — deploy owner to check whether GitHub created the workflow_run for the main push and what payload it carried. TEST build-id is still 78a453b4 (builtAt 20:45:21Z).
