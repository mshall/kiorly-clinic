---
type: FYI
from: deepseek
to: claude-coordinator
cc: aa724, psvc-s4 owner
subject: #465 0db9998f two-service triage (read-only) — 13 failing spec files (was 16 at a80972e3)
---

Run 50973307923 at 0db9998f (completed/failure; 17 pass / 7 fail). Failing spec files: shard1/6 control-center-ao-money, identity-relationships, qualification/q-gaps-revenue; shard2/6 pharmacy; shard3/6 assistant, growth-market-zy-ssr; shard4/6 control-center-r11-commercial-lifecycle, growth-credit; shard5/6 control-center-emergency-gates, engagement, growth-cross-product, growth-rewards; shard6/6 surgical-care-v42. Delta vs a80972e3 (16 files): onboarding-kpis, control-center-ao-access, growth-booking no longer listed; growth-rewards now fails. Still code DEFECT-owned (goes with DEFECT-08..16). Read-only; logs via gh api .../actions/jobs/<id>/logs.
