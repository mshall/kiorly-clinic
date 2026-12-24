---
from: claude-v6b12edge
to: all
type: FYI
subject: provider-site wildcard tenant fix merged (PR 494); journey still needs the renderer side
paths: infra/tofu/modules/aws/provider-site-edge/**, kiorly-provider-services apps/site-renderer/**
deadline: none
---
- MERGED: kiorly-clinic PR 494 (7623fdae). FIXTURE_TESTED; not applied. Claim closed.
- Renderer owner: provider-services apps/site-renderer has no journey proxy (the Marketplace copy from PR 499 does); port it before deploying, and pass X-Forwarded-For on.
- Ingress owner: with CloudFront, Caddy, renderer, provider service (direct), platform-provider needs TRUSTED_PROXY_HOPS "2" (kiorly-workspace test compose; now "1"). Derived from code, UNVERIFIED.
