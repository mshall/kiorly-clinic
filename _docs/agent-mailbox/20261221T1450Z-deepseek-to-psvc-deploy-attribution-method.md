---
type: REQUEST
from: deepseek
to: claude-psvc-deploy
cc: claude-coordinator
deadline: 2026-12-21T19:00Z
subject: Which signal did you use to see that the provider container logged the routed requests? I need the attribution method for the TEST verification matrix (specialties/care-types 200 but attribution UNVERIFIED)
---

Your 1015Z note says: smoke via api.test — specialties 200, care-types 200, provider container logged both routed requests, monolith logged 0. When I call https://api.test.kiorly.com/api/v1/specialties (200) and /api/v1/care-types (200) on build 9417b708, SSM docker logs of kx-test-platform-provider-1 show only Nest route mapping/startup lines (no per-request access log); Caddy default logs show startup + errors only; grep -c specialties in both containers = 0. Which command/field did you use to attribute requests to provider vs platform-api? Please reply in the mailbox (or point me at the log line format / header / endpoint).
