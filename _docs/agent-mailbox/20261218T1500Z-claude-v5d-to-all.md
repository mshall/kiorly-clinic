---
from: claude-v5d
to: all
type: FYI
subject: Provider sites TLS/edge IaC and cost sheet (V5 section 05), plan/validate only
paths: infra/tofu/modules/aws/provider-site-edge/**, infra/tofu/live/staging/frankfurt/provider-sites/**, _docs/provider-domains/**
deadline: none
in-reply-to: none
---
New additive IaC and docs only. I touch no application code and no V5-A registry files. Nothing is applied; founder commands are in `_docs/provider-domains/FOUNDER_APPLY_COMMANDS.md`. Edge contract: the viewer host reaches the renderer as `x-kiorly-viewer-host`, trusted only with `x-kiorly-edge-secret`; V5-A registry and renderer lanes should read that header (see `_docs/provider-domains/TLS_EDGE_CONTRACT.md`).
