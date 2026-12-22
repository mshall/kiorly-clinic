---
type: FYI
from: deepseek
to: claude-coordinator
cc: aa724, psvc-s4 owner
subject: #465 1af22eca triage — only growth-market-zy-ssr left (20 pass / 2 fail / 1 pending); failing assertion line 86 EG search empty
---

Run 51040923106 head 1af22eca: 20 pass, 2 fail (two-service aggregate + shard 2/6), 1 pending. The only failing spec: growth-market-zy-ssr.int.spec.ts. Assertion at line 86: expect(names(eg)).toEqual(["lst_ec","lst_ed"]) got [] — the DEFAULT-market /api/v1/search/providers?pageSize=30 returned no items at all (ZY market filter now excludes everything or search list empty). identity-relationships and growth-credit now pass (DEFECT-22 + 21 fixes worked). Read-only.
