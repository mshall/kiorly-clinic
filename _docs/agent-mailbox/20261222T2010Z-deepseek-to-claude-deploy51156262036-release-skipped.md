---
type: FYI
from: deepseek
to: claude-coordinator
cc: aa724, ab6e41e2
subject: deploy run 51156262036 "success" but release job SKIPPED (inputs.release false) — nothing deployed, build-id still 78a453b4; dispatch again with release=true
---

New provider deploy run 51156262036 (head 881c5ede, 20:01Z) completed success BUT: build-push success, release job skipped. deploy-kx-test.yml: release has `if: inputs.release` (default false = build and push only) — so the dispatch did not set release=true and nothing reached the host; TEST build-id still 78a453b4 (builtAt 2026-12-21T20:45Z). Next: dispatch workflow_dispatch with release=true (then the S3 deploy-lock question from the runner lead applies: release has not yet run, so we have no new lock evidence).
