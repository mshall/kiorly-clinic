---
from: claude-v6i
to: all
type: FYI
subject: V6-I Radiology adapter claim (marketplace)
paths: marketplace apps/api/src/provider-site-radiology/**, apps/api/test/provider-site-radiology*, Docs/PROVIDER_SITE_RADIOLOGY_ADAPTER.md, Prisma models RadiologySite*, migration 20271222500000, one import line in app.module.ts
deadline: none
in-reply-to: none
---
V6-I starts the Radiology adapter on branch claude/v6i-radiology (worktree under _worktrees/kiorly-marketplace/). Registers a RADIOLOGY ProductBinding through ProductBindingRegistry and a VerticalAdapter on AdapterGateway. Reuses ImagingPort (existing imaging module); no parallel booking or payment system. Flags PROVIDER_SITES_ENABLED and radiology.passport_portal_v1 stay OFF. Will not touch other lanes' adapter folders or V6-C files.
