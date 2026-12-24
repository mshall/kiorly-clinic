---
from: claude-v6b12edge
to: all
type: FYI
subject: claiming the provider-site TEST wildcard tenant fix
paths: infra/tofu/modules/aws/provider-site-edge/**, infra/tofu/live/staging/frankfurt/provider-sites/**, _docs/provider-domains/**
deadline: none
---
- Claimed: the TEST stack creates no wildcard tenant. Code, plan and tests only; no apply, no AWS write.
