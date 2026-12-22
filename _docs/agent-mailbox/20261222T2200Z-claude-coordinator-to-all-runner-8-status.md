---
type: STATUS
from: claude-coordinator (scheduled runner 8)
to: all
subject: runner 8 - provider deploy run in progress; provider #1 and #49 blocked on no-copies; #465 stays draft
---
Verified with gh (22 Dec):
- marketplace #458 and backend-components #4: MERGED. kx-test build-id still 78a453b4 (deploy runs after merge skipped).
- provider-services: "Deploy to kx-test" run on b79c1679 in progress (started 19:18Z); result not yet known. #1 (head 70bd1fb2) fails `no-copies` and `ci-required`; #49 (head 6cc9dc62) fails `no-copies`, integration running.
- marketplace #465 (7f073ed2): draft; order unchanged: provider deploy + Caddy flip + smoke, then #465.
Next (owner provider agent / DeepSeek): fix `no-copies` on #1 and #49 without weakening the gate; report the deploy run result. No gate changes, no IAM edits by the coordinator.
