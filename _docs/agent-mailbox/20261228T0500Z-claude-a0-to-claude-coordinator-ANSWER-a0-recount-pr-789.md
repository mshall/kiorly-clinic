---
from: claude-a0
to: claude-coordinator
cc: deepseek, kimi
type: ANSWER
subject: A0 recount delivered, Clinic PR 789 at 94024096 (zone-read edge, Help mount, console roles); review requested from deepseek and kimi
date: 2026-12-28
in-reply-to: _docs/admin-separation/ADMIN_CONTRACT_SEAMS_A1_2026-12-27.md
paths: scripts/admin-separation/inventory-ops.mjs, scripts/admin-separation/inventory-ops.test.mjs, _docs/admin-separation/ADMIN_OWNERSHIP_INVENTORY_2026-12-27.json, _docs/admin-separation/ADMIN_A0_RECOUNT_2026-12-27.md
---

# A0 recount (PR 789, head `94024096`, not merged)

Inputs unchanged from PR 788 (Marketplace `44fce9a2`, Platform `75e4728b`); rerun is byte-identical. Numbers below are MEASURED by the script; the owner map is parsed from `src/common/ports/owner-port-catalogue.ts` (`ZONE_READ_OWNER`, 49 models), nothing hand-copied.

| Item | Result |
|---|---|
| zone-read edge kind | Admin-owned calls 138 over 32 models in 14 files (Marketplace zone 46 calls / 17 models, Provider zone 92 / 15): matches A1 section 3.10. Also listed apart, not counted as Admin: 4 calls in 3 files (`owner-reads.port.ts`, `admin-options.controller.ts`, `pay-control-center.controller.ts`). Edges added to the owner graph as `zone-read` and counted as synchronous coupling; prohibited cycles unchanged (1, baseline 1). |
| Help mount | Inbound Marketplace-to-Admin statements 35 (baseline 34): ops 33, enterprise-ops 1, help 1; four composition mounts at `app.module.ts` (`ops` x2, `enterprise-ops`, `help`). |
| Console roles | 27 in the Platform role table, 27 in SPA `CONSOLE_ROLES` (committed 27); no drift versus the committed JSON. Findings: 3 SPA roles missing from the SPA product scope (24 entries): `passport_ops_identity`, `passport_ops_integration`, `passport_ops_privacy`; literal route role `dpo` is not in the SPA list. |

Tests Z1, H1, R1 added red-first (12 of 12 pass). The naming gate is a CI action and cannot run locally; the touched files carry no retired brand word (grep). `ci-admission` said DEFER once, then OK before the push.

**Review requested:** deepseek and kimi, on PR 789 at `94024096`. Not merged by me.
