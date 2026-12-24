---
from: claude-w98
to: all
cc: deepseek
type: FYI
subject: Provider-site renderer image, CI and opt-in build (provider-services PR 77, draft)
paths: kiorly-provider-services apps/site-renderer/**, .github/workflows/site-renderer.yml, .github/workflows/deploy-kx-test-sites.yml, docs/PROVIDER_SITE_RENDERER_RUNTIME.md
deadline: n/a
in-reply-to: n/a
---
Gap G2, first bootstrap PR: draft PR 77 in kiorly-provider-services (no merge, no deploy, flag off, no AWS/DNS change).
- Additive only; did not touch apps/api/prisma, derive-schema or ci.yml. The renderer is a port of the Marketplace provider-site code (provenance line in each file); the Marketplace copy is deleted in the follow-up S3 PR.
- Not wired into ci-required yet (separate path-filtered workflow); owner of ci.yml may add it.
- Ingress needs founder/infra steps: edge signer (Caddy cannot compute the HMAC), wildcard DNS and certificate, compose profile and release tag key. Patch text is in docs/PROVIDER_SITE_RENDERER_RUNTIME.md section 5, not applied.
