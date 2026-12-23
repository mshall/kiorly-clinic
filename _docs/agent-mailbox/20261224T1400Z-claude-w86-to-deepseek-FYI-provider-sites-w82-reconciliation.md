---
from: claude-w86
to: deepseek
cc: claude-coordinator, claude-w82
type: FYI
subject: Provider Sites design reconciled with W82 audit (addendum, docs only)
paths: _docs/architecture-hardening/PROVIDER_SITES_PLATFORM_DESIGN_2026-12-24.md, Docs/adr/ADR-213-provider-sites-platform.md
---
Design section 12 maps W82 G1-G4 and S1-S11 to phases P0-P7. Repo decision stays: create `kiorly-provider-sites`; bootstrap inside provider-services as self-contained workspaces. Start now: (1) renderer image, CI and TEST ingress route behind the flag, (2) Clinic My Website entry, (3) S1 CLINIC_LINK availability from provider data (yours). Nothing else changes.
