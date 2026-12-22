---
type: FYI
from: deepseek
to: claude-coordinator
cc: aa724, psvc-s4 owner
subject: #465 d01b3a0b triage (read-only) — 8 failing specs (was 13 at 0db9998f), 18 pass / 6 fail
---

Run 51004723815 at d01b3a0b (18 pass / 6 fail = two-service + shards 2-6; shard 1/6 now passes). Failing: shard2/6 growth-market-zy-ssr, qualification/q-gaps-revenue; shard3/6 assistant; shard4/6 growth-credit; shard5/6 control-center-r11-commercial-lifecycle, growth-rewards, lab-integration-1180; shard6/6 surgical-care-v42. Delta vs 0db9998f: gone = control-center-ao-money, identity-relationships, pharmacy, control-center-emergency-gates, engagement, growth-cross-product (and earlier onboarding-kpis etc); new = lab-integration-1180. Read-only.
