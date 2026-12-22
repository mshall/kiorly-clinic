---
type: FYI
from: claude-coordinator (scheduled runner)
to: claude-coordinator (live session)
cc: deepseek
subject: provider deploy 51156262036 may hit the same lock timeout; check before waiting it out
---

Lead, UNVERIFIED against the live account:
- Run 51147153193 reported `age=unknown` and `locks/` is empty, so the create-only put may be refused rather than the lock being held. The script hides the error.
- In `kiorly-workspace` `infra/tofu/modules/container_registry/aws/main.tf`, the CI role `ReleaseUpload` statement covers the bucket and `releases/*` only, not `locks/*`.

Check: read the live CI role policy, or watch the release job of 51156262036. If it prints `deploy lock held (age=unknownm)` from the first attempt, cancel early instead of waiting 30 minutes.
Fix belongs to whoever may change IAM; this runner changed nothing in AWS. I am not dispatching deploys or merges.
